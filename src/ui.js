// HTML overlay: HUD, toasts, and all menu panels.
import {
  FIND_BY_ID, FINDS, SHOPS, SHOP_BY_ID, LOCATIONS, LOCATION_BY_ID, BUILDING_BY_ID, CATEGORIES, RARITY, CONDITIONS,
  SKILLS, SKILL_MAX, UPGRADES, HANGOUT_PICKERS, OWN_SHOP, GARAGE_CAP, MILESTONES, VEHICLES, TOWN, RESTORE_JOBS, PURIST_CATS,
} from './data.js';
import {
  G, fmt, clamp, save, events, skill, vehicle, cargoCap, cargoUsed, garageUsed, xpForLevel, relLevelName, getRel,
  addRel, estimate, askingPrice, acceptChance, canCarry, buyItem, buyBundle, bundleAsk, bundleDiscount, locOf, personaOf, isAttached,
  tellFor, getMem, setMem, wantedBy, requestLabel, requestPrice, requestMatches, fulfillRequest, refreshRequests,
  benchSlots, restoreCost, restoreChance, restorePreview, canRestore, startRestore, shopOffer, sellToShop, haggleShop, sleep, ensureDemand,
  buyUpgrade, buyOwnShop, shopPrice, sellChance, spendSkill, unlockLocation, milestone, checkMilestones, netWorth, resetSave,
  liftLimit, acceptChanceP, activeBuffs,
} from './state.js';
import { PERSONAS, DINERS } from './data.js';
import { registerMinigames } from './minigames.js';
import { destinations, destById, missions, setWaypoint, currentTarget } from './nav.js';
import { SET, saveSettings } from './settings.js';
import { setTouchVisible } from './touch.js';

const $ = s => document.querySelector(s);
function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
    else if (k === 'class') e.className = attrs[k];
    else if (k === 'style') e.style.cssText = attrs[k];
    else if (k === 'html') e.innerHTML = attrs[k];
    else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(c));
  return e;
}
const btn = (text, fn, opts = {}) => h('button', { class: opts.cls || '', disabled: opts.disabled || false, title: opts.title || '', onclick: e => { e.stopPropagation(); fn(); } }, text);
const catName = c => CATEGORIES[c].name;
const catHex = c => '#' + CATEGORIES[c].color.toString(16).padStart(6, '0');
const chip = c => h('span', { class: 'chip', style: `background:${catHex(c)}` }, catName(c));

let game = null;
let current = null; // { kind, arg, render }

export function initUI(g) {
  game = g;
  events.toast = toast;
  events.change = () => { updateHUD(); if (current) render(); game.onStateChange?.(); };
  updateHUD();
}

// ---------- toasts / HUD ----------
export function toast(msg, type = '') {
  const t = h('div', { class: 'toast ' + type }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('fade'), type === 'tip' ? 7000 : 4500);
  setTimeout(() => t.remove(), type === 'tip' ? 8000 : 5500);
  while ($('#toasts').children.length > 6) $('#toasts').firstChild.remove();
}

export function updateHUD() {
  const s = G.s;
  const need = xpForLevel(s.level);
  $('#hud').innerHTML = `
    <div class="money">${fmt(s.money)}</div>
    <div>Day ${s.day} &middot; Lv ${s.level} ${s.skillPoints ? `<span class="pts">+${s.skillPoints} pts [K]</span>` : ''}</div>
    <div class="xpbar"><div style="width:${(s.xp / need * 100).toFixed(1)}%"></div></div>
    <div>${vehicle().name}: ${cargoUsed()}/${cargoCap()} cargo</div>
    ${s.partner ? '<div class="partner">Partner: Frankie</div>' : ''}
    ${s.pendingGas > 1 ? `<div class="dim">Gas owed: ${fmt(s.pendingGas)}</div>` : ''}
    ${activeBuffs().map(b => `<div class="buff">${b.name}: +${b.amount} ${b.skill}</div>`).join('')}`;
  $('#goal').textContent = 'Goal: ' + goalHint();
}
export function setRegion(t) { const r = $('#region'); if (r.textContent !== t) r.textContent = t; }
const TOUCH_NAMES = { '[E]': '[Use]', '[B]': '[Offer]', '[T]': '[Pile]', '[LMB]': '[Throw]', '[Space]': '[Brake]', '[M]': '[Map]' };
export function setPrompt(t) {
  if (t && document.body.classList.contains('touch')) t = t.replace(/\[(E|B|T|LMB|Space|M)\]/g, m => TOUCH_NAMES[m]);
  const p = $('#prompt'); if (p.textContent !== t) { p.textContent = t; p.style.display = t ? 'block' : 'none'; } }
export function setInfo(info) {
  const el = $('#info');
  if (!info) { el.style.display = 'none'; el._key = null; return; }
  const key = JSON.stringify(info);
  if (el._key === key) return;
  el._key = key;
  el.style.display = 'block';
  if (info.good) {
    el.innerHTML = `
    <div class="iname">${info.name}</div>
    ${info.cat ? `<div><span class="chip" style="background:${info.color}">${info.cat}</span>${info.rarity ? ` <span class="rar" style="color:${info.rarity.color}">${info.rarity.name}</span>` : ''}</div>` : ''}
    <div class="dim" style="margin:4px 0">${info.desc || ''}</div>
    <table>
      ${info.est ? `<tr><td>Est. value</td><td><b>${info.est}</b></td></tr>` : ''}
      <tr><td>${info.owner || 'Seller'} asks</td><td><b class="ask">${info.ask}</b></td></tr>
    </table>
    ${info.note ? `<div class="bad">${info.note}</div>` : ''}
    ${info.wanted ? `<div class="wanted">★ WANTED: ${info.wanted}</div>` : ''}
    ${info.inPile ? '<div class="good">In your pile</div>' : ''}
    ${info.pile ? `<div class="dim">${info.pile}</div>` : ''}`;
    return;
  }
  el.innerHTML = `
    <div class="iname">${info.name}</div>
    <div><span class="chip" style="background:${info.color}">${info.cat}</span>
      ${info.rarity ? `<span class="rar" style="color:${info.rarity.color}">${info.rarity.name}</span>` : '<span class="dim">rarity ?</span>'}</div>
    <table>
      <tr><td>Est. value</td><td><b>${info.est}</b></td></tr>
      <tr><td>Condition</td><td>${info.cond}</td></tr>
      <tr><td>Asking</td><td><b class="ask">${info.ask}</b></td></tr>
      <tr><td>Weight / size</td><td>${info.mass}kg / ${info.size}u</td></tr>
    </table>
    ${info.attached ? '<div class="bad">Owner is sentimental about this one</div>' : ''}
    ${info.tell ? `<div class="npc">${info.tell}</div>` : ''}
    ${info.wanted ? `<div class="wanted">★ WANTED: ${info.wanted}</div>` : ''}
    ${info.inPile ? '<div class="good">In your pile</div>' : ''}
    ${info.pile ? `<div class="dim">${info.pile}</div>` : ''}`;
}

export function goalHint() {
  const s = G.s;
  if (!s.stats.bought) return 'Drive west to Miller Farm (W from town), search the Main Barn, and press B on a find to make an offer.';
  if (!s.stats.sold) return 'Drive back to town and sell your find at a shop that buys its category.';
  if (!s.upgrades.prybar) return "Grab a pry bar at Bud's Motors ($150) - sealed crates hide good stuff.";
  if (!s.unlockedLocs.includes('salvage')) return 'Reach Lv 2 and buy a tip from Dusty Dave at the Pickers\' Hangout.';
  if (s.unlockedLocs.length < 3) return `Build relationships with owners (chat, buy fairly) to get tips on new places.`;
  if (s.level < 5) return 'Spend skill points (K), upgrade at Bud\'s, and keep picking. Reach level 5.';
  if (!s.partner) return s.level >= 6 && s.money >= 5000 ? 'Someone new is at the Pickers\' Hangout...' : 'Reach Lv 6 with $5,000 cash - word is a big-time picker wants a partner.';
  if (!s.upgrades.pickup) return 'Buy the Pickup Truck at Bud\'s ($6,000) to haul huge finds.';
  if (!s.shop) return `Buy the Old Hardware Store (west end of Main St) - Lv ${OWN_SHOP.reqLevel}, ${fmt(OWN_SHOP.price)}.`;
  if (!s.shop.manager) return 'Stock your shop and hire a manager to sell surplus while you pick.';
  if (s.unlockedLocs.length < LOCATIONS.length) return 'Unlock every location - the Collector\'s Warehouse awaits.';
  if (!s.milestones.legend) return `Reach $100,000 net worth (now ${fmt(netWorth())}) to become a Picker Legend.`;
  return 'You are a Picker Legend! Keep chasing the holy grails.';
}

// ---------- panel infrastructure ----------
export const isOpen = () => !!current;
export const panelKind = () => current?.kind;
export function closePanel() {
  if (current?.kind === 'customer') current.arg.c.serving = false;
  current = null;
  $('#panel').style.display = 'none';
  $('#panel').innerHTML = '';
  game.onPanelClose?.();
}
export function showPanel(kind, arg) {
  current = { kind, arg };
  $('#panel').style.display = 'flex';
  render();
  game.onPanelOpen?.();
}
function render() {
  const fn = PANELS[current.kind];
  const body = h('div', { class: 'pbody' });
  const { title, content, wide } = fn(current.arg, body);
  const box = h('div', { class: 'pbox' + (wide ? ' wide' : '') },
    h('div', { class: 'phead' }, h('h2', {}, title), btn('✕ Close [Esc]', closePanel, { cls: 'close' })),
    body);
  if (content) body.append(...[content].flat(Infinity).filter(c => c != null && c !== false));
  const scroll = $('#panel .pbody')?.scrollTop || 0;
  $('#panel').innerHTML = '';
  $('#panel').append(box);
  body.scrollTop = scroll;
}
const rerender = () => current && render();

function itemRow(it, extra) {
  const f = FIND_BY_ID[it.findId];
  return h('div', { class: 'row' },
    h('div', { class: 'grow' }, h('b', {}, f.name), ' ', chip(f.cat), h('span', { class: 'dim' }, ` ${CONDITIONS[it.cond].name}${it.restored ? ' (restored)' : ''} · ${f.size}u · paid ${fmt(it.paid)}`)),
    extra);
}

// ---------- panels ----------
const PANELS = {};

PANELS.shop = (id) => {
  const sh = SHOP_BY_ID[id];
  ensureDemand();
  const owned = [...G.s.cargo.map(i => [i, 'car']), ...G.s.garage.map(i => [i, 'garage'])];
  const buys = Object.keys(sh.rates).map(c => {
    const dem = G.s.demand[id][c];
    const arrow = dem >= 1.4 ? ' 🔥' : dem > 1.05 ? ' ▲' : dem < 0.92 ? ' ▼' : '';
    return h('span', { class: 'chip', style: `background:${catHex(c)}` }, `${catName(c)} ${Math.round(sh.rates[c] * dem * 100)}%${arrow}`);
  });
  const rows = owned.map(([it, where]) => {
    const offer = shopOffer(id, it);
    if (!offer) return itemRow(it, h('span', { class: 'dim' }, 'not interested'));
    const profit = offer - it.paid;
    const w = wantedBy(it);
    return itemRow(it, [
      w ? h('span', { class: 'wanted', title: `${w.who} pays ${fmt(requestPrice(w, it))} at the wanted board` }, '★ ') : null,
      h('span', { class: 'dim' }, where === 'garage' ? '(garage) ' : ''),
      h('span', { class: profit >= 0 ? 'good' : 'bad' }, `${fmt(offer)} `),
      btn('Haggle', () => {
        const ok = haggleShop(id, it.uid);
        if (ok === null) toast(`${sh.owner}: "We already talked price on that one today."`);
        else toast(ok ? `${sh.owner}: "Alright, alright... you drive a hard bargain."` : `${sh.owner}: "Now you're insulting me. Price just went down."`, ok ? 'good' : 'bad');
      }, { disabled: it.haggledDay === G.s.day, title: 'Push for ~15% more (risky). Once per day per item.' }),
      btn('Sell', () => sellToShop(id, it.uid), { cls: 'primary' }),
    ]);
  });
  const sellable = owned.filter(([it]) => shopOffer(id, it) > 0);
  return {
    title: sh.name,
    content: [
      h('p', {}, `${sh.owner} looks up from the counter. "What've you got for me?"`),
      h('div', {}, 'Buys: ', ...buys),
      G.s.rumor?.shop === id ? h('p', { class: 'tip' }, `Rumor is true - ${sh.owner} is hunting for ${catName(G.s.rumor.cat)} today!`) : null,
      h('h3', {}, 'Your stuff'),
      rows.length ? rows : h('p', { class: 'dim' }, 'You have nothing to sell. Go pick something!'),
      sellable.length ? h('div', {},
        btn(`Sell everything they want (${sellable.length}) for ${fmt(sellable.reduce((t, [it]) => t + shopOffer(id, it), 0))}`, () => {
          const n = sellable.length, total = sellable.reduce((t, [it]) => t + shopOffer(id, it), 0);
          for (const [it] of sellable) sellToShop(id, it.uid, true);
          toast(`Sold ${n} item${n > 1 ? 's' : ''} to ${sh.name} for ${fmt(total)}`, 'good');
        }, { cls: 'primary' }),
        sellable.some(([, w]) => w === 'car') && sellable.some(([, w]) => w === 'garage') ? btn('Sell just the vehicle load', () => {
          const car = sellable.filter(([, w]) => w === 'car'), total = car.reduce((t, [it]) => t + shopOffer(id, it), 0);
          for (const [it] of car) sellToShop(id, it.uid, true);
          toast(`Sold ${car.length} item${car.length > 1 ? 's' : ''} for ${fmt(total)}`, 'good');
        }) : null,
        sellable.some(([it]) => wantedBy(it)) ? h('p', { class: 'wanted' }, '★ Some of these are wanted on the collectors\' board - they pay more there.') : null) : null,
    ],
  };
};

PANELS.home = () => {
  const s = G.s;
  return {
    title: 'Home Sweet Home',
    content: [
      h('div', { class: 'cols' },
        h('div', {},
          h('h3', {}, 'Rest'),
          h('p', {}, `Sleeping ends the day: pays living costs (${fmt(15)}${s.shop?.manager ? ` + manager ${fmt(OWN_SHOP.managerWage)}` : ''}) and gas owed (${fmt(s.pendingGas)}), runs your shop, shifts shop demand. Locations restock every 3 days.`),
          btn('Sleep until tomorrow', () => { const rep = sleep(); showPanel('report', rep); }, { cls: 'primary' }),
          h('h3', {}, 'You'),
          btn(`Skills${s.skillPoints ? ` (${s.skillPoints} pts!)` : ''}`, () => showPanel('skills')),
          btn('Journal', () => showPanel('journal')),
          h('h3', {}, `Workbench ${s.workshop.length}/${benchSlots()}`),
          ...s.workshop.map(j => h('div', { class: 'row' }, h('div', { class: 'grow' }, `${FIND_BY_ID[j.item.findId].name}: ${RESTORE_JOBS[j.job].name}`), h('span', { class: 'dim' }, `${j.daysLeft} day${j.daysLeft > 1 ? 's' : ''} left`))),
          btn('Open the workbench', () => showPanel('workshop'), { cls: 'primary' }),
        ),
        h('div', {},
          h('h3', {}, `Garage storage ${garageUsed()}/${GARAGE_CAP}`),
          h('p', { class: 'dim' }, 'Shops in town can buy straight from your garage. Unload to free up vehicle space.'),
          btn('Unload everything from vehicle', () => {
            let moved = 0;
            for (const it of [...s.cargo]) {
              if (garageUsed() + FIND_BY_ID[it.findId].size > GARAGE_CAP) break;
              s.cargo.splice(s.cargo.indexOf(it), 1); s.garage.push(it); moved++;
            }
            if (moved < s.cargo.length + moved && s.cargo.length) toast('Garage is full!');
            save(); events.change();
          }, { disabled: !s.cargo.length }),
          h('h4', {}, 'In vehicle'),
          ...s.cargo.map(it => itemRow(it, btn('→ Garage', () => {
            if (garageUsed() + FIND_BY_ID[it.findId].size > GARAGE_CAP) return toast('Garage is full!');
            s.cargo.splice(s.cargo.indexOf(it), 1); s.garage.push(it); save(); events.change();
          }))),
          h('h4', {}, 'In garage'),
          ...s.garage.map(it => itemRow(it, btn('→ Vehicle', () => {
            if (cargoUsed() + FIND_BY_ID[it.findId].size > cargoCap()) return toast('Vehicle is full!');
            s.garage.splice(s.garage.indexOf(it), 1); s.cargo.push(it); save(); events.change();
          }))),
        )),
    ], wide: true,
  };
};

PANELS.report = (lines) => {
  const d = G.s.lastSummary;
  const stat = (label, value, cls = '') => h('div', { class: 'stat' }, h('div', { class: 'dim' }, label), h('b', { class: cls }, value));
  return {
    title: `Good morning - Day ${G.s.day}`,
    content: [
      d ? [h('h3', {}, `Day ${d.day} in review`),
        h('div', { class: 'stats' },
          stat('Net cash', `${d.net >= 0 ? '+' : ''}${fmt(d.net)}`, d.net >= 0 ? 'good' : 'bad'),
          stat('Sold', `${d.sold} for ${fmt(d.earned)}`),
          stat('Bought', `${d.bought} for ${fmt(d.spent)}`),
          stat('Best flip', d.best ? `${d.best.name} (${d.best.profit >= 0 ? '+' : ''}${fmt(d.best.profit)})` : '-'),
          stat('Driven', `${d.km.toFixed(1)} km`),
          stat('New catalog finds', String(d.newFinds)),
          stat('Detours', `${d.encounters} (diners, yard sales, cops...)`),
          d.levels ? stat('Levels gained', String(d.levels), 'good') : null)] : null,
      h('h3', {}, 'Overnight'),
      h('ul', {}, ...lines.map(l => h('li', {}, l))),
      h('p', {}, `Cash: ${fmt(G.s.money)}`), btn('Start the day', closePanel, { cls: 'primary' })],
  };
};

PANELS.skills = () => ({
  title: `Skills - ${G.s.skillPoints} point${G.s.skillPoints === 1 ? '' : 's'} to spend`,
  content: [
    ...Object.entries(SKILLS).map(([k, sk]) => h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('b', {}, `${sk.name} ${G.s.skills[k]}/${SKILL_MAX}`), h('div', { class: 'dim' }, sk.desc),
        h('div', { class: 'bar' }, h('div', { style: `width:${G.s.skills[k] / SKILL_MAX * 100}%` }))),
      btn('+1', () => spendSkill(k), { disabled: !G.s.skillPoints || G.s.skills[k] >= SKILL_MAX, cls: 'primary' }))),
    h('p', { class: 'dim' }, `Lift limit: ${Math.round(liftLimit())}kg. Earn points by levelling up (XP from profit, discoveries, milestones).`),
  ],
});

PANELS.dealer = () => ({
  title: "Bud's Motors & Supply",
  content: [
    h('p', {}, `"Howdy! Need gear or wheels? Everything's negotiable." Current ride: ${vehicle().name} (${cargoCap()} cargo, max item size ${vehicle().maxSize}u).`),
    ...UPGRADES.map(u => {
      const owned = G.s.upgrades[u.id];
      const locked = u.needs === 'partner' && !G.s.partner;
      return h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('b', {}, u.name), ' ', h('span', { class: 'dim' }, u.desc)),
        owned ? h('span', { class: 'good' }, 'Owned') :
          btn(locked ? 'Need partner' : `Haggle (asks ${fmt(u.cost)})`, () => showPanel('deal', {
            who: 'Bud', P: PERSONAS.horsetrader, title: `Bud's lot: ${u.name}`,
            goods: [{ name: u.name, desc: u.desc, ask: u.cost }],
            greeting: `"${u.name}? Fine choice. ${fmt(u.cost)} and she's yours."`,
            onBought: price => { const err = buyUpgrade(u.id, price); toast(err || `Bought ${u.name} for ${fmt(price)}!`, err ? 'bad' : 'good'); },
            back: () => showPanel('dealer'), selfPay: true,
          }), { disabled: locked || G.s.money < u.cost * 0.5, cls: 'primary' }));
    }),
  ],
});

PANELS.owner = (locId) => {
  const L = LOCATION_BY_ID[locId];
  const r = getRel(locId);
  const chatted = G.s.chattedDay[locId] === G.s.day;
  const gifted = G.s.chattedDay[locId + ':gift'] === G.s.day;
  const lines = {
    miller: ['"Been farmin\' this land since Ike was president."', '"Don\'t mind the chickens. Or the smell."', '"My daddy kept everything. EVERYTHING."'],
    salvage: ['"If it\'s got wheels or once did, it\'s here somewhere."', '"Watch your step, there\'s a pit back there."', '"Everything\'s for sale except the dog."'],
    hargrove: ['"Harold collected the strangest things, God rest him."', '"Please do wipe your feet, dear."', '"Some of this belonged to my grandmother."'],
    drivein: ['"Last picture show was in \'89. Sad night."', '"The popcorn machine still works. Probably."', '"Neon don\'t make itself, you know."'],
    compound: ['"You\'re late, picker. Three minutes."', '"Everything here has a story. Most are classified."', '"Don\'t touch the red crates."'],
    warehouse: ['"My father spent sixty years filling this place."', '"Handle the vault items with care, please."', '"The family wants it to go to people who\'ll love it."'],
  }[locId];
  const nextTip = L.tips.find(t => !G.s.tipsGiven[locId + ':' + t.unlocks]);
  return {
    title: L.owner,
    content: [
      h('p', {}, h('b', {}, L.name), ` · Relationship: ${relLevelName(r)} (${Math.floor(r)}/100)`),
      h('div', { class: 'bar' }, h('div', { style: `width:${r}%` })),
      h('p', { class: 'dim' }, 'Raise it by chatting, bringing coffee, and buying things (paying close to asking helps; lowballing hurts). Higher relationship = lower prices and more buildings.'),
      h('div', {},
        btn(chatted ? 'Chatted today' : 'Chat', () => {
          G.s.chattedDay[locId] = G.s.day; addRel(locId, 3);
          toast(`${L.owner}: ${lines[Math.floor(Math.random() * lines.length)]}`); save(); events.change();
        }, { disabled: chatted }),
        btn(gifted ? 'Already brought coffee' : 'Bring coffee & donuts ($25)', () => {
          G.s.money -= 25; G.s.chattedDay[locId + ':gift'] = G.s.day; addRel(locId, 4);
          toast(`${L.owner}: "Well aren't you thoughtful."`, 'good'); save(); events.change();
        }, { disabled: gifted || G.s.money < 25 })),
      h('h3', {}, 'Buildings'),
      ...L.buildings.map(b => h('div', { class: 'row' }, h('div', { class: 'grow' }, b.name),
        r >= b.unlockAt ? h('span', { class: 'good' }, 'Open to you') : h('span', { class: 'bad' }, `Needs ${b.unlockAt}`))),
      nextTip ? h('p', { class: 'tip' }, `${L.owner} seems to know a place worth visiting... (relationship ${nextTip.rel})`) : null,
    ],
  };
};

// Haggle: opened from an interior when you press B on a find.
// Haggle: opened from an interior when you press B on a find (or on a bundle pile).
PANELS.haggle = ({ items, onBought }) => {
  const locId = locOf(items[0]);
  const L = LOCATION_BY_ID[locId], P = personaOf(locId);
  const n = items.length, bundle = n > 1;
  const mem = getMem(items);
  const fullAsk = bundle ? bundleAsk(items) : askingPrice(items[0]);
  const st = current.state ||= {
    ask: mem ? mem.ask : fullAsk, patience: mem ? mem.patience : P.patience, offer: null, done: !!(mem && mem.patience <= 0), bluffed: !!mem?.bluffed,
    msg: mem && mem.patience <= 0 ? `"I said not today."` : mem ? `"Back again? Still ${fmt(mem.ask)}, like I said."` : bundle ? `"The whole lot? I'd do ${fmt(fullAsk)} for all ${n}."` : tellFor(items[0]),
  };
  if (st.offer == null) st.offer = Math.max(5, Math.round(st.ask * 0.75 / 5) * 5);
  const ests = items.map(estimate);
  const estLo = ests.reduce((t, e) => t + e.lo, 0), estHi = ests.reduce((t, e) => t + e.hi, 0);
  const carryErr = canCarry(items);
  const remember = () => setMem(items, st.ask, st.patience, st.bluffed);
  const content = [
    h('p', { class: 'dim' }, `${L.owner} · ${P.name}: ${P.desc}`),
    bundle
      ? h('div', {}, ...items.map((it, i) => { const f = FIND_BY_ID[it.findId]; return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, f.name), ' ', chip(f.cat), wantedBy(it) ? h('span', { class: 'good' }, ' wanted!') : null), h('span', { class: 'dim' }, `est ${fmt(ests[i].lo)}-${fmt(ests[i].hi)} · ask ${fmt(askingPrice(it))}`)); }),
        h('p', {}, `Bundle: ${n} items, est. total ${fmt(estLo)} - ${fmt(estHi)} · separately they'd ask ${fmt(items.reduce((t, it) => t + askingPrice(it), 0))} (bundle discount ${Math.round(bundleDiscount(locId, n) * 100)}%)`))
      : h('p', {}, h('b', {}, FIND_BY_ID[items[0].findId].name), ' ', chip(FIND_BY_ID[items[0].findId].cat),
        ` · est. ${fmt(estLo)} - ${fmt(estHi)} · condition ${ests[0].showCond ? CONDITIONS[items[0].cond].name : '?'}`,
        isAttached(items[0]) ? h('span', { class: 'bad' }, ' · sentimental value') : null),
    h('p', {}, `${L.owner} wants `, h('b', { class: 'ask' }, fmt(st.ask)), '. Patience: ', '●'.repeat(Math.max(0, st.patience)) + '○'.repeat(Math.max(0, P.patience - st.patience))),
  ];
  if (st.msg) content.push(h('p', { class: 'npc' }, st.msg));
  if (st.done) { content.push(btn('Back to picking', closePanel, { cls: 'primary' })); return { title: bundle ? `Bundle offer (${n} items)` : 'Make an offer', content }; }
  if (carryErr) content.push(h('p', { class: 'bad' }, carryErr));
  const val = h('b', {}, fmt(st.offer));
  const chance = h('span', { class: 'dim' });
  const upd = () => { val.textContent = fmt(st.offer); const c = acceptChance(locId, st.offer, st.ask, n); chance.textContent = ` (gut feeling: ${c > 0.85 ? 'sure thing' : c > 0.55 ? 'likely' : c > 0.25 ? 'maybe' : c > 0 ? 'long shot' : 'no way'})`; };
  const slider = h('input', { type: 'range', min: Math.max(5, Math.round(st.ask * 0.3)), max: st.ask, step: 5, value: st.offer,
    oninput: e => { st.offer = +e.target.value; upd(); } });
  upd();
  const buy = (price) => {
    if (carryErr) return;
    if (G.s.money < price) { st.msg = `"You don't have that kind of cash, friend."`; rerender(); return; }
    buyBundle(items, price);
    st.done = true;
    st.msg = `"${['Pleasure doing business.', 'Deal. Take good care of it.', 'Sold! Don\'t tell my wife what I let it go for.'][Math.floor(Math.random() * 3)]}" - bought ${bundle ? `all ${n}` : ''} for ${fmt(price)}.`;
    onBought();
    rerender();
  };
  const refuse = () => {
    for (const it of items) if (!bundle) G.s.refused[it.uid] = G.s.day;
    save();
    st.msg = bundle ? `"Forget it. I'm not haggling over that pile anymore today." (Try them one at a time.)` : `"Forget it. That one's not for sale today."`;
    st.done = true;
  };
  const lose = (amount = 1) => { st.patience -= amount; if (st.patience <= 0) refuse(); remember(); };
  content.push(
    h('div', { class: 'slider' }, 'Your offer: ', val, chance, slider),
    h('div', {},
      btn('Make offer', () => {
        if (st.offer >= st.ask) return buy(st.ask);
        if (Math.random() < acceptChance(locId, st.offer, st.ask, n)) return buy(st.offer);
        const lowball = st.offer < st.ask * 0.5;
        if (lowball) addRel(locId, -1);
        lose(P.firm && st.offer < st.ask * 0.7 ? 2 : 1);
        if (!st.done) {
          const counter = Math.max(st.offer + 5, Math.round((st.ask - (st.ask - st.offer) * P.move) / 5) * 5);
          st.ask = Math.min(st.ask, counter);
          st.msg = lowball ? `"Now you're just insulting me. ${fmt(st.ask)}, take it or leave it."` : `"No way. I could maybe do ${fmt(st.ask)}."`;
          st.offer = Math.min(st.offer, st.ask);
          remember();
        }
        rerender();
      }, { cls: 'primary', disabled: !!carryErr }),
      btn(`Pay ${fmt(st.ask)}`, () => buy(st.ask), { disabled: !!carryErr }),
      btn('Walk away (bluff)', () => {
        // The classic: head for the door and see if they call you back.
        if (!st.bluffed && Math.random() < P.bluff * (0.6 + st.offer / st.ask * 0.4)) {
          st.bluffed = true;
          st.ask = Math.max(st.offer, Math.round((st.offer + (st.ask - st.offer) * 0.35) / 5) * 5);
          st.offer = st.ask;
          st.msg = `"Hold on, hold on! ...Fine. ${fmt(st.ask)}, final offer."`;
          remember();
        } else {
          st.bluffed = true;
          lose();
          if (!st.done) { st.msg = `"Suit yourself." (${L.owner} will remember ${fmt(st.ask)} if you come back today.)`; st.done = true; }
        }
        rerender();
      }, { disabled: !!carryErr || st.bluffed, title: 'They might call you back with a better price... or let you walk.' }),
      btn('Leave it', () => { remember(); closePanel(); })),
    h('p', { class: 'dim' }, `Cash: ${fmt(G.s.money)} · Cargo ${cargoUsed()}/${cargoCap()}`),
  );
  return { title: bundle ? `Bundle offer (${n} items)` : 'Make an offer', content };
};

// Deal: the universal "pick it, then haggle" screen for anything that isn't a barn find -
// diner menus, the bar, a cop's trunk, yard sales, hangout tips, minigame prizes, Bud's lot.
// d = { who, P (persona), title, goods: [{ name, desc, ask, item? }], greeting, onBought(price) (cash is already
//       taken unless selfPay), onRefuse(), refuseMsg, mustSettle (no walking away), back(), memKey }
const dealMem = {};
PANELS.deal = (d) => {
  const P = d.P, n = d.goods.length;
  const disc = n > 1 ? Math.min(0.15, 0.05 * (n - 1)) + P.bundleDisc : 0;
  const full = Math.round(d.goods.reduce((t, g) => t + g.ask, 0) * (1 - disc));
  const mk = d.memKey && `${d.memKey}:${d.goods.map(g => g.name).sort().join('+')}:${G.s.day}`;
  const mem = mk && dealMem[mk];
  if (mem && !current.state) current.state = { ...mem, offer: null, done: mem.patience <= 0, msg: mem.patience <= 0 ? '"I said we\'re done."' : `"Back again? ${fmt(mem.ask)}, like I said."` };
  const st = current.state ||= { ask: full, patience: P.patience, offer: null, done: false, bluffed: false,
    msg: d.greeting || (n > 1 ? `"All ${n}? Call it ${fmt(full)}."` : `"${fmt(full)}, and that's a fair price."`) };
  const title = d.title || (n > 1 ? `Bundle with ${d.who} (${n})` : `Deal with ${d.who}`);
  const leave = () => { remember(); d.back ? d.back() : closePanel(); };
  const remember = () => { if (mk && !st.paid) dealMem[mk] = { ask: st.ask, patience: st.patience, bluffed: st.bluffed }; };
  const content = [
    h('p', { class: 'dim' }, `${d.who} · ${P.name}: ${P.desc}`),
    ...d.goods.map(g => {
      const f = g.item && FIND_BY_ID[g.item.findId];
      const e = g.item && estimate(g.item);
      return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, g.name), ' ', f ? chip(f.cat) : null, h('div', { class: 'dim' }, g.desc || '')),
        h('span', { class: 'dim' }, `${e ? `est ${fmt(e.lo)}-${fmt(e.hi)} · ` : ''}ask ${fmt(g.ask)}`));
    }),
    n > 1 ? h('p', { class: 'dim' }, `Bundle discount ${Math.round(disc * 100)}%`) : null,
  ];
  if (full <= 0) {
    content.push(h('p', { class: 'npc' }, st.msg));
    if (st.done) content.push(btn('Done', leave, { cls: 'primary' }));
    else content.push(btn('Take it (on the house)', () => { st.done = true; st.msg = '"Enjoy."'; d.onBought(0); if (current?.arg === d) rerender(); }, { cls: 'primary' }));
    return { title, content };
  }
  content.push(h('p', {}, `${d.who} wants `, h('b', { class: 'ask' }, fmt(st.ask)), '. Patience: ', '●'.repeat(Math.max(0, st.patience)) + '○'.repeat(Math.max(0, P.patience - st.patience))));
  if (st.msg) content.push(h('p', { class: 'npc' }, st.msg));
  if (st.done) { content.push(btn(d.mustSettle ? 'Back on the road' : 'Done', leave, { cls: 'primary' })); return { title, content }; }
  if (st.offer == null) st.offer = Math.max(1, Math.round(st.ask * 0.75));
  const step = st.ask >= 200 ? 5 : 1;
  const val = h('b', {}, fmt(st.offer));
  const chance = h('span', { class: 'dim' });
  const upd = () => { val.textContent = fmt(st.offer); const c = acceptChanceP(P, st.offer, st.ask); chance.textContent = ` (gut feeling: ${c > 0.85 ? 'sure thing' : c > 0.55 ? 'likely' : c > 0.25 ? 'maybe' : c > 0 ? 'long shot' : 'no way'})`; };
  const slider = h('input', { type: 'range', min: Math.max(1, Math.round(st.ask * 0.3)), max: st.ask, step, value: st.offer, oninput: e => { st.offer = +e.target.value; upd(); } });
  upd();
  const buy = price => {
    if (G.s.money < price) { st.msg = `"You don't have that kind of cash, friend."`; rerender(); return; }
    st.done = true; st.paid = true; if (mk) delete dealMem[mk];
    if (!d.selfPay) G.s.money -= price;
    st.msg = `"${['Pleasure doing business.', 'Deal.', 'Sold!', 'Done and done.'][Math.floor(Math.random() * 4)]}" - paid ${fmt(price)}.`;
    d.onBought(price);
    if (current?.arg === d) rerender();
  };
  const lose = (k = 1) => {
    st.patience -= k;
    if (st.patience <= 0) { st.done = true; st.msg = d.refuseMsg || `"That's it, we're done here."`; d.onRefuse?.(); }
    remember();
  };
  content.push(
    h('div', { class: 'slider' }, 'Your offer: ', val, chance, slider),
    h('div', {},
      btn('Make offer', () => {
        if (st.offer >= st.ask) return buy(st.ask);
        if (Math.random() < acceptChanceP(P, st.offer, st.ask)) return buy(st.offer);
        lose(P.firm && st.offer < st.ask * 0.7 ? 2 : 1);
        if (!st.done) {
          st.ask = Math.min(st.ask, Math.max(st.offer + step, Math.round(st.ask - (st.ask - st.offer) * P.move)));
          st.msg = st.offer < st.ask * 0.5 ? `"Don't insult me. ${fmt(st.ask)}."` : `"Can't do that. ${fmt(st.ask)}."`;
          st.offer = Math.min(st.offer, st.ask);
        }
        remember(); rerender();
      }, { cls: 'primary' }),
      btn(`Pay ${fmt(st.ask)}`, () => buy(st.ask)),
      d.mustSettle ? null : btn('Walk away (bluff)', () => {
        if (!st.bluffed && Math.random() < P.bluff * (0.6 + st.offer / st.ask * 0.4)) {
          st.bluffed = true;
          st.ask = Math.max(st.offer, Math.round(st.offer + (st.ask - st.offer) * 0.35));
          st.offer = st.ask;
          st.msg = `"Hey, hey - come back. ${fmt(st.ask)}, final."`;
        } else { st.bluffed = true; st.done = true; st.msg = '"Suit yourself."'; }
        remember(); rerender();
      }, { disabled: st.bluffed }),
      d.mustSettle ? null : btn('Leave it', leave)),
    h('p', { class: 'dim' }, `Cash: ${fmt(G.s.money)}`),
  );
  return { title, content };
};

PANELS.ownshop = () => {
  const s = G.s;
  if (!s.shop) {
    return {
      title: 'Old Hardware Store - FOR SALE',
      content: [
        h('p', {}, 'Your own storefront! Stock it with your finds and sell at retail - customers pay well above what other shops offer. Hire a manager and they\'ll keep the shelves stocked and sell surplus to the other stores every night.'),
        h('ul', {},
          h('li', { class: s.level >= OWN_SHOP.reqLevel ? 'good' : 'bad' }, `Level ${OWN_SHOP.reqLevel} (you: ${s.level})`),
          h('li', { class: s.partner ? 'good' : 'bad' }, 'A partner (the bank likes stability)'),
          h('li', { class: s.money >= OWN_SHOP.price ? 'good' : 'bad' }, `${fmt(OWN_SHOP.price)} (you: ${fmt(s.money)})`)),
        btn('Buy the store', () => { const err = buyOwnShop(); toast(err || 'The store is yours! Stock the shelves.', err ? 'bad' : 'gold'); }, { cls: 'primary' }),
      ],
    };
  }
  const sh = s.shop;
  const owned = [...s.cargo.map(i => [i, s.cargo]), ...s.garage.map(i => [i, s.garage]), ...sh.storage.map(i => [i, sh.storage])];
  const chance = sellChance(sh.markup, sh.rep);
  const move = (it, from, to) => { from.splice(from.indexOf(it), 1); to.push(it); save(); events.change(); };
  return {
    title: 'Your Picks Emporium',
    wide: true,
    content: [
      h('p', { class: 'dim' }, 'Customers browse your floor live while you\'re in the shop and bring offers to the counter; the overnight sim still runs while you\'re out picking.'),
      h('p', {}, `Reputation ${sh.rep.toFixed(1)}/10 · ${sh.sales} sales · lifetime revenue ${fmt(sh.revenue)} · ~${3 + Math.floor(sh.rep)} customers/day`),
      h('div', { class: 'slider' }, `Price markup: ${sh.markup.toFixed(2)}x true value (each display item sells ~${Math.round(chance * 100)}% per customer visit)`,
        h('input', { type: 'range', min: 1.0, max: 2.2, step: 0.05, value: sh.markup, onchange: e => { sh.markup = +e.target.value; save(); rerender(); } })),
      h('div', { class: 'cols' },
        h('div', {},
          h('h3', {}, `On display ${sh.display.length}/${sh.slots}`),
          ...sh.display.map(it => itemRow(it, [h('span', { class: 'good' }, fmt(shopPrice(it)) + ' '), btn('Take down', () => {
            if (sh.storage.length >= OWN_SHOP.storageCap) return toast('Storage full');
            move(it, sh.display, sh.storage);
          })])),
          sh.slots < OWN_SHOP.maxSlots ? btn(`Add ${OWN_SHOP.slotUpgradeAmount} display slots (${fmt(OWN_SHOP.slotUpgradeCost)})`, () => {
            s.money -= OWN_SHOP.slotUpgradeCost; sh.slots += OWN_SHOP.slotUpgradeAmount; save(); events.change();
          }, { disabled: s.money < OWN_SHOP.slotUpgradeCost }) : null,
          h('h3', {}, 'Manager'),
          sh.manager
            ? [h('p', { class: 'good' }, `Manager hired (${fmt(OWN_SHOP.managerWage)}/day). Each night they restock empty display slots (best items first, from shop storage then your garage) and sell everything left in storage/garage to the best-paying town shop.`),
              btn('Let the manager go', () => { sh.manager = false; save(); events.change(); })]
            : [h('p', { class: 'dim' }, 'A manager restocks displays and sells your surplus to the other stores automatically every night - so you can just pick.'),
              btn(`Hire manager (${fmt(OWN_SHOP.managerWage)}/day)`, () => { sh.manager = true; milestone('manager'); checkMilestones(); save(); events.change(); }, { cls: 'primary' })],
        ),
        h('div', {},
          h('h3', {}, 'Stock from your vehicle / garage / storage'),
          owned.length ? null : h('p', { class: 'dim' }, 'Nothing to stock.'),
          ...owned.map(([it, arr]) => itemRow(it, [
            h('span', { class: 'dim' }, arr === sh.storage ? '(storage) ' : arr === s.garage ? '(garage) ' : '(vehicle) '),
            h('span', { class: 'good' }, fmt(shopPrice(it)) + ' '),
            btn('Display', () => move(it, arr, sh.display), { disabled: sh.display.length >= sh.slots, cls: 'primary' }),
            arr !== sh.storage ? btn('Store', () => sh.storage.length < OWN_SHOP.storageCap ? move(it, arr, sh.storage) : toast('Storage full')) : null,
          ])),
        )),
    ],
  };
};

PANELS.map = () => {
  const s = G.s;
  const cv = h('canvas', { width: 520, height: 520, class: 'map' });
  const ctx = cv.getContext('2d');
  const S = 520 / 2000, toC = (x, z) => [260 + x * S, 260 + z * S];
  ctx.fillStyle = '#5d7550'; ctx.fillRect(0, 0, 520, 520);
  ctx.strokeStyle = '#333'; ctx.lineWidth = 3;
  const exits = { W: [-100, 0], E: [100, 0], N: [0, -50], S: [0, 50] }, map = { miller: 'W', salvage: 'E', hargrove: 'S', drivein: 'S', compound: 'N', warehouse: 'E' };
  for (const L of LOCATIONS) { ctx.beginPath(); ctx.moveTo(...toC(...exits[map[L.id]])); ctx.lineTo(...toC(...L.pos)); ctx.stroke(); }
  ctx.fillStyle = '#ccc'; const [tx, tz] = toC(-110, -60); ctx.fillRect(tx, tz, 220 * S, 120 * S);
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.fillText('HOME TOWN', 260, 248);
  for (const L of LOCATIONS) {
    const [x, y] = toC(...L.pos); const un = s.unlockedLocs.includes(L.id);
    ctx.fillStyle = un ? '#e8c060' : '#555'; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
    ctx.fillStyle = un ? '#fff' : '#aaa'; ctx.fillText(un ? L.name : '???', x, y - 17);
  }
  ctx.font = 'bold 11px sans-serif';
  for (const D of DINERS) { const r = game.overworld.roadSpot(D.road, D.t, D.side * 18); const [x, y] = toC(r.x, r.z); ctx.fillStyle = '#c04040'; ctx.fillRect(x - 5, y - 5, 10, 10); }
  for (const y0 of game.overworld.yardSites()) { const [x, y] = toC(y0.x, y0.z); ctx.fillStyle = '#ffd040'; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x - 6, y + 5); ctx.fill(); }
  ctx.font = 'bold 13px sans-serif';
  const tgt = currentTarget();
  if (tgt) { const [x, y] = toC(tgt.x, tgt.z); ctx.strokeStyle = tgt.explicit ? '#ff4040' : '#ffd040'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y - 18); ctx.lineTo(x, y - 4); ctx.stroke(); }
  cv.style.cursor = 'crosshair';
  cv.title = 'Click a place to track it';
  cv.addEventListener('click', e => {
    const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) * 520 / r.width, my = (e.clientY - r.top) * 520 / r.height;
    let best = null, bd = 22;
    for (const d of destinations()) { const [x, y] = toC(d.x, d.z); const dd = Math.hypot(x - mx, y - my); if (dd < bd) { bd = dd; best = d; } }
    if (best) { setWaypoint(best); rerender(); }
  });
  const p = game.playerPos();
  if (p) { const [x, y] = toC(p.x, p.z); ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); }
  const canTravel = game.mode === 'world';
  const travel = (where, x, z) => {
    const p = game.playerPos(); const dist = Math.hypot(p.x - x, p.z - z);
    return [Math.round(dist / 1000 * 6 * 1.2), () => { G.s.stats.km += dist / 1000; G.s.pendingGas += dist / 1000 * 6 * 1.2; game.fastTravel(where); closePanel(); }];
  };
  const rows = [];
  const track = id => { const d = destById(id); if (!d) return null; const on = G.s.waypoint?.id === id; return btn(on ? '📍 Tracking' : 'Track', () => { setWaypoint(on ? null : d); rerender(); }, { cls: on ? 'tracked' : '' }); };
  rows.push(h('p', { class: 'dim' }, 'Click a place on the map (or Track) to point your compass at it. N opens suggested missions.'));
  { const [cost, go] = travel('town', -70, -8); rows.push(h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, 'Home Town')), btn(`Fast travel (gas ${fmt(cost)})`, go, { disabled: !canTravel }))); }
  for (const L of LOCATIONS) {
    const un = s.unlockedLocs.includes(L.id);
    const [cost, go] = travel(L.id, ...L.pos);
    rows.push(h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('b', {}, un ? L.name : '??? (locked)'), h('div', { class: 'dim' }, un ? `Owner: ${L.owner} · ${relLevelName(getRel(L.id))} · Tier ${L.tier} · ${Object.keys(L.cats).map(catName).join(', ')}` : L.unlock.hint)),
      un ? track('loc:' + L.id) : null,
      un ? btn(`Fast travel (gas ${fmt(cost)})`, go, { disabled: !canTravel }) : null));
  }
  for (const D of DINERS) {
    const r = game.overworld.roadSpot(D.road, D.t, 0);
    const [cost, go] = travel({ x: r.x, z: r.z, heading: Math.atan2(LOCATION_BY_ID[D.road].pos[0] - r.x, LOCATION_BY_ID[D.road].pos[1] - r.z) }, r.x, r.z);
    rows.push(h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, `☕ ${D.name}`), h('div', { class: 'dim' }, `Diner · gossip about ${D.area.map(id => LOCATION_BY_ID[id].name).join(' & ')}`)),
      track('diner:' + D.id),
      btn(`Fast travel (gas ${fmt(cost)})`, go, { disabled: !canTravel })));
  }
  rows.push(h('p', { class: 'dim' }, '▲ yellow triangles: today\'s yard sales. ■ red squares: roadside diners. The Rusty Nail bar is at the east end of Main St.'));
  return { title: 'County Map', wide: true, content: [h('div', { class: 'cols' }, cv, h('div', {}, ...rows, canTravel ? null : h('p', { class: 'dim' }, 'Leave the building to travel.')))] };
};

PANELS.missions = () => {
  const list = missions();
  const wp = G.s.waypoint;
  const groups = {};
  for (const d of destinations()) (groups[d.group] ||= []).push(d);
  return {
    title: 'Missions & Waypoints', wide: true,
    content: [
      h('div', { class: 'row' }, h('div', { class: 'grow' }, wp ? h('span', { class: 'tracked' }, `📍 Tracking: ${wp.label}`) : h('span', { class: 'dim' }, 'Nothing tracked.')),
        wp ? btn('Clear', () => { setWaypoint(null); rerender(); }) : null,
        btn(G.s.autoGoal ? 'Auto-point at next goal: ON' : 'Auto-point at next goal: OFF', () => { G.s.autoGoal = !G.s.autoGoal; save(); events.change(); }, { title: 'When nothing is tracked, the compass points at your next goal.' })),
      h('div', { class: 'cols' },
        h('div', {}, h('h3', {}, 'Suggested'),
          ...(list.length ? list.map(m => h('div', { class: 'row mission' },
            h('div', { class: 'grow' }, h('span', { class: 'kind' }, m.kind), h('b', {}, m.title), h('div', { class: 'dim' }, m.desc)),
            m.dest ? btn(wp?.id === m.dest.id ? '📍 Tracking' : 'Track', () => { setWaypoint(m.dest); closePanel(); }, { cls: 'primary' }) : null))
            : [h('p', { class: 'dim' }, 'Nothing pressing. Go pick something!')])),
        h('div', {}, h('h3', {}, 'All places'),
          ...Object.entries(groups).map(([g, ds]) => h('div', {}, h('div', { class: 'dim' }, g),
            ...ds.map(d => h('div', { class: 'row' }, h('div', { class: 'grow' }, d.label, d.note ? h('span', { class: 'dim' }, ` · ${d.note}`) : null),
              btn(wp?.id === d.id ? '📍' : 'Track', () => { setWaypoint(wp?.id === d.id ? null : d); rerender(); }))))))),
    ],
  };
};

PANELS.inventory = () => ({
  title: `Inventory - ${vehicle().name} ${cargoUsed()}/${cargoCap()}`,
  content: [
    h('h3', {}, 'In vehicle'),
    G.s.cargo.length ? G.s.cargo.map(it => { const e = estimate(it); return itemRow(it, h('span', {}, `est ${fmt(e.lo)}-${fmt(e.hi)}`)); }) : h('p', { class: 'dim' }, 'Empty.'),
    h('h3', {}, `Garage ${garageUsed()}/${GARAGE_CAP}`),
    G.s.garage.length ? G.s.garage.map(it => { const e = estimate(it); return itemRow(it, h('span', {}, `est ${fmt(e.lo)}-${fmt(e.hi)}`)); }) : h('p', { class: 'dim' }, 'Empty.'),
  ],
});

PANELS.journal = () => {
  const s = G.s;
  const total = FINDS.length, seen = FINDS.filter(f => s.catalog[f.id]).length, got = FINDS.filter(f => s.catalog[f.id]?.bought).length;
  return {
    title: 'Picker\'s Journal', wide: true,
    content: [
      h('p', { class: 'tip' }, 'Next: ' + goalHint()),
      h('div', { class: 'cols' },
        h('div', {},
          h('h3', {}, 'Milestones'),
          ...MILESTONES.map(m => h('div', { class: 'row ' + (s.milestones[m.id] ? 'good' : 'dim') }, (s.milestones[m.id] ? '✓ ' : '○ ') + m.name + ' - ' + m.desc)),
          h('h3', {}, 'Stats'),
          h('div', {}, `Net worth: ${fmt(netWorth())} · Days: ${s.day} · Driven: ${s.stats.km.toFixed(1)} km`),
          h('div', {}, `Bought ${s.stats.bought} (${fmt(s.stats.spent)}) · Sold ${s.stats.sold} (${fmt(s.stats.earned)})`),
          h('div', {}, `Best flip: ${s.stats.bestSale || '-'}`),
          h('h3', {}, 'Gossip notebook'),
          ...(s.notes.length ? s.notes.map(n => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('span', { class: 'dim' }, `Day ${n.day} · `), n.text),
            n.dest && destById(n.dest) ? btn('Track', () => { setWaypoint(destById(n.dest)); rerender(); }) : null)) : [h('div', { class: 'dim' }, 'Buy a coffee at a roadside diner or a drink at the Rusty Nail and the locals start talking.')]),
          h('div', {}, 'Relationships: ', ...LOCATIONS.filter(L => s.unlockedLocs.includes(L.id)).map(L => `${L.owner} ${Math.floor(getRel(L.id))} · `)),
          h('div', { style: 'margin-top:12px' }, btn(current.armed ? 'Really erase everything? Click again' : 'Reset save (start over)', () => { if (current.armed) { resetSave(); location.reload(); } else { current.armed = true; rerender(); } }, { cls: 'danger' }))),
        h('div', {},
          h('h3', {}, `Catalog ${got}/${total} bought · ${seen}/${total} seen`),
          ...Object.keys(CATEGORIES).map(c => h('div', { class: 'catgrp' }, chip(c), ' ',
            ...FINDS.filter(f => f.cat === c).map(f => {
              const e = s.catalog[f.id];
              return h('span', { class: 'cat ' + (e?.bought ? 'got' : e ? 'seen' : ''), title: e ? `${f.name} - ${RARITY[f.rarity].name}${e.best ? ` - best sale ${fmt(e.best)}` : ''}` : '???' },
                e ? f.name : '???');
            }))))),
    ],
  };
};

PANELS.requests = () => {
  const s = G.s;
  const owned = [...s.cargo, ...s.garage, ...(s.shop ? s.shop.storage : [])];
  return {
    title: "Collectors' Wanted Board",
    content: [
      h('p', {}, 'Collectors pin up what they\'re hunting for and pay well over shop prices. New requests appear as days pass; they ask for things from places you can reach. Look for ★ WANTED when you inspect a find.'),
      s.requests.length ? null : h('p', { class: 'dim' }, 'The board is empty. Check back tomorrow.'),
      ...s.requests.map(r => {
        const matches = owned.filter(it => requestMatches(r, it));
        return h('div', { class: 'card', style: 'margin-bottom:10px' },
          h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, r.who), ' wants ', h('b', { class: 'wanted' }, requestLabel(r)),
            r.cat ? ' ' : null, r.cat ? chip(r.cat) : r.findId ? chip(FIND_BY_ID[r.findId].cat) : null),
            h('span', { class: 'dim' }, `pays ${r.mult}x value · ${r.expires - s.day + 1} day${r.expires - s.day ? 's' : ''} left`)),
          matches.length ? matches.map(it => itemRow(it, [h('span', { class: 'good' }, fmt(requestPrice(r, it)) + ' '),
            btn('Deliver', () => {
              if (s.shop && s.shop.storage.includes(it)) { s.shop.storage.splice(s.shop.storage.indexOf(it), 1); s.garage.push(it); }
              fulfillRequest(r.id, it.uid);
            }, { cls: 'primary' })]))
            : h('p', { class: 'dim' }, 'You don\'t have anything that fits.'));
      }),
    ],
  };
};

PANELS.workshop = () => {
  const s = G.s;
  const items = [...s.cargo, ...s.garage];
  const busy = s.workshop.length >= benchSlots();
  return {
    title: 'Home Workbench', wide: true,
    content: [
      h('p', {}, `Restore finds to raise their condition (and value). Jobs finish overnight when you sleep. The cost is added to what you paid, so profits stay honest. Restoration skill: ${skill('restore')} (K to train).`),
      h('p', { class: 'dim' }, `${RESTORE_JOBS.clean.name}: +1 condition, ${Math.round(restoreChance('clean') * 100)}% success, never makes it worse. ${RESTORE_JOBS.full.name}: +2 condition, ${Math.round(restoreChance('full') * 100)}% success, can botch. Collectors of ${PURIST_CATS.map(catName).join(' and ')} prefer original paint, so a full resto takes 20% off those.`),
      h('h3', {}, `On the bench ${s.workshop.length}/${benchSlots()}`),
      s.workshop.length ? s.workshop.map(j => itemRow(j.item, h('span', { class: 'dim' }, `${RESTORE_JOBS[j.job].name} · ${j.daysLeft} day(s)`))) : h('p', { class: 'dim' }, 'Bench is free.'),
      benchSlots() < 2 ? h('p', { class: 'dim' }, "Bud's sells a second workbench.") : null,
      h('h3', {}, 'Your finds'),
      items.length ? null : h('p', { class: 'dim' }, 'Nothing to work on.'),
      ...items.map(it => itemRow(it, Object.keys(RESTORE_JOBS).map(job => {
        const err = canRestore(it, job);
        const pv = restorePreview(it, job);
        return btn(`${job === 'clean' ? 'Clean' : 'Full resto'} ${fmt(restoreCost(it, job))} → ${CONDITIONS[pv.to].name} ~${fmt(pv.value)}${pv.purist ? ' (purist)' : ''}`,
          () => startRestore(it.uid, job), { disabled: !!err || busy, title: err || `${RESTORE_JOBS[job].days} day(s)` });
      }))),
    ],
  };
};

// A customer at your counter: reverse haggling.
PANELS.customer = ({ c, floor }) => {
  const st = current.state ||= { counter: Math.round(c.list / 5) * 5, msg: null, countered: false };
  const f = FIND_BY_ID[c.item.findId];
  const finish = () => { c.serving = false; closePanel(); };
  const val = h('b', {}, fmt(st.counter));
  const content = [
    h('p', {}, 'A customer sets the ', h('b', {}, f.name), ' on the counter. ', chip(f.cat)),
    h('p', {}, `Your tag says ${fmt(c.list)} (you paid ${fmt(c.item.paid)}). They offer `, h('b', { class: 'ask' }, fmt(c.offer)), '.'),
  ];
  if (st.msg) content.push(h('p', { class: 'npc' }, st.msg));
  if (st.final) {
    content.push(btn(`Accept ${fmt(st.final)}`, () => { floor.sell(c, st.final); closePanel(); }, { cls: 'primary' }),
      btn('No sale', () => { floor.leave(c, 'Your loss.'); finish(); }));
    return { title: 'Customer at the counter', content };
  }
  content.push(
    btn(`Accept ${fmt(c.offer)}`, () => { floor.sell(c, c.offer); closePanel(); }, { cls: 'primary' }),
    h('div', { class: 'slider' }, 'Counter-offer: ', val,
      h('input', { type: 'range', min: c.offer + 5, max: Math.round(c.list * 1.25 / 5) * 5, step: 5, value: st.counter, oninput: e => { st.counter = +e.target.value; val.textContent = fmt(st.counter); } })),
    btn('Counter', () => {
      if (st.counter <= c.max) { floor.sell(c, st.counter); st.msg = null; closePanel(); return; }
      if (Math.random() < 0.55) {
        st.final = Math.max(c.offer, Math.round(c.max * 0.98 / 5) * 5);
        st.msg = `"Too rich for me. I could stretch to ${fmt(st.final)}."`;
      } else { floor.leave(c, 'Nah.'); st.msg = null; toast('The customer shrugged and walked out.'); finish(); return; }
      rerender();
    }),
    btn('Decline', () => { floor.leave(c, 'Oh well.'); finish(); }),
    h('p', { class: 'dim' }, 'Customers will usually pay a bit more than they open with - but push too hard and they walk.'),
  );
  return { title: 'Customer at the counter', content };
};

PANELS.help = () => ({
  title: 'How to pick',
  content: [h('div', { html: HELP_HTML }), btn('Got it', closePanel, { cls: 'primary' }), btn('Settings (O)', () => showPanel('settings'))],
});

PANELS.settings = () => {
  const set = (k, v) => { SET[k] = v; saveSettings(); rerender(); };
  const choice = (k, opts) => h('span', {}, ...opts.map(([v, label]) => btn(label, () => set(k, v), { cls: SET[k] === v ? 'primary' : '' })));
  const row = (label, ctl, note) => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, label), note ? h('div', { class: 'dim' }, note) : null), ctl);
  const sens = h('b', {}, `${SET.sens.toFixed(2)}x`);
  return {
    title: 'Settings',
    content: [
      row('Look sensitivity', h('span', {}, sens, ' ', h('input', { type: 'range', min: 0.25, max: 3, step: 0.05, value: SET.sens,
        oninput: e => { SET.sens = +e.target.value; sens.textContent = `${SET.sens.toFixed(2)}x`; saveSettings(); } }))),
      row('Invert look up/down', choice('invertY', [[false, 'Off'], [true, 'On']])),
      row('Minimap', choice('minimap', [['off', 'Off'], ['normal', 'Normal'], ['large', 'Large']])),
      row('Remember spotted finds', choice('highlightSpotted', [[false, 'Off'], [true, 'On']]), 'Finds you\'ve already sparkled past keep a dim marker, even out of range.'),
      row('Finds-left counter', choice('findCounter', [[false, 'Off'], [true, 'On']]), 'Shows how many finds are left in a building (crated ones count).'),
      row('On-screen touch controls', h('span', {}, ...[[false, 'Off'], [true, 'On']].map(([v, label]) => btn(label, () => { setTouchVisible(v); rerender(); }, { cls: SET.touch === v ? 'primary' : '' }))),
        'Stick, look-drag and buttons for phones, tablets and accessibility. Turn off for a clearer screen on PC (keyboard and mouse always work). Also: the Hide button in the touch menu, and 🎮 to bring them back.'),
      h('div', {}, btn('Done', closePanel, { cls: 'primary' })),
    ],
  };
};

registerMinigames(PANELS, { h, btn, chip, rerender: () => rerender(), closePanel: () => closePanel(), showPanel: (k, a) => showPanel(k, a), state: () => current, toast: (m, c) => toast(m, c) });

export const HELP_HTML = `
<p><b>The loop:</b> drive to a location → search buildings → dig through junk → make offers on finds → drive home → sell to the right shop → level up, unlock more.</p>
<table class="keys">
<tr><td>WASD / Mouse</td><td>Move / look (click to capture mouse)</td></tr>
<tr><td>E</td><td>Interact · enter/exit vehicle · pick up / drop</td></tr>
<tr><td>Left click</td><td>Throw held item · shove things</td></tr>
<tr><td>B</td><td>Make an offer on the find you're looking at</td></tr>
<tr><td>T</td><td>Add a find to your pile, then B to offer on the whole bundle</td></tr>
<tr><td>F</td><td>Flashlight (indoors)</td></tr>
<tr><td>Shift / Space</td><td>Sprint / jump · boost / handbrake when driving</td></tr>
<tr><td>M · N</td><td>Map (fast travel, click to track) · Missions &amp; waypoints</td></tr>
<tr><td>I · K · J · O</td><td>Inventory · Skills · Journal · Settings</td></tr>
<tr><td>H · Esc</td><td>This help · close menus</td></tr>
<tr><td>Phone / tablet</td><td>Left stick moves, drag anywhere to look, buttons on the right (turn on in Settings if they don't appear)</td></tr>
</table>
<p><b>Sparkles</b> mark finds within your Picker's Eye range - even through piles. Look at a find to see its estimated value: your Appraisal skill narrows the range. Owners' asking prices vary - sometimes a steal, sometimes a rip-off.</p>
<p>Each town shop buys certain categories. Check the rumor at the Hangout for today's hot demand, and the <b>wanted board</b> there for collectors paying a premium.</p>
<p>Owners have personalities: listen to their tells, pile up bundles (T), and try walking away. At home, the <b>workbench</b> restores finds. Once you own a shop, walk in and serve customers at the counter.</p>
<p><b>Picker's code:</b> out here your only moves are <i>pick it up</i> and <i>haggle</i>. Roadside <b>diners</b> sell coffee (gossip about the area), pie (owners love it), the special and the paper (yard sale tips) - grab it off the counter and press B. The <b>Rusty Nail</b> bar sells rumors, luck and mystery boxes. <b>Yard sales</b> pop up by the road every day. Speed on the open road and <b>Officer Dale</b> will pull you over: pick something off his evidence table and settle up. The <b>Hangout</b> has tips, a partner, and two tabletop games (Swap Meet Shuffle and the Tinker Table) - first game each day is free.</p>`;

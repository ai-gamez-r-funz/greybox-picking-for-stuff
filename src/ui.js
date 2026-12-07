// HTML overlay: HUD, toasts, and all menu panels.
import {
  FIND_BY_ID, FINDS, SHOPS, SHOP_BY_ID, LOCATIONS, LOCATION_BY_ID, BUILDING_BY_ID, CATEGORIES, RARITY, CONDITIONS,
  SKILLS, SKILL_MAX, UPGRADES, HANGOUT_PICKERS, OWN_SHOP, GARAGE_CAP, MILESTONES, VEHICLES, TOWN,
} from './data.js';
import {
  G, fmt, clamp, save, events, skill, vehicle, cargoCap, cargoUsed, garageUsed, xpForLevel, relLevelName, getRel,
  addRel, estimate, askingPrice, acceptChance, canCarry, buyItem, shopOffer, sellToShop, haggleShop, sleep, ensureDemand,
  buyUpgrade, buyOwnShop, shopPrice, sellChance, spendSkill, unlockLocation, milestone, checkMilestones, netWorth, resetSave,
  liftLimit,
} from './state.js';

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
    ${s.pendingGas > 1 ? `<div class="dim">Gas owed: ${fmt(s.pendingGas)}</div>` : ''}`;
  $('#goal').textContent = 'Goal: ' + goalHint();
}
export function setRegion(t) { const r = $('#region'); if (r.textContent !== t) r.textContent = t; }
export function setPrompt(t) { const p = $('#prompt'); if (p.textContent !== t) { p.textContent = t; p.style.display = t ? 'block' : 'none'; } }
export function setInfo(info) {
  const el = $('#info');
  if (!info) { el.style.display = 'none'; el._key = null; return; }
  const key = JSON.stringify(info);
  if (el._key === key) return;
  el._key = key;
  el.style.display = 'block';
  el.innerHTML = `
    <div class="iname">${info.name}</div>
    <div><span class="chip" style="background:${info.color}">${info.cat}</span>
      ${info.rarity ? `<span class="rar" style="color:${info.rarity.color}">${info.rarity.name}</span>` : '<span class="dim">rarity ?</span>'}</div>
    <table>
      <tr><td>Est. value</td><td><b>${info.est}</b></td></tr>
      <tr><td>Condition</td><td>${info.cond}</td></tr>
      <tr><td>Asking</td><td><b class="ask">${info.ask}</b></td></tr>
      <tr><td>Weight / size</td><td>${info.mass}kg / ${info.size}u</td></tr>
    </table>`;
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
    h('div', { class: 'grow' }, h('b', {}, f.name), ' ', chip(f.cat), h('span', { class: 'dim' }, ` ${CONDITIONS[it.cond].name} · ${f.size}u · paid ${fmt(it.paid)}`)),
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
    return itemRow(it, [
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
      sellable.length > 1 ? btn(`Sell all ${sellable.length} items they want`, () => { for (const [it] of sellable) sellToShop(id, it.uid); }, { cls: 'primary' }) : null,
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

PANELS.report = (lines) => ({
  title: `Good morning - Day ${G.s.day}`,
  content: [h('ul', {}, ...lines.map(l => h('li', {}, l))), h('p', {}, `Cash: ${fmt(G.s.money)}`), btn('Start the day', closePanel, { cls: 'primary' })],
});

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
    h('p', {}, `"Howdy! Need gear or wheels?" Current ride: ${vehicle().name} (${cargoCap()} cargo, max item size ${vehicle().maxSize}u).`),
    ...UPGRADES.map(u => {
      const owned = G.s.upgrades[u.id];
      const locked = u.needs === 'partner' && !G.s.partner;
      return h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('b', {}, u.name), ' ', h('span', { class: 'dim' }, u.desc)),
        owned ? h('span', { class: 'good' }, 'Owned') :
          btn(locked ? 'Need partner' : `Buy ${fmt(u.cost)}`, () => { const err = buyUpgrade(u.id); toast(err || `Bought ${u.name}!`, err ? 'bad' : 'good'); }, { disabled: locked || G.s.money < u.cost, cls: 'primary' }));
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
PANELS.haggle = ({ item, onBought }) => {
  const st = current.state ||= { ask: askingPrice(item), patience: 3, offer: null, msg: null, done: false };
  const f = FIND_BY_ID[item.findId];
  const L = LOCATION_BY_ID[BUILDING_BY_ID[item.bId].loc];
  const e = estimate(item);
  if (st.offer == null) st.offer = Math.round(st.ask * 0.75 / 5) * 5;
  const carryErr = canCarry(item);
  const content = [
    h('p', {}, h('b', {}, f.name), ' ', chip(f.cat), ` · est. ${fmt(e.lo)} - ${fmt(e.hi)} · condition ${e.showCond ? CONDITIONS[item.cond].name : '?'}`),
    h('p', {}, `${L.owner} wants `, h('b', { class: 'ask' }, fmt(st.ask)), '. Patience: ', '●'.repeat(st.patience) + '○'.repeat(3 - st.patience)),
  ];
  if (st.msg) content.push(h('p', { class: 'npc' }, st.msg));
  if (st.done) { content.push(btn('Back to picking', closePanel, { cls: 'primary' })); return { title: 'Make an offer', content }; }
  if (carryErr) content.push(h('p', { class: 'bad' }, carryErr));
  const val = h('b', {}, fmt(st.offer));
  const chance = h('span', { class: 'dim' });
  const upd = () => { val.textContent = fmt(st.offer); const c = acceptChance(item, st.offer, st.ask); chance.textContent = ` (gut feeling: ${c > 0.85 ? 'sure thing' : c > 0.55 ? 'likely' : c > 0.25 ? 'maybe' : c > 0 ? 'long shot' : 'no way'})`; };
  const slider = h('input', { type: 'range', min: Math.max(5, Math.round(st.ask * 0.3)), max: st.ask, step: 5, value: st.offer,
    oninput: e => { st.offer = +e.target.value; upd(); } });
  upd();
  const buy = (price) => {
    if (carryErr) return;
    if (G.s.money < price) { st.msg = `"You don't have that kind of cash, friend."`; rerender(); return; }
    buyItem(item, price);
    st.done = true;
    st.msg = `"${['Pleasure doing business.', 'Deal. Take good care of it.', 'Sold! Don\'t tell my wife what I let it go for.'][Math.floor(Math.random() * 3)]}" - bought for ${fmt(price)}.`;
    onBought();
    rerender();
  };
  content.push(
    h('div', { class: 'slider' }, 'Your offer: ', val, chance, slider),
    h('div', {},
      btn('Make offer', () => {
        if (st.offer >= st.ask) return buy(st.ask);
        if (Math.random() < acceptChance(item, st.offer, st.ask)) return buy(st.offer);
        st.patience--;
        if (st.offer < st.ask * 0.5) addRel(L.id, -1);
        if (st.patience <= 0) {
          G.s.refused[item.uid] = G.s.day; save();
          st.msg = `"Forget it. That one's not for sale today."`; st.done = true;
        } else {
          const counter = Math.max(st.offer + 5, Math.round((st.offer + st.ask) / 2 / 5) * 5);
          st.ask = counter;
          st.msg = `"No way. I could maybe do ${fmt(counter)}."`;
          st.offer = Math.min(st.offer, counter);
        }
        rerender();
      }, { cls: 'primary', disabled: !!carryErr }),
      btn(`Pay ${fmt(st.ask)}`, () => buy(st.ask), { disabled: !!carryErr }),
      btn('Walk away', closePanel)),
    h('p', { class: 'dim' }, `Cash: ${fmt(G.s.money)} · Cargo ${cargoUsed()}/${cargoCap()}`),
  );
  return { title: 'Make an offer', content };
};

PANELS.hangout = () => {
  const s = G.s;
  ensureDemand();
  const pick = id => HANGOUT_PICKERS.find(p => p.id === id);
  const cards = [];
  const card = (p, ...body) => cards.push(h('div', { class: 'card' }, h('h3', {}, p.name), h('p', { class: 'dim' }, p.blurb), ...body));
  const tipBtn = (label, cost, lvl, locId, who) => {
    if (s.unlockedLocs.includes(locId)) return h('p', { class: 'good' }, `✓ ${LOCATION_BY_ID[locId].name} unlocked`);
    const ok = s.level >= lvl && s.money >= cost;
    return btn(`${label} (${fmt(cost)}${lvl > 1 ? `, Lv ${lvl}` : ''})`, () => {
      s.money -= cost; unlockLocation(locId, `tip from ${who}`);
    }, { disabled: !ok, cls: 'primary' });
  };
  card(pick('dusty'),
    h('p', { class: 'npc' }, `"Heard ${SHOP_BY_ID[s.rumor.shop].name} is paying top dollar for ${catName(s.rumor.cat)} today."`),
    tipBtn("Buy Dusty's tip on a salvage yard", 100, 2, 'salvage', 'Dusty Dave'),
    h('p', { class: 'dim' }, [`"Always check under the tarps."`, `"Lowball too hard and they'll stop selling to ya."`, `"The good stuff's usually buried. Dig."`, `"Strength matters - can't buy what you can't dig out."`][s.day % 4]));
  if (s.level >= 3) {
    const lessons = s.hangout.margeLesson;
    card(pick('marge'),
      tipBtn("Buy Marge's tip on a drive-in", 400, 4, 'drivein', 'Marge'),
      lessons ? h('p', { class: 'good' }, '✓ Haggling lesson taken') :
        btn('Haggling lesson: +1 Haggling ($1,000)', () => {
          s.money -= 1000; s.skills.haggle = Math.min(SKILL_MAX, s.skills.haggle + 1); s.hangout.margeLesson = true;
          toast('Marge: "Never say the first number, sugar."', 'good'); save(); events.change();
        }, { disabled: s.money < 1000 }));
  } else cards.push(h('div', { class: 'card dim' }, 'An empty booth. (More pickers show up as your reputation grows.)'));
  const frankieHere = s.partner || (s.level >= 6 && s.money >= 5000) || s.hangout.metFrankie;
  if (frankieHere) {
    s.hangout.metFrankie = true;
    card(pick('frankie'),
      s.partner
        ? [h('p', { class: 'good' }, '✓ Partners! Frankie helps you lift huge finds.'),
          h('p', { class: 'npc' }, s.upgrades.pickup ? (s.shop ? '"Look at us, shop owners!"' : `"Ever think about our own shop? The old hardware store's for sale. Bank wants Lv ${OWN_SHOP.reqLevel}."`) : '"We need a truck. Bud\'s got a pickup on the lot."')]
        : [h('p', { class: 'npc' }, '"I\'ve seen you around. You\'ve got an eye. Wanna team up? Two of us can haul the big stuff - jukeboxes, gas pumps, motorcycles. And I know a Colonel..."'),
          btn('Form partnership ($2,500 buy-in, needs Lv 6)', () => {
            s.money -= 2500; s.partner = true; milestone('partner');
            toast('Frankie: "Partners! Let\'s go dig up some legends."', 'gold');
            unlockLocation('compound', 'Frankie knows the Colonel');
            save(); events.change();
          }, { cls: 'primary', disabled: s.level < 6 || s.money < 2500 })]);
  } else cards.push(h('div', { class: 'card dim' }, 'Somebody\'s been asking around about a partner who\'s Lv 6 with $5,000 cash...'));
  if (s.level >= 8 || s.shop) {
    card(pick('pete'),
      h('p', { class: 'npc' }, '"Back in my day we picked with a mule and a flashlight. You kids have it easy."'),
      tipBtn("Pete's tip: Vandermeer's warehouse", 3000, 10, 'warehouse', 'Old Pete'));
  }
  return { title: "Pickers' Hangout Diner", content: [h('p', {}, 'Coffee\'s burnt, pie\'s great, and every picker in the county comes through here.'), h('div', { class: 'cards' }, cards)], wide: true };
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
  const p = game.playerPos();
  if (p) { const [x, y] = toC(p.x, p.z); ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); }
  const canTravel = game.mode === 'world';
  const travel = (where, x, z) => {
    const p = game.playerPos(); const dist = Math.hypot(p.x - x, p.z - z);
    return [Math.round(dist / 1000 * 6 * 1.2), () => { G.s.stats.km += dist / 1000; G.s.pendingGas += dist / 1000 * 6 * 1.2; game.fastTravel(where); closePanel(); }];
  };
  const rows = [];
  { const [cost, go] = travel('town', -70, -8); rows.push(h('div', { class: 'row' }, h('div', { class: 'grow' }, h('b', {}, 'Home Town')), btn(`Fast travel (gas ${fmt(cost)})`, go, { disabled: !canTravel }))); }
  for (const L of LOCATIONS) {
    const un = s.unlockedLocs.includes(L.id);
    const [cost, go] = travel(L.id, ...L.pos);
    rows.push(h('div', { class: 'row' },
      h('div', { class: 'grow' }, h('b', {}, un ? L.name : '??? (locked)'), h('div', { class: 'dim' }, un ? `Owner: ${L.owner} · ${relLevelName(getRel(L.id))} · Tier ${L.tier} · ${Object.keys(L.cats).map(catName).join(', ')}` : L.unlock.hint)),
      un ? btn(`Fast travel (gas ${fmt(cost)})`, go, { disabled: !canTravel }) : null));
  }
  return { title: 'County Map', wide: true, content: [h('div', { class: 'cols' }, cv, h('div', {}, ...rows, canTravel ? null : h('p', { class: 'dim' }, 'Leave the building to travel.')))] };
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

PANELS.help = () => ({
  title: 'How to pick',
  content: [h('div', { html: HELP_HTML }), btn('Got it', closePanel, { cls: 'primary' })],
});

export const HELP_HTML = `
<p><b>The loop:</b> drive to a location → search buildings → dig through junk → make offers on finds → drive home → sell to the right shop → level up, unlock more.</p>
<table class="keys">
<tr><td>WASD / Mouse</td><td>Move / look (click to capture mouse)</td></tr>
<tr><td>E</td><td>Interact · enter/exit vehicle · pick up / drop</td></tr>
<tr><td>Left click</td><td>Throw held item · shove things</td></tr>
<tr><td>B</td><td>Make an offer on the find you're looking at</td></tr>
<tr><td>F</td><td>Flashlight (indoors)</td></tr>
<tr><td>Shift / Space</td><td>Sprint / jump · boost / handbrake when driving</td></tr>
<tr><td>M · I · K · J</td><td>Map (fast travel) · Inventory · Skills · Journal</td></tr>
<tr><td>H · Esc</td><td>This help · close menus</td></tr>
</table>
<p><b>Sparkles</b> mark finds within your Picker's Eye range - even through piles. Look at a find to see its estimated value: your Appraisal skill narrows the range. Owners' asking prices vary - sometimes a steal, sometimes a rip-off.</p>
<p>Each town shop buys certain categories. Check the rumor at the Hangout for today's hot demand.</p>`;

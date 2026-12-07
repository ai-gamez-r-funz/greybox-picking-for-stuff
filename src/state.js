// Game state, save/load, economy maths and progression rules.
import {
  FINDS, FIND_BY_ID, LOCATIONS, LOCATION_BY_ID, BUILDING_BY_ID, CONDITIONS, TIER_RARITY, SHOPS, SHOP_BY_ID,
  VEHICLES, UPGRADE_BY_ID, OWN_SHOP, GARAGE_CAP, LIVING_COST, RESTOCK_DAYS, GAS_PER_KM, MILESTONES, CATEGORIES, SKILL_MAX,
} from './data.js';

const SAVE_KEY = 'greybox-picker-save-v1';

// ---------- RNG ----------
export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const weighted = (rng, entries) => { // entries: [[key, weight], ...]
  const total = entries.reduce((s, e) => s + e[1], 0);
  let r = rng() * total;
  for (const e of entries) { if ((r -= e[1]) <= 0) return e[0]; }
  return entries[entries.length - 1][0];
};
export const fmt = n => '$' + Math.round(n).toLocaleString('en-US');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- State ----------
export function newState() {
  return {
    version: 1,
    money: 300,
    day: 1,
    xp: 0, level: 1, skillPoints: 2,
    skills: { eye: 1, appraise: 1, haggle: 1, strength: 1, charm: 1 },
    upgrades: {},
    vehicle: 'car',
    cargo: [], garage: [],
    unlockedLocs: ['miller'],
    visitedLocs: [],
    rel: {},           // locationId -> 0..100
    chattedDay: {},    // npc id -> day chatted
    tipsGiven: {},     // tip key -> true
    bought: {},        // buildingId -> { epoch, idx: [] }
    refused: {},       // item uid -> day (owner refuses to sell for the day)
    catalog: {},       // findId -> { seen, bought, best }
    partner: false,
    hangout: { metFrankie: false },
    demand: null, demandDay: 0, rumor: null,
    shop: null,        // own shop state once purchased
    milestones: {},
    stats: { earned: 0, spent: 0, sold: 0, bought: 0, bestProfit: 0, bestSale: null, km: 0 },
    uid: 1,
    pendingGas: 0,
    log: [],
  };
}

export const G = { s: newState() };

export function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.s)); } catch (e) { /* ignore */ } }
export function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    G.s = Object.assign(newState(), s);
    return true;
  } catch (e) { return false; }
}
export function resetSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } G.s = newState(); ensureDemand(); }

// ---------- Derived stats ----------
export const skill = k => G.s.skills[k] + (k === 'appraise' && G.s.upgrades.lens ? 1 : 0);
export const vehicle = () => VEHICLES[G.s.vehicle];
export function cargoCap() {
  let c = vehicle().cap;
  if (G.s.vehicle === 'car' && G.s.upgrades.roofrack) c += 4;
  if (G.s.upgrades.trailer) c += 10;
  return c;
}
export const cargoUsed = () => G.s.cargo.reduce((s, it) => s + FIND_BY_ID[it.findId].size, 0);
export const garageUsed = () => G.s.garage.reduce((s, it) => s + FIND_BY_ID[it.findId].size, 0);
export function liftLimit() {
  let kg = 12 + skill('strength') * 7;
  if (G.s.upgrades.dolly) kg *= 1.5;
  if (G.s.partner) kg *= 1.8;
  return kg;
}
export const throwPower = () => 7 + skill('strength') * 1.2;
export const sparkleRadius = () => 2.5 + skill('eye') * 0.9;
export const xpForLevel = L => Math.round(100 * Math.pow(L, 1.5));
export const relLevelName = r => r >= 80 ? 'Trusted' : r >= 50 ? 'Friend' : r >= 20 ? 'Acquaintance' : 'Stranger';
export const getRel = loc => G.s.rel[loc] || 0;

export function netWorth() {
  let w = G.s.money;
  for (const it of [...G.s.cargo, ...G.s.garage]) w += it.value * 0.6;
  if (G.s.shop) { w += OWN_SHOP.price * 0.8; for (const it of G.s.shop.display) w += it.value * 0.6; }
  if (G.s.vehicle === 'pickup') w += 4000;
  return Math.round(w);
}

// ---------- Messaging hook (UI subscribes) ----------
export const events = { toast: () => {}, change: () => {} };
const toast = (m, c) => events.toast(m, c);

// ---------- XP / levels ----------
export function addXP(n) {
  G.s.xp += Math.round(n);
  while (G.s.xp >= xpForLevel(G.s.level)) {
    G.s.xp -= xpForLevel(G.s.level);
    G.s.level++;
    G.s.skillPoints++;
    toast(`LEVEL UP! You are now level ${G.s.level}. +1 skill point (K)`, 'gold');
    if (G.s.level >= 5) milestone('lvl5');
  }
}
export function spendSkill(k) {
  if (G.s.skillPoints <= 0 || G.s.skills[k] >= SKILL_MAX) return false;
  G.s.skills[k]++; G.s.skillPoints--; save(); events.change(); return true;
}

export function milestone(id) {
  if (G.s.milestones[id]) return;
  G.s.milestones[id] = G.s.day;
  const m = MILESTONES.find(x => x.id === id);
  toast(`Milestone: ${m.name}`, 'gold');
  addXP(60);
}
export function checkMilestones() {
  if (G.s.unlockedLocs.length >= 3) milestone('loc3');
  if (G.s.unlockedLocs.length >= LOCATIONS.length) milestone('all_locs');
  if (G.s.shop && G.s.shop.manager && G.s.unlockedLocs.length >= LOCATIONS.length && netWorth() >= 100000) milestone('legend');
}

export function unlockLocation(id, why) {
  if (G.s.unlockedLocs.includes(id)) return false;
  G.s.unlockedLocs.push(id);
  toast(`New location unlocked: ${LOCATION_BY_ID[id].name}! (${why})`, 'gold');
  addXP(40);
  checkMilestones();
  save(); events.change();
  return true;
}

export function addRel(loc, n) {
  const mult = n > 0 ? 1 + (skill('charm') - 1) * 0.15 : 1;
  const before = getRel(loc);
  const after = clamp(before + n * mult, 0, 100);
  G.s.rel[loc] = after;
  const L = LOCATION_BY_ID[loc];
  for (const b of L.buildings) {
    if (b.unlockAt > before && b.unlockAt <= after) toast(`${L.owner}: "Go ahead and look in the ${b.name} too."`, 'gold');
  }
  for (const t of L.tips) {
    const key = loc + ':' + t.unlocks;
    if (after >= t.rel && !G.s.tipsGiven[key]) {
      G.s.tipsGiven[key] = true;
      toast(`${L.owner}: "${t.text}"`, 'tip');
      unlockLocation(t.unlocks, `tip from ${L.owner}`);
    }
  }
}

// ---------- Item generation for a building ----------
export const restockEpoch = () => Math.floor((G.s.day - 1) / RESTOCK_DAYS);

export function rollFindsForBuilding(bId) {
  const b = BUILDING_BY_ID[bId];
  const L = LOCATION_BY_ID[b.loc];
  const epoch = restockEpoch();
  const rng = mulberry32(hashStr(bId + ':' + epoch + ':' + skill('eye')));
  const tier = Math.min(6, L.tier + (b.tierBonus || 0));
  const count = b.finds + Math.floor((skill('eye') - 1) / 3);
  const cats = Object.assign({}, L.cats);
  if (b.cats) for (const k in b.cats) cats[k] = (cats[k] || 0) + b.cats[k];
  const eye = skill('eye');
  const rarW = TIER_RARITY[tier].map((w, r) => r === 0 ? 0 : w * (1 + eye * 0.08 * (r - 1)));
  const items = [];
  const bought = G.s.bought[bId];
  for (let i = 0; i < count; i++) {
    const cat = weighted(rng, Object.entries(cats));
    let rar = weighted(rng, rarW.map((w, r) => [r, w]).slice(1));
    let pool = FINDS.filter(f => f.cat === cat && f.rarity === rar);
    while (!pool.length && rar > 1) { rar--; pool = FINDS.filter(f => f.cat === cat && f.rarity === rar); }
    if (!pool.length) pool = FINDS.filter(f => f.cat === cat);
    const f = pool[Math.floor(rng() * pool.length)];
    const cond = weighted(rng, CONDITIONS.map((c, ci) => [ci, c.w]));
    const value = Math.round(f.base * CONDITIONS[cond].mult * (0.85 + rng() * 0.3));
    const askMul = 0.8 + rng() * 0.45;
    const item = { idx: i, findId: f.id, cond, value, askMul, estNoise: rng() * 2 - 1, placeRoll: rng(), bId };
    item.uid = `${bId}:${epoch}:${i}`;
    if (bought && bought.epoch === epoch && bought.idx.includes(i)) continue;
    items.push(item);
  }
  return items;
}

// ---------- Appraisal / prices ----------
export function estimate(item) {
  const a = skill('appraise');
  const w = Math.max(0.04, 0.65 - a * 0.06);
  const centre = item.value * (1 + item.estNoise * w * 0.5);
  const lo = Math.max(1, centre * (1 - w)), hi = centre * (1 + w);
  const round = v => v < 100 ? Math.round(v / 5) * 5 : v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 50) * 50;
  return { lo: round(lo), hi: Math.max(round(hi), round(lo) + 5), showCond: a >= 3, showRarity: a >= 7 };
}
export function askingPrice(item) {
  const L = LOCATION_BY_ID[BUILDING_BY_ID[item.bId].loc];
  const greed = L.greed * (1 - getRel(L.id) * 0.0025);
  return Math.max(5, Math.round(item.value * greed * item.askMul / 5) * 5);
}
// Probability the owner accepts an offer.
export function acceptChance(item, offer, ask) {
  const r = offer / ask;
  if (r >= 1) return 1;
  const L = BUILDING_BY_ID[item.bId].loc;
  const floor = 0.78 - skill('haggle') * 0.03 - getRel(L) * 0.0025;
  return clamp((r - floor) / 0.22, 0, 1);
}

// ---------- Buying ----------
export function canCarry(item) {
  const f = FIND_BY_ID[item.findId];
  if (f.size > vehicle().maxSize) return `Too big for the ${vehicle().name}. You'll need a pickup.`;
  if (cargoUsed() + f.size > cargoCap()) return `No room - your vehicle is full (${cargoUsed()}/${cargoCap()}). Unload in town.`;
  return null;
}
export function buyItem(item, price) {
  const f = FIND_BY_ID[item.findId];
  const loc = BUILDING_BY_ID[item.bId].loc;
  G.s.money -= price;
  G.s.stats.spent += price; G.s.stats.bought++;
  const epoch = restockEpoch();
  const rec = G.s.bought[item.bId];
  if (!rec || rec.epoch !== epoch) G.s.bought[item.bId] = { epoch, idx: [item.idx] };
  else rec.idx.push(item.idx);
  G.s.cargo.push({ uid: G.s.uid++, findId: item.findId, cond: item.cond, value: item.value, paid: price, estNoise: item.estNoise, from: loc, haggled: false });
  const c = (G.s.catalog[f.id] ||= { seen: true, bought: 0, best: 0 });
  c.bought++;
  const ask = askingPrice(item);
  addRel(loc, 3 + Math.min(6, price / 150) + (price >= ask * 0.9 ? 2 : 0));
  addXP(10 + f.rarity * 8);
  milestone('first_buy');
  if (f.rarity === 5) milestone('legendary');
  save(); events.change();
}
export function markSeen(findId) {
  if (G.s.catalog[findId]) return false;
  G.s.catalog[findId] = { seen: true, bought: 0, best: 0 };
  addXP(10);
  return true;
}

// ---------- Selling ----------
export function ensureDemand() {
  if (G.s.demand && G.s.demandDay === G.s.day) return;
  const rng = mulberry32(hashStr('demand' + G.s.day));
  const d = {};
  for (const sh of SHOPS) { d[sh.id] = {}; for (const c in CATEGORIES) d[sh.id][c] = 0.85 + rng() * 0.35; }
  const hotShop = SHOPS[Math.floor(rng() * SHOPS.length)];
  const hotCats = Object.keys(hotShop.rates);
  const hotCat = hotCats[Math.floor(rng() * hotCats.length)];
  d[hotShop.id][hotCat] = 1.5;
  G.s.demand = d; G.s.demandDay = G.s.day;
  G.s.rumor = { shop: hotShop.id, cat: hotCat };
}
export function shopOffer(shopId, it) {
  ensureDemand();
  const f = FIND_BY_ID[it.findId];
  const rate = SHOP_BY_ID[shopId].rates[f.cat];
  if (!rate) return 0;
  const dem = G.s.demand[shopId][f.cat];
  return Math.max(1, Math.round(it.value * rate * dem * (1 + (skill('haggle') - 1) * 0.025) * (it.bump || 1)));
}
function removeOwned(uid) {
  for (const arr of [G.s.cargo, G.s.garage]) {
    const i = arr.findIndex(x => x.uid === uid);
    if (i >= 0) return arr.splice(i, 1)[0];
  }
  return null;
}
export function findOwned(uid) { return G.s.cargo.find(x => x.uid === uid) || G.s.garage.find(x => x.uid === uid); }

export function recordSale(it, price, silent) {
  const f = FIND_BY_ID[it.findId];
  const profit = price - it.paid;
  G.s.money += price;
  G.s.stats.earned += price; G.s.stats.sold++;
  if (profit > G.s.stats.bestProfit) { G.s.stats.bestProfit = profit; G.s.stats.bestSale = `${f.name} (+${fmt(profit)})`; }
  const c = (G.s.catalog[f.id] ||= { seen: true, bought: 0, best: 0 });
  c.best = Math.max(c.best, price);
  addXP(Math.max(5, profit * 0.6) + 6);
  milestone('first_sale');
  if (profit >= 500) milestone('big_profit');
  if (!silent) toast(`Sold ${f.name} for ${fmt(price)} (${profit >= 0 ? '+' : ''}${fmt(profit)})`, profit >= 0 ? 'good' : 'bad');
}
export function sellToShop(shopId, uid) {
  const it = findOwned(uid);
  if (!it) return;
  const price = shopOffer(shopId, it);
  if (!price) return;
  removeOwned(uid);
  recordSale(it, price);
  checkMilestones(); save(); events.change();
}
// Try to push the shop for more. Once per item per day.
export function haggleShop(shopId, uid) {
  const it = findOwned(uid);
  if (!it || it.haggledDay === G.s.day) return null;
  it.haggledDay = G.s.day;
  const chance = 0.45 + skill('haggle') * 0.045;
  const ok = Math.random() < chance;
  it.bump = (it.bump || 1) * (ok ? 1.15 : 0.93);
  save(); events.change();
  return ok;
}

// ---------- Day cycle ----------
export function sleep() {
  const report = [];
  const s = G.s;
  report.push(`Living costs: -${fmt(LIVING_COST)}`);
  s.money -= LIVING_COST;
  if (s.pendingGas > 0) { report.push(`Gas: -${fmt(s.pendingGas)}`); s.money -= s.pendingGas; s.pendingGas = 0; }
  if (s.shop) report.push(...runShopDay());
  s.day++;
  for (const it of [...s.cargo, ...s.garage]) delete it.bump;
  ensureDemand();
  if (s.day % RESTOCK_DAYS === 1) report.push('Word is the locations have new stuff turned up (restocked).');
  const sh = SHOP_BY_ID[s.rumor.shop];
  report.push(`Rumor: ${sh.name} is hungry for ${CATEGORIES[s.rumor.cat].name} today.`);
  checkMilestones();
  save(); events.change();
  return report;
}

// ---------- Own shop ----------
export function buyOwnShop() {
  if (G.s.shop) return 'Already yours.';
  if (G.s.level < OWN_SHOP.reqLevel) return `Need level ${OWN_SHOP.reqLevel}.`;
  if (!G.s.partner) return 'The bank wants to see a partnership first.';
  if (G.s.money < OWN_SHOP.price) return `Need ${fmt(OWN_SHOP.price)}.`;
  G.s.money -= OWN_SHOP.price;
  G.s.shop = { slots: OWN_SHOP.startSlots, display: [], storage: [], markup: 1.5, rep: 1, manager: false, sales: 0, revenue: 0, mgrSurplusAt: 0.8 };
  milestone('own_shop');
  save(); events.change();
  return null;
}
export const shopPrice = (it) => Math.round(it.value * (it.markup || G.s.shop.markup));
export const sellChance = (markup, rep) => clamp(0.95 - (markup - 1) * 0.85, 0.05, 0.95) * clamp(0.6 + rep * 0.08, 0.6, 1.4);

export function runShopDay() {
  const sh = G.s.shop; const out = [];
  const customers = 3 + Math.floor(sh.rep);
  let sold = 0, rev = 0;
  for (let c = 0; c < customers && sh.display.length; c++) {
    const i = Math.floor(Math.random() * sh.display.length);
    const it = sh.display[i];
    const mk = it.markup || sh.markup;
    if (Math.random() < Math.min(0.97, sellChance(mk, sh.rep))) {
      const price = shopPrice(it);
      sh.display.splice(i, 1);
      recordSale(it, price, true);
      sold++; rev += price;
      sh.rep = Math.min(10, sh.rep + 0.15);
    }
  }
  sh.sales += sold; sh.revenue += rev;
  out.push(`Your shop: ${customers} customers, ${sold} sale${sold === 1 ? '' : 's'} for ${fmt(rev)}.`);
  if (sh.manager) {
    G.s.money -= OWN_SHOP.managerWage;
    out.push(`Manager wage: -${fmt(OWN_SHOP.managerWage)}`);
    // Restock display from shop storage, then garage, best value first.
    const pool = () => [...sh.storage.map(x => ['s', x]), ...G.s.garage.map(x => ['g', x])].sort((a, b) => b[1].value - a[1].value);
    let restocked = 0;
    while (sh.display.length < sh.slots) {
      const p = pool()[0]; if (!p) break;
      const arr = p[0] === 's' ? sh.storage : G.s.garage;
      arr.splice(arr.indexOf(p[1]), 1);
      sh.display.push(p[1]); restocked++;
    }
    if (restocked) out.push(`Manager restocked ${restocked} display slot${restocked > 1 ? 's' : ''}.`);
    // Sell surplus storage to best outside shop.
    let surplusN = 0, surplusRev = 0;
    for (const arr of [sh.storage, G.s.garage]) {
      for (let i = arr.length - 1; i >= 0; i--) {
        const it = arr[i];
        let best = 0;
        for (const s2 of SHOPS) best = Math.max(best, shopOffer(s2.id, it));
        if (best > 0) { arr.splice(i, 1); recordSale(it, best, true); surplusN++; surplusRev += best; }
      }
    }
    if (surplusN) out.push(`Manager sold ${surplusN} surplus item${surplusN > 1 ? 's' : ''} to other stores for ${fmt(surplusRev)}.`);
  }
  return out;
}

export function buyUpgrade(id) {
  const u = UPGRADE_BY_ID[id];
  if (G.s.upgrades[id]) return 'Already owned.';
  if (u.needs === 'partner' && !G.s.partner) return 'You need a partner to run a truck.';
  if (G.s.money < u.cost) return `Need ${fmt(u.cost)}.`;
  G.s.money -= u.cost;
  G.s.upgrades[id] = true;
  if (id === 'pickup') { G.s.vehicle = 'pickup'; milestone('pickup'); }
  save(); events.change();
  return null;
}

export function chargeGas(meters) {
  G.s.stats.km += meters / 1000;
  G.s.pendingGas += meters / 1000 * GAS_PER_KM;
}

export function locStatus(id) {
  return G.s.unlockedLocs.includes(id);
}

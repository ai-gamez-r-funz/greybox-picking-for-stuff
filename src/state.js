// Game state, save/load, economy maths and progression rules.
import {
  FINDS, FIND_BY_ID, LOCATIONS, LOCATION_BY_ID, BUILDING_BY_ID, CONDITIONS, TIER_RARITY, SHOPS, SHOP_BY_ID,
  VEHICLES, UPGRADE_BY_ID, OWN_SHOP, GARAGE_CAP, LIVING_COST, RESTOCK_DAYS, GAS_PER_KM, MILESTONES, CATEGORIES, SKILL_MAX,
  PERSONAS, TELLS, COLLECTORS, RESTORE_JOBS, PURIST_CATS, PURIST_MULT,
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
    skills: { eye: 1, appraise: 1, haggle: 1, strength: 1, charm: 1, restore: 1 },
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
    haggleMem: {},     // deal key -> { day, ask, patience } (owners remember today's haggling)
    requests: [],      // collector wanted board
    workshop: [],      // restoration jobs { item, job, daysLeft }
    buffs: {},         // id -> { day, name, skill, amount }
    banned: {},        // place id -> day you got thrown out
    plays: {},         // minigame id -> day of last free play
    lastPoliceDay: 0,
    encounters: 0,
    notes: [],         // gossip notebook: [{ day, text, dest }]
    dayStart: null,    // snapshot at the start of the day for the end-of-day summary
    todayBest: null,   // best flip today { name, profit }
    waypoint: null,    // tracked destination { id, label, x, z, r }
    autoGoal: true,    // point at the next goal when nothing is tracked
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
    G.s.skills = Object.assign(newState().skills, G.s.skills); // saves from before new skills
    return true;
  } catch (e) { return false; }
}
export function resetSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } G.s = newState(); ensureDemand(); }

// ---------- Derived stats ----------
// Skill level including gear and today's buffs (diner pie, bar jukebox, cop's hat...).
export const skill = k => G.s.skills[k] + (k === 'appraise' && G.s.upgrades.lens ? 1 : 0) + buffAmount(k);
export function buffAmount(k) {
  let n = 0;
  for (const b of Object.values(G.s.buffs || {})) if (b.day === G.s.day && b.skill === k) n += b.amount;
  return n;
}
export function addBuff(id, name, skillKey, amount) {
  G.s.buffs[id] = { day: G.s.day, name, skill: skillKey, amount };
  toast(`${name}: +${amount} ${skillKey} for today`, 'good');
  save(); events.change();
}
export function addNote(text, dest = null) { // dest: a navigation target id (see nav.js) so tips can be tracked
  G.s.notes.unshift({ day: G.s.day, text, dest });
  G.s.notes.length = Math.min(G.s.notes.length, 14);
  toast(text, 'tip');
  save(); events.change();
}
export const activeBuffs = () => Object.values(G.s.buffs || {}).filter(b => b.day === G.s.day);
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
  for (const it of [...G.s.cargo, ...G.s.garage, ...G.s.workshop.map(j => j.item)]) w += it.value * 0.6;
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
  const rng = mulberry32(hashStr(bId + ':' + epoch + ':' + G.s.skills.eye)); // base eye: a coffee buff must not reshuffle the barn
  const tier = Math.min(6, L.tier + (b.tierBonus || 0));
  const count = b.finds + Math.floor((G.s.skills.eye - 1) / 3);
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
export const locOf = item => BUILDING_BY_ID[item.bId].loc;
export const personaOf = locId => PERSONAS[LOCATION_BY_ID[locId].persona];
// Sentimental owners mark up things they're attached to (less so once they trust you).
export const isAttached = item => (personaOf(locOf(item)).attached || []).includes(FIND_BY_ID[item.findId].cat);
export function askingPrice(item) {
  const L = LOCATION_BY_ID[locOf(item)];
  const P = personaOf(L.id);
  const greed = L.greed * (1 - getRel(L.id) * 0.0025) * P.askMul;
  const attached = isAttached(item) ? 1.35 - getRel(L.id) * 0.004 : 1;
  return Math.max(5, Math.round(item.value * greed * item.askMul * attached / 5) * 5);
}
// Bundles: the more you take off their hands, the bigger the discount.
export const bundleDiscount = (locId, n) => n <= 1 ? 0 : Math.min(0.15, 0.04 * (n - 1)) + personaOf(locId).bundleDisc;
export const bundleAsk = items => {
  const sum = items.reduce((t, it) => t + askingPrice(it), 0);
  return Math.max(5, Math.round(sum * (1 - bundleDiscount(locOf(items[0]), items.length)) / 5) * 5);
};
// Probability the owner accepts an offer (n = items in the deal).
export function acceptChance(locId, offer, ask, n = 1) {
  const r = offer / ask;
  if (r >= 1) return 1;
  const P = personaOf(locId);
  const floor = 0.78 + P.floorAdj - skill('haggle') * 0.03 - getRel(locId) * 0.0025 - (n > 1 ? Math.min(0.08, 0.02 * n) : 0);
  let c = clamp((r - floor) / 0.22, 0, 1);
  if (P.firm && r >= 0.85) c = Math.min(1, c + 0.25);
  return c;
}
// Owners' tells: hints about whether the ask is a steal or a rip-off. Honesty depends on persona + appraisal.
export function tellFor(item) {
  const P = personaOf(locOf(item));
  const rng = mulberry32(hashStr('tell' + item.uid + G.s.day));
  const ratio = askingPrice(item) / item.value;
  const truth = ratio < 0.5 ? 'cheap' : ratio < 0.8 ? 'fair' : 'pricey';
  const honest = rng() < Math.min(0.98, P.tellAcc + skill('appraise') * 0.02);
  const keys = Object.keys(TELLS);
  const k = honest ? truth : keys.filter(x => x !== truth)[Math.floor(rng() * 2)];
  return TELLS[k][Math.floor(rng() * TELLS[k].length)];
}
export const dealKey = items => items.map(i => i.uid).sort().join('|');
export function getMem(items) {
  const m = G.s.haggleMem[dealKey(items)];
  return m && m.day === G.s.day ? m : null;
}
export function setMem(items, ask, patience, bluffed) {
  // forget yesterday's haggling
  for (const k in G.s.haggleMem) if (G.s.haggleMem[k].day !== G.s.day) delete G.s.haggleMem[k];
  G.s.haggleMem[dealKey(items)] = { day: G.s.day, ask, patience, bluffed: !!bluffed };
  save();
}

// ---------- Buying ----------
// Generic haggle maths for anyone with a persona (waitresses, cops, bartenders, minigame hosts).
export function acceptChanceP(P, offer, ask, bonus = 0) {
  const r = offer / ask;
  if (r >= 1) return 1;
  const floor = 0.78 + P.floorAdj - skill('haggle') * 0.03 - bonus;
  let c = clamp((r - floor) / 0.22, 0, 1);
  if (P.firm && r >= 0.85) c = Math.min(1, c + 0.25);
  return c;
}
// Add a find you got outside a barn (encounters, minigames). Goes in the vehicle if it fits, else the garage.
export function gainFind(findId, cond, value, paid, from) {
  const f = FIND_BY_ID[findId];
  const it = { uid: G.s.uid++, findId, cond, value: Math.round(value), paid: Math.round(paid), estNoise: Math.random() * 2 - 1, from };
  const inCar = f.size <= vehicle().maxSize && cargoUsed() + f.size <= cargoCap();
  (inCar ? G.s.cargo : G.s.garage).push(it);
  const c = (G.s.catalog[findId] ||= { seen: true, bought: 0, best: 0 });
  c.bought++;
  G.s.stats.spent += paid; G.s.stats.bought++;
  addXP(10 + f.rarity * 8);
  if (f.rarity === 5) milestone('legendary');
  save(); events.change();
  return inCar ? 'vehicle' : 'garage';
}
// Roll a single random find (for yard sales, cop trunks, mystery boxes, minigame prizes).
export function rollFind(rng, tier, cats) {
  const catList = cats || Object.keys(CATEGORIES);
  const cat = catList[Math.floor(rng() * catList.length)];
  const rarW = TIER_RARITY[Math.max(1, Math.min(6, tier))];
  let rar = weighted(rng, rarW.map((w, r) => [r, w]).slice(1));
  let pool = FINDS.filter(f => f.cat === cat && f.rarity === rar && f.size < 8);
  while (!pool.length && rar > 1) { rar--; pool = FINDS.filter(f => f.cat === cat && f.rarity === rar && f.size < 8); }
  if (!pool.length) pool = FINDS.filter(f => f.cat === cat && f.size < 8);
  const f = pool[Math.floor(rng() * pool.length)];
  const cond = weighted(rng, CONDITIONS.map((c, ci) => [ci, c.w]));
  return { findId: f.id, cond, value: Math.round(f.base * CONDITIONS[cond].mult * (0.85 + rng() * 0.3)), estNoise: rng() * 2 - 1 };
}
// Area gossip for diners: the best thing sitting in each unlocked building right now.
export function bestFindIn(locIds) {
  let best = null;
  for (const id of locIds) {
    if (!G.s.unlockedLocs.includes(id)) continue;
    const L = LOCATION_BY_ID[id];
    for (const b of L.buildings) for (const it of rollFindsForBuilding(b.id)) if (!best || it.value > best.item.value) best = { item: it, L, b };
  }
  return best;
}
// Any day's hot-demand rumor (same maths as ensureDemand), for peeking at tomorrow.
export function rumorForDay(day) {
  const rng = mulberry32(hashStr('demand' + day));
  for (const sh of SHOPS) for (const c in CATEGORIES) rng();
  const hotShop = SHOPS[Math.floor(rng() * SHOPS.length)];
  const hotCats = Object.keys(hotShop.rates);
  return { shop: hotShop.id, cat: hotCats[Math.floor(rng() * hotCats.length)] };
}

export function canCarry(items) {
  items = [].concat(items);
  const big = items.find(it => FIND_BY_ID[it.findId].size > vehicle().maxSize);
  if (big) return `${FIND_BY_ID[big.findId].name} is too big for the ${vehicle().name}. You'll need a pickup.`;
  const need = items.reduce((t, it) => t + FIND_BY_ID[it.findId].size, 0);
  if (cargoUsed() + need > cargoCap()) return `No room - need ${need} cargo, have ${cargoCap() - cargoUsed()} free (${cargoUsed()}/${cargoCap()}). Unload in town.`;
  return null;
}
// Buy several finds for one price; split the price across them by asking price.
export function buyBundle(items, price) {
  if (items.length === 1) return buyItem(items[0], price);
  const asks = items.map(askingPrice), total = asks.reduce((a, b) => a + b, 0);
  let left = price;
  items.forEach((it, i) => {
    const part = i === items.length - 1 ? left : Math.round(price * asks[i] / total);
    left -= part;
    buyItem(it, part, true);
  });
  addRel(locOf(items[0]), 2 + items.length);
  if (items.length >= 3) milestone('bundle');
  save(); events.change();
}
export function buyItem(item, price, inBundle) {
  const f = FIND_BY_ID[item.findId];
  const loc = locOf(item);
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
  addRel(loc, (inBundle ? 1.5 : 3) + Math.min(6, price / 150) + (!inBundle && price >= ask * 0.9 ? 2 : 0));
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
  if (profit > (G.s.todayBest?.profit ?? -Infinity)) G.s.todayBest = { name: f.name, profit };
  if (!silent) toast(`Sold ${f.name} for ${fmt(price)} (${profit >= 0 ? '+' : ''}${fmt(profit)})`, profit >= 0 ? 'good' : 'bad');
}
export function sellToShop(shopId, uid, silent) {
  const it = findOwned(uid);
  if (!it) return;
  const price = shopOffer(shopId, it);
  if (!price) return;
  removeOwned(uid);
  recordSale(it, price, silent);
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

// ---------- Collector wanted board ----------
export const requestMatches = (r, it) => r.findId ? it.findId === r.findId : FIND_BY_ID[it.findId].cat === r.cat && FIND_BY_ID[it.findId].rarity >= r.minRarity;
export const requestPrice = (r, it) => Math.round(it.value * r.mult);
export const requestLabel = r => r.findId ? FIND_BY_ID[r.findId].name : `any ${RARITY_NAMES[r.minRarity]}+ ${CATEGORIES[r.cat].name}`;
const RARITY_NAMES = [null, 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
export function refreshRequests() {
  const s = G.s;
  s.requests = s.requests.filter(r => r.expires >= s.day);
  const want = 3 + (s.shop ? 2 : 0);
  const rng = mulberry32(hashStr('req' + s.day + ':' + s.requests.length));
  // collectors ask for things from places you can actually reach (plus a little beyond)
  const cats = new Set();
  let maxTier = 1;
  for (const id of s.unlockedLocs) { const L = LOCATION_BY_ID[id]; Object.keys(L.cats).forEach(c => cats.add(c)); maxTier = Math.max(maxTier, L.tier); }
  const catList = [...cats];
  let guard = 0;
  while (s.requests.length < want && guard++ < 20) {
    const specific = rng() < 0.5;
    const cat = catList[Math.floor(rng() * catList.length)];
    const r = { id: s.uid++, who: COLLECTORS[Math.floor(rng() * COLLECTORS.length)], expires: s.day + 4 + Math.floor(rng() * 5) };
    if (specific) {
      const pool = FINDS.filter(f => f.cat === cat && f.rarity <= Math.min(5, maxTier + 1));
      r.findId = pool[Math.floor(rng() * pool.length)].id;
      r.mult = +(1.7 + rng() * 0.6).toFixed(2);
    } else {
      r.cat = cat; r.minRarity = 1 + Math.floor(rng() * Math.min(3, maxTier));
      r.mult = +(1.35 + r.minRarity * 0.1 + rng() * 0.3).toFixed(2);
    }
    if (s.requests.some(o => o.findId && o.findId === r.findId || o.cat && o.cat === r.cat)) continue;
    s.requests.push(r);
  }
}
export function wantedBy(findOrItem) {
  return G.s.requests.find(r => requestMatches(r, findOrItem));
}
export function fulfillRequest(reqId, uid) {
  const r = G.s.requests.find(x => x.id === reqId);
  const it = findOwned(uid);
  if (!r || !it || !requestMatches(r, it)) return;
  removeOwned(uid);
  recordSale(it, requestPrice(r, it));
  addXP(30);
  G.s.requests.splice(G.s.requests.indexOf(r), 1);
  toast(`${r.who} is thrilled with the ${FIND_BY_ID[it.findId].name}!`, 'gold');
  milestone('request');
  checkMilestones(); save(); events.change();
}

// ---------- Restoration workbench ----------
export const benchSlots = () => G.s.upgrades.bench2 ? 2 : 1;
export const restoreCost = (it, job) => Math.max(RESTORE_JOBS[job].minCost, Math.round(it.value * RESTORE_JOBS[job].costMul / 5) * 5);
export const restoreChance = job => Math.min(0.97, RESTORE_JOBS[job].base + (skill('restore') - 1) * 0.05);
export function restorePreview(it, job) {
  const J = RESTORE_JOBS[job];
  const to = Math.min(CONDITIONS.length - 1, it.cond + J.steps);
  const purist = job === 'full' && PURIST_CATS.includes(FIND_BY_ID[it.findId].cat);
  return { to, value: Math.round(it.value / CONDITIONS[it.cond].mult * CONDITIONS[to].mult * (purist ? PURIST_MULT : 1)), purist };
}
export function canRestore(it, job) {
  if (G.s.workshop.length >= benchSlots()) return 'Workbench is busy.';
  if (it.cond >= CONDITIONS.length - 1) return 'Already mint.';
  if (job === 'full' && it.restored) return 'Already fully restored.';
  if (G.s.money < restoreCost(it, job)) return 'Not enough cash.';
  return null;
}
export function startRestore(uid, job) {
  const it = findOwned(uid);
  if (!it || canRestore(it, job)) return;
  G.s.money -= restoreCost(it, job);
  it.paid += restoreCost(it, job); // counts toward cost basis, so profit stays honest
  removeOwned(uid);
  G.s.workshop.push({ item: it, job, daysLeft: RESTORE_JOBS[job].days });
  save(); events.change();
}
function finishRestore(j) {
  const it = j.item, J = RESTORE_JOBS[j.job], f = FIND_BY_ID[it.findId];
  const from = CONDITIONS[it.cond].name, oldValue = it.value;
  const roll = Math.random();
  const ok = roll < restoreChance(j.job);
  let steps = 0, note;
  if (ok) {
    steps = J.steps + (Math.random() < (skill('restore') - 1) * 0.025 ? 1 : 0);
    note = steps > J.steps ? 'Came out better than expected!' : 'Looks great.';
  } else if (Math.random() < J.botch * (1 - (skill('restore') - 1) * 0.06)) {
    steps = -1; note = 'Botched it - stripped too much original finish.';
  } else note = "Couldn't do much with it.";
  const to = clamp(it.cond + steps, 0, CONDITIONS.length - 1);
  const purist = j.job === 'full' && ok && PURIST_CATS.includes(f.cat) && !it.restored;
  it.value = Math.round(it.value / CONDITIONS[it.cond].mult * CONDITIONS[to].mult * (purist ? PURIST_MULT : 1));
  it.cond = to;
  if (j.job === 'full' && ok) it.restored = true;
  G.s.garage.push(it);
  if (ok) { addXP(15 + steps * 5); milestone('restore'); }
  return `Workbench: ${f.name} ${from} -> ${CONDITIONS[to].name} (${fmt(oldValue)} -> ${fmt(it.value)}). ${note}${purist ? ' (Purists knock a bit off for non-original paint.)' : ''}`;
}

// ---------- Day cycle ----------
// Snapshot for the end-of-day summary.
export function startDay() {
  const s = G.s;
  s.dayStart = { day: s.day, money: s.money, earned: s.stats.earned, spent: s.stats.spent, sold: s.stats.sold, bought: s.stats.bought, km: s.stats.km, xp: s.xp, level: s.level, encounters: s.encounters, seen: Object.keys(s.catalog).length };
  s.todayBest = null;
}
export function daySummary() {
  const s = G.s, d = s.dayStart;
  if (!d) return null;
  return { day: d.day, sold: s.stats.sold - d.sold, earned: s.stats.earned - d.earned, bought: s.stats.bought - d.bought, spent: s.stats.spent - d.spent,
    km: s.stats.km - d.km, levels: s.level - d.level, encounters: s.encounters - d.encounters, newFinds: Object.keys(s.catalog).length - d.seen, best: s.todayBest };
}
export function sleep() {
  const report = [];
  const s = G.s;
  const moneyBefore = s.dayStart?.money ?? s.money;
  s.lastSummary = daySummary();
  report.push(`Living costs: -${fmt(LIVING_COST)}`);
  s.money -= LIVING_COST;
  if (s.pendingGas > 0) { report.push(`Gas: -${fmt(s.pendingGas)}`); s.money -= s.pendingGas; s.pendingGas = 0; }
  if (s.shop) report.push(...runShopDay());
  for (const j of [...s.workshop]) {
    if (--j.daysLeft <= 0) { s.workshop.splice(s.workshop.indexOf(j), 1); report.push(finishRestore(j)); }
  }
  s.day++;
  const before = s.requests.length;
  refreshRequests();
  if (s.requests.length > before) report.push(`${s.requests.length - before} new request${s.requests.length - before > 1 ? 's' : ''} on the collectors' wanted board.`);
  for (const it of [...s.cargo, ...s.garage]) delete it.bump;
  ensureDemand();
  if (s.day % RESTOCK_DAYS === 1) report.push('Word is the locations have new stuff turned up (restocked).');
  const sh = SHOP_BY_ID[s.rumor.shop];
  report.push(`Rumor: ${sh.name} is hungry for ${CATEGORIES[s.rumor.cat].name} today.`);
  checkMilestones();
  if (s.lastSummary) s.lastSummary.net = s.money - moneyBefore;
  startDay();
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
    // Fill collector requests before dumping surplus on other stores.
    for (const r of [...G.s.requests]) {
      const it = [...sh.storage, ...G.s.garage].find(x => requestMatches(r, x));
      if (!it) continue;
      const arr = sh.storage.includes(it) ? sh.storage : G.s.garage;
      arr.splice(arr.indexOf(it), 1);
      const price = requestPrice(r, it);
      recordSale(it, price, true); addXP(30);
      G.s.requests.splice(G.s.requests.indexOf(r), 1);
      out.push(`Manager delivered a ${FIND_BY_ID[it.findId].name} to ${r.who} for ${fmt(price)}.`);
    }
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

export function buyUpgrade(id, price = UPGRADE_BY_ID[id].cost) {
  const u = UPGRADE_BY_ID[id];
  if (G.s.upgrades[id]) return 'Already owned.';
  if (u.needs === 'partner' && !G.s.partner) return 'You need a partner to run a truck.';
  if (G.s.money < price) return `Need ${fmt(price)}.`;
  G.s.money -= price;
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

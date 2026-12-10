// Encounters: diners, the bar, police stops, yard sales and the Pickers' Hangout.
// House rule of this game: whatever happens, your only moves are PICK something up and HAGGLE for it.
// Each encounter is a small physics room (reusing Interior) full of "goods" with price tags.
import * as THREE from 'three';
import { Interior } from './interior.js';
import {
  GOODS, DINERS, DINER_MENU, BAR, POLICE, YARD_SELLERS, MINIGAMES, PERSONAS, FIND_BY_ID, CATEGORIES, RARITY, LOCATIONS,
  LOCATION_BY_ID, SHOP_BY_ID, JUNK_BY_ID, CONDITIONS, SKILL_MAX, OWN_SHOP,
} from './data.js';
import {
  G, fmt, save, events, addBuff, addRel, addNote, estimate, gainFind, rollFind, bestFindIn, rumorForDay, unlockLocation,
  milestone, mulberry32, hashStr, wantedBy, requestLabel, ensureDemand, markSeen,
} from './state.js';
import { buildParts, box, label, person, vehicleMesh, catColor, signPlane } from './meshes.js';
import { tokenAsk, usePlay } from './minigames.js';

const hex = c => '#' + c.toString(16).padStart(6, '0');
const pickOne = (rng, a) => a[Math.floor(rng() * a.length)];
const bestTier = () => Math.max(1, ...LOCATIONS.filter(L => G.s.unlockedLocs.includes(L.id)).map(L => L.tier));
const dayKey = (...k) => [...k, G.s.day].join(':');
const once = (...k) => !G.s.plays[dayKey(...k)];
const markOnce = (...k) => { G.s.plays[dayKey(...k)] = 1; save(); };

export class EncounterScene extends Interior {
  start(def) {
    this.def = def;
    this.settled = !def.mustSettle;
    this.B = { d: def.d, name: def.title };
    this.L = { owner: def.who };
    this.initWorld(def.bg ?? 0x16120e, def.fog ?? 40);
    const st = def.style;
    if (def.outdoor) {
      this.scene.background = new THREE.Color(0xa9c4d8);
      this.scene.fog = new THREE.Fog(0xa9c4d8, 40, 160);
      this.scene.add(new THREE.HemisphereLight(0xdfefff, 0x6b6b55, 1.4));
      const sun = new THREE.DirectionalLight(0xfff4e0, 1.8);
      sun.position.set(12, 30, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
      const sc = sun.shadow.camera; sc.left = sc.bottom = -20; sc.right = sc.top = 20;
      this.scene.add(sun);
    } else {
      this.scene.add(new THREE.HemisphereLight(0x9098a0, 0x302820, 0.7));
      this.scene.add(new THREE.AmbientLight(0xffffff, 0.2));
      for (const [x, z] of [[-def.w / 4, -def.d / 4], [def.w / 4, -def.d / 4], [-def.w / 4, def.d / 4], [def.w / 4, def.d / 4]]) {
        const pl = new THREE.PointLight(st.light, 10, Math.max(def.w, def.d), 1.4);
        pl.position.set(x, def.h - 0.5, z); this.scene.add(pl);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffeeaa }));
        bulb.position.copy(pl.position); this.scene.add(bulb);
      }
    }
    this.addFlashlight();
    this.flash.visible = this.flashOn && !def.outdoor && !!def.dark;
    this.buildRoom(def.w, def.d, def.h, st, { outdoor: def.outdoor, noStripes: true });
    if (def.outdoor) { // your ride waits by the exit
      const car = vehicleMesh(G.s.vehicle, G.s.vehicle === 'pickup' ? 0xa53c3c : 0x4a6fa5);
      car.position.set(3.2, 0, def.d / 2 - 0.5); car.rotation.y = Math.PI / 2;
      this.scene.add(car);
      this.staticBox(2.4, 1, 1.1, 3.2, 1, def.d / 2 - 0.5);
      const t = label('YOUR RIDE', { height: 0.4, bg: 'rgba(30,120,30,0.9)' }); t.position.set(3.2, 2.6, def.d / 2 - 0.5); this.scene.add(t);
      this.doorPos = new THREE.Vector3(1.2, 1.2, def.d / 2 - 0.8);
    }
    this.props = [];
    this.npcs = [];
    def.build(this);
    this.makePlayer();
    this.settle();
  }

  // Static furniture with a collider.
  solid(w, h, d, color, x, y, z) {
    this.scene.add(box(w, h, d, color, x, y, z));
    this.staticBox(w / 2, h / 2, d / 2, x, y, z);
  }
  npc(name, color, x, z, faceYaw = 0) {
    const p = person(color);
    p.position.set(x, 0, z); p.rotation.y = faceYaw;
    this.scene.add(p);
    const t = label(name, { height: 0.32 }); t.position.set(x, 2.25, z); this.scene.add(t);
    this.staticBox(0.35, 1, 0.35, x, 1, z);
    this.npcs.push(p);
    return p;
  }
  prop(x, z, r, text, act) { this.props.push({ x, z, r, text, act }); }

  // g = { name, desc, ask, owner, P, apply(price, scene), item?, locked?, parts?, color? }
  spawnGood(g, x, y, z, rot = 0) {
    const f = g.item && FIND_BY_ID[g.item.findId];
    const { group, size } = buildParts(f ? f.parts : g.parts, f ? catColor(f.cat) : g.color);
    const k = f ? 1 : (g.scale || 2); // menu items are tiny in real life; make them easy to grab
    group.scale.setScalar(k); size.multiplyScalar(k);
    const o = this.addObj(group, size, f ? f.mass : 0.6, x, y, z, rot, { kind: 'good', name: g.name, good: g, item: g.item, find: f });
    o.priceTag = label(g.locked ? 'NOT YET' : g.ask ? fmt(g.ask) : 'FREE', { height: 0.17, bg: g.locked ? 'rgba(90,90,90,0.85)' : 'rgba(170,30,30,0.9)', depthTest: false });
    this.scene.add(o.priceTag);
    return o;
  }
  removeObj(o) { if (o.priceTag) this.scene.remove(o.priceTag); super.removeObj(o); }

  update(dt, input) {
    super.update(dt, input);
    for (const o of this.objs) if (o.priceTag) o.priceTag.position.set(o.body.position.x, o.body.position.y + o.size.y / 2 + (this.pile.includes(o) ? 0.85 : 0.3), o.body.position.z);
    const t = performance.now() / 1000;
    this.npcs.forEach((p, i) => { p.children[1].position.y = 1.62 + Math.sin(t * 2 + i) * 0.02; });
  }

  updateLook() {
    super.updateLook();
    const o = this.held || this.look?.obj;
    if (o?.kind === 'good' && o.find && markSeen(o.find.id)) this.hooks.toast(`New catalog entry: ${o.find.name} (+10 XP)`);
  }

  infoFor(o) {
    const g = o.good, f = o.find, e = g.item && estimate(g.item);
    return {
      good: true, name: g.name, desc: g.desc, owner: g.owner,
      ask: g.locked ? '-' : g.ask ? fmt(g.ask) : 'Free',
      cat: f ? CATEGORIES[f.cat].name : null, color: f ? hex(catColor(f.cat)) : null,
      rarity: e && (e.showRarity || G.s.catalog[f.id]?.bought) ? RARITY[f.rarity] : null,
      est: e ? `${fmt(e.lo)} - ${fmt(e.hi)}${e.showCond ? ` · ${CONDITIONS[g.item.cond].name}` : ''}` : null,
      note: g.locked || null,
      wanted: g.item ? (w => w ? `${w.who} wants ${requestLabel(w)}` : null)(wantedBy(g.item)) : null,
      inPile: this.pile.includes(o),
      pile: this.pile.length ? `Pile: ${this.pile.length} item${this.pile.length > 1 ? 's' : ''}` : null,
    };
  }

  nearProp() {
    const p = this.player.position;
    let best = null, bd = 1e9;
    for (const pr of this.props) { const d = Math.hypot(p.x - pr.x, p.z - pr.z); if (d < pr.r && d < bd) { best = pr; bd = d; } }
    return best;
  }

  prompt() {
    if (this.held) {
      const g = this.held.kind === 'good';
      return `[E] drop   [LMB] throw${g ? `   [B] haggle for it   [T] ${this.pile.includes(this.held) ? 'remove from' : 'add to'} pile` : ''}`;
    }
    const o = this.look?.obj;
    if (o) {
      const heavy = o.mass > this.limitFor(o);
      let s = heavy ? `Too heavy to lift (${o.mass}kg) - shove it [LMB]` : `[E] pick up ${o.kind === 'junk' ? o.name.toLowerCase() : ''}`;
      if (o.kind === 'good') s += this.pile.includes(o) ? `   [B] haggle for the pile (${this.pile.length})   [T] remove from pile` : '   [B] haggle for it   [T] add to pile';
      return s;
    }
    const pr = this.nearProp();
    if (pr) return `[E] ${pr.text()}`;
    if (this.nearDoor()) return this.settled ? `[E] ${this.def.exitText}` : this.def.lockText;
    if (this.pile.length) return `[B] haggle for your pile of ${this.pile.length}`;
    return this.def.hint || '';
  }

  interact() {
    if (this.held || this.look?.obj) return super.interact();
    const pr = this.nearProp();
    if (pr) return pr.act();
    if (this.nearDoor()) {
      if (!this.settled) { this.hooks.toast(this.def.lockSay); return; }
      this.hooks.exit();
    }
  }

  targetFind() { return this.held?.kind === 'good' ? this.held : (this.look?.obj?.kind === 'good' ? this.look.obj : null); }

  togglePile() {
    const o = this.targetFind();
    if (!o) return;
    if (this.pile.includes(o)) { this.pile.splice(this.pile.indexOf(o), 1); this.scene.remove(o.tag); return; }
    if (this.pile.length && this.pile[0].good.owner !== o.good.owner) { this.hooks.toast(`That belongs to ${o.good.owner} - piles are one seller at a time.`); return; }
    if (o.good.locked) { this.hooks.toast(o.good.locked); return; }
    if (!o.tag) o.tag = label('IN PILE', { height: 0.22, bg: 'rgba(40,140,60,0.9)', depthTest: false });
    this.scene.add(o.tag);
    this.pile.push(o);
    this.hooks.toast(`Added ${o.name} to the pile (${this.pile.length}). Bundles haggle cheaper - press B.`);
  }

  offer() {
    const o = this.targetFind();
    const objs = this.pile.length && (!o || this.pile.includes(o)) ? [...this.pile] : o ? [o] : [];
    if (!objs.length) return;
    const goods = objs.map(x => x.good);
    const locked = goods.find(g => g.locked);
    if (locked) { this.hooks.toast(`${locked.owner}: "${locked.lockedSay || locked.locked}"`); return; }
    const def = this.def;
    if (def.isBanned?.()) { this.hooks.toast(def.bannedSay); return; }
    const total = goods.reduce((t, g) => t + g.ask, 0);
    this.hooks.openDeal({
      who: goods[0].owner, P: goods[0].P, goods, mustSettle: !this.settled && def.mustSettle,
      memKey: def.id, greeting: def.greet?.(goods), refuseMsg: def.refuseMsg,
      onRefuse: () => def.onRefuse?.(this),
      onBought: price => {
        for (const x of objs) { const p = x.body.position; this.poof(new THREE.Vector3(p.x, p.y, p.z)); this.removeObj(x); }
        let left = price;
        goods.forEach((g, i) => {
          const part = i === goods.length - 1 ? left : total ? Math.round(price * g.ask / total) : 0;
          left -= part;
          g.apply(part, this);
        });
        G.s.encounters++;
        this.settled = true;
        def.onDeal?.(goods, price, this);
        save(); events.change();
      },
    });
  }
}

// ---------- shared bits ----------
const good = (id, owner, P, apply, extra = {}) => ({ ...GOODS[id], owner, P, apply, ...extra });
const findGood = (item, owner, P, ask, prefix = '') => {
  const f = FIND_BY_ID[item.findId];
  return { name: prefix + f.name, desc: `${CATEGORIES[f.cat].name} - worth whatever your eye says it is.`, ask, owner, P, item,
    apply: (price, sc) => { const where = gainFind(item.findId, item.cond, item.value, price, 'encounter'); if (where === 'garage') sc.hooks.toast(`No room in the ${G.s.vehicle === 'pickup' ? 'truck' : 'wagon'} - ${f.name} will be delivered to your garage.`); } };
};
const STYLES = {
  diner: c => ({ wall: c, floor: 0xd0ccc4, light: 0xfff0d0, ceil: 0xe8e4dc }),
  bar: { wall: 0x4a3020, floor: 0x3a2a1a, light: 0xffa060, ceil: 0x1a120c },
  hangout: { wall: 0xc8a878, floor: 0x8a6a4a, light: 0xffe0b0, ceil: 0x3a2a1a },
  road: { wall: 0x000000, floor: 0x5f7a52 },
};
function counter(sc, w, z, color = 0x8a3a3a) {
  sc.solid(w, 1.0, 0.7, color, 0, 0.5, z);
  sc.scene.add(box(w + 0.1, 0.06, 0.8, 0xe0e0e0, 0, 1.03, z));
  return 1.06;
}
function stools(sc, w, z) { for (let x = -w / 2 + 0.8; x < w / 2; x += 1.3) { sc.scene.add(box(0.08, 0.7, 0.08, 0x888888, x, 0.35, z)); sc.scene.add(box(0.45, 0.08, 0.45, 0xb03030, x, 0.72, z)); } }
function table(sc, x, z, w = 1.4, d = 0.9, color = 0x8a6a4a) {
  sc.solid(w, 0.08, d, color, x, 0.78, z);
  sc.scene.add(box(0.12, 0.74, 0.12, 0x444444, x, 0.37, z));
  return 0.82;
}

// Gossip helpers
function areaGossip(D, chatty) {
  const best = bestFindIn(D.area);
  if (!best) {
    const L = LOCATION_BY_ID[D.area.find(id => !G.s.unlockedLocs.includes(id)) || D.area[0]];
    return `${D.waitress}: "Never been out to ${L.name}? ${L.unlock?.hint || `Talk to the pickers in town.`}"`;
  }
  const f = FIND_BY_ID[best.item.findId];
  const locked = getRelLocked(best);
  return chatty
    ? `${D.waitress}: "My cousin saw a ${f.name} in ${best.L.owner}'s ${best.b.name} out at ${best.L.name}${locked ? ` - but they only let friends in there` : ''}."`
    : `${D.waitress}: "Folks say there's something ${RARITY[f.rarity].name.toLowerCase()} - ${CATEGORIES[f.cat].name.toLowerCase()}, I think - sitting in the ${best.b.name} at ${best.L.name}."`;
}
const getRelLocked = best => (G.s.rel[best.L.id] || 0) < best.b.unlockAt;

// ---------- Diners ----------
export function dinerDef(D) {
  const P = PERSONAS[D.persona];
  const banned = () => G.s.banned[D.id] === G.s.day;
  const W = 13, Dd = 10;
  return {
    id: D.id, title: D.name, who: D.waitress, w: W, d: Dd, h: 3.6, style: STYLES.diner(D.color),
    exitText: `leave ${D.name}`, hint: 'Pick something off the counter and haggle for it [B]. That\'s how breakfast works out here.',
    isBanned: banned, bannedSay: `${D.waitress}: "You've had your fill today, hon. Out."`,
    refuseMsg: `"That's it! Out of my diner - come back tomorrow."`,
    onRefuse: sc => { G.s.banned[D.id] = G.s.day; sc.settled = true; save(); },
    greet: goods => goods.length > 1 ? `"Combo, huh? ${fmt(Math.round(goods.reduce((t, g) => t + g.ask, 0) * (1 - 0.05 * (goods.length - 1) - P.bundleDisc)))} for the lot."` : `"${goods[0].name}? That's ${fmt(goods[0].ask)}, sugar. Prices are on the board."`,
    onEnter: sc => sc.hooks.toast(banned() ? `${D.waitress}: "You again? Not today."` : `${D.waitress}: "Sit anywhere. Pick what you want off the counter."`),
    build: sc => {
      const top = counter(sc, W - 3, -Dd / 2 + 2.2);
      stools(sc, W - 3, -Dd / 2 + 3.2);
      sc.npc(D.waitress, 0xe07a9a, 0, -Dd / 2 + 0.9);
      sc.scene.add(box(W - 1, 1.2, 0.1, 0x303030, 0, 2.6, -Dd / 2 + 0.06));
      const menu = signPlane(`${D.name.toUpperCase()} · COFFEE · PIE · SPECIAL · PAPER`, W - 1.4, 0.8, '#202020', '#ffe080');
      menu.position.set(0, 2.6, -Dd / 2 + 0.13); sc.scene.add(menu);
      // booths along the side walls with regulars
      for (const z of [-0.5, 2.2]) for (const side of [-1, 1]) {
        table(sc, side * (W / 2 - 1.2), z, 1.2, 1.4, 0xb8b0a0);
        sc.solid(1.4, 0.9, 0.3, 0x9a2a2a, side * (W / 2 - 1.2), 0.45, z - 0.95);
      }
      sc.npc('Regular', 0x6a8a6a, -(W / 2 - 1.2), 0.5, Math.PI);
      sc.npc('Trucker', 0x8a6a4a, W / 2 - 1.2, 3.2, Math.PI);
      DINER_MENU.forEach((id, i) => {
        if (!once(D.id, id)) return;
        const g = good(id, D.waitress, P, () => { markOnce(D.id, id); dinerEffect(D, id); });
        sc.spawnGood(g, -3 + i * 2, top + 0.05, -Dd / 2 + 2.2);
      });
      if (DINER_MENU.every(id => !once(D.id, id))) sc.hooks.toast(`${D.waitress}: "Kitchen's closed for you today, hon. Come back tomorrow."`);
    },
  };
}
function dinerEffect(D, id) {
  if (id === 'coffee') { addBuff('coffee', 'Caffeinated', 'eye', 1); const best = bestFindIn(D.area); addNote(areaGossip(D, D.persona === 'chatty'), best ? 'loc:' + best.L.id : null); }
  else if (id === 'pie') {
    const locs = D.area.filter(l => G.s.unlockedLocs.includes(l));
    if (!locs.length) { addBuff('pie', 'Sugar rush', 'charm', 1); return; }
    for (const l of locs) addRel(l, 3);
    addNote(`You took the rest of ${D.name}'s pie to ${locs.map(l => LOCATION_BY_ID[l].owner).join(' and ')}. (+relationship)`);
  } else if (id === 'special') { addBuff('special_s', 'Stuffed', 'strength', 1); addBuff('special_c', 'Well-fed', 'charm', 1); }
  else if (id === 'paper') {
    G.s.plays[dayKey('paper')] = D.id;
    addNote(`Classifieds: "YARD SALE TODAY - everything must go!" on the road near ${D.name}.`, 'yard:yp');
  }
}

// ---------- The Rusty Nail (bar) ----------
export function barDef() {
  const P = PERSONAS[BAR.persona], Pm = PERSONAS.shrewd;
  const W = 14, Dd = 12;
  return {
    id: 'bar', title: BAR.name, who: BAR.bartender, w: W, d: Dd, h: 3.8, style: STYLES.bar, dark: true, bg: 0x0c0806,
    exitText: `leave ${BAR.name}`, hint: 'Everything in here is for sale if you haggle right. [B] on anything with a price tag.',
    isBanned: () => G.s.banned.bar === G.s.day, bannedSay: `${BAR.bartender}: "You're cut off, pal."`,
    refuseMsg: '"You\'re cut off. Out."', onRefuse: sc => { G.s.banned.bar = G.s.day; sc.settled = true; save(); },
    greet: goods => goods[0].id === 'mystery' ? `The Stranger: "${fmt(goods[0].ask)}. No peeking."` : `"${fmt(goods.reduce((t, g) => t + g.ask, 0))}. Cash."`,
    onEnter: sc => sc.hooks.toast(`${BAR.bartender}: "What'll it be? Grab it off the bar and we'll talk price."`),
    build: sc => {
      const top = counter(sc, W - 4, -Dd / 2 + 2.4, 0x5a3418);
      stools(sc, W - 4, -Dd / 2 + 3.4);
      sc.npc(BAR.bartender, 0x7a3a2a, -1, -Dd / 2 + 1.0);
      for (let i = 0; i < 9; i++) sc.scene.add(box(0.12, 0.35, 0.12, [0x2a6a2a, 0x8a4a1a, 0xc8c8c8][i % 3], -4 + i, 1.8, -Dd / 2 + 0.3));
      sc.scene.add(box(W - 2, 0.06, 0.4, 0x3a2414, 0, 1.6, -Dd / 2 + 0.3));
      const neon = signPlane('THE RUSTY NAIL', 5, 0.8, '#1a0a0a', '#ff5050'); neon.position.set(0, 3.0, -Dd / 2 + 0.1); sc.scene.add(neon);
      // jukebox
      sc.solid(1.2, 1.8, 0.7, 0xc87a2a, W / 2 - 1, 0.9, -1.5);
      sc.scene.add(box(0.9, 0.6, 0.05, 0xffd080, W / 2 - 1, 1.3, -1.13));
      // back booth: the stranger
      table(sc, -W / 2 + 1.6, Dd / 2 - 3, 1.6, 1.2, 0x3a2414);
      sc.npc('The Stranger', 0x2a2a2a, -W / 2 + 0.7, Dd / 2 - 3, Math.PI / 2);
      // pool table for atmosphere
      sc.solid(1.4, 0.8, 2.4, 0x2a6a3a, 4.2, 0.4, 2.4);
      const items = [['beer', -3], ['whiskey', -1]];
      for (const [id, x] of items) if (once('bar', id)) sc.spawnGood(good(id, BAR.bartender, P, () => { markOnce('bar', id); barEffect(id); }), x, top + 0.05, -Dd / 2 + 2.4);
      if (once('bar', 'jukebox')) sc.spawnGood(good('jukebox', BAR.bartender, P, () => { markOnce('bar', 'jukebox'); barEffect('jukebox'); }), W / 2 - 1, 1.85, -1.5);
      if (once('bar', 'mystery')) {
        const ask = 60 + G.s.level * 20;
        sc.spawnGood(good('mystery', 'The Stranger', Pm, () => { markOnce('bar', 'mystery'); mysteryBox(sc); }, { ask }), -W / 2 + 1.7, 0.85, Dd / 2 - 3);
      }
    },
  };
}
function barEffect(id) {
  if (id === 'beer') {
    const r = rumorForDay(G.s.day + 1);
    addNote(`Over a beer: "Tomorrow ${SHOP_BY_ID[r.shop].name} is paying top dollar for ${CATEGORIES[r.cat].name}."`, 'shop:' + r.shop);
  } else if (id === 'whiskey') {
    addBuff('whiskey', 'Liquid courage', 'charm', 1);
    const best = bestFindIn(G.s.unlockedLocs);
    if (best) addNote(`Whiskey talk: "Best piece in the county right now? A ${FIND_BY_ID[best.item.findId].name} in the ${best.b.name} at ${best.L.name}."`, 'loc:' + best.L.id);
  } else if (id === 'jukebox') addBuff('jukebox', 'Feeling lucky', 'haggle', 1);
}
function mysteryBox(sc) {
  if (Math.random() < 0.35) { sc.hooks.toast(['It\'s a box of bowling trophies. Worthless.', 'Forty pounds of National Geographic.', 'Somebody\'s dentures. Why.'][Math.floor(Math.random() * 3)], 'bad'); return; }
  const it = rollFind(Math.random, bestTier());
  const where = gainFind(it.findId, it.cond, it.value, 0, 'bar');
  sc.hooks.toast(`Inside: ${FIND_BY_ID[it.findId].name}! (${where === 'vehicle' ? 'in your vehicle' : 'sent to your garage'})`, 'gold');
}

// ---------- Police stop ----------
export function policeDef() {
  const P = { ...PERSONAS[POLICE.persona], name: 'By-the-book', desc: 'Little patience. A firm, fair offer settles it; lowballs cost double.' };
  const fine = POLICE.fineBase + POLICE.finePerLevel * G.s.level;
  const rng = mulberry32(hashStr('cop' + G.s.day));
  const conf = rollFind(rng, bestTier());
  const W = 16, Dd = 14;
  const who = POLICE.officer;
  return {
    id: 'police', title: 'Pulled over on the Open Road', who, w: W, d: Dd, h: 5, outdoor: true, style: STYLES.road, mustSettle: true,
    exitText: 'get back in your ride', lockText: `${who} is watching you. Pick something from the cruiser and settle up [B].`,
    lockSay: `${who}: "Not so fast. We're not done here."`,
    refuseMsg: `"That's it. Full ticket, double fine."`,
    onRefuse: sc => {
      const pay = Math.min(G.s.money, fine * 2);
      G.s.money -= pay; sc.settled = true;
      sc.hooks.toast(`${who} writes you the full ticket: ${fmt(pay)}.`, 'bad'); save(); events.change();
    },
    greet: goods => `"${fmt(goods.reduce((t, g) => t + g.ask, 0))}. Consider it a... processing fee."`,
    onDeal: (goods, price, sc) => sc.hooks.toast(`${who}: "Drive safe now. And slow down."`),
    onEnter: sc => {
      sc.hooks.toast(`${who}: "License and registration... Tell ya what. Pick something outta the cruiser and make me an offer. We'll call it a fine."`, 'tip');
      if (G.s.money < fine * 0.3) { sc.settled = true; sc.hooks.toast(`${who}: "...You're broke, aren't ya. Get outta here."`); }
    },
    build: sc => {
      // road
      sc.scene.add(box(W + 60, 0.02, 7, 0x4a4a4a, 0, 0.01, 0));
      for (let x = -30; x < 30; x += 4) sc.scene.add(box(2, 0.03, 0.2, 0xe8d16a, x, 0.02, 0));
      // cruiser, trunk towards the player
      const car = vehicleMesh('car', 0xf0f0f0);
      car.position.set(-2, 0, -2.5); car.rotation.y = Math.PI;
      sc.scene.add(car);
      sc.scene.add(box(0.8, 0.18, 0.3, 0xff2020, -2.4, 1.85, -3.2), box(0.8, 0.18, 0.3, 0x2040ff, -1.6, 1.85, -3.2));
      sc.scene.add(box(1.92, 0.3, 1.2, 0x111111, -2, 0.85, -4.2)); // black hood
      sc.staticBox(1.0, 0.53, 2.35, -2, 0.53, -2.5);
      sc.staticBox(0.9, 0.05, 1.5, -2, 1.72, -2.2); // roof
      const doorsign = signPlane('COUNTY SHERIFF', 2.6, 0.4, '#f0f0f0', '#1a2a6a'); doorsign.position.set(-2.97, 0.9, -2.5); doorsign.rotation.y = -Math.PI / 2; sc.scene.add(doorsign);
      // the "evidence table" - Dale's idea of due process
      const ty = table(sc, 1.2, 0.8, 2.8, 1.0, 0x6a6a6a);
      const et = label('EVIDENCE (FOR SALE)', { height: 0.22, bg: 'rgba(20,40,90,0.9)' }); et.position.set(1.2, 2.5, 0.4); sc.scene.add(et);
      sc.npc(who, 0x1a2a4a, 1.6, -0.6, 0);
      const items = [
        good('ticket', who, P, () => sc.hooks.toast('You are now the proud owner of a traffic cone.'), { ask: fine, scale: 1.3 }),
        good('donuts', who, P, () => addBuff('donuts', 'Cop\'s cruller', 'charm', 1), { ask: Math.round(fine * 1.2) }),
        good('hat', who, P, () => addBuff('hat', 'Looking official', 'charm', 2), { ask: Math.round(fine * 1.5) }),
        findGood(conf, who, P, fine + Math.round(conf.value * 0.55), 'Confiscated '),
      ];
      items[3].desc = `Evidence locker overflow. ${who} would "lose the paperwork" for the right price.`;
      sc.spawnGood(items[0], 0.1, ty, 0.8);
      sc.spawnGood(items[1], 0.9, ty, 0.8);
      sc.spawnGood(items[3], 1.9, ty, 0.8);
      sc.spawnGood(items[2], -2.0, 1.8, -2.2);
      // cones on the shoulder
      for (const x of [3, 5, 7]) sc.spawnJunk({ name: 'Cone', mass: 2, parts: GOODS.ticket.parts }, x, 0.1, -4.5, 0);
    },
  };
}

// ---------- Yard sales ----------
export function yardDef(site) {
  const rng = mulberry32(hashStr('yard' + site.id + G.s.day));
  const seller = pickOne(rng, YARD_SELLERS);
  const P = PERSONAS[seller.persona];
  const n = 3 + Math.floor(rng() * 3);
  const loc = LOCATION_BY_ID[site.locId];
  const W = 14, Dd = 12;
  const items = [];
  for (let i = 0; i < n; i++) {
    const it = rollFind(rng, Math.max(1, loc.tier - (rng() < 0.5 ? 1 : 0)), Object.keys(loc.cats));
    const ask = Math.max(5, Math.round(it.value * (0.45 + rng() * 0.65) / 5) * 5); // yard sales: sometimes a steal, sometimes a rip-off
    items.push({ it, ask, i });
  }
  return {
    id: 'yard:' + site.id, title: `${seller.name}'s Yard Sale`, who: seller.name, w: W, d: Dd, h: 5, outdoor: true, style: STYLES.road,
    exitText: 'head back to your ride', hint: 'Everything must go! [B] to haggle, [T] to pile things up for a bundle price.',
    isBanned: () => G.s.banned[site.id] === G.s.day, bannedSay: `${seller.name}: "We're closed. For you, anyway."`,
    refuseMsg: '"Sale\'s over for you, bud."', onRefuse: sc => { G.s.banned[site.id] = G.s.day; save(); },
    onEnter: sc => sc.hooks.toast(`${seller.name}: "Everything's priced to go! Well. Mostly."`),
    build: sc => {
      sc.scene.add(box(W + 60, 0.02, 6, 0x4a4a4a, 0, 0.01, Dd / 2 + 5));
      const tops = [[-3, -2], [2.5, -2.5]].map(([x, z]) => { const y = table(sc, x, z, 2.4, 1.0, 0xd8d0c0); return [x, y, z]; });
      const sign = signPlane('YARD SALE', 2.2, 0.8, '#f8f0d0', '#c02020'); sign.position.set(-5.5, 1.4, 1); sign.rotation.y = 0.4; sc.scene.add(sign);
      sc.scene.add(box(0.08, 1, 0.08, 0x6b5040, -5.5, 0.5, 1));
      sc.npc(seller.name, 0x9a7a5a, 0.2, -4.2);
      sc.scene.add(box(4, 0.1, 3, 0x8a5a3a, 0, 2.9, -4.5)); // carport
      for (const [x, z] of [[-1.9, -3.1], [1.9, -3.1], [-1.9, -5.9], [1.9, -5.9]]) sc.scene.add(box(0.1, 2.9, 0.1, 0x6b5040, x, 1.45, z));
      items.forEach(({ it, ask, i }, k) => {
        if (G.s.plays[dayKey('yard', site.id, i)]) return;
        const g = findGood({ ...it, uid: `yard:${site.id}:${i}` }, seller.name, P, ask);
        const base = g.apply;
        g.apply = (price, s) => { G.s.plays[dayKey('yard', site.id, i)] = 1; base(price, s); };
        const f = FIND_BY_ID[it.findId];
        if (f.size >= 4) sc.spawnGood(g, -2 + (k % 3) * 2, 0.1, 0.5, rng() * 3);
        else { const [x, y, z] = tops[k % 2]; sc.spawnGood(g, x - 0.7 + (k >> 1) * 0.7, y, z, rng()); }
      });
      for (let k = 0; k < 5; k++) sc.spawnJunk(JUNK_BY_ID[pickOne(rng, ['box', 'box', 'chair_broken', 'bucket', 'tire'])], (k % 2 ? 1 : -1) * (4 + rng() * 2), 0.1, -4 + rng() * 6, rng() * 3);
    },
  };
}

// ---------- Pickers' Hangout ----------
export function hangoutDef() {
  const s = G.s;
  ensureDemand();
  const W = 18, Dd = 14;
  const PP = { dusty: PERSONAS.easygoing, marge: PERSONAS.horsetrader, frankie: PERSONAS.chatty, pete: PERSONAS.stubborn };
  const frankieHere = !s.partner && (s.level >= 6 && s.money >= 5000 || s.hangout.metFrankie);
  return {
    id: 'hangout', title: "Pickers' Hangout Diner", who: 'the pickers', w: W, d: Dd, h: 3.8, style: STYLES.hangout,
    exitText: "leave the Pickers' Hangout", hint: 'Tips, deals and tabletop games - pick it up and haggle [B].',
    onEnter: sc => sc.hooks.toast(`Dusty Dave: "Heard ${SHOP_BY_ID[s.rumor.shop].name} is paying top dollar for ${CATEGORIES[s.rumor.cat].name} today."`, 'tip'),
    build: sc => {
      counter(sc, 8, -Dd / 2 + 1.6, 0x7a4a2a);
      sc.npc('Flo', 0xe07a9a, 0, -Dd / 2 + 0.7);
      // Wanted board on the left wall
      const board = signPlane("COLLECTORS' WANTED BOARD", 3, 0.5, '#3a2a1a', '#ffe080');
      board.position.set(-W / 2 + 0.08, 2.4, -2); board.rotation.y = Math.PI / 2; sc.scene.add(board);
      sc.scene.add(box(0.06, 1.4, 3, 0xb08a5a, -W / 2 + 0.05, 1.5, -2));
      for (let k = 0; k < s.requests.length; k++) sc.scene.add(box(0.03, 0.4, 0.4, 0xf8f8f0, -W / 2 + 0.1, 1.5, -3 + k * 0.6));
      sc.prop(-W / 2 + 1.2, -2, 2.2, () => `read the collectors' wanted board (${s.requests.length})`, () => sc.hooks.openPanel('requests'));
      const seat = (name, color, x, z) => { const y = table(sc, x, z, 1.6, 1.1); sc.npc(name, color, x, z - 1.1); return y; };
      // Dusty: tip + Swap Meet Shuffle
      const dY = seat('Dusty Dave', 0x8a7a5a, -4, -2.5);
      if (!s.unlockedLocs.includes('salvage')) sc.spawnGood(good('napkin', 'Dusty Dave', PP.dusty, () => unlockLocation('salvage', 'tip from Dusty Dave'),
        { locked: s.level < 2 ? 'Dusty: come back at Lv 2' : null, lockedSay: 'Come back when you\'ve got a few more miles on ya. (Lv 2)' }), -4.4, dY, -2.5);
      spawnToken(sc, 'shuffle', -3.6, dY, -2.4);
      // Marge: tips, lesson, Tinker Table
      const mY = seat('Marge', 0xb05a8a, 4, -2.5);
      if (!s.unlockedLocs.includes('drivein')) sc.spawnGood(good('notebook', 'Marge', PP.marge, () => unlockLocation('drivein', 'tip from Marge'),
        { locked: s.level < 4 ? 'Marge: come back at Lv 4' : null, lockedSay: 'Sugar, you\'re not ready for the drive-in. (Lv 4)' }), 3.5, mY, -2.6);
      if (!s.hangout.margeLesson) sc.spawnGood(good('lesson', 'Marge', PP.marge, () => {
        s.skills.haggle = Math.min(SKILL_MAX, s.skills.haggle + 1); s.hangout.margeLesson = true;
        sc.hooks.toast('Marge: "Never say the first number, sugar." (+1 Haggling)', 'good');
      }, { locked: s.level < 3 ? 'Marge: lessons from Lv 3' : null, lockedSay: 'Lessons are for pickers with a little experience. (Lv 3)' }), 4.5, mY, -2.4);
      // Tinker Table workbench
      sc.solid(2.6, 0.1, 1.0, 0x7a6040, W / 2 - 2, 0.95, 3);
      sc.scene.add(box(0.1, 0.9, 0.9, 0x5a4530, W / 2 - 3.2, 0.45, 3), box(0.1, 0.9, 0.9, 0x5a4530, W / 2 - 0.8, 0.45, 3));
      const tt = label('TINKER TABLE', { height: 0.35 }); tt.position.set(W / 2 - 2, 2.1, 3); sc.scene.add(tt);
      spawnToken(sc, 'merge', W / 2 - 2, 1.0, 3);
      // Frankie: partnership
      if (frankieHere || s.partner) {
        s.hangout.metFrankie = true;
        const fY = seat('Frankie', 0x3a7a9a, -4, 2.5);
        if (!s.partner) sc.spawnGood(good('contract', 'Frankie', PP.frankie, () => {
          s.partner = true; milestone('partner');
          sc.hooks.toast('Frankie: "Partners! Let\'s go dig up some legends."', 'gold');
          unlockLocation('compound', 'Frankie knows the Colonel');
        }, { locked: s.level < 6 ? 'Frankie: partners at Lv 6' : null, lockedSay: 'Get to Lv 6 and we\'ll talk.' }), -4, fY, 2.5);
      }
      // Pete: the big one
      if (s.level >= 8 || s.shop) {
        const pY = seat('Old Pete', 0x6a6a6a, 4, 2.5);
        if (!s.unlockedLocs.includes('warehouse')) sc.spawnGood(good('ledger', 'Old Pete', PP.pete, () => unlockLocation('warehouse', 'Old Pete\'s ledger'),
          { locked: s.level < 10 ? 'Pete: Lv 10 only' : null, lockedSay: 'Come back when you\'re Lv 10, kid.' }), 4, pY, 2.5);
      }
    },
  };
}
function spawnToken(sc, gameId, x, y, z) {
  const M = MINIGAMES[gameId];
  const ask = tokenAsk(gameId);
  const g = good(M.token, M.host, PERSONAS[M.persona], () => {
    usePlay(gameId);
    setTimeout(() => sc.hooks.openPanel(gameId), 0);
    if (sc.scene) spawnToken(sc, gameId, x, y + 0.3, z);
  }, ask == null ? { ask: 0, locked: 'Closed for today (3 games a day)', lockedSay: 'That\'s enough games for one day.' } : { ask, desc: GOODS[M.token].desc + (ask ? ' (free play used - this one costs.)' : ' First game of the day is free.') });
  sc.spawnGood(g, x, y, z);
}

export function makeEncounter(kind, arg) {
  if (kind === 'diner') {
    const D = DINERS.find(d => d.id === arg);
    return dinerDef(D);
  }
  if (kind === 'bar') return barDef();
  if (kind === 'police') return policeDef();
  if (kind === 'yard') { if (G.s.banned[arg.id] === G.s.day) return `${'The seller'} waves you off. "Closed!"`; return yardDef(arg); }
  if (kind === 'hangout') return hangoutDef();
  return null;
}

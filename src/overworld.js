// Overworld: home town, roads, picking locations. On-foot FPS walker + arcade car.
import * as THREE from 'three';
import { SHOPS, LOCATIONS, LOCATION_BY_ID, TOWN, VEHICLES, DINERS, POLICE, BAR, YARD_SELLERS } from './data.js';
import { G, getRel, relLevelName, chargeGas, vehicle, mulberry32, hashStr, shopOffer } from './state.js';
import { box, mat, label, signPlane, person, vehicleMesh, tree } from './meshes.js';

const TOWN_EXITS = { W: [-100, 0], E: [100, 0], N: [0, -50], S: [0, 50] };
const LOC_EXIT = { miller: 'W', salvage: 'E', hargrove: 'S', drivein: 'S', compound: 'N', warehouse: 'E' };
const LOCK_R = 52;

export class Overworld {
  constructor(camera, hooks) {
    this.camera = camera;
    this.hooks = hooks; // { openPanel(kind, arg), enterBuilding(bId), toast(msg) }
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa9c4d8);
    this.scene.fog = new THREE.Fog(0xa9c4d8, 180, 900);
    this.colliders = []; // { cx, cz, hw, hd, rot } oriented boxes, or { cx, cz, r } circles
    this.interactables = []; // { x, z, r, text: () => string, act: () => void, on?: () => bool }
    this.roads = [];
    this.locGroups = {};
    this.locks = {};

    this.player = { x: -80, z: -20, yaw: Math.atan2(-10, -10), pitch: -0.05, vy: 0, y: 0 };
    this.car = { x: -70, z: -10, heading: Math.PI / 2, speed: 0, mesh: null, kind: null };
    this.inCar = false;
    this.region = 'Home Town';
    this.camPos = new THREE.Vector3();

    this.buildLights();
    this.buildGround();
    this.buildTown();
    for (const L of LOCATIONS) this.buildLocation(L);
    this.buildDiners();
    this.yardGroup = new THREE.Group();
    this.scene.add(this.yardGroup);
    this.buildTrees();
    this.setVehicle();
    this.refresh();
  }

  // ---------- construction ----------
  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0xdfefff, 0x6b6b55, 1.4));
    const sun = new THREE.DirectionalLight(0xfff4e0, 1.8);
    sun.position.set(60, 120, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.far = 400;
    this.sun = sun;
    this.scene.add(sun, sun.target);
  }

  buildGround() {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat(0x7f9a6a));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true;
    this.scene.add(g);
    // town pad
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(220, 120), mat(0x9a9a92));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02; pad.receiveShadow = true;
    this.scene.add(pad);
    this.road(-110, 0, 110, 0, 14);
    this.road(0, -60, 0, 0, 10);
    this.road(0, 0, 0, 60, 10);
    for (const L of LOCATIONS) {
      const [ex, ez] = TOWN_EXITS[LOC_EXIT[L.id]];
      const [lx, lz] = L.pos;
      this.road(ex, ez, lx, lz, 9, 0.05);
    }
  }

  road(x1, z1, x2, z2, w, y = 0.04) {
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, len), mat(0x4a4a4a));
    m.rotation.order = 'YXZ';
    m.rotation.set(-Math.PI / 2, Math.atan2(dx, dz), 0); // lay flat, then align length with the segment
    m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    m.receiveShadow = true;
    this.scene.add(m);
    // centre dashes
    const dashes = Math.floor(len / 12);
    const dashGeo = new THREE.PlaneGeometry(0.3, 4);
    for (let i = 0; i < dashes; i++) {
      const t = (i + 0.5) / dashes;
      const d = new THREE.Mesh(dashGeo, mat(0xe8d16a));
      d.rotation.copy(m.rotation);
      d.position.set(x1 + dx * t, y + 0.01, z1 + dz * t);
      this.scene.add(d);
    }
    this.roads.push([x1, z1, x2, z2, w]);
  }

  // Building with a front door. Local frame: front faces -z of the group (door side).
  building(group, { x, z, w, d, h, color, roof = 'flat', sign, signBg = '#333', door = true }) {
    const b = new THREE.Group();
    b.position.set(x, 0, z);
    b.add(box(w, h, d, color, 0, h / 2, 0));
    if (roof === 'gable') {
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2 - 0.4, 0); shape.lineTo(0, h * 0.45); shape.lineTo(w / 2 + 0.4, 0); shape.lineTo(-w / 2 - 0.4, 0);
      const geo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.6, bevelEnabled: false });
      const r = new THREE.Mesh(geo, mat(0x5b4a40));
      r.position.set(0, h, -d / 2 - 0.3); r.castShadow = true;
      b.add(r);
    } else if (roof === 'quonset') {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 20, 1, false, -Math.PI / 2, Math.PI), mat(0x9aa0a6));
      r.rotation.x = Math.PI / 2; r.rotation.y = Math.PI; r.position.y = h * 0.6; r.castShadow = true;
      b.add(r);
    } else {
      b.add(box(w + 0.4, 0.4, d + 0.4, 0x555555, 0, h + 0.2, 0));
    }
    if (door) {
      const dr = box(2.2, 2.8, 0.1, 0x2a2018, 0, 1.4, -d / 2 - 0.05);
      b.add(dr);
    }
    if (sign) {
      const sp = signPlane(sign, Math.min(w * 0.9, 14), 1.4, signBg);
      sp.position.set(0, Math.min(h - 0.9, 4.2), -d / 2 - 0.08);
      sp.rotation.y = Math.PI;
      b.add(sp);
    }
    group.add(b);
    return b;
  }

  addOBB(cx, cz, hw, hd, rot = 0) { this.colliders.push({ cx, cz, hw, hd, rot }); }

  buildTown() {
    const town = new THREE.Group();
    this.scene.add(town);
    const place = (x, z, opts) => {
      // north side buildings (z < 0) face +z (street), south side face -z
      const north = z < 0;
      const b = this.building(town, { x, z, ...opts });
      b.rotation.y = north ? Math.PI : 0;
      this.addOBB(x, z, opts.w / 2, opts.d / 2);
      const doorZ = north ? z + opts.d / 2 + 1.5 : z - opts.d / 2 - 1.5;
      return { b, doorX: x, doorZ };
    };
    for (const s of SHOPS) {
      const hex = '#' + s.color.toString(16).padStart(6, '0');
      const { doorX, doorZ } = place(s.pos[0], s.pos[1], { w: 20, d: 14, h: 7, color: 0xb9b2a6, sign: s.name, signBg: hex });
      this.interactables.push({ x: doorX, z: doorZ, r: 3.5, text: () => `Enter ${s.name}`, act: () => this.hooks.openPanel('shop', s.id) });
      (this.shopTags ||= {})[s.id] = { x: s.pos[0], z: doorZ + (s.pos[1] < 0 ? -2 : 2), sprite: null, text: '' };
    }
    const home = place(TOWN.home[0], TOWN.home[1], { w: 16, d: 12, h: 5, color: 0xd8d0c0, roof: 'gable', sign: 'HOME', signBg: '#4a6fa5' });
    this.interactables.push({ x: home.doorX, z: home.doorZ, r: 3.5, text: () => 'Go home (sleep, garage, skills)', act: () => this.hooks.openPanel('home') });
    const hang = place(TOWN.hangout[0], TOWN.hangout[1], { w: 20, d: 14, h: 6, color: 0xc8a878, sign: "PICKERS' HANGOUT DINER", signBg: '#8b2b2b' });
    this.interactables.push({ x: hang.doorX, z: hang.doorZ, r: 3.5, text: () => "Enter the Pickers' Hangout", act: () => this.hooks.encounter('hangout') });
    const bar = place(TOWN.bar[0], TOWN.bar[1], { w: 14, d: 12, h: 5, color: 0x6a4a3a, sign: BAR.name.toUpperCase(), signBg: '#601818' });
    this.interactables.push({ x: bar.doorX, z: bar.doorZ, r: 3.5, text: () => G.s.banned.bar === G.s.day ? `${BAR.name} (you're cut off today)` : `Enter ${BAR.name}`,
      act: () => G.s.banned.bar === G.s.day ? this.hooks.toast(`${BAR.bartender}: "You're cut off, pal. Tomorrow."`) : this.hooks.encounter('bar') });
    const deal = place(TOWN.dealer[0], TOWN.dealer[1], { w: 20, d: 14, h: 6, color: 0xa8b8c8, sign: "BUD'S MOTORS & SUPPLY", signBg: '#2b4b8b' });
    this.interactables.push({ x: deal.doorX, z: deal.doorZ, r: 3.5, text: () => "Enter Bud's Motors & Supply", act: () => this.hooks.openPanel('dealer') });

    // Own shop lot: For Sale sign until bought, then a building.
    const [ox, oz] = TOWN.ownShop;
    this.forSale = new THREE.Group();
    this.forSale.add(box(0.2, 2.2, 0.2, 0x6b5040, 0, 1.1, -6));
    const fs = signPlane('FOR SALE - OLD HARDWARE STORE', 4, 1.2, '#b03030');
    fs.position.set(0, 2.2, -6.12); fs.rotation.y = Math.PI;
    this.forSale.add(fs);
    this.forSale.position.set(ox, 0, oz);
    town.add(this.forSale);
    this.ownShopGroup = new THREE.Group();
    this.building(this.ownShopGroup, { x: ox, z: oz, w: 22, d: 14, h: 7, color: 0xe0c890, sign: 'YOUR PICKS EMPORIUM', signBg: '#2e7d32' });
    town.add(this.ownShopGroup);
    this.ownShopCollider = { cx: ox, cz: oz, hw: 11, hd: 7, rot: 0, off: true };
    this.colliders.push(this.ownShopCollider);
    this.interactables.push({ x: ox, z: oz - 8.5, r: 3.5,
      text: () => G.s.shop ? 'Enter your shop' : 'Look at the For Sale sign',
      act: () => G.s.shop ? this.hooks.enterShop() : this.hooks.openPanel('ownshop') });

    // some street dressing
    for (let x = -95; x <= 95; x += 19) {
      for (const z of [-9, 9]) {
        if (Math.abs(x) < 8) continue;
        const pole = box(0.18, 5, 0.18, 0x444444, x, 2.5, z);
        town.add(pole);
        town.add(box(0.5, 0.2, 0.5, 0xffffcc, x, 5, z));
      }
    }
    const welcome = label('HOME TOWN', { height: 3, bg: 'rgba(40,60,90,0.8)' });
    welcome.position.set(0, 9, 0);
    town.add(welcome);
    // exit signs
    for (const L of LOCATIONS) {
      const [ex, ez] = TOWN_EXITS[LOC_EXIT[L.id]];
      const lx = L.pos[0] - ex, lz = L.pos[1] - ez, len = Math.hypot(lx, lz);
      const sx = ex + lx / len * 30, sz = ez + lz / len * 30;
      const s = label(`${L.name} →`, { height: 1.2, bg: 'rgba(30,90,40,0.85)' });
      s.position.set(sx + lz / len * 7, 3, sz - lx / len * 7);
      town.add(s);
      town.add(box(0.15, 2.4, 0.15, 0x555555, sx + lz / len * 7, 1.2, sz - lx / len * 7));
    }
  }

  buildLocation(L) {
    const [px, pz] = L.pos;
    const [ex, ez] = TOWN_EXITS[LOC_EXIT[L.id]];
    const fx = px - ex, fz = pz - ez, fl = Math.hypot(fx, fz);
    const fwd = [fx / fl, fz / fl];
    const rot = Math.atan2(fwd[0], fwd[1]); // local +z = away from town
    const g = new THREE.Group();
    g.position.set(px, 0, pz); g.rotation.y = rot;
    this.scene.add(g);
    this.locGroups[L.id] = g;
    const toWorld = (lx, lz) => {
      const c = Math.cos(rot), s = Math.sin(rot);
      return [px + lx * c + lz * s, pz - lx * s + lz * c];
    };
    L._toWorld = toWorld; L._rot = rot;

    const yard = new THREE.Mesh(new THREE.CircleGeometry(48, 40), mat(0x9b8a6a));
    yard.rotation.x = -Math.PI / 2; yard.position.y = 0.03; yard.receiveShadow = true;
    g.add(yard);

    const slots = [[-26, 10], [26, 10], [24, 38]];
    const colors = { barn: 0x9c3b30, shed: 0x8a7a60, garage: 0x8b9096, house: 0xcfc3a8, bunker: 0x6b6f5a, warehouse: 0x7a7f86 };
    const roofs = { barn: 'gable', shed: 'gable', garage: 'quonset', house: 'gable', bunker: 'flat', warehouse: 'flat' };
    L.buildings.forEach((b, i) => {
      const [lx, lz] = slots[i];
      const bw = Math.min(b.w, 20), bd = Math.min(b.d, 16);
      const bg = this.building(g, { x: lx, z: lz, w: bw, d: bd, h: Math.min(b.h, 6), color: colors[b.style], roof: roofs[b.style], sign: b.name.toUpperCase(), signBg: '#3a2a1a' });
      const lab = label(b.name, { height: 1.2 });
      lab.position.set(0, Math.min(b.h, 6) + 4, 0);
      bg.add(lab);
      const lock = label('LOCKED', { height: 0.8, bg: 'rgba(140,20,20,0.9)' });
      lock.position.set(0, 3.6, -bd / 2 - 0.5);
      bg.add(lock);
      b._lock = lock;
      const [wx, wz] = toWorld(lx, lz);
      this.addOBB(wx, wz, bw / 2, bd / 2, rot);
      const [dx, dz] = toWorld(lx, lz - bd / 2 - 1.6);
      this.interactables.push({ x: dx, z: dz, r: 3.2, loc: L.id,
        text: () => {
          if (getRel(L.id) < b.unlockAt) return `${b.name} - LOCKED (needs ${b.unlockAt} relationship with ${L.owner}, you have ${Math.floor(getRel(L.id))})`;
          return `Search the ${b.name}`;
        },
        act: () => {
          if (getRel(L.id) < b.unlockAt) { this.hooks.toast(`${L.owner}: "Not that one. Not yet, anyway."`); return; }
          this.hooks.enterBuilding(b.id);
        } });
    });
    // owner's house + owner
    this.building(g, { x: -16, z: 40, w: 12, d: 9, h: 4.5, color: 0xd6cdb8, roof: 'gable', door: true });
    const [hx, hz] = toWorld(-16, 40); this.addOBB(hx, hz, 6, 4.5, rot);
    const npc = person(0x7a6a9a);
    npc.position.set(-4, 0, 26);
    npc.rotation.y = Math.PI;
    g.add(npc);
    const nl = label(L.owner, { height: 0.6 }); nl.position.set(-4, 2.4, 26); g.add(nl);
    const [nx, nz] = toWorld(-4, 26);
    this.colliders.push({ cx: nx, cz: nz, r: 0.5 });
    this.interactables.push({ x: nx, z: nz, r: 3, loc: L.id, text: () => `Talk to ${L.owner} (${relLevelName(getRel(L.id))})`, act: () => this.hooks.openPanel('owner', L.id) });

    const title = label(L.name, { height: 3, bg: 'rgba(60,40,20,0.8)' });
    title.position.set(0, 14, 10);
    g.add(title);
    // junk dressing in the yard: rusty car hulks, barrels
    for (let i = 0; i < 6; i++) {
      const a = i * 1.7 + L.tier, r = 20 + (i * 7) % 18;
      const lx = Math.cos(a) * r, lz = Math.sin(a) * r * 0.6 + 22;
      if (Math.abs(lx) < 8 && lz < 30) continue;
      const hulk = box(1.8, 1.2, 4, 0x7a5a40, lx, 0.6, lz); hulk.rotation.y = a;
      g.add(hulk);
      const [wx, wz] = toWorld(lx, lz); this.colliders.push({ cx: wx, cz: wz, r: 1.8 });
    }

    // lock ring
    const ring = new THREE.Group();
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2;
      ring.add(box(0.3, 1.4, 0.3, 0x8a2a2a, Math.cos(a) * LOCK_R, 0.7, Math.sin(a) * LOCK_R));
    }
    const tape = new THREE.Mesh(new THREE.TorusGeometry(LOCK_R, 0.06, 4, 96), mat(0xffcc00));
    tape.rotation.x = Math.PI / 2; tape.position.y = 1.2; ring.add(tape);
    const pl = label(`PRIVATE PROPERTY\n${L.unlock.hint || ''}`, { height: 2.4, bg: 'rgba(140,20,20,0.85)' });
    pl.position.set(0, 4, -LOCK_R - 2); ring.add(pl);
    g.add(ring);
    this.locks[L.id] = ring;
  }

  // A point beside the road out to a location: t along the road, `off` metres to one side.
  roadSpot(locId, t, off) {
    const [ex, ez] = TOWN_EXITS[LOC_EXIT[locId]], [lx, lz] = LOCATION_BY_ID[locId].pos;
    const dx = lx - ex, dz = lz - ez, len = Math.hypot(dx, dz);
    const px = -dz / len, pz = dx / len;
    const x = ex + dx * t + px * off, z = ez + dz * t + pz * off;
    return { x, z, face: Math.atan2(px * Math.sign(off), pz * Math.sign(off)) }; // local -z of a building faces the road
  }

  buildDiners() {
    for (const D of DINERS) {
      const { x, z, face } = this.roadSpot(D.road, D.t, D.side * 18);
      const g = new THREE.Group();
      this.building(g, { x: 0, z: 0, w: 14, d: 10, h: 5, color: D.color, sign: D.name, signBg: '#7a1a1a' });
      g.position.set(x, 0, z); g.rotation.y = face;
      this.scene.add(g);
      this.addOBB(x, z, 7, 5, face);
      const fx = -Math.sin(face), fz = -Math.cos(face); // door direction
      const pole = label(`☕ ${D.name}`, { height: 1.6, bg: 'rgba(120,20,20,0.85)' });
      pole.position.set(x + fx * 9, 7, z + fz * 9); this.scene.add(pole);
      this.scene.add(box(0.2, 6, 0.2, 0x555555, x + fx * 9, 3, z + fz * 9));
      const area = D.area.map(id => LOCATION_BY_ID[id].name).join(' & ');
      this.interactables.push({ x: x + fx * 6.5, z: z + fz * 6.5, r: 3.5,
        text: () => G.s.banned[D.id] === G.s.day ? `${D.name} (thrown out for today)` : `Enter ${D.name} (gossip about ${area})`,
        act: () => G.s.banned[D.id] === G.s.day ? this.hooks.toast(`${D.waitress} flips the sign to CLOSED when she sees you.`) : this.hooks.encounter('diner', D.id) });
    }
  }

  // Today's yard sales: two random spots on roads you can drive, plus one from the newspaper classifieds.
  yardSites() {
    const rng = mulberry32(hashStr('yards' + G.s.day));
    const sites = [];
    const roads = LOCATIONS.filter(L => G.s.unlockedLocs.includes(L.id));
    for (let i = 0; i < 2; i++) {
      const L = roads[Math.floor(rng() * roads.length)];
      sites.push({ id: `y${i}`, locId: L.id, ...this.roadSpot(L.id, 0.15 + rng() * 0.2 + i * 0.4, (rng() < 0.5 ? 1 : -1) * 11) });
    }
    const paper = G.s.plays['paper:' + G.s.day];
    const D = DINERS.find(d => d.id === paper);
    if (D) sites.push({ id: 'yp', locId: D.road, ...this.roadSpot(D.road, D.t + 0.08, -D.side * 11) });
    return sites;
  }
  buildYardSales() {
    this.yardGroup.clear();
    this.interactables = this.interactables.filter(i => !i.yard);
    for (const site of this.yardSites()) {
      const g = new THREE.Group();
      g.position.set(site.x, 0, site.z); g.rotation.y = site.face;
      g.add(box(2.4, 0.08, 1, 0xd8d0c0, -1.6, 0.8, 1), box(2.4, 0.08, 1, 0xd8d0c0, 1.6, 0.8, 1));
      for (let k = 0; k < 5; k++) g.add(box(0.3, 0.3, 0.3, [0xd9534f, 0xf0ad4e, 0x5bc0de, 0x8d6e63, 0xab47bc][k], -2.4 + k * 1.2, 1.0, 1));
      const sign = signPlane('YARD SALE', 2.4, 0.9, '#f8f0d0', '#c02020'); sign.position.set(0, 1.6, -1.2); sign.rotation.y = Math.PI; g.add(sign);
      g.add(box(0.1, 1.2, 0.1, 0x6b5040, 0, 0.6, -1.15));
      const p = person(0x9a7a5a); p.position.set(0, 0, 2.2); g.add(p);
      const tag = label('YARD SALE', { height: 1.2, bg: 'rgba(200,40,40,0.85)' }); tag.position.set(0, 4.5, 0); g.add(tag);
      this.yardGroup.add(g);
      const seller = YARD_SELLERS[Math.floor(mulberry32(hashStr('yard' + site.id + G.s.day))() * YARD_SELLERS.length)];
      this.interactables.push({ yard: true, x: site.x, z: site.z, r: 5,
        text: () => G.s.banned[site.id] === G.s.day ? `${seller.name}'s yard sale (closed to you)` : `Browse ${seller.name}'s yard sale`,
        act: () => G.s.banned[site.id] === G.s.day ? this.hooks.toast(`${seller.name}: "Sale's over for you, bud."`) : this.hooks.encounter('yard', site) });
    }
    this._yardKey = this.yardKey();
  }
  yardKey() { return `${G.s.day}:${G.s.plays['paper:' + G.s.day] || ''}:${G.s.unlockedLocs.length}`; }

  // Floating "buys 3 of yours · ~$420" tags over shops, so you can see where to sell without going in.
  updateShopTags() {
    for (const id in this.shopTags) {
      const t = this.shopTags[id];
      let n = 0, sum = 0;
      for (const it of G.s.cargo) { const v = shopOffer(id, it); if (v) { n++; sum += v; } }
      const hot = G.s.rumor?.shop === id;
      const text = n ? `Buys ${n} of yours · ~$${sum.toLocaleString()}${hot ? ' 🔥' : ''}` : '';
      if (text === t.text) continue;
      t.text = text;
      if (t.sprite) { this.scene.remove(t.sprite); t.sprite.material.map.dispose(); t.sprite = null; }
      if (!text) continue;
      t.sprite = label(text, { height: 1.3, bg: hot ? 'rgba(170,60,20,0.88)' : 'rgba(30,90,40,0.88)' });
      t.sprite.position.set(t.x, 9.5, t.z);
      this.scene.add(t.sprite);
    }
  }

  // Where you were before an encounter, so we can put you back.
  snapshot() { return { inCar: this.inCar, x: this.player.x, z: this.player.z, yaw: this.player.yaw, pitch: this.player.pitch }; }
  restore(snap) {
    Object.assign(this.player, { x: snap.x, z: snap.z, yaw: snap.yaw, pitch: snap.pitch });
    this.car.speed = 0;
    if (snap.inCar) this.enterCar(); else this.inCar = false;
  }

  buildTrees() {
    const rng = (() => { let a = 1234; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
    const nearRoad = (x, z, pad) => this.roads.some(([x1, z1, x2, z2, w]) => {
      const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2));
      return Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)) < w / 2 + pad;
    });
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.4, 2, 6);
    const topGeo = new THREE.ConeGeometry(1.8, 4.5, 7);
    const N = 700;
    const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x6b5040), N);
    const tops = new THREE.InstancedMesh(topGeo, mat(0x4f7a4a), N);
    tops.castShadow = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0, tries = 0;
    while (n < N && tries < 20000) {
      tries++;
      const x = (rng() - 0.5) * 2000, z = (rng() - 0.5) * 2000;
      if (Math.abs(x) < 120 && Math.abs(z) < 70) continue;
      if (LOCATIONS.some(L => Math.hypot(x - L.pos[0], z - L.pos[1]) < 62)) continue;
      if (nearRoad(x, z, 22)) continue; // keep the verges clear for diners and yard sales
      const s = 0.7 + rng() * 0.8;
      sc.set(s, s, s);
      m.compose(p.set(x, s, z), q, sc); trunks.setMatrixAt(n, m);
      m.compose(p.set(x, 3.8 * s, z), q, sc); tops.setMatrixAt(n, m);
      this.colliders.push({ cx: x, cz: z, r: 0.5 * s });
      n++;
    }
    trunks.count = tops.count = n;
    this.scene.add(trunks, tops);
  }

  setVehicle() {
    const kind = G.s.vehicle;
    if (this.car.kind === kind) return;
    if (this.car.mesh) this.scene.remove(this.car.mesh);
    this.car.mesh = vehicleMesh(kind, VEHICLES[kind].color);
    this.car.kind = kind;
    this.scene.add(this.car.mesh);
    this.cargoGroup = new THREE.Group();
    this.car.mesh.add(this.cargoGroup);
  }

  // Called when game state changes: locks, own shop, vehicle.
  refresh() {
    for (const L of LOCATIONS) {
      this.locks[L.id].visible = !G.s.unlockedLocs.includes(L.id);
      for (const b of L.buildings) b._lock.visible = getRel(L.id) < b.unlockAt;
    }
    const owned = !!G.s.shop;
    this.forSale.visible = !owned;
    this.ownShopGroup.visible = owned;
    this.ownShopCollider.off = !owned;
    this.setVehicle();
    if (this._yardKey !== this.yardKey()) this.buildYardSales();
    this.updateShopTags();
    // show cargo as little crates on the roof / bed
    if (this.cargoGroup) {
      this.cargoGroup.clear();
      const n = G.s.cargo.length;
      for (let i = 0; i < Math.min(n, 12); i++) {
        const c = box(0.5, 0.4, 0.5, 0xb8936a, ((i % 3) - 1) * 0.55, (this.car.kind === 'pickup' ? 1.35 : 1.95) + Math.floor(i / 6) * 0.42, -0.6 - (Math.floor(i / 3) % 2) * 0.6 - (this.car.kind === 'pickup' ? 0.9 : 0));
        this.cargoGroup.add(c);
      }
    }
  }

  // ---------- placement ----------
  teleport(where) {
    if (where === 'town') {
      this.car.x = -70; this.car.z = -8; this.car.heading = Math.PI / 2;
    } else if (typeof where === 'object') {
      this.car.x = where.x; this.car.z = where.z; this.car.heading = where.heading || 0;
    } else {
      const L = LOCATION_BY_ID[where];
      const [x, z] = L._toWorld(0, -14);
      this.car.x = x; this.car.z = z; this.car.heading = L._rot;
    }
    this.car.speed = 0;
    this.exitCar();
  }

  exitCar() {
    this.inCar = false;
    const h = this.car.heading;
    // try left side, then right side
    for (const side of [1, -1, 0]) {
      const x = this.car.x + Math.cos(h) * 2.6 * side - (side === 0 ? Math.sin(h) * 4 : 0);
      const z = this.car.z - Math.sin(h) * 2.6 * side - (side === 0 ? Math.cos(h) * 4 : 0);
      this.player.x = x; this.player.z = z;
      if (!this.collidesCircle(x, z, 0.45)) break;
    }
    this.player.yaw = h + Math.PI; // look the way the car points (camera looks along -z)
    this.player.pitch = -0.05;
  }

  // ---------- collision ----------
  collidesCircle(x, z, r) {
    for (const c of this.colliders) if (!c.off && this.pushOut(c, { x, z }, r, true)) return true;
    return false;
  }
  // returns normal [nx,nz] if overlapping; if !test, moves p out
  pushOut(c, p, r, test = false) {
    if (c.r !== undefined) {
      const dx = p.x - c.cx, dz = p.z - c.cz, d = Math.hypot(dx, dz), m = c.r + r;
      if (d >= m || d === 0) return null;
      const nx = dx / d, nz = dz / d;
      if (!test) { p.x = c.cx + nx * m; p.z = c.cz + nz * m; }
      return [nx, nz];
    }
    const cos = Math.cos(c.rot), sin = Math.sin(c.rot);
    const dx = p.x - c.cx, dz = p.z - c.cz;
    // to local (inverse of group rotation.y = rot)
    const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
    const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
    let ox = lx - qx, oz = lz - qz, d = Math.hypot(ox, oz);
    let nlx, nlz, pen;
    if (d > 0) {
      if (d >= r) return null;
      nlx = ox / d; nlz = oz / d; pen = r - d;
    } else { // centre inside box: push out along least-penetration axis
      const px = c.hw - Math.abs(lx), pz = c.hd - Math.abs(lz);
      if (px < pz) { nlx = Math.sign(lx) || 1; nlz = 0; pen = px + r; } else { nlx = 0; nlz = Math.sign(lz) || 1; pen = pz + r; }
    }
    // back to world
    const nx = nlx * cos + nlz * sin, nz = -nlx * sin + nlz * cos;
    if (!test) { p.x += nx * pen; p.z += nz * pen; }
    return [nx, nz];
  }
  resolve(p, r) {
    let hit = null;
    for (const c of this.colliders) {
      if (c.off) continue;
      if (Math.abs(p.x - c.cx) > 40 || Math.abs(p.z - c.cz) > 40) continue;
      const n = this.pushOut(c, p, r);
      if (n) hit = n;
    }
    // locked location rings
    for (const L of LOCATIONS) {
      if (G.s.unlockedLocs.includes(L.id)) continue;
      const dx = p.x - L.pos[0], dz = p.z - L.pos[1], d = Math.hypot(dx, dz);
      if (d < LOCK_R + r) {
        const nx = dx / (d || 1), nz = dz / (d || 1);
        p.x = L.pos[0] + nx * (LOCK_R + r); p.z = L.pos[1] + nz * (LOCK_R + r);
        hit = [nx, nz];
        if (!this._lockMsg || performance.now() - this._lockMsg > 4000) {
          this._lockMsg = performance.now();
          this.hooks.toast(`${L.name} is private property. ${L.unlock.hint || ''}`);
        }
      }
    }
    return hit;
  }

  // ---------- per-frame ----------
  update(dt, input) {
    if (this.inCar) this.updateCar(dt, input); else this.updateWalk(dt, input);
    // region
    let region = 'Open Road';
    if (Math.abs(this.focusX) < 120 && Math.abs(this.focusZ) < 70) region = 'Home Town';
    for (const L of LOCATIONS) {
      if (Math.hypot(this.focusX - L.pos[0], this.focusZ - L.pos[1]) < 60) {
        region = L.name;
        if (G.s.unlockedLocs.includes(L.id) && !G.s.visitedLocs.includes(L.id)) {
          G.s.visitedLocs.push(L.id);
          this.hooks.toast(`Arrived at ${L.name}. Talk to ${L.owner} and search the buildings.`);
        }
      }
    }
    this.region = region;
    this.sun.position.set(this.focusX + 60, 120, this.focusZ + 40);
    this.sun.target.position.set(this.focusX, 0, this.focusZ);
  }

  updateWalk(dt, input) {
    const p = this.player;
    p.yaw -= input.mdx * 0.0022; p.pitch -= input.mdy * 0.0022;
    p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch));
    const speed = input.keys.has('ShiftLeft') ? 10 : 5.5;
    let mx = 0, mz = 0;
    if (input.keys.has('KeyW')) mz -= 1; if (input.keys.has('KeyS')) mz += 1;
    if (input.keys.has('KeyA')) mx -= 1; if (input.keys.has('KeyD')) mx += 1;
    const l = Math.hypot(mx, mz) || 1;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    p.x += (mx * c + mz * s) / l * speed * dt;
    p.z += (-mx * s + mz * c) / l * speed * dt;
    this.resolve(p, 0.45);
    if (input.pressed.has('Space') && p.y <= 0) p.vy = 5;
    p.vy -= 15 * dt; p.y = Math.max(0, p.y + p.vy * dt);
    this.camera.position.set(p.x, 1.6 + p.y, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    this.focusX = p.x; this.focusZ = p.z;
    this.placeCar();
  }

  updateCar(dt, input) {
    const c = this.car, v = vehicle();
    const k = input.keys;
    const fwd = k.has('KeyW') || k.has('ArrowUp'), back = k.has('KeyS') || k.has('ArrowDown');
    const left = k.has('KeyA') || k.has('ArrowLeft'), right = k.has('KeyD') || k.has('ArrowRight');
    const boost = k.has('ShiftLeft') ? 1.25 : 1;
    if (fwd) c.speed += (c.speed < 0 ? 30 : 16) * dt;
    else if (back) c.speed -= (c.speed > 0 ? 30 : 10) * dt;
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 6 * dt);
    if (k.has('Space')) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 40 * dt);
    c.speed = Math.max(-10, Math.min(v.speed * boost, c.speed));
    const steer = (left ? 1 : 0) - (right ? 1 : 0);
    const turn = steer * 1.9 * Math.min(1, Math.abs(c.speed) / 8) * Math.sign(c.speed) * (k.has('Space') ? 1.6 : 1);
    c.heading += turn * dt;
    const ox = c.x, oz = c.z;
    c.x += Math.sin(c.heading) * c.speed * dt;
    c.z += Math.cos(c.heading) * c.speed * dt;
    // two-circle body
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
    let hit = false;
    for (const off of [1.4, -1.4]) {
      const p = { x: c.x + fx * off, z: c.z + fz * off };
      const n = this.resolve(p, 1.15);
      if (n) {
        hit = true;
        c.x = p.x - fx * off; c.z = p.z - fz * off;
        const into = (fx * n[0] + fz * n[1]) * Math.sign(c.speed);
        if (into < -0.5) c.speed *= -0.25; else c.speed *= 0.9;
      }
    }
    if (hit && Math.abs(c.speed) > 12) this.hooks.bump?.();
    const moved = Math.hypot(c.x - ox, c.z - oz);
    chargeGas(moved);
    // Speed on the open road and you might meet Officer Dale.
    this.speeding = this.region === 'Open Road' && c.speed > v.speed * 1.05;
    if (this.speeding && G.s.lastPoliceDay !== G.s.day && G.s.stats.bought > 0) {
      this.speedT = (this.speedT || 0) + dt;
      if (Math.random() < POLICE.chancePerSec * dt * Math.min(2, this.speedT / 2)) {
        G.s.lastPoliceDay = G.s.day; this.speedT = 0;
        this.hooks.pulledOver?.();
      }
    } else this.speedT = 0;
    this.placeCar(steer);
    // chase cam
    const target = new THREE.Vector3(c.x - fx * 10, 4.5, c.z - fz * 10);
    this.camPos.lerp(target, 1 - Math.exp(-dt * 5));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(c.x + fx * 4, 1.4, c.z + fz * 4);
    this.focusX = c.x; this.focusZ = c.z;
  }

  placeCar(steer = 0) {
    const c = this.car;
    c.mesh.position.set(c.x, 0, c.z);
    c.mesh.rotation.set(0, c.heading, steer * Math.min(1, Math.abs(c.speed) / 30) * 0.05);
  }

  enterCar() {
    this.inCar = true;
    const fx = Math.sin(this.car.heading), fz = Math.cos(this.car.heading);
    this.camPos.set(this.car.x - fx * 10, 4.5, this.car.z - fz * 10);
  }

  // ---------- interaction ----------
  nearest() {
    if (this.inCar) return null;
    const p = this.player;
    let best = null, bd = 1e9;
    const dCar = Math.hypot(p.x - this.car.x, p.z - this.car.z);
    if (dCar < 4) { best = { text: () => `Get in the ${vehicle().name}`, act: () => this.enterCar() }; bd = dCar; }
    for (const it of this.interactables) {
      const d = Math.hypot(p.x - it.x, p.z - it.z);
      if (d < it.r && d < bd) { best = it; bd = d; }
    }
    return best;
  }
  prompt() {
    if (this.inCar) return `Driving ${vehicle().name} - ${Math.round(Math.abs(this.car.speed) * 2.237)} mph${this.speeding ? '  🚨 SPEEDING' : ''}   [E] get out   [Space] handbrake   [M] map`;
    const n = this.nearest();
    return n ? `[E] ${n.text()}` : '';
  }
  interact() {
    if (this.inCar) {
      if (Math.abs(this.car.speed) > 3) { this.hooks.toast('Slow down before hopping out!'); return; }
      this.car.speed = 0; this.exitCar(); return;
    }
    const n = this.nearest();
    if (n) n.act();
  }
  placeAtShopDoor() {
    const [ox, oz] = TOWN.ownShop;
    this.player.x = ox; this.player.z = oz - 9.5; this.player.yaw = 0; this.player.pitch = 0;
    this.inCar = false;
  }
  // where to put player when leaving a building
  returnFrom(bId) {
    for (const L of LOCATIONS) {
      const i = L.buildings.findIndex(b => b.id === bId);
      if (i < 0) continue;
      const slots = [[-26, 10], [26, 10], [24, 38]];
      const [lx, lz] = slots[i];
      const bd = Math.min(L.buildings[i].d, 16);
      const [x, z] = L._toWorld(lx, lz - bd / 2 - 3);
      this.player.x = x; this.player.z = z; this.player.yaw = L._rot; this.player.pitch = 0;
      this.inCar = false;
    }
  }
}

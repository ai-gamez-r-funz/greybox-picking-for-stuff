// Your own shop as a walkable 3D store: display pedestals, live customers who browse
// and bring offers to the counter (reverse haggling), a manager, and the wanted board.
import * as THREE from 'three';
import { FIND_BY_ID, OWN_SHOP } from './data.js';
import { G, fmt, shopPrice, sellChance, recordSale, milestone, save, events, checkMilestones } from './state.js';
import { box, label, buildParts, catColor, person, signPlane } from './meshes.js';

const W = 22, D = 14, H = 5;
const COLS = [-8, -5.6, -3.2, -0.8, 1.6, 4.0];
const ROWS = [-5, -2, 1];
const COUNTER = { x: 8.5, z: 3, hw: 0.6, hd: 2 };
const DOOR = new THREE.Vector3(0, 0, D / 2 - 0.6);
const BOARD = new THREE.Vector3(-W / 2 + 0.3, 0, -1);
const QUEUE = [[7.2, 3.6], [7.2, 2.4], [7.2, 1.2], [6.2, 4.5]];
const CUSTOMER_COLORS = [0xc0504d, 0x4f81bd, 0x9bbb59, 0x8064a2, 0x4bacc6, 0xf79646, 0x7f7f7f];

const slotPos = i => [COLS[i % 6], ROWS[Math.floor(i / 6)]];

export class ShopFloor {
  constructor(camera, hooks) {
    this.camera = camera;
    this.hooks = hooks; // { exit(), openPanel(kind, arg), toast(msg) }
    this.scene = null;
  }

  enter() {
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(0x2a2520);
    sc.add(new THREE.HemisphereLight(0xfff4e0, 0x6a5a4a, 1.6));
    for (const [x, z] of [[-6, -3], [2, -3], [-2, 3], [6, 2]]) {
      const pl = new THREE.PointLight(0xffe2b0, 18, 14, 1.4);
      pl.position.set(x, H - 0.5, z); sc.add(pl);
      sc.add(box(1.4, 0.08, 0.3, 0xfff6d8, x, H - 0.1, z));
    }
    // shell
    sc.add(box(W, 0.2, D, 0x8a6a48, 0, -0.1, 0));
    for (let x = -W / 2 + 1; x < W / 2; x += 2) sc.add(box(0.03, 0.01, D, 0x6a5038, x, 0.005, 0));
    sc.add(box(W, 0.2, D, 0xe8e0d0, 0, H + 0.1, 0));
    sc.add(box(W, H, 0.3, 0xd8c8a0, 0, H / 2, -D / 2 - 0.15));
    sc.add(box(0.3, H, D, 0xd0c098, -W / 2 - 0.15, H / 2, 0));
    sc.add(box(0.3, H, D, 0xd0c098, W / 2 + 0.15, H / 2, 0));
    for (const sx of [-1, 1]) sc.add(box(W / 2 - 1.3, H, 0.3, 0xd8c8a0, sx * (W / 4 + 0.65), H / 2, D / 2 + 0.15));
    sc.add(box(2.6, H - 3, 0.3, 0xd8c8a0, 0, 3 + (H - 3) / 2, D / 2 + 0.15));
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3), new THREE.MeshBasicMaterial({ color: 0xcfe8ff }));
    glow.position.set(0, 1.5, D / 2 + 0.2); glow.rotation.y = Math.PI; sc.add(glow);
    // windows
    for (const sx of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(5, 2), new THREE.MeshBasicMaterial({ color: 0xbfdcf0 }));
      win.position.set(sx * 6, 2.2, D / 2 - 0.01); win.rotation.y = Math.PI; sc.add(win);
    }
    const sign = signPlane('YOUR PICKS EMPORIUM', 8, 1.1, '#2e7d32');
    sign.position.set(0, H - 1, -D / 2 + 0.01); sc.add(sign);
    // counter + register
    sc.add(box(COUNTER.hw * 2, 1.1, COUNTER.hd * 2, 0x5a3a22, COUNTER.x, 0.55, COUNTER.z));
    sc.add(box(COUNTER.hw * 2 + 0.1, 0.06, COUNTER.hd * 2 + 0.1, 0x3a2a1a, COUNTER.x, 1.13, COUNTER.z));
    sc.add(box(0.5, 0.35, 0.4, 0x333333, COUNTER.x, 1.33, COUNTER.z - 1));
    const reg = label('COUNTER', { height: 0.3 });
    reg.position.set(COUNTER.x + 0.6, 3.2, COUNTER.z); sc.add(reg);
    // wanted board
    sc.add(box(0.08, 1.6, 2.4, 0x7a5a30, BOARD.x, 1.8, BOARD.z));
    for (let i = 0; i < 5; i++) sc.add(box(0.02, 0.35, 0.3, 0xfffbe8, BOARD.x + 0.06, 1.4 + (i % 2) * 0.6, BOARD.z - 0.8 + i * 0.4));
    const bl = label("WANTED BOARD", { height: 0.4, bg: 'rgba(120,80,20,0.9)' });
    bl.position.set(BOARD.x + 0.4, 2.9, BOARD.z); sc.add(bl);
    // pedestals
    this.pedestals = [];
    for (let i = 0; i < OWN_SHOP.maxSlots; i++) {
      const [x, z] = slotPos(i);
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.add(box(1.2, 0.9, 1.2, 0x6b4a32, 0, 0.45, 0));
      g.add(box(1.3, 0.06, 1.3, 0x3a2a1a, 0, 0.92, 0));
      const empty = box(1.2, 0.02, 1.2, 0x555048, x, 0.011, z);
      sc.add(g, empty);
      this.pedestals.push({ g, empty, x, z, item: null });
    }
    this.itemGroup = new THREE.Group(); sc.add(this.itemGroup);
    this.manager = person(0x2e7d32);
    this.manager.position.set(COUNTER.x + 1.1, 0, COUNTER.z);
    this.manager.rotation.y = -Math.PI / 2;
    const ml = label('Manager', { height: 0.3 }); ml.position.y = 2.2; this.manager.add(ml);
    sc.add(this.manager);

    this.player = { x: 0, z: D / 2 - 2, yaw: 0, pitch: -0.1 };
    this.customers = [];
    this.spawnT = 2;
    this.displayKey = '';
    this.refresh();
  }

  // Rebuild pedestal contents when the display changes.
  refresh() {
    if (!this.scene) return;
    const sh = G.s.shop;
    this.manager.visible = !!sh.manager;
    const key = sh.slots + ':' + sh.markup + ':' + sh.display.map(it => it.uid + '@' + (it.markup || '')).join(',');
    if (key === this.displayKey) return;
    this.displayKey = key;
    this.itemGroup.clear();
    this.pedestals.forEach((p, i) => {
      p.g.visible = i < sh.slots;
      p.empty.visible = i >= sh.slots;
      p.item = sh.display[i] || null;
      if (!p.item) return;
      const f = FIND_BY_ID[p.item.findId];
      const { group, size } = buildParts(f.parts, catColor(f.cat));
      const sc = Math.min(1, 1.3 / Math.max(size.x, size.y * 0.7, size.z));
      group.scale.setScalar(sc);
      group.position.set(p.x, 0.95 + size.y * sc / 2, p.z);
      group.rotation.y = 0.4;
      this.itemGroup.add(group);
      const tag = label(`${f.name}\n${fmt(shopPrice(p.item))}`, { height: 0.42 });
      tag.position.set(p.x, 0.95 + size.y * sc + 0.45, p.z);
      this.itemGroup.add(tag);
    });
  }

  // ---------- customers ----------
  spawnCustomer() {
    const slots = this.pedestals.map((p, i) => p.item ? i : -1).filter(i => i >= 0);
    if (!slots.length) return;
    const slot = slots[Math.floor(Math.random() * slots.length)];
    const mesh = person(CUSTOMER_COLORS[Math.floor(Math.random() * CUSTOMER_COLORS.length)]);
    mesh.position.copy(DOOR);
    const bubble = label('...', { height: 0.35 }); bubble.position.y = 2.3; bubble.visible = false; mesh.add(bubble);
    this.scene.add(mesh);
    const [x, z] = slotPos(slot);
    const c = { mesh, bubble, slot, item: this.pedestals[slot].item, state: 'enter', t: 0,
      path: [[x + 1.2, 4.2], [x + 1.2, z + 1.3], [x, z + 1.3]] };
    this.customers.push(c);
  }

  setBubble(c, text) {
    if (c.bubbleText === text) return;
    c.bubbleText = text;
    c.mesh.remove(c.bubble);
    if (!text) return;
    c.bubble = label(text, { height: 0.26, bg: 'rgba(255,255,255,0.9)', color: '#222' });
    c.bubble.position.y = 2.3;
    c.mesh.add(c.bubble);
  }

  walk(c, dt) {
    const target = c.path[0];
    if (!target) return true;
    const p = c.mesh.position, dx = target[0] - p.x, dz = target[1] - p.z, d = Math.hypot(dx, dz);
    const sp = 2.2 * dt;
    c.mesh.rotation.y = Math.atan2(dx, dz);
    if (d <= sp) { p.x = target[0]; p.z = target[1]; c.path.shift(); return !c.path.length; }
    p.x += dx / d * sp; p.z += dz / d * sp;
    c.mesh.position.y = Math.abs(Math.sin(performance.now() / 120)) * 0.05;
    return false;
  }

  leave(c, text) {
    if (c.state === 'leave') return;
    const [x, z] = slotPos(c.slot);
    const p = c.mesh.position;
    c.path = p.z < 3.8 && p.x < 6 ? [[x + 1.2, p.z], [x + 1.2, 4.2], [0, 4.2], [DOOR.x, DOOR.z + 0.5]] : [[p.x, 4.6], [0, 4.6], [DOOR.x, DOOR.z + 0.5]];
    c.state = 'leave';
    this.setBubble(c, text || null);
    this.freeQueue(c);
  }

  freeQueue(c) { c.queue = null; }
  queueSpot() {
    const used = new Set(this.customers.filter(c => c.queue != null).map(c => c.queue));
    for (let i = 0; i < QUEUE.length; i++) if (!used.has(i)) return i;
    return -1;
  }

  updateCustomers(dt) {
    const sh = G.s.shop;
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = Math.max(5, 16 - sh.rep * 1.2) * (0.7 + Math.random() * 0.6);
      if (this.customers.length < 4 && sh.display.length) this.spawnCustomer();
    }
    for (const c of [...this.customers]) {
      const stillThere = sh.display.includes(c.item);
      if (c.state === 'enter') {
        if (!stillThere) this.leave(c, 'Aw, it sold.');
        else if (this.walk(c, dt)) { c.state = 'browse'; c.t = 2.5 + Math.random() * 2.5; this.setBubble(c, 'Hmm...'); c.mesh.rotation.y = Math.PI; }
      } else if (c.state === 'browse') {
        c.t -= dt;
        if (!stillThere) this.leave(c, 'Aw, it sold.');
        else if (c.t <= 0) {
          const mk = c.item.markup || sh.markup;
          const spot = this.queueSpot();
          if (spot >= 0 && Math.random() < Math.min(0.95, sellChance(mk, sh.rep) + 0.1)) {
            const list = shopPrice(c.item);
            c.list = list;
            c.offer = Math.max(1, Math.round(list * (0.78 + Math.min(0.12, sh.rep * 0.015) + Math.random() * 0.12) / 5) * 5);
            c.max = Math.round(list * (0.95 + Math.random() * (0.15 + sh.rep * 0.01)));
            c.queue = spot;
            const [x, z] = slotPos(c.slot);
            c.path = [[x + 1.2, z + 1.3], [x + 1.2, 4.2], QUEUE[spot]];
            c.state = 'toCounter';
            this.setBubble(c, 'I\'ll take it!');
          } else this.leave(c, mk > 1.7 ? 'Pricey...' : 'Just looking.');
        }
      } else if (c.state === 'toCounter') {
        if (!stillThere) this.leave(c, 'Aw, it sold.');
        else if (this.walk(c, dt)) { c.state = 'wait'; c.t = 35; c.mesh.rotation.y = Math.PI / 2; this.setBubble(c, 'Offer: ' + fmt(c.offer)); }
      } else if (c.state === 'wait') {
        if (!stillThere) { this.leave(c, 'Aw, it sold.'); continue; }
        if (c.serving) continue;
        c.t -= dt;
        if (sh.manager && c.t < 33) { this.sell(c, c.offer, true); continue; }
        if (c.t <= 0) { this.leave(c, 'Forget it.'); this.hooks.toast('A customer got tired of waiting at the counter.'); }
      } else if (c.state === 'leave') {
        if (this.walk(c, dt)) { this.scene.remove(c.mesh); this.customers.splice(this.customers.indexOf(c), 1); }
      }
    }
  }

  sell(c, price, byManager) {
    const sh = G.s.shop;
    const i = sh.display.indexOf(c.item);
    if (i < 0) { this.leave(c); return; }
    sh.display.splice(i, 1);
    recordSale(c.item, price, true);
    sh.rep = Math.min(10, sh.rep + 0.15);
    sh.sales++; sh.revenue += price;
    const f = FIND_BY_ID[c.item.findId];
    this.hooks.toast(`${byManager ? 'Manager sold' : 'Sold'} the ${f.name} for ${fmt(price)} (${price - c.item.paid >= 0 ? '+' : ''}${fmt(price - c.item.paid)})`, 'good');
    if (!byManager) milestone('counter_sale');
    c.serving = false;
    this.leave(c, 'Thanks!');
    checkMilestones(); save(); events.change();
  }

  // ---------- frame ----------
  update(dt, input) {
    const p = this.player;
    p.yaw -= input.mdx * 0.0022; p.pitch -= input.mdy * 0.0022;
    p.pitch = Math.max(-1.45, Math.min(1.45, p.pitch));
    const k = input.keys;
    let mx = 0, mz = 0;
    if (k.has('KeyW')) mz -= 1; if (k.has('KeyS')) mz += 1;
    if (k.has('KeyA')) mx -= 1; if (k.has('KeyD')) mx += 1;
    const l = Math.hypot(mx, mz) || 1, sp = (k.has('ShiftLeft') ? 6 : 3.8) * dt;
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    p.x += (mx * c + mz * s) / l * sp; p.z += (-mx * s + mz * c) / l * sp;
    this.collide(p, 0.4);
    this.camera.position.set(p.x, 1.6, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    this.updateCustomers(dt);
  }

  collide(p, r) {
    const boxes = [[COUNTER.x, COUNTER.z, COUNTER.hw, COUNTER.hd]];
    G.s.shop && this.pedestals.forEach((q, i) => { if (i < G.s.shop.slots) boxes.push([q.x, q.z, 0.6, 0.6]); });
    for (const [cx, cz, hw, hd] of boxes) {
      const qx = Math.max(cx - hw, Math.min(cx + hw, p.x)), qz = Math.max(cz - hd, Math.min(cz + hd, p.z));
      const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
      if (d < r && d > 0) { p.x = qx + dx / d * r; p.z = qz + dz / d * r; }
      else if (d === 0) { p.z = cz + hd + r; }
    }
    p.x = Math.max(-W / 2 + r, Math.min(W / 2 - r, p.x));
    p.z = Math.max(-D / 2 + r, Math.min(D / 2 - r, p.z));
  }

  dist(x, z) { return Math.hypot(this.player.x - x, this.player.z - z); }
  waitingCustomer() {
    return this.customers.filter(c => c.state === 'wait').sort((a, b) => a.queue - b.queue)[0];
  }
  nearCounter() { return this.dist(COUNTER.x - 1, COUNTER.z) < 2.6 || this.dist(COUNTER.x + 1.1, COUNTER.z) < 2.2; }

  prompt() {
    if (this.nearCounter()) {
      const c = this.waitingCustomer();
      if (c && !G.s.shop.manager) return `[E] Serve customer: offering ${fmt(c.offer)} for the ${FIND_BY_ID[c.item.findId].name}`;
      return '[E] Back office: manage display, markup, manager';
    }
    if (this.dist(BOARD.x, BOARD.z) < 2.6) return `[E] Read the wanted board (${G.s.requests.length})`;
    if (this.dist(DOOR.x, DOOR.z) < 2) return '[E] Back to Main Street';
    const q = this.pedestals.find((q, i) => i < G.s.shop.slots && this.dist(q.x, q.z) < 1.6);
    if (q) return q.item ? `${FIND_BY_ID[q.item.findId].name}: ${fmt(shopPrice(q.item))}   [E] manage stock` : 'Empty display - [E] manage stock';
    const waiting = this.customers.filter(c => c.state === 'wait').length;
    return waiting && !G.s.shop.manager ? `${waiting} customer${waiting > 1 ? 's' : ''} waiting at the counter!` : '';
  }

  interact() {
    if (this.nearCounter()) {
      const c = this.waitingCustomer();
      if (c && !G.s.shop.manager) { c.serving = true; this.hooks.openPanel('customer', { c, floor: this }); return; }
      this.hooks.openPanel('ownshop'); return;
    }
    if (this.dist(BOARD.x, BOARD.z) < 2.6) { this.hooks.openPanel('requests'); return; }
    if (this.dist(DOOR.x, DOOR.z) < 2) { this.hooks.exit(); return; }
    if (this.pedestals.some((q, i) => i < G.s.shop.slots && this.dist(q.x, q.z) < 1.6)) this.hooks.openPanel('ownshop');
  }

  dispose() {
    this.scene?.traverse(m => { if (m.geometry) m.geometry.dispose(); });
    this.scene = null; this.customers = [];
  }
}

// Building interiors: procedurally cluttered rooms with cannon-es physics.
// Dig through junk, grab/throw/shove things, pry crates, and make offers on finds.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { FIND_BY_ID, JUNK_BY_ID, BUILDING_BY_ID, LOCATION_BY_ID, CATEGORIES, RARITY, CONDITIONS } from './data.js';
import {
  G, mulberry32, hashStr, rollFindsForBuilding, restockEpoch, estimate, askingPrice, liftLimit, throwPower,
  sparkleRadius, markSeen, fmt, tellFor, wantedBy, requestLabel, bundleAsk, isAttached,
} from './state.js';
import { buildParts, box, mat, catColor, label } from './meshes.js';
import { SET } from './settings.js';

const GP = 1, GS = 2, GO = 4; // collision groups: player, static, objects

const STYLE = {
  barn:      { wall: 0x7a4a3a, floor: 0x6d5a44, light: 0xffd9a0 },
  shed:      { wall: 0x6f6452, floor: 0x5a5046, light: 0xffe0b0 },
  garage:    { wall: 0x70767c, floor: 0x5c5f62, light: 0xe8f0ff },
  house:     { wall: 0x9c9080, floor: 0x7a6650, light: 0xffe6c0 },
  bunker:    { wall: 0x5a5e50, floor: 0x4a4c44, light: 0xd0ffd0 },
  warehouse: { wall: 0x6a6e74, floor: 0x55585c, light: 0xf0f4ff },
};

let sparkleTex = null;
function getSparkleTex() {
  if (sparkleTex) return sparkleTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.25, 'rgba(255,230,120,0.8)'); g.addColorStop(1, 'rgba(255,200,50,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillRect(30, 4, 4, 56); x.fillRect(4, 30, 56, 4);
  sparkleTex = new THREE.CanvasTexture(c);
  return sparkleTex;
}

export { STYLE, GP, GS, GO };

export class Interior {
  constructor(camera, hooks) {
    this.camera = camera;
    this.hooks = hooks; // { exit(), openHaggle(item, onBought), toast(msg), info(obj|null) }
    this.scene = null;
    this.world = null;
    this.objs = [];
    this.held = null;
    this.flashOn = true;
    this.ray = new THREE.Raycaster();
    this.ray.far = 3.4;
    this.yaw = 0; this.pitch = 0;
    this.pile = [];
  }

  // Physics world + scene common to every interior (barns and encounter scenes).
  initWorld(bg = 0x0e0d0b, fogFar = 30) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = new THREE.Fog(bg, 8, fogFar);
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -18, 0) });
    this.world.allowSleep = true;
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.friction = 0.45;
    this.world.defaultContactMaterial.restitution = 0.1;
    // player slides frictionlessly against everything; objects keep normal friction
    this.objMat = new CANNON.Material('obj');
    this.playerMat = new CANNON.Material('player');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.objMat, this.objMat, { friction: 0.45, restitution: 0.1 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.playerMat, this.objMat, { friction: 0, restitution: 0 }));
    this.objs = []; this.held = null; this.pile = []; this.particles = [];
  }

  addFlashlight() {
    this.flash = new THREE.SpotLight(0xfff4dd, G.s.upgrades.flashlight ? 60 : 28, G.s.upgrades.flashlight ? 22 : 13, G.s.upgrades.flashlight ? 0.62 : 0.45, 0.5, 1.4);
    this.flash.castShadow = true;
    this.flash.shadow.mapSize.set(1024, 1024);
    this.flash.shadow.camera.near = 0.2;
    this.scene.add(this.flash, this.flash.target);
    this.flash.visible = this.flashOn;
  }

  // Floor, walls, ceiling and a door at +z. opts.outdoor: just ground + invisible fence, no roof.
  buildRoom(w, d, h, st, opts = {}) {
    if (opts.outdoor) {
      this.scene.add(box(w + 60, 0.2, d + 60, st.floor, 0, -0.1, 0));
      this.staticBox(w / 2 + 2, 0.5, d / 2 + 2, 0, -0.5, 0);
      for (const [hx, hz, x, z] of [[w / 2 + 2, 1, 0, -d / 2 - 1], [w / 2 + 2, 1, 0, d / 2 + 1], [1, d / 2 + 2, -w / 2 - 1, 0], [1, d / 2 + 2, w / 2 + 1, 0]]) this.staticBox(hx, 4, hz, x, 3, z);
      this.doorPos = new THREE.Vector3(0, 1.2, d / 2 - 0.5);
      return;
    }
    this.scene.add(box(w, 0.2, d, st.floor, 0, -0.1, 0));
    this.staticBox(w / 2 + 2, 0.5, d / 2 + 2, 0, -0.5, 0);
    this.scene.add(box(w, 0.2, d, st.ceil ?? 0x2a2622, 0, h + 0.1, 0));
    const wallT = 0.3;
    const walls = [
      [w + wallT * 2, h, wallT, 0, h / 2, -d / 2 - wallT / 2],
      [wallT, h, d, -w / 2 - wallT / 2, h / 2, 0],
      [wallT, h, d, w / 2 + wallT / 2, h / 2, 0],
      [w + wallT * 2, h, wallT, 0, h / 2, d / 2 + wallT / 2],
    ];
    for (const [ww, hh, dd, x, y, z] of walls) this.scene.add(box(ww, hh, dd, st.wall, x, y, z));
    // thick colliders so fast-thrown junk can't tunnel through the walls
    this.staticBox(w / 2 + 2, h / 2 + 1, 1, 0, h / 2, -d / 2 - 1);
    this.staticBox(w / 2 + 2, h / 2 + 1, 1, 0, h / 2, d / 2 + 1);
    this.staticBox(1, h / 2 + 1, d / 2 + 2, -w / 2 - 1, h / 2, 0);
    this.staticBox(1, h / 2 + 1, d / 2 + 2, w / 2 + 1, h / 2, 0);
    this.staticBox(w / 2, 0.5, d / 2, 0, h + 0.5, 0); // ceiling collider
    if (!opts.noStripes) for (let y = 0.6; y < h; y += 0.9) this.scene.add(box(w, 0.04, 0.02, 0x000000, 0, y, -d / 2 + 0.01));
    const door = box(2.2, 2.9, 0.12, 0x5a3a20, 0, 1.45, d / 2 - 0.02);
    this.scene.add(door);
    const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.7), new THREE.MeshBasicMaterial({ color: 0xffe8b0 }));
    doorGlow.position.set(0, 1.4, d / 2 - 0.1); doorGlow.rotation.y = Math.PI; doorGlow.material.side = THREE.DoubleSide;
    this.scene.add(doorGlow);
    const ex = label('EXIT', { height: 0.5, bg: 'rgba(30,120,30,0.9)' });
    ex.position.set(0, 3.2, d / 2 - 0.3); this.scene.add(ex);
    this.doorPos = new THREE.Vector3(0, 1.2, d / 2 - 0.5);
  }

  settle() {
    for (let i = 0; i < 180; i++) this.world.step(1 / 60);
    for (const o of this.objs) { o.body.velocity.setZero(); o.body.angularVelocity.setZero(); }
    this.syncMeshes();
  }

  enter(bId) {
    const B = BUILDING_BY_ID[bId];
    const L = LOCATION_BY_ID[B.loc];
    this.B = B; this.L = L;
    const st = STYLE[B.style];
    const { w, d, h } = B;
    this.initWorld(0x0e0d0b, Math.max(w, d) * 1.6);
    // lights
    this.scene.add(new THREE.HemisphereLight(0x8090a0, 0x302820, 0.45));
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.12));
    const bulbs = Math.max(1, Math.round(w * d / 90));
    const lrng = mulberry32(hashStr(bId + 'lights'));
    for (let i = 0; i < bulbs; i++) {
      const pl = new THREE.PointLight(st.light, 14, Math.max(w, d) * 0.7, 1.6);
      const x = (lrng() - 0.5) * (w - 4), z = (lrng() - 0.5) * (d - 4);
      pl.position.set(x, h - 0.6, z);
      this.scene.add(pl);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffeeaa }));
      bulb.position.copy(pl.position); this.scene.add(bulb);
      this.scene.add(box(0.02, 0.6, 0.02, 0x222222, x, h - 0.25, z));
    }
    // light shafts from "windows"
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.2, h * 1.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.06, depthWrite: false }));
    shaft.position.set(-w / 4, h / 2, 0); shaft.rotation.z = 0.5; this.scene.add(shaft);
    this.addFlashlight();
    this.buildRoom(w, d, h, st);
    this.populate(bId);
    this.makePlayer();
    this.settle();
  }

  staticBox(hx, hy, hz, x, y, z) {
    const b = new CANNON.Body({ mass: 0, material: this.objMat, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), collisionFilterGroup: GS, collisionFilterMask: GP | GO });
    b.position.set(x, y, z);
    this.world.addBody(b);
    return b;
  }

  // ---------- generation ----------
  populate(bId) {
    const B = this.B, { w, d, h } = B;
    const rng = mulberry32(hashStr(bId + ':layout:' + restockEpoch() + ':' + G.s.day));
    const R = (a, b) => a + rng() * (b - a);
    const occupied = [];
    const free = (x, z, r) => Math.abs(x) < w / 2 - r && Math.abs(z) < d / 2 - r && !(Math.abs(x) < 2 && z > d / 2 - 4.5) && occupied.every(o => Math.hypot(o[0] - x, o[1] - z) > o[2] + r);
    const spot = (r) => {
      for (let t = 0; t < 60; t++) {
        const x = R(-w / 2 + r, w / 2 - r), z = R(-d / 2 + r, d / 2 - r);
        if (free(x, z, r)) { occupied.push([x, z, r]); return [x, z]; }
      }
      return [R(-w / 2 + 1, w / 2 - 1), R(-d / 2 + 1, d / 2 - 3)];
    };
    // shelves along back and side walls
    this.shelfTops = [];
    const shelfColor = 0x6b5a48;
    const nBack = Math.floor((w - 2) / 3.2);
    for (let i = 0; i < nBack; i++) {
      if (rng() < 0.3) continue;
      const x = -w / 2 + 1.8 + i * 3.2;
      this.shelf(x, -d / 2 + 0.45, 0, shelfColor);
      occupied.push([x, -d / 2 + 0.45, 1.6]);
    }
    const nSide = Math.floor((d - 6) / 3.2);
    for (let i = 0; i < nSide; i++) {
      for (const side of [-1, 1]) {
        if (rng() < 0.45) continue;
        const z = -d / 2 + 3 + i * 3.2;
        this.shelf(side * (w / 2 - 0.45), z, Math.PI / 2, shelfColor);
        occupied.push([side * (w / 2 - 0.45), z, 1.6]);
      }
    }
    // workbench
    if (B.style !== 'bunker') {
      const [bx, bz] = spot(1.8);
      this.scene.add(box(2.6, 0.1, 1.0, 0x7a6040, bx, 0.95, bz));
      for (const [ox, oz] of [[-1.2, -0.4], [1.2, -0.4], [-1.2, 0.4], [1.2, 0.4]]) this.scene.add(box(0.1, 0.95, 0.1, 0x5a4530, bx + ox, 0.47, bz + oz));
      this.staticBox(1.3, 0.05, 0.5, bx, 0.95, bz);
      this.shelfTops.push({ x: bx, z: bz, y: 1.0, w: 2.4, d: 0.8, rot: 0 });
    }

    const junkPool = { barn: ['hay', 'hay', 'box', 'sack', 'bucket', 'plank', 'tire', 'crate', 'pallet', 'tarp'],
      shed: ['box', 'bucket', 'paint', 'plank', 'tire', 'crate', 'chair_broken'],
      garage: ['tire', 'tire', 'barrel', 'box', 'paint', 'crate', 'pallet', 'bucket'],
      house: ['box', 'box', 'box_big', 'chair_broken', 'crate', 'sack'],
      bunker: ['crate', 'crate', 'box', 'barrel', 'sack'],
      warehouse: ['box_big', 'box_big', 'crate', 'pallet', 'box', 'barrel'] }[B.style];
    const pickJunk = () => junkPool[Math.floor(rng() * junkPool.length)];

    const pile = (x, z, n, spread = 0.8) => {
      let y = 0.1;
      for (let i = 0; i < n; i++) {
        const jid = pickJunk(); const j = JUNK_BY_ID[jid === 'tarp' ? 'box' : jid];
        const o = this.spawnJunk(j, x + R(-spread, spread), y + 0.4, z + R(-spread, spread), R(0, Math.PI));
        y += o.size.y + 0.05;
      }
    };

    // finds
    const items = rollFindsForBuilding(bId);
    for (const it of items) {
      const f = FIND_BY_ID[it.findId];
      const pr = it.placeRoll;
      if (f.size >= 8) {
        const [x, z] = spot(1.8);
        this.spawnFind(it, x, 0.2, z, R(0, Math.PI));
        this.spawnJunk(JUNK_BY_ID.tarp, x, 3.0, z, R(0, 1));
        continue;
      }
      if (pr < 0.35) {
        const [x, z] = spot(1.3);
        this.spawnFind(it, x, 0.15, z, R(0, Math.PI));
        pile(x, z, 3 + Math.floor(rng() * 4) + (B.clutter > 1.1 ? 1 : 0), 0.4);
      } else if (pr < 0.5 && bId !== 'miller_barn') { // the very first barn keeps things easy (no crates)
        const [x, z] = spot(0.9);
        this.spawnCrate(it, x, 0.4, z, R(0, Math.PI));
        if (rng() < 0.5) pile(x, z, 2, 0.2);
      } else if (pr < 0.75 && this.shelfTops.length) {
        const s = this.shelfTops[Math.floor(rng() * this.shelfTops.length)];
        const [x, z] = this.shelfPoint(s, rng);
        this.spawnFind(it, x, s.y + 0.3, z, s.rot);
        // clutter next to it
        for (let k = 0; k < 2; k++) {
          const [jx, jz] = this.shelfPoint(s, rng);
          this.spawnJunk(JUNK_BY_ID[rng() < 0.5 ? 'paint' : 'bucket'], jx, s.y + 0.4, jz, 0);
        }
      } else if (pr < 0.9) {
        const [x, z] = spot(1.0);
        this.spawnFind(it, x, 0.15, z, R(0, Math.PI));
        this.spawnJunk(JUNK_BY_ID.tarp, x, 1.6, z, R(0, 1));
        if (rng() < 0.6) pile(x + 1.2, z, 2, 0.3);
      } else {
        const [x, z] = spot(0.8);
        this.spawnFind(it, x, 0.15, z, R(0, Math.PI));
      }
    }
    // decoy crates
    const decoys = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < decoys; i++) { const [x, z] = spot(0.8); this.spawnCrate(null, x, 0.4, z, R(0, 3)); }
    // general junk piles
    const piles = Math.round(w * d / 22 * B.clutter);
    for (let i = 0; i < piles; i++) {
      const [x, z] = spot(1.0);
      pile(x, z, 1 + Math.floor(rng() * 4), 0.7);
    }
    // shelf filler
    for (const s of this.shelfTops) {
      const n = Math.floor(rng() * 3);
      for (let k = 0; k < n; k++) {
        const [x, z] = this.shelfPoint(s, rng);
        this.spawnJunk(JUNK_BY_ID[['box', 'paint', 'bucket'][Math.floor(rng() * 3)]], x, s.y + 0.4, z, 0);
      }
    }
  }

  shelf(x, z, rot, color) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rot;
    const W = 2.8, D = 0.7;
    for (const y of [0.05, 0.85, 1.65]) g.add(box(W, 0.06, D, color, 0, y, 0));
    for (const sx of [-1, 1]) g.add(box(0.08, 2.2, D, color, sx * W / 2, 1.1, 0));
    this.scene.add(g);
    const q = new CANNON.Quaternion().setFromEuler(0, rot, 0);
    for (const y of [0.85, 1.65]) {
      const b = this.staticBox(W / 2, 0.03, D / 2, x, y, z); b.quaternion.copy(q);
      this.shelfTops.push({ x, z, y: y + 0.03, w: W - 0.4, d: D - 0.2, rot });
    }
    for (const sx of [-1, 1]) {
      const ox = Math.cos(rot) * sx * W / 2, oz = -Math.sin(rot) * sx * W / 2;
      const b = this.staticBox(0.04, 1.1, D / 2, x + ox, 1.1, z + oz); b.quaternion.copy(q);
    }
  }
  shelfPoint(s, rng) {
    const lx = (rng() - 0.5) * s.w, lz = (rng() - 0.5) * s.d;
    const c = Math.cos(s.rot), sn = Math.sin(s.rot);
    return [s.x + lx * c + lz * sn, s.z - lx * sn + lz * c];
  }

  addObj(group, size, mass, x, y, z, rot, data) {
    group.position.set(x, y + size.y / 2, z);
    this.scene.add(group);
    const body = new CANNON.Body({
      mass, material: this.objMat, shape: new CANNON.Box(new CANNON.Vec3(size.x / 2, size.y / 2, size.z / 2)),
      collisionFilterGroup: GO, collisionFilterMask: GP | GS | GO,
      linearDamping: 0.05, angularDamping: 0.2, sleepSpeedLimit: 0.15, sleepTimeLimit: 0.6,
    });
    body.position.set(x, y + size.y / 2, z);
    body.quaternion.setFromEuler(0, rot, 0);
    this.world.addBody(body);
    const o = { mesh: group, body, size, mass, ...data };
    group.traverse(m => { m.userData.obj = o; });
    this.objs.push(o);
    return o;
  }
  spawnJunk(j, x, y, z, rot) {
    const { group, size } = buildParts(j.parts, 0x998877);
    return this.addObj(group, size, j.mass, x, y, z, rot, { kind: 'junk', name: j.name });
  }
  spawnFind(item, x, y, z, rot) {
    const f = FIND_BY_ID[item.findId];
    const { group, size } = buildParts(f.parts, catColor(f.cat));
    const o = this.addObj(group, size, f.mass, x, y, z, rot, { kind: 'find', name: f.name, item, find: f });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: getSparkleTex(), depthTest: false, transparent: true, blending: THREE.AdditiveBlending }));
    sp.scale.set(0.5, 0.5, 1); sp.renderOrder = 20;
    this.scene.add(sp);
    o.sparkle = sp; o.phase = Math.random() * 6;
    return o;
  }
  spawnCrate(item, x, y, z, rot) {
    const g = new THREE.Group();
    g.add(box(0.8, 0.7, 0.8, 0x7a5a2a));
    for (const yy of [-0.2, 0.2]) g.add(box(0.84, 0.08, 0.84, 0x4a3418, 0, yy, 0));
    g.add(box(0.5, 0.02, 0.3, 0xdddddd, 0, 0, 0.41));
    return this.addObj(g, new THREE.Vector3(0.8, 0.7, 0.8), 15, x, y - 0.35, z, rot, { kind: 'crate', name: 'Sealed Crate', item });
  }

  makePlayer() {
    const b = new CANNON.Body({ mass: 80, fixedRotation: true, linearDamping: 0, collisionFilterGroup: GP, collisionFilterMask: GS | GO,
      material: this.playerMat });
    b.addShape(new CANNON.Sphere(0.35), new CANNON.Vec3(0, 0.35, 0));
    b.addShape(new CANNON.Sphere(0.35), new CANNON.Vec3(0, 1.1, 0));
    b.position.set(0, 0.05, this.B.d / 2 - 1.8);
    b.allowSleep = false;
    this.world.addBody(b);
    this.player = b;
    this.yaw = 0; this.pitch = -0.1;
  }

  removeObj(o) {
    this.scene.remove(o.mesh);
    if (o.sparkle) this.scene.remove(o.sparkle);
    if (o.tag) this.scene.remove(o.tag);
    if (this.pile.includes(o)) this.pile.splice(this.pile.indexOf(o), 1);
    this.world.removeBody(o.body);
    this.objs.splice(this.objs.indexOf(o), 1);
    if (this.held === o) this.held = null;
  }

  poof(pos, color = 0xffe08a) {
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), new THREE.MeshBasicMaterial({ color }));
      m.position.copy(pos);
      m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4);
      m.userData.t = 0.8;
      this.scene.add(m);
      (this.particles ||= []).push(m);
    }
  }

  // ---------- frame ----------
  grounded() {
    for (const c of this.world.contacts) {
      if (c.bi === this.player && c.ni.y < -0.5) return true;
      if (c.bj === this.player && c.ni.y > 0.5) return true;
    }
    return false;
  }

  update(dt, input) {
    this.yaw -= input.mdx * 0.0022; this.pitch -= input.mdy * 0.0022;
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
    const k = input.keys;
    let mx = 0, mz = 0;
    if (k.has('KeyW')) mz -= 1; if (k.has('KeyS')) mz += 1;
    if (k.has('KeyA')) mx -= 1; if (k.has('KeyD')) mx += 1;
    const l = Math.hypot(mx, mz) || 1;
    const sp = k.has('ShiftLeft') ? 6 : 3.6;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const tvx = (mx * c + mz * s) / l * sp, tvz = (-mx * s + mz * c) / l * sp;
    const v = this.player.velocity;
    const a = 1 - Math.exp(-dt * 14);
    v.x += (tvx - v.x) * a; v.z += (tvz - v.z) * a;
    if (input.pressed.has('Space') && this.grounded()) v.y = 6;

    // held object spring
    if (this.held) {
      const o = this.held, b = o.body;
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const dist = 1.3 + Math.max(o.size.x, o.size.z) * 0.6;
      const target = this.camera.position.clone().addScaledVector(dir, dist);
      const p = b.position;
      const err = new THREE.Vector3(target.x - p.x, target.y - p.y, target.z - p.z);
      if (err.length() > 3) { this.drop(); }
      else {
        const stiff = 14 / Math.max(1, Math.sqrt(o.mass / 15));
        b.velocity.set(err.x * stiff, err.y * stiff, err.z * stiff);
        b.angularVelocity.scale(0.85, b.angularVelocity);
        b.wakeUp();
      }
    }

    this.world.step(1 / 60, dt, 3);
    for (const o of this.objs) if (o.body.position.y < -3) { o.body.position.set(0, 2, 0); o.body.velocity.setZero(); }
    this.syncMeshes(dt);

    const pp = this.player.position;
    this.camera.position.set(pp.x, pp.y + 1.6, pp.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.flash.position.copy(this.camera.position).add(new THREE.Vector3(0.25, -0.25, 0).applyQuaternion(this.camera.quaternion));
    const fd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.flash.target.position.copy(this.camera.position).addScaledVector(fd, 5);

    // sparkles
    const R = sparkleRadius(), t = performance.now() / 1000;
    for (const o of this.pile) {
      o.tag.position.set(o.body.position.x, o.body.position.y + o.size.y / 2 + 0.55, o.body.position.z);
    }
    for (const o of this.objs) {
      if (!o.sparkle) continue;
      const d = o.body.position.distanceTo(pp);
      const on = d < R && this.held !== o;
      if (on) o.spotted = true;
      const ghost = !on && o.spotted && this.held !== o && SET.highlightSpotted;
      o.sparkle.visible = on || ghost;
      if (ghost) { // remembered find: a steady, dim marker you can see through clutter
        o.sparkle.position.set(o.body.position.x, o.body.position.y + o.size.y / 2 + 0.25, o.body.position.z);
        o.sparkle.material.opacity = 0.3; o.sparkle.scale.setScalar(0.35);
      }
      if (on) {
        o.sparkle.position.set(o.body.position.x, o.body.position.y + o.size.y / 2 + 0.25, o.body.position.z);
        const pulse = 0.5 + 0.5 * Math.sin(t * 4 + o.phase);
        o.sparkle.material.opacity = (0.35 + pulse * 0.65) * Math.min(1, (R - d) / 1.5);
        o.sparkle.scale.setScalar(0.3 + pulse * 0.3 + o.find.rarity * 0.05);
      }
    }
    // particles
    if (this.particles) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const m = this.particles[i];
        m.userData.t -= dt;
        m.userData.v.y -= 9 * dt;
        m.position.addScaledVector(m.userData.v, dt);
        if (m.userData.t <= 0) { this.scene.remove(m); this.particles.splice(i, 1); }
      }
    }
    this.updateLook();
  }

  syncMeshes() {
    for (const o of this.objs) {
      o.mesh.position.copy(o.body.position);
      o.mesh.quaternion.copy(o.body.quaternion);
    }
  }

  updateLook() {
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const meshes = this.objs.filter(o => o !== this.held).map(o => o.mesh);
    const hits = this.ray.intersectObjects(meshes, true);
    this.look = hits.length ? { obj: hits[0].object.userData.obj, point: hits[0].point } : null;
    const target = this.held || this.look?.obj;
    if (target && target.kind === 'find' && target.find) {
      if (markSeen(target.find.id)) this.hooks.toast(`New catalog entry: ${target.find.name} (+10 XP)`);
    }
    this.hooks.info(target && (target.kind === 'find' || target.kind === 'good') ? this.infoFor(target) : null);
  }

  infoFor(o) {
    const it = o.item, f = o.find, e = estimate(it);
    const refused = G.s.refused[it.uid] === G.s.day;
    return {
      name: f.name, cat: CATEGORIES[f.cat].name, color: '#' + catColor(f.cat).toString(16).padStart(6, '0'),
      est: `${fmt(e.lo)} - ${fmt(e.hi)}`,
      cond: e.showCond ? CONDITIONS[it.cond].name : '?',
      rarity: e.showRarity || G.s.catalog[f.id]?.bought ? RARITY[f.rarity] : null,
      ask: refused ? 'Not for sale today' : fmt(askingPrice(it)),
      mass: f.mass, size: f.size,
      tell: refused ? null : tellFor(it),
      attached: isAttached(it),
      wanted: (w => w ? `${w.who} wants ${requestLabel(w)}` : null)(wantedBy(it)),
      inPile: this.pile.includes(o),
      pile: this.pile.length ? `Pile: ${this.pile.length} item${this.pile.length > 1 ? 's' : ''}, bundle ask ${fmt(bundleAsk(this.pile.map(p => p.item)))}` : null,
    };
  }

  // For the HUD: finds still in this building (crated ones included) and how many you've spotted.
  findsLeft() {
    let left = 0, spotted = 0;
    for (const o of this.objs) {
      if (o.kind === 'find') { left++; if (o.spotted) spotted++; } else if (o.kind === 'crate' && o.item) left++;
    }
    return { left, spotted };
  }

  nearDoor() { return this.camera.position.distanceTo(this.doorPos) < 2.6; }

  prompt() {
    if (this.held) {
      const f = this.held.kind === 'find';
      return `[E] drop   [LMB] throw${f ? `   [B] make an offer   [T] ${this.pile.includes(this.held) ? 'remove from' : 'add to'} pile` : ''}`;
    }
    const o = this.look?.obj;
    if (o) {
      const lim = this.limitFor(o);
      let s = '';
      if (o.kind === 'crate') s = G.s.upgrades.prybar ? '[E] pry open crate' : 'Nailed shut - a pry bar from Bud\'s would open it';
      else if (o.mass > lim) s = (o.find?.size >= 8 && !G.s.partner) ? `Two-person job! (${o.mass}kg)` : `Too heavy to lift (${o.mass}kg > ${Math.round(lim)}kg) - shove it [LMB]`;
      else s = `[E] pick up ${o.kind === 'junk' ? o.name.toLowerCase() : ''}`;
      if (o.kind === 'find') s += this.pile.includes(o) ? `   [B] offer on pile (${this.pile.length})   [T] remove from pile` : `   [B] make an offer   [T] add to pile`;
      return s + '   [LMB] shove';
    }
    if (this.nearDoor()) return `[E] leave the ${this.B.name}`;
    if (this.pile.length) return `[B] make one offer on your pile of ${this.pile.length}`;
    return '';
  }

  limitFor(o) {
    let lim = liftLimit();
    if (o.find?.size >= 8) lim = G.s.partner ? lim * 2.2 : 0;
    return lim;
  }

  interact() {
    if (this.held) { this.drop(); return; }
    const o = this.look?.obj;
    if (o) {
      if (o.kind === 'crate') { this.openCrate(o); return; }
      if (o.mass > this.limitFor(o)) {
        this.hooks.toast(o.find?.size >= 8 && !G.s.partner ? 'Way too big to move alone. You need a partner for finds like this.' : 'Too heavy! Train Strength or get a hand truck.');
        return;
      }
      this.held = o;
      o.body.collisionFilterMask = GS | GO;
      o.body.wakeUp();
      return;
    }
    if (this.nearDoor()) this.hooks.exit();
  }

  drop() {
    if (!this.held) return;
    this.held.body.collisionFilterMask = GP | GS | GO;
    this.held = null;
  }

  primary() {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    if (this.held) {
      const o = this.held; this.drop();
      const v = Math.min(22, throwPower() * Math.min(1.6, Math.sqrt(8 / Math.max(1, o.mass)) + 0.35));
      o.body.velocity.set(dir.x * v, dir.y * v + 1.5, dir.z * v);
      o.body.angularVelocity.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
      return;
    }
    const o = this.look?.obj;
    if (o) {
      const imp = (60 + G.s.skills.strength * 18);
      const p = this.look.point;
      o.body.wakeUp();
      o.body.applyImpulse(new CANNON.Vec3(dir.x * imp, dir.y * imp + imp * 0.25, dir.z * imp), new CANNON.Vec3(p.x, p.y, p.z));
    }
  }

  openCrate(o) {
    if (!G.s.upgrades.prybar) { this.hooks.toast("It's nailed shut. Bud's Motors & Supply sells pry bars."); return; }
    const p = o.body.position.clone();
    this.poof(new THREE.Vector3(p.x, p.y, p.z), 0x8a6a3a);
    this.removeObj(o);
    // planks fly
    for (let i = 0; i < 3; i++) {
      const pl = this.spawnJunk(JUNK_BY_ID.plank, p.x, p.y + 0.2 + i * 0.1, p.z, Math.random() * 3);
      pl.body.velocity.set(Math.random() * 4 - 2, 3, Math.random() * 4 - 2);
    }
    if (o.item) {
      this.spawnFind(o.item, p.x, p.y - 0.3, p.z, 0);
      this.hooks.toast('Something in here!');
    } else {
      this.hooks.toast(['Just old newspapers.', 'Mouse nest. Lovely.', 'Empty mason jars.', 'Moldy blankets.'][Math.floor(Math.random() * 4)]);
    }
  }

  targetFind() { return this.held?.kind === 'find' ? this.held : (this.look?.obj?.kind === 'find' ? this.look.obj : null); }

  // Bundle pile: tag several finds, then make one offer for the lot.
  togglePile() {
    const o = this.targetFind();
    if (!o) return;
    if (this.pile.includes(o)) {
      this.pile.splice(this.pile.indexOf(o), 1);
      this.scene.remove(o.tag);
      return;
    }
    if (G.s.refused[o.item.uid] === G.s.day) { this.hooks.toast(`${this.L.owner}: "That one's not for sale today."`); return; }
    if (!o.tag) o.tag = label('IN PILE', { height: 0.22, bg: 'rgba(40,140,60,0.9)', depthTest: false });
    this.scene.add(o.tag);
    this.pile.push(o);
    this.hooks.toast(`Added ${o.name} to the pile (${this.pile.length}). Bigger bundles get bigger discounts - press B to offer.`);
  }

  offer() {
    const o = this.targetFind();
    const objs = this.pile.length && (!o || this.pile.includes(o)) ? [...this.pile] : o ? [o] : [];
    if (!objs.length) return;
    if (objs.length === 1 && G.s.refused[o.item.uid] === G.s.day) { this.hooks.toast(`${this.L.owner}: "I told ya, that one's not for sale today."`); return; }
    this.hooks.openHaggle(objs.map(x => x.item), () => {
      for (const x of objs) {
        const p = x.body.position;
        this.poof(new THREE.Vector3(p.x, p.y, p.z));
        this.removeObj(x);
      }
    });
  }

  toggleFlash() { this.flashOn = !this.flashOn; if (this.flash) this.flash.visible = this.flashOn; }

  dispose() {
    this.scene?.traverse(m => { if (m.geometry) m.geometry.dispose(); });
    this.scene = null; this.world = null; this.objs = []; this.held = null; this.particles = []; this.pile = [];
  }
}

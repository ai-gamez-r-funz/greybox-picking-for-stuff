// Navigation: destinations, suggested missions, the tracked waypoint, minimap and on-screen pointer.
import * as THREE from 'three';
import { SHOPS, SHOP_BY_ID, LOCATIONS, LOCATION_BY_ID, TOWN, DINERS, BAR, CATEGORIES, FIND_BY_ID, OWN_SHOP } from './data.js';
import { G, save, events, fmt, shopOffer, wantedBy, requestLabel } from './state.js';
import { SET } from './settings.js';

let ow = null; // the Overworld
export function initNav(overworld) { ow = overworld; }

// Town doors sit on the street side of each building.
const townDoor = ([x, z], d = 14) => ({ x, z: z < 0 ? z + d / 2 + 2 : z - d / 2 - 2 });

// Every place you can point at, keyed by a stable id ("loc:miller", "shop:toys", "diner:mabel", "yard:y0", ...).
export function destinations() {
  const s = G.s, out = [];
  const add = (id, label, group, p, r = 8, note = '') => out.push({ id, label, group, x: p.x, z: p.z, r, note });
  add('home', 'Home', 'Town', townDoor(TOWN.home, 12));
  add('hangout', "Pickers' Hangout", 'Town', townDoor(TOWN.hangout), 8, 'tips, games, wanted board');
  add('dealer', "Bud's Motors & Supply", 'Town', townDoor(TOWN.dealer), 8, 'upgrades');
  add('bar', BAR.name, 'Town', townDoor(TOWN.bar, 12), 8, 'rumors and mystery boxes');
  add('ownshop', s.shop ? 'Your shop' : 'Old Hardware Store (for sale)', 'Town', townDoor(TOWN.ownShop), 8, s.shop ? '' : `Lv ${OWN_SHOP.reqLevel}, ${fmt(OWN_SHOP.price)}`);
  for (const sh of SHOPS) add('shop:' + sh.id, sh.name, 'Shops', townDoor(sh.pos), 8, 'buys ' + Object.keys(sh.rates).map(c => CATEGORIES[c].name).join(', '));
  for (const L of LOCATIONS) if (s.unlockedLocs.includes(L.id)) {
    const [x, z] = L._toWorld ? L._toWorld(0, -14) : L.pos;
    add('loc:' + L.id, L.name, 'Locations', { x, z }, 40, `${L.owner} · tier ${L.tier}`);
  }
  if (ow) {
    for (const D of DINERS) { const p = ow.roadSpot(D.road, D.t, D.side * 18); add('diner:' + D.id, D.name, 'Diners', p, 14, 'gossip about ' + D.area.map(id => LOCATION_BY_ID[id].name).join(' & ')); }
    for (const y of ow.yardSites()) add('yard:' + y.id, 'Yard sale', 'Yard sales', y, 10, 'on the road to ' + LOCATION_BY_ID[y.locId].name);
  }
  return out;
}
export const destById = id => destinations().find(d => d.id === id);

export function setWaypoint(d, quiet) {
  G.s.waypoint = d ? { id: d.id, label: d.label, x: d.x, z: d.z, r: d.r } : null;
  if (d && !quiet) events.toast(`Tracking: ${d.label}`, 'tip');
  save(); events.change();
}

// Best shop to sell a cargo item at (today's demand included).
function bestShopFor(it) {
  let best = null, bv = 0;
  for (const sh of SHOPS) { const v = shopOffer(sh.id, it); if (v > bv) { bv = v; best = sh; } }
  return best;
}

// Where the current goal (see ui.goalHint) wants you to go.
export function goalDest() {
  const s = G.s;
  if (!s.stats.bought) return destById('loc:miller');
  if (!s.stats.sold) { const it = s.cargo[0]; const sh = it && bestShopFor(it); return sh ? destById('shop:' + sh.id) : null; }
  if (!s.upgrades.prybar) return destById('dealer');
  if (!s.unlockedLocs.includes('salvage')) return destById('hangout');
  if (!s.partner && s.level >= 6 && s.money >= 5000) return destById('hangout');
  if (s.partner && !s.upgrades.pickup) return destById('dealer');
  if (s.partner && !s.shop) return destById('ownshop');
  return null;
}

// Suggested things to do, each pointing somewhere.
export function missions() {
  const s = G.s, list = [];
  const goal = goalDest();
  if (goal) list.push({ kind: 'Goal', title: goal.label, desc: 'Next step on your way to Picker Legend.', dest: goal });
  // selling: group cargo by its best shop
  const byShop = {};
  for (const it of s.cargo) { const sh = bestShopFor(it); if (sh) (byShop[sh.id] ||= []).push(it); }
  for (const id in byShop) {
    const its = byShop[id], total = its.reduce((t, it) => t + shopOffer(id, it), 0);
    list.push({ kind: 'Sell', title: `Sell ${its.length} item${its.length > 1 ? 's' : ''} at ${SHOP_BY_ID[id].name}`,
      desc: `${its.map(it => FIND_BY_ID[it.findId].name).join(', ')} · about ${fmt(total)}${s.rumor?.shop === id ? ' · HOT today!' : ''}`, dest: destById('shop:' + id) });
  }
  // wanted board deliveries
  const wantedItems = [...s.cargo, ...s.garage].filter(it => wantedBy(it));
  if (wantedItems.length) list.push({ kind: 'Deliver', title: `Deliver to the wanted board (${wantedItems.length})`,
    desc: wantedItems.map(it => `${FIND_BY_ID[it.findId].name} → ${wantedBy(it).who}`).join(', '), dest: destById('hangout') });
  // gossip you can follow up
  const seen = new Set();
  for (const n of s.notes) {
    if (!n.dest || seen.has(n.dest) || n.day < s.day - 2) continue;
    const d = destById(n.dest); if (!d) continue;
    seen.add(n.dest);
    list.push({ kind: 'Tip', title: d.label, desc: n.text, dest: d });
  }
  // places you haven't been yet
  for (const L of LOCATIONS) if (s.unlockedLocs.includes(L.id) && !s.visitedLocs.includes(L.id)) list.push({ kind: 'Explore', title: L.name, desc: `New location - meet ${L.owner}.`, dest: destById('loc:' + L.id) });
  for (const y of ow ? ow.yardSites() : []) list.push({ kind: 'Yard sale', title: `Yard sale on the road to ${LOCATION_BY_ID[y.locId].name}`, desc: 'Gone tomorrow.', dest: destById('yard:' + y.id) });
  if (s.workshop.some(j => j.daysLeft <= 0)) list.push({ kind: 'Workbench', title: 'Restoration finished', desc: 'Pick it up at home.', dest: destById('home') });
  return list;
}

// What the pointer aims at: the tracked waypoint, else (if enabled) the next goal.
export function currentTarget() {
  if (G.s.waypoint) return { ...G.s.waypoint, explicit: true };
  if (G.s.autoGoal) { const g = goalDest(); if (g) return { ...g, explicit: false }; }
  return null;
}

// ---------- per-frame HUD: pointer, beacon, minimap ----------
const navEl = () => document.getElementById('nav');
const mm = () => document.getElementById('minimap');
let beacon = null, mmT = 0;
const fwd = new THREE.Vector3();

export function updateNav(dt, camera, mode, here) {
  const t = currentTarget();
  const el = navEl(), cv = mm();
  const world = mode === 'world';
  if (cv) {
    cv.style.display = world && SET.minimap !== 'off' ? 'block' : 'none';
    const px = SET.minimap === 'large' ? '280px' : '200px';
    if (cv.style.width !== px) { cv.style.width = cv.style.height = px; }
  }
  if (!beacon && ow) {
    beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 120, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    beacon.position.y = 60;
    ow.scene.add(beacon);
  }
  if (beacon) { beacon.visible = !!t; if (t) beacon.position.set(t.x, 60, t.z); }
  if (!t || !here || !world) { if (el) el.style.display = 'none'; }
  else {
    const dx = t.x - here.x, dz = t.z - here.z, dist = Math.hypot(dx, dz);
    if (t.explicit && world && dist < t.r) { events.toast(`Arrived: ${t.label}`, 'good'); setWaypoint(null, true); }
    camera.getWorldDirection(fwd);
    const fl = Math.hypot(fwd.x, fwd.z) || 1, fx = fwd.x / fl, fz = fwd.z / fl;
    const ang = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz);
    el.style.display = 'flex';
    el.innerHTML = `<svg class="arrow" width="22" height="22" viewBox="-11 -11 22 22" style="transform:rotate(${ang}rad)"><path d="M0,-10 L8,8 L0,3 L-8,8 Z" fill="#ffd040" stroke="#000" stroke-width="1.5"/></svg>
      <span><b>${t.label}</b> · ${dist < 1000 ? Math.round(dist) + ' m' : (dist / 1000).toFixed(1) + ' km'}${t.explicit ? '' : ' <span class="dim">(goal)</span>'}</span>`;
  }
  mmT += dt;
  if (world && cv && SET.minimap !== 'off' && mmT > 0.1) { mmT = 0; drawMinimap(cv, t); }
}

function drawMinimap(cv, t) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  const p = { x: ow.focusX ?? ow.player.x, z: ow.focusZ ?? ow.player.z };
  const R = ow.inCar ? 320 : 140; // metres from centre to edge
  const S = (W / 2) / R;
  const toC = (x, z) => [W / 2 + (x - p.x) * S, H / 2 + (z - p.z) * S];
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2 - 1, 0, 7); ctx.clip();
  ctx.fillStyle = 'rgba(70,95,60,0.92)'; ctx.fillRect(0, 0, W, H);
  // town pad + roads
  { const [x1, y1] = toC(-110, -60); ctx.fillStyle = '#8a8a84'; ctx.fillRect(x1, y1, 220 * S, 120 * S); }
  ctx.strokeStyle = '#3a3a3a'; ctx.lineCap = 'round';
  for (const [x1, z1, x2, z2, w] of ow.roads) { ctx.lineWidth = Math.max(2, w * S); ctx.beginPath(); ctx.moveTo(...toC(x1, z1)); ctx.lineTo(...toC(x2, z2)); ctx.stroke(); }
  // shops: gold outline if they'd buy something you're carrying
  const wants = new Set();
  for (const it of G.s.cargo) for (const sh of SHOPS) if (sh.rates[FIND_BY_ID[it.findId].cat]) wants.add(sh.id);
  for (const sh of SHOPS) {
    const [x, y] = toC(...sh.pos); const sz = Math.max(4, 18 * S);
    ctx.fillStyle = '#' + sh.color.toString(16).padStart(6, '0'); ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
    if (wants.has(sh.id)) { ctx.strokeStyle = '#ffd040'; ctx.lineWidth = 2; ctx.strokeRect(x - sz / 2 - 2, y - sz / 2 - 2, sz + 4, sz + 4); }
  }
  for (const [k, pos] of Object.entries(TOWN)) { const [x, y] = toC(...pos); const sz = Math.max(4, 16 * S); ctx.fillStyle = k === 'bar' ? '#601818' : k === 'hangout' ? '#8b2b2b' : '#d8d0c0'; ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz); }
  for (const L of LOCATIONS) {
    const [x, y] = toC(...L.pos), un = G.s.unlockedLocs.includes(L.id);
    ctx.fillStyle = un ? '#e8c060' : '#555'; ctx.beginPath(); ctx.arc(x, y, Math.max(5, 30 * S), 0, 7); ctx.fill();
  }
  for (const D of DINERS) { const q = ow.roadSpot(D.road, D.t, D.side * 18); const [x, y] = toC(q.x, q.z); ctx.fillStyle = '#c04040'; ctx.fillRect(x - 4, y - 4, 8, 8); }
  for (const y0 of ow.yardSites()) { const [x, y] = toC(y0.x, y0.z); ctx.fillStyle = '#ffd040'; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y + 4); ctx.lineTo(x - 5, y + 4); ctx.fill(); }
  ctx.restore();
  // target: on the map, or clamped to the rim
  if (t) {
    let [x, y] = toC(t.x, t.z);
    const dx = x - W / 2, dy = y - H / 2, d = Math.hypot(dx, dy), rim = W / 2 - 8;
    if (d > rim) { x = W / 2 + dx / d * rim; y = H / 2 + dy / d * rim; }
    ctx.fillStyle = t.explicit ? '#ff4040' : '#ffd040'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill(); ctx.stroke();
  }
  // you
  const h = ow.inCar ? ow.car.heading : null;
  const fx = h != null ? Math.sin(h) : -Math.sin(ow.player.yaw), fz = h != null ? Math.cos(h) : -Math.cos(ow.player.yaw);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(Math.atan2(fx, -fz));
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(W / 2, H / 2, W / 2 - 1.5, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', W / 2, 12);
}

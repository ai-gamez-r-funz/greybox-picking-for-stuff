// Greybox mesh helpers: materials, labels, compound item meshes.
import * as THREE from 'three';
import { CATEGORIES } from './data.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(key);
}

export function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// Canvas text sprite. Height in world units.
export function label(text, { height = 1, color = '#fff', bg = 'rgba(20,20,20,0.75)', font = 'bold 48px sans-serif', depthTest = true } = {}) {
  const lines = String(text).split('\n');
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  const pad = 16, lh = 56;
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + pad * 2;
  c.width = Math.ceil(w); c.height = lh * lines.length + pad;
  ctx.font = font;
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.fillStyle = color; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
  lines.forEach((l, i) => ctx.fillText(l, c.width / 2, pad / 2 + i * lh + 4));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest, transparent: true }));
  sp.scale.set(height * c.width / c.height, height, 1);
  sp.renderOrder = depthTest ? 0 : 10;
  return sp;
}

// Flat painted sign (plane with text) for building fronts.
export function signPlane(text, w, h, bg = '#222', fg = '#fff') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.round(512 * h / w);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let size = Math.min(c.height * 0.6, 80);
  ctx.font = `bold ${size}px sans-serif`;
  while (ctx.measureText(text).width > c.width * 0.92 && size > 10) { size -= 2; ctx.font = `bold ${size}px sans-serif`; }
  ctx.fillText(text, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  return m;
}

// Build a compound mesh from part specs, centred on its bounding box. Returns { group, size: Vector3 }.
export function buildParts(parts, baseColor) {
  const g = new THREE.Group();
  for (const p of parts) {
    let geo;
    if (p.t === 'box') geo = new THREE.BoxGeometry(...p.s);
    else if (p.t === 'cyl') geo = new THREE.CylinderGeometry(p.s[0], p.s[0], p.s[1], 14);
    else geo = new THREE.SphereGeometry(p.s[0], 14, 10);
    const m = new THREE.Mesh(geo, mat(p.c ?? baseColor));
    m.position.set(...p.p);
    if (p.rx) m.rotation.x = Math.PI / 2;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  const bb = new THREE.Box3().setFromObject(g);
  const centre = bb.getCenter(new THREE.Vector3());
  for (const ch of g.children) ch.position.sub(centre);
  const size = bb.getSize(new THREE.Vector3());
  size.x = Math.max(size.x, 0.08); size.y = Math.max(size.y, 0.08); size.z = Math.max(size.z, 0.08);
  return { group: g, size };
}

export const catColor = cat => CATEGORIES[cat]?.color ?? 0x999999;

// Little greybox person: capsule body + head.
export function person(color = 0x88aacc) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 4, 10), mat(color));
  body.position.y = 0.8; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), mat(0xe0c0a0));
  head.position.y = 1.62; head.castShadow = true;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 12), mat(0x5a4632));
  hat.position.y = 1.8;
  g.add(body, head, hat);
  return g;
}

export function tree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.35 * s, 2 * s, 6), mat(0x6b5040));
  trunk.position.y = s;
  const top = new THREE.Mesh(new THREE.ConeGeometry(1.6 * s, 4 * s, 7), mat(0x4f7a4a));
  top.position.y = 3.6 * s; top.castShadow = true;
  g.add(trunk, top);
  g.position.set(x, 0, z);
  return g;
}

export function vehicleMesh(kind, color) {
  const g = new THREE.Group();
  if (kind === 'pickup') {
    g.add(box(2.1, 0.8, 5.2, color, 0, 0.75, 0));
    g.add(box(2.0, 0.8, 1.8, color, 0, 1.55, 0.9));
    g.add(box(1.9, 0.5, 1.6, 0x223344, 0, 1.6, 0.95));
    g.add(box(2.1, 0.5, 0.1, color, 0, 1.4, -2.55));
  } else {
    g.add(box(1.9, 0.7, 4.6, color, 0, 0.7, 0));
    g.add(box(1.8, 0.65, 3.0, 0x223344, 0, 1.35, -0.3));
    g.add(box(1.85, 0.08, 3.0, color, 0, 1.7, -0.3));
  }
  for (const [x, z] of [[-1, 1.5], [1, 1.5], [-1, -1.5], [1, -1.5]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12), mat(0x1a1a1a));
    w.rotation.z = Math.PI / 2; w.position.set(x * 0.95, 0.38, z * (kind === 'pickup' ? 1.15 : 1));
    g.add(w);
  }
  // headlights mark the front (+z)
  g.add(box(0.4, 0.2, 0.05, 0xffffcc, -0.6, 0.85, kind === 'pickup' ? 2.62 : 2.32));
  g.add(box(0.4, 0.2, 0.05, 0xffffcc, 0.6, 0.85, kind === 'pickup' ? 2.62 : 2.32));
  return g;
}

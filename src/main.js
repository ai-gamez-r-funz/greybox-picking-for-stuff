import * as THREE from 'three';
import { G, load, save, ensureDemand, checkMilestones } from './state.js';
import { BUILDING_BY_ID, LOCATION_BY_ID } from './data.js';
import { Overworld } from './overworld.js';
import { Interior } from './interior.js';
import { ShopFloor } from './shopfloor.js';
import { EncounterScene, makeEncounter } from './encounters.js';
import { initNav, updateNav } from './nav.js';
import { SET, touchWanted } from './settings.js';
import { initTouch, updateTouch } from './touch.js';
import { TOWN } from './data.js';
import * as UI from './ui.js';
import * as ST from './state.js';
import { initUI, toast, updateHUD, setPrompt, setInfo, setRegion, showPanel, closePanel, isOpen, panelKind } from './ui.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('app').append(renderer.domElement);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 2000);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

const hadSave = load();
ensureDemand();
if (!G.s.requests.length) ST.refreshRequests();
if (G.s.dayStart?.day !== G.s.day) ST.startDay();

const game = {
  mode: 'world',
  building: null,
  onStateChange: () => { overworld.refresh(); if (game.mode === 'shop') shopFloor.refresh(); },
  onPanelOpen: () => { if (document.pointerLockElement) document.exitPointerLock(); },
  onPanelClose: () => {},
  playerPos: () => game.mode === 'world'
    ? { x: overworld.focusX ?? overworld.player.x, z: overworld.focusZ ?? overworld.player.z }
    : game.mode === 'shop' ? { x: TOWN.ownShop[0], z: TOWN.ownShop[1] }
    : game.mode === 'encounter' ? { x: game.ret.x, z: game.ret.z }
    : (() => { const p = LOCATION_BY_ID[BUILDING_BY_ID[game.building].loc].pos; return { x: p[0], z: p[1] }; })(),
  fastTravel: where => fade(() => overworld.teleport(where)),
};
window.game = game;
game.ui = UI; game.state = ST; // debug handles

const fadeEl = document.getElementById('fade');
const lockHint = document.getElementById('lockhint');
function fade(fn) {
  fadeEl.style.opacity = 1;
  setTimeout(() => { fn(); fadeEl.style.opacity = 0; }, 260);
}

const overworld = new Overworld(camera, {
  openPanel: (k, a) => showPanel(k, a),
  enterBuilding: bId => fade(() => {
    game.building = bId; game.mode = 'interior';
    interior.enter(bId);
    const B = BUILDING_BY_ID[bId], L = LOCATION_BY_ID[B.loc];
    toast(`${L.owner}: "Have a look around the ${B.name}. Holler if something catches your eye." (B to make an offer)`);
  }),
  enterShop: () => fade(() => {
    game.mode = 'shop';
    shopFloor.enter();
    toast(G.s.shop.manager ? 'Your manager waves from behind the counter.' : 'Customers will drift in and bring offers to the counter - go serve them!');
  }),
  toast,
  bump: () => {},
  encounter: (kind, arg) => startEncounter(kind, arg),
  pulledOver: () => {
    toast('🚨 WOOP WOOP! Pull over!', 'bad');
    overworld.car.speed = 0;
    setTimeout(() => startEncounter('police'), 500);
  },
});
function startEncounter(kind, arg) {
  const def = makeEncounter(kind, arg);
  if (!def) return;
  if (typeof def === 'string') { toast(def); return; }
  if (isOpen()) closePanel();
  input.keys.clear();
  game.ret = overworld.snapshot();
  fade(() => {
    game.mode = 'encounter'; game.enc = def;
    encounter.start(def);
    def.onEnter?.(encounter);
  });
}
const shopFloor = new ShopFloor(camera, {
  exit: () => fade(() => { shopFloor.dispose(); overworld.placeAtShopDoor(); game.mode = 'world'; }),
  openPanel: (k, a) => showPanel(k, a),
  toast,
});
const interior = new Interior(camera, {
  exit: () => fade(() => {
    interior.dispose();
    overworld.returnFrom(game.building);
    game.mode = 'world'; game.building = null;
    setInfo(null);
  }),
  openHaggle: (items, onBought) => showPanel('haggle', { items, onBought }),
  toast,
  info: setInfo,
});
const encounter = new EncounterScene(camera, {
  exit: () => fade(() => {
    encounter.dispose();
    overworld.restore(game.ret);
    game.mode = 'world'; game.enc = null;
    setInfo(null);
  }),
  openDeal: d => showPanel('deal', d),
  openPanel: (k, a) => showPanel(k, a),
  toast,
  info: setInfo,
});
game.overworld = overworld; game.interior = interior; game.shopFloor = shopFloor; game.encounter = encounter;
game.startEncounter = startEncounter;
const scene3d = () => game.mode === 'interior' ? interior : game.mode === 'encounter' ? encounter : null;
initNav(overworld);
initUI(game);
checkMilestones();

// ---------- input ----------
const input = { keys: new Set(), pressed: new Set(), mdx: 0, mdy: 0 };
const canvas = renderer.domElement;
let rmb = false;
addEventListener('keydown', e => {
  if (e.code === 'Tab') e.preventDefault();
  if (e.repeat) return;
  if (isOpen()) {
    const k = panelKind();
    if (e.code === 'Escape' || (e.code === 'KeyM' && k === 'map') || (e.code === 'KeyI' && k === 'inventory') || (e.code === 'KeyK' && k === 'skills') || (e.code === 'KeyJ' && k === 'journal') || (e.code === 'KeyN' && k === 'missions') || (e.code === 'KeyO' && k === 'settings')) closePanel();
    return;
  }
  input.keys.add(e.code); input.pressed.add(e.code);
  const world = game.mode === 'world';
  switch (e.code) {
    case 'KeyE': (world ? overworld : game.mode === 'shop' ? shopFloor : scene3d()).interact(); break;
    case 'KeyB': scene3d()?.offer(); break;
    case 'KeyT': scene3d()?.togglePile(); break;
    case 'KeyF': scene3d()?.toggleFlash(); break;
    case 'KeyM': showPanel('map'); break;
    case 'KeyN': showPanel('missions'); break;
    case 'KeyO': showPanel('settings'); break;
    case 'KeyI': case 'Tab': showPanel('inventory'); break;
    case 'KeyK': showPanel('skills'); break;
    case 'KeyJ': showPanel('journal'); break;
    case 'KeyH': showPanel('help'); break;
    case 'F9': // dev cheat for testing progression
      e.preventDefault(); G.s.money += 5000; ST.addXP(ST.xpForLevel(G.s.level) - G.s.xp); toast('DEV: +$5,000 and +1 level'); save(); break;
  }
});
addEventListener('keyup', e => input.keys.delete(e.code));
addEventListener('blur', () => input.keys.clear());
canvas.addEventListener('click', () => { if (!isOpen() && !document.pointerLockElement) try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch (e) { /* use right-drag fallback */ } });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  if (isOpen()) return;
  if (e.button === 2) { rmb = true; return; }
  if (e.button === 0 && document.pointerLockElement === canvas) scene3d()?.primary();
});
addEventListener('mouseup', e => { if (e.button === 2) rmb = false; });
addEventListener('mousemove', e => {
  if (document.pointerLockElement === canvas || rmb) { input.mdx += e.movementX * SET.sens; input.mdy += e.movementY * SET.sens * (SET.invertY ? -1 : 1); }
});

const touchOn = touchWanted();
if (touchOn) initTouch({ input, primary: () => scene3d()?.primary() });

// ---------- loop ----------
const timer = new THREE.Timer();
timer.connect?.(document);
let saveTimer = 0, hudTimer = 0;
const empty = { keys: new Set(), pressed: new Set(), mdx: 0, mdy: 0 };
function frame(t) {
  requestAnimationFrame(frame);
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 0.05);
  const inp = isOpen() ? empty : input;
  if (game.mode === 'world') {
    overworld.update(dt, inp);
    setRegion(overworld.region);
    setPrompt(isOpen() ? '' : overworld.prompt());
    renderer.render(overworld.scene, camera);
  } else if (game.mode === 'shop') {
    shopFloor.update(dt, inp);
    setRegion('Your Picks Emporium');
    setPrompt(isOpen() ? '' : shopFloor.prompt());
    renderer.render(shopFloor.scene, camera);
  } else if (game.mode === 'encounter') {
    encounter.update(dt, inp);
    setRegion(game.enc.title);
    setPrompt(isOpen() ? '' : encounter.prompt());
    renderer.render(encounter.scene, camera);
  } else {
    interior.update(dt, inp);
    const B = BUILDING_BY_ID[game.building];
    const left = SET.findCounter ? interior.findsLeft() : null;
    setRegion(`${LOCATION_BY_ID[B.loc].name} - ${B.name}${left ? ` · ${left.left ? `${left.left} find${left.left > 1 ? 's' : ''} left${left.spotted ? ` (${left.spotted} spotted)` : ''}` : 'picked clean'}` : ''}`);
    setPrompt(isOpen() ? '' : interior.prompt());
    renderer.render(interior.scene, camera);
  }
  updateNav(dt, camera, game.mode, game.playerPos());
  lockHint.style.display = !touchOn && !isOpen() && document.pointerLockElement !== canvas ? 'block' : 'none';
  updateTouch(game.mode, isOpen());
  input.pressed.clear(); input.mdx = input.mdy = 0;
  saveTimer += dt; hudTimer += dt;
  if (hudTimer > 0.5) { hudTimer = 0; updateHUD(); }
  if (saveTimer > 10) { saveTimer = 0; save(); }
}
frame();
if (!hadSave) showPanel('help');
else toast(`Welcome back! Day ${G.s.day}.`);

// On-screen controls for phones and tablets: a move stick, a drag-to-look area and action buttons.
// Buttons fire the same key events the keyboard does, so every mode just works.
import { SET, saveSettings } from './settings.js';

const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
let root = null, sprint = false, showBtn = null;

export function initTouch({ input, primary }) {
  root = document.createElement('div');
  root.id = 'touch';
  root.innerHTML = `
    <div class="t-stick"><div class="t-knob"></div></div>
    <div class="t-btns">
      <button data-k="KeyE" class="big">Use</button>
      <button data-k="KeyB" class="act">Offer</button>
      <button data-a="throw" class="act">Throw</button>
      <button data-k="KeyT" class="act">Pile</button>
      <button data-hold="Space">Jump<br><small>brake</small></button>
      <button data-a="sprint">Run<br><small>boost</small></button>
      <button data-k="KeyF" class="act">Light</button>
    </div>
    <div class="t-menu">
      <button data-k="KeyM">Map</button><button data-k="KeyN">Missions</button><button data-k="KeyI">Bag</button>
      <button data-k="KeyK">Skills</button><button data-k="KeyJ">Journal</button><button data-k="KeyO">⚙</button>
      <button data-a="hide" title="Hide touch controls (bring them back with the 🎮 button or in Settings)">Hide ✕</button>
    </div>`;
  document.body.append(root);
  // when hidden, a small button brings them back
  showBtn = document.createElement('button');
  showBtn.id = 'touch-show'; showBtn.textContent = '🎮'; showBtn.title = 'Show touch controls';
  showBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); setTouchVisible(true); });
  document.body.append(showBtn);
  setTouchVisible(SET.touch, true);

  // move stick -> WASD
  const stick = root.querySelector('.t-stick'), knob = root.querySelector('.t-knob');
  let sid = null, cx = 0, cy = 0;
  const setDir = (dx, dy) => {
    const want = { KeyW: dy < -0.35, KeyS: dy > 0.35, KeyA: dx < -0.35, KeyD: dx > 0.35 };
    for (const k in want) if (want[k]) input.keys.add(k); else input.keys.delete(k);
  };
  stick.addEventListener('pointerdown', e => {
    sid = e.pointerId; stick.setPointerCapture(sid);
    const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    move(e);
  });
  const move = e => {
    if (e.pointerId !== sid) return;
    let dx = (e.clientX - cx) / 55, dy = (e.clientY - cy) / 55;
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    knob.style.transform = `translate(${dx * 45}px, ${dy * 45}px)`;
    setDir(dx, dy);
  };
  stick.addEventListener('pointermove', move);
  const end = e => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; setDir(0, 0); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);

  // drag anywhere else to look - touch only, so a mouse still clicks the game normally on PC
  let lid = null, lx = 0, ly = 0;
  addEventListener('pointerdown', e => {
    if (!SET.touch || e.pointerType !== 'touch' || lid != null) return;
    if (e.target.closest('button, #panel, .t-stick, input')) return;
    lid = e.pointerId; lx = e.clientX; ly = e.clientY;
  });
  addEventListener('pointermove', e => {
    if (e.pointerId !== lid) return;
    input.mdx += (e.clientX - lx) * 1.8 * SET.sens;
    input.mdy += (e.clientY - ly) * 1.8 * SET.sens * (SET.invertY ? -1 : 1);
    lx = e.clientX; ly = e.clientY;
  });
  const lend = e => { if (e.pointerId === lid) lid = null; };
  addEventListener('pointerup', lend); addEventListener('pointercancel', lend);

  // buttons
  for (const b of root.querySelectorAll('button')) {
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      b.classList.add('down');
      if (b.dataset.k) key('keydown', b.dataset.k);
      if (b.dataset.hold) key('keydown', b.dataset.hold);
      if (b.dataset.a === 'throw') primary();
      if (b.dataset.a === 'hide') { setTouchVisible(false); return; }
      if (b.dataset.a === 'sprint') { sprint = !sprint; key(sprint ? 'keydown' : 'keyup', 'ShiftLeft'); b.classList.toggle('on', sprint); }
    });
    const up = () => { b.classList.remove('down'); if (b.dataset.k) key('keyup', b.dataset.k); if (b.dataset.hold) key('keyup', b.dataset.hold); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  }
}

// Turn the overlay on/off live (also from Settings). Remembered across sessions.
export function setTouchVisible(on, quiet) {
  SET.touch = !!on;
  if (!quiet) saveSettings();
  if (!root) return;
  root.style.display = on ? '' : 'none';
  showBtn.style.display = on ? 'none' : '';
  document.body.classList.toggle('touch', !!on);
  if (!on && sprint) { sprint = false; key('keyup', 'ShiftLeft'); root.querySelector('[data-a="sprint"]').classList.remove('on'); }
}

// Show only the buttons that make sense right now.
export function updateTouch(mode, panelOpen) {
  if (!root) return;
  root.classList.toggle('panel-open', panelOpen);
  const pick = mode === 'interior' || mode === 'encounter';
  for (const b of root.querySelectorAll('.act')) b.style.display = pick ? '' : 'none';
}

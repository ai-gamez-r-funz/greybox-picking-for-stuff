// Pickers' Hangout tabletop games, played with stuff from your own collection.
// Both end the same way as everything else in this game: pick a prize, then haggle for it.
import { FINDS, FIND_BY_ID, CATEGORIES, CONDITIONS, CAT_GLYPH, MINIGAMES, PERSONAS, LOCATIONS } from './data.js';
import { G, fmt, save, events, gainFind, rollFind, weighted } from './state.js';

const catHex = c => '#' + CATEGORIES[c].color.toString(16).padStart(6, '0');
const playKey = id => `${id}:${G.s.day}`;
export const playsToday = id => G.s.plays[playKey(id)] || 0;
export const MAX_PLAYS = 3;
// What a token costs right now: first play of the day is free, then the extra-play price, then closed.
export function tokenAsk(id) {
  const n = playsToday(id);
  return n === 0 ? 0 : n < MAX_PLAYS ? MINIGAMES[id].extraPlay : null;
}
export function usePlay(id) { G.s.plays[playKey(id)] = playsToday(id) + 1; save(); }

// Categories you actually collect come first: the game is played with *your* stuff.
function myCats(n) {
  const counts = {};
  for (const id in G.s.catalog) if (G.s.catalog[id].bought) { const c = FIND_BY_ID[id].cat; counts[c] = (counts[c] || 0) + G.s.catalog[id].bought; }
  const mine = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const rest = Object.keys(CATEGORIES).filter(c => !mine.includes(c)).sort(() => Math.random() - 0.5);
  return [...mine, ...rest].slice(0, n);
}
const bestTier = () => Math.max(1, ...LOCATIONS.filter(L => G.s.unlockedLocs.includes(L.id)).map(L => L.tier));

function prizeDeal(api, gameId, item, ask, note) {
  const M = MINIGAMES[gameId], f = FIND_BY_ID[item.findId];
  api.showPanel('deal', {
    who: M.host, P: PERSONAS[M.persona], title: `${M.name}: your prize`,
    goods: [{ name: `${f.name} (${CONDITIONS[item.cond].name})`, desc: note, ask, item }],
    greeting: `"You earned a crack at it. ${fmt(ask)} and it's yours."`,
    onBought: price => {
      const where = gainFind(item.findId, item.cond, item.value, price, 'hangout');
      api.toast(`Won ${f.name}! (${where === 'vehicle' ? 'loaded in your vehicle' : 'sent to your garage'})`, 'good');
    },
  });
}

// ---------- Swap Meet Shuffle (match-3) ----------
const N = 7;
function newBoard(kinds) {
  const b = [];
  for (let y = 0; y < N; y++) {
    b.push([]);
    for (let x = 0; x < N; x++) {
      let k;
      do k = kinds[Math.floor(Math.random() * kinds.length)];
      while ((x >= 2 && b[y][x - 1] === k && b[y][x - 2] === k) || (y >= 2 && b[y - 1][x] === k && b[y - 2][x] === k));
      b[y].push(k);
    }
  }
  return b;
}
function findMatches(b) {
  const hit = new Set(), runs = [];
  const scan = (get, len, mk) => {
    for (let i = 0; i < N; i++) {
      let start = 0;
      for (let j = 1; j <= N; j++) {
        if (j < N && get(i, j) && get(i, j) === get(i, start)) continue;
        if (j - start >= 3 && get(i, start)) { runs.push({ k: get(i, start), n: j - start }); for (let t = start; t < j; t++) hit.add(mk(i, t)); }
        start = j;
      }
    }
  };
  scan((y, x) => b[y][x], N, (y, x) => y * N + x);
  scan((x, y) => b[y][x], N, (x, y) => y * N + x);
  return { hit, runs };
}
function collapse(b, kinds) {
  for (let x = 0; x < N; x++) {
    const col = [];
    for (let y = N - 1; y >= 0; y--) if (b[y][x]) col.push(b[y][x]);
    for (let y = N - 1, i = 0; y >= 0; y--, i++) b[y][x] = col[i] || kinds[Math.floor(Math.random() * kinds.length)];
  }
}

function shufflePanel(api) {
  const { h, btn } = api;
  const cur = api.state();
  const M = MINIGAMES.shuffle;
  const st = cur.state ||= (() => { const kinds = myCats(5); return { kinds, board: newBoard(kinds), moves: M.moves, score: {}, total: 0, sel: null, msg: 'Swap two neighbouring pieces to line up 3+ of a kind. Your best categories feed the prize table.' }; })();
  const resolve = () => {
    let combo = 0;
    for (;;) {
      const { hit, runs } = findMatches(st.board);
      if (!hit.size) break;
      combo++;
      for (const r of runs) { const pts = Math.round(r.n * (r.n >= 5 ? 3 : r.n === 4 ? 2 : 1) * combo); st.score[r.k] = (st.score[r.k] || 0) + pts; st.total += pts; }
      for (const i of hit) st.board[Math.floor(i / N)][i % N] = null;
      collapse(st.board, st.kinds);
    }
    return combo;
  };
  const click = (x, y) => {
    if (st.moves <= 0) return;
    if (!st.sel) { st.sel = [x, y]; api.rerender(); return; }
    const [sx, sy] = st.sel; st.sel = null;
    if (Math.abs(sx - x) + Math.abs(sy - y) !== 1) { st.sel = [x, y]; api.rerender(); return; }
    const b = st.board;
    [b[sy][sx], b[y][x]] = [b[y][x], b[sy][sx]];
    const combo = resolve();
    if (!combo) { [b[sy][sx], b[y][x]] = [b[y][x], b[sy][sx]]; st.msg = 'No match - swapped back.'; }
    else { st.moves--; st.msg = combo > 1 ? `Combo x${combo}!` : 'Nice.'; }
    api.rerender();
  };
  const grid = h('div', { class: 'mg-grid', style: `grid-template-columns:repeat(${N},44px)` });
  st.board.forEach((row, y) => row.forEach((k, x) => {
    const sel = st.sel && st.sel[0] === x && st.sel[1] === y;
    grid.append(h('button', { class: 'mg-tile' + (sel ? ' sel' : ''), style: `background:${catHex(k)}`, title: CATEGORIES[k].name, onclick: e => { e.stopPropagation(); click(x, y); } }, CAT_GLYPH[k]));
  }));
  const top = Object.entries(st.score).sort((a, b) => b[1] - a[1]);
  const content = [
    h('p', { class: 'dim' }, `${M.host}'s folding table. Pieces are the categories you collect most. (Closing this forfeits the game.)`),
    h('div', { class: 'mg-wrap' }, grid,
      h('div', { class: 'mg-side' },
        h('div', {}, h('b', {}, `Moves: ${st.moves}`)),
        h('div', {}, `Score: ${st.total}`),
        ...top.map(([k, v]) => h('div', {}, `${CAT_GLYPH[k]} ${CATEGORIES[k].name}: ${v}`)),
        h('p', { class: 'npc' }, st.msg))),
  ];
  if (st.moves <= 0 || st.ended) {
    if (!st.prizes) {
      const cats = top.length ? top.slice(0, 2).map(t => t[0]) : st.kinds.slice(0, 2);
      const tier = Math.min(6, bestTier() + Math.min(2, Math.floor(st.total / 150)));
      st.prizes = [0, 1, 2].map(() => rollFind(Math.random, tier, cats));
      st.credit = st.total;
    }
    content.push(h('h3', {}, `Prize table - ${st.total} points = up to ${fmt(st.credit)} off the price`),
      h('div', { class: 'cards' }, st.prizes.map(it => {
        const f = FIND_BY_ID[it.findId];
        const ask = Math.max(5, Math.round(it.value * 0.85 - Math.min(it.value * 0.55, st.credit)));
        return h('div', { class: 'card' }, h('h3', {}, f.name), h('div', {}, `${CAT_GLYPH[f.cat]} ${CATEGORIES[f.cat].name} · ${CONDITIONS[it.cond].name}`),
          btn(`Pick this one`, () => prizeDeal(api, 'shuffle', it, ask, `Prize from Swap Meet Shuffle. Dusty starts at ${fmt(ask)}.`), { cls: 'primary' }));
      })));
  } else content.push(btn('Call it early', () => { st.ended = true; api.rerender(); }));
  return { title: `${M.name} (match-3)`, content, wide: true };
}

// ---------- Tinker Table (merge) ----------
const CELLS = 16;
const chainFor = cat => FINDS.filter(f => f.cat === cat && f.size < 8).sort((a, b) => a.base - b.base);

function mergePanel(api) {
  const { h, btn } = api;
  const cur = api.state();
  const M = MINIGAMES.merge;
  const st = cur.state ||= { cats: myCats(3), cells: Array(CELLS).fill(null), digs: M.digs, sel: null, msg: 'Dig in the junk crate, then click two matching pieces to merge them into something better.' };
  const empty = () => st.cells.map((c, i) => c ? -1 : i).filter(i => i >= 0);
  const dig = () => {
    const free = empty();
    if (!free.length) { st.msg = 'Table is full - merge something first.'; api.rerender(); return; }
    st.digs--;
    const i = free[Math.floor(Math.random() * free.length)];
    st.cells[i] = Math.random() < 0.18 ? { junk: true } : { cat: st.cats[Math.floor(Math.random() * st.cats.length)], lvl: Math.random() < 0.15 ? 1 : 0 };
    st.msg = st.cells[i].junk ? 'Rusty junk. Merge two junks to clear them.' : `Found: ${chainFor(st.cells[i].cat)[st.cells[i].lvl].name}`;
    api.rerender();
  };
  const click = i => {
    const c = st.cells[i];
    if (st.picking) { if (c && !c.junk) { st.keep = i; api.rerender(); } return; }
    if (!c) return;
    if (st.sel == null || st.sel === i) { st.sel = st.sel === i ? null : i; api.rerender(); return; }
    const a = st.cells[st.sel];
    if (a.junk && c.junk) { st.cells[st.sel] = st.cells[i] = null; st.msg = 'Junk hauled off.'; }
    else if (!a.junk && !c.junk && a.cat === c.cat && a.lvl === c.lvl) {
      const chain = chainFor(c.cat);
      if (c.lvl >= chain.length - 1) st.msg = 'Can\'t get any better than that!';
      else { st.cells[st.sel] = null; c.lvl++; st.msg = `Merged into ${chain[c.lvl].name}!`; }
    } else { st.sel = i; api.rerender(); return; }
    st.sel = null;
    api.rerender();
  };
  const grid = h('div', { class: 'mg-grid', style: 'grid-template-columns:repeat(4,92px)' });
  st.cells.forEach((c, i) => {
    const chain = c && !c.junk && chainFor(c.cat);
    const f = chain && chain[c.lvl];
    const sel = st.sel === i || st.keep === i;
    grid.append(h('button', { class: 'mg-tile big' + (sel ? ' sel' : ''), style: c ? `background:${c.junk ? '#5a5046' : catHex(c.cat)}` : 'background:#2a2622',
      title: f ? f.name : '', onclick: e => { e.stopPropagation(); click(i); } },
      c ? (c.junk ? '🗑️' : h('span', {}, `${CAT_GLYPH[c.cat]}`, h('small', {}, `L${c.lvl + 1} ${f.name}`))) : ''));
  });
  const content = [
    h('p', { class: 'dim' }, `${M.host}'s workbench in the back corner. Pairs of the same piece combine into the next-best thing in that category. (Closing this forfeits the game.)`),
    h('div', { class: 'mg-wrap' }, grid,
      h('div', { class: 'mg-side' }, h('div', {}, h('b', {}, `Digs left: ${st.digs}`)), h('p', { class: 'npc' }, st.msg),
        st.picking ? null : btn('Dig in the junk crate', dig, { cls: 'primary', disabled: st.digs <= 0 }),
        st.picking ? null : btn('Done - pick what to keep', () => { st.picking = true; st.sel = null; st.msg = 'Click the piece you want to keep.'; api.rerender(); }))),
  ];
  if (st.picking) {
    const c = st.keep != null && st.cells[st.keep];
    if (!st.cells.some(x => x && !x.junk)) content.push(h('p', { class: 'bad' }, 'Nothing worth keeping. Better luck next time!'));
    else if (c) {
      const f = chainFor(c.cat)[c.lvl];
      const cond = weighted(Math.random, CONDITIONS.map((cc, ci) => [ci, cc.w]));
      const item = { findId: f.id, cond, value: Math.round(f.base * CONDITIONS[cond].mult * (0.85 + Math.random() * 0.3)), estNoise: Math.random() * 2 - 1 };
      const ask = Math.max(5, Math.round(item.value * 0.55));
      content.push(btn(`Keep ${f.name} - haggle with ${M.host}`, () => prizeDeal(api, 'merge', item, ask, `Built at the Tinker Table. ${M.host} wants about half its value.`), { cls: 'primary' }));
    }
  }
  return { title: `${M.name} (merge)`, content, wide: true };
}

export function registerMinigames(PANELS, api) {
  PANELS.shuffle = () => shufflePanel(api);
  PANELS.merge = () => mergePanel(api);
}

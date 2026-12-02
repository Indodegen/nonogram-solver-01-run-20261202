// Nonogram solver v3: exact line DP + propagation + probing + cell DFS.
// Own implementation. Deterministic: work-count budgets only, no clock, no randomness.
// Cell values: 0 unknown, 1 filled, 2 empty.

function parse(text) {
  const lines = text.trim().split('\n');
  const [W, H] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(/\s+/).map(Number));
  return { W, H, rows: lines.slice(1, 1 + H).map(clue), cols: lines.slice(1 + H, 1 + H + W).map(clue) };
}

function solveLine(line, clue, out, sc) {
  const L = line.length, k = clue.length;
  if (sc) { sc.fwd.fill(0, 0, (k + 1) * sc.W1); sc.bwd.fill(0, 0, (k + 1) * sc.W2); sc.canE.fill(0, 0, L); sc.fillMark.fill(0, 0, L + 1); }
  const preF = sc ? sc.preF : new Int32Array(L + 1), preE = sc ? sc.preE : new Int32Array(L + 1);
  for (let i = 0; i < L; i++) {
    preF[i + 1] = preF[i] + (line[i] === 1 ? 1 : 0);
    preE[i + 1] = preE[i] + (line[i] === 2 ? 1 : 0);
  }
  const noE = (a, b) => preE[b] - preE[a] === 0;
  const noF = (a, b) => preF[b] - preF[a] === 0;
  const W1 = sc ? sc.W1 : L + 1;
  const fwd = sc ? sc.fwd : new Uint8Array((k + 1) * W1);
  for (let i = 0; i <= L; i++) fwd[i] = noF(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1];
    for (let i = 1; i <= L; i++) {
      let ok = fwd[j * W1 + i - 1] === 1 && line[i - 1] !== 1 ? 1 : 0;
      const s = i - len;
      if (!ok && s >= 0 && noE(s, i)) {
        if (j === 1) ok = fwd[s] === 1 ? 1 : 0;
        else ok = (s >= 1 && line[s - 1] !== 1 && fwd[(j - 1) * W1 + s - 1] === 1) ? 1 : 0;
      }
      fwd[j * W1 + i] = ok;
    }
  }
  if (!fwd[k * W1 + L]) return false;
  const W2 = sc ? sc.W2 : L + 2;
  const bwd = sc ? sc.bwd : new Uint8Array((k + 1) * W2);
  for (let i = 0; i <= L; i++) bwd[k * W2 + i] = noF(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j];
    for (let i = L - 1; i >= 0; i--) {
      let ok = (line[i] !== 1 && bwd[j * W2 + i + 1] === 1) ? 1 : 0;
      const e = i + len;
      if (!ok && e <= L && noE(i, e)) {
        if (j === k - 1) ok = bwd[k * W2 + e] === 1 ? 1 : 0;
        else ok = (e < L && line[e] !== 1 && bwd[(j + 1) * W2 + e + 1] === 1) ? 1 : 0;
      }
      bwd[j * W2 + i] = ok;
    }
  }
  const canE = sc ? sc.canE : new Uint8Array(L);
  for (let c = 0; c < L; c++) {
    if (line[c] === 1) continue;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W1 + c] === 1 && bwd[j * W2 + c + 1] === 1) { canE[c] = 1; break; }
    }
  }
  const fillMark = sc ? sc.fillMark : new Int32Array(L + 1);
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let s = 0; s + len <= L; s++) {
      if (!noE(s, s + len)) continue;
      const left = j === 0 ? fwd[s] === 1 : (s >= 1 && line[s - 1] !== 1 && fwd[j * W1 + s - 1] === 1);
      if (!left) continue;
      const e = s + len;
      const right = j === k - 1 ? bwd[k * W2 + e] === 1 : (e < L && line[e] !== 1 && bwd[(j + 1) * W2 + e + 1] === 1);
      if (!right) continue;
      fillMark[s]++; fillMark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += fillMark[c];
    const f = run > 0, e = canE[c] === 1;
    if (!f && !e) return false;
    out[c] = f && e ? 0 : f ? 1 : 2;
  }
  return true;
}

// Shared scratch state: main buffers + trial buffers. work counts line solves.
function newState(p) {
  const mk = () => ({ rd: new Uint8Array(p.H), cd: new Uint8Array(p.W), rb: new Int8Array(p.W), ro: new Int8Array(p.W), cb: new Int8Array(p.H), co: new Int8Array(p.H) });
  const maxL = Math.max(p.W, p.H);
  let maxK = 0;
  for (const c of [...p.rows, ...p.cols]) if (c.length > maxK) maxK = c.length;
  const scratch = { W1: maxL + 1, W2: maxL + 2, preF: new Int32Array(maxL + 1), preE: new Int32Array(maxL + 1), fwd: new Uint8Array((maxK + 1) * (maxL + 1)), bwd: new Uint8Array((maxK + 1) * (maxL + 2)), canE: new Uint8Array(maxL), fillMark: new Int32Array(maxL + 1) };
  return { work: 0, budget: Infinity, main: mk(), trial: mk(), scratch, changed: [] };
}

// Propagate to fixed point using S.main buffers; rd/cd are S.main's (caller fills them).
// Returns 'solved'|'stuck'|'contradiction'. Mutates grid.
function propagate(p, grid, S) {
  const { W, H, rows, cols } = p;
  const { rd, cd, rb, ro, cb, co } = S.main;
  for (let more = true; more;) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rd[y]) continue;
      rd[y] = 0;
      let unk = 0;
      for (let x = 0; x < W; x++) { rb[x] = grid[y * W + x]; if (rb[x] === 0) unk++; }
      if (unk === 0) continue;
      S.work++;
      if (!solveLine(rb, rows[y], ro, S.scratch)) return 'contradiction';
      for (let x = 0; x < W; x++) if (ro[x] !== rb[x]) { grid[y * W + x] = ro[x]; if (S.track) S.changed.push(y * W + x); cd[x] = 1; more = true; }
    }
    for (let x = 0; x < W; x++) {
      if (!cd[x]) continue;
      cd[x] = 0;
      let unk = 0;
      for (let y = 0; y < H; y++) { cb[y] = grid[y * W + x]; if (cb[y] === 0) unk++; }
      if (unk === 0) continue;
      S.work++;
      if (!solveLine(cb, cols[x], co, S.scratch)) return 'contradiction';
      for (let y = 0; y < H; y++) if (co[y] !== cb[y]) { grid[y * W + x] = co[y]; if (S.track) S.changed.push(y * W + x); rd[y] = 1; more = true; }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === 0) return 'stuck';
  return 'solved';
}

function dirtyAll(p, S) { S.main.rd.fill(1); S.main.cd.fill(1); }

// One trial: set cell, propagate the copy using S.trial buffers. Returns {grid, status}.
function trialSolve(p, grid, cell, value, S) {
  const { W, H } = p;
  const g = grid.slice();
  g[cell] = value;
  const t = S.trial;
  t.rd.fill(0); t.cd.fill(0);
  t.rd[(cell / W) | 0] = 1; t.cd[cell % W] = 1;
  // propagate with trial buffers: temporarily swap S.main
  const save = S.main; S.main = t;
  S.changed.length = 0; S.track = true;
  const s = propagate(p, g, S);
  S.track = false;
  const ch = S.changed.slice();
  S.main = save;
  return { grid: g, status: s, changed: ch };
}

// Probing to a fixed point. Grid must already be propagated. Returns 'solved'|'stuck'|'contradiction'.
function probe(p, grid, S) {
  for (let moved = true; moved;) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== 0) continue;
      if (S.work > S.budget) return 'stuck';
      const a = trialSolve(p, grid, cell, 1, S);
      if (a.status === 'solved') { grid.set(a.grid); return 'solved'; }
      const b = trialSolve(p, grid, cell, 2, S);
      if (S.work > S.budget) return 'stuck';
      if (b.status === 'solved' && a.status === 'contradiction') { grid.set(b.grid); return 'solved'; }
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      let changed = false;
      if (a.status === 'contradiction') { grid.set(b.grid); changed = true; }
      else if (b.status === 'contradiction') { grid.set(a.grid); changed = true; }
      else {
        const seen = new Set();
        for (const i of [...a.changed, ...b.changed]) {
          if (seen.has(i)) continue; seen.add(i);
          if (grid[i] === 0 && a.grid[i] !== 0 && a.grid[i] === b.grid[i]) { grid[i] = a.grid[i]; changed = true; }
        }
        if (changed) {
          dirtyAll(p, S);
          const rr = propagate(p, grid, S);
          if (rr !== 'stuck') return rr;
        }
      }
      if (changed) moved = true;
    }
  }
  return 'stuck';
}

function branchCell(p, grid) {
  const { W, H } = p;
  let best = -1, bestCount = Infinity;
  for (let y = 0; y < H; y++) {
    let n = 0, first = -1;
    for (let x = 0; x < W; x++) if (grid[y * W + x] === 0) { n++; if (first < 0) first = y * W + x; }
    if (n > 0 && n < bestCount) { bestCount = n; best = first; }
  }
  for (let x = 0; x < W; x++) {
    let n = 0, first = -1;
    for (let y = 0; y < H; y++) if (grid[y * W + x] === 0) { n++; if (first < 0) first = y * W + x; }
    if (n > 0 && n < bestCount) { bestCount = n; best = first; }
  }
  return best;
}

// DFS with probing at nodes of depth <= probeDepth. Returns {grid|null, work}.
function search(p, budget, probeDepth) {
  const S = newState(p);
  S.budget = budget;
  const visit = (grid, depth) => {
    if (S.work > budget) return null;
    const g = grid.slice();
    dirtyAll(p, S);
    let st = propagate(p, g, S);
    if (st === 'solved') return g;
    if (st === 'contradiction' || S.work > budget) return null;
    if (depth <= probeDepth) {
      st = probe(p, g, S);
      if (st === 'solved') return g;
      if (st === 'contradiction' || S.work > budget) return null;
    }
    const cell = branchCell(p, g);
    if (cell < 0) return null;
    for (const v of [1, 2]) {
      const g2 = g.slice(); g2[cell] = v;
      const r = visit(g2, depth + 1);
      if (r) return r;
      if (S.work > budget) return null;
    }
    return null;
  };
  const sol = visit(new Int8Array(p.W * p.H), 0);
  return { grid: sol, work: S.work };
}

function gridText(p, grid) {
  const out = [];
  for (let y = 0; y < p.H; y++) {
    let row = '';
    for (let x = 0; x < p.W; x++) row += grid[y * p.W + x] === 1 ? '#' : '.';
    out.push(row);
  }
  return out.join('\n') + '\n';
}

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const p = parse(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const side = Math.max(p.W, p.H);
  const budget = side <= 30 ? 5000 : side <= 50 ? 250000 : 40000;
  const { grid } = search(p, budget, 99);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(p, grid ?? new Int8Array(p.W * p.H)));
}

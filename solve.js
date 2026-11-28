// solve-v1b-fixed2.js - Flat Myers diff with flat Int32Array V array and backtracing (FIXED + bounds/R12)
// Rute A, Koordinator R3 (Ren langsung), 28 Nov 2026. Based on solve-v1b.js (Kilo R2,
// 849c1009…), which was 0/4: fast but wrong — its backtrace reconstructed a non-minimal,
// incorrect edit path (3794 vs minimal 3793; inserted 2047 vs 2046; hunks 4 vs 1042).
// Four backtrace defects fixed (all verified first-hand from the code by Ren, 19:06 WIB):
//   (a) the found-d snapshot was pushed TWICE (inside the k loop when found, and again
//       after the loop) — now exactly one full snapshot per d;
//   (b) the d=0 snapshot was never stored (snapshots[0] was really d=1, index off by one)
//       — now stored before the d loop (length 1, k=0);
//   (c) backtrace compared the CURRENT-d snapshot instead of d-1, with a tie rule
//       inconsistent with the forward pass — now compares V_{d-1} with the forward tie
//       rule (insertion iff V_{d-1}[k+1] > V_{d-1}[k-1]; ties go to deletion);
//   (d) reconstructShortestEditPath was called in the early-return branch but never
//       defined (latent crash) — that branch now returns an empty edit list.
//   (e) R12 (audit Copilot 19:30): the forward pass never dropped candidates that
//       move past either text's end (makefun-diff's canRemove/canAdd) — V could be
//       N+1 on a dead diagonal. Now dead diagonals store -1 and are skipped by the
//       forward pass and the backtrace (liveness-aware prevK). See FIX (e) in code.
// The forward V computation, tokenize/intern/prefix/suffix, consolidateRuns and
// formatResult are unchanged from solve-v1b.js. Verified independently by the fixer
// (scorer on practice + fuzz). solve-v1.js (v1, 4/4) is untouched — it stays the fallback.
export const FORMAT = 'makefun-diff/1';
export const CONTEXT = 3;
const KEEP = '=';
const DELETE = '-';
const INSERT = '+';

export function tokenize(text) {
  const parts = text.split('\n');
  const lines = [];
  const last = parts.length - 1;
  for (let i = 0; i < last; i++) lines.push(`${parts[i]}\n`);
  if (parts[last] !== '') lines.push(parts[last]);
  return lines;
}

export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: input must be { old, new }');
  }
  const aRaw = tokenize(input.old);
  const bRaw = tokenize(input.new);
  const n = aRaw.length;
  const m = bRaw.length;

  const map = new Map();
  let nextId = 0;
  const intern = (s) => {
    let id = map.get(s);
    if (id === undefined) {
      id = nextId++;
      map.set(s, id);
    }
    return id;
  };

  const a = new Int32Array(n);
  for (let i = 0; i < n; i++) a[i] = intern(aRaw[i]);
  const b = new Int32Array(m);
  for (let i = 0; i < m; i++) b[i] = intern(bRaw[i]);

  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;

  const subA = a.subarray(prefix, n - suffix);
  const subB = b.subarray(prefix, m - suffix);
  const N = subA.length;
  const M = subB.length;

  const MAX = N + M;
  // V array stores x coordinate for each diagonal k in [-d, d] mapped to index k + MAX
  const V_size = 2 * MAX + 2;
  const V = new Int32Array(V_size);
  
  // Store history of V snapshots for backtracing: array of Int32Array or a flat Uint32/Int32 typed array structure
  // To keep memory usage low and fast, we can store snapshots of V in an array of Int32Array for each d.
  const snapshots = [];

  let x = 0;
  let y = 0;
  // snake
  while (x < N && y < M && subA[x] === subB[y]) {
    x++;
    y++;
  }
  V[MAX + 0] = x;
  // FIX (b): store the d=0 snapshot (state after the initial snake, k=0 only,
  // length 1) so snapshots[d] is the V state after exactly d edits.
  snapshots.push(new Int32Array([x]));
  if (x >= N && y >= M) {
    // Already finished: the differing region is empty, so there are no edits.
    // FIX (d): return an empty edit list (reconstructShortestEditPath never existed).
    return formatResult(aRaw, bRaw, n, m, prefix, suffix, subA, subB, []);
  }

  let found = false;
  let D = 0;
  for (let d = 1; d <= MAX; d++) {
    // FIX (a): exactly ONE full snapshot per d (length d+1, k = -d..d step 2).
    // The old code pushed the found-d snapshot twice (once inside the k loop
    // when found, once after it) and truncated it (snapIdx < d+1) when found early.
    const snap = new Int32Array(d + 1);
    let snapIdx = 0;
    for (let k = -d; k <= d; k += 2) {
      const idx = MAX + k;
      // FIX (e/R12, audit Copilot butir 3): drop candidates that move past either
      // text's end, mirroring makefun-diff's canRemove/canAdd
      // (vendor/makefun-diff/index.js:100-109). Deletion (from k-1) consumes the
      // old line at index V[k-1]; valid iff V[k-1] < N. Insertion (from k+1)
      // consumes the new line at index V[k+1]-(k+1); valid iff that index < M.
      // A diagonal with no valid candidate is DEAD (V = -1); later depths and
      // the backtrace skip it. Without this, V could be N+1 on a dead diagonal
      // and propagate — unproven to be harmless (no counterexample found in
      // 500 fuzz + 142k audit pairs, but not proven universal).
      const xDel = (k === -d) ? -1 : V[idx - 1]; // V_{d-1}[k-1], -1 if k-1 out of range
      const xIns = (k === d) ? -1 : V[idx + 1]; // V_{d-1}[k+1], -1 if k+1 out of range
      const canDel = xDel >= 0 && xDel < N;
      const canIns = xIns >= 0 && (xIns - (k + 1)) < M;
      if (!canDel && !canIns) {
        V[idx] = -1;
        snap[snapIdx++] = -1;
        continue;
      }
      let prevX;
      // Tie rule aligned to the reference (makefun-diff): the candidate further into
      // the old text wins, and the deletion when both reach the same point. Insertion
      // iff V[k-1]+1 < V[k+1]; otherwise deletion. (This changes no V value — both
      // rules reach max(V[k-1]+1, V[k+1]) — but it states the rule the backtrace
      // must mirror. See FIX (c2) in backtrace.)
      if (canDel && !canIns) prevX = xDel + 1; // deletion only
      else if (canIns && !canDel) prevX = xIns; // insertion only
      else prevX = (xDel + 1 < xIns) ? xIns : xDel + 1; // both valid: tie rule
      let currY = prevX - k;
      let currX = prevX;
      while (currX < N && currY < M && subA[currX] === subB[currY]) {
        currX++;
        currY++;
      }
      V[idx] = currX;
      snap[snapIdx++] = currX;
      if (currX >= N && currY >= M) {
        found = true;
        // Do NOT break: finish the snapshot so it is complete (all d+1 k values).
        // The backtrace never reads snapshots[D], but a full snapshot removes the
        // truncation hazard entirely.
      }
    }
    snapshots.push(snap);
    if (found) { D = d; break; }
  }

  const edits = backtrace(subA, subB, snapshots, N, M, MAX);
  return formatResult(aRaw, bRaw, n, m, prefix, suffix, subA, subB, edits);
}

function backtrace(subA, subB, snapshots, N, M, MAX) {
  let x = N;
  let y = M;
  const runs = [];
  
  const D = snapshots.length - 1; // snapshots[0..D]; snapshots[d] = V state after d edits
  // Walk back one edit per depth, from d = D down to 1. The d=0 step has no edit
  // (only the initial snake), handled by the final loop below.
  for (let d = D; d >= 1; d--) {
    const k = x - y;
    // FIX (c2): tie rule aligned to the reference (makefun-diff 1.0.0, jsdiff-derived):
    // the reference picks the candidate further into the old text, and the DELETION
    // when both reach the same point (byDeletion >= byInsertion). byDeletion is
    // V_{d-1}[k-1]+1 and byInsertion is V_{d-1}[k+1], so insertion iff
    // V_{d-1}[k+1] > V_{d-1}[k-1]+1 — NOT merely V_{d-1}[k+1] > V_{d-1}[k-1].
    // The off-by-one made the backtrace emit a different (but still minimal) script:
    // a swap of two adjacent lines came out as DELETE,KEEP,INSERT instead of the
    // oracle's INSERT,KEEP,DELETE. The forward V values are unchanged by this
    // (both rules reach max(V[k-1]+1, V[k+1])); only the recorded path differs.
    // FIX (e/R12): liveness-aware prevK. The forward pass drops candidates that move
    // past either text's end; a dead diagonal stores -1 in the snapshot. Recompute
    // which candidates were valid at depth d-1 from the snapshot, exactly as the
    // forward pass did. If only one was valid it was taken; if both, the tie rule
    // (c2) decides. (A plain V comparison breaks when one side is dead (-1) and the
    // other is 0: 0 > -1+1 = 0 is false, which would wrongly pick the dead deletion.)
    const xDel = getSnapX(snapshots, d - 1, k - 1, MAX); // V_{d-1}[k-1], -1 if dead/out-of-range
    const xIns = getSnapX(snapshots, d - 1, k + 1, MAX); // V_{d-1}[k+1], -1 if dead/out-of-range
    const canDel = xDel >= 0 && xDel < N;
    const canIns = xIns >= 0 && (xIns - (k + 1)) < M;
    let prevK;
    if (canDel && !canIns) prevK = k - 1;
    else if (canIns && !canDel) prevK = k + 1;
    else if (canDel && canIns) prevK = (xIns > xDel + 1) ? k + 1 : k - 1;
    else throw new Error('solve-v1b-fixed2: backtrace has no valid predecessor (d=' + d + ', k=' + k + ')');
    const prevX = getSnapX(snapshots, d - 1, prevK, MAX);
    const prevY = prevX - prevK;
    // The edit point at depth d (after the single edit, before the snake):
    // insertion (prevK === k+1): (prevX, prevY + 1); deletion (prevK === k-1): (prevX + 1, prevY).
    const editX = prevK === k + 1 ? prevX : prevX + 1;
    const editY = prevK === k + 1 ? prevY + 1 : prevY;
    // Walk back the snake from (x, y) to the edit point: all KEEPs.
    while (x > editX && y > editY) {
      runs.push({ kind: KEEP, count: 1 });
      x--;
      y--;
    }
    // Emit the single edit that got us from depth d-1 to depth d.
    if (prevK === k + 1) {
      // Insertion from (prevX, prevY) -> (x, y) where x = prevX, y = prevY + 1
      runs.push({ kind: INSERT, count: 1 });
      y--;
    } else {
      // Deletion from (prevX, prevY) -> (x, y) where x = prevX + 1, y = prevY
      runs.push({ kind: DELETE, count: 1 });
      x--;
    }
  }
  // d=0: the remaining (x, y) is the initial snake from (0, 0) — all KEEPs.
  while (x > 0 && y > 0) {
    runs.push({ kind: KEEP, count: 1 });
    x--;
    y--;
  }

  // Combine consecutive runs of same kind and reverse
  return consolidateRuns(runs.reverse());
}

// snapshots[d] has length d+1 and holds V[k] after d edits for k = -d, -d+2, ..., d
// (index (k + d) / 2). Returns -1 when k is out of range for that depth.
function getSnapX(snapshots, d, k, MAX) {
  if (d < 0) return k === 0 ? 0 : -1;
  const snap = snapshots[d];
  const idx = (k + d) / 2;
  if (idx < 0 || idx >= snap.length) return -1;
  return snap[idx];
}

function consolidateRuns(runs) {
  const merged = [];
  for (const r of runs) {
    const last = merged.at(-1);
    if (last && last.kind === r.kind) {
      last.count += r.count;
    } else {
      merged.push({ kind: r.kind, count: r.count });
    }
  }
  return merged;
}

function written(op, line) {
  return line.endsWith('\n') ? `${op}${line}` : `${op}${line}\n%\n`;
}

function formatResult(aRaw, bRaw, n, m, prefix, suffix, subA, subB, subRuns) {
  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  runs.push(...subRuns);
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes.at(-1);
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  const hunks = [];
  for (const c of changes) {
    const h = hunks.at(-1);
    const prev = h?.at(-1);
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (const h of hunks) {
    const first = h[0];
    const last = h.at(-1);
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) out.push(written(KEEP, aRaw[at]));
      for (let i = 0; i < c.dels; i++) out.push(written(DELETE, aRaw[c.o + i]));
      for (let i = 0; i < c.ins; i++) out.push(written(INSERT, bRaw[c.p + i]));
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) out.push(written(KEEP, aRaw[at]));
  }
  return out.join('');
}

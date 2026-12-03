// track.js — Duskline Coast circuit geometry. One job: the closed loop the
// cars race on, sampled once at load, plus every question the game asks
// about it: where is the road here, how sharp is the next corner, where
// is the start line, where do the kerbs and the bridge go.
//
// The circuit is a two-lobe cloverleaf: a closed Catmull-Rom spline whose
// two lobes cross once, at the origin, where the upper branch runs over
// the lower one on a bridge. The start/finish straight is the clean top
// straight of the right lobe, not the crossing.
(function () {
  'use strict';
  const C = window.DUSK;

  // Control points, world units, y down. The diagonal from (300, 240) to
  // (-300, -240) is the crossover; the loop closes back into (0, 0).
  const CONTROL = [
    [0, 0], [350, -280], [760, -240], [920, 40], [660, 320], [300, 240],
    [-300, -240], [-660, -320], [-920, -40], [-760, 240], [-350, 280],
  ];

  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  const N = C.sampleCount;
  const pts = [];      // {x, y} centerline samples
  const tang = [];     // unit tangent per sample
  const curv = [];     // signed curvature per sample (rad per unit)
  const cumLen = [];   // arc length to each sample
  let totalLen = 0;

  (function build() {
    const m = CONTROL.length;
    for (let j = 0; j < m; j++) {
      const p0 = CONTROL[(j - 1 + m) % m], p1 = CONTROL[j],
            p2 = CONTROL[(j + 1) % m], p3 = CONTROL[(j + 2) % m];
      const per = N / m;
      for (let k = 0; k < per; k++) {
        const t = k / per;
        pts.push({ x: catmull(p0[0], p1[0], p2[0], p3[0], t),
                   y: catmull(p0[1], p1[1], p2[1], p3[1], t) });
      }
    }
    for (let i = 0; i < N; i++) {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N];
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      tang.push({ x: dx / len, y: dy / len });
    }
    for (let i = 0; i < N; i++) {
      const a = tang[(i - 1 + N) % N], b = tang[(i + 1) % N];
      const cross = a.x * b.y - a.y * b.x;
      const seg = Math.hypot(pts[(i + 1) % N].x - pts[i].x, pts[(i + 1) % N].y - pts[i].y) || 1;
      curv.push(cross / seg);
    }
    for (let i = 0; i < N; i++) {
      if (i > 0) totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      cumLen.push(totalLen);
    }
    totalLen += Math.hypot(pts[0].x - pts[N - 1].x, pts[0].y - pts[N - 1].y);
  })();

  function wrap(i) { return ((i % N) + N) % N; }

  // Start line: the sample nearest the middle of the top straight.
  let startIdx = 0, best = Infinity;
  for (let i = 0; i < N; i++) {
    const d = Math.hypot(pts[i].x - 550, pts[i].y + 260);
    if (d < best) { best = d; startIdx = i; }
  }
  // Crossover: the sample nearest the origin that is not the start of the
  // loop (the diagonal branch passes through here, over the other branch).
  let crossIdx = 0; best = Infinity;
  for (let i = 0; i < N; i++) {
    if (Math.abs(wrap(i - 0)) < 20) continue;
    const d = Math.hypot(pts[i].x, pts[i].y);
    if (d < best) { best = d; crossIdx = i; }
  }
  // Hairpins: the two sharpest corners, far apart on the loop.
  const hairpins = (function () {
    const scored = [];
    for (let i = 0; i < N; i++) scored.push({ i, c: Math.abs(curv[i]) });
    scored.sort((a, b) => b.c - a.c);
    const first = scored[0].i;
    let second = scored[0].i;
    for (const s of scored) {
      const d = Math.min(Math.abs(s.i - first), N - Math.abs(s.i - first));
      if (d > 120) { second = s.i; break; }
    }
    return [first, second].sort((a, b) => a - b);
  })();

  // Nearest centerline sample to (x, y), searching a window around a
  // previous index so the crossing branch never steals the answer.
  function nearest(x, y, lastIdx) {
    let bi = lastIdx, bd = Infinity;
    for (let k = -48; k <= 48; k++) {
      const i = wrap(lastIdx + k);
      const dx = pts[i].x - x, dy = pts[i].y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; bi = i; }
    }
    return { idx: bi, dist: Math.sqrt(bd) };
  }

  // Progress along the lap from the start line, in samples (0..N).
  function progress(idx) { return wrap(idx - startIdx); }

  // Max cornering speed at a sample, from curvature and a lateral-g cap.
  function cornerSpeed(idx, latG) {
    const c = Math.abs(curv[wrap(idx)]);
    if (c < 1e-5) return Infinity;
    return Math.min(90, Math.sqrt(latG / c));
  }

  window.Track = {
    N, pts, tang, curv, totalLen, startIdx, crossIdx, hairpins,
    wrap, nearest, progress, cornerSpeed,
    pointAt: (i) => pts[wrap(i)],
    tangentAt: (i) => tang[wrap(i)],
    // Grid slots behind the start line: two rows, staggered.
    gridSlot: (slot) => {
      const row = Math.floor(slot / 2), col = slot % 2;
      const back = 55 + row * 62;
      const side = (col === 0 ? -1 : 1) * 30;
      const p = pts[startIdx];
      const t = tang[startIdx];
      return {
        x: p.x - t.x * back - t.y * side,
        y: p.y - t.y * back + t.x * side,
        angle: Math.atan2(t.y, t.x),
      };
    },
  };
})();

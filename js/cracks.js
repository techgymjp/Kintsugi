// ひびの形を作る。はじいた場所・向き・強さが同じなら、同じ形になる。
// ひびは「点（枝分かれや端）」と「線」のつながりとして持ち、最少の筆数を計算する。
import { CFG, CRACKS } from './config.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
const random = seed => { let s = (seed >>> 0) % 2147483646 + 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; };
const len = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };

// 折れ線に、小さなぎざぎざを足す
function refine(pts, rnd, it = 3) {
  let p = pts;
  for (; it; it--) {
    const q = [p[0]];
    for (let i = 1; i < p.length; i++) {
      const [ax, ay] = p[i - 1], [bx, by] = p[i], l = Math.hypot(bx - ax, by - ay) || 1e-6, o = (rnd() - .5) * l * .16;
      q.push([(ax + bx) / 2 - (by - ay) / l * o, (ay + by) / 2 + (bx - ax) / l * o], p[i]);
    }
    p = q;
  }
  return p;
}
// 2点を結ぶ、少し折れた線
function wander(a, b, rnd, amp = .07) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / .2)), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, p = [a];
  for (let i = 1; i < n; i++) { const q = i / n + (rnd() - .5) * .3 / n, o = (rnd() - .5) * 2 * amp * Math.min(1, l * 1.4); p.push([a[0] + (b[0] - a[0]) * q + nx * o, a[1] + (b[1] - a[1]) * q + ny * o]); }
  p.push(b); return p;
}
const rimPoint = (p, ang) => { // p から ang の向きに進んで、ふちに当たる点
  const dx = Math.cos(ang), dy = Math.sin(ang), b = p[0] * dx + p[1] * dy, t = -b + Math.sqrt(b * b - (p[0] ** 2 + p[1] ** 2) + 1);
  return [p[0] + dx * t, p[1] + dy * t];
};

/** つながりを保ったまま全部の線を1回ずつ通るのに要る、最少の筆数。
 *  線が奇数本集まる点が 2k 個あるなら k 筆（0個なら1筆）。離れたひびは別々に数える */
export function minStrokes(nNode, edges) {
  const deg = new Array(nNode).fill(0), root = deg.map((_, i) => i), find = i => root[i] === i ? i : (root[i] = find(root[i]));
  for (const e of edges) { deg[e.a]++; deg[e.b]++; root[find(e.a)] = find(e.b); }
  const odd = {}; deg.forEach((d, i) => { if (d) { const r = find(i); odd[r] = (odd[r] || 0) + d % 2; } });
  return Object.values(odd).reduce((s, o) => s + Math.max(1, o / 2), 0);
}

function attempt(hit, dir, s, rnd) {
  const nodes = [hit], edges = [], rays = [], add = p => nodes.push(p) - 1;
  const k = s < .3 ? (rnd() < .55 ? 2 : 3) : s < .7 ? (rnd() < .6 ? 3 : 4) : (rnd() < .75 ? 4 : 5), gap = TAU / k;
  for (let i = 0; i < k; i++) {
    const a = dir + i * gap + (i ? (rnd() - .5) * gap * .5 : 0), end = rimPoint(hit, a);
    rays.push({ a, pts: wander(hit, end, rnd), cuts: [] });
  }
  // 枝・渡り・行き止まり
  const extra = s < .3 ? (k === 2 && rnd() < .45 ? 1 : 0) : s < .7 ? (rnd() < .7 ? 1 : 0) : 1 + (rnd() < .45 ? 1 : 0), used = new Set(), links = [];
  const cut = r => { const n = r.pts.length, i = clamp(Math.round((n - 1) * (.4 + rnd() * .2)), 1, n - 2); if (n < 4 || r.cuts.length) return null; const c = { i, node: add(r.pts[i]) }; r.cuts.push(c); return c; };
  for (let e = 0; e < extra; e++) {
    const i = Math.floor(rnd() * k); if (used.has(i)) continue; used.add(i);
    const r = rays[i], q = rays[(i + 1) % k], sep = ((q.a - r.a) % TAU + TAU) % TAU, type = rnd();
    if (type < .42 && k > 2 && sep > .8 && sep < 2.1 && !used.has((i + 1) % k)) { // 隣のひびへ渡る
      used.add((i + 1) % k); const c = cut(r), d = c && cut(q); if (!d) return null; links.push([c.node, d.node, wander(nodes[c.node], nodes[d.node], rnd, .04)]);
    } else { // ふちまで届く枝、または途中で止まる枝
      const c = cut(r); if (!c) return null; const p = nodes[c.node], a = r.a + (sep > Math.PI * .9 || rnd() < .5 ? 1 : -1) * (.65 + rnd() * .35);
      const rim = rimPoint(p, a), L = Math.hypot(rim[0] - p[0], rim[1] - p[1]), stop = type > .8 && L > .5, f = stop ? .3 / L + rnd() * .12 : 1;
      const end = [p[0] + (rim[0] - p[0]) * f, p[1] + (rim[1] - p[1]) * f]; links.push([c.node, add(end), wander(p, end, rnd, .05)]);
    }
  }
  for (const r of rays) {
    const end = add(r.pts[r.pts.length - 1]), c = r.cuts[0];
    if (c) edges.push({ a: 0, b: c.node, pts: r.pts.slice(0, c.i + 1) }, { a: c.node, b: end, pts: r.pts.slice(c.i) }); else edges.push({ a: 0, b: end, pts: r.pts });
  }
  for (const [a, b, pts] of links) edges.push({ a, b, pts });
  for (const e of edges) e.pts = refine(e.pts, rnd);
  return { nodes, edges };
}

// 線どうしが近すぎると、どちらをなぞったか分からなくなるので作り直す
function clean({ nodes, edges }) {
  let L = 0;
  for (const e of edges) { const l = len(e.pts); L += l; if (l < .2) return false; for (const p of e.pts.slice(1, -1)) if (Math.hypot(p[0], p[1]) > .985) return false; }
  if (L < CFG.CRACK_MIN || L > CFG.CRACK_MAX) return false;
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const A = edges[i], B = edges[j], sh = [A.a, A.b].filter(n => n === B.a || n === B.b).map(n => nodes[n]);
    for (const p of A.pts) for (const q of B.pts) {
      const near = Math.min(...sh.map(n => Math.min(Math.hypot(p[0] - n[0], p[1] - n[1]), Math.hypot(q[0] - n[0], q[1] - n[1]))), 9);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.min(.13, near * .5)) return false;
    }
  }
  return true;
}
const finish = (g, extra) => ({ ...g, ...extra, lines: g.edges.map(e => e.pts), min: minStrokes(g.nodes.length, g.edges), length: g.edges.reduce((s, e) => s + len(e.pts), 0) });

/** はじいて割る。x,z=場所 dx,dz=向き s=強さ0..1 */
export function shatter(x, z, dx, dz, s) {
  const seed = Math.abs(Math.round(x * 9973) * 7919 + Math.round(z * 9973) * 104729 + Math.round(Math.atan2(dz, dx) * 5000) * 31 + Math.round(s * 1000) * 13) % 2147483646;
  const rnd = random(seed + 1), r = Math.hypot(x, z), k = r > .5 ? .5 / r : 1, hit = [x * k, z * k]; rnd(); rnd();
  for (let i = 0; i < 400; i++) {
    const g = attempt(hit, Math.atan2(dz, dx) + (i ? rnd() - .5 : 0) * Math.min(6, i * .05), i > 250 ? Math.min(s, .5) : s, rnd);
    if (g && clean(g)) return finish(g, { hit, tries: i });
  }
  return { ...sample(), fallback: true };
}
/** 題名の画面で使う、決まったひび */
export function sample() {
  const rnd = random(77), nodes = [CRACKS[1][0], CRACKS[0][0], CRACKS[0][10], CRACKS[1][6]];
  const edges = [{ a: 1, b: 0, pts: CRACKS[0].slice(0, 7) }, { a: 0, b: 2, pts: CRACKS[0].slice(6) }, { a: 0, b: 3, pts: CRACKS[1] }].map(e => ({ ...e, pts: refine(e.pts, rnd) }));
  return finish({ nodes, edges }, { hit: nodes[0] });
}

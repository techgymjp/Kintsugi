// ひびの形を作る。はじいた場所・向き・強さが同じなら、同じ形になる。
// ひびは「点（枝分かれや端）」と「線」のつながりとして持ち、最少の筆数を計算する。
import { CRACKS } from './config.js?v=3060efb8';
import { VESSELS } from './vessels.js?v=3060efb8';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
const random = seed => { let s = (seed >>> 0) % 2147483646 + 1; return () => (s = (s * 48271) % 2147483647) / 2147483647; };
const dist3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const len = P => { let l = 0; for (let i = 1; i < P.length; i++) l += dist3(P[i], P[i - 1]); return l; }; // 実寸の長さ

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

// 側面の器：口から下りる長いひび。a=角度 b=口0〜底1。破片が1つは外れるように、輪になる所を作る
function tube(v, a0, lean, s, rnd) {
  const nodes = [], edges = [], add = (a, b) => nodes.push([a, b]) - 1, R = .5, S = v.L, j = k => (rnd() - .5) * k;
  const line = (i, k, via = []) => { // 実寸に近い平面で折れ線を作って、戻す
    const P = [nodes[i], ...via, nodes[k]].map(([a, b]) => [a * R, b * S]); let out = [P[0]];
    for (let q = 1; q < P.length; q++) out = out.concat(wander(P[q - 1], P[q], rnd, .05).slice(1));
    edges.push({ a: i, b: k, pts: refine(out, rnd).map(([a, b]) => [a / R, clamp(b / S, 0, 1)]) });
  };
  if (v.wide) {
    const w = 1.0 + rnd() * .7, l = add(a0 - w / 2, 0), r = add(a0 + w / 2 + j(.2), 0), m = add(a0 + lean * .25 + j(.3), .70 + rnd() * .14);
    const link = s > .72 && rnd() < .75, pl = link && add(nodes[l][0] * .55 + nodes[m][0] * .45, .34 + j(.08)), pr = link && add(nodes[r][0] * .55 + nodes[m][0] * .45, .34 + j(.08));
    if (link) { line(l, pl); line(pl, m); line(r, pr); line(pr, m); line(pl, pr); } else { line(l, m); line(r, m); }
    if (s > .25 && rnd() < .65) line(m, add(nodes[m][0] + lean * .3 + j(.3), 1));
    if (s > .4) line(add(a0 + Math.PI + j(.9), 0), add(a0 + Math.PI + j(.9), .72 + rnd() * .28)); // 裏側の1本
  } else {
    const w = 1.5 + rnd() * .6, lip = add(a0, 0), sh = add(a0 + j(.4), .43 + rnd() * .05), m = add(a0 + lean * .2 + j(.3), .84 + rnd() * .05);
    line(lip, sh); const far = s > .6; let left = null;
    if (far) { left = add(a0 - w / 2, .64 + j(.05)); line(sh, left); line(left, m); } else line(sh, m, [[a0 - w / 2, .64 + j(.05)]]);
    line(sh, m, [[a0 + w / 2, .64 + j(.05)]]);
    if (s > .3 && rnd() < .7) line(m, add(nodes[m][0] + j(.4), 1));
    if (far) line(left, add(a0 - w / 2 - 1.1 - rnd() * .6, .60 + j(.2)));
  }
  return { nodes, edges };
}

// 線どうしが近すぎると、どちらをなぞったか分からなくなるので作り直す
function clean(v, { nodes, edges }) {
  let L = 0; const N3 = nodes.map(n => v.pos(...n));
  for (const e of edges) { e.p3 = e.pts.map(p => v.pos(...p)); const l = len(e.p3); L += l; if (l < .2) return false; if (!v.wrap) for (const p of e.pts.slice(1, -1)) if (Math.hypot(p[0], p[1]) > .985) return false; }
  if (L < v.len[0] || L > v.len[1]) return false;
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const A = edges[i], B = edges[j], sh = [A.a, A.b].filter(n => n === B.a || n === B.b).map(n => N3[n]);
    for (const p of A.p3) for (const q of B.p3) {
      const d = dist3(p, q); if (d >= .13) continue; let near = 9; for (const n of sh) near = Math.min(near, dist3(p, n), dist3(q, n));
      if (d < near * .5 - 1e-9) return false; // ちょうど同じ時に、端末の計算の誤差で答えが分かれないように
    }
  }
  return true;
}
const finish = (v, g, extra) => ({ nodes: g.nodes, edges: g.edges, ...extra, lines: g.edges.map(e => e.pts), min: minStrokes(g.nodes.length, g.edges), length: g.edges.reduce((s, e) => s + len(e.pts.map(p => v.pos(...p))), 0) });

/** はじいて割る。v=器 a,b=場所 dx,dz=向き s=強さ0..1 */
export function shatter(v, a, b, dx, dz, s) {
  const seed = Math.abs(Math.round(a * 9973) * 7919 + Math.round(b * 9973) * 104729 + Math.round(Math.atan2(dz, dx) * 5000) * 31 + Math.round(s * 1000) * 13) % 2147483646;
  const rnd = random(seed + 1), r = Math.hypot(a, b), k = r > .5 ? .5 / r : 1, hit = v.wrap ? [a, clamp(b, .2, .8)] : [a * k, b * k]; rnd(); rnd(); s = s * v.power[0] + v.power[1];
  for (let i = 0; i < 500; i++) {
    const q = i > 300 ? Math.min(s, .5) : s, g = v.wrap ? tube(v, a, dx, q, rnd) : attempt(hit, Math.atan2(dz, dx) + (i ? rnd() - .5 : 0) * Math.min(6, i * .05), q, rnd);
    if (g && clean(v, g)) return finish(v, g, { hit, tries: i });
  }
  return { ...sample(v), fallback: true };
}
const TEN_FROM = 20814; // 2026-12-27。この日から、日替わりの器も10種類（それより前の日の器は変えない）
/** 「今日の一椀」のひび。n=日の番号。同じ日なら、どの端末でも同じ形になる */
export function daily(n) {
  const rnd = random(Math.imul(n, 2654435761)), r4 = x => Math.round(x * 1e4) / 1e4, v = n < TEN_FROM ? VESSELS[n * 2 % 5] : VESSELS[n * 3 % 10]; for (let i = 0; i < 4; i++) rnd();
  const t = rnd() * TAU, q = rnd() * .5, d = rnd() * TAU, s = r4(.3 + rnd() * .65), hit = v.wrap ? [r4(t), r4(.25 + q)] : [r4(Math.cos(t) * q), r4(Math.sin(t) * q)];
  return { v, crack: shatter(v, ...hit, r4(Math.cos(d)), r4(Math.sin(d)), s) };
}
/** 題名の画面などで使う、決まったひび */
export function sample(v = VESSELS[0]) {
  const rnd = random(77);
  if (v.wrap) return finish(v, tube(v, Math.PI / 2, 0, .2, rnd), { hit: [Math.PI / 2, .5] });
  const nodes = [CRACKS[1][0], CRACKS[0][0], CRACKS[0][10], CRACKS[1][6]];
  const edges = [{ a: 1, b: 0, pts: CRACKS[0].slice(0, 7) }, { a: 0, b: 2, pts: CRACKS[0].slice(6) }, { a: 0, b: 3, pts: CRACKS[1] }].map(e => ({ ...e, pts: refine(e.pts, rnd) }));
  return finish(v, { nodes, edges }, { hit: nodes[0] });
}

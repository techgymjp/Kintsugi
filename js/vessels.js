// 10の器の形。どれも「ろくろの回転体」で、表面の場所を2つの数 (a, b) で表す。
//   disc … 上から見た円盤（皿・碗・鉢）。a,b は中心からの位置で、ふちが半径1
//   tube … 側面を開いた帯（湯のみ・徳利・抹茶碗・そば猪口・花瓶・壺）。a は角度、b は口=0 から底=1
// 漆・粉・ひびの計算は、すべてこの (a,b) と実際の3D位置 pos(a,b) だけを使う。
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k;
export const EXT = 1.06, PN = 128;

// なめらかな曲線で点をつなぎ、長さが等しくなるように取り直す
function curve(pts, n) {
  const fine = [], K = 24, g = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < K; j++) {
    const t = j / K, [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    fine.push([0, 1].map(q => .5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t * t + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t * t * t)));
  }
  fine.push(pts[pts.length - 1]); const D = [0]; for (let i = 1; i < fine.length; i++) D.push(D[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const L = D[D.length - 1], out = []; for (let i = 0, k = 1; i <= n; i++) { const d = L * i / n; while (k < D.length - 1 && D[k] < d) k++; const u = (d - D[k - 1]) / (D[k] - D[k - 1] || 1); out.push([mix(fine[k - 1][0], fine[k][0], u), mix(fine[k - 1][1], fine[k][1], u)]); }
  return { pts: out, L };
}

class Vessel {
  constructor(o) {
    Object.assign(this, o); const M = 256, T = this.T = []; let prof;
    if (this.kind === 'disc') {
      for (let i = 0; i <= M; i++) T.push(this.top(i / M)); this.L = 1;
      this.W = this.H = 512; const n = this.rings || 14; prof = [];
      for (let i = 0; i <= n; i++) { const c = i / n * .985, [r, y] = this.top(c); prof.push({ r, y, c, rim: 0, side: 0, paint: 1 }); }
      const [R, Y] = this.top(1), th = this.th; prof.push({ r: R, y: Y + .002, c: 1, rim: 1, side: 0, paint: 1 }, { r: R + th * .35, y: Y - th * .35, c: 1, rim: 1, side: 1, paint: this.outer });
      for (const [r, y, c] of this.under) prof.push({ r, y, c, rim: 0, side: 1, paint: this.outer });
    } else {
      const { pts, L } = curve(this.line, M); T.push(...pts); this.L = L; this.W = 1024; this.H = 512; prof = []; const n = this.rings || 28, th = this.th;
      for (let i = n; i >= 1; i--) { const c = i / n, [r, y] = pts[Math.round(c * M)]; if (r > th * 1.4) prof.push({ r: r - th, y: Math.max(y, .1), c, rim: 0, side: 0, paint: 0 }); }
      const [r0, y0] = pts[0]; prof.push({ r: r0 - th * .7, y: y0 + .004, c: 0, rim: 1, side: 0, paint: 0 }, { r: r0 - th * .2, y: y0 + .006, c: 0, rim: 1, side: 1, paint: 1 });
      for (let i = 0; i <= n; i++) { const c = i / n, [r, y] = pts[Math.round(c * M)]; prof.push({ r, y, c, rim: 0, side: 1, paint: 1 }); }
      const [rb] = pts[M]; prof.push({ r: rb * .82, y: .02, c: 1, rim: 0, side: 1, paint: 0 }, { r: rb * .8, y: 0, c: 1, rim: 0, side: 1, paint: 0 });
    }
    this.prof = prof; this.wrap = this.kind === 'tube'; this.hw = Math.max(...prof.map(p => p.r)); this.top_ = Math.max(...prof.map(p => p.y)); this.cy = this.kind === 'disc' && !this.round ? .08 : this.top_ / 2;
    this.dRho = this.kind === 'disc' ? this.hw : 1;
  }
  lut(c) { const f = clamp(c, 0, 1) * 256, i = Math.min(255, f | 0), u = f - i, A = this.T[i], B = this.T[i + 1]; return [mix(A[0], B[0], u), mix(A[1], B[1], u)]; }
  pos(a, b) {
    if (this.wrap) { const [r, y] = this.lut(b); return [Math.cos(a) * r, y, Math.sin(a) * r]; }
    const q = Math.hypot(a, b), [r, y] = this.lut(q), k = q < 1e-6 ? 0 : (q > 1 ? r + (q - 1) * this.hw : r) / q; return [a * k, y, b * k];
  }
  inside(a, b) { return this.wrap ? b >= -.001 && b <= 1 : a * a + b * b < 1.02; }
  px(a, b) { return this.wrap ? [((a / TAU % 1) + 1) % 1 * this.W - .5, b * this.H - .5] : [(a / EXT * .5 + .5) * this.W - .5, (b / EXT * .5 + .5) * this.H - .5]; }
  ab(x, y, W = this.W, H = this.H) { return this.wrap ? [(x + .5) / W * TAU, (y + .5) / H] : [((x + .5) / W * 2 - 1) * EXT, ((y + .5) / H * 2 - 1) * EXT]; }
  /** 半径 d（実寸）を必ず含む画素の幅 */
  win(b, d) {
    if (!this.wrap) { const k = d / (this.hw * .86) / EXT * .5 * this.W + 1; return [k, k]; }
    const h = d / this.L, r = Math.min(this.lut(b - h)[0], this.lut(b)[0], this.lut(b + h)[0]); return [Math.min(this.W / 2 - 1, d / r / TAU * this.W * 1.1 + 1), h * this.H * 1.15 + 1];
  }
  /** 画素ごとの3D位置（最初に使う時に1度だけ作る） */
  grid(W, H) {
    const g = new Float32Array(W * H * 3); let k = 0;
    if (this.wrap) { const C = [], S = []; for (let x = 0; x < W; x++) { const a = (x + .5) / W * TAU; C.push(Math.cos(a)); S.push(Math.sin(a)); } for (let y = 0; y < H; y++) { const [r, h] = this.lut((y + .5) / H); for (let x = 0; x < W; x++) { g[k++] = C[x] * r; g[k++] = h; g[k++] = S[x] * r; } } }
    else for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [a, b] = this.ab(x, y, W, H), p = this.pos(a, b); g[k++] = p[0]; g[k++] = p[1]; g[k++] = p[2]; }
    return g;
  }
  get P() { return this._P || (this._P = this.grid(this.W, this.H)); }
  get Q() { return this._Q || (this._Q = this.grid(PN, PN)); }
  /** 光線（器の向きに直したもの）が最初に当たる表面 */
  hit(o, d) {
    let T = 1e9, best = null; const P = this.prof;
    for (let i = 1; i < P.length; i++) {
      const A = P[i - 1], B = P[i], dy = B.y - A.y;
      const test = t => {
        if (!(t > 0 && t < T)) return; const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t, r = Math.hypot(x, z); if (Math.abs(dy) >= 1e-5 && A.r + (B.r - A.r) / dy * (y - A.y) < -1e-6) return; // 円すいの裏返しの側は、器の面ではない
        const u = Math.abs(dy) > Math.abs(B.r - A.r) ? (y - A.y) / dy : (r - A.r) / (B.r - A.r || 1e-9); if (u < -1e-4 || u > 1.0001) return;
        T = t; const nr = -dy, ny = B.r - A.r, l = Math.hypot(nr, ny) || 1; best = { x, y, z, r, c: mix(A.c, B.c, u), nr: nr / l, ny: ny / l, side: B.side, paint: A.paint && B.paint };
      };
      if (Math.abs(dy) < 1e-5) { test((A.y - o[1]) / d[1]); continue; }
      const m = (B.r - A.r) / dy, k0 = A.r + m * (o[1] - A.y), a = d[0] * d[0] + d[2] * d[2] - m * m * d[1] * d[1], b = o[0] * d[0] + o[2] * d[2] - m * d[1] * k0, c = o[0] * o[0] + o[2] * o[2] - k0 * k0, D = b * b - a * c;
      if (D < 0) continue; const s = Math.sqrt(D); if (Math.abs(a) < 1e-9) { test(-c / (2 * b)); continue; } test((-b - s) / a); test((-b + s) / a);
    }
    if (!best) return null; const h = best, ct = h.r > 1e-6 ? h.x / h.r : 1, st = h.r > 1e-6 ? h.z / h.r : 0;
    return { a: this.wrap ? Math.atan2(h.z, h.x) : h.c * ct, b: this.wrap ? h.c : h.c * st, p: [h.x, h.y, h.z], n: [h.nr * ct, h.ny, h.nr * st], side: h.side, paint: !!h.paint };
  }
  geo(seg) {
    const p = [], n = [], c = [], e = [], idx = [], P = this.prof;
    P.forEach((q, j) => {
      const same = k => P[k] && P[k].side === q.side ? P[k] : q, a = same(j - 1), b = same(j + 1); let nr = -(b.y - a.y), ny = b.r - a.r; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; if (q.rim) { ny = .9; nr = q.side ? .44 : -.44; }
      if (q.r < 1e-6) { nr = 0; ny = q.side ? -1 : 1; }
      for (let i = 0; i <= seg; i++) { const t = i / seg * TAU, C = Math.cos(t), S = Math.sin(t); p.push(C * q.r, q.y, S * q.r); n.push(C * nr, ny, S * nr); c.push(this.wrap ? i / seg : q.c * C / EXT * .5 + .5, this.wrap ? q.c : q.c * S / EXT * .5 + .5, q.rim, q.side); e.push(q.c, i / seg); }
    });
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    return { p, n, c, e, i: idx };
  }
}
const dish = q => { const k = clamp((q - .5) / .5, 0, 1); return [q, .06 + .17 * k * k * (1.5 - .5 * k)]; };

// glaze=うわぐすりの2色 pat=[種類(0無地 1輪 2縦じま), 値, 値, 値] light=光の位置 strip=ぬれた漆に映る明かりの向き
// craze=貫入の濃さ wide=口が広く、口から底へV字に割れる側面の器（なければ、細い口から下りて胴で輪になる）
// len=ひびの長さの範囲 power=割れやすさ（はじく強さへの掛け算と足し算） spill=はみ出しの幅（なければ共通の値）
export const VESSELS = [
  new Vessel({ id: 'dish', kind: 'disc', craze: .16, top: dish, th: .045, under: [[.99, .165, .99], [.9, .13, .9], [.62, .02, .62], [.6, 0, .6]], outer: 0,
    glaze: [[.150, .205, .178], [.265, .325, .270]], pat: [0, 0, 0, 0], patC: [0, 0, 0], pitch: 62, calm: 55, light: [-1.7, 2.1, -1.5], strip: [-.62, .62, -.48], len: [1.6, 3.7], power: [.62, 0], shelf: { pitch: 84, size: .95 } }),
  new Vessel({ id: 'bowl', kind: 'disc', round: true, rings: 20, top: q => [.92 * Math.pow(q, .92), .15 + .66 * Math.pow(q, 2.5)], th: .05, outer: 1,
    under: [[.945, .70, .97], [.89, .54, .9], [.80, .37, .8], [.66, .22, .66], [.46, .115, .46], [.38, .10, .40], [.37, 0, .39], [.32, 0, .34]],
    glaze: [[.34, .31, .25], [.47, .44, .36]], pat: [2, 20, .22, 0], patC: [.10, .16, .24], pitch: 56, calm: 46, light: [-1.8, 2.5, 1.3], strip: [-.5, .8, .25], len: [1.9, 4.2], power: [.68, 0], shelf: { pitch: 30, size: 1.12 } }),
  new Vessel({ id: 'cup', kind: 'tube', wide: true, round: true, line: [[.50, 1.25], [.525, 1.0], [.54, .7], [.52, .38], [.46, .16], [.38, .06]], th: .045,
    glaze: [[.30, .20, .125], [.42, .305, .20]], pat: [1, .13, .035, .24], patC: [.17, .095, .055], pitch: 20, calm: 20, light: [-2.0, 2.0, 2.3], strip: [-.62, .30, .72], len: [1.9, 4.3], power: [1, 0], shelf: { pitch: 13, size: 1.25 } }),
  new Vessel({ id: 'flask', kind: 'tube', craze: .10, round: true, rings: 36, line: [[.215, 1.66], [.165, 1.56], [.135, 1.40], [.165, 1.22], [.33, 1.02], [.50, .74], [.53, .48], [.46, .20], [.38, .06]], th: .035,
    glaze: [[.33, .335, .32], [.47, .47, .44]], pat: [1, .50, .012, .535], patC: [.10, .17, .27], pitch: 14, calm: 14, light: [-2.0, 2.2, 2.3], strip: [-.62, .30, .72], len: [1.9, 4.0], power: [1, 0], spill: .030, shelf: { pitch: 9, size: 1.15 } }),
  new Vessel({ id: 'platter', kind: 'disc', rings: 18, top: q => { const k = clamp((q - .62) / .38, 0, 1); return [1.25 * q, .07 + .15 * k * k * (3 - 2 * k)]; }, th: .05, under: [[1.24, .165, .99], [1.1, .12, .88], [.8, .02, .64], [.78, 0, .62]], outer: 0,
    glaze: [[.085, .145, .225], [.165, .245, .345]], pat: [1, .60, .010, .66], patC: [.50, .52, .50], pitch: 64, calm: 57, light: [-2.0, 2.5, -1.8], strip: [-.62, .62, -.48], len: [3.4, 5.4], power: [.55, .45], shelf: { pitch: 84, size: .94 } }),
  new Vessel({ id: 'teabowl', kind: 'tube', wide: true, round: true, line: [[.645, .90], [.66, .72], [.66, .48], [.625, .26], [.55, .12], [.48, .06]], th: .055,
    glaze: [[.028, .078, .045], [.085, .150, .072]], pat: [0, 0, 0, 0], patC: [0, 0, 0], pitch: 24, calm: 24, light: [-2.0, 2.0, 2.3], strip: [-.62, .30, .72], len: [1.6, 4.0], power: [1, 0], shelf: { pitch: 16, size: 1.15 } }),
  new Vessel({ id: 'soba', kind: 'tube', wide: true, round: true, line: [[.56, 1.02], [.525, .76], [.48, .46], [.435, .18], [.42, .06]], th: .04,
    glaze: [[.43, .45, .45], [.56, .58, .57]], pat: [2, 18, .30, 0], patC: [.055, .100, .235], pitch: 20, calm: 20, light: [-2.0, 2.0, 2.3], strip: [-.62, .30, .72], len: [1.6, 4.0], power: [1, 0], shelf: { pitch: 13, size: 1.1 } }),
  new Vessel({ id: 'vase', kind: 'tube', round: true, rings: 36, line: [[.23, 1.72], [.18, 1.63], [.24, 1.52], [.46, 1.36], [.56, 1.14], [.53, .86], [.42, .50], [.35, .22], [.36, .06]], th: .035,
    glaze: [[.045, .170, .200], [.120, .310, .330]], pat: [0, 0, 0, 0], patC: [0, 0, 0], craze: .10, pitch: 14, calm: 14, light: [-2.0, 2.2, 2.3], strip: [-.62, .30, .72], len: [1.9, 4.2], power: [1, 0], spill: .030, shelf: { pitch: 9, size: 1.2 } }),
  new Vessel({ id: 'jar', kind: 'tube', round: true, rings: 32, line: [[.36, 1.30], [.33, 1.21], [.44, 1.12], [.64, .93], [.70, .68], [.62, .38], [.46, .16], [.38, .06]], th: .045,
    glaze: [[.36, .215, .170], [.52, .350, .285]], pat: [0, 0, 0, 0], patC: [0, 0, 0], craze: .12, pitch: 16, calm: 16, light: [-2.0, 2.2, 2.3], strip: [-.62, .30, .72], len: [1.9, 4.6], power: [1, 0], spill: .035, shelf: { pitch: 10, size: 1.25 } }),
  new Vessel({ id: 'basin', kind: 'disc', round: true, rings: 20, top: q => [1.14 * q, .13 + .42 * Math.pow(q, 2.6)], th: .055, outer: 1,
    under: [[1.165, .45, .97], [1.06, .32, .9], [.90, .21, .8], [.70, .13, .66], [.56, .095, .5], [.54, 0, .45], [.48, 0, .4]],
    glaze: [[.070, .034, .050], [.155, .082, .100]], pat: [1, .70, .012, .75], patC: [.46, .40, .36], pitch: 58, calm: 48, light: [-1.8, 2.5, 1.3], strip: [-.5, .8, .25], len: [2.4, 4.8], power: [.68, 0], shelf: { pitch: 34, size: 1.0 } }),
];
export const byId = id => VESSELS.find(v => v.id === id) || VESSELS[0];

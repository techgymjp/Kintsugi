// 器の表面の漆・粉・金の状態と、できばえの計算。描画には依存しない。
// 距離はすべて、器の表面の3D位置で測る（どの形の器でも同じ計算で済む）。
import { CFG } from './config.js?v=bcbd1811';
import { PN, VESSELS } from './vessels.js?v=bcbd1811';
import { sample } from './cracks.js?v=bcbd1811';
export const TMAX = 40;
const SDK = 127 / 0.06, CD = .06;             // 輪郭までの距離、ひびまでの距離を1バイトに収める幅
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, TAU = Math.PI * 2;
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
export const d3 = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

export class Piece {
  constructor() { this.set(VESSELS[0], sample()); }
  /** 器とひびを入れ替えて、新しくする */
  set(v, g) {
    const n = v.W * v.H;
    if (this.v !== v) { this.lac = new Uint8Array(n * 4); this.cdist = new Uint8Array(n); this.pmap = new Uint8Array(n); this.pow = new Uint8Array(PN * PN); }
    this.v = v; this.crack = g; this.samples = []; this.segs = [];
    for (const l of g.lines) for (let i = 1; i < l.length; i++) {
      const A = l[i - 1], B = l[i], p = v.pos(...A), q = v.pos(...B), k = Math.max(1, Math.round(d3(p, q) / .01)); this.segs.push([A, B, p, q]);
      for (let j = 0; j < k; j++) { const a = A[0] + (B[0] - A[0]) * j / k, b = A[1] + (B[1] - A[1]) * j / k; this.samples.push({ a, b, p: v.pos(a, b) }); }
    }
    this.crackMap(); this.pieceMap(); this.crackDirty = true; this.clear();
  }
  clear() {
    this.lac.fill(0); this.pow.fill(0); this.painted = []; this.hit = new Uint8Array(this.samples.length); this.hits = 0;
    this.strokes = 0; this.dirty = [0, 0, this.v.W - 1, this.v.H - 1]; this.powDirty = true;
  }
  /** 表面の点 (a,b) から実寸 r 以内にありうる画素を順に調べる。f(番号, x, y) */
  near(a, b, r, f, W = this.v.W, H = this.v.H) {
    const v = this.v, kx = W / v.W, ky = H / v.H, [cx, cy] = v.px(a, b), [wx, wy] = v.win(b, r), X = (cx + .5) * kx - .5, Y = (cy + .5) * ky - .5, hx = wx * kx + 1, hy = wy * ky + 1;
    const x0 = Math.floor(X - hx), x1 = Math.min(Math.ceil(X + hx), x0 + W - 1), y0 = Math.max(0, Math.floor(Y - hy)), y1 = Math.min(H - 1, Math.ceil(Y + hy)); let wrapd = false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let q = x; if (x < 0 || x >= W) { if (!v.wrap) continue; q = (x + W) % W; wrapd = true; } f(y * W + q, q, y); }
    return [wrapd ? 0 : Math.max(0, x0), y0, wrapd ? W - 1 : Math.min(W - 1, x1), y1];
  }
  mark(m) { const d = this.dirty; if (!d) this.dirty = [...m]; else { d[0] = Math.min(d[0], m[0]); d[1] = Math.min(d[1], m[1]); d[2] = Math.max(d[2], m[2]); d[3] = Math.max(d[3], m[3]); } }
  crackMap() {
    const c = this.cdist.fill(255), P = this.v.P;
    for (const [A, B, p, q] of this.segs) {
      const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], L2 = dx * dx + dy * dy + dz * dz || 1e-9;
      this.near((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, CD + Math.sqrt(L2) / 2, k => {
        const x = P[k * 3] - p[0], y = P[k * 3 + 1] - p[1], z = P[k * 3 + 2] - p[2], t = clamp((x * dx + y * dy + z * dz) / L2, 0, 1), ex = x - dx * t, ey = y - dy * t, ez = z - dz * t, d = Math.sqrt(ex * ex + ey * ey + ez * ez) / CD * 255;
        if (d < c[k]) c[k] = d;
      });
    }
  }
  // ひびで区切られた破片に番号を付ける（1から）。割れて散る動きに使う
  pieceMap() {
    const v = this.v, F = v.W, P = v.P, W = F / 2, H = v.H / 2, n = W * H, a = new Uint8Array(n), D = this.cdist, dist = new Uint8Array(n), wall = .009 / CD * 255, q = new Int32Array(n), out = []; let id = 0; // 縦横半分の細かさで分けて、最後に広げる（遅い端末で、割る瞬間に止まらないように）
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = (y * F + x) * 2; dist[y * W + x] = Math.min(D[k], D[k + 1], D[k + F], D[k + F + 1]); }
    const open = k => { if (dist[k] < wall) return false; if (v.wrap) return true; const [x, y] = v.ab(k % W, k / W | 0, W, H); return x * x + y * y < .99; };
    const around = (k, f) => { const x = k % W; if (x) f(k - 1); else if (v.wrap) f(k + W - 1); if (x < W - 1) f(k + 1); else if (v.wrap) f(k - W + 1); if (k >= W) f(k - W); if (k < n - W) f(k + W); };
    for (let k0 = 0; k0 < n; k0 += 3) {
      if (a[k0] || !open(k0)) continue; let h = 0, m = 0, sx = 0, sy = 0, sz = 0; id++; q[m++] = k0; a[k0] = id;
      while (h < m) { const k = q[h++]; const f = ((k / W | 0) * F + k % W) * 6; sx += P[f]; sy += P[f + 1]; sz += P[f + 2]; around(k, j => { if (!a[j] && open(j)) { a[j] = id; q[m++] = j; } }); }
      if (m < n * .006) { for (let i = 0; i < m; i++) a[q[i]] = 255; id--; } else out.push({ id, c: [sx / m, sy / m, sz / m], size: m / n }); // 小さすぎる所は隣に混ぜる
    }
    let m = 0; for (let k = 0; k < n; k++) { if (a[k] === 255) a[k] = 0; if (a[k]) q[m++] = k; }
    for (let h = 0; h < m; h++) { const k = q[h]; around(k, j => { if (!a[j]) { a[j] = a[k]; q[m++] = j; } }); }
    for (let y = 0; y < v.H; y++) for (let x = 0; x < F; x++) this.pmap[y * F + x] = a[(y >> 1) * W + (x >> 1)];
    this.pieces = out;
  }
  idAt(a, b) { const [x, y] = this.v.px(a, b); return this.pmap[clamp(Math.round(y), 0, this.v.H - 1) * this.v.W + clamp(Math.round(x), 0, this.v.W - 1)]; }
  /** いちばん近いひびまでの距離と、その場所 */
  nearest(p, a, b) {
    let best = 9, A = a, B = b;
    for (const [s, e, u, w] of this.segs) {
      const dx = w[0] - u[0], dy = w[1] - u[1], dz = w[2] - u[2], t = clamp(((p[0] - u[0]) * dx + (p[1] - u[1]) * dy + (p[2] - u[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1e-9), 0, 1), d = Math.hypot(p[0] - u[0] - dx * t, p[1] - u[1] - dy * t, p[2] - u[2] - dz * t);
      if (d < best) { best = d; A = s[0] + (e[0] - s[0]) * t; B = s[1] + (e[1] - s[1]) * t; }
    }
    if (this.v.wrap) A += Math.round((a - A) / TAU) * TAU;
    return [best, A, B];
  }
  /** 漆をひと押し置く。r=半幅 th=厚さ0..1 t=経過秒 */
  stamp(a, b, r, th, t) {
    const L = this.lac, P = this.v.P, [px, py, pz] = this.v.pos(a, b), T = Math.round(clamp(t / TMAX, 0, 1) * 255), B = Math.round(th * 255);
    this.mark(this.near(a, b, r + .016, i => {
      const d = Math.hypot(P[i * 3] - px, P[i * 3 + 1] - py, P[i * 3 + 2] - pz), v = clamp(Math.round(128 + (r - d) * SDK), 0, 255), k = i * 4; if (v < 96) return;
      const old = L[k]; if (old < 96) this.painted.push(k);
      if (old < 128) { if (v > old) { L[k + 1] = T; L[k + 2] = Math.max(L[k + 2], B); } }
      else if (v >= 128) L[k + 2] = Math.max(L[k + 2], T - L[k + 1] > 6 ? Math.min(255, B + 90) : B); // 重ね塗り：乾く時刻は変わらず、厚くなるだけ
      if (v > old) L[k] = v;
    }));
    const tol = CFG.TRACE_TOL + r * .5;
    for (let i = 0; i < this.samples.length; i++) if (!this.hit[i]) { const s = this.samples[i].p; if (Math.abs(s[1] - py) < tol && Math.hypot(s[0] - px, s[1] - py, s[2] - pz) < tol) { this.hit[i] = 1; this.hits++; } }
  }
  /** その場所が、少し前に塗った漆の上か（描き直しの判定） */
  painted_before(a, b, t) { const [x, y] = this.v.px(a, b), X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= this.v.W || Y >= this.v.H) return false; const k = (Y * this.v.W + X) * 4; return this.lac[k] >= 128 && t - this.lac[k + 1] / 255 * TMAX > 1; }
  get traced() { return this.hits / this.samples.length; }
  /** 粉をひと振り。p=3D位置（器の向き）。ぬれている漆にだけ金が付く */
  dust(p, t, amt) {
    const A = this.pow, Q = this.v.Q, R = this.v.round ? CFG.DUST_R_ROUND : CFG.DUST_R, ky = this.v.wrap ? .6 : 1;
    for (let k = 0; k < A.length; k++) { const d = Math.hypot(Q[k * 3] - p[0], (Q[k * 3 + 1] - p[1]) * ky, Q[k * 3 + 2] - p[2]) / R; if (d < 1) A[k] = Math.min(255, A[k] + (1 - d * d) * amt * 255); }
    this.powDirty = true; this.stick(t);
  }
  stick(t, all) {
    const L = this.lac, { W, H } = this.v, sx = PN / W, sy = PN / H; let ch = false;
    for (const k of this.painted) {
      const i = k >> 2; if (!all && this.pow[((i / W | 0) * sy | 0) * PN + ((i % W) * sx | 0)] < 60) continue;
      const g = 255 * (1 - smooth(CFG.STICK_FADE, 1, (t - L[k + 1] / 255 * TMAX) / CFG.DRY)); if (g > L[k + 3]) { L[k + 3] = g; ch = true; }
    }
    if (ch) this.mark([0, 0, W - 1, H - 1]);
  }
  coverage() {
    let n = 0, c = 0;
    for (let y = 1; y < PN; y += 3) for (let x = 1; x < PN; x += 3) { if (!this.v.wrap) { const [a, b] = this.v.ab(x, y, PN, PN); if (a * a + b * b > .94) continue; } n++; if (this.pow[y * PN + x] > 165) c++; }
    return c / n;
  }
  /** 残りをならして、器全体を覆う */
  settle(k) { for (let i = 0; i < this.pow.length; i++) this.pow[i] += (255 - this.pow[i]) * k; this.powDirty = true; }

  score() {
    const L = this.lac, P = this.v.P, tol = CFG.TRACE_TOL, spill = this.v.spill || CFG.SPILL_TOL; let gold = 0, dullN = 0;
    for (const s of this.samples) {
      let near = tol, best = 0, bd = 0; const [x, y, z] = s.p;
      this.near(s.a, s.b, tol, i => { const k = i * 4; if (L[k] < 128) return; const d = Math.hypot(P[i * 3] - x, P[i * 3 + 1] - y, P[i * 3 + 2] - z); if (d < near) { near = d; best = L[k + 3] / 255; bd = smooth(CFG.DULL_FROM, CFG.DULL_TO, L[k + 2] / 255); } });
      gold += best * (1 - .5 * bd); dullN += bd;
    }
    let tot = 0, sp = 0; for (const k of this.painted) if (L[k] >= 128) { tot++; if (this.cdist[k >> 2] * CD / 255 > spill) sp++; }
    const n = this.samples.length;
    return { v: this.v.id, strokes: this.strokes, min: this.crack.min, gold: Math.round(gold / n * 100), spill: Math.round(tot ? sp / tot * 100 : 0), dull: dullN / n, traced: this.traced };
  }
  /** 金の線がいちばん多い向き（角度） */
  facing() { const L = this.lac, P = this.v.P; let x = 0, z = 0; for (let j = 0; j < this.painted.length; j += 5) { const k = this.painted[j], i = k >> 2; if (L[k + 3] > 60) { x += P[i * 3]; z += P[i * 3 + 2]; } } return Math.atan2(z, x); }
  /** 直し終えた器にする（題名の画面用） */
  demo() {
    this.set(VESSELS[0], sample());
    for (const l of this.crack.lines) for (let i = 1; i < l.length; i++) for (let j = 0; j < 8; j++) { const q = j / 8; this.stamp(l[i - 1][0] + (l[i][0] - l[i - 1][0]) * q, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * q, .018 + .004 * Math.sin(i * .7), .4, 0); }
    for (const k of this.painted) this.lac[k + 3] = 255;
  }
}

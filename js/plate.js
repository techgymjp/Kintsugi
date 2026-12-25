// 皿の上の漆・粉・金の状態と、できばえの計算。描画には依存しない。
import { CFG } from './config.js';
import { sample } from './cracks.js';
export const N = 512, PN = 128, EXT = 1.06, TMAX = 40;
const SDK = 127 / 0.06;                       // 輪郭までの距離を1バイトに収める倍率
const u2p = (v, n) => (v / EXT * .5 + .5) * n;
const p2u = (p, n) => ((p + .5) / n * 2 - 1) * EXT;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

export function height(r) { const k = clamp((r - .5) / .5, 0, 1); return .06 + .17 * k * k * (1.5 - .5 * k); }

// いまの皿のひび。setCracks で入れ替わる
export let LINES = [], SAMPLES = [], CRACK = null;
export function setCracks(g) {
  CRACK = g; LINES = g.lines; SAMPLES = [];   // SAMPLES はひびに沿った点（なぞれたかの判定に使う）
  LINES.forEach(l => {
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], [bx, by] = l[i], d = Math.hypot(bx - ax, by - ay), k = Math.max(1, Math.round(d / .01));
      for (let j = 0; j < k; j++) SAMPLES.push([ax + (bx - ax) * j / k, ay + (by - ay) * j / k]);
    }
  });
}

export function nearestOnCrack(x, z) {
  let best = 9, bx = x, bz = z;
  for (const l of LINES) for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1], dx = l[i][0] - ax, dy = l[i][1] - ay;
    const t = clamp(((x - ax) * dx + (z - ay) * dy) / (dx * dx + dy * dy), 0, 1);
    const qx = ax + dx * t, qz = ay + dy * t, d = Math.hypot(x - qx, z - qz);
    if (d < best) { best = d; bx = qx; bz = qz; }
  }
  return [best, bx, bz];
}

// ひびまでの距離の画像
export function crackMap() {
  const a = new Uint8Array(N * N).fill(255), W = .15;
  for (const l of LINES) for (let i = 1; i < l.length; i++) {
    const [ax, ay] = l[i - 1], dx = l[i][0] - ax, dy = l[i][1] - ay, L2 = dx * dx + dy * dy || 1e-9;
    const x0 = Math.max(0, u2p(Math.min(ax, ax + dx) - W, N) | 0), x1 = Math.min(N - 1, u2p(Math.max(ax, ax + dx) + W, N) | 0);
    const y0 = Math.max(0, u2p(Math.min(ay, ay + dy) - W, N) | 0), y1 = Math.min(N - 1, u2p(Math.max(ay, ay + dy) + W, N) | 0);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = p2u(x, N) - ax, py = p2u(y, N) - ay, t = clamp((px * dx + py * dy) / L2, 0, 1), ex = px - dx * t, ey = py - dy * t;
      const d = Math.sqrt(ex * ex + ey * ey) / W * 255, k = y * N + x; if (d < a[k]) a[k] = d;
    }
  }
  return a;
}
// ひびで区切られた破片に番号を付ける（1から）。割れて散る動きに使う
function pieceMap(dist) {
  const a = new Uint8Array(N * N), wall = .009 / .15 * 255, q = new Int32Array(N * N), pieces = []; let id = 0;
  const inside = k => { const x = p2u(k % N, N), y = p2u(k / N | 0, N); return x * x + y * y < .99; };
  for (let k0 = 0; k0 < N * N; k0 += 7) {
    if (a[k0] || dist[k0] < wall || !inside(k0)) continue;
    let h = 0, n = 0, sx = 0, sy = 0; id++; q[n++] = k0; a[k0] = id;
    while (h < n) { const k = q[h++]; sx += k % N; sy += k / N | 0; for (const m of [k - 1, k + 1, k - N, k + N]) if (!a[m] && dist[m] >= wall && inside(m)) { a[m] = id; q[n++] = m; } }
    if (n < N * N * .006) { for (let i = 0; i < n; i++) a[q[i]] = 0; id--; if (n < 8) continue; for (let i = 0; i < n; i++) a[q[i]] = 255; } // 小さすぎる所は隣に混ぜる
    else pieces.push({ id, x: p2u(sx / n, N), z: p2u(sy / n, N), size: n / (N * N) });
  }
  let n = 0; for (let k = 0; k < N * N; k++) { if (a[k] === 255) a[k] = 0; if (a[k]) q[n++] = k; }
  for (let h = 0; h < n; h++) { const k = q[h], x = k % N; for (const m of [x ? k - 1 : -1, x < N - 1 ? k + 1 : -1, k - N, k + N]) if (m >= 0 && m < N * N && !a[m]) { a[m] = a[k]; q[n++] = m; } }
  return { map: a, pieces };
}

export class Plate {
  constructor() {
    this.lac = new Uint8Array(N * N * 4);     // R=輪郭 G=塗った時刻 B=厚さ A=金
    this.pow = new Uint8Array(PN * PN);
    this.setCracks(sample());
  }
  /** ひびを入れ替えて、皿を新しくする */
  setCracks(g) {
    setCracks(g); this.cdist = crackMap(); const p = pieceMap(this.cdist); this.pmap = p.map; this.pieces = p.pieces; this.crackDirty = true; this.clear();
  }
  clear() {
    this.lac.fill(0); this.pow.fill(0); this.painted = []; this.hit = new Uint8Array(SAMPLES.length); this.hits = 0;
    this.strokes = 0; this.dirty = [0, 0, N - 1, N - 1]; this.powDirty = true;
  }
  mark(x0, y0, x1, y1) {
    const d = this.dirty; if (!d) this.dirty = [x0, y0, x1, y1];
    else { d[0] = Math.min(d[0], x0); d[1] = Math.min(d[1], y0); d[2] = Math.max(d[2], x1); d[3] = Math.max(d[3], y1); }
  }
  /** 漆をひと押し置く。r=半幅 th=厚さ0..1 t=経過秒 */
  stamp(x, z, r, th, t) {
    const a = this.lac, pad = 5, rp = r / EXT * .5 * N + pad, cx = u2p(x, N) - .5, cy = u2p(z, N) - .5;
    const x0 = Math.max(0, Math.floor(cx - rp)), x1 = Math.min(N - 1, Math.ceil(cx + rp));
    const y0 = Math.max(0, Math.floor(cy - rp)), y1 = Math.min(N - 1, Math.ceil(cy + rp));
    if (x1 < x0 || y1 < y0) return;
    const T = Math.round(clamp(t / TMAX, 0, 1) * 255), B = Math.round(th * 255), px = EXT * 2 / N;
    for (let y = y0; y <= y1; y++) for (let xx = x0; xx <= x1; xx++) {
      const d = Math.hypot(xx - cx, y - cy) * px, v = clamp(Math.round(128 + (r - d) * SDK), 0, 255), k = (y * N + xx) * 4;
      if (v < 100) continue;
      const old = a[k];
      if (old < 100) this.painted.push(k);
      if (old < 128) { if (v > old) { a[k + 1] = T; a[k + 2] = Math.max(a[k + 2], B); } }
      else if (v >= 128) {
        // 重ね塗り：乾く時刻は変わらず、厚くなるだけ
        a[k + 2] = Math.max(a[k + 2], T - a[k + 1] > 6 ? Math.min(255, B + 90) : B);
      }
      if (v > old) a[k] = v;
    }
    this.mark(x0, y0, x1, y1);
    const tol = CFG.TRACE_TOL + r * .5;
    for (let i = 0; i < SAMPLES.length; i++) if (!this.hit[i]) {
      const s = SAMPLES[i]; if (Math.abs(s[0] - x) < tol && Math.hypot(s[0] - x, s[1] - z) < tol) { this.hit[i] = 1; this.hits++; }
    }
  }
  /** その場所が、少し前に塗った漆の上か（描き直しの判定） */
  painted_before(x, z, t) { const X = Math.round(u2p(x, N) - .5), Y = Math.round(u2p(z, N) - .5); if (X < 0 || Y < 0 || X >= N || Y >= N) return false; const k = (Y * N + X) * 4; return this.lac[k] >= 128 && t - this.lac[k + 1] / 255 * TMAX > 1; }
  get traced() { return this.hits / SAMPLES.length; }
  /** 粉をひと振り。ぬれている漆にだけ金が付く */
  dust(x, z, t, R = CFG.DUST_R, amt = CFG.DUST_AMOUNT) {
    const a = this.pow, rp = R / EXT * .5 * PN, cx = u2p(x, PN) - .5, cy = u2p(z, PN) - .5;
    for (let y = Math.max(0, cy - rp | 0); y <= Math.min(PN - 1, cy + rp); y++)
      for (let xx = Math.max(0, cx - rp | 0); xx <= Math.min(PN - 1, cx + rp); xx++) {
        const d = Math.hypot(xx - cx, y - cy) / rp; if (d >= 1) continue;
        const k = y * PN + xx; a[k] = Math.min(255, a[k] + (1 - d * d) * amt * 255);
      }
    this.powDirty = true; this.stick(t);
  }
  stick(t, all) {
    const a = this.lac; let ch = false;
    for (const k of this.painted) {
      const i = k >> 2, x = i % N, y = i / N | 0;
      if (!all && this.pow[(y >> 2) * PN + (x >> 2)] < 60) continue;
      const g = 255 * (1 - smooth(CFG.STICK_FADE, 1, (t - a[k + 1] / 255 * TMAX) / CFG.DRY));
      if (g > a[k + 3]) { a[k + 3] = g; ch = true; }
    }
    if (ch) this.mark(0, 0, N - 1, N - 1);
  }
  coverage() {
    let n = 0, c = 0;
    for (let y = 1; y < PN; y += 3) for (let x = 1; x < PN; x += 3) {
      if (Math.hypot(p2u(x, PN), p2u(y, PN)) > .97) continue;
      n++; if (this.pow[y * PN + x] > 165) c++;
    }
    return c / n;
  }
  /** 残りをならして、皿全体を覆う */
  settle(k) { for (let i = 0; i < this.pow.length; i++) this.pow[i] += (255 - this.pow[i]) * k; this.powDirty = true; }

  score() {
    const a = this.lac, px = EXT * 2 / N; let gold = 0, dullN = 0;
    const R = Math.ceil(CFG.TRACE_TOL / px);
    for (const [x, z] of SAMPLES) {
      const cx = Math.round(u2p(x, N) - .5), cy = Math.round(u2p(z, N) - .5); let best = 0, bd = 0, near = 1e9;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
        const xx = cx + i, y = cy + j, d = i * i + j * j; if (xx < 0 || y < 0 || xx >= N || y >= N || d > R * R || d >= near) continue;
        const k = (y * N + xx) * 4; if (a[k] < 128) continue;
        near = d; best = a[k + 3] / 255; bd = smooth(CFG.DULL_FROM, CFG.DULL_TO, a[k + 2] / 255);
      }
      gold += best * (1 - .5 * bd); dullN += bd;
    }
    let tot = 0, sp = 0;
    for (const k of this.painted) if (a[k] >= 128) { tot++; if (this.cdist[k >> 2] * .15 / 255 > CFG.SPILL_TOL) sp++; }
    const n = SAMPLES.length;
    return { strokes: this.strokes, min: CRACK.min, gold: Math.round(gold / n * 100), spill: Math.round(tot ? sp / tot * 100 : 0), dull: dullN / n, traced: this.traced };
  }
  /** 題名の画面で見せる、直し終えた皿 */
  demo() {
    this.setCracks(sample());
    LINES.forEach(l => { for (let i = 1; i < l.length; i++) for (let j = 0; j < 8; j++) {
      const q = j / 8; this.stamp(l[i - 1][0] + (l[i][0] - l[i - 1][0]) * q, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * q, .019 + .004 * Math.sin(i * .7), .4, 0);
    } });
    for (const k of this.painted) this.lac[k + 3] = 255;
  }
}

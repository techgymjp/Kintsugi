// 描画（WebGL2 を直接使う。外部ライブラリなし）
import { CFG } from './config.js?v=66c9450f';
import * as S from './shaders.js?v=66c9450f';
import { TMAX } from './plate.js?v=66c9450f';
import { PN } from './vessels.js?v=66c9450f';

const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mul = (A, B) => { const M = new Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let q = 0; q < 4; q++) s += A[q * 4 + j] * B[i * 4 + q]; M[i * 4 + j] = s; } return M; };
export const turnM = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1]; };
export const turn = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * p[0] - s * p[2], p[1], s * p[0] + c * p[2]]; };
/** 点 c のまわりに、軸 (ax,0,az) で a、縦軸で b だけ回し、t だけ動かす行列 */
export function pose(c, ax, az, a, b, t) {
  const l = Math.hypot(ax, az) || 1, x = ax / l, z = az / l, C = Math.cos(a), S = Math.sin(a), k = 1 - C, cb = Math.cos(b), sb = Math.sin(b);
  const col = (u, v, w) => [u * (C + x * x * k) + v * (-z * S) + w * x * z * k, u * z * S + v * C - w * x * S, u * x * z * k + v * x * S + w * (C + z * z * k)];
  const X = col(cb, 0, -sb), Y = col(0, 1, 0), Z = col(sb, 0, cb), o = [0, 1, 2].map(i => c[i] + t[i] - X[i] * c[0] - Y[i] * c[1] - Z[i] * c[2]);
  return [...X, 0, ...Y, 0, ...Z, 0, ...o, 1];
}
const FOV = Math.tan(15 * Math.PI / 180);

function noiseTex() { // 継ぎ目のない模様。R,B=なめらか G=粒 A=貫入（細かいひび模様）
  const n = 256, o = new Uint8Array(n * n * 4); let s = 12345;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const layer = () => {
    const f = new Float32Array(n * n); let amp = .5;
    for (let c = 4; c <= 64; c *= 2, amp *= .55) {
      const g = Float32Array.from({ length: c * c }, rnd), st = n / c;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = x / st | 0, j = y / st | 0; let u = x / st - i, v = y / st - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = g[j * c + i], b = g[j * c + (i + 1) % c], d = g[(j + 1) % c * c + i], e = g[(j + 1) % c * c + (i + 1) % c];
        f[y * n + x] += amp * (a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v);
      }
    }
    let lo = 9, hi = -9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return f.map(v => (v - lo) / (hi - lo) * 255);
  };
  const a = layer(), b = layer(), cel = 9, cs = n / cel, pt = Array.from({ length: cel * cel }, () => [rnd(), rnd()]), net = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let d1 = 9, d2 = 9; const X = x / cs, Y = y / cs, i = X | 0, j = Y | 0;
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = pt[(j + v + cel) % cel * cel + (i + u + cel) % cel], d = Math.hypot(i + u + q[0] - X, j + v + q[1] - Y); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    net[y * n + x] = Math.max(0, 1 - (d2 - d1) / .05) * 255;
  }
  for (let i = 0; i < n * n; i++) { o[i * 4] = a[i]; o[i * 4 + 1] = rnd() * 255; o[i * 4 + 2] = b[i]; o[i * 4 + 3] = net[i]; }
  return o;
}

export class Renderer {
  constructor(canvas, piece, mobile, level = 0) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.c = canvas; this.piece = piece; this.mobile = mobile;
    this.progs = {}; this.max = mobile ? CFG.PARTICLES_MOBILE : CFG.PARTICLES_PC; this.level = -1;
    this.prog = { wall: this.program(S.wallVS, S.wallFS), tool: this.program(S.toolVS, S.toolFS), part: this.program(S.partVS, S.partFS) };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.tNoise = this.tex(gl.RGBA8, gl.RGBA, 256, 256, noiseTex(), 'rep');
    this.meshes = {};
    this.mTable = this.mesh({ p: [-7, 0, -7, 7, 0, -7, 7, 0, 7, -7, 0, 7], i: [0, 2, 1, 0, 3, 2] });
    const dark = [.012, .009, .008, 0], bam = [.40, .235, .10, .25], red = [.20, .022, .014, .8];
    this.mBrush = this.mesh(this.lathe([[0, 0, dark], [.009, .025, dark], [.018, .07, dark], [.0225, .115, dark], [.021, .14, dark], [.026, .141, red], [.027, .20, red], [.024, .201, bam], [.026, .5, bam], [.0275, .505, bam], [.026, .51, bam], [.027, .9, bam], [.0285, .905, bam], [.026, .91, bam], [.022, 1.42, bam], [.015, 1.45, red], [0, 1.46, red]]));
    const hair = [.40, .32, .235, 0], hair2 = [.60, .49, .35, 0];
    this.mDuster = this.mesh(this.lathe([[0, 0, hair2], [.10, .008, hair2], [.165, .04, hair2], [.19, .10, hair2], [.18, .2, hair], [.13, .32, hair], [.085, .41, hair], [.075, .43, hair], [.085, .431, red], [.088, .47, red], [.085, .52, red], [.05, .53, bam], [.046, .85, bam], [.045, 1.2, bam], [.03, 1.28, red], [0, 1.29, red]], 24));
    this.pd = new Float32Array(this.max * 8); this.vp = gl.createVertexArray(); this.vb = gl.createBuffer();
    gl.bindVertexArray(this.vp); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.pd.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null);
    this.cam = { yaw: 0, pitch: 60, zoom: 1, sx: 0, sy: 0, shake: 0 };
    this.light = [-1.7, 2.1, -1.5]; this.amb = .5; this.dim = 1; this.crackT = 1; this.now = 0; this.rot = 0;
    this.blow = [1, 0, 0, 0]; this.front = -9; this.tool = null; this.shadow = 1;
    this.parts = null; // 器の置き方。null=そのまま、配列=[{id, m}]（id 0 は器全体）
    this.setLevel(level); this.camera(this.c.width, this.c.height);
  }
  /** 画質の段。0=いちばん細かい */
  setLevel(n) {
    this.level = n; const q = CFG.QUALITY[n], k = q.lite ? 'lite' : 'full', L = q.lite ? '\n#define LITE\n' : '', f = s => s.replace('\n', '\n' + L);
    this.progs[k] ||= { pot: this.program(S.potVS, f(S.potFS)), table: this.program(S.tableVS, f(S.tableFS)) }; Object.assign(this.prog, this.progs[k]);
    const cap = Math.min(devicePixelRatio || 1, this.mobile ? CFG.DPR_MOBILE : CFG.DPR_PC); this.scale = Math.min(cap, Math.max(CFG.DPR_MIN, cap * q.dpr)); this.resize();
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [ty, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p); const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  tex(fi, f, w, h, data, mode, wrap) {
    const gl = this.gl, t = gl.createTexture(), rep = mode === 'rep'; gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, fi, w, h, 0, f, gl.UNSIGNED_BYTE, data); const P = (k, v) => gl.texParameteri(gl.TEXTURE_2D, k, v), near = mode === 'near';
    P(gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR); P(gl.TEXTURE_MIN_FILTER, rep ? gl.LINEAR_MIPMAP_LINEAR : near ? gl.NEAREST : gl.LINEAR);
    P(gl.TEXTURE_WRAP_S, rep || wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, rep ? gl.REPEAT : gl.CLAMP_TO_EDGE); if (rep) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  mesh(g) {
    const gl = this.gl, v = gl.createVertexArray(), bufs = []; gl.bindVertexArray(v);
    [[g.p, 3], [g.n, 3], [g.c, g.cn || 4], [g.e, 2]].forEach(([d, k], i) => { if (!d) return; const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 0, 0); });
    const ib = gl.createBuffer(); bufs.push(ib); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i), gl.STATIC_DRAW); gl.bindVertexArray(null); return { v, n: g.i.length, bufs };
  }
  lathe(prof, seg = 12) {
    const p = [], n = [], c = [], idx = [];
    prof.forEach((q, j) => { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)], nr = b[1] - a[1], ny = -(b[0] - a[0]), l = Math.hypot(nr, ny) || 1; for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2; p.push(Math.cos(t) * q[0], q[1], Math.sin(t) * q[0]); n.push(Math.cos(t) * nr / l, ny / l, Math.sin(t) * nr / l); c.push(...q[2]); } });
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    return { p, n, c, i: idx };
  }
  /** 割れ口の壁。ひびに沿って、表面から厚みの分だけ内側へ板を立てる。破片の番号ごとに分ける */
  walls() {
    const { v } = this.piece, by = {}, gl = this.gl; if (this.mWall) for (const m of Object.values(this.mWall)) { m.bufs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(m.v); }
    const down = p => { if (!v.wrap && !v.round) return [p[0], p[1] - v.th * .9, p[2]]; const r = Math.hypot(p[0], p[2]) || 1; if (v.wrap) { const k = Math.max(.02, r - v.th) / r; return [p[0] * k, p[1], p[2] * k]; } const o = Math.min(1, r / .5), k = 1 + v.th * .95 * o / r; return [p[0] * k, p[1] - v.th * (1.1 - o * .7), p[2] * k]; };
    for (const [A, B, p, q] of this.piece.segs) {
      const da = B[0] - A[0], db = B[1] - A[1], sx = v.wrap ? .5 : 1, sy = v.wrap ? v.L : 1, l = Math.hypot(da * sx, db * sy) || 1, ma = (A[0] + B[0]) / 2, mb = (A[1] + B[1]) / 2, P = down(p), Q = down(q), n = norm(cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [P[0] - p[0], P[1] - p[1], P[2] - p[2]]));
      const ids = [1, -1].map(s => this.piece.idAt(ma - db * sy / l * .022 / sx * s, mb + da * sx / l * .022 / sy * s)); if (ids[0] === ids[1]) continue;
      for (const id of ids) { const g = by[id] || (by[id] = { p: [], n: [], c: [], cn: 1, i: [] }), k = g.p.length / 3; g.p.push(...p, ...q, ...P, ...Q); for (let i = 0; i < 4; i++) g.n.push(...n); g.c.push(0, 0, 1, 1); g.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    this.mWall = {}; for (const id in by) this.mWall[id] = this.mesh(by[id]);
  }
  resize() { const w = Math.max(1, Math.round(innerWidth * this.scale)), h = Math.max(1, Math.round(innerHeight * this.scale)); if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; } }
  camera(w, h) {
    const k = this.cam, v = this.piece.v, asp = w / h, p = k.pitch * Math.PI / 180, y = k.yaw, hh = v.hw * Math.sin(p) + v.top_ / 2 * Math.cos(p) * (v.round ? 1 : 0);
    const d = Math.max((v.wrap ? 1.42 : 1.17) * v.hw / (FOV * asp), (v.wrap ? 1.12 : 1.2) * hh / (FOV * (v.wrap ? .68 : .80))) * k.zoom, dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
    const eye = [dir[0] * d + k.shake * (Math.random() - .5) * .05, dir[1] * d + v.cy, dir[2] * d + k.shake * (Math.random() - .5) * .05];
    const f = dir.map(v => -v), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
    const V = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1];
    const n = d * .2, F = d + 16, P = [1 / (FOV * asp), 0, 0, 0, 0, 1 / FOV, 0, 0, -k.sx, -k.sy, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0];
    this.C = { eye, f, r, u, asp, d, M: mul(P, V) }; this.unit = 2 * FOV * d / innerHeight; // unit=画面の1画素が実寸でいくつか
  }
  /** カメラを k に置いた時の、器の上端と下端（画面の画素） */
  span(k) {
    const keep = [this.cam, this.C, this.unit]; this.cam = { ...k, yaw: 0, shake: 0 }; this.camera(innerWidth, innerHeight); const M = this.C.M; let a = 1e9, b = -1e9; [this.cam, this.C, this.unit] = keep;
    for (const q of this.piece.v.prof) for (const z of [-q.r, q.r]) { const y = (.5 - (M[5] * q.y + M[9] * z + M[13]) / (M[7] * q.y + M[11] * z + M[15]) / 2) * innerHeight; a = Math.min(a, y); b = Math.max(b, y); }
    return [a, b];
  }
  /** 画面の点 → 光線、器の表面（器の向きの座標）、または器の中心を通る面 */
  ray(cx, cy) {
    const { eye, f, r, u } = this.C, asp = innerWidth / innerHeight, a = (cx / innerWidth * 2 - 1 - this.cam.sx) * FOV * asp, b = (1 - cy / innerHeight * 2 - this.cam.sy) * FOV;
    return [eye, [0, 1, 2].map(i => f[i] + r[i] * a + u[i] * b)];
  }
  pick(cx, cy) { const [o, d] = this.ray(cx, cy); return this.piece.v.hit(turn(o, -this.rot), turn(d, -this.rot)); }
  plane(cx, cy) { const [o, d] = this.ray(cx, cy), v = this.piece.v, { f } = this.C, n = v.round ? f : [0, 1, 0], c = [0, v.cy, 0], t = dot([c[0] - o[0], c[1] - o[1], c[2] - o[2]], n) / (dot(d, n) || 1e-6); return [0, 1, 2].map(i => o[i] + d[i] * t); }
  project(p) { const m = this.C.M, [x, y, z] = p, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * innerWidth, (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * innerHeight]; }
  upload() {
    const gl = this.gl, p = this.piece, v = p.v;
    if (this.tv !== v) { // 器が変わったら、入れ物を作り直す
      for (const t of [this.tLac, this.tCrack, this.tPiece, this.tPow]) if (t) gl.deleteTexture(t); this.tv = v;
      this.tLac = this.tex(gl.RGBA8, gl.RGBA, v.W, v.H, p.lac, '', v.wrap); this.tCrack = this.tex(gl.R8, gl.RED, v.W, v.H, p.cdist, '', v.wrap); this.tPiece = this.tex(gl.R8, gl.RED, v.W, v.H, p.pmap, 'near', v.wrap); this.tPow = this.tex(gl.R8, gl.RED, PN, PN, p.pow, '', v.wrap);
      p.dirty = null; p.powDirty = false; if (p.crackDirty) this.walls(); p.crackDirty = false;
    }
    if (p.dirty) {
      const [x0, y0, x1, y1] = p.dirty; gl.bindTexture(gl.TEXTURE_2D, this.tLac);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, v.W); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1, gl.RGBA, gl.UNSIGNED_BYTE, p.lac);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); p.dirty = null;
    }
    if (p.crackDirty) { for (const [t, d] of [[this.tCrack, p.cdist], [this.tPiece, p.pmap]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, v.W, v.H, gl.RED, gl.UNSIGNED_BYTE, d); } this.walls(); p.crackDirty = false; }
    if (p.powDirty) { gl.bindTexture(gl.TEXTURE_2D, this.tPow); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PN, PN, gl.RED, gl.UNSIGNED_BYTE, p.pow); p.powDirty = false; }
  }
  use(pr) { const gl = this.gl; gl.useProgram(pr.p); const u = pr.u; gl.uniformMatrix4fv(u.uVP, false, this.C.M); gl.uniform3fv(u.uCam, this.C.eye); gl.uniform3fv(u.uL, this.light); gl.uniform1f(u.uAmb, this.amb); if (u.uDim) gl.uniform1f(u.uDim, this.dim); if (u.uNoise) this.bind(3, this.tNoise, u.uNoise); return u; }
  bind(i, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, i); }
  pot() {
    const gl = this.gl, v = this.piece.v, u = this.use(this.prog.pot), m = this.meshes[v.id] || (this.meshes[v.id] = this.mesh(v.geo(this.mobile ? 80 : 128))), rot = turnM(this.rot);
    this.bind(0, this.tLac, u.uLac); this.bind(1, this.tCrack, u.uCrack); this.bind(2, this.tPow, u.uPow); this.bind(4, this.tPiece, u.uPieceT);
    gl.uniform4f(u.uTime, this.now, CFG.DRY, CFG.GLOSS_FADE, TMAX); gl.uniform4fv(u.uBlow, this.blow); gl.uniform1f(u.uFront, this.front); gl.uniform2f(u.uDull, CFG.DULL_FROM, CFG.DULL_TO); gl.uniform1f(u.uCrackT, this.crackT);
    gl.uniform3fv(u.uG0, v.glaze[0]); gl.uniform3fv(u.uG1, v.glaze[1]); gl.uniform4fv(u.uPat, v.pat); gl.uniform3fv(u.uPatC, v.patC); gl.uniform2f(u.uNS, v.wrap ? 2 : 1, 1); gl.uniform4f(u.uKind, v.wrap ? 0 : 1, v.craze || 0, v.wrap ? 1 : v.round ? .55 : 0, v.top_);
    const list = this.parts || [{ id: 0, m: null }];
    gl.bindVertexArray(m.v); for (const q of list) { gl.uniformMatrix4fv(u.uM, false, q.m ? mul(q.m, rot) : rot); gl.uniform1f(u.uPiece, q.id); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }
    if (list[0].id) { const w = this.use(this.prog.wall); gl.uniform3fv(w.uG1, v.glaze[1]); for (const q of list) { const k = this.mWall[q.id]; if (!k) continue; gl.uniformMatrix4fv(w.uM, false, mul(q.m, rot)); gl.bindVertexArray(k.v); gl.drawElements(gl.TRIANGLES, k.n, gl.UNSIGNED_SHORT, 0); } }
  }
  draw(nPart = 0, bg = null) {
    const gl = this.gl, w = this.c.width, h = this.c.height, v = this.piece.v;
    gl.activeTexture(gl.TEXTURE0); this.upload(); this.camera(w, h);
    gl.viewport(0, 0, w, h); gl.clearColor(...(bg || [.041, .036, .034]), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.pot(); if (bg) return;                   // 手前の器から描いて、隠れる机の計算を省く
    let u = this.use(this.prog.table); gl.uniform4fv(u.uBlow, this.blow); gl.uniform1f(u.uFront, this.front); gl.uniform1f(u.uShadow, this.shadow);
    const R = []; for (let i = 0; i < 5; i++) { const y = v.top_ * (i + .15) / 4.3; let r = 0; for (const q of v.prof) if (Math.abs(q.y - y) < v.top_ * .16) r = Math.max(r, q.r); R.push(r || v.hw * .7, y, .10 + y * .42); } gl.uniform3fv(u.uR, R);
    gl.bindVertexArray(this.mTable.v); gl.drawElements(gl.TRIANGLES, this.mTable.n, gl.UNSIGNED_SHORT, 0);
    const t = this.tool; gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (t && t.a > .02) {
      const m = t.kind === 'brush' ? this.mBrush : this.mDuster; u = this.use(this.prog.tool); const Y = norm(t.dir), X = norm(cross(Y, [0, 0, 1])), Z = cross(X, Y);
      gl.uniformMatrix4fv(u.uM, false, [...X, 0, ...Y, 0, ...Z, 0, ...t.pos, 1]); gl.uniform1f(u.uAlpha, t.a); gl.bindVertexArray(m.v); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    }
    if (nPart) {
      u = this.use(this.prog.part); gl.uniform1f(u.uPx, h / FOV * .5); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(this.vp); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pd, 0, nPart * 8); gl.drawArrays(gl.POINTS, 0, nPart); gl.depthMask(true);
    }
    gl.bindVertexArray(null);
  }
  /** 一時的に別の写し方で描いて、元に戻す */
  shoot(size, cam, set, f) {
    const c = this.c, w = c.width, h = c.height, keep = { light: this.light, amb: this.amb, dim: this.dim, tool: this.tool, rot: this.rot, parts: this.parts, blow: this.blow }, k = { ...this.cam };
    c.width = c.height = size; Object.assign(this.cam, { sx: 0, sy: 0, yaw: 0, shake: 0 }, cam); Object.assign(this, { tool: null, parts: null, blow: [1, 0, 0, 0] }, set);
    const r = f(); c.width = w; c.height = h; Object.assign(this.cam, k); Object.assign(this, keep); this.draw(0); return r;
  }
  grab() { const o = document.createElement('canvas'), c = this.c; o.width = c.width; o.height = c.height; o.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0); return o; }
  /** 机に置いた、完成した器（シェア画像用） */
  snapshot(size, rot) { const v = this.piece.v; return this.shoot(size, { pitch: v.calm, zoom: v.wrap ? .82 : .86, sy: v.wrap ? .02 : -.02 }, { rot, amb: .36, dim: .75, light: v.round ? [-1.5, 2.0, 2.0] : [-.95, 1.8, -1.3] }, () => { this.draw(0); return this.grab(); }); }
  /** 背景のない器の絵（棚用）。黒と白の背景で2回描き、差から透明さを求める */
  cutout(size, rot) {
    const v = this.piece.v;
    return this.shoot(size, { pitch: v.shelf.pitch, zoom: v.wrap ? .82 : .96 }, { rot, amb: .55, dim: .95, light: v.round ? [-1.7, 2.2, 2.2] : [-1.1, 1.9, -.5] }, () => {
      this.draw(0, [0, 0, 0]); const a = this.grab(); this.draw(0, [1, 1, 1]); const b = this.grab(), g = a.getContext('2d'), A = g.getImageData(0, 0, size, size), B = b.getContext('2d').getImageData(0, 0, size, size).data, D = A.data; let x0 = size, y0 = size, x1 = 0, y1 = 0;
      for (let i = 0; i < D.length; i += 4) { const al = 255 - (B[i + 1] - D[i + 1]); D[i + 3] = al; if (al > 0) { const k = 255 / al; D[i] *= k; D[i + 1] *= k; D[i + 2] *= k; } if (al > 20) { const x = i / 4 % size, y = i / 4 / size | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      g.putImageData(A, 0, 0); const o = document.createElement('canvas'); o.width = Math.max(1, x1 - x0 + 1); o.height = Math.max(1, y1 - y0 + 1); o.getContext('2d').drawImage(a, -x0, -y0); o.world = o.width * 2 * FOV * this.C.d / size; return o;
    });
  }
}

// 描画（WebGL2 を直接使う。外部ライブラリなし）
import { CFG } from './config.js';
import * as S from './shaders.js';
import { N, PN, EXT, TMAX, height } from './plate.js';

const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
/** 点 c のまわりに、軸 (ax,0,az) で a、縦軸で b だけ回し、t だけ動かす行列 */
export function pose(c, ax, az, a, b, t) {
  const l = Math.hypot(ax, az) || 1, x = ax / l, z = az / l, C = Math.cos(a), S = Math.sin(a), k = 1 - C, cb = Math.cos(b), sb = Math.sin(b);
  const col = (u, v, w) => [u * (C + x * x * k) + v * (-z * S) + w * x * z * k, u * z * S + v * C - w * x * S, u * x * z * k + v * x * S + w * (C + z * z * k)];
  const X = col(cb, 0, -sb), Y = col(0, 1, 0), Z = col(sb, 0, cb), o = [0, 1, 2].map(i => c[i] + t[i] - X[i] * c[0] - Y[i] * c[1] - Z[i] * c[2]);
  return [...X, 0, ...Y, 0, ...Z, 0, ...o, 1];
}
const FOV = Math.tan(15 * Math.PI / 180);

function noiseTex() { // 継ぎ目のない模様。R,B=なめらか G=粒 A=未使用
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
  const a = layer(), b = layer();
  for (let i = 0; i < n * n; i++) { o[i * 4] = a[i]; o[i * 4 + 1] = rnd() * 255; o[i * 4 + 2] = b[i]; o[i * 4 + 3] = 255; }
  return o;
}

export class Renderer {
  constructor(canvas, plate, mobile) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.c = canvas; this.plate = plate; this.mobile = mobile;
    this.scale = Math.min(devicePixelRatio || 1, mobile ? CFG.DPR_MOBILE : CFG.DPR_PC);
    this.prog = {
      plate: this.program(S.plateVS, S.plateFS), table: this.program(S.plateVS, S.tableFS),
      tool: this.program(S.toolVS, S.toolFS), part: this.program(S.partVS, S.partFS),
    };
    // テクスチャ
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.tLac = this.tex(gl.RGBA8, gl.RGBA, N, plate.lac);
    this.tCrack = this.tex(gl.R8, gl.RED, N, plate.cdist); this.tPiece = this.tex(gl.R8, gl.RED, N, plate.pmap, false, true); plate.crackDirty = false;
    this.tPow = this.tex(gl.R8, gl.RED, PN, plate.pow);
    this.tNoise = this.tex(gl.RGBA8, gl.RGBA, 256, noiseTex(), true);
    // 形
    this.mPlate = this.mesh(this.plateGeo());
    this.mTable = this.mesh({ p: [-6, 0, -6, 6, 0, -6, 6, 0, 6, -6, 0, 6], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], i: [0, 2, 1, 0, 3, 2] });
    const dark = [.012, .009, .008, .5], bam = [.34, .19, .075, .25], red = [.20, .022, .014, .6];
    this.mBrush = this.mesh(this.lathe([[0, 0, dark], [.012, .03, dark], [.021, .09, dark], [.022, .13, dark], [.026, .131, red], [.027, .20, red], [.024, .201, bam], [.027, .8, bam], [.022, 1.42, bam], [.015, 1.45, red], [0, 1.46, red]]));
    const hair = [.44, .36, .27, 0], hair2 = [.62, .50, .34, 0];
    this.mDuster = this.mesh(this.lathe([[0, 0, hair2], [.13, .015, hair2], [.19, .07, hair2], [.185, .2, hair], [.11, .36, hair], [.075, .42, hair], [.085, .421, red], [.085, .52, red], [.05, .53, bam], [.045, 1.2, bam], [.03, 1.28, red], [0, 1.29, red]], 22));
    // 粒
    this.max = mobile ? CFG.PARTICLES_MOBILE : CFG.PARTICLES_PC;
    this.pd = new Float32Array(this.max * 8); this.vp = gl.createVertexArray(); this.vb = gl.createBuffer();
    gl.bindVertexArray(this.vp); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.pd.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);
    this.cam = { yaw: 0, pitch: 60, zoom: 1, sx: 0, sy: 0, shake: 0 };
    this.light = [-1.7, 2.1, -1.5]; this.amb = .5; this.dim = 1; this.crackT = 1; this.now = 0;
    this.blow = [1, 0, -9, 0]; this.tool = null; this.shadow = 1;
    this.parts = null; // 皿の置き方。null=そのまま、配列=[{id, m}]（id 0 は皿全体）
    this.resize();
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [ty, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p); const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  tex(fi, f, n, data, rep, sharp) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, fi, n, n, 0, f, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sharp ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, rep ? gl.LINEAR_MIPMAP_LINEAR : sharp ? gl.NEAREST : gl.LINEAR);
    const w = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
    if (rep) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  mesh(g) {
    const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v);
    [[g.p, 3], [g.n, 3], [g.c, 4]].forEach(([d, k], i) => {
      if (!d) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 0, 0);
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(g.i), gl.STATIC_DRAW);
    gl.bindVertexArray(null); return { v, n: g.i.length };
  }
  plateGeo() {
    const prof = []; // [半径, 高さ]
    for (let i = 0; i <= 14; i++) { const r = i / 14 * .985; prof.push([r, height(r)]); }
    const h = height(1); prof.push([1, h - .004], [1.008, h - .018], [1, h - .034], [.9, .13], [.62, .02], [.6, 0]);
    const seg = this.mobile ? 72 : 112, p = [], n = [], idx = [], P = prof.length;
    for (let j = 0; j < P; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(P - 1, j + 1)]; let nr = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nr, ny); nr /= l; ny /= l;
      if (j === 0) { nr = 0; ny = 1; }
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); p.push(c * prof[j][0], prof[j][1], s * prof[j][0]); n.push(c * nr, ny, s * nr); }
    }
    for (let j = 0; j < P - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    return { p, n, i: idx };
  }
  lathe(prof, seg = 12) {
    const p = [], n = [], c = [], idx = [];
    prof.forEach((q, j) => {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)]; const nr = b[1] - a[1], ny = -(b[0] - a[0]), l = Math.hypot(nr, ny) || 1;
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2; p.push(Math.cos(t) * q[0], q[1], Math.sin(t) * q[0]); n.push(Math.cos(t) * nr / l, ny / l, Math.sin(t) * nr / l); c.push(...q[2]); }
    });
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    return { p, n, c, i: idx };
  }
  resize() {
    const w = Math.max(1, Math.round(innerWidth * this.scale)), h = Math.max(1, Math.round(innerHeight * this.scale));
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
  }
  camera(w, h) {
    const k = this.cam, asp = w / h, p = k.pitch * Math.PI / 180, y = k.yaw;
    const d = Math.max(1.17 / (FOV * asp), 1.2 * Math.sin(p) / (FOV * .80)) * k.zoom;
    const dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
    const eye = [dir[0] * d + k.shake * (Math.random() - .5) * .05, dir[1] * d + .08, dir[2] * d + k.shake * (Math.random() - .5) * .05];
    const f = dir.map(v => -v), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
    const V = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1];
    const n = d * .2, F = d + 14, P = [1 / (FOV * asp), 0, 0, 0, 0, 1 / FOV, 0, 0, -k.sx, -k.sy, (F + n) / (n - F), -1, 0, 0, 2 * F * n / (n - F), 0];
    const M = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let q = 0; q < 4; q++) s += P[q * 4 + j] * V[i * 4 + q]; M[i * 4 + j] = s; }
    this.C = { eye, f, r, u, asp, M };
  }
  /** 画面の点から皿の上の点へ */
  pick(cx, cy) {
    if (!this.C) this.camera(innerWidth, innerHeight);
    const { eye, f, r, u } = this.C, asp = innerWidth / innerHeight;
    const a = (cx / innerWidth * 2 - 1 - this.cam.sx) * FOV * asp, b = (1 - cy / innerHeight * 2 - this.cam.sy) * FOV;
    const d = [0, 1, 2].map(i => f[i] + r[i] * a + u[i] * b); let x = 0, z = 0;
    for (let i = 0, y = .08; i < 4; i++) { const t = (y - eye[1]) / d[1]; x = eye[0] + d[0] * t; z = eye[2] + d[2] * t; y = height(Math.min(1, Math.hypot(x, z))); }
    return [x, z];
  }
  project(x, y, z) { const m = this.C.M, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * innerWidth, (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * innerHeight]; }
  upload() {
    const gl = this.gl, p = this.plate;
    if (p.dirty) {
      const [x0, y0, x1, y1] = p.dirty; gl.bindTexture(gl.TEXTURE_2D, this.tLac);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, N); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1, gl.RGBA, gl.UNSIGNED_BYTE, p.lac);
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); p.dirty = null;
    }
    if (p.crackDirty) { for (const [t, d] of [[this.tCrack, p.cdist], [this.tPiece, p.pmap]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RED, gl.UNSIGNED_BYTE, d); } p.crackDirty = false; }
    if (p.powDirty) { gl.bindTexture(gl.TEXTURE_2D, this.tPow); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PN, PN, gl.RED, gl.UNSIGNED_BYTE, p.pow); p.powDirty = false; }
  }
  use(pr) { const gl = this.gl; gl.useProgram(pr.p); const u = pr.u; gl.uniformMatrix4fv(u.uVP, false, this.C.M); gl.uniform3fv(u.uCam, this.C.eye); gl.uniform3fv(u.uL, this.light); gl.uniform1f(u.uAmb, this.amb); if (u.uDim) gl.uniform1f(u.uDim, this.dim); return u; }
  bind(i, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, i); }
  draw(nPart = 0) {
    const gl = this.gl, w = this.c.width, h = this.c.height;
    gl.activeTexture(gl.TEXTURE0); this.upload(); this.camera(w, h);
    gl.viewport(0, 0, w, h); gl.clearColor(.071, .063, .060, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    let u = this.use(this.prog.plate);           // 手前の皿から描いて、隠れる机の計算を省く
    this.bind(0, this.tLac, u.uLac); this.bind(1, this.tCrack, u.uCrack); this.bind(2, this.tPow, u.uPow); this.bind(3, this.tNoise, u.uNoise); this.bind(4, this.tPiece, u.uPieceT);
    gl.uniform4f(u.uTime, this.now, CFG.DRY, CFG.GLOSS_FADE, TMAX); gl.uniform4fv(u.uBlow, this.blow);
    gl.uniform2f(u.uDull, CFG.DULL_FROM, CFG.DULL_TO); gl.uniform1f(u.uCrackT, this.crackT);
    gl.bindVertexArray(this.mPlate.v);
    for (const q of this.parts || [{ id: 0, m: I4 }]) { gl.uniformMatrix4fv(u.uM, false, q.m); gl.uniform1f(u.uPiece, q.id); gl.drawElements(gl.TRIANGLES, this.mPlate.n, gl.UNSIGNED_SHORT, 0); }
    u = this.use(this.prog.table); this.bind(3, this.tNoise, u.uNoise); gl.uniform4fv(u.uBlow, this.blow); gl.uniformMatrix4fv(u.uM, false, I4); gl.uniform1f(u.uShadow, this.shadow);
    gl.bindVertexArray(this.mTable.v); gl.drawElements(gl.TRIANGLES, this.mTable.n, gl.UNSIGNED_SHORT, 0);
    const t = this.tool;
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (t && t.a > .02) {
      const m = t.kind === 'brush' ? this.mBrush : this.mDuster; u = this.use(this.prog.tool);
      const Y = norm(t.dir), X = norm(cross(Y, [0, 0, 1])), Z = cross(X, Y), s = t.size || 1;
      gl.uniformMatrix4fv(u.uM, false, [...X.map(v => v * s), 0, ...Y.map(v => v * s), 0, ...Z.map(v => v * s), 0, ...t.pos, 1]); gl.uniform1f(u.uAlpha, t.a);
      gl.bindVertexArray(m.v); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
    }
    if (nPart) {
      u = this.use(this.prog.part); gl.uniform1f(u.uPx, h / FOV * .5); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(this.vp); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pd, 0, nPart * 8);
      gl.drawArrays(gl.POINTS, 0, nPart); gl.depthMask(true);
    }
    gl.bindVertexArray(null);
  }
  /** 完成した皿だけを正方形に描いて返す（シェア画像用） */
  snapshot(size) {
    const { c, cam, light, tool, amb } = this, w = c.width, h = c.height, k = { ...cam };
    c.width = c.height = size; Object.assign(cam, { sx: 0, sy: -.03, yaw: 0, zoom: .84, shake: 0, pitch: 62 }); this.light = [-.35, 1.7, -1.25]; this.tool = null; this.amb = .34; const dim = this.dim; this.dim = .42;
    this.draw(0);
    const o = document.createElement('canvas'); o.width = o.height = size; o.getContext('2d').drawImage(c, 0, 0);
    c.width = w; c.height = h; Object.assign(cam, k); this.light = light; this.tool = tool; this.amb = amb; this.dim = dim; this.draw(0);
    return o;
  }
}

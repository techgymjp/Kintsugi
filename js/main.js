import { CFG } from './config.js';
import { Plate, CRACK, nearestOnCrack, height, smooth } from './plate.js';
import { shatter } from './cracks.js';
import { Renderer, pose } from './render.js';
import * as A from './audio.js';
import { t, setLang, detect, lang, LANGS, RTL, fullTitle } from './i18n.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const MOBILE = matchMedia('(hover: none) and (pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
document.documentElement.classList.toggle('mobile', MOBILE);
const URL_ = location.origin + location.pathname.replace(/index\.html$/, '');

const TEST = new URLSearchParams(location.search).has('test'); // 自動テスト用：時間を手で進める
let vt = 1000; const nowMs = () => TEST ? vt : performance.now();
let plate, R, state = 'load', st = 0, clock = 0, started = false, result = null, shareBlob = null;

// ───────── 文言 ─────────
function applyLang(l) {
  setLang(l);
  const h = document.documentElement; h.lang = lang; h.dir = RTL.includes(lang) ? 'rtl' : 'ltr';
  document.title = fullTitle();
  const [a, b] = t('title').split('|'); $('ttl').textContent = a; $('sub').textContent = b || ''; $('sub').hidden = !b;
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t, { d: CFG.DRY }));
  document.querySelectorAll('[data-l]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.l)); e.title = t(e.dataset.l); });
  document.querySelectorAll('#langs button').forEach(e => e.setAttribute('aria-current', e.dataset.c === lang));
  if (state === 'result') { fillResult(); makeShare(); }
}
for (const [c, name] of LANGS) {
  const b = document.createElement('button'); b.textContent = name; b.dataset.c = c; b.lang = c;
  b.onclick = () => { try { localStorage.setItem('kintsugi.lang', c); } catch {} applyLang(c); $('dLang').close(); };
  $('langs').append(b);
}
setLang(detect()); applyLang(lang);

// ───────── 粒 ─────────
const P = []; let maxP = 0;
function spawn(x, y, z, vx, vy, vz, size, life, c, a, kind = 0) { if (P.length < maxP) P.push({ x, y, z, vx, vy, vz, size, life, t: 0, c, a, kind }); }
const HAZE = [.72, .54, .30], GOLD = [[.95, .68, .26], [.80, .53, .17], [1, .84, .48]], rand = (a, b) => a + Math.random() * (b - a);
function stepParts(dt) {
  let n = 0;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i]; p.t += dt; if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
    if (p.kind === 0) { p.vy -= 3.2 * dt; if (p.y < height(Math.min(1, Math.hypot(p.x, p.z)))) p.t = p.life; }
    else if (p.kind === 1) { const q = Math.sin(p.x * 5 + p.t * 7) * 1.6; p.vy += (q + .5) * dt; p.vx *= 1 - .7 * dt; p.vz *= 1 - .7 * dt; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  const d = R.pd;
  for (const p of P) {
    const k = p.t / p.life, f = p.kind === 2 ? Math.sin(k * Math.PI) : Math.min(1, (1 - k) * 2) * Math.min(1, p.t * 14), o = n++ * 8;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = p.size * (p.kind === 3 ? 1 + k * 2 : 1); d[o + 4] = p.c[0]; d[o + 5] = p.c[1]; d[o + 6] = p.c[2]; d[o + 7] = p.a * f;
  }
  return n;
}

// ───────── 画面の切り替え ─────────
const wide = () => innerWidth / innerHeight > 1.25;
let camT = { sx: 0, sy: 0, zoom: 1, pitch: 60 };
function framing() {
  const w = wide(), short = clamp((innerWidth / innerHeight - .5) * 4, 0, .5); // 背の低い画面では皿を小さく
  if (state === 'title' || state === 'load') camT = w ? { sx: .42, sy: 0, zoom: 1.02, pitch: 52 } : { sx: 0, sy: .02 + short * .16, zoom: 1.02 + short * .9, pitch: 52 };
  else if (state === 'result') camT = w ? { sx: -.3, sy: 0, zoom: 1, pitch: 58 } : { sx: 0, sy: .27 + short * .22, zoom: 1.04 + short * .8, pitch: 58 };
  else camT = { sx: 0, sy: 0, zoom: 1, pitch: 62 };
}
function go(s) {
  if (s !== 'fall') { R.parts = null; R.shadow = 1; }
  state = s; st = 0; document.body.dataset.state = s; framing();
  if (s === 'title') { plate.demo(); R.crackT = 1; R.now = 0; R.blow = [1, 0, -9, 0]; hint(''); P.length = 0; }
  if (s === 'flick') { plate.clear(); R.crackT = 0; R.now = 0; R.blow = [1, 0, -9, 0]; clock = 0; started = false; result = null; shareBlob = null; broke = false; hint('hFlick'); P.length = 0; Object.assign(ptr, { down: false, on: false }); $('toDust').hidden = true; $('bar').hidden = true; $('cnt').hidden = true; }
  if (s === 'fall') hint('');
  if (s === 'draw') { hint('hDraw'); R.crackT = 1; $('fill').style.transform = ''; $('bar').classList.remove('late'); $('bar').hidden = false; $('cnt').hidden = false; count(); }
  if (s === 'swap') { endStroke(); $('toDust').hidden = true; ptr.down = false; hint('hDust'); A.play('tap', .8, .8); }
  if (s === 'dust') R.blow = [1, 0, -9, 1];
  if (s === 'blow') { ptr.down = false; hint('hBlow'); $('bar').hidden = true; A.level('powder', 0); weak = 0; }
  if (s === 'reveal') hint('');
  if (s === 'result') { fillResult(); makeShare(); }
}
let hintKey = '';
function hint(k) { if (k === hintKey) return; hintKey = k; const e = $('hint'); e.classList.remove('in'); if (k) { e.dataset.t = k; e.textContent = t(k); void e.offsetWidth; e.classList.add('in'); } }

// ───────── 指・マウス ─────────
const ptr = { id: null, down: false, on: false, x: 0, z: 0, v: 0, pool: 0, r: CFG.R_SLOW, last: 0, hx: 0, hz: 0, dir: [1, 0], path: 0 };
let trail = [], weak = 0, broke = false, fall = null;
const cv = $('gl');
const inPlate = (x, z) => Math.hypot(x, z) < 1.01;
function aim(e) {
  const [x, z] = R.pick(e.clientX, e.clientY);
  if (state !== 'draw') return [x, z];
  const [d, bx, bz] = nearestOnCrack(x, z), k = (e.pointerType === 'mouse' ? CFG.ASSIST_MOUSE : CFG.ASSIST_TOUCH) * (1 - smooth(CFG.ASSIST_RANGE * .45, CFG.ASSIST_RANGE, d));
  return [mix(x, bx, k), mix(z, bz, k)];
}
cv.addEventListener('pointerdown', e => down(e));
function down(e) {
  if (ptr.id !== null && ptr.down) return;
  if (e.button) return;
  A.unlock(); ptr.id = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch {}
  const [x, z] = aim(e); Object.assign(ptr, { down: true, x0: x, z0: z, x, z, hx: x, hz: z, v: 0, last: e.timeStamp, path: 0 }); trail = [[e.timeStamp, x, z]];
  if (state === 'draw' && inPlate(x, z)) beginStroke(x, z);
}
cv.addEventListener('pointermove', e => {
  if (!R) return;
  if (!ptr.down) { if (e.pointerType === 'mouse') { [ptr.hx, ptr.hz] = aim(e); } return; }
  if (e.pointerId !== ptr.id) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of evs.length ? evs : [e]) move(q, e.pointerType);
});
const up = e => { if (e.pointerId !== ptr.id) return; ptr.down = false; ptr.id = null; if (state === 'flick' && inPlate(ptr.x, ptr.z)) { const dx = ptr.x - ptr.x0, dz = ptr.z - ptr.z0, l = Math.hypot(dx, dz); flick(ptr.x, ptr.z, l > .04 ? dx / l : 0, l > .04 ? dz / l : 0, 0); } if (state === 'draw') { endStroke(); if (plate.traced >= CFG.TRACE_DONE) go('swap'); } if (state === 'blow' && ptr.path > .12) { weak++; hint('hWeak'); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

function move(e, type) {
  const [x, z] = aim({ clientX: e.clientX, clientY: e.clientY, pointerType: type }), dt = Math.max(1, e.timeStamp - ptr.last) / 1000, d = Math.hypot(x - ptr.x, z - ptr.z);
  if (d < 1e-5) return;
  if (state === 'flick') {
    trail.push([e.timeStamp, x, z]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 110) trail.shift();
    const [t0, x0, z0] = trail[0], l = Math.hypot(x - x0, z - z0), v = l / Math.max(.016, (e.timeStamp - t0) / 1000), mx = (x + x0) / 2, mz = (z + z0) / 2;
    if (l > CFG.FLICK_DIST && v > CFG.FLICK_V0 * .6 && inPlate(mx, mz)) return flick(mx, mz, (x - x0) / l, (z - z0) / l, clamp((v - CFG.FLICK_V0) / (CFG.FLICK_V1 - CFG.FLICK_V0), 0, 1));
    ptr.x = x; ptr.z = z; return;
  }
  ptr.v = mix(ptr.v, d / dt, clamp(dt * 22, .08, 1)); ptr.last = e.timeStamp; ptr.path += d;
  if (state === 'draw') {
    if (!inPlate(x, z)) endStroke();
    else if (!ptr.on) beginStroke(x, z);
    else {
      const target = mix(CFG.R_SLOW, CFG.R_FAST, smooth(CFG.V_SLOW, CFG.V_FAST, ptr.v)), n = Math.max(1, Math.ceil(d / .005));
      extraStroke(x, z, d, type);
      for (let i = 1; i <= n; i++) {
        ptr.r = mix(ptr.r, target, .06); if (ptr.v > CFG.POOL_V) ptr.pool = Math.max(0, ptr.pool - d / n / .07);
        const q = i / n; if (ptr.v > CFG.V_SKIP && Math.sin((ptr.path + q * d) * 40) > -.1) continue; // かすれ
        lay(mix(ptr.x, x, q), mix(ptr.z, z, q));
      }
    }
  } else if (state === 'dust') {
    const n = Math.ceil(d / .11 + ptr.acc); ptr.acc = 0;
    for (let i = 1; i <= n; i++) sprinkle(mix(ptr.x, x, i / n), mix(ptr.z, z, i / n), Math.min(1, d / n / .11));
  } else if (state === 'blow') {
    trail.push([e.timeStamp, x, z]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 130) trail.shift();
    const [t0, x0, z0] = trail[0], l = Math.hypot(x - x0, z - z0), v = l / Math.max(.016, (e.timeStamp - t0) / 1000);
    const need = weak > 2 ? .3 : 1;
    if (l > CFG.BLOW_DIST * need && v > CFG.BLOW_V * need) { ptr.x = x; ptr.z = z; return blowAway((x - x0) / l, (z - z0) / l); }
    if (Math.random() < .5) spawn(x, .2, z, (x - x0) * 3, .5, (z - z0) * 3, .02, .6, GOLD[1], .7, 1);
  }
  if (d > .002) ptr.dir = [mix(ptr.dir[0], (x - ptr.x) / d, .2), mix(ptr.dir[1], (z - ptr.z) / d, .2)];
  ptr.x = ptr.hx = x; ptr.z = ptr.hz = z;
}
ptr.acc = 0;
function lay(x, z) { if (inPlate(x, z)) plate.stamp(x, z, ptr.r + ptr.pool * CFG.POOL_R, .38 + .62 * ptr.pool, clock); }
function beginStroke(x, z) {
  if (!started) started = true;
  ptr.on = true; ptr.pool = CFG.BEAD; ptr.r = CFG.R_SLOW * .7; ptr.v = 0; ptr.re = ptr.cr = 0; plate.strokes++; count(); lay(x, z); A.play('tap', .25, 1.5);
  $('toDust').hidden = false;
}
// 描き直しや、ひびのない所の横断が続いたら、1筆ふやす
function extraStroke(x, z, d) {
  const step = (k, on, lim) => { if (!on) { ptr[k] = 0; return; } const a = ptr[k]; ptr[k] += d; if (a < lim && ptr[k] >= lim) { plate.strokes++; count(true); } };
  step('re', plate.painted_before(x, z, clock), CFG.RETRACE); step('cr', nearestOnCrack(x, z)[0] > CFG.SPILL_TOL, CFG.CROSS);
}
function count(pop) {
  const e = $('cnt'); e.textContent = `${t('strokes')} ${plate.strokes} / ${t('min', { n: CRACK.min })}`; e.classList.toggle('over', plate.strokes > CRACK.min);
  if (pop) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
}
/** 皿をはじく。場所・向き・強さで、ひびと飛び方が決まる */
function flick(x, z, dx, dz, s) {
  const l = Math.hypot(x, z) || 1; if (!dx && !dz) { dx = -x / l || 1; dz = -z / l; } // 軽くたたいた時は、中心の向き
  plate.setCracks(shatter(x, z, dx, dz, s)); ptr.down = false; ptr.id = null; fall = { dx, dz, s, hit: CRACK.hit }; A.play('tap', .5 + .4 * s, .7); go('fall');
}
/** 宙に浮いて落ち、割れて散り、すぐ元の形に集まる */
function fallStep() {
  const { dx, dz, s, hit } = fall, T1 = CFG.FALL_TIME, T2 = T1 + CFG.SCATTER_TIME, T3 = T2 + CFG.GATHER_TIME, up = .55 + .5 * s;
  if (st < T1) {
    const q = st / T1, y = up * 4 * q * (1 - q), a = Math.sin(q * Math.PI) * (.25 + .3 * s);
    R.parts = [{ id: 0, m: pose([0, .1, 0], dz, -dx, a, 0, [dx * .12 * Math.sin(q * Math.PI), y, dz * .12 * Math.sin(q * Math.PI)]) }]; R.shadow = 1 - .75 * Math.sin(q * Math.PI);
  } else if (st < T3) {
    if (!broke) { broke = true; R.crackT = 1; A.play('crack', .6 + .4 * s, 1.08 - .16 * s); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) c_shake(.6 + .8 * s);
      for (let i = 0; i < (MOBILE ? 30 : 80); i++) { const a = rand(0, 6.28), v = rand(.4, 2.2); spawn(hit[0], .15, hit[1], Math.cos(a) * v, rand(.6, 2), Math.sin(a) * v, rand(.008, .022), .8, [.55, .62, .56], .9, 1); } }
    const o = st < T2 ? 1 - (1 - (st - T1) / (T2 - T1)) ** 3 : 1 - smooth(T2, T3 - .03, st), hop = st < T2 ? Math.sin((st - T1) / (T2 - T1) * Math.PI) * (.12 + .2 * s) : Math.sin(o * Math.PI) * .10;
    R.parts = plate.pieces.map((p, i) => {
      const x = p.x - hit[0] * .5, z = p.z - hit[1] * .5, l = Math.hypot(x, z) || 1, k = (.13 + .20 * s) * o, w = ((i * 37) % 11 / 10 - .5);
      return { id: p.id, m: pose([p.x, .08, p.z], z, -x, -(.05 + .10 * s) * o * (1 + w), w * .7 * o, [x / l * k, hop * (1 + w * .6), z / l * k]) };
    }); R.shadow = .75;
  } else { A.play('tap', .5, 1.3); go('draw'); }
}
const c_shake = v => { R.cam.shake = v; };
function endStroke() { if (!ptr.on) return; ptr.on = false; A.level('brush', 0); }
function sprinkle(x, z, k) {
  if (Math.hypot(x, z) > 1.5) return;
  plate.dust(x, z, clock, CFG.DUST_R, CFG.DUST_AMOUNT * k);
  const n = MOBILE ? 4 : 12;
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), r = rand(0, .3); spawn(x + Math.cos(a) * r, .55 + rand(0, .15), z + Math.sin(a) * r, rand(-.2, .2), rand(-.6, 0), rand(-.2, .2), rand(.006, .017), .7, GOLD[i % 3], .95); }
  if (Math.random() < .35) spawn(x, .35, z, rand(-.2, .2), .12, rand(-.2, .2), .30, .8, HAZE, .07, 3);
}
$('toDust').onclick = () => { if (state === 'draw') go('swap'); };

// いちばんの見せ場
let bdir = [1, 0], chimed = false, l0 = [0, 0, 0];
function blowAway(dx, dz) {
  bdir = [dx, dz]; chimed = false; l0 = [...R.light]; ptr.down = false; go('reveal'); A.play('blow'); A.level('music', .12, .1);
  result = plate.score();
}

// ───────── 毎フレーム ─────────
let prev = 0, slow = 0, cnt = 0, skip = false;
function frame(now) {
  if (TEST) return;
  requestAnimationFrame(frame);
  // 動きの少ない画面では、スマホは半分の回数だけ描く
  if (MOBILE && (state === 'title' || state === 'result') && (skip = !skip)) return;
  const raw = (now - prev) / 1000, dt = Math.min(.05, raw); prev = now; st += dt; update(dt, now / 1000);
  R.draw(stepParts(dt));
  // 重い端末では、細かさを自動で下げる
  if (raw < .2 && (state === 'draw' || state === 'dust' || state === 'reveal')) {
    slow += raw; if (++cnt === 40) { if (slow / 40 > .0225 && R.scale > CFG.DPR_MIN) { R.scale = Math.max(CFG.DPR_MIN, R.scale - .25); R.resize(); } slow = cnt = 0; }
  }
}
function update(dt, T) {
  const c = R.cam, k = 1 - Math.exp(-dt * 5); for (const q in camT) c[q] = mix(c[q], camT[q], k);
  c.shake = Math.max(0, c.shake - dt * 2.5);
  const calm = state === 'title' || state === 'result' || state === 'load';
  c.yaw = mix(c.yaw, calm ? Math.sin(T * .22) * .16 : 0, k);
  // 光
  let L = [-1.7, 2.1, -1.5], amb = .5;
  if (calm) { L = [Math.sin(T * .42) * 1.5, 1.7, -1.25]; amb = .3; }
  if (state === 'reveal') {
    const q = clamp((st - .25) / (CFG.REVEAL_TIME - .3), 0, 1), e = q * q * (3 - 2 * q); amb = .24;
    L = [mix(-1.9, 1.15, e), 1.65, -1.2];
  }
  const lk = 1 - Math.exp(-dt * (state === 'reveal' ? 6 : 2)); for (let i = 0; i < 3; i++) R.light[i] = mix(R.light[i], L[i], lk); R.amb = mix(R.amb, amb, lk);
  R.dim = mix(R.dim, state === 'reveal' || calm ? .46 : 1, lk);

  if (state === 'fall') fallStep();
  if ((state === 'draw' && started) || state === 'dust') {
    clock += dt; R.now = clock;
    const left = clamp(1 - clock / CFG.DRY, 0, 1); $('fill').style.transform = `scaleX(${left})`; $('bar').classList.toggle('late', left < .3);
  }
  if (state === 'draw') {
    if (ptr.on) {
      const idle = nowMs() - ptr.last > 50; if (idle) ptr.v *= Math.exp(-dt * 14);
      if (ptr.v < CFG.POOL_V) { ptr.pool = Math.min(1, ptr.pool + dt / CFG.POOL_TIME); ptr.r = mix(ptr.r, CFG.R_SLOW, .1); lay(ptr.x, ptr.z); }
      A.level('brush', clamp(ptr.v * .5, 0, .55), .05, clamp(.8 + ptr.v * .15, .8, 1.4));
    }
    if (clock > CFG.MAX_DRAW) go('swap');
  }
  if (state === 'swap' && st > .5) go('dust');
  if (state === 'dust') {
    if (nowMs() - ptr.last > 60) ptr.v *= Math.exp(-dt * 12);
    A.level('powder', ptr.down ? clamp(ptr.v * .3, 0, .8) : 0);
    if (plate.coverage() >= CFG.DUST_DONE) { plate.stick(clock, true); go('settle'); }
  }
  if (state === 'settle') { plate.settle(1 - Math.exp(-dt * 9)); A.level('powder', 0, .15); if (st > .45) { plate.settle(1); go('blow'); } }
  if (state === 'reveal') {
    const q = clamp(st / CFG.BLOW_TIME, 0, 1), f = mix(-1.65, 1.75, q * (1.6 - .6 * q)); R.blow = [...bdir, f, q < 1 ? 1 : 0];
    if (q < 1) {
      const n = Math.round((MOBILE ? 420 : 1500) * dt), px = -bdir[1], pz = bdir[0];
      for (let i = 0; i < n; i++) { const s = rand(-1, 1), g = f + rand(-.15, .2), x = bdir[0] * g + px * s, z = bdir[1] * g + pz * s; if (Math.hypot(x, z) > 1) continue; const v = rand(1.6, 4.6); spawn(x, .16, z, bdir[0] * v + rand(-.4, .4), rand(.3, 1.9), bdir[1] * v + rand(-.4, .4), rand(.006, .02), rand(.5, 1.2), GOLD[i % 3], 1, 1); }
      for (let i = 0; i < 2; i++) { const s = rand(-.8, .8), x = bdir[0] * f + px * s, z = bdir[1] * f + pz * s; if (Math.hypot(x, z) < 1) spawn(x, .22, z, bdir[0] * 2.4, .5, bdir[1] * 2.4, rand(.25, .5), .7, HAZE, .10, 3); }
    }
    if (st > .55 && !chimed) { chimed = true; A.play('gold', .25 + .65 * result.gold / 100); }
    if (st > .8 && Math.random() < dt * (MOBILE ? 9 : 16)) { const p = plate.painted, i = p[Math.random() * p.length | 0]; if (i !== undefined && plate.lac[i + 3] > 200 && plate.lac[i] > 135) { const x = (((i >> 2) % 512 + .5) / 256 - 1) * 1.06, z = (((i >> 2) / 512 | 0) / 256 - 1) * 1.06; spawn(x, height(Math.hypot(x, z)) + .02, z, 0, .03, 0, rand(.04, .09), .6, [1, .92, .7], .9, 2); } }
    if (st > CFG.REVEAL_TIME) { A.level('music', .32, 1.5); go('result'); }
  }
  // 道具
  const kind = state === 'draw' ? 'brush' : state === 'swap' || state === 'dust' ? 'duster' : null, o = R.tool || (R.tool = { a: 0, pos: [0, 1, 0], dir: [.5, .8, .1] });
  if (kind) {
    if (o.kind !== kind) { o.kind = kind; o.pos = kind === 'brush' ? [1.2, 1.3, .6] : [1.3, 1.4, -.4]; o.a = 0; if (kind === 'duster') { ptr.hx = 0; ptr.hz = 0; } else if (MOBILE) { ptr.hx = .55; ptr.hz = -.35; } }
    const touch = ptr.down, y = height(Math.min(1, Math.hypot(ptr.hx, ptr.hz))), hov = touch ? (kind === 'brush' ? .004 : .30) : .32 + .03 * Math.sin(T * 2.2), f = 1 - Math.exp(-dt * (touch ? 45 : 12));
    const X = [ptr.hx, y + hov, ptr.hz]; for (let i = 0; i < 3; i++) o.pos[i] = mix(o.pos[i], X[i], f);
    const lean = clamp(ptr.v * .06, 0, .25) * (touch ? 1 : 0), D = kind === 'brush' ? [.55 + ptr.dir[0] * lean, .8, -.18 + ptr.dir[1] * lean] : [.42 - ptr.dir[0] * lean * 1.5, .8, .1];
    for (let i = 0; i < 3; i++) o.dir[i] = mix(o.dir[i], D[i], 1 - Math.exp(-dt * 12)); o.a = Math.min(1, o.a + dt * 5);
  } else o.a = Math.max(0, o.a - dt * 6);
}

// ───────── 結果とシェア ─────────
const KAN = '〇一二三四五六七八九十'.split('');
const strokesText = n => lang === 'ja' ? (n <= 10 ? KAN[n] : n) + '筆' : String(n);
function scenery(r) {
  if (r.gold < 45) return 'mist'; if (r.spill > 18) return 'light'; if (r.strokes > r.min + 2) return 'star'; if (r.dull > .3) return 'dusk';
  return r.gold >= 92 && r.strokes <= r.min && r.spill <= 5 ? 'river' : 'moon';
}
function fillResult() {
  const r = result; $('rName').textContent = t(scenery(r)); $('rStrokes').textContent = strokesText(r.strokes); $('rStrokes').classList.toggle('best', r.strokes <= r.min); $('rMin').textContent = t('min', { n: r.min });
  $('rGold').textContent = r.gold + '%'; $('rSpill').textContent = r.spill + '%';
}
const shareText = () => { const r = result, s = lang === 'ja' ? `${strokesText(r.strokes)}、金の付き${r.gold}%` : `${t('strokes')}: ${r.strokes} / ${t('gold')}: ${r.gold}%`; return `${fullTitle()}\n${lang === 'ja' ? `「${t(scenery(r))}」` : t(scenery(r)) + ' – '}${s}`; };
const shareUrl = () => `${URL_}?lang=${lang}`;
let plateImg = null;
function makeShare() {
  if (st === 0 && state === 'result') plateImg = R.snapshot(MOBILE ? 800 : 1080);
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#120f0e'; g.fillRect(0, 0, W, H); g.drawImage(plateImg, 0, 0, W, W);
  const gr = g.createLinearGradient(0, 940, 0, 1090); gr.addColorStop(0, '#120f0e00'); gr.addColorStop(1, '#120f0e'); g.fillStyle = gr; g.fillRect(0, 940, W, 150); g.fillStyle = '#120f0e'; g.fillRect(0, 1080, W, 270);
  g.direction = RTL.includes(lang) ? 'rtl' : 'ltr'; g.textAlign = 'center';
  const fam = getComputedStyle($('ttl')).fontFamily, line = (s, y, size, col, f = fam) => { do g.font = `${size}px ${f}`; while (g.measureText(s).width > W - 100 && (size -= 2) > 14); g.fillStyle = col; g.fillText(s, W / 2, y); };
  const r = result, ui = getComputedStyle(document.body).fontFamily;
  line(t(scenery(r)), 1125, 76, '#e9bd62', ui); line(lang === 'ja' ? `${strokesText(r.strokes)}、金の付き${r.gold}%` : `${t('strokes')}: ${r.strokes}  ·  ${t('gold')}: ${r.gold}%`, 1200, 42, '#efe6d8', ui);
  line(t('title').split('|')[0], 1290, 40, '#a89a86');
  const my = result; shareBlob = null; c.toBlob(b => { if (my === result) shareBlob = b; }, 'image/jpeg', .9);
}
let toastT; function toast(k) { const e = $('toast'); e.textContent = t(k); e.classList.add('in'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('in'), 1800); }
$('bShare').onclick = async () => {
  A.play('tap', .6);
  const text = shareText(), url = shareUrl(), file = shareBlob && new File([shareBlob], 'kintsugi.jpg', { type: 'image/jpeg' });
  if (navigator.share) {
    const d = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: `${text}\n${url}` } : { text, url };
    try { await navigator.share(d); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const q = encodeURIComponent; $('sX').href = `https://x.com/intent/post?text=${q(text)}&url=${q(url)}`; $('sF').href = `https://www.facebook.com/sharer/sharer.php?u=${q(url)}`;
  $('dShare').showModal();
};
$('sCopy').onclick = async () => {
  const s = `${shareText()}\n${shareUrl()}`;
  try { await navigator.clipboard.writeText(s); } catch { const a = document.createElement('textarea'); a.value = s; $('dShare').append(a); a.select(); document.execCommand('copy'); a.remove(); }
  $('dShare').close(); toast('copied');
};
$('sSave').onclick = () => { if (!shareBlob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(shareBlob); a.download = 'kintsugi.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

// ───────── ボタン ─────────
const press = (id, f) => $(id).addEventListener('click', () => { A.unlock(); A.play('tap', .6); f(); });
press('bStart', () => go('flick')); press('bAgain', () => go('flick')); press('bHome', () => go('title')); press('bBack', () => { endStroke(); A.level('powder', 0); A.level('music', .32, .5); go('title'); });
press('bHow', () => { $('dHow').showModal(); $('dHow').scrollTop = 0; }); press('bLang', () => $('dLang').showModal());
const mute = () => document.body.classList.toggle('muted', A.isMuted()); $('bMute').onclick = () => { A.setMuted(!A.isMuted()); A.unlock(); mute(); $('bMute').setAttribute('aria-pressed', A.isMuted()); }; mute();
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('.x')) d.close(); }));
document.addEventListener('visibilitychange', () => { A.pause(document.hidden); if (document.hidden) { endStroke(); ptr.down = false; ptr.id = null; } });
addEventListener('contextmenu', e => { if (e.target === cv) e.preventDefault(); });
addEventListener('resize', () => { if (R) { R.resize(); framing(); } });

// ───────── 読み込み ─────────
(async () => {
  try { plate = new Plate(); plate.demo(); R = new Renderer(cv, plate, MOBILE); } catch (e) { console.error(e); $('loading').textContent = t('err'); return; }
  cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => location.reload());
  maxP = R.max; framing(); Object.assign(R.cam, camT); prev = performance.now(); requestAnimationFrame(frame);
  await Promise.all([A.loadAudio(p => $('lbar').style.transform = `scaleX(${p})`), document.fonts?.load('40px Yuji', '金継ぎ一筆').catch(() => {})]);
  go('title');
})();
if (TEST) window.__g = {
  get s() { return { state, clock, traced: plate.traced, cov: plate.coverage(), result }; }, get R() { return R; }, plate: () => plate,
  tick(ms) { for (; ms > 0; ms -= 16) { vt += 16; st += .016; update(.016, vt / 1000); this.n = stepParts(.016); } },
  get crack() { return CRACK; }, flick,
  finish(r) { result = r; go('result'); },
  draw() { R.draw(this.n || 0); },
  ev(k, x, y, type = 'touch') { const e = { clientX: x, clientY: y, timeStamp: vt, pointerId: 1, pointerType: type, button: 0 }; k === 'move' ? move(e, type) : (k === 'down' ? down : up)(e); },
};

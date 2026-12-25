import { CFG } from './config.js?v=66c9450f';
import { Piece, smooth, d3 } from './plate.js?v=66c9450f';
import { VESSELS, byId, PN } from './vessels.js?v=66c9450f';
import { shatter, sample, daily as dailyOf } from './cracks.js?v=66c9450f';
import { Renderer, pose, turn } from './render.js?v=66c9450f';
import * as Shelf from './shelf.js?v=66c9450f';
import * as A from './audio.js?v=66c9450f';
import * as Ads from './ads.js?v=66c9450f';
import { t, setLang, detect, lang, LANGS, RTL, fullTitle } from './i18n.js?v=66c9450f';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => a.map((v, i) => mix(v, b[i], k)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], TAU = Math.PI * 2;
const MOBILE = matchMedia('(hover: none) and (pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const CALM_MOTION = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.documentElement.classList.toggle('mobile', MOBILE);
const URL_ = Ads.NATIVE ? 'https://techgymjp.github.io/Kintsugi/' : location.origin + location.pathname.replace(/index\.html$/, '');
document.documentElement.classList.toggle('ads', Ads.hasBanner);
const store = { get: k => { try { return localStorage.getItem('kintsugi.' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('kintsugi.' + k, v); } catch {} } };

const TEST = new URLSearchParams(location.search).has('test'); // 自動テスト用：時間を手で進める
let vt = 1000; const nowMs = () => TEST ? vt : performance.now();
let paused = false, leave = false, redo = { n: 0, old: null }; const PLAY = ['flick', 'fall', 'draw', 'swap', 'dust', 'settle', 'blow', 'reveal'], playing = () => PLAY.includes(state), showBanner = () => Ads.setBanner(paused || state === 'title' || state === 'result');
let piece, R, state = 'load', st = 0, clock = 0, started = false, result = null, cur = byId(store.get('vessel')), today = null, // today=「今日の一椀」を直している間だけ入る {n, v, crack}
   rot1 = 0, rot0 = 0;

// ───────── 文言 ─────────
function applyLang(l) {
  setLang(l);
  const h = document.documentElement; h.lang = lang; h.dir = RTL.includes(lang) ? 'rtl' : 'ltr';
  document.title = fullTitle();
  const [a, b] = t('title').split('|'); $('ttl').textContent = a; $('sub').textContent = b || ''; $('sub').hidden = !b;
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t, { d: CFG.DRY }));
  document.querySelectorAll('[data-l]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.l)); e.title = t(e.dataset.l); });
  $('privacy').href = `https://techgym.jp/privacy-policy${lang === 'ja' ? '' : '-en'}/`;
  document.querySelectorAll('#langs button').forEach(e => e.setAttribute('aria-current', e.dataset.c === lang));
  chips();
}
for (const [c, name] of LANGS) {
  const b = document.createElement('button'); b.textContent = name; b.dataset.c = c; b.lang = c;
  b.onclick = () => { store.set('lang', c); applyLang(c); framing(); $('dLang').close(); };
  $('langs').append(b);
}
// 器を選ぶ印
const ICON = { dish: 'M4 15c5 4 19 4 24 0M4 15h24', bowl: 'M5 10h22c0 9-5 13-8 13h-6c-3 0-8-4-8-13zM13 23v3h6v-3', cup: 'M9 7h14l-1 15c0 3-2 4-3 4h-6c-1 0-3-1-3-4z', flask: 'M13 4h6M14 4v6c0 3-5 4-5 10 0 4 2 6 4 6h6c2 0 4-2 4-6 0-6-5-7-5-10V4', platter: 'M1 14c6 7 24 7 30 0M1 14h30M9 14c3 2 11 2 14 0', teabowl: 'M6 9h20v8c0 5-4 7-7 7h-6c-3 0-7-2-7-7zM12 24v2h8v-2', soba: 'M8 6h16l-3 20H11zM13 13l1 13M19 13l-1 13', vase: 'M13 3h6M14 3v3c-4 1-6 4-6 7 0 6 4 8 4 14h8c0-6 4-8 4-14 0-3-2-6-6-7V3', jar: 'M12 5h8M12 5v3c-5 1-8 5-8 9 0 5 4 9 8 9h8c4 0 8-4 8-9 0-4-3-8-8-9V5', basin: 'M2 11h28c0 8-8 11-11 11h-6c-3 0-11-3-11-11zM11 22v3h10v-3' };
for (const v of VESSELS) { const b = document.createElement('button'); b.dataset.v = v.id; b.innerHTML = `<svg viewBox="0 0 32 30"><path d="${ICON[v.id]}"/></svg>`; b.onclick = () => { if (state !== 'flick') return; A.unlock(); A.play('tap', .5, 1.2); choose(v); go('flick'); }; $('pots').append(b); }
function chips() { document.querySelectorAll('#pots button').forEach(b => { const on = b.dataset.v === cur.id; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', t('v_' + b.dataset.v)); }); names(); }
function names() { $('potName').textContent = potText(today ? { day: today.n, v: today.v.id } : { v: cur.id }); }
function choose(v) { cur = v; store.set('vessel', v.id); chips(); }

// ───────── 今日の一椀 ─────────
// 日付は端末の暦で決める。n は日の番号で、同じ日付なら世界中で同じ器とひびになる
const dayNo = () => { const q = TEST && new URLSearchParams(location.search).get('day'); if (q) return +q + (window.__day || 0); const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const dateText = n => new Intl.DateTimeFormat(lang + '-u-nu-latn-ca-gregory', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(n * 864e5);
const record = () => { try { return JSON.parse(store.get('daily')) || {}; } catch { return {}; } };
const doneToday = () => record().n === dayNo(), streakText = r => r.streak > 1 ? t('streak', { n: r.streak }) : '';
const potText = r => r.day ? `${t('daily')} ${dateText(r.day)} · ${t('v_' + r.v)}` : t('v_' + r.v);
const dayNote = r => [streakText(r), t('tomorrow')].filter(Boolean).join(' · ');
function finishDaily() { const o = record(), n = today.n; result.day = n; result.streak = o.n === n - 1 ? (o.streak || 1) + 1 : 1; store.set('daily', JSON.stringify({ n, streak: result.streak, r: result })); }
async function openDaily() {
  if (!doneToday()) { const n = dayNo(); today = { n, ...dailyOf(n) }; return go('flick'); }
  await saving; const n = dayNo(), it = (await Shelf.list()).find(i => i.day === n) || record().r; urls.forEach(u => URL.revokeObjectURL(u)); urls = it.blob ? [URL.createObjectURL(it.blob)] : []; shelfOffer = null; openItem(it, urls[0]);
}
const want = () => today ? today.v : cur, mark = () => { $('dDone').hidden = !doneToday(); };

applyLang(detect());

// ───────── 粒 ─────────
const P = []; let maxP = 0, dense = 1;
function spawn(x, y, z, vx, vy, vz, size, life, c, a, kind = 0) { if (P.length < maxP) P.push({ x, y, z, vx, vy, vz, size, life, t: 0, c, a, kind }); }
const HAZE = [.72, .54, .30], GOLD = [[.95, .68, .26], [.80, .53, .17], [1, .84, .48]], rand = (a, b) => a + Math.random() * (b - a);
function stepParts(dt) {
  let n = 0;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i]; p.t += dt; if (p.t >= p.life) { P[i] = P[P.length - 1]; P.pop(); continue; }
    if (p.kind === 0) { p.vy -= 3.2 * dt; if (p.y < .03) p.t = p.life; }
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
  const w = wide(), short = clamp((innerWidth / innerHeight - .5) * 4, 0, .5), v = piece ? piece.v : cur; // 背の低い画面では器を小さく
  if (state === 'title' || state === 'load') camT = w ? { sx: .42, sy: 0, zoom: 1.02, pitch: v.calm } : { sx: 0, sy: .09 + short * .10, zoom: 1.10 + short * .95, pitch: v.calm };
  else if (state === 'result') camT = w ? { sx: innerHeight <= 480 && innerWidth < 700 ? -.5 : -.3, sy: 0, zoom: innerHeight <= 480 && innerWidth < 700 ? 1.42 : 1, pitch: v.calm } : { sx: 0, sy: .36 + short * .16, zoom: (v.top_ > 1.5 ? 1.42 : v.wrap ? 1.25 : 1.12) + short * (v.wrap ? 1.9 : 1.15), pitch: v.calm };
  else camT = { sx: 0, sy: state === 'flick' ? (w ? .03 : .09) : v.wrap && !w ? .02 - short * .26 : 0, zoom: 1 + (v.wrap && !w ? short * .5 : 0) + (state === 'flick' && v.top_ > 1.5 ? .12 : 0), pitch: v.pitch };
  if (Ads.hasBanner && !w && (state === 'title' || state === 'result')) { const up = (state === 'title' ? 34 : 38 + ($('bRedo').hidden ? 0 : 58) + ($('rDay').textContent ? 30 : 0)) / innerHeight; camT.sy += up; camT.zoom *= 1 + up * 2.2; } // 広告とやり直しのボタンの分だけ、器を上へ寄せる
  if (!w && piece && (state === 'title' || state === 'result')) fit(...state === 'title' ? [document.querySelector('#title header').getBoundingClientRect().bottom + 6, $('title').querySelector('.acts').getBoundingClientRect().top - 6] : [50, $('rPot').getBoundingClientRect().top - 4]);
}
/** 器が文字に重なる時だけ、縦の a〜b（画素）に収まるように縮めて寄せる */
function fit(a, b) {
  if (b - a < 60) return; let [t, u] = R.span(camT); for (let i = 0; i < 3 && u - t > b - a; i++) { camT.zoom *= (u - t) / (b - a) * 1.01; [t, u] = R.span(camT); }
  camT.sy += (u > b ? u - b : t < a ? t - a : 0) * 2 / innerHeight;
}
function fresh(crackT) { R.crackT = crackT; R.now = 0; R.blow = [1, 0, 0, 0]; R.front = -9; P.length = 0; }
function go(s) {
  if (s !== 'fall') { R.parts = null; R.shadow = 1; }
  if (s === 'title' || s === 'shelf') today = null; if (pending !== null) { applyLevel(pending); pending = null; }
  state = s; st = 0; document.body.dataset.state = s; showBanner(); document.body.classList.toggle('daily', !!today); if (s === 'flick' || s === 'title') document.body.classList.remove('locked');
  if (s === 'title') { mark(); piece.demo(); fresh(1); R.rot = 0; hint(''); A.level('music', .32, .5); }
  if (s === 'flick') {
    const pot = want(); names(); if (piece.v !== pot) { piece.set(pot, sample(pot)); Object.assign(R.cam, { zoom: 1.12 }); } else piece.clear();
    fresh(0); R.rot = 0; clock = 0; started = false; result = null; broke = false; hint('hFlick'); Object.assign(ptr, { down: false, on: false, id: null, turn: false }); spin = 0;
    for (const e of ['toDust', 'bar', 'cnt']) $(e).hidden = true;
  }
  if (s === 'fall') hint('');
  if (s === 'draw') { hint(piece.v.round ? 'hTurn' : 'hDraw'); R.crackT = 1; $('fill').style.transform = ''; $('bar').classList.remove('late'); $('bar').hidden = false; $('cnt').hidden = false; count(); }
  if (s === 'swap') { endStroke(); $('toDust').hidden = true; ptr.down = false; hint('hDust'); A.play('tap', .8, .8); }
  if (s === 'dust') { R.blow = [1, 0, 0, 1]; R.front = -9; }
  if (s === 'blow') { ptr.down = false; hint('hBlow'); $('bar').hidden = true; A.level('powder', 0); weak = 0; }
  if (s === 'reveal') hint('');
  if (s === 'shelf') { A.level('powder', 0); openShelf(); }
  framing(); document.body.classList.toggle('round', piece.v.round === true);
  if (s === 'result') { fillResult(); framing(); keep(); }
}
let hintKey = '';
function hint(k) { if (k === hintKey) return; hintKey = k; const e = $('hint'); e.classList.remove('in'); if (k) { e.dataset.t = k; e.textContent = t(k); void e.offsetWidth; e.classList.add('in'); } else { delete e.dataset.t; e.textContent = ''; } }

// ───────── 指・マウス ─────────
// a,b=器の表面の場所 p=その3D位置（器の向き） w,n=世界での位置と面の向き v=速さ
const ptr = { id: null, down: false, on: false, turn: false, a: 0, b: 0, p: [0, 0, 0], side: 0, w: [0, 1, 0], n: [0, 1, 0], v: 0, pool: 0, r: CFG.R_SLOW, last: 0, dir: [1, 0], path: 0, cx: 0, cy: 0, type: 'touch', re: 0, cr: 0 };
let trail = [], weak = 0, broke = false, fall = null, spin = 0;
const cv = $('gl');
/** 画面の点が指す、器の表面。描く時は、ひびに少し吸い付く */
function aim(cx, cy) {
  let h = null; const [ox, oy] = R.project([0, piece.v.cy, 0]), l = Math.hypot(ox - cx, oy - cy) || 1;
  for (const e of state === 'draw' ? CFG.EDGE_PX : [0]) { h = R.pick(cx + (ox - cx) / l * e, cy + (oy - cy) / l * e); if (h && h.paint && piece.v.inside(h.a, h.b)) break; h = null; } // ふちを少し外しても、器に触れたとみなす
  if (!h) return null;
  h.w = turn(h.p, R.rot); h.n = turn(h.n, R.rot);
  if (state === 'draw') {
    const [d, a, b] = piece.nearest(piece.v.pos(h.a, h.b), h.a, h.b), k = (ptr.type === 'mouse' ? CFG.ASSIST_MOUSE : CFG.ASSIST_TOUCH) * (1 - smooth(CFG.ASSIST_RANGE * .45, CFG.ASSIST_RANGE, d));
    h.a = mix(h.a, a, k); h.b = mix(h.b, b, k);
  }
  h.p = piece.v.pos(h.a, h.b); return h;
}
/** 粉を蒔く・吹く時の位置。器から外れていても、おおよその場所を返す */
function around(cx, cy) { const h = R.pick(cx, cy); if (h) return { w: turn(h.p, R.rot), n: turn(h.n, R.rot) }; return { w: R.plane(cx, cy), n: piece.v.round ? R.C.f.map(v => -v) : [0, 1, 0] }; }
const hover = h => { ptr.w = h.w; ptr.n = h.n; };

cv.addEventListener('pointerdown', e => { if (!again(e)) down(e); });
function down(e) {
  if (ptr.id !== null && ptr.down || e.button) return;
  A.unlock(); ptr.id = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch {}
  Object.assign(ptr, { down: true, turn: false, v: 0, last: e.timeStamp, path: 0, cx: e.clientX, cy: e.clientY, x0: e.clientX, y0: e.clientY, type: e.pointerType, first: null }); trail = [[e.timeStamp, e.clientX, e.clientY]];
  if (state === 'dust' || state === 'blow') return hover(around(e.clientX, e.clientY));
  const h = aim(e.clientX, e.clientY); if (h) { hover(h); ptr.first = h; }
  if (!h && piece.v.round && (state === 'flick' || state === 'draw')) ptr.turn = true;
  if (state === 'draw' && h) beginStroke(h);
}
cv.addEventListener('pointermove', e => {
  if (!R) return;
  if (!ptr.down) { if (e.pointerType === 'mouse') { ptr.type = 'mouse'; const h = state === 'draw' ? aim(e.clientX, e.clientY) || around(e.clientX, e.clientY) : around(e.clientX, e.clientY); hover(h); } return; }
  if (e.pointerId !== ptr.id) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const q of evs.length ? evs : [e]) move(q);
});
function up(e) {
  if (e.pointerId !== ptr.id) return; const wasTurn = ptr.turn; ptr.down = false; ptr.id = null; ptr.turn = false;
  if (state === 'flick' && ptr.first && !wasTurn) { const h = ptr.first; launch(h, ptr.cx - ptr.x0, ptr.cy - ptr.y0, 0); }
  if (state === 'draw') { endStroke(); if (piece.traced >= CFG.TRACE_DONE) go('swap'); }
  if (state === 'blow' && ptr.path > .12) { weak++; hint('hWeak'); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

/** 直前の動き（画面）から、長さと速さ（実寸）を出す */
function swipe(e, ms) {
  trail.push([e.timeStamp, e.clientX, e.clientY]); while (trail.length > 2 && e.timeStamp - trail[0][0] > ms) trail.shift();
  const [t0, x0, y0] = trail[0], dx = e.clientX - x0, dy = e.clientY - y0, l = Math.hypot(dx, dy) * R.unit; return { dx, dy, l, v: l / Math.max(.016, (e.timeStamp - t0) / 1000), mx: (e.clientX + x0) / 2, my: (e.clientY + y0) / 2 };
}
function move(e, auto) {
  const dx = e.clientX - ptr.cx, dy = e.clientY - ptr.cy, ds = Math.hypot(dx, dy) * R.unit, dt = Math.max(1, e.timeStamp - ptr.last) / 1000; if (ds < 1e-5 && !auto) return;
  ptr.cx = e.clientX; ptr.cy = e.clientY;
  if (ptr.turn) { const a = -dx * R.unit / piece.v.hw * CFG.TURN; R.rot += a; spin = mix(spin, a / dt, .4); ptr.last = e.timeStamp; ptr.path += ds; if (ptr.path > .25 && hintKey === 'hTurn') hint('hDraw'); return; }
  if (state === 'flick') {
    const s = swipe(e, 110), h = R.pick(s.mx, s.my); if (h) ptr.first = h; ptr.last = e.timeStamp;
    if (ptr.first && s.l > CFG.FLICK_DIST && s.v > CFG.FLICK_V0 * .6) launch(ptr.first, s.dx, s.dy, clamp((s.v - CFG.FLICK_V0) / (CFG.FLICK_V1 - CFG.FLICK_V0), 0, 1));
  } else if (state === 'draw') drawTo(e, dt);
  else if (state === 'dust') {
    ptr.v = mix(ptr.v, ds / dt, clamp(dt * 22, .08, 1)); ptr.last = e.timeStamp; const h = around(e.clientX, e.clientY), from = ptr.w, n = Math.max(1, Math.ceil(ds / .11));
    for (let i = 1; i <= n; i++) sprinkle(mix3(from, h.w, i / n), h.n, Math.min(1, ds / n / .11)); if (ds > .002) ptr.dir = [mix(ptr.dir[0], dx * R.unit / ds, .2), 0]; hover(h);
  } else if (state === 'blow') {
    const s = swipe(e, 130), need = weak > 2 ? .3 : 1; ptr.path += ds; ptr.last = e.timeStamp; const h = around(e.clientX, e.clientY); hover(h);
    if (s.l > CFG.BLOW_DIST * need && s.v > CFG.BLOW_V * need) return blowAway(s.dx, s.dy);
    if (Math.random() < .5) spawn(...h.w.map((v, i) => v + h.n[i] * .08), dx * R.unit * 9, .4, 0, .02, .6, GOLD[1], .7, 1);
  }
}
function drawTo(e, dt) {
  const h = aim(e.clientX, e.clientY); if (!h) { endStroke(); return; }
  if (piece.v.wrap) h.a += Math.round((ptr.a - h.a) / TAU) * TAU;
  const d = d3(h.p, ptr.p); ptr.last = e.timeStamp;
  if (!ptr.on) return beginStroke(h);
  if (h.side !== ptr.side && d > .12) { endStroke(); return beginStroke(h); } // ふちの向こう側へ飛んだ
  if (d < 1e-5) return;
  ptr.v = mix(ptr.v, d / dt, clamp(dt * 22, .08, 1)); ptr.path += d;
  const target = mix(CFG.R_SLOW, CFG.R_FAST, smooth(CFG.V_SLOW, CFG.V_FAST, ptr.v)), n = Math.max(1, Math.ceil(d / .006)); extraStroke(h, d);
  for (let i = 1; i <= n; i++) {
    ptr.r = mix(ptr.r, target, .07); if (ptr.v > CFG.POOL_V) ptr.pool = Math.max(0, ptr.pool - d / n / .07);
    const q = i / n; if (ptr.v > CFG.V_SKIP && Math.sin((ptr.path + q * d) * 40) > -.1) continue; // かすれ
    lay(mix(ptr.a, h.a, q), mix(ptr.b, h.b, q));
  }
  if (d > .002) { const o = turn([h.p[0] - ptr.p[0], 0, h.p[2] - ptr.p[2]], R.rot); ptr.dir = [mix(ptr.dir[0], o[0] / d, .2), mix(ptr.dir[1], o[2] / d, .2)]; }
  Object.assign(ptr, { a: h.a, b: h.b, p: h.p, side: h.side }); hover(h);
}
function lay(a, b) { if (piece.v.inside(a, b)) piece.stamp(a, b, ptr.r + ptr.pool * CFG.POOL_R, .38 + .62 * ptr.pool, clock); }
function beginStroke(h) {
  if (!started) { started = true; hint('hDraw'); document.body.classList.toggle('locked', !!today); }
  Object.assign(ptr, { on: true, pool: CFG.BEAD, r: CFG.R_SLOW * .7, v: 0, re: 0, cr: 0, a: h.a, b: h.b, p: h.p, side: h.side }); spin = 0; hover(h); piece.strokes++; count(); lay(h.a, h.b); A.play('tap', .25, 1.5); $('toDust').hidden = false;
}
function endStroke() { if (!ptr.on) return; ptr.on = false; A.level('brush', 0); }
// 描き直しや、ひびのない所の横断が続いたら、1筆ふやす
function extraStroke(h, d) {
  const step = (k, on, lim) => { if (!on) { ptr[k] = 0; return; } const a = ptr[k]; ptr[k] += d; if (a < lim && ptr[k] >= lim) { piece.strokes++; count(true); } };
  step('re', piece.painted_before(h.a, h.b, clock), CFG.RETRACE); step('cr', piece.nearest(h.p, h.a, h.b)[0] > CFG.SPILL_TOL, CFG.CROSS);
}
function count(pop) {
  const e = $('cnt'); e.textContent = `${t('strokes')} ${piece.strokes} / ${t('min', { n: piece.crack.min })}`; e.classList.toggle('over', piece.strokes > piece.crack.min);
  if (pop) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
}

// ───────── はじく・落ちる・割れる ─────────
/** 画面での向き → 机の上での向き */
const ground = (dx, dy) => { const y = piece.v.round ? dy : dy / Math.sin(R.cam.pitch * Math.PI / 180), l = Math.hypot(dx, y); return l < 4 ? null : [dx / l, 0, y / l]; };
function launch(h, dx, dy, s) { const w = turn(h.p, R.rot), l = Math.hypot(w[0], w[2]) || 1; flick(h.a, h.b, ground(dx, dy) || [-w[0] / l || 1, 0, -w[2] / l], s); } // 軽くたたいた時は、中心の向き
function flick(a, b, dir, s) {
  const o = piece.v.wrap ? dir : turn(dir, -R.rot); piece.set(piece.v, today ? today.crack : shatter(piece.v, a, b, o[0], o[2], s)); ptr.down = false; ptr.id = null;
  redo = { n: 0, old: null }; const v = piece.v, c = piece.crack.hit; fall = { dx: dir[0], dz: dir[2], s, hit: turn(v.pos(...c), R.rot) }; A.play('tap', .5 + .4 * s, v.wrap ? .85 : .7); go('fall');
}
/** 宙に浮いて落ち、割れて散り、すぐ元の形に集まる */
function fallStep() {
  const { dx, dz, s, hit } = fall, v = piece.v, T1 = CFG.FALL_TIME, T2 = T1 + CFG.SCATTER_TIME, T3 = T2 + CFG.GATHER_TIME, up = (.55 + .5 * s) * (v.wrap ? .45 : 1);
  if (st < T1) {
    const q = st / T1, h = Math.sin(q * Math.PI), a = h * (.25 + .3 * s);
    R.parts = [{ id: 0, m: pose([0, v.cy, 0], dz, -dx, a, 0, [dx * .12 * h, up * 4 * q * (1 - q), dz * .12 * h]) }]; R.shadow = 1 - .75 * h;
  } else if (st < T3) {
    if (!broke) {
      broke = true; R.crackT = 1; A.play('crack', .6 + .4 * s, (v.wrap ? 1.2 : v.id === 'platter' ? .9 : 1.05) - .14 * s); if (!CALM_MOTION) R.cam.shake = .6 + .8 * s;
      for (let i = 0; i < (MOBILE ? 36 : 90) * dense; i++) { const a = rand(0, TAU), q = rand(.4, 2.2); spawn(hit[0], hit[1] + .05, hit[2], Math.cos(a) * q, rand(.4, 2), Math.sin(a) * q, rand(.006, .022), .8, i % 3 ? [.62, .55, .44] : [.8, .75, .66], .95, 0); }
    }
    const o = st < T2 ? 1 - (1 - (st - T1) / (T2 - T1)) ** 3 : 1 - smooth(T2, T3 - .03, st), hop = st < T2 ? Math.sin((st - T1) / (T2 - T1) * Math.PI) * (.12 + .2 * s) : Math.sin(o * Math.PI) * .10;
    R.parts = piece.pieces.map((p, i) => {
      const c = turn(p.c, R.rot), big = p.size > .5, x = c[0] - (v.round ? 0 : hit[0] * .5), z = c[2] - (v.round ? 0 : hit[2] * .5), l = Math.hypot(x, z) || 1, w = ((i * 37) % 11 / 10 - .5), small = v.wrap && !big, k = (small ? .42 + .25 * s : v.round ? .24 + .22 * s : .13 + .20 * s) * o * (big && v.round ? .22 : 1), sx = small ? (.34 + .16 * s) * o * (i % 2 ? 1 : -1) : 0;
      return { id: p.id, m: pose(c, z, -x, -(.05 + .10 * s + (small ? .34 : v.round && !big ? .22 : 0)) * o * (1 + w), w * .7 * o * (big && v.round ? .2 : 1), [x / l * k + sx, hop * (1 + w * .6) * (big && v.round ? .3 : 1), z / l * k]) };
    }); R.shadow = .8;
  } else { A.play('tap', .5, 1.3); go('draw'); }
}

// ───────── 粉と息 ─────────
function sprinkle(w, n, k) {
  if (Math.hypot(w[0], w[1] - piece.v.cy, w[2]) > piece.v.hw + 1) return;
  piece.dust(turn(w, -R.rot), clock, CFG.DUST_AMOUNT * k); const o = w.map((v, i) => v + n[i] * .22);
  for (let i = Math.ceil((MOBILE ? 4 : 12) * dense); i--;) { const a = rand(0, TAU), r = rand(0, .28); spawn(o[0] + Math.cos(a) * r, o[1] + rand(.05, .3), o[2] + Math.sin(a) * r, rand(-.2, .2), rand(-.6, 0), rand(-.2, .2), rand(.006, .017), .7, GOLD[i % 3], .95); }
  if (Math.random() < .35) spawn(...o, rand(-.2, .2), .12, rand(-.2, .2), .30, .8, HAZE, .07, 3);
}
$('toDust').onclick = () => { if (state === 'draw') go('swap'); };
let bdir = [1, 0, 0], chimed = false, revealT = CFG.REVEAL_TIME;
function blowAway(dx, dy) { // いちばんの見せ場
  const v = piece.v, l = Math.hypot(dx, dy) || 1, { r, u } = R.C; bdir = v.round ? [0, 1, 2].map(i => r[i] * dx / l - u[i] * dy / l) : ground(dx, dy) || [1, 0, 0];
  chimed = false; ptr.down = false; result = piece.score(); if (redo.n) result.redo = redo.n; if (today) finishDaily(); revealT = CFG.REVEAL_TIME + (v.round ? 1.2 : 0);
  if (v.round) { rot0 = R.rot; const f = (v.wrap ? Math.PI / 2 : -Math.PI / 2) - piece.facing(); rot1 = f + Math.ceil((rot0 + 4.6 - f) / TAU) * TAU; } else rot0 = rot1 = 0;
  go('reveal'); A.play('blow'); A.level('music', .12, .1);
}
/** 前線の近くにある、器の表面の点を1つ選ぶ */
function onFront(f) { const v = piece.v; for (let i = 0; i < 14; i++) { const x = Math.random() * PN | 0, y = Math.random() * PN | 0, k = (y * PN + x) * 3; if (!v.wrap) { const [a, b] = v.ab(x, y, PN, PN); if (a * a + b * b > 1) continue; } const w = turn([v.Q[k], v.Q[k + 1], v.Q[k + 2]], R.rot), s = dot(w, bdir) - f; if (s > -.15 && s < .2) return w; } return null; }

// ───────── 毎フレーム ─────────
let skipped = false;
let prev = 0, skip = false, pending = null;
// 1枚を描く間隔を測り、遅ければ画質を1段下げる。題名の画面で先に測るので、遊び始める時には決まっていることが多い
const meter = { sum: 0, n: 0, first: 0, base: 0, off: false, calm: false };
function applyLevel(n) { R.setLevel(n); dense = CFG.QUALITY[n].parts; maxP = Math.round(R.max * dense); meter.sum = 0; meter.n = -8; }
function measure(raw) {
  if (meter.off || pending !== null || raw > .25) return; if (++meter.n <= 0) return; meter.sum += raw; if (meter.n < 40) return;
  const avg = meter.sum / meter.n, last = CFG.QUALITY.length - 1; meter.sum = meter.n = 0; if (avg <= CFG.SLOW_FRAME) { meter.calm = true; return; }
  if (!meter.first) { meter.first = avg; meter.base = R.level; }
  if (R.level < last) { const n = R.level + 1; if (state !== 'title' && !!CFG.QUALITY[n].lite !== !!CFG.QUALITY[R.level].lite) pending = n; else applyLevel(n); } // 描く計算の入れ替えは一瞬止まるので、場面の変わり目で
  else { meter.off = meter.calm = true; if (avg > meter.first * .9 && avg > .032 && avg < .035) applyLevel(meter.base); } // 省電力で毎秒30枚に抑えられているだけなら、下げても変わらないので元に戻す
  store.set('level', R.level);
}
/** 最初の段。前回の記録か、端末の持つ情報から決める */
function firstLevel() { const s = store.get('level'); if (s !== null) return clamp((+s | 0) - 1, 0, CFG.QUALITY.length - 1); const m = navigator.deviceMemory || 8, c = navigator.hardwareConcurrency || 8; return MOBILE && (m <= 2 || c < 4) ? 2 : MOBILE && m <= 4 ? 1 : 0; }
function frame(now) {
  if (TEST) return;
  requestAnimationFrame(frame); if (state === 'shelf') { prev = now; return; }
  if (paused) { prev = now; R.draw(stepParts(0)); return; }
  if (MOBILE && meter.calm && (state === 'title' || state === 'result') && (skip = !skip)) return; // 動きの少ない画面では、スマホは半分の回数だけ描く
  const raw = (now - prev) / 1000, dt = Math.min(.05, raw); prev = now; st += dt; update(dt, now / 1000);
  R.draw(stepParts(dt));
  if (state !== 'load' && !(skipped && (state === 'title' || state === 'result'))) measure(raw); skipped = MOBILE && meter.calm;
}
function update(dt, T) {
  const v = piece.v, c = R.cam, k = 1 - Math.exp(-dt * 5); for (const q in camT) c[q] = mix(c[q], camT[q], k);
  c.shake = Math.max(0, c.shake - dt * 2.5);
  const calm = state === 'title' || state === 'result' || state === 'load';
  c.yaw = mix(c.yaw, calm && !v.round ? Math.sin(T * .22) * .16 : 0, k);
  if (calm && v.round) R.rot = rot1 + Math.sin(st * .5) * .75;
  // 光
  const z = v.round ? 2.0 : -1.25; let L = v.light, amb = .5;
  if (calm) { L = [Math.sin(T * .42) * 1.5, v.round ? 2.1 : 1.7, z]; amb = .3; }
  if (state === 'reveal') { const q = clamp((st - .25) / (revealT - .3), 0, 1), e = q * q * (3 - 2 * q); amb = .26; L = [mix(-1.9, 1.15, e), v.round ? 2.0 : 1.65, z]; }
  const lk = 1 - Math.exp(-dt * (state === 'reveal' ? 6 : 2)); R.light = mix3(R.light, L, lk); R.amb = mix(R.amb, amb, lk); R.dim = mix(R.dim, state === 'reveal' || calm ? .62 : 1, lk);

  if (state === 'fall') fallStep();
  if ((state === 'draw' && started) || state === 'dust') {
    clock += dt; R.now = clock;
    const left = clamp(1 - clock / CFG.DRY, 0, 1); $('fill').style.transform = `scaleX(${left})`; $('bar').classList.toggle('late', left < .3);
  }
  if (v.round && !ptr.turn && Math.abs(spin) > .02) { R.rot += spin * dt; spin *= Math.exp(-dt * 5); } // 手を離しても少し回る
  if (state === 'draw') {
    if (ptr.on) {
      if (v.round) follow(dt, v);
      const idle = nowMs() - ptr.last > 50; if (idle) ptr.v *= Math.exp(-dt * 14);
      if (ptr.on && ptr.v < CFG.POOL_V) { ptr.pool = Math.min(1, ptr.pool + dt / CFG.POOL_TIME); ptr.r = mix(ptr.r, CFG.R_SLOW, .1); lay(ptr.a, ptr.b); }
      A.level('brush', ptr.on ? clamp(ptr.v * .5, 0, .55) : 0, .05, clamp(.8 + ptr.v * .15, .8, 1.4));
    }
    if (clock > CFG.MAX_DRAW) go('swap');
  }
  if (state === 'swap' && st > .5) go('dust');
  if (state === 'dust') {
    if (nowMs() - ptr.last > 60) ptr.v *= Math.exp(-dt * 12);
    if (v.round && ptr.down) R.rot += CFG.DUST_SPIN * dt * clamp(ptr.v * .5, 0, 1); // 器を回しながら蒔く
    A.level('powder', ptr.down ? clamp(ptr.v * .3, 0, .8) : 0);
    if (piece.coverage() >= CFG.DUST_DONE) { piece.stick(clock, true); go('settle'); }
  }
  if (state === 'settle') { piece.settle(1 - Math.exp(-dt * 9)); A.level('powder', 0, .15); if (st > .45) { piece.settle(1); go('blow'); } }
  if (state === 'reveal') {
    const E = Math.max(v.hw, v.round ? v.top_ / 2 : 0) + .65, q = clamp(st / CFG.BLOW_TIME, 0, 1), f = dot([0, v.cy, 0], bdir) + mix(-E, E + .1, q * (1.6 - .6 * q)); R.blow = [...bdir, q < 1 ? 1 : 0]; R.front = f;
    if (v.round) R.rot = mix(rot0, rot1, smooth(.7, revealT - .2, st));
    if (q < 1) {
      for (let i = Math.round((MOBILE ? 420 : 1500) * dense * dt); i--;) { const w = onFront(f); if (!w) continue; const s = rand(1.6, 4.6); spawn(w[0], w[1] + .02, w[2], bdir[0] * s + rand(-.4, .4), bdir[1] * s + rand(.2, 1.8), bdir[2] * s + rand(-.4, .4), rand(.006, .02), rand(.5, 1.2), GOLD[i % 3], 1, 1); }
      for (let i = 0; i < 2; i++) { const w = onFront(f); if (w && w[1] > (v.round ? .35 : 0)) spawn(w[0], w[1] + .05, w[2], bdir[0] * 2.4, bdir[1] * 2.4 + .5, bdir[2] * 2.4, rand(.25, .5), .7, HAZE, .10, 3); }
    }
    if (st > .55 && !chimed) { chimed = true; A.play('gold', .25 + .65 * result.gold / 100); }
    if (st > .8 && Math.random() < dt * (MOBILE ? 9 : 16)) { const i = piece.painted[Math.random() * piece.painted.length | 0]; if (i !== undefined && piece.lac[i + 3] > 200 && piece.lac[i] > 135) { const j = (i >> 2) * 3, w = turn([v.P[j], v.P[j + 1], v.P[j + 2]], R.rot); if (!v.wrap || w[2] > 0) spawn(w[0] * 1.02, w[1] + .02, w[2] * 1.02, 0, .03, 0, rand(.03, .07), .5, [1, .92, .7], .8, 2); } }
    if (st > revealT) { A.level('music', .32, 1.5); go('result'); }
  }
  tool(dt, T);
}
/** 描いている所が横へ行きすぎたら、器がひとりでに回って正面へ戻す */
function follow(dt, v) {
  const [x, , z] = ptr.w, inner = ptr.side === 0, a = Math.atan2(x, inner ? -z : z), from = inner ? 1.9 : CFG.FOLLOW_FROM, over = Math.abs(a) - from; if (over <= 0 || Math.hypot(x, z) < v.hw * .35) return;
  R.rot += Math.sign(a) * (inner ? -1 : 1) * Math.min(1.5, over * CFG.FOLLOW_SPEED) * dt; if (ptr.down) move({ clientX: ptr.cx, clientY: ptr.cy, timeStamp: nowMs() }, true);
}
function tool(dt, T) {
  const v = piece.v, kind = state === 'draw' ? 'brush' : state === 'swap' || state === 'dust' ? 'duster' : null, o = R.tool || (R.tool = { a: 0, pos: [0, 1, 0], dir: [.5, .8, .1] }), { r, u } = R.C;
  if (!kind) { o.a = Math.max(0, o.a - dt * 6); return; }
  if (o.kind !== kind) { o.kind = kind; o.pos = [v.hw * 1.2, v.cy + 1.2, .6]; o.a = 0; if (kind === 'duster') { ptr.w = [0, v.round ? v.cy : .1, v.wrap ? v.hw : 0]; ptr.n = v.wrap ? [0, .2, 1] : [0, 1, 0]; } else if (MOBILE) { ptr.w = v.wrap ? [v.hw * .75, v.top_ * .75, v.hw * .7] : [.55, v.cy + .05, -.35]; ptr.n = v.wrap ? [.6, 0, .8] : [0, 1, 0]; } }
  const touch = ptr.down && !ptr.turn, hov = touch ? (kind === 'brush' ? .003 : .20) : .26 + .03 * Math.sin(T * 2.2), f = 1 - Math.exp(-dt * (touch ? 45 : 12)); o.pos = mix3(o.pos, ptr.w.map((p, i) => p + ptr.n[i] * hov), f);
  const lean = clamp(ptr.v * .06, 0, .25) * (touch ? 1 : 0), { f: fw } = R.C, nn = v.wrap ? ptr.n.map((q, i) => q * .35 - fw[i] * .55) : ptr.n, D = kind === 'brush' ? [0, 1, 2].map(i => nn[i] * .8 + r[i] * (.52 + ptr.dir[0] * lean) + u[i] * (v.wrap ? .35 : .2)) : [0, 1, 2].map(i => nn[i] * .8 + r[i] * (.42 - ptr.dir[0] * lean * 1.5) + (v.wrap ? u[i] * .3 : 0));
  o.dir = mix3(o.dir, D, 1 - Math.exp(-dt * 12)); o.a = Math.min(1, o.a + dt * 5);
}

// ───────── 結果 ─────────
const KAN = '〇一二三四五六七八九十'.split('');
const strokesText = n => lang === 'ja' ? (n <= 10 ? KAN[n] : n) + '筆' : String(n);
function scenery(r) {
  if (r.gold < 45) return 'mist'; if (r.spill > 18) return 'light'; if (r.strokes > r.min + 2) return 'star'; if (r.dull > .3) return 'dusk';
  return r.gold >= 92 && r.strokes <= r.min && r.spill <= 5 ? 'river' : 'moon';
}
const statText = r => lang === 'ja' ? `${strokesText(r.strokes)}、金の付き${r.gold}%` : `${t('strokes')}: ${r.strokes}  ·  ${t('gold')}: ${r.gold}%`;
const redoText = r => r.redo ? t('redos', { n: r.redo }) : '';
const itemText = r => `${fullTitle()}\n${potText(r)}${lang === 'ja' ? `「${t(scenery(r))}」` : ` – ${t(scenery(r))}\n`}${[statText(r), redoText(r)].filter(Boolean).join(lang === 'ja' ? '、' : '  ·  ')}`;
function stats(e, r) {
  e.innerHTML = '';
  for (const [k, val, sub] of [['strokes', strokesText(r.strokes), t('min', { n: r.min })], ['gold', r.gold + '%'], ['spill', r.spill + '%']]) { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = t(k); if (sub) dt.append(document.createElement('br'), sub); dd.textContent = val; if (k === 'strokes' && r.strokes <= r.min) dd.className = 'best'; d.append(dt, dd); e.append(d); }
}
function fillResult() { const r = result; $('rPot').textContent = potText(r); $('rDay').textContent = r.day ? dayNote(r) : redoText(r); $('bRedo').hidden = !Ads.canReward || !!r.day || scenery(r) === 'river' || redo.n >= CFG.REDO_MAX; $('rName').textContent = t(scenery(r)); stats($('rStats'), r); }
/** できた器を棚に残し、シェア用の絵を用意する */
function keep() {
  const r = result, v = piece.v, f = piece.facing(), front = v.round ? Math.PI / 2 - f : 0;
  offer = { text: itemText(r), blob: null }; const mine = offer, img = R.snapshot(MOBILE ? 800 : 1080, v.round && !v.wrap ? -Math.PI / 2 - f : front);
  card(r, (g, W) => g.drawImage(img, 0, 0, W, W)).toBlob(b => mine.blob = b, 'image/jpeg', .9);
  const id = Date.now(), old = redo.old; redo.old = id; const cut = R.cutout(MOBILE ? 440 : 560, front); saving = new Promise(ok => cut.toBlob(async b => { if (b) { await Shelf.save({ id, ...r, w: cut.world, blob: b }); if (old) await Shelf.remove(old); } ok(); }, 'image/png'));
}
let saving = Promise.resolve();
const INK = '#120f0e';
function paper(H = 1350) { const c = document.createElement('canvas'); c.width = 1080; c.height = H; const g = c.getContext('2d'); g.fillStyle = INK; g.fillRect(0, 0, 1080, H); g.direction = RTL.includes(lang) ? 'rtl' : 'ltr'; g.textAlign = 'center'; return [c, g]; }
function line(g, s, y, size, col, f = getComputedStyle(document.body).fontFamily) { do g.font = `${size}px ${f}`; while (g.measureText(s).width > 980 && (size -= 2) > 14); g.fillStyle = col; g.fillText(s, 540, y); }
const titleFont = () => getComputedStyle($('ttl')).fontFamily;
function card(r, paint) {
  const [c, g] = paper(); paint(g, 1080); const gr = g.createLinearGradient(0, 900, 0, 1060); gr.addColorStop(0, INK + '00'); gr.addColorStop(1, INK); g.fillStyle = gr; g.fillRect(0, 900, 1080, 160); g.fillStyle = INK; g.fillRect(0, 1050, 1080, 300);
  line(g, potText(r), 1062, 34, '#b3a794'); line(g, t(scenery(r)), 1142, 74, '#e9bd62'); line(g, statText(r), 1212, 42, '#efe6d8'); line(g, t('title').split('|')[0], 1295, 40, '#a89a86', titleFont()); return c;
}

// ───────── シェア ─────────
let offer = null, toastT;
function toast(k) { const e = $('toast'); e.textContent = t(k); e.classList.add('in'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('in'), 1800); }
const shareText = () => `${offer.text}\n#techgym`; // 共有文は、どの共有先でもここを通る
const shareUrl = () => `${URL_}?lang=${lang}`;
async function share() {
  A.play('tap', .6); if (!offer) return; const { blob } = offer, text = shareText(), url = shareUrl(), file = blob && new File([blob], 'kintsugi.jpg', { type: 'image/jpeg' });
  if (Ads.NATIVE) return nativeShare(`${text}\n${url}`, blob);
  if (navigator.share) {
    const d = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text: `${text}\n${url}` } : { text, url };
    try { await navigator.share(d); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const q = encodeURIComponent; $('sX').href = `https://x.com/intent/post?text=${q(text)}&url=${q(url)}`; $('sF').href = `https://www.facebook.com/sharer/sharer.php?u=${q(url)}`; $('dShare').showModal();
}
/** アプリでは Android の共有メニューを出す。絵は、端末の一時置き場に書いてから渡す */
async function nativeShare(text, blob) {
  let files; if (blob) try {
    const data = await new Promise((ok, ng) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = ng; f.readAsDataURL(blob); });
    files = [(await Ads.plugin('Filesystem').writeFile({ path: 'kintsugi.jpg', data, directory: 'CACHE' })).uri];
  } catch (e) { console.warn('share image', e); }
  try { await Ads.plugin('Share').share({ title: fullTitle(), text, ...files && { files } }); } catch {} // 閉じただけの時も、ここへ来る
}
for (const id of ['bShare', 'iShare', 'bShelfShare']) $(id).onclick = share;
$('sCopy').onclick = async () => {
  const s = `${shareText()}\n${shareUrl()}`;
  try { await navigator.clipboard.writeText(s); } catch { const a = document.createElement('textarea'); a.value = s; $('dShare').append(a); a.select(); document.execCommand('copy'); a.remove(); }
  $('dShare').close(); toast('copied');
};
$('sSave').onclick = () => { if (!offer?.blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(offer.blob); a.download = 'kintsugi.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };

// ───────── 棚 ─────────
let urls = [], from = 'title', shelfOffer = null;
const potW = it => it.w * byId(it.v).shelf.size * 40; // 棚の1区画の幅に対する割合(%)。器どうしの大きさの比を保つ
async function openShelf() {
  await saving; const items = await Shelf.list(); if (state !== 'shelf') return; urls.forEach(u => URL.revokeObjectURL(u)); urls = []; const box = $('rack'); box.innerHTML = ''; $('empty').hidden = items.length > 0; $('bShelfShare').hidden = !items.length;
  const slots = Math.max(9, Math.ceil(items.length / 3) * 3);
  for (let i = 0; i < slots; i++) {
    const it = items[i], c = document.createElement(it ? 'button' : 'div'); c.className = 'slot';
    if (it) { const im = new Image(), u = URL.createObjectURL(it.blob); urls.push(u); im.src = u; im.alt = ''; im.loading = 'lazy'; im.style.width = potW(it) + '%'; const s = document.createElement('span'); s.textContent = it.day ? `${dateText(it.day)} ${t(scenery(it))}` : t(scenery(it)); c.append(im, s); c.setAttribute('aria-label', `${potText(it)} ${t(scenery(it))}`); c.onclick = () => openItem(it, u); }
    box.append(c);
  }
  shelfOffer = offer = { text: `${fullTitle()}\n${t('shelf')}: ${items.length}`, blob: null }; if (items.length) shelfCard(items.slice(0, 9)).then(c => { const mine = shelfOffer; c.toBlob(b => mine.blob = b, 'image/jpeg', .9); });
}
const load = src => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ng; i.src = src; });
async function shelfCard(items) { // 棚をそのまま1枚の絵にする
  const rows = Math.ceil(items.length / 3), [c, g] = paper(rows * 340 + 330); line(g, t('shelf'), 110, 64, '#e9bd62');
  for (let y = 0; y < rows; y++) {
    const Y = 150 + (y + 1) * 340 - 40; let gr = g.createLinearGradient(0, Y - 300, 0, Y); gr.addColorStop(0, '#1a1310'); gr.addColorStop(1, '#33241a'); g.fillStyle = gr; g.fillRect(40, Y - 300, 1000, 300); g.fillStyle = '#6b4a30'; g.fillRect(24, Y, 1032, 10); g.fillStyle = '#3c281a'; g.fillRect(24, Y + 10, 1032, 18);
    for (let x = 0; x < 3; x++) { const it = items[y * 3 + x]; if (!it) continue; const u = URL.createObjectURL(it.blob), im = await load(u), w = 320 * potW(it) / 100, h = w * im.height / im.width; g.save(); g.shadowColor = '#000c'; g.shadowBlur = 24; g.shadowOffsetX = 10; g.shadowOffsetY = 6; g.drawImage(im, 210 + x * 330 - w / 2, Y - h + 3, w, h); g.restore(); URL.revokeObjectURL(u); }
  }
  line(g, t('title').split('|')[0], c.height - 60, 48, '#a89a86', titleFont()); return c;
}
function openItem(it, u) {
  A.play('tap', .4, 1.2); $('iImg').hidden = !u; if (u) $('iImg').src = u; $('iPot').textContent = potText(it); $('iDay').textContent = it.day === dayNo() ? dayNote(it) : redoText(it); $('iName').textContent = t(scenery(it)); stats($('iStats'), it); $('dItem').showModal(); offer = { text: itemText(it), blob: null }; const mine = offer;
  if (u) load(u).then(im => card(it, (g, W) => { const gr = g.createRadialGradient(540, 420, 60, 540, 520, 760); gr.addColorStop(0, '#4a3526'); gr.addColorStop(1, INK); g.fillStyle = gr; g.fillRect(0, 0, W, W); const k = Math.min(860 / im.width, 820 / im.height), w = im.width * k, h = im.height * k; g.shadowColor = '#000'; g.shadowBlur = 50; g.shadowOffsetY = 18; g.drawImage(im, 540 - w / 2, 520 - h / 2, w, h); g.shadowColor = 'transparent'; }).toBlob(b => mine.blob = b, 'image/jpeg', .9));
}
$('dItem').addEventListener('close', () => { offer = shelfOffer; });

// ───────── ボタン ─────────
// 二度押しの2回目が、切り替わった次の画面に当たらないようにする
let tap = { t: -1e9, x: 0, y: 0, el: null }; const again = e => (e.type !== 'click' || e.detail) && e.timeStamp - tap.t < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 24;
addEventListener('click', e => { if (e.detail && again(e) && e.target.closest('button, a') !== tap.el) { e.stopPropagation(); e.preventDefault(); } }, true);
const shown = el => { const s = el.closest('.scr'); return !s || s.id === (state === 'load' ? 'title' : state); };
const press = (id, f) => $(id).addEventListener('click', e => { if (!shown(e.currentTarget)) return; tap = { t: e.timeStamp, x: e.clientX, y: e.clientY, el: e.currentTarget }; A.unlock(); A.play('tap', .6); f(); });
// 広告を出す場面では、広告が閉じてから次へ進む。ウェブ版では、そのまますぐ進む
let busy = false;
const withAd = f => { if (busy) return; if (!Ads.available) return f(); busy = true; Ads.interstitial().catch(() => {}).then(() => { busy = false; f(); }); };
const quit = () => { endStroke(); A.level('powder', 0); go('title'); };
press('bStart', () => withAd(() => go('flick'))); press('bDaily', () => doneToday() ? openDaily() : withAd(openDaily)); press('bAgain', () => withAd(() => go('flick'))); press('bNext', () => withAd(() => { choose(VESSELS[(VESSELS.indexOf(piece.v) + 1) % VESSELS.length]); go('flick'); }));
press('bHome', () => withAd(() => go('title'))); press('bBack', () => Ads.NATIVE ? pause() : quit());
press('bShelf', () => go('shelf')); press('bShelf2', () => go('shelf')); press('bShelfBack', () => go('title')); press('bShelfPlay', () => withAd(() => go('flick')));
press('bRedo', async () => { // 同じ器の同じひびを、塗るところからやり直す。棚の器は、直し終えた時に入れ替わる
  if (busy) return; busy = true; const r = await Ads.rewarded().catch(() => 'unavailable'); busy = false; if (r === 'unavailable') return toast('noad'); if (r !== 'rewarded') return;
  await saving; const { v, crack } = piece; redo.n++; if (cur !== v) choose(v); go('flick'); piece.set(v, crack); go('draw');
});
press('bHow', () => { $('dHow').showModal(); $('dHow').scrollTop = 0; }); $('dHow').addEventListener('close', () => withAd(() => {})); press('bLang', () => $('dLang').showModal());
const mute = () => document.body.classList.toggle('muted', A.isMuted()); $('bMute').onclick = () => { A.setMuted(!A.isMuted()); A.unlock(); mute(); $('bMute').setAttribute('aria-pressed', A.isMuted()); }; mute();
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'dPause' || e.target.closest('.x')) d.close(); }));
document.addEventListener('visibilitychange', () => { A.pause(document.hidden || paused || Ads.showing); if (state === 'title') mark(); if (document.hidden) { if (Ads.NATIVE && !Ads.showing) pause(); endStroke(); ptr.down = false; ptr.id = null; ptr.turn = false; } });

// ───────── 一時停止と、アプリだけの動き ─────────
/** 遊んでいる途中で止める。描き始めた「今日の一椀」は1日1回なので、題名へは戻れない */
function pause() {
  if (paused || !playing()) return; paused = true; endStroke(); Object.assign(ptr, { down: false, on: false, id: null, turn: false }); A.pause(true); showBanner();
  $('pHome').hidden = document.body.classList.contains('locked'); leave = false; $('dPause').showModal();
}
$('pHome').onclick = () => { leave = true; $('dPause').close(); };
$('dPause').addEventListener('close', () => withAd(() => { paused = false; A.pause(document.hidden); showBanner(); ptr.last = nowMs(); if (leave) quit(); }));
if (Ads.NATIVE) {
  $('appInfo').hidden = false; $('ver').textContent = window.APP_VERSION || '';
  Ads.initDone.then(() => { $('adSet').hidden = !Ads.privacyRequired; }); $('adSet').onclick = Ads.privacyOptions;
  const app = Ads.plugin('App'); app?.addListener('backButton', async () => {
    if (busy || Ads.showing) return; const d = document.querySelector('dialog[open]'); if (d) return d.close();
    if (playing()) return pause(); if (state === 'shelf') return go('title'); if (state === 'result') await saving; app.exitApp();
  });
}
addEventListener('contextmenu', e => { if (e.target === cv) e.preventDefault(); });
addEventListener('resize', () => { if (R) { R.resize(); framing(); } });

// ───────── 読み込み ─────────
(async () => {
  try { piece = new Piece(); piece.demo(); R = new Renderer(cv, piece, MOBILE, firstLevel()); } catch (e) { console.error(e); $('loading').textContent = t('err'); return; }
  cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => location.reload());
  dense = CFG.QUALITY[R.level].parts; maxP = Math.round(R.max * dense); framing(); Object.assign(R.cam, camT); prev = performance.now(); requestAnimationFrame(frame);
  await Promise.all([A.loadAudio(p => $('lbar').style.transform = `scaleX(${p})`), document.fonts?.load('40px Yuji', '金継ぎ一筆').catch(() => {})]);
  go('title');
})();
/* test:start */
if (TEST) window.__g = {
  get s() { return { state, clock, traced: piece.traced, cov: piece.coverage(), result }; }, get R() { return R; }, piece: () => piece, get crack() { return piece.crack; }, flick, level: n => applyLevel(n), measure, meter,
  tick(ms) { for (; ms > 0; ms -= 16) { vt += 16; st += .016; update(.016, vt / 1000); R.camera(R.c.width, R.c.height); this.n = stepParts(.016); } },
  finish(r) { result = r; go('result'); }, draw() { R.draw(this.n || 0); },
  ev(k, x, y, type = 'touch') { const e = { clientX: x, clientY: y, timeStamp: vt, pointerId: 1, pointerType: type, button: 0 }; (k === 'move' ? move : k === 'down' ? down : up)(e); },
};
/* test:end */

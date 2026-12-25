// ひび生成の検査。使い方: node tools/test-cracks.mjs
import { shatter, sample, minStrokes } from '../js/cracks.js'; import { VESSELS } from '../js/vessels.js'; import { trails } from './trails.mjs';
const ok = (c, m) => { if (!c) { console.error('NG', m); process.exitCode = 1; } };
ok(minStrokes(2, [{ a: 0, b: 1 }]) === 1, '線1本'); ok(minStrokes(4, [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 0, b: 3 }]) === 2, 'Y字'); ok(minStrokes(3, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 0 }]) === 1, '輪'); ok(minStrokes(5, [1, 2, 3, 4].map(b => ({ a: 0, b }))) === 2, '十字'); ok(minStrokes(4, [{ a: 0, b: 1 }, { a: 2, b: 3 }]) === 2, '離れた2本'); ok(sample().min === 2, '見本');
for (const v of VESSELS) for (const [name, s0, s1] of [['弱', 0, .3], ['中', .3, .7], ['強', .7, 1]]) {
  const h = {}, L = []; let fb = 0, tr = 0, ms = 0; const shapes = new Set(), n = 200;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()), d = Math.random() * 7, arg = [v, v.wrap ? a : Math.cos(a) * r, v.wrap ? Math.random() : Math.sin(a) * r, Math.cos(d), Math.sin(d), s0 + (s1 - s0) * Math.random()], t = performance.now(), g = shatter(...arg); ms = Math.max(ms, performance.now() - t);
    h[g.min] = (h[g.min] || 0) + 1; L.push(g.length); fb += !!g.fallback; tr = Math.max(tr, g.tries || 0); shapes.add(JSON.stringify(g.nodes)); const T = trails(g); ok(T.length === g.min, `${v.id} 道順 ${T.length} != 最少 ${g.min}`);
    for (const l of T) for (let j = 1; j < l.length; j++) { const p = v.pos(...l[j]), q = v.pos(...l[j - 1]); ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < .2, v.id + ' 道順が飛ぶ'); }
    if (i < 5) ok(JSON.stringify(shatter(...arg)) === JSON.stringify(g), '再現しない');
  }
  L.sort((a, b) => a - b); console.log(v.id, name, '最少', JSON.stringify(h), '長さ', L[0].toFixed(1), L[n >> 1].toFixed(1), L[n - 1].toFixed(1), '種類', shapes.size, '予備', fb, '試行', tr, 'ms', ms.toFixed(0));
}
// 見た位置と触った位置が一致するか
for (const v of VESSELS) { let e = 0; for (let i = 0; i < 300; i++) { const a = v.wrap ? Math.random() * 6 : (Math.random() - .5) * 1.3, b = v.wrap ? .05 + Math.random() * .9 : (Math.random() - .5) * 1.3, p = v.pos(a, b), n = v.wrap ? [Math.cos(a), 0, Math.sin(a)] : [0, 1, 0], o = p.map((q, k) => q + n[k] * .3), h = v.hit(o, n.map(q => -q)); if (!h) { e = 9; continue; } e = Math.max(e, Math.hypot(...h.p.map((q, k) => q - p[k]))); const w = v.pos(h.a, h.b); e = Math.max(e, Math.hypot(...w.map((q, k) => q - p[k]))); } console.log(v.id, '触る位置のずれ', e.toFixed(4)); ok(e < .02, v.id + ' ずれ'); }

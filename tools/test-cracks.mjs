// ひび生成の検査。使い方: node tools/test-cracks.mjs
import { shatter, sample, minStrokes } from '../js/cracks.js'; import { trails } from './trails.mjs';
const ok = (c, m) => { if (!c) { console.error('NG', m); process.exitCode = 1; } };
ok(minStrokes(2, [{ a: 0, b: 1 }]) === 1, '線1本'); ok(minStrokes(4, [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 0, b: 3 }]) === 2, 'Y字'); ok(minStrokes(3, [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 0 }]) === 1, '輪'); ok(minStrokes(5, [1, 2, 3, 4].map(b => ({ a: 0, b }))) === 2, '十字'); ok(sample().min === 2, '見本');
for (const [name, s0, s1] of [['弱', 0, .3], ['中', .3, .7], ['強', .7, 1]]) {
  const h = {}, L = []; let fb = 0, tr = 0, ms = 0; const shapes = new Set(), n = 700;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 7, r = Math.sqrt(Math.random()), d = Math.random() * 7, arg = [Math.cos(a) * r, Math.sin(a) * r, Math.cos(d), Math.sin(d), s0 + (s1 - s0) * Math.random()], t = performance.now(), g = shatter(...arg); ms = Math.max(ms, performance.now() - t);
    h[g.min] = (h[g.min] || 0) + 1; L.push(g.length); fb += !!g.fallback; tr = Math.max(tr, g.tries || 0); shapes.add(JSON.stringify(g.nodes)); const T = trails(g); ok(T.length === g.min, `道順 ${T.length} != 最少 ${g.min}`);
    for (const l of T) for (let j = 1; j < l.length; j++) ok(Math.hypot(l[j][0] - l[j - 1][0], l[j][1] - l[j - 1][1]) < .16, '道順が飛ぶ');
    if (i < 20) ok(JSON.stringify(shatter(...arg)) === JSON.stringify(g), '再現しない');
  }
  L.sort((a, b) => a - b); console.log(name, '最少の筆数', h, '長さ', L[0].toFixed(1), L[n >> 1].toFixed(1), L[n - 1].toFixed(1), '種類', shapes.size, '予備', fb, '最大試行', tr, '最長ms', ms.toFixed(0));
}

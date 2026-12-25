// 多くのひびを自動で描き、筆数の数え方を検査する。使い方: node tools/test-strokes.mjs（手元のサーバーが必要）
import { createRequire } from 'module'; import { readFileSync } from 'fs'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await (await b.newContext(devices['iPhone 13'])).newPage(); p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto((process.env.URL_ || 'http://localhost:8123/') + '?test&lang=ja'); await p.waitForFunction(() => window.__g && __g.s.state === 'title');
const src = readFileSync(new URL('./trails.mjs', import.meta.url), 'utf8').replace('export ', '');
console.log(await p.evaluate(async src => {
  const trails = new Function(src + ';return trails')(), { height } = await import('./js/plate.js'), P = ([x, z]) => __g.R.project(x, height(Math.min(1, Math.hypot(x, z))), z), res = {}; const T0 = performance.now();
  document.getElementById('bStart').click(); __g.tick(1500); __g.draw();
  const line = (l, wob, v) => { let k = Math.random() * 9; __g.ev('down', ...P(l[0])); for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]), n = Math.max(1, Math.round(d / v / .016)); for (let j = 1; j <= n; j++) { __g.tick(16); k += .13; const w = Math.sin(k) * wob; __g.ev('move', ...P([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * j / n + w, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * j / n - w])); } } __g.ev('up', 0, 0); if (__g.s.state === 'draw') __g.tick(100); };
  const run = (name, n, f) => { const r = { 回数: 0, 一致: 0, 多い: 0, 少ない: 0, なぞり: 0 }; for (let i = 0; i < n; i++) { document.getElementById('bAgain').click(); __g.tick(200); const a = Math.random() * 7, d = Math.random() * 7, q = Math.random() * .8; __g.flick(Math.cos(a) * q, Math.sin(a) * q, Math.cos(d), Math.sin(d), Math.random()); __g.tick(1700); f(__g.crack); const st = __g.plate().strokes, m = __g.crack.min; r.回数++; r[st === m ? '一致' : st > m ? '多い' : '少ない']++; r.なぞり += __g.plate().traced / n; } res[name] = r; };
  for (const [nm, w, v] of [['丁寧', .008, .6], ['普通', .025, .9], ['遅い', .01, .3]]) run(nm, 20, g => trails(g).forEach(l => line(l, w, v)));
  // 指を離さず、全部の線を行って戻る（描き直しで最少を下回れないか）
  run('離さず往復', 20, g => { const seen = new Set(), out = []; const go = v => g.edges.forEach((e, i) => { if (seen.has(i) || (e.a !== v && e.b !== v)) return; seen.add(i); const l = e.a === v ? e.pts : [...e.pts].reverse(); out.push(...l); go(e.a === v ? e.b : e.a); out.push(...[...l].reverse()); }); go(0); line(out.map(([x, z]) => { const r = Math.hypot(x, z), k = r > .985 ? .985 / r : 1; return [x * k, z * k]; }), .003, .8); });
  res.秒 = ((performance.now() - T0) / 1000).toFixed(0); return res;
}, src)); await b.close();

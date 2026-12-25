// 多くのひびを自動で描き、筆数の数え方と金の付きを検査する。使い方: node tools/test-strokes.mjs [器] [回数]（手元のサーバーが必要）
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright'); import { hand } from './hand.mjs';
const b = await chromium.launch(), p = await (await b.newContext(devices['iPhone 13'])).newPage(); p.on('pageerror', e => console.log('PAGEERR', e.message));
await p.goto((process.env.URL_ || 'http://localhost:8123/') + '?test&lang=ja'); await p.waitForFunction(() => window.__g && __g.s.state === 'title'); await p.evaluate(hand);
const pot = process.argv[2] || 'dish', r = await p.evaluate(([pot, N]) => {
  const g = __g, h = __hand, res = {}; document.getElementById('bStart').click(); document.querySelector(`#pots [data-v=${pot}]`).click(); g.tick(1500); g.draw();
  const run = (name, n, f) => { const r = { 回数: 0, 一致: 0, 多い: 0, 少ない: 0, なぞり: 1, はみ出し: 0, 秒: 0 }; for (let i = 0; i < n; i++) { document.getElementById('bAgain').click(); g.tick(200); const v = g.piece().v, a = Math.random() * 7, d = Math.random() * 7, q = Math.random() * .8; g.flick(v.wrap ? a : Math.cos(a) * q, v.wrap ? .15 + q * .8 : Math.sin(a) * q, [Math.cos(d), 0, Math.sin(d)], Math.random()); g.tick(1900); f(g.crack); const pc = g.piece(), st = pc.strokes, m = g.crack.min; r.回数++; r[st === m ? '一致' : st > m ? '多い' : '少ない']++; r.なぞり = Math.min(r.なぞり, pc.traced); r.はみ出し = Math.max(r.はみ出し, pc.score().spill); r.秒 += g.s.clock / n; } res[name] = r; };
  for (const [nm, w, v] of [['丁寧', .006, .6], ['普通', .018, .9], ['遅い', .008, .3]]) run(nm, N, c => { h.plan(1, w, 'touch'); while (h.line(undefined, v)); });
  // 指を離さず、つながった線を行って戻る（描き直しで最少を下回れないか）
  run('離さず往復', N, c => { const seen = new Set(); h.plan(1, .003, 'touch'); for (let s = 0; s < c.nodes.length; s++) { const out = [], go = v => c.edges.forEach((e, i) => { if (seen.has(i) || (e.a !== v && e.b !== v)) return; seen.add(i); const l = e.a === v ? e.pts : [...e.pts].reverse(); out.push(...l); go(e.a === v ? e.b : e.a); out.push(...[...l].reverse()); }); go(s); if (out.length) h.line(out, .8); } });
  return res;
}, [pot, +process.argv[3] || 12]); for (const k in r) console.log(pot, k, JSON.stringify(r[k], (_, v) => typeof v === 'number' ? +v.toFixed(2) : v)); await b.close();

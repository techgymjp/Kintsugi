// 自動テスト：時間を仮想的に進めて1回遊ぶ。最少の筆数の道順で描く。
// 使い方: node tools/play.mjs 出力先 mobile|pc 描く秒数 ぶれ 言語 はじく強さ0〜1 [場所x,z]
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright'); import { trails } from './trails.mjs';
const [out = '.', kind = 'mobile', secs = '6', wob = '0.01', lang = 'ja', power = '.5', at = '.2,-.1'] = process.argv.slice(2), url = process.env.URL_ || 'http://localhost:8123/';
const b = await chromium.launch(), mob = kind === 'mobile', type = mob ? 'touch' : 'mouse', [hx, hz] = at.split(',').map(Number);
const ctx = await b.newContext(mob ? devices['iPhone 13'] : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage();
p.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text()) && console.log(m.type(), m.text())); p.on('pageerror', e => console.log('PAGEERR', e.message));
let i = 0; const draw = () => p.evaluate(() => __g.draw()), shot = async (n, w = 0) => { await draw(); if (w) { await p.waitForTimeout(w); await draw(); } await p.screenshot({ path: `${out}/${kind}-${String(i++).padStart(2, '0')}${n}.png` }); };
const tick = ms => p.evaluate(ms => __g.tick(ms), ms), S = () => p.evaluate(() => __g.s);
await p.goto(`${url}?test&lang=${lang}`); await p.waitForFunction(() => window.__g && __g.s.state === 'title'); await tick(1500); await shot('title', 550);
await p.click('#bHow'); await shot('how'); await p.click('#dHow .x'); await p.click('#bStart'); await tick(900); await shot('flick', 550);
await p.evaluate(([x, z, s, type]) => { const v = 1.2 + s * 7.8, L = .3, n = Math.ceil(L / v / .016) + 1, a = q => __g.R.project(x + (q - .5) * L * 1.2, .06, z + (q - .5) * L * .4); __g.ev('down', ...a(0), type); for (let i = 1; i <= n && __g.s.state === 'flick'; i++) { __g.tick(16); __g.ev('move', ...a(i / n), type); } if (__g.s.state === 'flick') __g.ev('up', 0, 0, type); }, [hx, hz, +power, type]);
const g = await p.evaluate(() => { const { nodes, edges, min, length } = __g.crack; return { nodes, edges, min, length }; }); console.log('状態', (await S()).state, '最少', g.min, '長さ', g.length.toFixed(2), '破片', await p.evaluate(() => __g.plate().pieces.length));
for (const [n, ms] of [['up', 280], ['hit', 310], ['scatter', 380], ['gather', 330]]) { await tick(ms); await shot(n); } await tick(1300); await shot('ready');
const T = trails(g); let done = 0;
for (const l of T) { await p.evaluate(async ([l, ms, wob, type]) => {
  const { height } = await import('./js/plate.js'), n = Math.max(4, Math.round(ms / 16)); let k = 0; const D = [0]; for (let i = 1; i < l.length; i++) D.push(D[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
  const a = q => { const d = q * D[D.length - 1]; let i = 1; while (i < l.length - 1 && D[i] < d) i++; const u = (d - D[i - 1]) / (D[i] - D[i - 1] || 1), w = Math.sin((k += .13)) * wob, x = l[i - 1][0] + (l[i][0] - l[i - 1][0]) * u + w, z = l[i - 1][1] + (l[i][1] - l[i - 1][1]) * u - w; return __g.R.project(x, height(Math.min(1, Math.hypot(x, z))), z); };
  __g.ev('down', ...a(.003), type); for (let i = 1; i <= n; i++) { __g.tick(16); __g.ev('move', ...a(i / n * .994 + .003), type); } __g.ev('up', ...a(.997), type); if (__g.s.state === 'draw') __g.tick(250);
}, [l, secs * 1000 * l.length / T.reduce((s, t) => s + t.length, 0), +wob, type]); if (!done++) await shot('drawing'); }
console.log('描き終わり', JSON.stringify(await S())); await shot('drawn'); if ((await S()).state === 'draw') await p.click('#toDust'); await tick(700);
const scrub = (n0, n1) => p.evaluate(([n0, n1, type]) => { const a = i => __g.R.project(Math.sin(i / 13 * Math.PI) * .9, .1, ((i / 90) % 2 < 1 ? (i / 90) % 1 : 1 - (i / 90) % 1) * 1.8 - .9); if (!n0) __g.ev('down', ...a(0), type); for (let i = n0 + 1; i <= n1 && __g.s.state === 'dust'; i++) { __g.tick(16); __g.ev('move', ...a(i), type); } }, [n0, n1, type]);
await scrub(0, 45); await shot('dusting'); await scrub(45, 400); await p.evaluate(type => __g.ev('up', 0, 0, type), type); await tick(900); await shot('covered');
await p.evaluate(type => { const a = q => __g.R.project(-.6 + q * 1.3, .1, .3 - q * .4); __g.ev('down', ...a(0), type); for (let i = 1; i < 9 && __g.s.state === 'blow'; i++) { __g.tick(16); __g.ev('move', ...a(i / 8), type); } }, type);
await tick(600); await shot('blow'); await tick(1400); await shot('reveal'); await tick(4400); await shot('result', 550); console.log('結果', JSON.stringify((await S()).result));
if (!mob) { await p.click('#bShare'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#sSave')]); await d.saveAs(`${out}/share.jpg`); await p.click('#dShare .x'); }
await p.click('#bAgain'); await tick(200); console.log('もう一度', JSON.stringify((await S()).state)); await b.close();

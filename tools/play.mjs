// 自動テスト：時間を仮想的に進めて1回遊ぶ。使い方: node tools/play.mjs 出力先 mobile|pc 描く秒数 [ぶれ] [言語] [shots=1|0]
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
const [out = '.', kind = 'mobile', secs = '6', wob = '0.01', lang = 'ja', shots = '1'] = process.argv.slice(2), url = process.env.URL_ || 'http://localhost:8123/';
const b = await chromium.launch(), mob = kind === 'mobile';
const ctx = await b.newContext(mob ? devices['iPhone 13'] : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage();
p.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text()) && console.log(m.type(), m.text())); p.on('pageerror', e => console.log('PAGEERR', e.message));
let i = 0; const shot = async n => { if (shots === '1') { await p.evaluate(() => __g.draw()); await p.waitForTimeout(550); await p.evaluate(() => __g.draw()); await p.screenshot({ path: `${out}/${kind}-${String(i++).padStart(2, '0')}${n}.png` }); } };
const tick = ms => p.evaluate(ms => __g.tick(ms), ms), S = () => p.evaluate(() => __g.s), type = mob ? 'touch' : 'mouse';
await p.goto(`${url}?test&lang=${lang}`); await p.waitForFunction(() => window.__g && __g.s.state === 'title'); await tick(1500); await shot('title');
if (shots === '1') { await p.click('#bHow'); await shot('how'); await p.click('#dHow .x'); }
await p.click('#bStart'); await tick(900); await shot('crack'); await tick(900); await shot('ready');
const run = await p.evaluate(async ([secs, wob, type]) => {
  const { LINES, height } = await import('./js/plate.js'), tot = LINES.map(l => l.length); let k = 0;
  window.__line = (li, from, to) => { const l = LINES[li], n = Math.round(secs * 1000 * (li ? .35 : .65) / 16);
    const at = q => { const f = q * (l.length - 1), i = Math.min(l.length - 2, f | 0), u = f - i, w = Math.sin((k += .13)) * wob, x = l[i][0] + (l[i + 1][0] - l[i][0]) * u + w, z = l[i][1] + (l[i + 1][1] - l[i][1]) * u - w; return __g.R.project(x, height(Math.min(1, Math.hypot(x, z))), z); };
    if (!from) __g.ev('down', ...at(.004), type); for (let i = Math.round(from * n) + 1; i <= to * n; i++) { __g.tick(16); __g.ev('move', ...at(i / n * .992 + .004), type); } if (to === 1) __g.ev('up', ...at(.996), type); };
  __line(0, 0, .7);
}, [+secs, +wob, type]); await shot('drawing');
await p.evaluate(() => { __line(0, .7, 1); __g.tick(300); if (__g.s.state === 'draw') __line(1, 0, 1); }); console.log('描き終わり', JSON.stringify(await S())); await shot('drawn');
if ((await S()).state === 'draw') await p.click('#toDust'); await tick(700);
const scrub = (n0, n1) => p.evaluate(([n0, n1, type]) => { const a = i => __g.R.project(Math.sin(i / 13 * Math.PI) * .9, .1, ((i / 90) % 2 < 1 ? (i / 90) % 1 : 1 - (i / 90) % 1) * 1.8 - .9); if (!n0) __g.ev('down', ...a(0), type); for (let i = n0 + 1; i <= n1 && __g.s.state === 'dust'; i++) { __g.tick(16); __g.ev('move', ...a(i), type); } }, [n0, n1, type]);
await scrub(0, 45); await shot('dusting'); await scrub(45, 400); console.log('蒔き終わり', JSON.stringify(await S())); await p.evaluate(type => __g.ev('up', 0, 0, type), type); await tick(900); await shot('covered');
await p.evaluate(type => { const a = q => __g.R.project(-.6 + q * 1.3, .1, .3 - q * .4); __g.ev('down', ...a(0), type); for (let i = 1; i < 9 && __g.s.state === 'blow'; i++) { __g.tick(16); __g.ev('move', ...a(i / 8), type); } }, type); console.log((await S()).state);
await tick(300); await shot('blow1'); await tick(300); await shot('blow2'); await tick(1400); await shot('reveal'); await tick(1200); await shot('reveal2'); await tick(3200); await shot('result'); console.log('結果', JSON.stringify((await S()).result));
if (!mob && shots === '1') { await p.click('#bShare'); await shot('share'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#sSave')]); await d.saveAs(`${out}/share.jpg`); }
await b.close();

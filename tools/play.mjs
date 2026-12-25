// 自動テスト：時間を仮想的に進めて1回遊ぶ。最少の筆数の道順で描く。
// 使い方: node tools/play.mjs 出力先 mobile|pc 器 描く秒数 ぶれ 言語 はじく強さ0〜1（手元のサーバーが必要）
import { createRequire } from 'module'; const { chromium, devices } = createRequire(import.meta.url)('playwright'); import { hand } from './hand.mjs';
const [out = '.', kind = 'mobile', pot = 'dish', secs = '7', wob = '0.01', lang = 'ja', power = '.5'] = process.argv.slice(2), url = process.env.URL_ || 'http://localhost:8123/';
const b = await chromium.launch(), mob = kind === 'mobile', type = mob ? 'touch' : 'mouse';
const ctx = await b.newContext(mob ? devices['iPhone 13'] : { viewport: { width: 1280, height: 800 } }), p = await ctx.newPage();
p.on('console', m => ['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text()) && console.log(m.type(), m.text())); p.on('pageerror', e => console.log('PAGEERR', e.message));
let i = 0; const draw = () => p.evaluate(() => __g.draw()), shot = async (n, w = 0) => { await draw(); if (w) { await p.waitForTimeout(w); await draw(); } await p.screenshot({ path: `${out}/${kind}-${pot}-${String(i++).padStart(2, '0')}${n}.png` }); };
const tick = ms => p.evaluate(ms => __g.tick(ms), ms), S = () => p.evaluate(() => __g.s);
await p.goto(`${url}?test&lang=${lang}`); await p.waitForFunction(() => window.__g && __g.s.state === 'title'); await p.evaluate(hand); await tick(1500);
if (pot === 'dish') { await shot('title', 550); await p.click('#bHow'); await shot('how'); await p.click('#dHow .x'); }
await p.click('#bStart'); await tick(200); await p.click(`#pots [data-v=${pot}]`); await tick(1200); await shot('flick', 550);
console.log(pot, 'はじく', await p.evaluate(([s, type]) => __hand.flick(s, type), [+power, type]));
for (const [n, ms] of [['up', 280], ['hit', 310], ['scatter', 380], ['gather', 330]]) { await tick(ms); await shot(n); } await tick(1300); await shot('ready');
await p.evaluate(([ms, wob, type]) => __hand.plan(ms, wob, type), [secs * 1000, +wob, type]); let n = 0;
while (await p.evaluate(() => __hand.line())) if (!n++) await shot('drawing');
console.log(pot, '描き終わり', JSON.stringify(await S())); await shot('drawn'); if ((await S()).state === 'draw') await p.click('#toDust'); await tick(700);
await p.evaluate(type => __hand.scrub(45, type), type); await shot('dusting'); await p.evaluate(type => __hand.scrub(500, type), type); await p.evaluate(type => __g.ev('up', 0, 0, type), type); await tick(900); await shot('covered');
await p.evaluate(type => __hand.blow(type), type); await tick(600); await shot('blow'); await tick(1400); await shot('reveal'); await tick(1200); await shot('reveal2'); await tick(5000); await shot('result', 550); console.log(pot, '結果', JSON.stringify((await S()).result), (await S()).state);
if (!mob) { await p.click('#bShare'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('#sSave')]); await d.saveAs(`${out}/share-${pot}.jpg`); await p.click('#dShare .x'); }
await p.click('#bShelf2'); await p.waitForSelector('button.slot'); await p.waitForTimeout(500); await shot('shelf'); await p.click('button.slot'); await p.waitForTimeout(300); await shot('item'); await p.click('#dItem .x'); await p.click('#bShelfPlay'); console.log(pot, '棚から', (await S()).state); await b.close();

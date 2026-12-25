// Google Play 用の画像を、ゲームを自動で遊んで撮る。使い方: node tools/store-shots.mjs ja|en（手元のサーバーが必要。出力は docs/store）
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright'); import { hand } from './hand.mjs';
const lang = process.argv[2] || 'ja', url = process.env.URL_ || 'http://localhost:8123/', out = new URL('../docs/store/', import.meta.url).pathname, b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }), p = await c.newPage();
const tick = ms => p.evaluate(ms => __g.tick(ms), ms), shot = async n => { await p.evaluate(() => __g.draw()); await p.waitForTimeout(550); await p.evaluate(() => __g.draw()); await p.screenshot({ path: `${out}${lang}-${n}.png` }); };
await p.goto(`${url}?test&lang=${lang}`); await p.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 }); await p.evaluate(hand); await tick(1500);
const start = async (pot, power) => { await p.click((await p.evaluate(() => __g.s.state)) === 'title' ? '#bStart' : '#bShelfPlay'); await tick(200); await p.click(`#pots [data-v=${pot}]`); await tick(1000); await p.evaluate(s => __hand.flick(s, 'touch'), power); };
const play = async (pot, power, on = {}) => {
  await start(pot, power); if (on.break) { await tick(820); await shot(on.break); } await tick(2600); await p.evaluate(() => __hand.plan(8000, .006, 'touch'));
  let n = 0; while (await p.evaluate(() => { const m = __hand; return m.line(); })) if (!n++ && on.draw) await shot(on.draw);
  if ((await p.evaluate(() => __g.s.state)) === 'draw') await p.click('#toDust'); await tick(700); await p.evaluate(() => __hand.scrub(150, 'touch')); if (on.dust) await shot(on.dust); await p.evaluate(() => { __hand.scrub(900, 'touch'); __g.ev('up', 0, 0, 'touch'); __g.tick(900); });
  await p.evaluate(() => __hand.blow('touch')); await tick(620); if (on.blow) await shot(on.blow); await tick(8000); if (on.result) await shot(on.result); await p.waitForTimeout(700); await p.click('#bShelf2'); await p.waitForSelector('button.slot');
};
await play('platter', .9, { break: '1-break', draw: '2-draw' }); await play('bowl', .5, { dust: '3-dust', blow: '4-blow' }); await play('cup', .3); await play('flask', .4); await play('dish', .6, { result: '5-result' });
await play('bowl', .9); await p.waitForTimeout(600); await p.screenshot({ path: `${out}${lang}-6-shelf.png` });
// フィーチャーグラフィック（1024×500）
const q = await b.newPage({ viewport: { width: 1024, height: 500 } }); await q.goto(`${url}?test&lang=${lang}`); await q.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 }); await q.addStyleTag({ content: '.acts,.ico{display:none!important}#title{gap:0!important}' });
await q.evaluate(() => { __g.tick(3600); __g.draw(); }); await q.waitForTimeout(550); await q.evaluate(() => __g.draw()); await q.screenshot({ path: `${out}feature-graphic${lang === 'ja' ? '' : '-' + lang}.png` }); await b.close();

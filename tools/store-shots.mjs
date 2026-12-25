// Google Play 用の画像を、ゲームを自動で遊んで撮る。使い方: node tools/store-shots.mjs ja en …（手元のサーバーが必要。出力は docs/store/play/<ストアの言語>/）
import { createRequire } from 'module'; import { mkdirSync, readFileSync } from 'fs'; const { chromium } = createRequire(import.meta.url)('playwright'); import { hand } from './hand.mjs'; import { CODES, read } from './store-text.mjs';
for (const lang of process.argv.slice(2)) {
const url = process.env.URL_ || 'http://localhost:8123/', out = new URL(`../docs/store/play/${CODES[lang]}/`, import.meta.url).pathname, { caps } = read(lang), b = await chromium.launch(); mkdirSync(out + 'screenshots', { recursive: true });
const c = await b.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }), p = await c.newPage();
// 見出し付きの1枚（1080×1920）に組む
const f = await b.newPage({ viewport: { width: 1080, height: 1920 } }); await f.goto(`${url}?test&lang=${lang}`); await f.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 });
const save = async (n, png) => {
  await f.evaluate(async ([src, cap, ja]) => {
    document.documentElement.style.cssText = 'height:100%'; document.body.innerHTML = `<div style="position:fixed;inset:0;background:radial-gradient(120% 60% at 50% 0,#3a2a1c,#17110c 70%);z-index:9"><div style="position:absolute;left:50px;right:50px;top:0;height:226px;display:flex;align-items:center;justify-content:center;text-align:center;color:#f3dca2;line-height:${document.documentElement.lang === 'ur' ? 1.7 : 1.3};${ja ? 'font-family:Noto Serif JP;font-weight:600' : ''}"><span id="cap"></span></div><img id="im" style="position:absolute;left:73px;top:234px;width:934px;border-radius:36px;box-shadow:0 0 0 3px #a9843f"></div>`;
    const c = document.getElementById('cap'), im = document.getElementById('im'); c.textContent = cap; let z = 84; do c.style.fontSize = z + 'px'; while ((c.offsetHeight > 200 || c.offsetWidth > 960 || c.getClientRects().length > (z > 60 ? 1 : 2)) && (z -= 2) > 36); im.src = src; await im.decode(); await document.fonts.ready;
  }, ['data:image/png;base64,' + png.toString('base64'), caps[+n[0] - 1], lang === 'ja']); await f.screenshot({ path: `${out}screenshots/${n}.jpg`, type: 'jpeg', quality: 90 });
};
const tick = ms => p.evaluate(ms => __g.tick(ms), ms), shot = async n => { await p.evaluate(() => __g.draw()); await p.waitForTimeout(550); await p.evaluate(() => __g.draw()); await save(n, await p.screenshot()); };
await p.goto(`${url}?test&lang=${lang}`); await p.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 }); await p.evaluate(hand); await tick(1500);
const start = async (pot, power) => { await p.click((await p.evaluate(() => __g.s.state)) === 'title' ? '#bStart' : '#bShelfPlay'); await tick(200); await p.waitForTimeout(400); await p.click(`#pots [data-v=${pot}]`); await tick(1000); await p.evaluate(s => __hand.flick(s, 'touch'), power); };
const play = async (pot, power, on = {}) => {
  await start(pot, power); if (on.break) { await tick(820); await shot(on.break); } await tick(2600); await p.evaluate(w => __hand.plan(8000, w, 'touch'), on.wob || .006);
  let n = 0; while (await p.evaluate(() => { const m = __hand; return m.line(); })) if (!n++ && on.draw) await shot(on.draw);
  if ((await p.evaluate(() => __g.s.state)) === 'draw') await p.click('#toDust'); await tick(700); await p.evaluate(() => __hand.scrub(150, 'touch')); if (on.dust) await shot(on.dust); await p.evaluate(() => { __hand.scrub(900, 'touch'); __g.ev('up', 0, 0, 'touch'); __g.tick(900); });
  await p.evaluate(() => __hand.blow('touch')); await tick(620); if (on.blow) await shot(on.blow); await tick(8000); if (on.result) await shot(on.result); await p.waitForTimeout(700); await p.click('#bShelf2'); await p.waitForSelector('button.slot');
};
await play('platter', .9, { break: '1-break' }); await play('jar', .8, { draw: '2-draw' }); await play('bowl', .5, { dust: '3-dust', blow: '4-blow' }); await play('soba', .3, { wob: .045 }); await play('cup', .3); await play('basin', .6, { wob: .05 });
await play('teabowl', .7); await play('dish', .6); await play('flask', .4, { wob: .04 }); await play('vase', .8, { result: '5-result' });
await p.waitForTimeout(600); await save('6-shelf', await p.screenshot());
// フィーチャーグラフィック（1024×500）。文字は中央寄り、右から読む言語は左右が逆
const icon = 'data:image/png;base64,' + readFileSync(new URL('../docs/store/play/icon-512.png', import.meta.url)).toString('base64'), q = await b.newPage({ viewport: { width: 1024, height: 500 } });
await q.goto(`${url}?test&lang=${lang}`); await q.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 }); await q.evaluate(() => { __g.tick(3600); __g.draw(); }); await q.waitForTimeout(550); await q.evaluate(() => __g.draw());
await q.evaluate(async icon => {
  const g = i => document.getElementById(i), ttl = document.querySelector('#ttl').textContent, sub = (document.documentElement.lang === 'ja' ? '割れた器を、漆と金で直す' : document.querySelector('#sub').textContent), ff = getComputedStyle(document.querySelector('#ttl')).fontFamily; g('title').style.display = 'none'; document.querySelectorAll('.ico').forEach(e => e.style.display = 'none');
  const rtl = document.documentElement.dir === 'rtl', cv = document.querySelector('canvas'); cv.style.transform = rtl ? 'translateX(-150px) scale(-1.3,1.3)' : 'translateX(150px) scale(1.3)'; const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;gap:34px;padding-block:0;padding-inline:60px 200px;background:linear-gradient(to ' + (rtl ? 'left' : 'right') + ',rgba(20,13,8,.75) 55%,rgba(20,13,8,.35) 72%,rgba(20,13,8,0))';
  d.innerHTML = '<img style="width:168px;height:168px;border-radius:36px;flex:none;box-shadow:0 6px 30px #000"><div style="text-align:start"><div id="ft" style="color:#f7e2ab;white-space:nowrap;line-height:' + (document.documentElement.lang === 'ur' ? 2.1 : 1.35) + ';width:max-content"></div><div id="fs" style="color:#efe6d6;max-width:520px;line-height:1.5"></div></div>'; document.body.append(d); const im = d.querySelector('img'), T = g('ft'), S = g('fs'); im.src = icon; await im.decode(); T.textContent = ttl; T.style.fontFamily = ff; S.textContent = sub; let z = 92; do T.style.fontSize = z + 'px'; while (T.offsetWidth > 530 && (z -= 2) > 30); z = 38; do S.style.fontSize = z + 'px'; while ((S.scrollHeight > 62 && z > 26 || S.scrollHeight > 100) && (z -= 1) > 18);
}, icon); await q.screenshot({ path: `${out}feature-graphic.png` }); await b.close(); console.log(lang, 'よし');
}

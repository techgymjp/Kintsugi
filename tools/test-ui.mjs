// 画面の切り替わりの検査：消えかけの画面のボタンが押せないか、小さい画面で文字と器・ボタンが重ならないか（手元のサーバーが必要）
// 使い方: node tools/test-ui.mjs [絵の保存先] [言語,言語…] [幅x高さ,…]
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright'); const url = process.env.URL_ || 'http://localhost:8123/', b = await chromium.launch(), out = process.argv[2], langs = (process.argv[3] || 'ja,ru,ta,vi,de').split(','); let bad = 0;
const ok = (c, m, x = '') => { if (!c) bad++; if (!c || !/×/.test(m)) console.log(c ? '合格' : '不合格', m, x); };
const open = async (w, h, l, mobile = true) => { const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile }), p = await c.newPage(); p.on('pageerror', e => ok(false, 'エラー', e.message)); await p.goto(`${url}?test&lang=${l}`); await p.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 }); await p.waitForTimeout(700); return p; };
const st = p => p.evaluate(() => [__g.s.state, __g.piece().v.id, document.getElementById('dLang').open].join()), mid = (p, s) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, s);
if (!process.argv[3]) for (const mobile of [true, false]) {
  const p = await open(360, 640, 'ja', mobile), hit = async (x, y) => mobile ? p.touchscreen.tap(x, y) : p.mouse.click(x, y), n = mobile ? '指' : 'マウス';
  const cup = await (async () => { await p.evaluate(() => document.getElementById('bStart').click()); const m = await mid(p, '#pots [data-v=cup]'), q = await mid(p, '#pots [data-v=platter]'); await p.evaluate(() => document.getElementById('bBack').click()); await p.waitForTimeout(700); return { cup: m, platter: q }; })();
  await hit(...await mid(p, '#bStart')); await hit(...cup.cup); ok(await st(p) === 'flick,cup,false', n + '：はじめる→すぐ湯のみ', await st(p));
  const fin = async () => { await p.evaluate(() => __g.finish({ strokes: 2, min: 2, gold: 80, spill: 1, dull: 0, v: 'dish' })); await p.waitForTimeout(700); };
  await fin(); await hit(...await mid(p, '#bAgain')); await hit(...cup.platter); ok(await st(p) === 'flick,platter,false', n + '：もう一度→すぐ大皿', await st(p));
  await p.evaluate(() => document.querySelector('#pots [data-v=dish]').click()); await fin(); let m = await mid(p, '#bNext'); await hit(...m); await hit(...m); ok(await st(p) === 'flick,bowl,false', n + '：次の器を二度押し', await st(p));
  await fin(); m = await mid(p, '#bAgain'); await hit(...m); await hit(...m); ok(await st(p) === 'flick,bowl,false', n + '：もう一度を二度押し', await st(p));
  await fin(); await p.focus('#bNext'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); ok(await st(p) === 'flick,cup,false', n + '：次の器をEnterで二度', await st(p));
  await fin(); m = await mid(p, '#bShelf2'); await hit(...m); await hit(...m); await p.waitForTimeout(700); ok((await st(p)).startsWith('shelf'), n + '：棚を二度押し', await st(p));
  for (const f of [60, 160, 250]) { await p.evaluate(() => __g.s.state === 'shelf' ? document.getElementById('bShelfBack').click() : 0); await fin(); m = await mid(p, '#bShelf2'); await hit(...m); await p.waitForTimeout(f); await hit(...m); await p.waitForTimeout(400); ok((await st(p)).startsWith('shelf'), `${n}：棚を${f}ミリ秒おいて二度押し`, await st(p)); await fin(); m = await mid(p, '#bHome'); await hit(...m); await p.waitForTimeout(f); await hit(...m); await p.waitForTimeout(400); ok((await st(p)).startsWith('title') && !await p.evaluate(() => document.querySelector('dialog[open]')), `${n}：題名へを${f}ミリ秒おいて二度押し`, await st(p)); } await p.context().close();
}
for (const l of langs) for (const [w, h] of (process.argv[4] || '375x553,553x375,320x568,360x640,412x915').split(',').map(x => x.split('x').map(Number))) {
  const p = await open(w, h, l), pic = async n => { if (out) { await p.evaluate(() => { __g.tick(1500); __g.draw(); }); await p.waitForTimeout(350); await p.evaluate(() => __g.draw()); await p.screenshot({ path: `${out}/${l}-${w}-${n}.png` }); } };
  const over = sel => p.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight); }).map(e => e.id || e.tagName).join(), sel);
  await p.evaluate(() => { __g.tick(3000); }); let r = await p.evaluate(() => { const s = __g.R.span({ ...__g.R.cam }), q = e => document.querySelector(e).getBoundingClientRect(); return [q('#title header').bottom, ...s, q('.acts').top].map(Math.round); });
  ok(!await over('#title h1, #title button'), `${l} ${w}×${h} 題名の文字とボタン`, await over('#title h1, #title button')); if (w < h) ok(r[1] >= r[0] - 1 && r[2] <= r[3] + 1, `${l} ${w}×${h} 題名の器`, r.join()); await pic('t');
  for (const v of ['platter', 'flask', 'vase']) { await p.evaluate(v => { document.getElementById('bStart').click(); document.querySelector(`#pots [data-v=${v}]`).click(); __g.flick(.1, .4, [1, 0, .2], .5); __g.tick(2500); __g.finish({ strokes: 5, min: 2, gold: 60, spill: 3, dull: 0, v }); __g.tick(4000); }, v); r = await p.evaluate(() => [...__g.R.span({ ...__g.R.cam }), document.getElementById('rPot').getBoundingClientRect().top].map(Math.round));
    ok(!await over('#result button, #rName, #rPot'), `${l} ${w}×${h} 結果の文字とボタン`, await over('#result button, #rName, #rPot')); if (w < h) ok(r[0] >= 0 && r[1] <= r[2] + 1, `${l} ${w}×${h} 結果の${v}`, r.join()); if (v === 'platter') await pic('r'); await p.evaluate(() => document.getElementById('bHome').click()); }
  await p.context().close();
}
await b.close(); console.log(bad ? `不合格 ${bad}` : 'すべて合格'); process.exit(bad ? 1 : 0);

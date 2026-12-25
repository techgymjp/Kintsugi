// アプリだけの動き（広告を出す場面・一時停止・戻るボタン・やり直し・共有）を、にせの部品で調べる
// 使い方: python3 -m http.server 8123 を動かして node tools/test-app.mjs [画面を保存する場所]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright'), U = process.env.URL_ || 'http://localhost:8123/', out = process.argv[2];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fake = () => {
  const L = {}, log = window.__log = [], ev = (n, d = 60) => setTimeout(() => (L[n] || []).forEach(f => f()), d), ok = async v => v, lis = (n, f) => { (L[n] ||= []).push(f); return ok({}); };
  const o = window.__fake = { fail: false, reward: true, fire: n => (L[n] || []).forEach(f => f()) };
  const load = async () => { if (o.fail) throw new Error('no fill'); };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
    AdMob: { initialize: ok, requestConsentInfo: () => ok({ status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' }), addListener: lis, prepareInterstitial: load, prepareRewardVideoAd: load,
      showInterstitial: async () => { log.push('全画面'); ev('interstitialAdDismissed'); }, showRewardVideoAd: async () => { log.push('リワード'); ev('onRewardedVideoAdShowed', 10); if (o.reward) ev('onRewardedVideoAdReward', 30); ev('onRewardedVideoAdDismissed'); },
      showBanner: async () => { o.banner = 1; document.getElementById('__b').hidden = false; }, hideBanner: async () => { o.banner = 0; document.getElementById('__b').hidden = true; }, resumeBanner: async () => { o.banner = 1; document.getElementById('__b').hidden = false; }, showPrivacyOptionsForm: async () => { log.push('広告の設定'); } },
    App: { addListener: lis, exitApp: () => log.push('終了') }, Filesystem: { writeFile: async x => { log.push(`絵${x.data.length > 5000 ? 'あり' : 'なし'}`); return { uri: 'file:///cache/' + x.path }; } }, Share: { share: async x => { log.push('共有'); window.__share = x; } } } };
  addEventListener('DOMContentLoaded', () => { const d = document.createElement('div'); d.id = '__b'; d.hidden = true; d.popover = 'manual'; d.textContent = 'バナー広告'; d.style.cssText = 'position:fixed;inset:auto 0 0 0;margin:auto;width:320px;height:50px;padding:0;border:0;background:#ddd;color:#333;text-align:center;line-height:50px;pointer-events:none;z-index:99;display:block'; const s = document.createElement('style'); s.textContent = '#__b[hidden]{display:none!important}'; document.body.append(d, s); });
};
const c = await b.newContext({ viewport: { width: 360, height: 720 }, isMobile: true, hasTouch: true, locale: 'ja-JP' }), p = await c.newPage(); let bad = 0;
p.on('pageerror', e => { bad++; console.log('エラー', e.message); }); await p.addInitScript(fake); await p.goto(U + '?test&lang=ja');
await p.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 });
const st = () => p.evaluate(() => __g.s.state), sleep = ms => p.waitForTimeout(ms), click = async s => { await p.click(s); await sleep(260); }, back = async () => { await p.evaluate(() => __fake.fire('backButton')); await sleep(260); };
const check = async (name, want, state, banner) => { const g = await p.evaluate(() => { const l = __log.splice(0); return [l.join(','), __g.s.state, !!__fake.banner]; }), okay = g[0] === want && (!state || g[1] === state) && (banner === undefined || g[2] === banner); if (!okay) bad++; console.log(okay ? '合格' : '不合格', name, JSON.stringify(g)); };
const shot = async n => { if (out) { await p.evaluate(() => { __g.tick(1200); __g.draw(); }); await sleep(600); await p.screenshot({ path: `${out}/app-${n}.png` }); } }, tick = ms => p.evaluate(ms => __g.tick(ms), ms);
const R0 = { strokes: 5, min: 2, gold: 60, spill: 3, dull: 0, v: 'dish' };
await sleep(300); await check('題名', '', 'title', true); await shot('title');
await click('#bHow'); await check('遊び方を開く', '', 'title', true); await shot('how'); await p.evaluate(() => document.getElementById('appInfo').scrollIntoView()); await shot('how2'); await click('#adSet'); await check('広告の設定', '広告の設定'); await click('#dHow .x'); await check('遊び方から題名へ', '全画面', 'title', true);
await click('#bStart'); await check('はじめる', '全画面', 'flick', false);
await back(); await check('戻るボタンで一時停止', '', 'flick', true); await shot('pause'); await back(); await check('もう一度戻る＝つづける', '全画面', 'flick', false);
await p.evaluate(() => __g.flick(.2, .1, [1, 0, .3], .5)); await tick(1800); await check('割る', '', 'draw', false);
await click('#bBack'); const c0 = await p.evaluate(() => __g.s.clock); await sleep(300); if (c0 !== await p.evaluate(() => __g.s.clock)) { bad++; console.log('不合格 止まっていない'); } await click('#dPause .x'); await check('×→つづける', '全画面', 'draw', false);
await click('#bBack'); await click('#pHome'); await check('×→題名へ', '全画面', 'title', true);
// 結果とやり直し
await click('#bStart'); await p.evaluate(() => __g.flick(.2, .1, [1, 0, .3], .5)); await tick(1800); const pts = () => p.evaluate(() => JSON.stringify(__g.crack.lines || __g.crack).length + ':' + JSON.stringify(__g.crack.hit)), k0 = await pts();
const finish = async r => { await p.evaluate(r => __g.finish(r), r); await sleep(1500); }; await finish(R0); await check('結果', '全画面', 'result', true); await shot('result');
const shelf = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('kintsugi', 1); r.onsuccess = () => { const q = r.result.transaction('shelf').objectStore('shelf').getAll(); q.onsuccess = () => ok(q.result.map(x => [x.id, x.redo || 0])); }; }));
const eq = (n, a, w) => { const y = JSON.stringify(a) === JSON.stringify(w); if (!y) bad++; console.log(y ? '合格' : '不合格', n, JSON.stringify(a)); };
const s1 = await shelf(); eq('棚に1つ', s1.length, 1);
await click('#bShare'); await check('共有', '絵あり,共有', 'result'); console.log('  ', await p.evaluate(() => JSON.stringify(__share)));
await p.evaluate(() => { __fake.reward = false; }); await click('#bRedo'); await check('広告を途中で閉じた', 'リワード', 'result'); await p.evaluate(() => { __fake.reward = true; });
await click('#bRedo'); await check('同じひびを直す', 'リワード', 'draw', false); eq('ひびが同じ', await pts(), k0); eq('直し終わるまで前の器は残る', await shelf(), s1);
await tick(1500); await p.evaluate(() => { const g = __g; g.ev('down', innerWidth / 2, innerHeight / 2); g.tick(300); g.ev('up', innerWidth / 2, innerHeight / 2); }); await click('#toDust'); await tick(700);
await p.evaluate(async () => { const g = __g; for (let k = 0; k < 40 && g.s.state === 'dust'; k++) { g.ev(k ? 'move' : 'down', 20, 200); for (let i = 0; i < 60 && g.s.state === 'dust'; i++) { g.ev('move', 180 + 170 * Math.sin(i * .7), 160 + i * 7); g.tick(16); } } g.ev('up', 0, 0); g.tick(900); });
await p.evaluate(() => { const g = __g; g.ev('down', 40, 360); for (let i = 1; i < 12; i++) { g.tick(16); g.ev('move', 40 + i * 26, 360); } g.ev('up', 320, 360); g.tick(7000); }); await sleep(1500);
await check('直し終える', '', 'result', true); await shot('result-redo'); const s2 = await shelf(); eq('棚は入れ替わって1つ', [s2.length, s2[0][1], s2[0][0] !== s1[0][0]], [1, 1, true]); eq('結果に回数', await p.textContent('#rDay'), 'やり直し 1回');
await click('#bNext'); await check('次の器', '全画面', 'flick', false); await p.evaluate(() => __g.flick(.2, .1, [1, 0, .3], .5)); await tick(1800);
await finish({ ...R0, strokes: 2, gold: 99, spill: 0 }); eq('満点ではやり直しを出さない', await p.isVisible('#bRedo'), false); await click('#bAgain'); await check('もう一度', '全画面', 'flick', false); await p.evaluate(() => __g.flick(.2, .1, [1, 0, .3], .5)); await tick(1800);
await finish(R0); await click('#bShelf2'); await check('棚', '', 'shelf', false); await back(); await check('棚から戻る', '', 'title', true);
await click('#bDaily'); await check('今日の一椀', '全画面', 'flick', false); await p.evaluate(() => __g.flick(.2, .1, [1, 0, .3], .5)); await tick(1800);
await p.evaluate(() => { const g = __g, [x, y] = [innerWidth / 2, innerHeight / 2]; g.ev('down', x, y); g.tick(200); g.ev('up', x, y); }); await back(); eq('描き始めた今日の一椀は題名へ戻れない', await p.isVisible('#pHome'), false); await back(); await check('つづける', '全画面', 'draw', false);
await p.evaluate(() => { __fake.fail = true; }); await finish(R0); await p.evaluate(() => 0);
await click('#bHome'); await check('題名へ（先読み済みの広告）', '全画面', 'title', true); const t0 = Date.now(); await p.click('#bStart'); await p.waitForFunction(() => __g.s.state === 'flick'); console.log('  広告を読み込めない時の待ち', Date.now() - t0, 'ms'); await check('広告なしで進む', '', 'flick', false);
await p.evaluate(() => __g.finish({ strokes: 5, min: 2, gold: 60, spill: 3, dull: 0, v: 'dish' })); await sleep(900); await back(); await check('結果で戻る＝終了', '終了', 'result');
await b.close(); console.log(bad ? `不合格 ${bad}` : 'すべて合格'); process.exit(bad ? 1 : 0);

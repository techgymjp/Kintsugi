// 共有文の検査：20言語×（結果・棚）×（X・コピー・端末の共有）で、#techgym と公開URLが1回ずつ入るか（手元のサーバーか URL_ が必要）
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright'); const url = process.env.URL_ || 'http://localhost:8123/', b = await chromium.launch(), p = await b.newPage({ viewport: { width: 400, height: 800 } }); let bad = 0, n = 0;
await p.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async s => { window.__copy = s; } } }); Object.defineProperty(navigator, 'share', { value: undefined, writable: true }); });
await p.goto(`${url}?test&lang=ja`); await p.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 });
const langs = await p.evaluate(() => [...document.querySelectorAll('#langs button')].map(e => e.dataset.c));
for (const l of langs) {
  await p.evaluate(l => document.querySelector(`#langs [data-c="${l}"]`).click(), l);
  for (const [k, id] of [['結果', 'bShare'], ['棚', 'bShelfShare']]) {
    const r = await p.evaluate(async ([k, id]) => {
      const w = ms => new Promise(f => setTimeout(f, ms)), $ = i => document.getElementById(i); if (k === '結果') __g.finish({ strokes: 3, min: 2, gold: 80, spill: 3, dull: 0, v: 'vase' }); else $('bShelf2').click(); await w(150);
      $(id).click(); await w(30); const u = new URL($('sX').href), x = u.searchParams.get('text') + '\n' + u.searchParams.get('url'); $('sCopy').click(); await w(30); document.querySelectorAll('dialog[open]').forEach(d => d.close());
      let s; navigator.share = async d => { s = d.text + (d.url ? '\n' + d.url : ''); }; $(id).click(); await w(30); navigator.share = undefined; return { X: x, コピー: window.__copy, 端末: s };
    }, [k, id]);
    for (const q in r) { n++; const t = r[q] || '', ok = t.split('#techgym').length === 2 && t.split(`${url}?lang=${l}`).length === 2; if (!ok) { bad++; console.log('不合格', l, k, q, JSON.stringify(t)); } } if (l === 'ja' || l === 'ar') console.log(l, k, JSON.stringify(r.X));
  }
}
await b.close(); console.log(`${langs.length}言語 ${n}件`, bad ? `不合格 ${bad}` : 'すべて合格'); process.exit(bad ? 1 : 0);

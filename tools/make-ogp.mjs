// シェア用の画像 img/ogp.jpg（1200×630）を作る。全言語共通なので文字は入れない。3Dの場面だけを撮る。
// 使い方: node tools/make-ogp.mjs [出力先]（手元のサーバーが必要）
import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import { writeFileSync } from 'fs'; const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.env.URL_ || 'http://localhost:8123/', out = process.argv[2] || fileURLToPath(new URL('../img/ogp.jpg', import.meta.url));
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
await p.goto(`${url}?test&lang=en`); await p.waitForFunction(() => window.__g?.s.state === 'title', null, { timeout: 60000 }); await p.evaluate(() => { __g.tick(3600); __g.draw(); }); await p.waitForTimeout(550);
const s = await p.evaluate(() => {
  const R = __g.R, c = R.c; __g.draw(); c.width = 2400; c.height = 1260; Object.assign(R.cam, { sx: 0, sy: .04, yaw: 0, shake: 0, zoom: .8, pitch: 45 }); Object.assign(R, { amb: .44, dim: .9 });
  R.tool = { kind: 'brush', a: 1, pos: [.03, .06, .115], dir: [.72, .6, -.12] }; R.draw(0);
  const o = document.createElement('canvas'); o.width = 1200; o.height = 630; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 1200, 630); return o.toDataURL('image/jpeg', .9);
});
writeFileSync(out, Buffer.from(s.split(',')[1], 'base64')); await b.close();

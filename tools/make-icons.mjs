// アイコンと起動画面の画像を作る（アプリとストアで同じ絵）。使い方: node tools/make-icons.mjs
import { createRequire } from 'module'; import { mkdirSync, rmSync, readdirSync, writeFileSync } from 'fs'; import { fileURLToPath } from 'url';
const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('../', import.meta.url)), res = root + 'android/app/src/main/res/';
const crack = 'M-34 -92L-24 -66L-30 -46L-8 -24L2 4L10 34L34 48L40 74L52 88', side = 'M2 4L30 -18L52 -16L74 -30L98 -28';
/** 半径100の器。k=器の大きさ（画像の幅に対する直径） */
const art = (k, bg, round) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-256 -256 512 512"><defs>
<radialGradient id="b" cx=".38" cy=".3" r=".95"><stop offset="0" stop-color="#5a3a26"/><stop offset="1" stop-color="#160f0c"/></radialGradient>
<radialGradient id="p" cx=".36" cy=".28" r=".85"><stop offset="0" stop-color="#b7cbbf"/><stop offset=".5" stop-color="#7f9c90"/><stop offset="1" stop-color="#4d675e"/></radialGradient>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe9a6"/><stop offset=".45" stop-color="#f3bd45"/><stop offset="1" stop-color="#d8952a"/></linearGradient>
<clipPath id="c"><circle r="97"/></clipPath><filter id="s" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="5" dy="9" stdDeviation="8" flood-opacity=".6"/></filter></defs>
${bg ? `<rect x="-256" y="-256" width="512" height="512" rx="${round || 0}" fill="url(#b)"/>` : ''}
${k ? `<g transform="scale(${k * 2.56})" stroke-linecap="round" stroke-linejoin="round" fill="none"><g filter="url(#s)"><circle r="100" fill="#3a271c"/></g><circle r="94" fill="url(#p)"/><path d="M-74 -30A80 80 0 0 1 -10 -79" stroke="#fff" stroke-opacity=".35" stroke-width="9"/>
<g clip-path="url(#c)"><path d="${crack}${side}" stroke="#2b1b10" stroke-opacity=".75" stroke-width="21"/><path d="${crack}${side}" stroke="url(#g)" stroke-width="15"/><path d="${crack}${side}" transform="translate(-2.4 -2.4)" stroke="#fff3c4" stroke-opacity=".85" stroke-width="3.2"/></g></g>` : ''}</svg>`;
const b = await chromium.launch(), p = await b.newPage();
const shot = async (file, size, svg, clear) => { mkdirSync(file.replace(/[^/]+$/, ''), { recursive: true }); await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`); await p.screenshot({ path: file, omitBackground: !!clear }); };
await shot(root + 'assets/icon-only.png', 1024, art(.84, 1)); await shot(root + 'docs/store/icon-512.png', 512, art(.84, 1));
for (const [d, s] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const m = `${res}mipmap-${d}/`; await shot(m + 'ic_launcher_foreground.png', 108 * s, art(.54, 0), 1); await shot(m + 'ic_launcher_background.png', 108 * s, art(0, 1));
  await shot(m + 'ic_launcher.png', 48 * s, art(.84, 1, 100), 1); await shot(m + 'ic_launcher_round.png', 48 * s, art(.76, 1, 256), 1);
  await shot(`${res}drawable-${d}/splash_icon.png`, 128 * s, art(.86, 0), 1);
}
await b.close();
for (const f of readdirSync(res)) if (/^drawable-(land|port)-/.test(f)) rmSync(res + f, { recursive: true }); rmSync(res + 'drawable/splash.png', { force: true });

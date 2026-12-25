# 金継ぎ一筆

割れた皿のひびを漆の筆でなぞり、乾く前に金の粉を蒔き、余分な粉を吹き飛ばす3Dゲーム（段階2の試作）。
遊ぶ場所：https://techgymjp.github.io/Kintsugi/

- 組み立て作業は不要。`main` をそのまま GitHub Pages で公開する（Settings → Pages → Deploy from a branch → `main` / `/ (root)`）
- 手元で動かす時は `python3 -m http.server 8123`

| 場所 | 内容 |
|---|---|
| `js/config.js` | **調整する数値はすべてここ**（乾く時間、線の太さ、粉の量、判定の幅、払う強さ、画質） |
| `js/plate.js` | 漆・粉・金の状態と、できばえの計算 |
| `js/cracks.js` | はじいた場所・向き・強さからひびを作る。最少の筆数の計算 |
| `js/render.js` `js/shaders.js` | 3Dの描画（WebGL2。外部ライブラリなし） |
| `js/i18n.js` | 20言語の文言 |
| `js/audio.js` `tools/make_audio.py` | 音の再生と、音を作るスクリプト（すべて自作） |
| `tools/play.mjs` | 自動で1回遊ぶテスト（Playwright） |
| `tools/test-cracks.mjs` `tools/test-strokes.mjs` | ひびの形と、筆数の数え方の検査 |

題名の書体は Yuji Syuku（SIL Open Font License、`fonts/OFL.txt`）。

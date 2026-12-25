# 金継ぎ一筆

器をはじいて割り、ひびを漆の筆でなぞり、乾く前に金の粉を蒔き、余分な粉を吹き飛ばす3Dゲーム（段階4の試作）。
器は小皿・飯碗・湯のみ・徳利・大皿の5つ。直した器は、遊んだ端末の中の棚に並ぶ。
「今日の一椀」は日付からひびを決めるので、サーバーなしで全員が同じ器を直す。**ひびの作り方や器の並びを変えると、その日の形も変わる**（変えたら `tools/test-daily.mjs` を実行）。
遊ぶ場所：https://techgymjp.github.io/Kintsugi/

- 組み立て作業は不要。`main` をそのまま GitHub Pages で公開する（Settings → Pages → Deploy from a branch → `main` / `/ (root)`）
- **公開の前に `node tools/stamp.mjs` を実行する**（読み込み先に版の印を付ける。忘れると、ブラウザに残った前の版と混ざって壊れる）
- 手元で動かす時は `python3 -m http.server 8123`

| 場所 | 内容 |
|---|---|
| `js/config.js` | **調整する数値はすべてここ**（乾く時間、線の太さ、粉の量、判定の幅、払う強さ、画質） |
| `js/vessels.js` | 5つの器の形・うわぐすり・ひびの長さ・光 |
| `js/shelf.js` | 棚の保存（IndexedDB） |
| `js/plate.js` | 漆・粉・金の状態と、できばえの計算 |
| `js/cracks.js` | はじいた場所・向き・強さからひびを作る。最少の筆数の計算 |
| `js/render.js` `js/shaders.js` | 3Dの描画（WebGL2。外部ライブラリなし） |
| `js/i18n.js` | 20言語の文言 |
| `js/audio.js` `tools/make_audio.py` | 音の再生と、音を作るスクリプト（すべて自作） |
| `tools/play.mjs` `tools/hand.mjs` | 器を選んで自動で1回遊ぶテスト（Playwright） |
| `tools/test-cracks.mjs` `tools/test-strokes.mjs` `tools/test-daily.mjs` | ひびの形、筆数の数え方（5器）、今日の一椀の検査 |

題名の書体は Yuji Syuku（SIL Open Font License、`fonts/OFL.txt`）。

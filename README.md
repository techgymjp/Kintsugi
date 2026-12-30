# 金継ぎ一筆

器をはじいて割り、ひびを漆の筆でなぞり、乾く前に金の粉を蒔き、余分な粉を吹き飛ばす3Dゲーム。ブラウザ版と Android アプリ版があります。
器は小皿・飯碗・湯のみ・徳利・大皿の5つ。直した器は、遊んだ端末の中の棚に並ぶ。
「今日の一椀」は日付からひびを決めるので、サーバーなしで全員が同じ器を直す。**ひびの作り方や器の並びを変えると、その日の形も変わる**（変えたら `tools/test-daily.mjs` を実行）。
遊ぶ場所：https://techgymjp.github.io/Kintsugi/

- 組み立て作業は不要。`main` をそのまま GitHub Pages で公開する（Settings → Pages → Deploy from a branch → `main` / `/ (root)`）
- **公開の前に `node tools/stamp.mjs` を実行する**（読み込み先に版の印を付ける。忘れると、ブラウザに残った前の版と混ざって壊れる）
- 手元で動かす時は `python3 -m http.server 8123`

| 場所 | 内容 |
|---|---|
| `js/config.js` | **調整する数値はすべてここ**（乾く時間、線の太さ、粉の量、判定の幅、払う強さ、画質） |
| `js/vessels.js` | 10の器の形・うわぐすり・ひびの長さ・光 |
| `js/shelf.js` | 棚の保存（IndexedDB） |
| `js/plate.js` | 漆・粉・金の状態と、できばえの計算 |
| `js/cracks.js` | はじいた場所・向き・強さからひびを作る。最少の筆数の計算 |
| `js/render.js` `js/shaders.js` | 3Dの描画（WebGL2。外部ライブラリなし） |
| `js/i18n.js` | 20言語の文言 |
| `js/audio.js` `tools/make_audio.py` | 音の再生と、音を作るスクリプト（すべて自作） |
| `js/ads.js` | 広告（アプリの時だけ動く。広告ユニットの ID もここ） |
| `scripts/build-web.js` | アプリに同梱するファイルを `www/` にまとめる |
| `tools/test-app.mjs` | アプリだけの動き（広告の場面、一時停止、戻るボタン、やり直し、共有）の検査 |
| `tools/make-icons.mjs` `tools/store-shots.mjs` | アイコンとストア用の画像を作る |
| `tools/make-ogp.mjs` | シェア用の画像 `img/ogp.jpg` を作る（全言語共通、文字なし） |
| `tools/play.mjs` `tools/hand.mjs` | 器を選んで自動で1回遊ぶテスト（Playwright） |
| `tools/test-cracks.mjs` `tools/test-strokes.mjs` `tools/test-daily.mjs` | ひびの形、筆数の数え方（5器）、今日の一椀の検査 |

題名の書体は Yuji Syuku（SIL Open Font License、`fonts/OFL.txt`）。

## Android アプリ

構成は techgymjp/jet-fighter の `docs/ANDROID_PORTING.md` と同じ（Capacitor 8 と AdMob）。パッケージ名は `jp.techgym.kintsugi`。

- 動作確認用のアプリ：https://github.com/techgymjp/Kintsugi/releases/tag/android-latest
- APK を直接：https://github.com/techgymjp/Kintsugi/releases/latest/download/kintsugi.apk

![リリース画面のQRコード](docs/apk-qr.png)

- `main` にプッシュすると GitHub Actions が APK（テスト広告）を作り、上の画面に載せる
- GitHub Secrets に署名鍵の4つ（`ANDROID_KEYSTORE_BASE64` `ANDROID_KEYSTORE_PASSWORD` `ANDROID_KEY_ALIAS` `ANDROID_KEY_PASSWORD`）を登録すると、Google Play 用の AAB も作る
- 本番の広告 ID は、`js/ads.js` の `production` と `android/app/src/main/res/values/strings.xml` の `admob_app_id` に入れる。**空の種類は本番では出ない**
- 広告を出す場面：バナーは題名・遊び方・一時停止・結果。全画面は、遊び始める時、題名へ戻る時、一時停止からつづける時、次の器・もう一度の時に毎回
- 広告を見ると、同じ器の同じひびを直せる（1つの器につき5回まで。回数は結果とシェアに出る）。「今日の一椀」は1日1回なので対象外
- ストアの掲載文と画像は `docs/store/`

## ライセンス

著作権はテックジム株式会社に帰属します。許可のない複製・改変・再配布・公開・販売はできません。テックジムの受講生が学習のために使うことは許可します。くわしくは `LICENSE`。

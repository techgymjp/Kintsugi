# Google Play ストア掲載情報

- パッケージ名: `jp.techgym.kintsugi`（一度公開すると変えられません）
- カテゴリ: ゲーム ＞ カジュアル（またはパズル）
- プライバシーポリシー: 日本語 https://techgym.jp/privacy-policy/ ・英語 https://techgym.jp/privacy-policy-en/
- 既定の言語は英語（en-US）。掲載文と画像は20言語
- **商標（J-PlatPat の第9類・第41類）は未確認**

| 内容 | 場所 | 作り方 |
| --- | --- | --- |
| 掲載文の元（1行目=アプリ名、2行目=簡単な説明、3行目=画像の見出し、4行目から=詳しい説明） | `listings/src/<言語>.txt` | 手で直す |
| ストアに送る掲載文 | `listings/listings.json` | `node tools/store-text.mjs`（字数と使えない言葉も検査） |
| スクリーンショット6枚とフィーチャーグラフィック | `play/<言語>/` | `node tools/store-shots.mjs ja en …`（手元のサーバーが必要） |
| アイコン | `play/icon-512.png` | `node tools/make-icons.mjs`（`icon-512.png` を写す） |
| リリースノート | `release-notes.json` | 手で直す |

登録と申請は `techgymjp/play-publisher` の GitHub Actions から行います（main に入っている内容が使われます）。

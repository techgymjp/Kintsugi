// アプリに同梱するファイルを www/ にまとめる（ウェブ版はリポジトリをそのまま公開するので、使わない）
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www'), at = f => path.join(out, f);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
for (const item of ['index.html', 'css', 'js', 'audio', 'fonts', 'img/icon.svg']) fs.cpSync(path.join(root, item), at(item), { recursive: true });

// 自動テスト用の仕組みと、ウェブ版だけの部分（検索・SNS向けの情報）は、隠すのではなくファイルから取り除く
const cut = (f, re, to = '') => { const a = fs.readFileSync(at(f), 'utf8'), b = a.replace(re, to); if (a === b) throw new Error(`${f}: ${re} が見つかりません`); fs.writeFileSync(at(f), b); };
cut('js/main.js', /\/\* test:start \*\/[\s\S]*?\/\* test:end \*\/\n?/g);
cut('js/main.js', "const TEST = new URLSearchParams(location.search).has('test');", 'const TEST = false;');
cut('index.html', /<meta (?:property="og:|name="twitter:).*\n/g);
cut('index.html', /<link rel="apple-touch-icon".*\n/);
cut('index.html', / *<p id="play">.*\n/); // Google Play への案内は、アプリの中では出さない

// Google Play 用のビルドだけ、本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(at('js/ads-config.js'), `// ビルド時に生成\nwindow.AD_MODE = '${mode}';\n`);
const name = process.env.VERSION_NAME || require('../package.json').version, version = process.env.VERSION_CODE ? `v${name} (build ${process.env.VERSION_CODE})` : `v${name} (dev)`;
fs.writeFileSync(at('js/build-info.js'), `// ビルド時に生成\nwindow.APP_VERSION = '${version}';\n`);
cut('index.html', '<script type="module"', '<script src="js/ads-config.js"></script><script src="js/build-info.js"></script>\n<script type="module"');
if (/__g|test:start/.test(fs.readFileSync(at('js/main.js'), 'utf8').replace(/window\.__day/g, ''))) throw new Error('テスト用の仕組みが残っています');
console.log(`www/ を作りました（広告: ${mode}、版: ${version}）`);

// 公開の前に必ず実行する。js と css の読み込み先に、中身から作った版の印（?v=…）を付ける。
// これがないと、ブラウザに残った前の版のファイルと新しい版が混ざり、ひびが出ないなどの不具合が起きる。
// 使い方: node tools/stamp.mjs （--check を付けると、印が正しいかだけを調べる）
import { readFileSync, writeFileSync, readdirSync } from 'fs'; import { createHash } from 'crypto';
const root = new URL('../', import.meta.url), check = process.argv.includes('--check'), js = readdirSync(new URL('js/', root)).filter(f => f.endsWith('.js')).sort().map(f => 'js/' + f), files = [...js, 'css/style.css', 'index.html'];
const text = Object.fromEntries(files.map(f => [f, readFileSync(new URL(f, root), 'utf8')])), bare = s => s.replace(/(\.(?:js|css))\?v=\w+/g, '$1');
const v = createHash('sha256').update(files.map(f => f + bare(text[f])).join('\n')).digest('hex').slice(0, 8); let old = 0;
for (const f of files) {
  const s = f === 'index.html' ? bare(text[f]).replace(/((?:href|src)="(?:js|css)\/[\w-]+\.(?:js|css))"/g, `$1?v=${v}"`) : f.endsWith('.js') ? bare(text[f]).replace(/^(import .*?'\.\/[\w-]+\.js)'/gm, `$1?v=${v}'`) : text[f];
  if (s !== text[f]) { old++; if (!check) writeFileSync(new URL(f, root), s); }
}
console.log(check ? (old ? `印が古いファイル ${old}` : '印は正しい') : `版 ${v}`); if (check && old) process.exit(1);

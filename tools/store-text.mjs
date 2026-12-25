// ストアの掲載文を作る。docs/store/listings/src/<言語>.txt（1行目=アプリ名、2行目=簡単な説明、3行目=画像の見出し6つ、4行目から=詳しい説明）
// {v_dish} などは、ゲームの中の言葉（js/i18n.js）に置き換えるので、画面の表記と必ず一致する
import { readFileSync, writeFileSync, existsSync } from 'fs'; const root = new URL('../', import.meta.url), at = p => new URL(p, root);
const { KEYS, T } = new Function(readFileSync(at('js/i18n.js'), 'utf8').split('export')[0] + ';return { KEYS, T }')();
export const CODES = { ja: 'ja-JP', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ko: 'ko-KR', 'zh-Hant': 'zh-TW', id: 'id', ru: 'ru-RU', vi: 'vi', tr: 'tr-TR', th: 'th', ar: 'ar', hi: 'hi-IN', bn: 'bn-BD', ur: 'ur', sw: 'sw', ta: 'ta-IN' };
export const read = l => { const [title, short, caps, ...full] = readFileSync(at(`docs/store/listings/src/${l}.txt`), 'utf8').trim().split('\n'); return { title, short, caps: caps.split('|'), full: full.join('\n').replace(/\{(\w+)\}/g, (_, k) => { const i = KEYS.indexOf(k); if (i < 0) throw new Error(`${l}: {${k}} がない`); return T[l][1][i]; }) }; };
if (process.argv[1]?.endsWith('store-text.mjs')) {
  const out = {}; let bad = 0;
  for (const l in CODES) {
    if (!existsSync(at(`docs/store/listings/src/${l}.txt`))) { console.log(l, 'まだない'); bad++; continue; }
    const r = read(l), n = [r.title.length, r.short.length, r.full.length], name = T[l][1][0].split('|')[0], ng = [];
    if (n[0] > 30) ng.push('題名が長い'); if (n[1] > 80) ng.push('短い説明が長い'); if (n[2] < 3000) ng.push(`あと${3000 - n[2]}字`); if (n[2] > 4000) ng.push(`${n[2] - 4000}字多い`); if (r.caps.length !== 6) ng.push('見出しが6つでない');
    if (!r.title.startsWith(name)) ng.push('題名がゲーム内と違う'); if (/無料|No\.? ?1\b|\bfree\b|\bbest\b|gratis|gratuit|kostenlos|бесплатн|miễn phí|ücretsiz|무료|免費|ฟรี|مجان|मुफ़्त/i.test(r.title + r.short + r.full)) ng.push('使えない言葉');
    if (ng.length) bad++; console.log(l, n.join(' / '), ng.join('、') || 'よし'); out[CODES[l]] = { title: r.title, short: r.short, full: r.full };
  }
  writeFileSync(at('docs/store/listings/listings.json'), JSON.stringify(out, null, 1) + '\n'); process.exit(bad ? 1 : 0);
}

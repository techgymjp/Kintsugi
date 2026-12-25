// Google AdMob の広告。Android アプリの時だけ動き、ウェブ版では何もしない（構成は techgymjp/corner-kick と同じ）
import * as A from './audio.js?v=66c9450f';
const UNITS = {
  // Google 公式のテスト用広告ユニット
  test: { interstitial: 'ca-app-pub-3940256099942544/1033173712', rewarded: 'ca-app-pub-3940256099942544/5224354917', banner: 'ca-app-pub-3940256099942544/6300978111' },
  // 本番の広告ユニット（AdMob の「金継ぎ一筆」Android）。空の種類は、本番のビルドでは出さない
  production: { interstitial: 'ca-app-pub-6411535997477460/1379971052', rewarded: 'ca-app-pub-6411535997477460/4872172706', banner: 'ca-app-pub-6411535997477460/9581894708' },
};
const RETRY_MS = 20000, cap = window.Capacitor;
export const NATIVE = !!cap?.isNativePlatform?.();
export const plugin = name => NATIVE ? cap.Plugins?.[name] : null;
const testing = window.AD_MODE !== 'production', ids = UNITS[testing ? 'test' : 'production'], isTesting = testing;
const AdMob = Object.values(ids).some(Boolean) ? plugin('AdMob') : null;
export const available = !!AdMob, canReward = available && !!ids.rewarded, hasBanner = available && !!ids.banner;
export let showing = false, privacyRequired = false; // privacyRequired=「広告の設定」を開けるようにする地域か（EU など）
let ready = false; const waiters = {}, wait = ms => new Promise(ok => setTimeout(ok, ms, false));

const slots = {
  inter: { id: ids.interstitial, loaded: false, pending: null, load: () => AdMob.prepareInterstitial({ adId: ids.interstitial, isTesting }) },
  reward: { id: ids.rewarded, loaded: false, pending: null, load: () => AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting }) },
};
/** 先に読み込んでおく。失敗したら、少し待って再挑戦する */
function prepare(kind) {
  const s = slots[kind]; if (!ready || !s.id) return Promise.resolve(false); if (s.loaded) return Promise.resolve(true);
  return s.pending ||= s.load().then(() => s.loaded = true, () => { clearTimeout(s.retry); s.retry = setTimeout(prepare, RETRY_MS, kind); return false; }).finally(() => { s.pending = null; });
}
const ensure = (kind, ms) => slots[kind].loaded ? Promise.resolve(true) : Promise.race([initDone.then(() => prepare(kind)), wait(ms)]);
function finish(kind, value) { if (!waiters[kind]) return; showing = false; A.pause(false); syncBanner(); const w = waiters[kind]; waiters[kind] = null; prepare(kind); w(value); }
function show(kind, call) {
  showing = true; slots[kind].loaded = false; A.pause(true); syncBanner();
  return new Promise(ok => { waiters[kind] = ok; call().catch(() => finish(kind, false)); });
}
/** 全画面広告。閉じたら終わる。読み込めていなければ ms だけ待ち、だめなら出さない */
export async function interstitial(ms = 3000) { if (!AdMob || showing || !ids.interstitial || !await ensure('inter', ms)) return; await show('inter', () => AdMob.showInterstitial()); }
/** 見るかどうかを遊ぶ人が選ぶ広告。'rewarded'=最後まで見た 'skipped'=途中で閉じた 'unavailable'=読み込めなかった */
export async function rewarded() { if (!canReward || showing || !await ensure('reward', 8000)) return 'unavailable'; return await show('reward', () => AdMob.showRewardVideoAd()) ? 'rewarded' : 'skipped'; }

// 下のバナー。題名・遊び方・一時停止・結果の画面だけに出し、遊んでいる間は隠す
const banner = { want: false, state: 'none', busy: false };
export function setBanner(want) { banner.want = want; syncBanner(); }
async function syncBanner() {
  if (!hasBanner || !ready || banner.busy) return; const to = banner.want && !showing ? 'shown' : 'hidden'; if (to === banner.state || to === 'hidden' && banner.state === 'none') return;
  banner.busy = true; let ok = true;
  try {
    if (to === 'hidden') await AdMob.hideBanner(); else if (banner.state === 'none') await AdMob.showBanner({ adId: ids.banner, adSize: 'BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting }); else await AdMob.resumeBanner();
    banner.state = to;
  } catch { ok = false; if (to === 'shown') banner.state = 'none'; }
  banner.busy = false; if (ok) syncBanner(); // 待つ間に画面が変わっていたら、追いかける
}
/** 同意した内容を、あとから変えるための画面 */
export const privacyOptions = () => AdMob?.showPrivacyOptionsForm().catch(() => {});

async function init() {
  try { await AdMob.initialize({ initializeForTesting: testing }); } catch { return; }
  // EU などで必要な同意の確認。確認そのものに失敗した時は、同意のいらない地域とみなして続ける
  try {
    let c = await AdMob.requestConsentInfo(); if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
    ready = c.canRequestAds !== false; privacyRequired = c.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch { ready = true; }
  let got = false; const on = (e, f) => AdMob.addListener(e, f);
  on('interstitialAdDismissed', () => finish('inter')); on('interstitialAdFailedToShow', () => finish('inter'));
  on('onRewardedVideoAdShowed', () => { got = false; }); on('onRewardedVideoAdReward', () => { got = true; });
  on('onRewardedVideoAdDismissed', () => finish('reward', got)); on('onRewardedVideoAdFailedToShow', () => finish('reward', false));
  prepare('inter'); prepare('reward'); syncBanner();
}
export const initDone = AdMob ? init() : Promise.resolve();

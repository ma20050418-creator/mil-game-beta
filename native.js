// 네이티브 기능 브리지: 게임(www/index.html)은 window.Native만 사용한다.
// 브라우저에서 열면 isNative=false가 되어 게임의 모의 광고·멤버십으로 동작한다.
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { AdMob, RewardAdPluginEvents } from '@capacitor-community/admob';
import { Purchases } from '@revenuecat/purchases-capacitor';

// ▼ 출시 전에 반드시 바꿀 값 ─────────────────────────────
const CFG = {
  // 지금은 구글 공식 "테스트용" 보상형 광고 단위. AdMob 콘솔에서 만든 실제 ID로 교체.
  rewardedId: {
    android: 'ca-app-pub-3940256099942544/5224354917',
    ios: 'ca-app-pub-3940256099942544/1712485313',
  },
  adTesting: true, // 출시 빌드에서 false
  // RevenueCat 대시보드 > API keys 의 공개 SDK 키
  rcKey: { android: 'goog_여기에_키', ios: 'appl_여기에_키' },
  entitlement: 'membership', // RevenueCat에서 만든 권한(Entitlement) 식별자
};
// ─────────────────────────────────────────────────────

const isNative = Capacitor.isNativePlatform();
const plat = Capacitor.getPlatform();
const KEYS = ['rk-legacy', 'rk-save', 'rk-bgm'];

async function initAds() {
  await AdMob.initialize({ initializeForTesting: CFG.adTesting });
  try { // 유럽 등 동의가 필요한 지역의 UMP 동의 창
    const info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === 'REQUIRED') await AdMob.showConsentForm();
  } catch (e) { console.warn('consent', e); }
}
async function initPurchases() {
  const apiKey = CFG.rcKey[plat];
  if (!apiKey || apiKey.includes('여기에')) return false;
  await Purchases.configure({ apiKey });
  return true;
}

let rcReady = Promise.resolve(false);
const ready = (async () => {
  if (!isNative) return;
  // 기기 저장소(Preferences)에 있던 기록을 localStorage로 복원 (앱 재설치·웹뷰 초기화 대비)
  for (const k of KEYS) {
    try {
      const { value } = await Preferences.get({ key: k });
      if (value && !localStorage.getItem(k)) localStorage.setItem(k, value);
    } catch (e) {}
  }
  initAds().catch(e => console.warn('admob', e));
  rcReady = initPurchases().then(ok => { window.Native.iap = ok; return ok; }).catch(e => { console.warn('rc', e); return false; });
})();

function showRewarded() {
  return new Promise(async (resolve) => {
    let got = false; const subs = [];
    const done = (ok) => { subs.forEach(s => s.remove()); resolve(ok); };
    try {
      subs.push(await AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { got = true; }));
      subs.push(await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => done(got)));
      subs.push(await AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => done(false)));
      await AdMob.prepareRewardVideoAd({ adId: CFG.rewardedId[plat], isTesting: CFG.adTesting });
      await AdMob.showRewardVideoAd();
    } catch (e) { console.warn('reward', e); done(false); }
  });
}

async function isMember(restore) {
  if (!(await rcReady)) return false;
  const { customerInfo } = restore ? await Purchases.restorePurchases() : await Purchases.getCustomerInfo();
  return !!customerInfo.entitlements.active[CFG.entitlement];
}
async function buyMember() {
  if (!(await rcReady)) throw new Error('RevenueCat 미설정');
  const offerings = await Purchases.getOfferings();
  const pkg = offerings.current && offerings.current.availablePackages[0];
  if (!pkg) throw new Error('판매 중인 상품 없음');
  const { customerInfo } = await Purchases.purchasePackage({ aPackage: pkg });
  return !!customerInfo.entitlements.active[CFG.entitlement];
}

window.Native = {
  isNative, ready, iap: false, // iap: RevenueCat 키가 설정돼 실제 결제가 가능한지 (아니면 게임이 모의 멤버십으로 동작)
  save: (key, value) => { if (isNative) Preferences.set({ key, value }).catch(() => {}); },
  haptic: () => { if (isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); },
  showRewarded, isMember, buyMember,
};

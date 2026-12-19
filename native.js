// 베타용 네이티브 브리지: 광고·결제 SDK 없이 저장과 진동만 연결한다.
// 출시 때는 native.release.js(광고·멤버십 포함)를 native.js로 바꿔 쓰고 index.html의 BETA를 false로.
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

const isNative = Capacitor.isNativePlatform();
const KEYS = ['rk-legacy', 'rk-save', 'rk-bgm'];

const ready = (async () => {
  if (!isNative) return;
  for (const k of KEYS) {
    try {
      const { value } = await Preferences.get({ key: k });
      if (value && !localStorage.getItem(k)) localStorage.setItem(k, value);
    } catch (e) {}
  }
})();

function save(key, value) {
  if (!isNative) return;
  Preferences.set({ key, value: value || '' }).catch(() => {});
}
function haptic(kind) {
  if (!isNative) return;
  Haptics.impact({ style: kind === 'big' ? ImpactStyle.Heavy : ImpactStyle.Light }).catch(() => {});
}

window.Native = {
  isNative, ready, iap: false, save, haptic,
  showRewarded: () => Promise.resolve(false),
  isMember: () => Promise.resolve(false),
  buyMember: () => Promise.resolve(false),
};

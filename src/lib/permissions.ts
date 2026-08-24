import { isNative } from './native';

/**
 * 네이티브 권한(카메라·사진)을 한곳에서 다룬다.
 * 알림(APNs)은 nativePush.ts 가 담당하고, 여기서는 카메라/사진첩만 본다.
 * 이 앱이 쓰는 네이티브 권한은 카메라·사진·알림 세 가지뿐이다
 * (위치는 MRT 수동 선택이라 CoreLocation 을 안 쓰고, 마이크·연락처도 안 쓴다).
 */
export type PermState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const mapState = (x?: string): PermState => {
  if (x === 'granted' || x === 'limited') return 'granted';
  if (x === 'denied') return 'denied';
  if (!x) return 'unsupported';
  return 'prompt'; // 'prompt' | 'prompt-with-rationale'
};

export async function checkCameraPhotos(): Promise<{ camera: PermState; photos: PermState }> {
  if (!isNative) return { camera: 'unsupported', photos: 'unsupported' };
  try {
    const { Camera } = await import('@capacitor/camera');
    const s = await Camera.checkPermissions();
    return { camera: mapState(s.camera), photos: mapState(s.photos) };
  } catch {
    return { camera: 'unsupported', photos: 'unsupported' };
  }
}

/** OS 권한 팝업을 띄운다(아직 안 물어본 항목만). 이미 거부됐으면 iOS 는 다시 안 띄우니 설정으로 보내야 한다. */
export async function requestCameraPhotos(): Promise<{ camera: PermState; photos: PermState }> {
  if (!isNative) return { camera: 'unsupported', photos: 'unsupported' };
  try {
    const { Camera } = await import('@capacitor/camera');
    const s = await Camera.requestPermissions({ permissions: ['camera', 'photos'] });
    return { camera: mapState(s.camera), photos: mapState(s.photos) };
  } catch {
    return { camera: 'unsupported', photos: 'unsupported' };
  }
}

/** iOS/안드로이드 앱 설정 화면을 연다(권한을 거부한 뒤 다시 켜려면 여기로 가야 한다). */
export async function openAppSettings(): Promise<boolean> {
  try {
    const { App } = await import('@capacitor/app');
    await App.openUrl({ url: 'app-settings:' });
    return true;
  } catch {
    return false;
  }
}

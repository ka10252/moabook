import { isNative } from '@/lib/native';
import { toast } from 'sonner';
import { openAppSettings } from '@/lib/permissions';

/** 권한 거부 시 매번 안내 — iOS는 시스템 팝업을 최초 1회만 띄우므로 그 뒤엔 앱이 직접 알려야 한다. */
function warnPermission(source: PhotoSource) {
  const what = source === 'camera' ? '카메라' : '사진';
  toast.error(`${what} 권한이 꺼져 있어요`, {
    description: `설정에서 ${what} 접근을 켜면 사용할 수 있어요.`,
    action: { label: '설정 열기', onClick: () => { void openAppSettings(); } },
    duration: 6000,
  });
}

/**
 * 사진 한 장 고르기 — 앱에서는 카메라/앨범, 웹에서는 파일 선택.
 *
 * 왜 따로 두나
 *  · 앱에서 `<input type="file">` 을 쓰면 iOS 가 파일 앱 시트를 먼저 띄운다.
 *    책을 등록하는 사람은 대개 **책이 손에 있는 상태**라, 파일을 고르는 게 아니라 찍고 싶다.
 *  · Apple 심사 4.2(Minimum Functionality) — 웹을 감싸기만 한 앱은 반려된다.
 *    카메라는 이 앱에서 억지스럽지 않은 유일한 네이티브 기능이다.
 *
 * 반환은 **Blob 하나로 통일**한다. 부르는 쪽이 웹이냐 앱이냐를 몰라도 되게.
 * 취소하면 null.
 */
export type PhotoSource = 'camera' | 'library';

/** 앱에서 카메라를 쓸 수 있는가 (웹에서는 항상 false) */
export const canUseNativeCamera = isNative;

export async function pickPhoto(source: PhotoSource): Promise<Blob | null> {
  if (!isNative) return null;   // 웹은 부르는 쪽이 <input type="file"> 을 쓴다

  const { Camera, CameraResultType, CameraSource } = await import('@capacitor/camera');

  // 권한 선확인. 최초엔 시스템 팝업을 띄우고(request), 이미 거부돼 있으면 OS는 다시 안 물으므로
  // 앱이 직접 "설정에서 켜세요" 안내를 매번 띄운다. (예전엔 거부 시 조용히 null → '아무 일도 안 일어남')
  const need: 'camera' | 'photos' = source === 'camera' ? 'camera' : 'photos';
  try {
    let perm = await Camera.checkPermissions();
    let state = perm[need];
    if (state === 'prompt' || state === 'prompt-with-rationale') {
      perm = await Camera.requestPermissions({ permissions: [need] });
      state = perm[need];
    }
    // 사진은 'limited'(제한 접근)도 사용 가능. 카메라는 'granted'만.
    const ok = state === 'granted' || (need === 'photos' && state === 'limited');
    if (!ok) { warnPermission(source); return null; }
  } catch {
    // 권한 조회 자체가 실패하면 아래 getPhoto 를 그대로 시도(기존 동작 유지)
  }

  try {
    const photo = await Camera.getPhoto({
      // uri 로 받아 fetch 한다. base64 로 받으면 큰 사진에서 문자열이 수십 MB가 되어
      // 웹뷰 메모리를 그대로 먹는다.
      resultType: CameraResultType.Uri,
      source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      // 표지는 목록에서 작게 쓰이고 원본은 업로드 한도(5MB)에 걸린다.
      quality: 82,
      width: 1200,
      correctOrientation: true,
      // 자르기는 끄는 게 낫다 — 책은 세로가 길어 기본 정사각 틀에 맞추면 위아래가 잘린다.
      allowEditing: false,
    });

    if (!photo.webPath) return null;
    const res = await fetch(photo.webPath);
    return await res.blob();
  } catch (err) {
    const msg = String((err as { message?: string })?.message ?? err);
    // 사용자가 취소한 경우만 조용히 넘긴다.
    if (/cancel|User cancelled/i.test(msg)) return null;
    // 권한 문제가 여기로 오면(선확인을 못 한 경우 등) 조용히 넘기지 말고 안내한다.
    if (/denied|permission|not authorized|사용 권한/i.test(msg)) { warnPermission(source); return null; }
    throw err;
  }
}

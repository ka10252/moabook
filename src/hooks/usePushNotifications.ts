import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { useAuth } from './useAuth';
import { canReceivePush, needsHomeScreenInstall } from '@/lib/platform';
import {
  canUseNativePush,
  enableNativePush,
  disableNativePush,
  hasNativePush,
  lastNativePushError,
} from '@/lib/nativePush';

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

/**
 * API 존재 여부만으로 판단하면 안 된다.
 * iOS는 홈 화면에 추가하지 않으면 구독 자체가 실패한다 — canReceivePush()가 그 조건까지 본다.
 */
/**
 * ⚠️ 앱(WKWebView)에는 Push API 자체가 없다. 그래서 웹 기준으로만 판단하면
 * 앱에서는 알림 켜기가 영영 'unsupported' 로 막힌다.
 * 앱이면 네이티브(APNs) 길로 간다 — 아래 subscribe/unsubscribe 가 갈라진다.
 */
const isPushSupported = canReceivePush() || canUseNativePush;

/**
 * 알림 켜기가 실패하는 이유는 여러 가지고, 유저가 할 수 있는 조치도 제각각이다.
 * "거부됐어요" 한 마디로 뭉뚱그리면 유저는 브라우저가 막은 건지, 서버가 없는 건지,
 * 로그인이 필요한 건지 알 수 없다. 그래서 실패 사유를 그대로 돌려준다.
 */
export type PushResult =
  | 'granted' // 성공: 권한 + 구독 저장까지 완료
  | 'denied' // 방금 뜬 권한 요청을 거부/무시함
  | 'blocked' // 브라우저 설정에서 이미 차단됨 (요청 자체가 즉시 거부됨)
  | 'needs-login' // 권한은 되지만 구독을 저장할 계정이 없음
  | 'not-configured' // 권한은 받았지만 푸시 서버 키(VAPID)가 아직 없음
  | 'unsupported' // 이 브라우저/환경은 푸시 자체가 불가
  | 'no-service-worker' // 서비스 워커가 뜨지 않았다 (푸시는 SW 위에서만 동작한다)
  | 'no-token' // 앱: 권한은 됐지만 APNs 기기 토큰을 못 받음(엔타이틀먼트/네트워크)
  | 'error';

/**
 * navigator.serviceWorker.ready 는 서비스 워커가 없으면 영원히 대기한다.
 * 거부도 에러도 아니고 그냥 안 끝난다 — 그대로 await 하면 UI가 무기한 스피너로 굳는다.
 * 기다리지 않는 것보다 "안 됐다"고 말해주는 게 낫다.
 */
const SW_READY_TIMEOUT_MS = 8000;

const swReady = async (): Promise<ServiceWorkerRegistration | null> => {
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), SW_READY_TIMEOUT_MS)),
    ]);
  } catch {
    return null;
  }
};

export const usePushNotifications = () => {
  const { user } = useAuth();
  // ⚠️ 네이티브 웹뷰(capacitor://)에는 Notification Web API 자체가 없다 →
  //   Notification.permission 을 그냥 읽으면 ReferenceError 로 알림 팝업이 통째로 크래시했다.
  //   앱은 권한을 Capacitor(APNs)로 따로 관리하므로 여기선 'default'로 시작한다.
  const [permission, setPermission] = useState<NotificationPermission>(
    (typeof Notification !== 'undefined' && isPushSupported) ? Notification.permission : 'default'
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);

  // Check current subscription state on mount / user change
  useEffect(() => {
    if (!isPushSupported || !user) return;
    let cancelled = false;

    if (canUseNativePush) {
      // 앱에는 서비스워커 구독이 없다. 이 기기 토큰이 서버에 있는지로 판단한다.
      hasNativePush(user.id).then((on) => { if (!cancelled) setIsSubscribed(on); });
      return () => { cancelled = true; };
    }

    swReady().then(async (reg) => {
      if (cancelled || !reg) return;
      const sub = await reg.pushManager.getSubscription();
      if (!cancelled) setIsSubscribed(!!sub);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  /** 실제 구독 + 서버 저장. 성공 여부를 사유와 함께 돌려준다. */
  const subscribe = useCallback(async (): Promise<PushResult> => {
    if (!isPushSupported) return 'unsupported';
    if (!user) return 'needs-login';

    // 앱: APNs. 권한 요청까지 여기서 한 번에 한다(웹처럼 Notification API 가 없다).
    if (canUseNativePush) {
      setLoading(true);
      try {
        const r = await enableNativePush(user.id);
        if (r === 'granted') { setIsSubscribed(true); setPermission('granted'); return 'granted'; }
        if (r === 'denied') { setPermission('denied'); return 'denied'; }
        if (r === 'needs-login') return 'needs-login';
        if (r === 'no-token') return 'no-token';
        return 'error';
      } finally { setLoading(false); }
    }

    // 키가 없으면 구독을 만들 수 없다. 성공한 척하지 않는다.
    if (!VAPID_PUBLIC_KEY) return 'not-configured';

    setLoading(true);
    try {
      const reg = await swReady();
      if (!reg) return 'no-service-worker';

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
      const subJSON = sub.toJSON() as { endpoint: string; keys?: object };
      const { error } = await supabase.from('push_subscriptions').upsert(
        {
          user_id: user.id,
          endpoint: subJSON.endpoint,
          subscription: subJSON as unknown as Json,
          // 채널을 명시한다. 기본값이 'web' 이라 없어도 되지만, 앱(APNs)이 같은 표를
          // 쓰기 시작한 이상 "이건 웹"이라고 코드에 남겨두는 편이 덜 헷갈린다.
          channel: 'web',
        },
        { onConflict: 'user_id,endpoint' }
      );
      if (error) throw error;

      setIsSubscribed(true);
      setPermission('granted');
      return 'granted';
    } catch (err) {
      console.error('Push subscribe error:', err);
      return 'error';
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const unsubscribe = useCallback(async () => {
    if (canUseNativePush) {
      setLoading(true);
      try {
        await disableNativePush(user?.id);
        setIsSubscribed(false);
      } finally { setLoading(false); }
      return;
    }

    if (!isPushSupported || !user) return;
    setLoading(true);
    try {
      const reg = await swReady();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        const endpoint = sub.toJSON().endpoint;
        await sub.unsubscribe();
        if (endpoint) {
          await supabase
            .from('push_subscriptions')
            .delete()
            .eq('user_id', user.id)
            .eq('endpoint', endpoint);
        }
      }
      // 구독을 못 찾았더라도 끈 것으로 본다. 껐는데 토글이 켜진 채로 남으면 유저는 다시 못 끈다.
      setIsSubscribed(false);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const requestAndSubscribe = useCallback(async (): Promise<PushResult> => {
    if (!isPushSupported) return 'unsupported';
    // 앱은 권한 요청이 subscribe 안에 들어 있다 (Notification API 가 없다)
    if (canUseNativePush) return subscribe();

    // 브라우저 설정에서 이미 차단해 두면 requestPermission()은 창도 안 띄우고 즉시 denied다.
    // 이 경우 "거부하셨네요"가 아니라 "설정에서 풀어주세요"를 안내해야 한다.
    if (Notification.permission === 'denied') {
      setPermission('denied');
      return 'blocked';
    }

    const perm = await Notification.requestPermission();
    setPermission(perm);
    if (perm !== 'granted') return 'denied';

    return subscribe();
  }, [subscribe]);

  return {
    isPushSupported,
    /** iOS인데 아직 홈 화면에 추가하지 않아 푸시를 받을 수 없는 상태 */
    needsHomeScreenInstall: needsHomeScreenInstall(),
    /** 푸시 서버 키가 아직 배포되지 않았다 (로컬/미배포 환경) */
    isPushConfigured: !!VAPID_PUBLIC_KEY,
    permission,
    isSubscribed,
    loading,
    requestAndSubscribe,
    unsubscribe,
  };
};

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

/** 실패 사유별 안내 문구 — 유저가 다음에 뭘 하면 되는지가 담겨야 한다. */
export const pushResultMessage = (result: PushResult): string => {
  switch (result) {
    case 'granted':
      return '알림을 켰습니다';
    case 'denied':
      return '알림 권한을 허용하지 않으셨어요. 나중에 프로필에서 다시 켤 수 있습니다.';
    case 'blocked':
      return '브라우저에서 이 사이트의 알림이 차단돼 있어요. 주소창 왼쪽 자물쇠 → 알림 → 허용으로 바꿔주세요.';
    case 'needs-login':
      return '알림을 받으려면 먼저 로그인이 필요해요.';
    case 'not-configured':
      return '알림 서버가 아직 준비 중이에요. 정식 배포 후 사용할 수 있습니다.';
    case 'unsupported':
      return '이 브라우저에서는 알림을 받을 수 없어요.';
    case 'no-service-worker':
      return '알림 준비에 실패했어요. 페이지를 새로고침한 뒤 다시 시도해주세요.';
    case 'no-token':
      return `기기 알림 토큰을 받지 못했어요${lastNativePushError ? `: ${lastNativePushError.slice(0, 90)}` : ' (Wi-Fi/데이터 확인 후 다시 시도)'}`;
    default:
      return '알림 설정 저장에 실패했어요. 잠시 후 다시 시도해주세요.';
  }
};

import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { isNative } from '@/lib/native';

/**
 * 포그라운드/백그라운드 상태를 서버에 알린다(profiles.last_active_at).
 *
 * send-push 가 이 값을 보고 "지금 앱을 보고 있으면 푸시를 건너뛴다"를 판단한다.
 * 알림 매트릭스: 보고 있는 대화=아무것도 X, 앱 켜짐+다른 화면=인앱 토스트, 앱 안 봄=푸시.
 *
 * - 웹/PWA: visibilitychange + pagehide + 25초 하트비트
 * - 네이티브: 위에 더해 Capacitor App 의 appStateChange 로 즉시 반영
 * 앱에 한 번만 마운트하면 된다(App 루트).
 */
export function usePresence() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    let stopped = false;
    // set_presence 는 새 마이그레이션 RPC — 생성된 타입에 아직 없어 as any (기존 RPC 패턴과 동일)
    const ping = (active: boolean) => { void supabase.rpc('set_presence' as any, { p_active: active }); };

    ping(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') ping(true);
    }, 25_000);

    const onVis = () => ping(document.visibilityState === 'visible');
    const onHide = () => ping(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);

    let appSub: { remove: () => void } | null = null;
    if (isNative) {
      void import('@capacitor/app').then(({ App }) =>
        App.addListener('appStateChange', ({ isActive }) => ping(isActive)).then((h) => {
          if (stopped) h.remove();
          else appSub = h;
        }),
      );
    }

    return () => {
      stopped = true;
      ping(false);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
      appSub?.remove();
    };
  }, [user?.id]);
}

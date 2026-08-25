-- 알림 매트릭스: 수신자가 지금 앱을 보고 있으면(포그라운드) 푸시를 보내지 않는다.
--  · 그 1:1 대화를 보고 있음        → 인앱 토스트 X, 푸시 X (토스트는 클라이언트가 억제)
--  · 앱은 켜져 있지만 다른 화면      → 인앱 토스트 O, 푸시 X
--  · 앱을 안 보고 있음(백그라운드/종료) → 푸시 O
--
-- 이를 위해 '마지막으로 앱을 보고 있던 시각'을 프로필에 남긴다. send-push 가 이 값을 보고
-- 최근(수십 초 이내)이면 포그라운드로 간주해 푸시를 건너뛴다.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_active_at timestamptz;

-- 클라이언트가 포그라운드/백그라운드 전환 때 호출한다.
--  active=true  → now() 기록(포그라운드)
--  active=false → NULL 로 비움(백그라운드로 나감 → 즉시 푸시 가능)
CREATE OR REPLACE FUNCTION public.set_presence(p_active boolean)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.profiles
  SET last_active_at = CASE WHEN p_active THEN now() ELSE NULL END
  WHERE id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.set_presence(boolean) TO authenticated;

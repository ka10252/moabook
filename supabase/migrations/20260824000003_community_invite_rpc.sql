-- 초대 링크는 멤버 누구나 만들 수 있어야 한다(#9b).
-- communities UPDATE 는 방장(RLS)만 되므로, 멤버가 토큰을 만들려면 막혔다.
-- SECURITY DEFINER 함수로, '멤버(또는 방장)이면' 토큰을 보장(없으면 생성)하고 돌려준다.
CREATE OR REPLACE FUNCTION public.ensure_community_invite(p_community_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token text;
  v_is_member boolean;
BEGIN
  -- 호출자가 이 커뮤니티의 멤버(방출 안 됨)이거나 방장인지 확인
  SELECT EXISTS (
    SELECT 1 FROM public.community_members m
    WHERE m.community_id = p_community_id
      AND m.user_id = auth.uid()
      AND COALESCE(m.is_banned, false) = false
  ) OR EXISTS (
    SELECT 1 FROM public.communities c
    WHERE c.id = p_community_id AND c.created_by = auth.uid()
  ) INTO v_is_member;

  IF NOT v_is_member THEN
    RAISE EXCEPTION '커뮤니티 멤버만 초대 링크를 만들 수 있어요';
  END IF;

  SELECT invite_token INTO v_token FROM public.communities WHERE id = p_community_id;

  IF v_token IS NULL OR v_token = '' THEN
    -- 8자리 대문자 토큰 생성
    v_token := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    UPDATE public.communities SET invite_token = v_token WHERE id = p_community_id;
  END IF;

  RETURN v_token;
END;
$$;

GRANT EXECUTE ON FUNCTION public.ensure_community_invite(uuid) TO authenticated;

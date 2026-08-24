-- 동적 OG(링크 미리보기)용 — 초대 토큰으로 커뮤니티 미리보기 정보만 anon에게 내준다.
-- communities 는 RLS로 anon 직접 조회가 막혀 있어, 유효한 초대 토큰일 때만
-- 이름·커버·멤버수를 돌려주는 SECURITY DEFINER 함수를 둔다(전체 목록은 노출 안 됨).
CREATE OR REPLACE FUNCTION public.community_preview(p_token text)
RETURNS TABLE(name text, cover_url text, member_count int)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.name, c.cover_url, c.member_count
  FROM public.communities c
  WHERE c.invite_token = p_token
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.community_preview(text) TO anon, authenticated;

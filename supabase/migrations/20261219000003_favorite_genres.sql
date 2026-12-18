-- 관심 장르 — 온보딩·프로필에서 고르고, 서가 맨 윗줄에 그 장르 책을 모은다.
-- 값은 src/lib/genre.ts 의 GENRES 문자열('소설·시' 등). 나만 보는 값이라 profiles_public 뷰에는 넣지 않는다.
-- profiles는 컬럼 단위로 권한을 준다(20260801000005) — GRANT 를 빠뜨리면 select/update 가 조용히 막힌다.
-- 재실행 안전.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS favorite_genres text[] NOT NULL DEFAULT '{}';

GRANT SELECT (favorite_genres) ON public.profiles TO authenticated;
GRANT UPDATE (favorite_genres) ON public.profiles TO authenticated;

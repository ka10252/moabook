-- YES24 연동 (알라딘 OpenAPI 2026-10-30 종료 대체)
--
-- 1) books 에 카탈로그 식별자만 저장한다. YES24 약관상 상품 정보·이미지를 자체 DB로 쌓을 수 없으므로
--    표지·책등 URL은 저장하지 않고, 화면에 그릴 때 Edge Function(yes24-books)이 ISBN으로 다시 조회한다.
-- 2) yes24_cache: Edge Function 전용 **일시 캐시**(7일, 성능용 — 약관 허용 범위). 앱(anon/authenticated)은 못 본다.
-- 재실행 안전.

ALTER TABLE public.books ADD COLUMN IF NOT EXISTS isbn13 text;
ALTER TABLE public.books ADD COLUMN IF NOT EXISTS yes24_item_id bigint;

COMMENT ON COLUMN public.books.isbn13 IS '카탈로그 ISBN-13 (YES24 조회 키). 없으면 직접 입력한 책';
COMMENT ON COLUMN public.books.yes24_item_id IS 'YES24 상품번호 — 표지·책등·상품 링크 조회용';

CREATE TABLE IF NOT EXISTS public.yes24_cache (
  key        text PRIMARY KEY,            -- ISBN13 또는 'id:<itemId>'
  info       jsonb,                       -- null = YES24에 없음
  fetched_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.yes24_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.yes24_cache FROM anon, authenticated;
GRANT ALL ON public.yes24_cache TO service_role;

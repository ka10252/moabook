-- 책등 이미지 지정(선택) — 카탈로그 판본(isbn13·yes24_item_id)과 책등 이미지 출처를 분리한다.
--   · 등록된 판본에 책등 사진이 없을 때, 같은 책의 다른 판본 책등을 쓰기 위해
--   · 표지를 YES24로 바꾸면 알라딘 표지 주소에서 유도하던 알라딘 책등을 잃으므로, 그 주소를 여기 보존
-- 앱은 이 컬럼을 직접 읽지 않는다 — Edge Function yes24-books(action: books)가 함께 돌려준다.
-- books 는 테이블 단위 SELECT 라 추가 GRANT 불필요. 재실행 안전.

ALTER TABLE public.books ADD COLUMN IF NOT EXISTS spine_url text;
COMMENT ON COLUMN public.books.spine_url IS '책등 이미지 지정(있으면 최우선). 없으면 YES24 sideCover → 알라딘 spineflip → 인쇄된 책등';

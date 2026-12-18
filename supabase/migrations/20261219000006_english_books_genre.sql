-- 2026-12-19 '영문 서적' 장르 — 영문 제목 책은 내용과 상관없이 이 장르로(사용자 결정)
-- 영문 제목 = 한글이 하나도 없고 로마자가 있는 제목 (앱 src/lib/genre.ts isEnglishTitle 와 같은 기준)
-- genre 는 CHECK 제약이 없는 text 라 스키마 변경은 없다. 재실행 안전.
-- updated_at 이 바뀌어 '최근 수정순'이 섞이지 않게 트리거를 잠시 끈다.
BEGIN;
ALTER TABLE public.books DISABLE TRIGGER update_books_updated_at;

UPDATE public.books
   SET genre = '영문 서적'
 WHERE title !~ '[가-힣]'
   AND title ~ '[A-Za-z]'
   AND genre IS DISTINCT FROM '영문 서적';

ALTER TABLE public.books ENABLE TRIGGER update_books_updated_at;
COMMIT;

-- 2026-12-19 『Knowing God』(J.I. Packer) 장르 바로잡기: 자동 분류가 과학·IT로 잘못 넣었던 것 → 신앙·종교
-- updated_at 이 바뀌어 '최근 수정순'이 섞이지 않게 트리거를 잠시 끈다. 재실행 안전.
BEGIN;
ALTER TABLE public.books DISABLE TRIGGER update_books_updated_at;
UPDATE public.books SET genre = '신앙·종교'
 WHERE id = 'd6b9e5d2-4bed-447e-9c5f-dd9dbe1dc844' AND genre IS DISTINCT FROM '신앙·종교';
ALTER TABLE public.books ENABLE TRIGGER update_books_updated_at;
COMMIT;

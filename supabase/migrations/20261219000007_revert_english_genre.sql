-- 2026-12-19 '영문 서적' 장르 되돌리기 — 20261219000006(구버전)으로 바뀐 17권을 원래 장르로 복구
-- 원래 값은 변경 직전 조회값. 이미 다른 장르로 고친 책은 건드리지 않게 genre = '영문 서적' 인 행만. 재실행 안전.
-- updated_at 이 바뀌어 '최근 수정순'이 섞이지 않게 트리거를 잠시 끈다.
BEGIN;
ALTER TABLE public.books DISABLE TRIGGER update_books_updated_at;

UPDATE public.books SET genre = '기타' WHERE id = '8238a6ca-caec-41c3-9d6b-7a911da356ae' AND genre = '영문 서적';  -- This is what inequality looks like
UPDATE public.books SET genre = '신앙·종교' WHERE id = 'dfebcf16-a9f1-4c84-899b-a3189e416f2c' AND genre = '영문 서적';  -- Institutes of the Christian Religion
UPDATE public.books SET genre = '신앙·종교' WHERE id = '7f780fe1-98a6-44fa-96d1-7aa8dea19641' AND genre = '영문 서적';  -- Systematic Theology
UPDATE public.books SET genre = '기타' WHERE id = 'b654f470-f23b-48eb-a9fe-3503b374e789' AND genre = '영문 서적';  -- 12 Rules for Life
UPDATE public.books SET genre = '소설·시' WHERE id = 'a4023568-f63f-4ba9-a983-085c96100fd1' AND genre = '영문 서적';  -- The Seven Husbands of Evelyn Hugo
UPDATE public.books SET genre = '소설·시' WHERE id = '759a6fc3-1664-45fd-9b07-2b3b1308a600' AND genre = '영문 서적';  -- Jane Eyre
UPDATE public.books SET genre = '소설·시' WHERE id = '6b1dd249-1aa6-4ea1-9bae-ca7f18e32ac4' AND genre = '영문 서적';  -- White Nights by Fyodor Dostoyevsky
UPDATE public.books SET genre = '기타' WHERE id = '5d609862-b883-4250-84a3-a3760ef79435' AND genre = '영문 서적';  -- The Art of Loving
UPDATE public.books SET genre = '기타' WHERE id = '7517d1fc-ceae-4ee1-930b-936467a0c52b' AND genre = '영문 서적';  -- Factfulness
UPDATE public.books SET genre = '과학·IT' WHERE id = 'd6b9e5d2-4bed-447e-9c5f-dd9dbe1dc844' AND genre = '영문 서적';  -- Knowing God
UPDATE public.books SET genre = '기타' WHERE id = 'f542d64c-6904-44fe-9258-7ea410f079ec' AND genre = '영문 서적';  -- Shoe Dog
UPDATE public.books SET genre = '기타' WHERE id = 'fea9bcf5-fae2-4bee-9959-bd2085c950c7' AND genre = '영문 서적';  -- Essentialism
UPDATE public.books SET genre = '기타' WHERE id = '6294211f-a6e0-47e8-afea-d4e0378d61f1' AND genre = '영문 서적';  -- Emotional Intelligence
UPDATE public.books SET genre = '기타' WHERE id = 'b79d985b-ec16-486d-bb8c-5164264ec55b' AND genre = '영문 서적';  -- Clear Thinking
UPDATE public.books SET genre = '기타' WHERE id = '16c59ff7-1f42-44ce-af0b-b4ec09b1f82c' AND genre = '영문 서적';  -- The Meritocracy Trap
UPDATE public.books SET genre = '기타' WHERE id = '5d698101-bd3b-44ad-b52b-b11edbf24006' AND genre = '영문 서적';  -- Virtual EI
UPDATE public.books SET genre = '기타' WHERE id = '8c6a828b-2f47-4416-9069-e892b70010b5' AND genre = '영문 서적';  -- Intelligent design

-- 위 목록 밖에서 '영문 서적'이 된 책이 있으면 '기타'로(앱은 더 이상 이 장르를 모른다)
UPDATE public.books SET genre = '기타' WHERE genre = '영문 서적';

ALTER TABLE public.books ENABLE TRIGGER update_books_updated_at;
COMMIT;

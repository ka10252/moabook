-- 대여/반납 상태가 '상대방 기기'에서도 새로고침 없이 반영되게 한다.
-- books·transactions 가 realtime publication 에 빠져 있어, useBooks/useTransactions 의
-- postgres_changes 구독이 아무 이벤트도 못 받고 있었다(같은 기기는 window 이벤트로
-- 갱신되지만, 2계정 상호작용 같은 크로스-디바이스는 수동 새로고침해야 갱신됐다).
--
-- 이미 publication 에 들어 있으면 ADD TABLE 이 에러를 내므로 중복을 잡아 무시한다.
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.books;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;

-- UPDATE/DELETE 이벤트에서 이전 행 값을 payload 로 받으려면 REPLICA IDENTITY FULL 이 필요하다.
ALTER TABLE public.books REPLICA IDENTITY FULL;
ALTER TABLE public.transactions REPLICA IDENTITY FULL;

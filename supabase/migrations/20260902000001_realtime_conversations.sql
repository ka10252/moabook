-- 채팅 대화목록 실시간 최적화용.
-- useChat 이 이제 '내 대화의 메시지'만 재조회하고, 나와의 '새 대화'는 conversations 테이블을
-- 내가 참여자인 것으로 필터해 구독한다(팬아웃 제거). 그 구독이 동작하려면 conversations 가
-- realtime publication 에 있어야 한다. (INSERT 이벤트만 쓰므로 기본 replica identity 로 충분)
-- 이미 들어 있으면 ADD TABLE 이 에러를 내므로 중복을 잡아 무시한다.
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN others THEN NULL;
END $$;

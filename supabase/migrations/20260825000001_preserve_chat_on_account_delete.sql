-- 탈퇴한 상대와의 1:1 대화는 통째로 사라지면 안 된다 — 기록은 남기고 상대만 '알 수 없음'으로.
--
-- 예전엔 conversations.participant_1/2 와 messages.sender_id 가 profiles(id) 를
-- ON DELETE CASCADE 로 참조했다. 그래서 상대가 탈퇴(=프로필 삭제)하면 그 사람이 낀
-- 대화·메시지가 전부 지워져 남은 사람의 대화 기록까지 통째로 없어졌다.
-- 이제 SET NULL 로 바꿔, 프로필이 사라져도 대화·메시지는 남고 참여자/보낸사람만 NULL 이 된다.
-- (RLS 는 auth.uid() = participant_1 OR participant_2 라, 한쪽이 NULL 이어도 남은 쪽은 계속 조회 가능)

-- conversations: 참여자 컬럼 NULL 허용 + FK 를 SET NULL 로 교체
ALTER TABLE public.conversations ALTER COLUMN participant_1 DROP NOT NULL;
ALTER TABLE public.conversations ALTER COLUMN participant_2 DROP NOT NULL;

ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_participant_1_fkey;
ALTER TABLE public.conversations ADD CONSTRAINT conversations_participant_1_fkey
  FOREIGN KEY (participant_1) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_participant_2_fkey;
ALTER TABLE public.conversations ADD CONSTRAINT conversations_participant_2_fkey
  FOREIGN KEY (participant_2) REFERENCES public.profiles(id) ON DELETE SET NULL;

-- messages: 보낸 사람이 탈퇴해도 메시지 내용은 남긴다
ALTER TABLE public.messages ALTER COLUMN sender_id DROP NOT NULL;

ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_sender_id_fkey;
ALTER TABLE public.messages ADD CONSTRAINT messages_sender_id_fkey
  FOREIGN KEY (sender_id) REFERENCES public.profiles(id) ON DELETE SET NULL;

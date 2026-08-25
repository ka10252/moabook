-- 탈퇴 시 계정 삭제가 실패하던 진짜 원인:
--   conversations_participant_pair_key 가 (LEAST(p1,p2), GREATEST(p1,p2)) 전체에 걸린
--   유니크 제약이었다. ON DELETE SET NULL 로 참가자를 NULL 로 바꾸는 순간
--   LEAST/GREATEST 가 NULL 을 무시해 (user, NULL) → 키 (user, user) 로 뭉개지고,
--   자기 자신과의 대화 등 기존 행과 충돌(23505)해 삭제가 통째로 롤백됐다.
--
-- 짝 유일성(같은 두 사람 사이 대화 1개)은 '둘 다 살아있는' 대화에서만 의미가 있다.
-- → 두 참가자가 모두 NOT NULL 일 때만 적용되는 '부분 유니크 인덱스'로 교체한다.
--   탈퇴로 한쪽이 NULL 이 된 과거 대화는 유일성 검사 대상에서 빠져 충돌하지 않는다.

ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_participant_pair_key;
DROP INDEX IF EXISTS public.conversations_participant_pair_key;

CREATE UNIQUE INDEX conversations_participant_pair_key
  ON public.conversations (LEAST(participant_1, participant_2), GREATEST(participant_1, participant_2))
  WHERE participant_1 IS NOT NULL AND participant_2 IS NOT NULL;

import { supabase } from '@/integrations/supabase/client';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';

interface BookInfo {
  id: string;
  title: string;
  author: string;
  cover_url?: string | null;
}

/**
 * Unified function for completing a rental return
 * Handles:
 * 1. Updating transaction status to 'completed'
 * 2. Updating book status back to 'available'
 * 3. Sending Template C message to chat
 */
export const handleReturnCompletion = async (params: {
  transactionId: string;
  book: BookInfo;
  conversationId: string;
  userId: string;
}) => {
  const { transactionId, book, conversationId, userId } = params;

  // 1. Update transaction status to 'completed'
  //    반납일은 **실제로 돌려받은 날**로 덮어쓴다. 예정일이 지나 돌려받는 일이 흔한데
  //    기록에 예정일이 남아 있으면 "언제 돌려받았지"를 알 수 없다.
  const { error: txnError } = await supabase
    .from('transactions')
    .update({ status: 'completed', return_date: new Date().toISOString() })
    .eq('id', transactionId);

  if (txnError) throw txnError;

  // 2. Update book status back to 'available'
  const { error: bookError } = await supabase
    .from('books')
    .update({ status: 'available' })
    .eq('id', book.id);

  if (bookError) throw bookError;

  // 상태 갱신(1·2)이 끝나면 바로 알린다 — 책장·거래현황이 새로고침 없이 반납으로 바뀐다.
  // 아래 메시지/대화 갱신(3·4)이 실패해도 이 이벤트는 나가야 한다(예전엔 3·4에서 던지면
  // 호출부의 dispatch 가 통째로 건너뛰어져, DB는 바뀌었는데 화면은 새로고침해야 갱신됐다).
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('moa:tx-changed'));
  }

  // 3. Send Template C message to chat
  const returnMessage = `[반납 완료] "${book.title}" 반납이 완료되었습니다. [BOOK_ID:${book.id}]`;
  
  const { error: msgError } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: userId,
      content: returnMessage,
    });

  if (msgError) throw msgError;

  // 4. Update conversation's last_message_at
  const { error: convError } = await supabase
    .from('conversations')
    .update({ last_message_at: new Date().toISOString() })
    .eq('id', conversationId);

  if (convError) throw convError;
};

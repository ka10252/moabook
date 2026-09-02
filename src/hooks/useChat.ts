import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { RealtimeChannel } from '@supabase/supabase-js';
import { BookMode } from '@/lib/bookMode';
import { objectParticle } from '@/lib/korean';

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface Conversation {
  id: string;
  participant_1: string;
  participant_2: string;
  book_id: string | null;
  last_message_at: string;
  created_at: string;
  other_user?: {
    id: string;
    nickname: string;
    /** 대화 목록·헤더에 얼굴을 띄우려면 필요하다. 없으면 닉네임 첫 글자로 대체한다. */
    avatar_url?: string | null;
  };
  book?: {
    id: string;
    title: string;
    author?: string;
    cover_url: string | null;
  };
  last_message?: string;
  unread_count?: number;
}

export const useChat = () => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const unreadRefreshRef = useRef<ReturnType<typeof setTimeout>>();
  // 내 대화 id 집합 — 실시간 메시지가 '내 대화의 것'일 때만 재조회하려고 들고 있는다(팬아웃 방지).
  const myConvIdsRef = useRef<Set<string>>(new Set());
  const channelIdRef = useRef(Math.random().toString(36).slice(2, 10));

  const fetchConversations = useCallback(async () => {
    if (!user) {
      setConversations([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      // Query 1: fetch all conversations
      const { data, error } = await supabase
        .from('conversations')
        .select(`*, book:books(id, title, author, cover_url)`)
        .or(`participant_1.eq.${user.id},participant_2.eq.${user.id}`)
        .order('last_message_at', { ascending: false });

      if (error) throw error;
      if (!data || data.length === 0) {
        setConversations([]);
        setTotalUnreadCount(0);
        setLoading(false);
        return;
      }

      const convIds = data.map(c => c.id);
      myConvIdsRef.current = new Set(convIds); // 실시간 가드용 최신 내 대화 목록
      const otherUserIds = data.map(c =>
        c.participant_1 === user.id ? c.participant_2 : c.participant_1
      );

      // Query 2: batch fetch all other user profiles
      const [profilesResult, messagesResult, unreadResult] = await Promise.all([
        supabase.from('profiles').select('id, nickname, avatar_url').in('id', otherUserIds.filter(Boolean)),
        // Query 3: recent messages for last-message preview (desc order, pick first per conv client-side)
        supabase
          .from('messages')
          .select('conversation_id, content, created_at')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
          .limit(Math.min(data.length * 10, 300)),
        // Query 4: all unread messages for this user across all conversations
        supabase
          .from('messages')
          .select('conversation_id')
          .in('conversation_id', convIds)
          .eq('is_read', false)
          .neq('sender_id', user.id),
      ]);

      const profileMap = new Map((profilesResult.data || []).map(p => [p.id, p]));

      // Last message per conversation (first seen = most recent due to desc order)
      const lastMessageByConv = new Map<string, string>();
      for (const msg of (messagesResult.data || [])) {
        if (!lastMessageByConv.has(msg.conversation_id)) {
          lastMessageByConv.set(msg.conversation_id, msg.content);
        }
      }

      // Unread count per conversation
      const unreadByConv = new Map<string, number>();
      for (const msg of (unreadResult.data || [])) {
        unreadByConv.set(msg.conversation_id, (unreadByConv.get(msg.conversation_id) || 0) + 1);
      }

      const conversationsWithDetails = data.map(conv => {
        const otherUserId = conv.participant_1 === user.id ? conv.participant_2 : conv.participant_1;
        return {
          ...conv,
          // 상대가 탈퇴하면 participant 가 NULL → 프로필 없음 → '알 수 없음'으로 표시(대화는 유지)
          other_user: profileMap.get(otherUserId) || { id: otherUserId, nickname: '알 수 없음' },
          last_message: lastMessageByConv.get(conv.id),
          unread_count: unreadByConv.get(conv.id) || 0,
        };
      });

      setConversations(conversationsWithDetails);
      setTotalUnreadCount(conversationsWithDetails.reduce((sum, c) => sum + (c.unread_count || 0), 0));
    } catch (err) {
      console.error('Failed to fetch conversations:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // 당겨서 새로고침(소프트) — 화면 유지한 채 대화목록만 다시 불러온다
  useEffect(() => {
    const refetch = () => fetchConversations();
    window.addEventListener('moa:refresh', refetch);
    return () => window.removeEventListener('moa:refresh', refetch);
  }, [fetchConversations]);

  // Real-time subscription.
  //
  // ⚠️ 예전엔 messages 테이블의 '모든' INSERT/UPDATE 를 구독해서, 시스템 어디서든 메시지가
  //    오가면 접속자 전원이 대화목록 전체를 재조회했다(동접 늘수록 폭증 = 렉).
  // 이제:
  //  · messages 이벤트는 **내 대화(myConvIds)의 것일 때만** 재조회 → 남의 대화 메시지는 무시.
  //  · 나와의 **새 대화**는 conversations 테이블을 '내가 참여자'로 필터해 구독 → 새 채팅도 놓치지 않음.
  //  · OS 알림은 useNotifications(유저별 필터)가 담당하므로 여기선 안 띄운다.
  useEffect(() => {
    if (!user) return;

    const isMine = (row: unknown) => {
      const cid = (row as { conversation_id?: string } | null)?.conversation_id;
      return !!cid && myConvIdsRef.current.has(cid);
    };
    const refetchSoon = () => {
      if (unreadRefreshRef.current) clearTimeout(unreadRefreshRef.current);
      unreadRefreshRef.current = setTimeout(() => fetchConversations(), 200);
    };

    channelRef.current = supabase
      .channel(`conversations-updates:${channelIdRef.current}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => {
        if (isMine(p.new)) refetchSoon(); // 내 대화의 새 메시지만 반영
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (p) => {
        if (isMine(p.new)) refetchSoon(); // 내 대화의 읽음 변화만 반영
      })
      // 나와의 새 대화(내가 참여자) 생성 → 새 채팅 포착. 참여자 컬럼이 둘이라 각각 구독.
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations', filter: `participant_1=eq.${user.id}` }, refetchSoon)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversations', filter: `participant_2=eq.${user.id}` }, refetchSoon)
      .subscribe();

    return () => {
      if (unreadRefreshRef.current) clearTimeout(unreadRefreshRef.current);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [user?.id, fetchConversations]);

  // 같은 클라이언트에서 대화를 읽으면(useMessages가 이벤트 발생) 헤더 미읽음 수 즉시 갱신
  useEffect(() => {
    if (!user) return;
    const onRead = () => {
      if (unreadRefreshRef.current) clearTimeout(unreadRefreshRef.current);
      unreadRefreshRef.current = setTimeout(() => fetchConversations(), 200);
    };
    window.addEventListener('moa:messages-read', onRead);
    return () => window.removeEventListener('moa:messages-read', onRead);
  }, [user?.id, fetchConversations]);

  const startConversation = async (otherUserId: string) => {
    if (!user) return { conversation: null, error: new Error('Not logged in'), isNew: false };

    // Check if ANY conversation already exists with this user (regardless of book)
    // This covers both A→B and B→A directions
    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .or(`and(participant_1.eq.${user.id},participant_2.eq.${otherUserId}),and(participant_1.eq.${otherUserId},participant_2.eq.${user.id})`)
      .limit(1)
      .maybeSingle();

    if (existing) {
      // User-based chat: don't update book_id, just return existing conversation
      return { conversation: existing, error: null, isNew: false };
    }

    // Create new conversation only if no conversation exists with this user
    // Note: book_id is null for user-based chats - book info is in messages
    const { data, error } = await supabase
      .from('conversations')
      .insert({
        participant_1: user.id,
        participant_2: otherUserId,
        book_id: null,
      })
      .select()
      .single();

    if (error) {
      // 위에서 "없다"고 읽은 뒤 INSERT 하기까지의 틈에 상대(또는 다른 탭)가 먼저 만들었을 수 있다.
      // DB의 유일 제약이 두 번째 INSERT를 막아준다(23505). 이건 실패가 아니라
      // "이미 있다"는 뜻이므로, 그 방을 찾아서 쓰면 된다.
      if (error.code === '23505') {
        const { data: raced } = await supabase
          .from('conversations')
          .select('*')
          .or(
            `and(participant_1.eq.${user.id},participant_2.eq.${otherUserId}),and(participant_1.eq.${otherUserId},participant_2.eq.${user.id})`
          )
          .limit(1)
          .maybeSingle();
        if (raced) {
          await fetchConversations();
          return { conversation: raced, error: null, isNew: false };
        }
      }
      return { conversation: null, error, isNew: false };
    }

    await fetchConversations();
    return { conversation: data, error: null, isNew: true };
  };

  // Start conversation with automatic request message including book info
  /** 요청 카드를 못 보낸 이유. 부르는 쪽이 사용자에게 알려야 한다 */
  type RequestSkip = 'already_requested' | 'send_failed';

  const startConversationWithRequest = async (
    otherUserId: string,
    bookId: string,
    /** 거래 기록상 나눔은 'purchase'지만, 유저에게는 "구매 요청"이 아니라 "나눔 요청"이어야 한다 */
    bookMode: BookMode,
    requesterNickname: string
  ): Promise<{ conversation?: unknown; error?: unknown; isNew?: boolean; skipped?: RequestSkip }> => {
    const result = await startConversation(otherUserId);

    if (result.conversation) {
      // 이미 이 책에 대한 '미해결 요청'이 있으면 새 요청 카드를 또 보내지 않는다(CTA 재진입 시 카드 누적 방지).
      const { data: existing } = await supabase
        .from('messages')
        .select('content, created_at')
        .eq('conversation_id', result.conversation.id)
        .ilike('content', `%[BOOK_ID:${bookId}]%`)
        .order('created_at', { ascending: false })
        .limit(20);
      const rows = existing ?? [];
      // rows 는 최신순 — 필터해도 순서 유지되므로 [0] 이 '가장 최근 요청'.
      const requestRows = rows.filter((m) => /^\[(대여|구매|나눔) 요청\]/.test(m.content));
      const hasResolution = rows.some((m) => /^\[(대여 수락|판매 완료|나눔 완료)\]/.test(m.content));
      // 하루가 지나도 응답(수락)이 없으면 다시 보낼 수 있게 한다 —
      // 예전엔 미해결 요청이 있으면 무기한 재요청이 막혀, 상대가 답이 없어도 손을 못 썼다.
      const REQUEST_TTL = 24 * 60 * 60 * 1000; // 24h
      const latestRequestAt = requestRows[0]?.created_at
        ? new Date(requestRows[0].created_at).getTime()
        : 0;
      const requestStale = latestRequestAt > 0 && Date.now() - latestRequestAt > REQUEST_TTL;
      if (requestRows.length > 0 && !hasResolution && !requestStale) {
        // 아직 하루가 안 지난 미해결 요청이 있으면 카드를 또 만들지 않는다.
        // ⚠️ 예전엔 여기서 **조용히 돌아갔다.** 그래서 '대여 신청'을 눌러도 채팅에
        //    아무 일이 없어 보였고, 안내도 없어서 고장으로 읽혔다.
        //    부르는 쪽이 사용자에게 알릴 수 있게 이유를 돌려준다.
        return { ...result, skipped: 'already_requested' as const };
      }

      // Send request message with embedded BOOK_ID for dynamic rendering
      const REQUEST_LABEL: Record<BookMode, string> = {
        rent: '대여',
        sell: '구매',
        give: '나눔',
      };
      const label = REQUEST_LABEL[bookMode];
      const messageContent = `[${label} 요청] ${requesterNickname}님이 ${label}${objectParticle(label)} 요청합니다. [BOOK_ID:${bookId}]`;
      const { error } = await sendMessage(result.conversation.id, messageContent);
      // 전송이 실패했는데 성공한 척하면 "요청했는데 상대가 못 봤다"가 된다.
      if (error) return { ...result, skipped: 'send_failed' as const };
    }

    return result;
  };

  const sendMessage = async (conversationId: string, content: string) => {
    if (!user || !conversationId || !content.trim()) {
      return { error: new Error('Invalid message') };
    }

    const { error } = await supabase.from('messages').insert({
      conversation_id: conversationId,
      sender_id: user.id,
      content: content.trim(),
    });

    // Update conversation's last_message_at
    if (!error) {
      await supabase
        .from('conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', conversationId);
    }

    return { error };
  };

  return {
    conversations,
    loading,
    totalUnreadCount,
    refresh: fetchConversations,
    startConversation,
    startConversationWithRequest,
    sendMessage,
  };
};

export const useMessages = (conversationId: string | null) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const fetchMessages = useCallback(async () => {
    if (!conversationId) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (!error) {
      setMessages(data || []);
    }
    setLoading(false);
  }, [conversationId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  // Mark messages as read
  useEffect(() => {
    if (!conversationId || !user) return;

    supabase
      .from('messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .neq('sender_id', user.id)
      .eq('is_read', false)
      .select('id')
      .then(({ data }) => {
        // 실제로 읽음 처리된 게 있으면, 같은 클라이언트의 헤더(useChat)가 즉시 미읽음 수를 갱신하도록 알린다.
        // realtime UPDATE에만 의존하면 안 줄어드는 경우가 있어 클라이언트 이벤트로 확실히 반영한다.
        if (data && data.length > 0) window.dispatchEvent(new Event('moa:messages-read'));
      });

    // 이 대화의 'new_message' 알림도 읽음 처리한다.
    // 앱 아이콘 배지는 notifications.is_read=false 개수(send-push)로 계산되는데, new_message
    // 알림은 알림함에 안 보여 읽음 처리될 길이 없어 계속 쌓였다 → 배지가 안 줄던 원인.
    // 대화를 열어 메시지를 읽는 순간 여기서 함께 정리해 배지 개수를 실제와 맞춘다.
    supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('type', 'new_message')
      .eq('is_read', false)
      .eq('data->>conversation_id', conversationId)
      .then(() => {});
  }, [conversationId, user?.id, messages]);

  // Real-time subscription (INSERT + UPDATE for read receipts)
  useEffect(() => {
    if (!conversationId) return;

    channelRef.current = supabase
      .channel(`messages-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          // id 중복 방지 — 최초 로드에 이미 있던 메시지가 realtime으로 또 들어오면
          // 카드/말풍선이 2개로 겹쳐 보였다(대여 요청 카드가 2개로 보이던 원인, #6a).
          const msg = payload.new as Message;
          setMessages(prev => prev.some(m => m.id === msg.id) ? prev : [...prev, msg]);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          // Update is_read status in place (read receipt)
          setMessages(prev =>
            prev.map(m => m.id === payload.new.id ? { ...m, is_read: payload.new.is_read } : m)
          );
        }
      )
      .subscribe();

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [conversationId]);

  const sendMessage = async (content: string) => {
    if (!user || !conversationId || !content.trim()) {
      return { error: new Error('Invalid message') };
    }

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: user.id,
        content: content.trim(),
      })
      .select()
      .single();

    // 낙관적 반영 — realtime INSERT 이벤트가 늦거나(네트워크 불량) 끊겨도 내가 보낸 메시지는
    // 즉시 화면에 뜬다. 예전엔 realtime 에만 의존해 "나갔다 들어와야 보임" 이 생겼다.
    // realtime 으로 같은 행이 또 와도 id 로 중복 제거된다(아래 구독 핸들러도 동일).
    if (!error) {
      if (data) setMessages((prev) => (prev.some((m) => m.id === (data as Message).id) ? prev : [...prev, data as Message]));
      await supabase
        .from('conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', conversationId);
    }

    return { error };
  };

  return {
    messages,
    loading,
    sendMessage,
    refresh: fetchMessages,
  };
};

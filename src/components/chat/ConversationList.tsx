import { motion } from 'framer-motion';
import { MessageCircle, Loader2, User } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Conversation } from '@/hooks/useChat';
import { formatDistanceToNow } from 'date-fns';
import { ko } from 'date-fns/locale';

const SPECIAL_PREFIX_MAP: Record<string, string> = {
  '[대여 요청]': '대여 요청',
  '[구매 요청]': '구매 요청',
  '[나눔 요청]': '나눔 요청',
  '[대여 수락]': '대여 수락됨',
  '[판매 완료]': '판매 완료',
  '[나눔 완료]': '나눔 완료',
  '[반납 완료]': '반납 완료',
  '[반납 요청]': '반납 요청',
};

const formatLastMessage = (content: string | undefined): string => {
  if (!content) return '메시지 없음';
  // 이미지: [IMAGE:url] → 코드 대신 사람이 읽는 문구
  if (content.startsWith('[IMAGE:')) return '사진을 보냈어요';
  // 위시 보유 카드: [위시 보유:modes] 제목 · 저자 [WISHCOVER:url] → 첫 문구로 보여준다
  if (content.startsWith('[위시 보유')) {
    const body = content
      .replace(/^\[위시 보유(?::[\w,]+)?\]\s*/, '')
      .replace(/\s*\[WISHCOVER:[^\]]*\]/, '')
      .trim();
    const title = body.split(' · ')[0] || body;
    return `위시리스트의 <${title}>을 보유하고 있어요`;
  }
  for (const [prefix, label] of Object.entries(SPECIAL_PREFIX_MAP)) {
    if (content.startsWith(prefix)) return label;
  }
  return content.replace(/\s*\[BOOK_ID:[^\]]+\]/, '');
};

interface ConversationListProps {
  conversations: Conversation[];
  loading: boolean;
  selectedId: string | null;
  onSelect: (conversation: Conversation) => void;
}

export const ConversationList = ({ conversations, loading, selectedId, onSelect }: ConversationListProps) => {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="text-center py-12 px-4">
        <MessageCircle className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-muted-foreground text-sm">No messages yet</p>
        <p className="text-muted-foreground/70 text-xs mt-1">
          Start a conversation by tapping "Chat" on a book
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border">
      {conversations.map((conv) => (
        <motion.button
          key={conv.id}
          onClick={() => onSelect(conv)}
          className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors hover:bg-muted/50 ${
            selectedId === conv.id ? 'bg-muted' : ''
          }`}
          whileTap={{ scale: 0.98 }}
        >
          {/* 상대 얼굴이 먼저다 — 이 목록에서 고르는 기준은 '누구와의 대화'이지 '어떤 책'이 아니다.
              예전엔 책 표지를 크게 뒀는데, 책이 없는 대화는 빈 책 아이콘만 늘어서 구분이 안 됐다.
              책은 아래 제목 줄에 그대로 남는다. */}
          <div className="relative shrink-0">
            <Avatar className="w-12 h-12">
              <AvatarImage src={conv.other_user?.avatar_url || undefined} alt={conv.other_user?.nickname || ''} />
              <AvatarFallback className="bg-secondary text-foreground text-[15px] font-semibold">
                {conv.other_user?.nickname?.charAt(0) || <User className="w-5 h-5 text-muted-foreground" />}
              </AvatarFallback>
            </Avatar>
            {/* 책 표지는 작은 배지로 겹쳐 둔다 — 어떤 책 이야기인지 한눈에 남는다 */}
            {conv.book?.cover_url && (
              <img
                src={conv.book.cover_url}
                alt={conv.book.title}
                loading="lazy"
                decoding="async"
                className="absolute -bottom-1 -right-1 w-6 h-[30px] rounded-[3px] object-cover border-2 border-background shadow-sm"
              />
            )}
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-semibold text-foreground text-sm truncate">
                  {conv.other_user?.nickname || 'Unknown'}
                </h3>
                {conv.book && (
                  <p className="text-[13px] text-primary/80 truncate mt-0.5 font-medium">
                    📖 {conv.book.title}
                  </p>
                )}
              </div>
              <span className="text-[13px] text-muted-foreground shrink-0 mt-0.5">
                {formatDistanceToNow(new Date(conv.last_message_at), { addSuffix: false, locale: ko })}
              </span>
            </div>
            <p className="text-xs text-muted-foreground truncate mt-1">
              {formatLastMessage(conv.last_message)}
            </p>
          </div>

          {/* Unread badge */}
          {conv.unread_count > 0 && (
            <div className="min-w-5 h-5 px-1.5 rounded-full bg-[hsl(var(--destructive))] text-white text-xs font-bold flex items-center justify-center shrink-0 border border-white shadow-sm">
              {conv.unread_count > 99 ? '99+' : conv.unread_count}
            </div>
          )}
        </motion.button>
      ))}
    </div>
  );
};

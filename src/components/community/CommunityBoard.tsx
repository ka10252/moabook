import { conditionLabel, type BookCondition } from '@/lib/bookCondition';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Send, MessageCircle, Trash2, Pencil, Loader2, ChevronDown, ChevronUp, BookOpen, BookPlus, X, Search } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { ko } from 'date-fns/locale';
import { BookMode } from '@/lib/bookMode';

interface PostBook {
  id: string;
  title: string;
  author: string;
  cover_url: string | null;
  mode: BookMode;
  condition: BookCondition;
}

interface Post {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  author: { nickname: string; avatar_url: string | null } | null;
  comment_count: number;
  book: PostBook | null;
}

interface Comment {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  author: { nickname: string; avatar_url: string | null } | null;
}

interface CommunityBoardProps {
  isOpen: boolean;
  onClose: () => void;
  communityId: string;
  communityName: string;
  /** 커뮤니티 팝업(누스) 안에 히어로 아래로 박아 쓸 때 true.
      이때는 header-safe(노치용 상단 safe-area 패딩)를 빼야 히어로와 게시판 사이 빈 공간이 안 생긴다. */
  embedded?: boolean;
}

const timeAgo = (date: string) =>
  formatDistanceToNow(new Date(date), { addSuffix: true, locale: ko });

function BookCard({ book }: { book: PostBook }) {
  return (
    <div className="mt-3 rounded-xl border border-border bg-muted/40 flex gap-3 p-3 overflow-hidden">
      {book.cover_url ? (
        <img
          src={book.cover_url}
          alt={book.title}
          className="w-11 h-[60px] object-cover rounded-lg shrink-0"
        />
      ) : (
        <div className="w-11 h-[60px] rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <BookOpen className="w-5 h-5 text-primary" />
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <p className="text-sm font-semibold text-foreground truncate leading-tight">{book.title}</p>
        <p className="text-xs text-muted-foreground truncate mt-0.5">{book.author}</p>
        <div className="flex gap-1.5 mt-1.5">
          <span className={`text-[13px] px-1.5 py-0.5 rounded-full font-medium ${
            book.mode === 'rent' ? 'bg-primary/10 text-primary' : 'bg-accent/20 text-accent-foreground'
          }`}>
            {book.mode === 'rent' ? '대여' : '판매'}
          </span>
          <span className="text-[13px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
            {conditionLabel(book.condition)}
          </span>
        </div>
      </div>
    </div>
  );
}

function PostItem({
  post,
  currentUserId,
  onDelete,
  onEdit,
}: {
  post: Post;
  currentUserId: string | undefined;
  onDelete: (id: string) => void;
  onEdit: (id: string, content: string) => Promise<void> | void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsLoaded, setCommentsLoaded] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.content);
  const [savingEdit, setSavingEdit] = useState(false);

  const saveEdit = async () => {
    if (!draft.trim() || savingEdit) return;
    setSavingEdit(true);
    try { await onEdit(post.id, draft.trim()); setEditing(false); }
    finally { setSavingEdit(false); }
  };

  const loadComments = async () => {
    if (commentsLoaded) return;
    setLoadingComments(true);
    const { data } = await supabase
      .from('community_comments')
      .select('*, author:profiles(nickname, avatar_url)')
      .eq('post_id', post.id)
      .order('created_at', { ascending: true });
    setComments((data || []) as Comment[]);
    setCommentsLoaded(true);
    setLoadingComments(false);
  };

  const handleToggle = () => {
    if (!expanded) loadComments();
    setExpanded(v => !v);
  };

  const handleAddComment = async () => {
    if (!newComment.trim() || submitting) return;
    setSubmitting(true);
    const { data, error } = await supabase
      .from('community_comments')
      .insert({ post_id: post.id, author_id: currentUserId, content: newComment.trim() })
      .select('*, author:profiles(nickname, avatar_url)')
      .single();
    if (error) { toast.error('댓글 등록에 실패했습니다'); }
    else { setComments(prev => [...prev, data as Comment]); setNewComment(''); }
    setSubmitting(false);
  };

  const handleDeleteComment = async (commentId: string) => {
    await supabase.from('community_comments').delete().eq('id', commentId);
    setComments(prev => prev.filter(c => c.id !== commentId));
  };

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      {/* Post body */}
      <div className="p-4">
        <div className="flex items-start gap-3">
          <Avatar className="w-9 h-9 shrink-0">
            <AvatarImage src={post.author?.avatar_url || undefined} />
            <AvatarFallback className="bg-primary/10 text-primary text-xs">
              {post.author?.nickname?.charAt(0) || '?'}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground truncate">
                {post.author?.nickname || '알 수 없음'}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[13px] text-muted-foreground">{timeAgo(post.created_at)}</span>
                {post.author_id === currentUserId && !editing && (
                  <>
                    <button
                      onClick={() => { setDraft(post.content); setEditing(true); }}
                      className="p-1 rounded text-muted-foreground hover:text-primary transition-colors"
                      aria-label="수정"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(post.id)}
                      className="p-1 rounded text-muted-foreground hover:text-destructive transition-colors"
                      aria-label="삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
            {editing ? (
              <div className="mt-1.5">
                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  autoFocus
                  className="text-sm bg-muted border-0 resize-none"
                />
                <div className="flex justify-end gap-1.5 mt-1.5">
                  <button onClick={() => setEditing(false)} className="text-[13px] text-muted-foreground px-2 py-1">취소</button>
                  <button
                    onClick={saveEdit}
                    disabled={savingEdit || !draft.trim()}
                    className="text-[13px] font-semibold text-primary-foreground bg-primary rounded-full px-3 py-1 flex items-center gap-1 disabled:opacity-60"
                  >
                    {savingEdit && <Loader2 className="w-3 h-3 animate-spin" />} 저장
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-foreground mt-1 whitespace-pre-wrap break-words">{post.content}</p>
            )}
            {post.book && <BookCard book={post.book} />}
          </div>
        </div>

        {/* Comment toggle */}
        <button
          onClick={handleToggle}
          className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          <span>댓글 {post.comment_count > 0 ? post.comment_count : ''}</span>
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
      </div>

      {/* Comments section */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-border"
          >
            <div className="bg-muted/30 px-4 py-3 space-y-3">
              {loadingComments ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                </div>
              ) : comments.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-2">첫 댓글을 남겨보세요</p>
              ) : (
                comments.map(c => (
                  <div key={c.id} className="flex items-start gap-2">
                    <Avatar className="w-7 h-7 shrink-0">
                      <AvatarImage src={c.author?.avatar_url || undefined} />
                      <AvatarFallback className="bg-secondary text-[13px]">
                        {c.author?.nickname?.charAt(0) || '?'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0 bg-card rounded-xl px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {c.author?.nickname || '알 수 없음'}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[13px] text-muted-foreground">{timeAgo(c.created_at)}</span>
                          {c.author_id === currentUserId && (
                            <button
                              onClick={() => handleDeleteComment(c.id)}
                              className="p-0.5 text-muted-foreground hover:text-destructive transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-foreground mt-0.5 whitespace-pre-wrap break-words">{c.content}</p>
                    </div>
                  </div>
                ))
              )}

              {/* Comment input */}
              {currentUserId && (
                <div className="flex gap-2">
                  <Textarea
                    value={newComment}
                    onChange={e => setNewComment(e.target.value)}
                    placeholder="댓글 입력…"
                    rows={1}
                    className="resize-none text-sm rounded-xl bg-card border-border min-h-0 py-2"
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); handleAddComment(); } }}
                  />
                  <Button
                    size="icon"
                    onClick={handleAddComment}
                    disabled={!newComment.trim() || submitting}
                    className="rounded-xl shrink-0 h-9 w-9"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const CommunityBoard = ({ isOpen, onClose, communityId, communityName, embedded = false }: CommunityBoardProps) => {
  const { user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [newPost, setNewPost] = useState('');
  const [composerOpen, setComposerOpen] = useState(false); // 게시판 상단 글쓰기 칸 접기(#9a)
  const [submitting, setSubmitting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Book attachment state
  const [selectedBook, setSelectedBook] = useState<PostBook | null>(null);
  const [showBookSearch, setShowBookSearch] = useState(false);
  const [bookQuery, setBookQuery] = useState('');
  const [bookResults, setBookResults] = useState<PostBook[]>([]);
  const [searchingBooks, setSearchingBooks] = useState(false);
  const bookSearchRef = useRef<HTMLInputElement>(null);
  // 커뮤니티 책 전체 집합(책등뷰/지도뷰가 쓰는 규칙과 동일) — 검색은 이걸 로컬 필터한다.
  const [communityBooks, setCommunityBooks] = useState<PostBook[]>([]);
  // 검색 결과가 없을 때 직접 등록
  const [manualOpen, setManualOpen] = useState(false);
  const [manualAuthor, setManualAuthor] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  // 멤버만 열람/작성 — URL(?board=id)이나 방 게시판 가구로 비멤버가 들어오는 것을 막는다(RLS 방어선 보강).
  const [isMember, setIsMember] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isOpen) { setIsMember(null); return; }
    let cancelled = false;
    (async () => {
      if (!user) { if (!cancelled) { setIsMember(false); setLoading(false); } return; }
      const { data } = await supabase
        .from('community_members')
        .select('user_id')
        .eq('community_id', communityId)
        .eq('user_id', user.id)
        .eq('is_banned', false)
        .maybeSingle();
      if (cancelled) return;
      if (data) { setIsMember(true); fetchPosts(); }
      else { setIsMember(false); setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [isOpen, communityId, user?.id]);

  useEffect(() => {
    if (showBookSearch) {
      setTimeout(() => bookSearchRef.current?.focus(), 50);
    } else {
      setBookQuery('');
      setBookResults([]);
    }
  }, [showBookSearch]);

  // 커뮤니티 책 집합 로드 — CommunityShelfPanel 과 같은 규칙:
  //  ① 이 커뮤니티에 '공개'로 지정된 커뮤니티 전용 책 + ② 멤버 전체공개 책(여기서 '숨김' 아닌 것)
  // 예전 검색은 community_id=communityId 만 봐서, 전체공개로 올라온 대부분의 책이 안 잡혔다(F).
  useEffect(() => {
    if (!isOpen || !isMember) return;
    let alive = true;
    (async () => {
      const { data: memberRows } = await supabase
        .from('community_members')
        .select('user_id')
        .eq('community_id', communityId)
        .eq('is_banned', false);
      const memberIds = (memberRows ?? []).map((r) => (r as { user_id: string }).user_id);

      const { data: visRows } = await supabase
        .from('book_community_visibility' as never)
        .select('book_id, visible')
        .eq('community_id', communityId);
      const vis = new Map<string, boolean>(
        ((visRows ?? []) as unknown as { book_id: string; visible: boolean }[]).map((r) => [r.book_id, r.visible]),
      );

      const cols = 'id, title, author, cover_url, mode, condition, is_public, hidden_at';
      const [assigned, memberPublic] = await Promise.all([
        supabase.from('books').select(cols).eq('is_public', false),
        memberIds.length
          ? supabase.from('books').select(cols).eq('is_public', true).in('owner_id', memberIds)
          : Promise.resolve({ data: [] as unknown[], error: null }),
      ]);
      if (!alive) return;

      const byId = new Map<string, PostBook>();
      for (const row of [...(assigned.data ?? []), ...(memberPublic.data ?? [])]) {
        const r = row as PostBook & { is_public: boolean; hidden_at: string | null };
        if (r.hidden_at) continue;
        const flag = vis.get(r.id);
        // 전체공개=기본 노출(단 '숨김'이면 제외), 커뮤니티전용=이 커뮤니티가 '공개'로 들어있을 때만
        if (r.is_public ? flag === false : flag !== true) continue;
        byId.set(r.id, { id: r.id, title: r.title, author: r.author, cover_url: r.cover_url, mode: r.mode, condition: r.condition });
      }
      setCommunityBooks([...byId.values()]);
    })();
    return () => { alive = false; };
  }, [isOpen, isMember, communityId]);

  useEffect(() => {
    if (!showBookSearch) return;
    if (!bookQuery.trim()) { setBookResults([]); return; }
    const timer = setTimeout(() => searchBooks(bookQuery), 200);
    return () => clearTimeout(timer);
  }, [bookQuery, communityBooks]);

  const searchBooks = (query: string) => {
    setSearchingBooks(true);
    const q = query.trim().toLowerCase();
    const hits = communityBooks
      .filter((b) => b.title.toLowerCase().includes(q) || (b.author ?? '').toLowerCase().includes(q))
      .slice(0, 8);
    setBookResults(hits);
    setSearchingBooks(false);
  };

  // 검색 결과가 없을 때 직접 책 등록 — 이 커뮤니티 전용 책으로 만들고(공개 지정) 바로 첨부한다.
  const addManualBook = async () => {
    if (!user || !bookQuery.trim()) return;
    setManualBusy(true);
    try {
      const { data, error } = await supabase
        .from('books')
        .insert({
          title: bookQuery.trim(),
          author: manualAuthor.trim(),
          mode: 'give' as BookMode,
          allow_give: true,
          condition: 'good',
          is_public: false,
          community_id: communityId,
          owner_id: user.id,
        } as never)
        .select('id, title, author, cover_url, mode, condition')
        .single();
      if (error || !data) { toast.error('책 등록에 실패했어요.'); return; }
      const created = data as PostBook;
      // 커뮤니티 책장에도 보이도록 '공개'로 지정
      await supabase
        .from('book_community_visibility' as never)
        .upsert({ book_id: created.id, community_id: communityId, visible: true } as never);
      setCommunityBooks((prev) => [created, ...prev]);
      setSelectedBook(created);
      setShowBookSearch(false);
      setManualOpen(false);
      setManualAuthor('');
      toast.success('책을 등록해 연결했어요.');
    } catch {
      toast.error('책 등록에 실패했어요.');
    } finally {
      setManualBusy(false);
    }
  };

  const fetchPosts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('community_posts')
      .select(`
        *,
        author:profiles(nickname, avatar_url),
        book:books(id, title, author, cover_url, mode, condition),
        community_comments(count)
      `)
      .eq('community_id', communityId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('fetchPosts error:', error);
      if (error.code === '42P01') {
        toast.error('게시판 테이블이 없습니다. DB 마이그레이션을 먼저 실행해주세요.');
      }
    }

    setPosts(
      (data || []).map((p: any) => ({
        ...p,
        book: p.book ?? null,
        comment_count: Number(p.community_comments?.[0]?.count ?? 0),
      }))
    );
    setLoading(false);
  };

  const handleSubmitPost = async () => {
    if (!newPost.trim() || !user || submitting) return;
    setSubmitting(true);

    const payload: any = {
      community_id: communityId,
      author_id: user.id,
      content: newPost.trim(),
    };
    if (selectedBook) payload.book_id = selectedBook.id;

    const { data: inserted, error: insertError } = await supabase
      .from('community_posts')
      .insert(payload)
      .select('id')
      .single();

    if (insertError) {
      console.error('insert post error:', insertError);
      toast.error(`게시글 등록 실패: ${insertError.message}`);
      setSubmitting(false);
      return;
    }

    const { data } = await supabase
      .from('community_posts')
      .select('*, author:profiles(nickname, avatar_url), book:books(id, title, author, cover_url, mode, condition)')
      .eq('id', inserted.id)
      .single();

    if (data) {
      setPosts(prev => [{ ...(data as any), book: (data as any).book ?? null, comment_count: 0 }, ...prev]);
      setNewPost('');
      setSelectedBook(null);
      setShowBookSearch(false);
    }
    setSubmitting(false);
  };

  const handleEditPost = async (postId: string, content: string) => {
    const { error } = await supabase.from('community_posts').update({ content }).eq('id', postId);
    if (error) { toast.error('수정에 실패했어요'); throw error; }
    setPosts(prev => prev.map(p => (p.id === postId ? { ...p, content } : p)));
    toast.success('게시글을 수정했어요');
  };

  const handleDeletePost = async (postId: string) => {
    await supabase.from('community_posts').delete().eq('id', postId);
    setPosts(prev => prev.filter(p => p.id !== postId));
    toast.success('게시글이 삭제되었습니다');
  };

  if (!isOpen) return null;

  // 비멤버 접근 차단 화면
  if (isMember === false) {
    return (
      <div className="h-full flex flex-col">
        <header className={`${embedded ? '' : 'header-safe'} flex items-center gap-3 px-4 h-14 box-content border-b border-border shrink-0 bg-background/80 backdrop-blur-md`}>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-muted transition-colors">
            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
          </button>
          <h2 className="font-sans font-bold text-foreground text-base leading-tight">게시판</h2>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="text-sm text-muted-foreground">이 커뮤니티의 멤버만 게시판을 볼 수 있어요.</p>
          <button onClick={onClose} className="h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold">
            닫기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
          {/* Header */}
          {/* 헤더는 '커뮤니티 책장'(CommunityShelfPanel)과 같은 톤 — 한 줄, 같은 폰트 크기/두께 */}
          <header className={`${embedded ? '' : 'header-safe'} flex items-center gap-2 px-4 h-14 box-content border-b border-border shrink-0 bg-background/80 backdrop-blur-md`}>
            <button onClick={onClose} aria-label="뒤로" className="tap-44 p-1 -m-1 text-muted-foreground">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium truncate">{communityName} 게시판</span>
          </header>

          {/* Post composer — 기본은 접힌 상태. 눌러야 펼쳐진다(#9a) */}
          {user && (
            <div className="px-4 py-3 border-b border-border shrink-0">
              {!composerOpen ? (
                <button
                  onClick={() => setComposerOpen(true)}
                  className="w-full flex items-center justify-between text-left text-[13px] text-muted-foreground bg-secondary rounded-xl px-3 py-2.5"
                >
                  리뷰나 소식을 남겨보세요
                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                </button>
              ) : (
              <>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-muted-foreground">글쓰기</span>
                <button onClick={() => setComposerOpen(false)} className="flex items-center gap-1 text-xs text-muted-foreground">
                  접기 <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>
              <Textarea
                ref={textareaRef}
                value={newPost}
                onChange={e => setNewPost(e.target.value)}
                placeholder="리뷰나 소식을 남겨보세요"
                rows={2}
                autoFocus
                className="resize-none text-[13px] rounded-xl bg-secondary border-border"
              />

              {/* Selected book preview */}
              {selectedBook && (
                <div className="mt-2 relative">
                  <BookCard book={selectedBook} />
                  <button
                    onClick={() => { setSelectedBook(null); setShowBookSearch(false); }}
                    className="absolute top-2 right-2 p-0.5 rounded-full bg-card/80 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Book search dropdown */}
              {showBookSearch && !selectedBook && (
                <div className="mt-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      ref={bookSearchRef}
                      value={bookQuery}
                      onChange={e => setBookQuery(e.target.value)}
                      placeholder="책 제목 검색…"
                      className="pl-9 h-9 text-sm rounded-xl bg-secondary border-border"
                    />
                  </div>
                  {bookQuery.trim() && (
                    <div className="mt-1 bg-card border border-border rounded-xl overflow-hidden shadow-md">
                      {searchingBooks ? (
                        <div className="flex justify-center py-3">
                          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                        </div>
                      ) : bookResults.length > 0 ? (
                        bookResults.map(b => (
                          <button
                            key={b.id}
                            className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted/50 transition-colors text-left border-b border-border last:border-0"
                            onClick={() => { setSelectedBook(b); setShowBookSearch(false); }}
                          >
                            {b.cover_url ? (
                              <img src={b.cover_url} loading="lazy" decoding="async" className="w-8 h-10 object-cover rounded shrink-0" />
                            ) : (
                              <div className="w-8 h-10 rounded bg-primary/10 flex items-center justify-center shrink-0">
                                <BookOpen className="w-4 h-4 text-primary" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground truncate">{b.title}</p>
                              <p className="text-xs text-muted-foreground truncate">{b.author}</p>
                            </div>
                          </button>
                        ))
                      ) : manualOpen ? (
                        // 결과 없음 → 직접 등록(제목은 검색어 사용, 저자만 입력)
                        <div className="p-3 space-y-2">
                          <p className="text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">"{bookQuery.trim()}"</span> 직접 등록
                          </p>
                          <Input
                            value={manualAuthor}
                            onChange={e => setManualAuthor(e.target.value)}
                            placeholder="저자 (선택)"
                            className="h-9 text-sm rounded-xl bg-secondary border-border"
                          />
                          <div className="flex gap-2">
                            <Button size="sm" onClick={addManualBook} disabled={manualBusy} className="flex-1 rounded-xl gap-1.5">
                              {manualBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookPlus className="w-3.5 h-3.5" />}
                              등록하고 연결
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setManualOpen(false)} className="rounded-xl">취소</Button>
                          </div>
                        </div>
                      ) : (
                        <div className="px-3 py-3 space-y-2 text-center">
                          <p className="text-xs text-muted-foreground">검색 결과가 없습니다</p>
                          <button
                            onClick={() => setManualOpen(true)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary"
                          >
                            <BookPlus className="w-3.5 h-3.5" />
                            "{bookQuery.trim()}" 직접 등록
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between mt-2 gap-2">
                {!selectedBook && (
                  <button
                    onClick={() => setShowBookSearch(v => !v)}
                    className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors ${
                      showBookSearch ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    }`}
                  >
                    <BookPlus className="w-3.5 h-3.5" />
                    책 연결
                  </button>
                )}
                {selectedBook && <div />}
                <Button size="sm" onClick={handleSubmitPost} disabled={!newPost.trim() || submitting} className="rounded-xl gap-1.5">
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  게시
                </Button>
              </div>
              </>
              )}
            </div>
          )}

          {/* Post list */}
          <ScrollArea className="flex-1 min-h-0">
            {loading ? (
              <div className="flex items-center justify-center h-40">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : posts.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-center px-6">
                <MessageCircle className="w-10 h-10 text-muted-foreground/30 mb-3" />
                <p className="text-sm text-muted-foreground">아직 게시글이 없습니다</p>
                <p className="text-xs text-muted-foreground mt-1">첫 번째 게시글을 남겨보세요!</p>
              </div>
            ) : (
              <div className="p-4 space-y-3 pb-20">
                {posts.map(post => (
                  <PostItem key={post.id} post={post} currentUserId={user?.id} onDelete={handleDeletePost} onEdit={handleEditPost} />
                ))}
              </div>
            )}
          </ScrollArea>
    </div>
  );
};

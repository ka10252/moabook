import { useState, useEffect } from 'react';
import { useBackClose } from '@/hooks/useBackClose';
import { motion, AnimatePresence } from 'framer-motion';
import { X, BookOpen, Loader2, User, Flag, Ban, ShieldOff, GraduationCap, Handshake, ChevronDown } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { BookCover } from '@/components/BookCover';
import { ReportModal } from '@/components/report/ReportModal';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useBlockedUsers } from '@/hooks/useBlockedUsers';
import { toast } from 'sonner';
import { Book, transformDbBook } from '@/types/book';
import { BadgeStamp, BADGES, type BadgeId } from '@/components/BadgeStamp';
import { BadgeDetailSheet } from './BadgeDetailSheet';
import { fetchUserBadges, type EarnedBadge } from '@/hooks/useBadges';

import { MannerSummary } from '@/components/review/MannerSummary';
import { useMannerReview } from '@/hooks/useMannerReview';

interface Profile {
  id: string;
  nickname: string;
  avatar_url: string | null;
  bio: string | null;
  gender: string | null;
  age: number | null;
  gender_public: boolean;
  age_public: boolean;
  school: string | null;
  featured_badge: string | null;
  badges_public: boolean;
}

interface MemberProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string | null;
  onBookClick?: (book: Book) => void;
}

export const MemberProfileModal = ({
  isOpen,
  onClose,
  userId,
  onBookClick,
}: MemberProfileModalProps) => {
  useBackClose(isOpen, onClose);
  const { user } = useAuth();
  const { isBlocked, blockUser, unblockUser } = useBlockedUsers();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  // 커뮤니티에만 공개된 책 → bookId : 커뮤니티명 ("OO에만 공개" 스티커용)
  const [commBadge, setCommBadge] = useState<Record<string, string>>({});
  const [completedDeals, setCompletedDeals] = useState<number | null>(null);
  const [memberBadges, setMemberBadges] = useState<EarnedBadge[]>([]);
  const [loading, setLoading] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showBlockConfirm, setShowBlockConfirm] = useState(false);
  const [mannerOpen, setMannerOpen] = useState(false); // 거래 매너는 기본 접힘(책장 영역 확보)

  const isSelf = user?.id === userId;
  const manner = useMannerReview(isSelf ? null : userId);
  const [badgeDetail, setBadgeDetail] = useState<{ id: BadgeId; tier: number | null } | null>(null);
  const blocked = userId ? isBlocked(userId) : false;

  const handleToggleBlock = async () => {
    if (!userId) return;
    const { error} = blocked ? await unblockUser(userId) : await blockUser(userId);
    if (error) {
      toast.error(error);
      return;
    }
    toast.success(blocked ? '차단을 해제했습니다' : '차단했습니다. 서로의 책과 메시지가 보이지 않습니다.');
    setShowBlockConfirm(false);
    if (!blocked) onClose();
  };

  useEffect(() => {
    if (isOpen && userId) {
      fetchProfileAndBooks();
    }
  }, [isOpen, userId]);

  const fetchProfileAndBooks = async () => {
    if (!userId) return;

    setLoading(true);
    setCompletedDeals(null);
    setMemberBadges([]);
    try {
      // Fetch profile
      // 남의 프로필은 profiles_public 뷰로만 본다 — gender/age는 _public일 때만 값이 온다.
      const { data: profileData, error: profileError } = await supabase
        .from('profiles_public' as any)
        .select('id, nickname, avatar_url, bio, gender, age, gender_public, age_public, school, featured_badge, badges_public')
        .eq('id', userId)
        .single();

      if (profileError) throw profileError;
      setProfile(profileData as unknown as Profile);

      // 배지 공개한 유저만 배지 조회(실패해도 프로필은 떠야 함)
      if ((profileData as unknown as Profile).badges_public !== false) {
        fetchUserBadges(userId).then(setMemberBadges).catch(() => {});
      }

      // 완료 거래수(신뢰 신호) — 실패해도 프로필은 떠야 하므로 조용히 무시.
      supabase
        .rpc('get_user_public_stats' as any, { p_user_id: userId })
        .then(({ data }) => {
          const deals = (data as { completed_deals?: number } | null)?.completed_deals;
          setCompletedDeals(typeof deals === 'number' ? deals : null);
        });

      // 이 사람의 책을 가져온다. is_public 필터를 걸지 않으면 RLS가 알아서
      //  ①공개책 ②내가 속한 커뮤니티에 공개된 이 사람의 책 ③(본인이면)내 책
      // 만 돌려준다. 그래서 "같은 커뮤니티 사람"은 그 사람 프로필에서 커뮤니티 공개 책도 보게 된다.
      const { data: booksData, error: booksError } = await supabase
        .from('books')
        .select(`
          *,
          profile:profiles!books_owner_id_fkey(nickname),
          community:communities!books_community_id_fkey(name)
        `)
        .eq('owner_id', userId)
        .order('created_at', { ascending: false });

      if (booksError) throw booksError;
      const rows = booksData || [];
      setBooks(rows.map(transformDbBook));

      // 비공개(커뮤니티 전용) 책에 "OO에만 공개" 스티커.
      // RLS가 이미 '내가 속한 커뮤니티(books.community_id)에 공개된 책'만 돌려주므로,
      // 여기 온 비공개 책은 안전하게 그 커뮤니티명을 붙이면 된다(select에 community.name 포함).
      const badge: Record<string, string> = {};
      rows.forEach((b) => {
        const bb = b as { id: string; is_public?: boolean; community?: { name?: string } | null };
        if (!bb.is_public) badge[bb.id] = bb.community?.name || '커뮤니티';
      });
      setCommBadge(badge);
    } catch (err) {
      console.error('Failed to fetch profile:', err);
    } finally {
      setLoading(false);
    }
  };

  const getGenderLabel = (gender: string | null) => {
    switch (gender) {
      case 'male': return '남성';
      case 'female': return '여성';
      case 'other': return '기타';
      default: return null;
    }
  };

  if (!isOpen || !userId) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="member-profile-backdrop"
          data-ptr-ignore
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          {/* Modal */}
          <motion.div
            key="member-profile-modal"
            className="w-[calc(100%-2rem)] max-w-md h-fit box-border"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative bg-card rounded-2xl max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
              {/* Close Button — 카드 기준(relative)으로 위치. 예전엔 전체화면 backdrop 기준이라
                  상단바/노치에 겹쳐 안 눌렸다. */}
              <button
                onClick={onClose}
                className="absolute right-3 top-3 z-10 p-2 rounded-xl bg-black/25 hover:bg-black/45 transition-colors"
              >
                <X className="w-5 h-5 text-white" />
              </button>

              {loading ? (
                <div className="flex-1 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              ) : profile ? (
                <>
                  {/* Profile Header — 컴팩트. 책장이 팝업의 절반 이상을 차지하도록 상단을 줄였다. */}
                  <div className="bg-gradient-to-br from-primary/15 to-primary/5 px-4 pt-6 pb-3 shrink-0">
                    <div className="flex items-center gap-3">
                      <Avatar className="w-16 h-16 border-2 border-background shadow shrink-0">
                        <AvatarImage src={profile.avatar_url || undefined} />
                        <AvatarFallback className="bg-primary/10 text-primary text-xl">
                          {profile.nickname?.charAt(0) || <User className="w-7 h-7" />}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <h2 className="font-sans text-[18px] font-bold tracking-tight text-foreground flex items-center gap-1.5">
                          <span className="truncate">{profile.nickname}</span>
                          {profile.featured_badge && memberBadges.some((b) => b.badge_key === profile.featured_badge) && (
                            <BadgeStamp
                              id={profile.featured_badge as BadgeId}
                              tier={(memberBadges.find((b) => b.badge_key === profile.featured_badge)?.tier || undefined) as 1 | 2 | 3 | undefined}
                              size={18}
                            />
                          )}
                        </h2>
                        {/* 신뢰 신호 + 성별/나이(공개 시) */}
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          {profile.school && (
                            <Badge className="text-[11px] h-5 px-1.5 bg-primary/15 text-primary hover:bg-primary/15 border-0 gap-1">
                              <GraduationCap className="w-3 h-3" />{profile.school} 인증
                            </Badge>
                          )}
                          {completedDeals !== null && completedDeals > 0 && (
                            <Badge variant="secondary" className="text-[11px] h-5 px-1.5 gap-1">
                              <Handshake className="w-3 h-3" />완료 거래 {completedDeals}건
                            </Badge>
                          )}
                          {profile.gender_public && profile.gender && (
                            <Badge variant="secondary" className="text-[11px] h-5 px-1.5">{getGenderLabel(profile.gender)}</Badge>
                          )}
                          {profile.age_public && profile.age && (
                            <Badge variant="secondary" className="text-[11px] h-5 px-1.5">{profile.age}세</Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    {profile.bio && (
                      <p className="text-[13px] text-muted-foreground mt-2 line-clamp-2">{profile.bio}</p>
                    )}

                    {/* 획득 배지 진열 */}
                    {memberBadges.length > 0 && (
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        {memberBadges.map((b) => (
                          <button
                            key={b.badge_key}
                            onClick={() => setBadgeDetail({ id: b.badge_key, tier: b.tier || 1 })}
                            aria-label={BADGES[b.badge_key]?.name}
                            className="p-0.5 -m-0.5 rounded"
                          >
                            <BadgeStamp id={b.badge_key} tier={(b.tier || undefined) as 1 | 2 | 3 | undefined} size={22} />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 거래 매너 — 기본 접힘. 펼치면 결과만 보여준다(본인은 자기 평가 못 봄). */}
                    {!isSelf && user && (
                      <div className="mt-2">
                        <button
                          onClick={() => setMannerOpen((v) => !v)}
                          className="w-full flex items-center justify-between py-1 text-[13px] font-medium text-muted-foreground"
                        >
                          <span>거래 매너</span>
                          <ChevronDown className={`w-4 h-4 transition-transform ${mannerOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {mannerOpen && (
                          <div className="text-left mt-1">
                            <MannerSummary summary={manner.summary} loading={manner.loading} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Books Section */}
                  <div className="flex flex-col min-h-0">
                    <div className="px-4 py-3 border-b border-border flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-primary" />
                      <span className="text-sm font-medium text-foreground">
                        {profile.nickname}님의 책장 ({books.length})
                      </span>
                    </div>

                    {/* 한 번에 ~6권(2줄)만 보이고 나머지는 스크롤 — 책 많아도 팝업이 과하게 커지지 않게.
                        max-h로 뷰포트를 제한한다(내용이 적으면 그만큼만 차지). */}
                    <div className="max-h-[44vh] overflow-y-auto overscroll-contain">
                      {books.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                          <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-30" />
                          <p className="text-sm">아직 등록한 책이 없습니다</p>
                        </div>
                      ) : (
                        <div className="p-4 grid grid-cols-3 gap-3">
                          {books.map((book) => (
                            <div key={book.id} className="relative">
                              <BookCover
                                book={book}
                                onClick={() => {
                                  onBookClick?.(book);
                                  onClose();
                                }}
                              />
                              {commBadge[book.id] && (
                                <span className="absolute top-1 left-1 z-10 max-w-[90%] truncate rounded-md bg-foreground/80 px-1.5 py-0.5 text-[10px] font-semibold text-background shadow-sm">
                                  🔒 {commBadge[book.id]}에만 공개
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 신고 / 차단 — 하단으로 이동(작게). 본인 프로필엔 없음 */}
                  {!isSelf && user && (
                    <div className="shrink-0 flex items-center justify-center gap-4 px-4 py-2.5 border-t border-border">
                      <button
                        onClick={() => setShowReport(true)}
                        className="flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground transition-colors"
                      >
                        <Flag className="w-3.5 h-3.5" /> 신고
                      </button>
                      <span className="w-px h-3 bg-border" />
                      <button
                        onClick={() => (blocked ? handleToggleBlock() : setShowBlockConfirm(true))}
                        className="flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {blocked ? (<><ShieldOff className="w-3.5 h-3.5" /> 차단 해제</>) : (<><Ban className="w-3.5 h-3.5" /> 차단</>)}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-muted-foreground">
                  프로필을 찾을 수 없습니다
                </div>
              )}
            </div>
          </motion.div>

          {badgeDetail && (
            <BadgeDetailSheet
              id={badgeDetail.id}
              tier={badgeDetail.tier}
              onClose={() => setBadgeDetail(null)}
            />
          )}

          <ReportModal
            isOpen={showReport}
            onClose={() => setShowReport(false)}
            targetType="user"
            targetId={userId}
            reportedUserId={userId}
            targetLabel={profile?.nickname}
          />

          <AlertDialog open={showBlockConfirm} onOpenChange={setShowBlockConfirm}>
            <AlertDialogContent className="rounded-2xl">
              <AlertDialogHeader>
                <AlertDialogTitle>{profile?.nickname}님을 차단할까요?</AlertDialogTitle>
                <AlertDialogDescription>
                  차단하면 서로의 책이 목록에서 사라지고, 메시지를 주고받을 수 없습니다.
                  언제든 차단을 해제할 수 있습니다.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-full">취소</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleToggleBlock}
                  className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  차단하기
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

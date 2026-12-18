import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User,
  Camera,
  Save,
  LogOut,
  Loader2,
  Eye,
  EyeOff,
  Lock,
  Shield,
  AlertTriangle,
  Sun,
  Moon,
  MapPin,
  GraduationCap,
  Bell,
  Share,
  Plus,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  MessageSquare,
  Send,
  Sparkles,
  HelpCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { GenreChips } from '@/components/GenreChips';
import { useFavoriteGenres } from '@/hooks/useFavoriteGenres';
import type { Genre } from '@/lib/genre';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useTheme } from '@/hooks/useTheme';
import { usePushNotifications, pushResultMessage } from '@/hooks/usePushNotifications';
import { toast } from 'sonner';
import { ALLOWED_COUNTRY } from '@/data/countries';
import { MrtStationPicker } from '@/components/MrtStationPicker';
import { getStation } from '@/data/mrtStations';
import { spineClassFrom } from '@/lib/spineColor';
import { isNative } from '@/lib/native';
import { checkCameraPhotos, requestCameraPhotos, openAppSettings, type PermState } from '@/lib/permissions';
import { TelegramSettings } from '@/components/profile/TelegramSettings';
import { CharacterEditor } from '@/components/virtual/CharacterEditor';
import { FaqSection } from '@/components/profile/FaqSection';
import { TransactionDashboard } from '@/components/transaction/TransactionDashboard';
import { MemberProfileModal } from '@/components/profile/MemberProfileModal';
import { SchoolVerifyModal } from '@/components/profile/SchoolVerifyModal';
import { passwordSchema } from '@/lib/passwordSchema';
import { useBlockedUsers } from '@/hooks/useBlockedUsers';
import { Ban } from 'lucide-react'; // Camera는 위 lucide-react 묶음에서 이미 가져온다
import { useBadges } from '@/hooks/useBadges';
import { BadgeStamp, BADGE_META, BADGES, type BadgeId } from '@/components/BadgeStamp';
import { BadgeDetailSheet } from './BadgeDetailSheet';
import { PasswordRequirements } from '@/components/auth/PasswordRequirements';

/** 탈퇴·문의 접수 채널. 자동 탈퇴가 실패해도 이 경로는 항상 열려 있어야 한다. */
const SUPPORT_EMAIL = 'admin@moabook.app';

interface ProfilePageProps {
  onSignOut: () => void;
}

type View = 'overview' | 'edit' | 'notifications' | 'feedback' | 'faq' | 'blocked';

/** 의견 분류 — 안 고르면 null로 저장 */
const FEEDBACK_CATEGORIES = [
  { key: 'bug', label: '버그' },
  { key: 'idea', label: '아이디어' },
  { key: 'etc', label: '그 외' },
] as const;

interface Stats {
  registered: number;
  lent: number;
  deals: number;
}

export const ProfilePage = ({ onSignOut }: ProfilePageProps) => {
  const navigate = useNavigate();
  const { user, deleteAccount } = useAuth();
  const { isAdmin } = useAdminAuth();
  const { theme, setTheme } = useTheme();
  const {
    isPushSupported,
    isPushConfigured,
    needsHomeScreenInstall,
    permission,
    isSubscribed,
    loading: pushLoading,
    requestAndSubscribe,
    unsubscribe: unsubscribePush,
  } = usePushNotifications();

  const [view, setView] = useState<View>('overview');

  /**
   * 화면을 바꾸면 **맨 위에서 시작한다.**
   *
   * 이 페이지는 자체 스크롤 컨테이너(h-full overflow-y-auto)를 쓴다. 메뉴는 목록 아래쪽에
   * 있어서, 거기까지 내려간 스크롤 위치가 그대로 유지된 채 서브뷰가 열렸다.
   * 그러면 '프로필 편집' 같은 제목과 뒤로가기가 화면 위로 밀려 앱 헤더 뒤에 숨는다 —
   * 유저는 어디로 왔는지도, 어떻게 돌아가는지도 알 수 없다.
   */
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [view]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showSignOutDialog, setShowSignOutDialog] = useState(false);
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showDeleteFallback, setShowDeleteFallback] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  // 진행 중(pending/active) 거래가 있으면 탈퇴를 막고 그 목록을 보여준다.
  const [blockingTxns, setBlockingTxns] = useState<Array<{ id: string; status: string; type: string; book: { title: string | null } | null }> | null>(null);
  const [checkingTxns, setCheckingTxns] = useState(false);

  // 의견 보내기
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackCategory, setFeedbackCategory] = useState<string | null>(null);
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const submitFeedback = async () => {
    const message = feedbackText.trim();
    if (!message) {
      toast.error('내용을 입력해주세요');
      return;
    }
    if (!user) {
      toast.error('로그인이 필요해요');
      return;
    }
    setSendingFeedback(true);
    const { error } = await supabase.from('feedback').insert({
      user_id: user.id,
      category: feedbackCategory,
      message,
    });
    setSendingFeedback(false);
    if (error) {
      toast.error('전송에 실패했어요. 잠시 후 다시 시도해주세요.');
      return;
    }
    toast.success('잘 전해졌어요, 고마워요 📮');
    setFeedbackText('');
    setFeedbackCategory(null);
    setView('overview');
  };

  // Profile fields
  const [nickname, setNickname] = useState('');
  const [bio, setBio] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState<string>('');
  const [genderPublic, setGenderPublic] = useState(false);
  const [agePublic, setAgePublic] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [characterOpen, setCharacterOpen] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showAvatarOptions, setShowAvatarOptions] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const [country, setCountry] = useState(ALLOWED_COUNTRY);
  const [district, setDistrict] = useState('');
  // 가까운 역. 지도뷰가 이걸로 책을 묶는다. district는 역에서 유도해 같이 저장한다.
  const [station, setStation] = useState('');
  // 관심 장르 — 편집 중 값(null=아직 안 건드림 → 저장된 값 표시)
  const favGenres = useFavoriteGenres();
  const [genreDraft, setGenreDraft] = useState<Genre[] | null>(null);
  const [school, setSchool] = useState<string | null>(null);
  // 학교 이메일 인증 — 별도 팝업(SchoolVerifyModal)으로 분리.
  // 인라인이던 시절, 코드 입력 중 실수로 당겨서 새로고침하면 입력칸이 사라졌다(D).
  const [schoolModalOpen, setSchoolModalOpen] = useState(false);

  // 카메라·사진 권한 상태 — '설정' 화면에서 다시 켜거나 iOS 설정으로 보낼 수 있게.
  const [camState, setCamState] = useState<PermState>('unsupported');
  const refreshCamState = useCallback(async () => {
    if (!isNative) return;
    const s = await checkCameraPhotos();
    // 카메라·사진을 하나로 묶어 본다 — 책 등록엔 둘 다 필요하니 하나라도 막히면 '거부'로 취급.
    setCamState(s.camera === 'denied' || s.photos === 'denied' ? 'denied'
      : (s.camera === 'granted' && s.photos === 'granted') ? 'granted' : 'prompt');
  }, []);
  useEffect(() => { if (view === 'notifications') void refreshCamState(); }, [view, refreshCamState]);
  const [featuredBadge, setFeaturedBadge] = useState<string | null>(null);
  const [badgesPublic, setBadgesPublic] = useState(true);
  const [badgeDetail, setBadgeDetail] = useState<{ id: BadgeId; tier: number | null } | null>(null);
  const [badgesOpen, setBadgesOpen] = useState(false); // 진열장 기본 접힘
  const { badges: myBadges } = useBadges();
  const [showRegionBlock, setShowRegionBlock] = useState(false);
  const [stats, setStats] = useState<Stats>({ registered: 0, lent: 0, deals: 0 });
  // '등록한 책' 탭 → 남들이 보는 내 공개 프로필(카드+내 책장) 미리보기
  const [showMyPublicProfile, setShowMyPublicProfile] = useState(false);
  const [showTransactions, setShowTransactions] = useState(false);
  const [transactionsTab, setTransactionsTab] = useState<'active' | 'history'>('active');
  const { blocked, unblockUser, loading: blockedLoading } = useBlockedUsers();

  // Password change
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      fetchProfile();
      fetchStats();
    }
  }, [user]);

  const fetchProfile = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        // 명시 컬럼만. telegram_link_code(보안)·gender·age·telegram_chat_id는 base에서 회수됨
        // → gender/age는 아래 get_my_private_profile RPC로 본인만 읽는다.
        .select('id, nickname, avatar_url, bio, gender_public, age_public, country, district, region, mrt_station, pixel_avatar, reading_book, reading_book_id, telegram_opt_in, school, featured_badge, badges_public, created_at, updated_at')
        .eq('id', user.id)
        .single();

      if (error) throw error;

      if (data) {
        const profileData = data as typeof data & {
          bio?: string | null;
          gender?: string | null;
          age?: number | null;
          gender_public?: boolean | null;
          age_public?: boolean | null;
          country?: string | null;
          district?: string | null;
        };
        setNickname(profileData.nickname || '');
        setBio(profileData.bio || '');
        setGenderPublic(profileData.gender_public || false);
        setAgePublic(profileData.age_public || false);
        setAvatarUrl(profileData.avatar_url);
        // 가입이 싱가포르만 받으므로 화면에 국가 선택이 없다. 값은 항상 SG로 둔다.
        setCountry(ALLOWED_COUNTRY);
        setDistrict(profileData.district || '');
        setStation((profileData as { mrt_station?: string | null }).mrt_station || '');
        const schoolFromDb = (profileData as { school?: string | null }).school ?? null;
        setSchool(schoolFromDb);
        // 가입 이메일이 학교 도메인이면 코드 없이 바로 인증(멱등, 매치될 때만 세팅).
        if (!schoolFromDb) {
          supabase.rpc('verify_school_email' as any).then(({ data }) => {
            if (data) setSchool(data as string);
          });
        }
        const pd = profileData as { featured_badge?: string | null; badges_public?: boolean | null };
        setFeaturedBadge(pd.featured_badge ?? null);
        setBadgesPublic(pd.badges_public ?? true);
      }

      // gender/age는 base에서 회수되어 본인만 RPC로 읽는다(비공개 필드).
      const { data: priv } = await supabase.rpc('get_my_private_profile' as any);
      if (priv) {
        const p = priv as { gender?: string | null; age?: number | null };
        setGender(p.gender || '');
        setAge(p.age != null ? String(p.age) : '');
      }
    } catch (error) {
      console.error('Fetch profile error:', error);
      toast.error('프로필 불러오기에 실패했습니다');
    } finally {
      setIsLoading(false);
    }
  };

  /** 대표 배지 선택(같은 걸 다시 누르면 해제). 획득한 배지만 고를 수 있다. */
  const chooseFeatured = async (id: BadgeId) => {
    if (!user) return;
    const next = featuredBadge === id ? null : id;
    setFeaturedBadge(next);
    await supabase.from('profiles').update({ featured_badge: next }).eq('id', user.id);
  };

  const toggleBadgesPublic = async (v: boolean) => {
    if (!user) return;
    setBadgesPublic(v);
    const { error } = await supabase.from('profiles').update({ badges_public: v }).eq('id', user.id);
    if (error) { setBadgesPublic(!v); toast.error('설정을 바꾸지 못했어요'); }
  };

  /** 숫자는 지어내지 않는다 — 전부 DB 카운트다. */
  const fetchStats = async () => {
    if (!user) return;
    try {
      const [registered, lent, deals] = await Promise.all([
        supabase.from('books').select('id', { count: 'exact', head: true }).eq('owner_id', user.id),
        supabase
          .from('books')
          .select('id', { count: 'exact', head: true })
          .eq('owner_id', user.id)
          .eq('status', 'rented'),
        supabase
          .from('transactions')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'completed')
          .or(`owner_id.eq.${user.id},borrower_id.eq.${user.id}`),
      ]);
      setStats({
        registered: registered.count ?? 0,
        lent: lent.count ?? 0,
        deals: deals.count ?? 0,
      });
    } catch (error) {
      console.error('Fetch stats error:', error);
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;

    if (!nickname.trim()) {
      toast.error('닉네임은 필수입니다');
      return;
    }

    if (country && country !== ALLOWED_COUNTRY) {
      setShowRegionBlock(true);
      return;
    }

    setIsSaving(true);
    try {
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .ilike('nickname', nickname.trim())
        .neq('id', user.id)
        .maybeSingle();

      if (existingProfile) {
        toast.error('이미 존재하는 닉네임입니다.');
        setIsSaving(false);
        return;
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          nickname: nickname.trim(),
          bio: bio.trim() || null,
          gender: gender || null,
          age: age ? parseInt(age) : null,
          gender_public: genderPublic,
          age_public: agePublic,
          country: country || null,
          // 역을 고르면 지역은 거기서 유도한다 — 둘이 어긋나면 지도와 필터가 다른 말을 하게 된다.
          district: country === 'SG' ? (getStation(station)?.district || district || null) : null,
          region: country === 'SG' ? (getStation(station)?.region || null) : null,
          mrt_station: country === 'SG' ? station || null : null,
        } as Record<string, unknown>)
        .eq('id', user.id);

      if (error) {
        if (error.code === '23505') {
          toast.error('이미 존재하는 닉네임입니다.');
          return;
        }
        throw error;
      }

      // 관심 장르는 따로 저장 — 실패해도 프로필 저장은 성공으로 둔다
      if (genreDraft) {
        const gErr = await favGenres.save(genreDraft);
        if (gErr) toast.error('관심 장르는 저장하지 못했어요. 잠시 후 다시 시도해주세요.');
        setGenreDraft(null);
      }

      toast.success('프로필이 저장되었습니다!');
      setView('overview');
    } catch (error) {
      console.error('Save profile error:', error);
      toast.error('프로필 저장에 실패했습니다');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error('이미지 크기는 5MB 이하여야 합니다');
      return;
    }

    // 업로드+DB 왕복을 기다리지 않고, 고른 사진을 화면에 즉시 보여준다(체감 지연 제거).
    const localPreview = URL.createObjectURL(file);
    const prevUrl = avatarUrl;
    setAvatarUrl(localPreview);
    setIsSaving(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(fileName);
      const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      // 다른 화면(내 아바타가 보이는 곳)도 새로고침 없이 갱신할 수 있게 알린다.
      window.dispatchEvent(new CustomEvent('moa:avatar-updated', { detail: { userId: user.id, url: publicUrl } }));
      toast.success('프로필 사진이 업데이트되었습니다!');
    } catch (error) {
      console.error('Avatar upload error:', error);
      setAvatarUrl(prevUrl); // 실패 시 원래 사진으로 되돌린다
      toast.error('프로필 사진 업로드에 실패했습니다');
    } finally {
      setIsSaving(false);
      URL.revokeObjectURL(localPreview);
    }
  };

  const handleChangePassword = async () => {
    // 가입·재설정과 동일한 비밀번호 정책 적용(여기만 약하던 것 통일)
    const pwCheck = passwordSchema.safeParse(newPassword);
    if (!pwCheck.success) {
      toast.error(pwCheck.error.errors[0].message);
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('비밀번호가 일치하지 않습니다');
      return;
    }

    setIsChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      toast.success('비밀번호가 변경되었습니다!');
      setShowPasswordDialog(false);
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      console.error('Change password error:', error);
      toast.error('비밀번호 변경에 실패했습니다');
    } finally {
      setIsChangingPassword(false);
    }
  };

  // 탈퇴 시작 전 관문 — 진행 중인 거래가 있으면 막고 목록을 띄운다.
  const startDeleteFlow = async () => {
    if (!user) return;
    setCheckingTxns(true);
    const { data } = await supabase
      .from('transactions')
      .select('id, status, type, book:books(title)')
      .in('status', ['pending', 'active'])
      .or(`owner_id.eq.${user.id},borrower_id.eq.${user.id}`)
      .order('created_at', { ascending: false });
    setCheckingTxns(false);
    if (data && data.length > 0) {
      setBlockingTxns(data as typeof blockingTxns);
      return;
    }
    setShowDeleteDialog(true);
  };

  const handleDeleteAccount = async () => {
    setIsDeletingAccount(true);
    const { error, unavailable } = await deleteAccount();
    setIsDeletingAccount(false);

    if (!error) {
      setShowDeleteDialog(false);
      toast.success('계정이 삭제되었습니다');
      // deleteAccount는 내부적으로 signOut하지만, 이 화면은 여전히 삭제된 프로필을 보여준다.
      // 로그아웃 경로와 동일하게 홈으로 보내 잔류(및 null 세션 조작)를 막는다.
      navigate('/', { replace: true });
      return;
    }

    // 자동 탈퇴가 불가능하면 유저를 막다른 길에 두지 않고 수동 요청 경로를 연다.
    if (unavailable) {
      setShowDeleteDialog(false);
      setShowDeleteFallback(true);
      return;
    }
    toast.error(error.message);
  };

  const deletionRequestMailto = (() => {
    const subject = encodeURIComponent('[MOA Book] 회원 탈퇴 요청');
    const body = encodeURIComponent(
      `아래 계정의 탈퇴 및 개인정보 삭제를 요청합니다.\n\n` +
        `이메일: ${user?.email ?? ''}\n` +
        `사용자 ID: ${user?.id ?? ''}\n\n` +
        `※ 이 메일은 자동 탈퇴 처리가 일시적으로 불가능하여 발송됩니다.`
    );
    return `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
  })();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto px-5 pt-5 pb-8">
      <AnimatePresence mode="wait">
        {view === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {/* 정체성 — 아바타를 누르면 옵션(사진 올리기 / 캐릭터 꾸미기)이 뜬다 */}
            <div className="text-center">
              <button className="relative inline-block" onClick={() => setShowAvatarOptions(true)}>
                <div
                  className={`w-[82px] h-[82px] rounded-full flex items-center justify-center overflow-hidden ${
                    avatarUrl ? 'bg-muted' : spineClassFrom(nickname || 'moa')
                  }`}
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="font-display text-[30px] text-spine-text leading-none">
                      {(nickname || '?').charAt(0)}
                    </span>
                  )}
                </div>
                <span className="absolute bottom-0 right-0 w-7 h-7 bg-primary rounded-full flex items-center justify-center shadow-md">
                  <Camera className="w-3.5 h-3.5 text-primary-foreground" />
                </span>
              </button>
              <input ref={avatarFileRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />

              <h1 className="font-display text-[30px] font-medium text-foreground mt-3 leading-none flex items-center justify-center gap-1.5">
                {nickname || '이름 없음'}
                {featuredBadge && new Map(myBadges.map((b) => [b.badge_key, b.tier])).has(featuredBadge as BadgeId) && (
                  <BadgeStamp
                    id={featuredBadge as BadgeId}
                    tier={(new Map(myBadges.map((b) => [b.badge_key, b.tier])).get(featuredBadge as BadgeId) || undefined) as 1 | 2 | 3 | undefined}
                    size={22}
                  />
                )}
              </h1>
              {bio && <p className="text-xs text-muted-foreground mt-1.5">{bio}</p>}
              {(getStation(station) || district) && (
                <p className="text-[13px] text-faint mt-1.5 flex items-center justify-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {getStation(station)?.name ?? district}
                </p>
              )}

              {/* 학교 인증(사실 태그) */}
              <div className="mt-2.5 flex flex-col items-center">
                {school ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary text-[13px] font-semibold px-3 py-1">
                    <GraduationCap className="w-3.5 h-3.5" />
                    {school} 인증
                  </span>
                ) : (
                  <button
                    onClick={() => setSchoolModalOpen(true)}
                    className="tap-44 inline-flex items-center gap-1 rounded-full border border-border text-[13px] text-muted-foreground px-3 py-1 hover:bg-muted/50 transition-colors"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    학교 이메일 인증
                  </button>
                )}
              </div>
            </div>

            {/* 지표 */}
            <div className="flex mt-5 bg-card border border-border rounded-[14px] py-4">
              {[
                { n: stats.registered, l: '등록한 책', onClick: () => setShowMyPublicProfile(true) },
                { n: stats.lent, l: '빌려주는 중', onClick: () => { setTransactionsTab('active'); setShowTransactions(true); } },
                { n: stats.deals, l: '거래완료', onClick: () => { setTransactionsTab('history'); setShowTransactions(true); } },
              ].map((s, i) => (
                <div
                  key={s.l}
                  onClick={s.onClick}
                  className={`flex-1 text-center ${i < 2 ? 'border-r border-border' : ''} ${s.onClick ? 'cursor-pointer hover:bg-muted/40 transition-colors' : ''}`}
                >
                  <p className="font-display text-[22px] text-primary leading-none">{s.n}</p>
                  <p className="text-[13px] text-muted-foreground mt-1">{s.l}</p>
                </div>
              ))}
            </div>

            {/* 활동 배지 진열장 — 기본 접힘, 헤더 눌러 펼침 */}
            <div className="mt-4 bg-card border border-border rounded-[14px] p-4">
              <button
                onClick={() => setBadgesOpen((v) => !v)}
                className="w-full min-h-11 flex items-center gap-2 text-left"
              >
                <p className="text-[15px] font-bold text-foreground">활동 배지</p>
                <span className="text-[13px] text-muted-foreground tabular-nums">
                  {myBadges.length} / {BADGE_META.length}
                </span>
                <ChevronDown className={`w-4 h-4 text-muted-foreground ml-auto transition-transform ${badgesOpen ? 'rotate-180' : ''}`} />
              </button>

              {badgesOpen && (
                <div className="mt-3">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[13px] text-muted-foreground">
                      대표 배지를 설정할 수 있습니다.
                    </p>
                    <label className="flex items-center gap-1.5 text-[13px] text-muted-foreground cursor-pointer shrink-0">
                      공개
                      <input
                        type="checkbox"
                        checked={badgesPublic}
                        onChange={(e) => toggleBadgesPublic(e.target.checked)}
                        className="accent-primary w-3.5 h-3.5"
                      />
                    </label>
                  </div>
                  {(() => {
                    const earned = new Map(myBadges.map((b) => [b.badge_key, b.tier]));
                    return (
                      <div className="grid grid-cols-4 gap-x-2 gap-y-4">
                        {BADGE_META.map(({ id }) => {
                          const has = earned.has(id);
                          const tier = earned.get(id);
                          const isFeatured = featuredBadge === id;
                          return (
                            <button
                              key={id}
                              onClick={() => setBadgeDetail({ id, tier: has ? (tier ?? 1) : null })}
                              className={`flex flex-col items-center gap-1 text-center rounded-lg py-2.5 transition-colors cursor-pointer hover:bg-muted/50 ${isFeatured ? 'bg-primary/10 ring-1 ring-primary/40' : ''}`}
                            >
                              <BadgeStamp id={id} tier={(tier || undefined) as 1 | 2 | 3 | undefined} size={44} muted={!has} />
                              <span className={`text-[11px] leading-tight ${has ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                                {BADGES[id].name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {badgeDetail && (
              <BadgeDetailSheet
                id={badgeDetail.id}
                tier={badgeDetail.tier}
                isFeatured={featuredBadge === badgeDetail.id}
                onSetFeatured={() => chooseFeatured(badgeDetail.id)}
                onClose={() => setBadgeDetail(null)}
              />
            )}

            {/* 메뉴 */}
            <div className="mt-4">
              <MenuRow icon={User} label="프로필 편집" onClick={() => setView('edit')} />
              <MenuRow icon={Bell} label="설정" onClick={() => setView('notifications')} />
              <MenuRow icon={MessageSquare} label="의견 보내기" onClick={() => setView('feedback')} />
              <MenuRow icon={HelpCircle} label="자주 묻는 질문" onClick={() => setView('faq')} />
              <MenuRow icon={Ban} label="차단 목록" onClick={() => setView('blocked')} />

              <MenuRow
                icon={theme === 'dark' ? Moon : Sun}
                label={theme === 'dark' ? '다크 모드' : '라이트 모드'}
                trailing={
                  <Switch
                    checked={theme === 'dark'}
                    onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
                  />
                }
              />
              <MenuRow icon={Lock} label="비밀번호 변경" onClick={() => setShowPasswordDialog(true)} />
              {isAdmin && (
                <MenuRow icon={Shield} label="관리자 포털" onClick={() => navigate('/admin-portal')} />
              )}
              <MenuRow
                icon={LogOut}
                label="로그아웃"
                danger
                onClick={() => setShowSignOutDialog(true)}
              />
            </div>

            <button
              onClick={startDeleteFlow}
              disabled={checkingTxns}
              className="w-full min-h-11 text-center text-[13px] text-faint hover:text-destructive transition-colors mt-6 py-2 disabled:opacity-50"
            >
              {checkingTxns ? '확인 중…' : '회원 탈퇴'}
            </button>
          </motion.div>
        )}

        {view === 'edit' && (
          <motion.div
            key="edit"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            <SubHeader title="프로필 편집" onBack={() => setView('overview')} />

            <div className="space-y-5 mt-4">
              {/* 로그인 이메일 — 계정 식별자라 수정 불가, 확인용으로만 보여준다 */}
              <div className="space-y-2">
                <Label className="text-[13px] font-bold tracking-wide text-muted-foreground">
                  로그인 이메일
                </Label>
                <Input
                  value={user?.email ?? ''}
                  readOnly
                  disabled
                  className="h-11 text-[15px] bg-muted border-border rounded-xl text-muted-foreground cursor-not-allowed"
                />
                <p className="text-[13px] text-faint">이메일은 변경할 수 없어요.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="nickname" className="text-[13px] font-bold tracking-wide text-muted-foreground">
                  닉네임 *
                </Label>
                <Input
                  id="nickname"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="표시될 이름"
                  className="h-11 text-[15px] bg-card border-border rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="bio" className="text-[13px] font-bold tracking-wide text-muted-foreground">
                  한 줄 소개
                </Label>
                <Textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="자신을 소개해주세요…"
                  maxLength={100}
                  className="text-[15px] bg-card border-border rounded-xl resize-none"
                  rows={2}
                />
                <p className="text-[13px] text-faint text-right">{bio.length}/100</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-[13px] font-bold tracking-wide text-muted-foreground">성별</Label>
                  <div className="flex items-center gap-2">
                    {genderPublic ? (
                      <Eye className="w-3.5 h-3.5 text-primary" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-faint" />
                    )}
                    <Switch checked={genderPublic} onCheckedChange={setGenderPublic} />
                    <span className="text-[13px] text-faint">{genderPublic ? '공개' : '비공개'}</span>
                  </div>
                </div>
                <Select value={gender} onValueChange={setGender}>
                  <SelectTrigger className="h-11 text-[15px] bg-card border-border rounded-xl">
                    <SelectValue placeholder="성별 선택" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">남성</SelectItem>
                    <SelectItem value="female">여성</SelectItem>
                    <SelectItem value="other">기타</SelectItem>
                    <SelectItem value="prefer-not-to-say">밝히지 않음</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="age" className="text-[13px] font-bold tracking-wide text-muted-foreground">
                    나이
                  </Label>
                  <div className="flex items-center gap-2">
                    {agePublic ? (
                      <Eye className="w-3.5 h-3.5 text-primary" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-faint" />
                    )}
                    <Switch checked={agePublic} onCheckedChange={setAgePublic} />
                    <span className="text-[13px] text-faint">{agePublic ? '공개' : '비공개'}</span>
                  </div>
                </div>
                <Input
                  id="age"
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="나이를 입력하세요"
                  min={13}
                  max={120}
                  className="h-11 text-[15px] bg-card border-border rounded-xl"
                />
              </div>

              {/* 거주 국가는 고를 게 없다 — 가입 자체가 싱가포르만 받는다(ALLOWED_COUNTRY).
                  선택지가 하나인 선택 UI는 화면만 늘리고 "다른 것도 있나?"를 묻게 만든다.
                  값은 계속 저장하되(다른 코드가 country === 'SG'를 본다) 화면에서는 뺀다. */}
              {(
                <div className="space-y-2">
                  <Label className="text-[13px] font-bold tracking-wide text-muted-foreground flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    집에서 가까운 역
                  </Label>
                  <MrtStationPicker value={station} onChange={setStation} />
                  <p className="text-[13px] text-faint">
                    내 책이 이 역에 표시돼요. 집 위치는 다른 사람에게 보이지 않아요.
                    {district && !station && ` (지금은 ${district}로 설정돼 있어요)`}
                  </p>
                </div>
              )}

              {/* 관심 장르 — 온보딩에서 고른 값을 여기서 바꾼다. 그 전에 가입한 사람도 여기서 처음 고른다. */}
              <div className="space-y-2">
                <Label className="text-[13px] font-bold tracking-wide text-muted-foreground">
                  주로 읽는 장르
                </Label>
                <GenreChips value={genreDraft ?? favGenres.genres} onChange={setGenreDraft} />
                <p className="text-[13px] text-faint">고른 장르의 책을 책장 맨 윗줄에 모아드려요. 나만 보여요.</p>
              </div>

              <Button
                onClick={handleSaveProfile}
                disabled={isSaving}
                className="w-full h-[52px] rounded-xl text-sm font-bold"
              >
                {isSaving ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    프로필 저장
                  </>
                )}
              </Button>
            </div>
          </motion.div>
        )}

        {view === 'notifications' && (
          <motion.div
            key="notifications"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            <SubHeader title="설정" onBack={() => setView('overview')} />

            {/* iOS는 홈 화면에 추가하지 않으면 푸시를 아예 못 받으므로, 토글 대신 방법을 알려준다. */}
            <div className="mt-4 rounded-[14px] border border-border bg-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                  <Bell className="w-4 h-4 text-primary" />
                  알림 받기
                </div>
                {(isNative || !needsHomeScreenInstall) &&
                  isPushSupported &&
                  permission !== 'denied' &&
                  (pushLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-faint" />
                  ) : (
                    <Switch
                      checked={isSubscribed}
                      onCheckedChange={async (checked) => {
                        if (!checked) {
                          await unsubscribePush();
                          return;
                        }
                        // 실패하면 왜 실패했는지 그대로 알린다
                        const result = await requestAndSubscribe();
                        if (result === 'granted') toast.success(pushResultMessage(result));
                        else toast.error(pushResultMessage(result));
                      }}
                    />
                  ))}
              </div>

              <ul className="space-y-1 text-[13px] text-muted-foreground">
                <li>· 이웃이 내 책을 빌리고 싶어할 때</li>
                <li>· 빌린 책의 반납일이 다가올 때</li>
                <li>· 채팅 메시지가 도착했을 때</li>
              </ul>

              {isNative ? (
                /* 네이티브 앱: 홈 화면 추가·VAPID 개념이 없다. 권한이 막혔을 때만 iOS 설정으로 안내. */
                permission === 'denied' ? (
                  <div className="rounded-xl bg-muted p-3 space-y-2">
                    <p className="text-[13px] text-muted-foreground">
                      알림이 꺼져 있어요. iPhone <b className="text-foreground">설정 &gt; MOA Book &gt; 알림</b>에서
                      <b className="text-foreground"> 알림 허용</b>을 켜주세요.
                    </p>
                    <button
                      onClick={async () => {
                        // openAppSettings 는 실제로 설정 앱이 열렸는지를 돌려준다.
                        // 못 열었으면(웹·구형 기기) 찾아가는 경로를 글로 안내한다.
                        const opened = await openAppSettings();
                        if (!opened) toast.info('설정 > MOA Book > 알림에서 켜주세요.');
                      }}
                      className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      설정에서 알림 켜기
                    </button>
                  </div>
                ) : null
              ) : needsHomeScreenInstall ? (
                <div className="rounded-xl bg-muted p-3 space-y-1.5">
                  <p className="text-[15px] font-bold text-foreground">
                    iPhone은 홈 화면에 추가해야 알림을 받을 수 있어요
                  </p>
                  <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                    <Share className="w-3 h-3 shrink-0" />
                    Safari 하단 <b className="text-foreground">공유</b> →{' '}
                    <Plus className="w-3 h-3 shrink-0" />
                    <b className="text-foreground">홈 화면에 추가</b>
                  </p>
                  <p className="text-[13px] text-faint">
                    추가한 뒤 홈 화면 아이콘으로 열면 여기서 알림을 켤 수 있습니다.
                  </p>
                </div>
              ) : permission === 'denied' ? (
                <p className="text-[13px] text-destructive">
                  브라우저에서 이 사이트의 알림이 차단돼 있어요. 주소창 왼쪽 자물쇠 → 알림 → 허용으로
                  바꾼 뒤 새로고침해주세요.
                </p>
              ) : !isPushSupported ? (
                <p className="text-[13px] text-muted-foreground">
                  이 브라우저는 알림을 지원하지 않습니다.
                </p>
              ) : !isPushConfigured ? (
                /* 푸시 서버 키(VAPID)가 아직 없다. 켜진 척하면 안 된다. */
                <p className="text-[13px] text-muted-foreground">
                  알림 서버가 아직 준비 중이에요. 정식 배포 후 사용할 수 있습니다.
                </p>
              ) : null}

              {/* 홈 화면 추가 방법 — 웹(PWA)에서만. 네이티브 앱은 필요 없다. */}
              {!isNative && (
                <div className="pt-1 border-t border-border">
                  <button
                    onClick={() => setShowInstallGuide((v) => !v)}
                    className="w-full flex items-center gap-2 text-[15px] font-semibold text-primary pt-2.5"
                  >
                    <Share className="w-3.5 h-3.5" />
                    iPhone 홈 화면에 추가하는 방법
                    <ChevronRight className={`w-3.5 h-3.5 ml-auto transition-transform ${showInstallGuide ? 'rotate-90' : ''}`} />
                  </button>
                  {showInstallGuide && (
                    <ol className="mt-2.5 space-y-2 text-[15px] text-muted-foreground leading-relaxed">
                      <li>1. Safari 하단 공유 (Share) 버튼을 눌러요</li>
                      <li>2. 홈 화면에 추가 (Add to Home Screen)를 선택해요</li>
                      <li>3. 홈 화면의 MOA Book 아이콘으로 다시 열어요</li>
                      <li>4. 알림 허용 (Allow Notifications)을 누르면 끝!</li>
                    </ol>
                  )}
                </div>
              )}
            </div>

            {/* 카메라·사진 권한 — 책 등록에 필요. 네이티브에서만 노출.
                최초 설정(온보딩)에서 물어보지만, 여기서 다시 켜거나 iOS 설정으로 보낼 수 있다. */}
            {isNative && (
              <div className="mt-4 rounded-[14px] border border-border bg-card p-4 space-y-3">
                <div className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                  <Camera className="w-4 h-4 text-primary" />
                  카메라 · 사진
                </div>
                <p className="text-[13px] text-muted-foreground">
                  책을 등록할 때 사진을 찍거나 앨범에서 고르려면 권한이 필요해요.
                </p>
                {camState === 'granted' ? (
                  <div className="space-y-2">
                    <p className="text-[13px] text-primary font-medium">허용됨 ✓</p>
                    {/* iOS는 앱이 자기 권한을 못 끈다 — 끄거나 다시 확인하려면 설정으로 보낸다. */}
                    <button
                      onClick={async () => { const ok = await openAppSettings(); if (!ok) toast.info('설정 > MOA Book 에서 변경할 수 있어요.'); }}
                      className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground underline underline-offset-2"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      iOS 설정에서 변경
                    </button>
                  </div>
                ) : camState === 'denied' ? (
                  <div className="space-y-2">
                    <p className="text-[13px] text-muted-foreground">
                      권한이 꺼져 있어요. iPhone <b className="text-foreground">설정 &gt; MOA Book</b>에서
                      <b className="text-foreground"> 카메라·사진</b>을 켜주세요.
                    </p>
                    <button
                      onClick={async () => { const ok = await openAppSettings(); if (!ok) toast.info('설정 > MOA Book 에서 켜주세요.'); }}
                      className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      설정에서 켜기
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={async () => { await requestCameraPhotos(); await refreshCamState(); }}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    카메라·사진 권한 허용
                  </button>
                )}
              </div>
            )}

            {/* 텔레그램 연동 — 앱 푸시를 못 받는 웹 유저용. 네이티브 앱은 APNs 푸시가 있어 불필요. */}
            {!isNative && <TelegramSettings />}
          </motion.div>
        )}

        {view === 'feedback' && (
          <motion.div
            key="feedback"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            <SubHeader title="의견 보내기" onBack={() => setView('overview')} />

            <div className="mt-4 space-y-4">
              <p className="text-[15px] text-muted-foreground leading-relaxed">
                바라는 점, 불편한 점, 새 기능 아이디어 — 무엇이든 편하게 들려주세요.
                MOA를 더 좋게 만드는 데 큰 힘이 돼요.
              </p>

              {/* 분류 (선택) */}
              <div className="flex gap-2">
                {FEEDBACK_CATEGORIES.map((c) => {
                  const active = feedbackCategory === c.key;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setFeedbackCategory(active ? null : c.key)}
                      className={`flex-1 h-10 rounded-xl text-[15px] font-semibold border transition-colors ${
                        active
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-card text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>

              <Textarea
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="여기에 자유롭게 적어주세요…"
                rows={6}
                maxLength={1000}
                className="text-[15px] bg-card border-border rounded-xl resize-none"
              />

              <Button
                onClick={submitFeedback}
                disabled={sendingFeedback || !feedbackText.trim()}
                className="w-full h-12 rounded-xl text-[17px] font-bold"
              >
                {sendingFeedback ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Send className="w-4 h-4 mr-2" />
                    보내기
                  </>
                )}
              </Button>
            </div>
          </motion.div>
        )}

        {view === 'faq' && (
          <motion.div
            key="faq"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            <SubHeader title="자주 묻는 질문" onBack={() => setView('overview')} />
            <FaqSection />
          </motion.div>
        )}

        {view === 'blocked' && (
          <motion.div
            key="blocked"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
          >
            <SubHeader title="차단 목록" onBack={() => setView('overview')} />
            {blockedLoading ? (
              <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
            ) : blocked.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Ban className="w-10 h-10 mx-auto mb-2 opacity-40" />
                <p className="text-sm">차단한 사용자가 없습니다</p>
              </div>
            ) : (
              <div className="mt-2 space-y-2">
                {blocked.map((b) => (
                  <div key={b.id} className="flex items-center justify-between bg-card border border-border rounded-[14px] px-4 py-3">
                    <span className="text-sm font-medium text-foreground">{b.nickname || '알 수 없는 사용자'}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full text-xs"
                      onClick={async () => {
                        const { error } = await unblockUser(b.blocked_id);
                        if (error) toast.error('차단 해제에 실패했어요');
                        else toast.success('차단을 해제했어요');
                      }}
                    >
                      차단 해제
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sign Out Dialog */}
      <AlertDialog open={showSignOutDialog} onOpenChange={setShowSignOutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>로그아웃하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription>
              책장과 커뮤니티에 접근하려면 다시 로그인해야 합니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setShowSignOutDialog(false);
                await onSignOut();
                toast.success('로그아웃되었습니다');
                navigate('/', { replace: true });
              }}
            >
              로그아웃
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Password Change Dialog */}
      <AlertDialog open={showPasswordDialog} onOpenChange={setShowPasswordDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>비밀번호 변경</AlertDialogTitle>
            <AlertDialogDescription>새 비밀번호를 입력해주세요.</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">새 비밀번호</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="새 비밀번호 입력"
                className="h-12"
              />
              {/* 가입 때와 동일하게 조건 충족 여부 표시 */}
              {newPassword.length > 0 && <PasswordRequirements value={newPassword} />}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">비밀번호 확인</Label>
              <Input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="새 비밀번호 확인"
                className="h-12"
              />
              {confirmPassword.length > 0 && newPassword !== confirmPassword && (
                <p className="text-[13px] text-destructive">비밀번호가 일치하지 않아요</p>
              )}
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction onClick={handleChangePassword} disabled={isChangingPassword}>
              {isChangingPassword ? <Loader2 className="w-4 h-4 animate-spin" /> : '비밀번호 변경'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Account Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>정말 탈퇴하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription>
              계정과 모든 데이터(등록한 책, 채팅 기록 등)가 영구적으로 삭제됩니다. 이 작업은 되돌릴 수
              없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAccount}
              disabled={isDeletingAccount}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingAccount ? <Loader2 className="w-4 h-4 animate-spin" /> : '탈퇴하기'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 진행 중인 거래가 있어 탈퇴 불가 — 현황을 보여주고 막는다 */}
      <AlertDialog open={!!blockingTxns} onOpenChange={(open) => { if (!open) setBlockingTxns(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>진행 중인 거래가 있어요</AlertDialogTitle>
            <AlertDialogDescription>
              진행 중인 거래가 있어 탈퇴가 불가합니다. 거래를 마치고 탈퇴를 진행해주세요.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-60 overflow-y-auto space-y-2 py-1">
            {(blockingTxns ?? []).map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2 text-sm">
                <span className="truncate font-medium text-foreground">
                  {t.book?.title ? `《${t.book.title}》` : '(제목 없음)'}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {t.type === 'rent' ? '대여' : '거래'} · {t.status === 'pending' ? '요청 대기 중' : '진행 중'}
                </span>
              </div>
            ))}
          </div>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setBlockingTxns(null)}>확인</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 자동 탈퇴 실패 시 대체 경로 — 유저가 삭제를 요청할 방법은 항상 열려 있어야 한다 */}
      <AlertDialog open={showDeleteFallback} onOpenChange={setShowDeleteFallback}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>지금은 자동 탈퇴가 어렵습니다</AlertDialogTitle>
            <AlertDialogDescription>
              일시적인 문제로 즉시 탈퇴 처리가 되지 않았습니다. 아래 버튼으로 탈퇴 요청을 보내주시면
              영업일 기준 7일 이내에 계정과 개인정보를 삭제해 드립니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>닫기</AlertDialogCancel>
            <AlertDialogAction asChild>
              <a href={deletionRequestMailto}>탈퇴 요청 메일 보내기</a>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Region Block Popup */}
      <AnimatePresence>
        {showRegionBlock && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => setShowRegionBlock(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="w-[calc(100%-2rem)] max-w-sm bg-card rounded-2xl p-6 shadow-2xl text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-6 h-6 text-destructive" />
              </div>
              <h3 className="font-display text-xl font-medium text-foreground mb-2">서비스 이용 불가</h3>
              <p className="text-sm text-muted-foreground mb-6">
                죄송합니다. 아직 해당 지역에서는 서비스 이용이 준비되지 않았습니다.
              </p>
              <Button onClick={() => setShowRegionBlock(false)} className="w-full rounded-xl">
                확인
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 아바타 클릭 → 옵션 (사진 올리기 / 캐릭터 꾸미기) */}
      <AnimatePresence>
        {showAvatarOptions && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-foreground/45 backdrop-blur-sm p-6 pb-[24vh]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowAvatarOptions(false)}
          >
            <motion.div
              className="w-full max-w-[320px] bg-card rounded-2xl p-4 space-y-2 shadow-2xl"
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
            >
              <p className="eyebrow px-1 pt-1">프로필 이미지</p>
              <button
                onClick={() => { setShowAvatarOptions(false); avatarFileRef.current?.click(); }}
                className="w-full flex items-center gap-3 p-3.5 rounded-xl hover:bg-muted transition-colors text-left"
              >
                <span className="w-9 h-9 rounded-full bg-primary/12 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4 text-primary" />
                </span>
                <span className="text-[17px] font-semibold text-foreground">사진 올리기</span>
              </button>
              <button
                onClick={() => { setShowAvatarOptions(false); setCharacterOpen(true); }}
                className="w-full flex items-center gap-3 p-3.5 rounded-xl hover:bg-muted transition-colors text-left"
              >
                <span className="w-9 h-9 rounded-full bg-primary/12 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-primary" />
                </span>
                <div>
                  <span className="text-[17px] font-semibold text-foreground">캐릭터 꾸미기</span>
                </div>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 캐릭터(픽셀 아바타) 꾸미기 — 가상공간과 동일 에디터. 프로필에서도 진입 가능하게. */}
      <CharacterEditor
        isOpen={characterOpen}
        onClose={() => setCharacterOpen(false)}
        onSaved={() => {
          setCharacterOpen(false);
          // 캐릭터를 '프로필 사진으로도' 저장하면 avatar_url이 바뀐다 → 프로필 재조회로 즉시 반영(새로고침 불필요).
          // (저장 토스트는 CharacterEditor가 이미 띄움 — 중복 방지)
          fetchProfile();
        }}
      />

      {/* 빌려주는 중 / 거래완료 클릭 → 거래 현황(진행중+완료) 모달 */}
      <TransactionDashboard
        isOpen={showTransactions}
        initialTab={transactionsTab}
        onClose={() => setShowTransactions(false)}
      />

      <SchoolVerifyModal
        open={schoolModalOpen}
        onClose={() => setSchoolModalOpen(false)}
        onVerified={(s) => setSchool(s)}
      />

      {/* '등록한 책' 탭 → 남들이 보는 내 공개 프로필 카드 + 내 책장 미리보기 */}
      <MemberProfileModal
        isOpen={showMyPublicProfile}
        onClose={() => setShowMyPublicProfile(false)}
        userId={user?.id ?? null}
      />
    </div>
  );
};

/* ── 보조 컴포넌트 ─────────────────────────────────────── */

const SubHeader = ({ title, onBack }: { title: string; onBack: () => void }) => (
  <div className="flex items-center gap-2">
    <button
      onClick={onBack}
      className="p-1.5 -ml-1.5 rounded-full text-muted-foreground hover:bg-muted transition-colors"
    >
      <ChevronLeft className="w-5 h-5" />
    </button>
    <h1 className="font-display text-[22px] font-medium text-foreground leading-none">{title}</h1>
  </div>
);

const MenuRow = ({
  icon: Icon,
  label,
  onClick,
  danger,
  trailing,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick?: () => void;
  danger?: boolean;
  trailing?: React.ReactNode;
}) => {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper
      onClick={onClick}
      className="w-full flex items-center gap-3 py-3.5 px-1 border-b border-border text-left"
    >
      <Icon className={`w-[17px] h-[17px] shrink-0 ${danger ? 'text-destructive' : 'text-muted-foreground'}`} />
      <span
        className={`flex-1 text-[15px] font-semibold ${danger ? 'text-destructive' : 'text-foreground'}`}
      >
        {label}
      </span>
      {trailing ?? <ChevronRight className="w-[15px] h-[15px] text-faint shrink-0" />}
    </Wrapper>
  );
};

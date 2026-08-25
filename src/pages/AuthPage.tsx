import React, { useState, useEffect, forwardRef } from 'react';
import { track } from '@/lib/analytics';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, MailCheck, Lock, User, Loader2, MapPin, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { z } from 'zod';
import { PasswordRequirements } from '@/components/auth/PasswordRequirements';
import { passwordSchema } from '@/lib/passwordSchema';
import { ALLOWED_COUNTRY } from '@/data/countries';
import { MrtStationPicker } from '@/components/MrtStationPicker';
import { getStation } from '@/data/mrtStations';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

// 권역(region)은 이제 고른 역에서 유도한다 — 유저가 두 번 답하지 않게.

const signUpSchema = z.object({
  email: z.string().trim().email({ message: "올바른 이메일 주소를 입력해주세요" }).max(255),
  password: passwordSchema,
  nickname: z.string().trim().min(2, { message: "닉네임은 2자 이상이어야 합니다" }).max(30),
});

const signInSchema = z.object({
  email: z.string().trim().email({ message: "올바른 이메일 주소를 입력해주세요" }).max(255),
  password: z.string().min(1, { message: "비밀번호를 입력해주세요" }).max(100),
});

const emailSchema = z.string().trim().email({ message: "올바른 이메일 주소를 입력해주세요" }).max(255);

type AuthMode = 'signin' | 'signup' | 'forgot';

/**
 * Supabase가 주는 에러는 영어 원문이다. 그대로 띄우면 유저는 뭘 해야 할지 모른다.
 * 무엇이 잘못됐는지가 아니라 "다음에 뭘 하면 되는지"가 담겨야 한다.
 */
const authErrorMessage = (message: string): string => {
  const m = message.toLowerCase();
  if (m.includes('email not confirmed')) return '이메일 인증이 아직 안 됐어요. 메일함을 확인해주세요.';
  if (m.includes('invalid login credentials')) return '이메일 또는 비밀번호가 맞지 않아요.';
  if (m.includes('user already registered')) return '이미 가입된 이메일이에요. 로그인해주세요.';
  if (m.includes('email rate limit') || m.includes('too many requests'))
    return '메일을 너무 자주 보냈어요. 잠시 후 다시 시도해주세요.';
  return message;
};


export const AuthPage = forwardRef<HTMLDivElement>((_, ref) => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // 가입 유도 팝업에서 넘어올 때 어느 탭으로 열지 지정한다 (/auth?mode=signup)
  const initialMode = searchParams.get('mode');
  const [mode, setMode] = useState<AuthMode>(
    initialMode === 'signup' ? 'signup' : initialMode === 'forgot' ? 'forgot' : 'signin'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  // 싱가포르 거주 여부(필수) + 권역(옵셔널). 국가 드롭다운을 대신한다.
  const [residence, setResidence] = useState<'' | 'yes' | 'no'>('');
  // 사는 지역 대신 "집에서 가까운 역"을 받는다. 지역은 범위가 몇 km라 지도에서 쓸모가 없고,
  // 역은 누구나 아는 공공장소라 위치를 드러내지 않으면서 거리 감각이 산다.
  // 지역(district)은 역에서 유도해 함께 저장한다 — 기존 지역 필터가 그대로 동작하게.
  const [station, setStation] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showRegionBlock, setShowRegionBlock] = useState(false);
  /**
   * 메일을 보낸 뒤의 상태. 여기서 유저가 할 수 있는 건 "메일 확인"과 "재발송"뿐이다.
   * 가입 인증 메일과 비밀번호 재설정 메일은 안내 문구와 재발송 방법이 달라 종류를 구분한다.
   */
  const [pending, setPending] = useState<{ email: string; kind: 'signup' | 'reset' } | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const { user, signUp, signIn, signInWithGoogle, signInWithApple, resendConfirmation, requestPasswordReset } = useAuth();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);

  // 재발송 버튼을 연타하면 Supabase 발송 한도에 걸려 오히려 메일이 안 온다
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleResend = async () => {
    if (!pending || resendCooldown > 0) return;
    setIsLoading(true);
    const { error } =
      pending.kind === 'signup'
        ? await resendConfirmation(pending.email)
        : await requestPasswordReset(pending.email);
    setIsLoading(false);
    if (error) {
      toast.error(authErrorMessage(error.message));
      return;
    }
    setResendCooldown(60);
    toast.success('메일을 다시 보냈어요');
  };

  // 로그인/가입이 끝나면 원래 있던 화면으로 돌려보낸다 (딥링크 복귀).
  // redirect 파라미터가 없으면 홈으로. 오픈 리다이렉트 방지를 위해 우리 앱 내부 경로만 허용한다.
  useEffect(() => {
    if (!user) return;
    const raw = searchParams.get('redirect');
    // 반드시 '/'로 시작하고 '//'(외부 도메인)로는 시작하지 않아야 내부 경로다
    const safe = raw && /^\/(?!\/)/.test(raw) ? raw : '/';
    navigate(safe, { replace: true });
  }, [user, navigate, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      if (mode === 'forgot') {
        const validation = emailSchema.safeParse(email);
        if (!validation.success) {
          toast.error(validation.error.errors[0].message);
          setIsLoading(false);
          return;
        }

        const { error } = await requestPasswordReset(email);
        if (error) {
          toast.error(authErrorMessage(error.message));
          setIsLoading(false);
          return;
        }

        // 가입 안 된 이메일이어도 똑같이 "보냈다"고 말한다.
        // "그런 계정 없어요"라고 답하면 공격자가 이메일을 넣어보며 가입자 명단을 만들 수 있다.
        setPending({ email: email.trim(), kind: 'reset' });
        setResendCooldown(60);
        resetForm();
        setIsLoading(false);
        return;
      }

      if (mode === 'signup') {
        if (!residence) {
          toast.error('싱가포르 거주 여부를 선택해주세요');
          setIsLoading(false);
          return;
        }
        if (residence === 'no') {
          setShowRegionBlock(true);
          setIsLoading(false);
          return;
        }
        if (!station) {
          toast.error('집에서 가까운 역을 선택해주세요');
          setIsLoading(false);
          return;
        }
        const validation = signUpSchema.safeParse({ email, password, nickname });
        if (!validation.success) {
          toast.error(validation.error.errors[0].message);
          setIsLoading(false);
          return;
        }

        const picked = getStation(station);
        const { error, needsEmailConfirmation } = await signUp(
          email, password, nickname, ALLOWED_COUNTRY, picked?.region, station, picked?.district
        );
        if (error) {
          toast.error(authErrorMessage(error.message));
        } else if (needsEmailConfirmation) {
          // 가입은 됐지만 아직 로그인이 아니다. "환영합니다"로 뭉개면
          // 유저는 다 됐다고 믿고 나갔다가 로그인이 안 되는 상태로 돌아온다.
          track('signup_completed', { pending_confirmation: true });
          setPending({ email: email.trim(), kind: 'signup' });
          resetForm();
        } else {
          track('signup_completed', { pending_confirmation: false });
          toast.success('MOA Book에 오신 것을 환영합니다! 📚');
          resetForm();
        }
      } else {
        const validation = signInSchema.safeParse({ email, password });
        if (!validation.success) {
          toast.error(validation.error.errors[0].message);
          setIsLoading(false);
          return;
        }

        const { error } = await signIn(email, password);
        if (error) {
          // 미인증 계정이면 안내만 하고 끝내면 안 된다. 메일이 안 왔을 수도 있으니
          // 그 자리에서 재발송할 수 있는 화면으로 보낸다.
          if (error.message.toLowerCase().includes('email not confirmed')) {
            setPending({ email: email.trim(), kind: 'signup' });
          } else {
            toast.error(authErrorMessage(error.message));
          }
        } else {
          track('login_completed');
          toast.success('다시 오신 것을 환영합니다! 📖');
          resetForm();
        }
      }
    } finally {
      setIsLoading(false);
    }
  };


  const resetForm = () => {
    setEmail('');
    setPassword('');
    setNickname('');
    setResidence('');
    setStation('');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <motion.img
            src="/moa-logo.png"
            alt="MOA Book"
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
            className="h-24 mx-auto mb-2"
          />
          <p className="font-display italic text-muted-foreground text-lg">
            커뮤니티와 함께 독서하세요
          </p>
        </div>

        {/* 메일을 보낸 뒤 — 여기서 할 수 있는 건 메일 확인과 재발송뿐이므로 그 둘만 보여준다 */}
        {pending ? (
          <div className="bg-card rounded-3xl p-8 shadow-xl border border-border text-center">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <MailCheck className="w-7 h-7 text-primary" />
            </div>
            <p className="eyebrow">Check your inbox</p>
            <h2 className="font-display text-[30px] font-medium tracking-tight text-foreground mt-1.5 mb-3">
              메일함을 확인해주세요
            </h2>
            <p className="text-sm text-muted-foreground">
              <b className="text-foreground break-all">{pending.email}</b> 으로{' '}
              {pending.kind === 'signup' ? '인증' : '비밀번호 재설정'} 메일을 보냈어요.
              <br />
              {pending.kind === 'signup'
                ? '메일의 링크를 눌러야 로그인할 수 있어요.'
                : '메일의 링크를 눌러 새 비밀번호를 정해주세요.'}
            </p>

            <p className="text-xs text-muted-foreground/80 mt-4">
              메일이 안 보이면 스팸함도 확인해주세요.
            </p>

            <div className="mt-6 space-y-2">
              <Button
                onClick={handleResend}
                disabled={isLoading || resendCooldown > 0}
                variant="outline"
                className="w-full h-12 rounded-xl"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : resendCooldown > 0 ? (
                  `다시 보내기 (${resendCooldown}초)`
                ) : (
                  '메일 다시 보내기'
                )}
              </Button>
              <Button
                variant="ghost"
                className="w-full h-12 rounded-xl text-muted-foreground"
                onClick={() => {
                  setPending(null);
                  setMode('signin');
                }}
              >
                로그인으로 돌아가기
              </Button>
            </div>
          </div>
        ) : (
        /* Card */
        <div className="bg-card rounded-3xl p-8 shadow-xl border border-border">
          {/* Header */}
          <div className="text-center mb-6">
            <p className="eyebrow">
              {mode === 'signin' ? 'Welcome back' : mode === 'signup' ? 'Get started' : 'Reset password'}
            </p>
            <h2 className="font-display text-[30px] font-medium tracking-tight text-foreground mt-1.5 mb-2">
              {mode === 'signin'
                ? '다시 오신 것을 환영합니다'
                : mode === 'signup'
                  ? '계정 만들기'
                  : '비밀번호를 잊으셨나요?'}
            </h2>
            <p className="text-sm text-muted-foreground">
              {mode === 'signin'
                ? '로그인하여 책장에 접속하세요'
                : mode === 'signup'
                  ? '프로필을 설정하고 책 나눔을 시작하세요'
                  : '가입한 이메일 주소를 알려주시면 재설정 링크를 보내드려요'}
            </p>
          </div>


          {/* Apple 로그인. 심사지침 4.8 — 구글을 제공하면 '이메일 비공개' 로그인을 함께 줘야 한다.
              Apple HIG: SIWA 버튼은 다른 소셜 버튼보다 **아래에 두면 안 된다** → 구글 위에 배치. */}
          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                disabled={appleLoading}
                onClick={async () => {
                  setAppleLoading(true);
                  const { error } = await signInWithApple();
                  setAppleLoading(false);
                  if (error) toast.error('Apple 로그인을 시작하지 못했어요. 잠시 후 다시 시도해주세요.');
                }}
                className="w-full h-12 mb-2.5 flex items-center justify-center gap-2.5 rounded-xl bg-black text-[15px] font-semibold text-white hover:bg-black/90 transition-colors disabled:opacity-60"
              >
                {appleLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <svg className="w-[18px] h-[18px]" viewBox="0 0 384 512" fill="currentColor" aria-hidden="true">
                    <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
                  </svg>
                )}
                Apple로 {mode === 'signup' ? '가입하기' : '로그인'}
              </button>
              <button
                type="button"
                disabled={googleLoading}
                onClick={async () => {
                  setGoogleLoading(true);
                  const { error } = await signInWithGoogle();
                  // 웹은 성공 시 페이지가 넘어가고, 네이티브는 앱 내 브라우저가 뜬다.
                  // 어느 쪽이든 실패했을 때만 로딩을 풀고 알린다.
                  if (error) {
                    setGoogleLoading(false);
                    toast.error('구글 로그인을 시작하지 못했어요. 잠시 후 다시 시도해주세요.');
                  } else {
                    setGoogleLoading(false);
                  }
                }}
                className="w-full h-12 flex items-center justify-center gap-2.5 rounded-xl border border-border bg-card text-[15px] font-semibold text-foreground hover:bg-muted/50 transition-colors disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <svg className="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z"/>
                    <path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z"/>
                    <path fill="#FBBC05" d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z"/>
                    <path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z"/>
                  </svg>
                )}
                구글로 {mode === 'signup' ? '가입하기' : '로그인'}
              </button>

              <div className="flex items-center gap-3 my-5">
                <span className="flex-1 h-px bg-border" />
                <span className="text-xs text-faint">또는 이메일로</span>
                <span className="flex-1 h-px bg-border" />
              </div>
            </>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="닉네임을 입력하세요"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="pl-12 h-12 rounded-xl bg-muted/50 border-0 focus-visible:ring-2 focus-visible:ring-primary"
                    maxLength={30}
                  />
                </div>
                {/* 싱가포르 거주 여부 — 필수. 싱가포르 거주자만 받는 서비스라 가입 게이트 역할. */}
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <MapPin className="w-4 h-4" />
                    <span>싱가포르에 거주하고 계신가요? <span className="text-primary">*</span></span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([['yes', '네, 거주 중이에요'], ['no', '아니요']] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => {
                          setResidence(val);
                          // 싱가포르 미거주 → 바로 안내 팝업(제출까지 갈 필요 없이 즉시)
                          if (val === 'no') setShowRegionBlock(true);
                        }}
                        className={`h-12 rounded-xl text-sm font-medium border transition-colors ${
                          residence === val
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-muted/50 text-foreground border-transparent hover:bg-muted'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 가까운 역 — 필수. 거주 중일 때만 노출.
                    책이 지도에 뜨는 자리이자, 실제로 만나서 주고받는 지점이 된다.
                    집 주소는 묻지 않는다 — 역까지만 공개된다. */}
                {residence === 'yes' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span>집에서 가까운 MRT <span className="text-primary">*</span></span>
                    </div>
                    <MrtStationPicker value={station} onChange={setStation} />
                    <p className="text-[11px] text-faint pl-1">
                      내 책이 이 역에 표시돼요. 집 위치는 다른 사람에게 보이지 않아요.
                    </p>
                  </div>
                )}
              </>
            )}

            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <Input
                type="email"
                placeholder="이메일 주소"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-12 h-12 rounded-xl bg-muted/50 border-0 focus-visible:ring-2 focus-visible:ring-primary"
                maxLength={255}
              />
            </div>

            {/* 비밀번호 찾기 화면에서는 비밀번호를 물어볼 이유가 없다 — 잊어버려서 온 사람이다 */}
            {mode !== 'forgot' && (
              <div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input
                    type="password"
                    placeholder="비밀번호"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-12 h-12 rounded-xl bg-muted/50 border-0 focus-visible:ring-2 focus-visible:ring-primary"
                    maxLength={100}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  />
                </div>
                {mode === 'signup' && <PasswordRequirements value={password} />}

                {/* 비밀번호를 잊은 사람은 여기서 막힌다. 출구를 바로 옆에 둔다. */}
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setPassword('');
                    }}
                    className="mt-2 ml-1 text-xs text-muted-foreground hover:text-primary hover:underline"
                  >
                    비밀번호를 잊으셨나요?
                  </button>
                )}
              </div>
            )}

            <Button
              type="submit"
              className="w-full h-12 rounded-xl text-base font-semibold"
              disabled={isLoading}
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : mode === 'signin' ? (
                '로그인'
              ) : mode === 'signup' ? (
                '회원가입'
              ) : (
                '재설정 링크 받기'
              )}
            </Button>
          </form>

          {/* Toggle mode */}
          <div className="mt-6 text-center">
            {mode === 'forgot' ? (
              <button
                onClick={() => setMode('signin')}
                className="text-sm text-primary font-semibold hover:underline"
              >
                로그인으로 돌아가기
              </button>
            ) : (
              <p className="text-muted-foreground text-sm">
                {mode === 'signin' ? '계정이 없으신가요?' : '이미 계정이 있으신가요?'}
                <button
                  onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
                  className="ml-2 text-primary font-semibold hover:underline"
                >
                  {mode === 'signin' ? '회원가입' : '로그인'}
                </button>
              </p>
            )}
          </div>

          {/* Legal links */}
          <div className="mt-4 text-center">
            <p className="text-xs text-muted-foreground">
              서비스 이용 시{' '}
              <Link to="/terms" className="underline hover:text-foreground transition-colors">
                이용약관
              </Link>
              {' '}및{' '}
              <Link to="/privacy" className="underline hover:text-foreground transition-colors">
                개인정보 처리방침
              </Link>
              에 동의하게 됩니다.
            </p>
          </div>
        </div>
        )}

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
                <h3 className="font-display text-xl font-medium text-foreground mb-2">앗, 죄송해요</h3>
                <p className="text-sm text-muted-foreground mb-6">
                  MOA는 아직 <b className="text-foreground">싱가포르</b>에서만 서비스하고 있어요.
                  <br />서비스 지역이 넓어지면 꼭 다시 찾아주세요.
                </p>
                <Button
                  onClick={() => setShowRegionBlock(false)}
                  className="w-full rounded-xl"
                >
                  확인
                </Button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
});

AuthPage.displayName = 'AuthPage';

import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import { authRedirectTo } from '@/lib/authRedirect';
import { isNative } from '@/lib/native';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (
    email: string,
    password: string,
    nickname: string,
    country?: string,
    region?: string,
    /** 집에서 가까운 MRT역 id — 책 위치의 기준 */
    mrtStation?: string,
    /** 역에서 유도한 planning area — 지역 필터용 */
    district?: string
  ) => Promise<{ error: Error | null; needsEmailConfirmation: boolean }>;
  resendConfirmation: (email: string) => Promise<{ error: Error | null }>;
  requestPasswordReset: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  /** 구글 로그인/가입 — 메일 인증 불필요 */
  signInWithGoogle: () => Promise<{ error: Error | null }>;
  signInWithApple: () => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<{ error: Error | null; unavailable?: boolean }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
      }
    );

    // Then get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (
    email: string,
    password: string,
    nickname: string,
    country?: string,
    region?: string,
    mrtStation?: string,
    district?: string
  ) => {
    // Check if nickname is unique (case-insensitive)
    const { data: existingProfile } = await supabase
      .from('profiles')
      .select('id')
      .ilike('nickname', nickname.trim())
      .maybeSingle();

    if (existingProfile) {
      return { error: new Error('이미 존재하는 닉네임입니다.'), needsEmailConfirmation: false };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: authRedirectTo('/auth'),
        // 국가는 가입 직후 profiles를 UPDATE 하는 방식으로는 저장할 수 없다.
        // 이메일 인증이 켜져 있으면 이 시점엔 세션이 없어서 auth.uid()가 null이고,
        // RLS가 그 UPDATE를 조용히 거부한다 → 지역 제한을 걸어두고 국가는 하나도 안 남는다.
        // 메타데이터로 넘겨서 handle_new_user 트리거가 프로필을 만들 때 함께 넣는다.
        data: {
          nickname,
          ...(country ? { country } : {}),
          ...(region ? { region } : {}),
          ...(mrtStation ? { mrt_station: mrtStation } : {}),
          ...(district ? { district } : {}),
        },
      },
    });

    if (error) return { error: error as Error, needsEmailConfirmation: false };

    // 인증 메일을 보내야 하는 설정이면 user는 생기지만 session은 없다.
    // 이걸 성공으로 뭉뚱그리면 "가입됐다"고 안내한 뒤 로그인이 안 되는 상태로 유저를 방치하게 된다.
    return { error: null, needsEmailConfirmation: !!data.user && !data.session };
  };

  /**
   * 비밀번호 재설정 메일 발송.
   *
   * 이 계정이 존재하는지 알려주지 않는다는 점이 중요하다. Supabase도 가입 안 된 이메일에
   * 성공을 반환한다. "그런 계정 없어요"라고 답하면 공격자가 이메일을 하나씩 넣어보며
   * 우리 서비스의 가입자 명단을 만들 수 있다.
   */
  const requestPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: authRedirectTo('/auth/reset'),
    });
    return { error: error as Error | null };
  };

  /** 재설정 링크로 들어온 세션에서 새 비밀번호를 저장한다. */
  const updatePassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    return { error: error as Error | null };
  };

  /** 인증 메일 재발송 — 메일이 안 왔거나 링크가 만료된 사람에게 유일한 출구다. */
  const resendConfirmation = async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: authRedirectTo('/auth') },
    });
    return { error: error as Error | null };
  };

  /**
   * 구글로 로그인/가입.
   *
   * 구글은 **이메일을 이미 확인해 준 상태**로 넘겨주므로 우리 쪽 메일 인증이 필요 없다.
   * 가입과 로그인이 같은 함수다 — 처음이면 계정이 만들어지고, 아니면 그냥 들어온다.
   *
   * ⚠️ 프로필(닉네임 등)은 구글이 주지 않는다. 돌아온 뒤 닉네임이 비어 있으면
   *    프로필 설정으로 보내야 한다 (AuthPage 의 복귀 처리 참고).
   * ⚠️ 네이티브 앱에서는 `capacitor://` 로 돌아올 수 없어 **실제 웹 주소**로 보낸다.
   *    거기서 딥링크로 앱에 다시 들어온다 (authRedirectTo 참고).
   */
  const signInWithGoogle = async () => {
    // 네이티브: 앱 내 브라우저(SFSafariViewController)로 열고, 커스텀 스킴(moabook://auth)으로 돌아온다.
    //   돌아온 딥링크는 initDeepLinks가 받아 exchangeCodeForSession으로 세션을 만든다.
    //   (예전엔 https 리다이렉트라 사파리에 로그인된 채 앱으로 안 돌아왔음)
    if (isNative) {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: 'moabook://auth',
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) return { error: error as Error };
      if (data?.url) {
        const { Browser } = await import('@capacitor/browser');
        await Browser.open({ url: data.url });
      }
      return { error: null };
    }

    // 웹: 기존대로 브라우저 리다이렉트
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: authRedirectTo('/auth'),
        // 계정이 여러 개인 사람이 늘 같은 계정으로 자동 로그인되지 않게 고르는 화면을 띄운다
        queryParams: { prompt: 'select_account' },
      },
    });
    return { error: error as Error | null };
  };

  /**
   * Apple 로그인.
   *
   * 왜 필요한가: App Store 심사 지침 **4.8**. 제3자 로그인(구글)을 제공하는 앱은
   * "이메일 주소를 비공개로 유지할 수 있는" 다른 로그인 수단을 함께 제공해야 한다.
   * 이메일/비밀번호 가입은 실제 주소가 그대로 넘어가므로 그 요건을 못 채운다 →
   * Apple 로그인이 사실상 유일한 합법 경로다.
   *
   * 흐름은 구글과 **완전히 같다**(웹=리다이렉트 / 네이티브=인앱 브라우저 → moabook://auth).
   * Capacitor 8 을 지원하는 네이티브 Apple 로그인 플러그인이 아직 없어 OAuth 웹 흐름을 쓴다.
   * 나중에 네이티브 시트(Face ID)로 올리려면 @capacitor-community/apple-sign-in 의
   * Capacitor 8 대응을 기다렸다가 signInWithIdToken 으로 바꾸면 된다.
   *
   * ⚠️ Apple 은 **최초 인증 때 한 번만** 이름을 준다(재로그인 시에는 안 준다).
   *    그리고 '이메일 가리기'를 고르면 privaterelay.appleid.com 주소가 온다 — 정상이다.
   *    닉네임은 어차피 구글과 마찬가지로 못 받으므로 복귀 후 프로필 설정으로 보낸다.
   * ⚠️ prompt: select_account 같은 구글 전용 파라미터를 넘기지 않는다(Apple 은 무시하거나 에러).
   */
  const signInWithApple = async () => {
    if (isNative) {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'apple',
        options: { redirectTo: 'moabook://auth', skipBrowserRedirect: true },
      });
      if (error) return { error: error as Error };
      if (data?.url) {
        const { Browser } = await import('@capacitor/browser');
        await Browser.open({ url: data.url });
      }
      return { error: null };
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'apple',
      options: { redirectTo: authRedirectTo('/auth') },
    });
    return { error: error as Error | null };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error: error as Error | null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  /**
   * 탈퇴는 Edge Function(delete-account)이 auth.users까지 지워야 완결된다.
   * 함수가 미배포/장애면 유저가 탈퇴할 방법이 아예 없어진다 — PDPA상 삭제권 보장 실패.
   * 그래서 실패를 두 종류로 구분해 반환하고, UI가 대체 경로를 안내하게 한다.
   */
  const deleteAccount = async (): Promise<{ error: Error | null; unavailable?: boolean }> => {
    const session = (await supabase.auth.getSession()).data.session;
    if (!session) return { error: new Error('로그인이 필요합니다') };

    let response: Response;
    try {
      response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/delete-account`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );
    } catch {
      // 네트워크 오류 또는 함수 미배포
      return { error: new Error('탈퇴 처리 서버에 연결할 수 없습니다'), unavailable: true };
    }

    // 함수가 배포되지 않았으면 404/501이 오고 본문이 JSON이 아닐 수 있다.
    let data: { error?: string } = {};
    try {
      data = await response.json();
    } catch {
      if (!response.ok) {
        return { error: new Error('탈퇴 처리 서버에 연결할 수 없습니다'), unavailable: true };
      }
    }

    if (!response.ok || data.error) {
      const unavailable = response.status === 404 || response.status === 501 || response.status >= 502;
      return { error: new Error(data.error || '탈퇴 처리에 실패했습니다'), unavailable };
    }

    await supabase.auth.signOut();
    return { error: null };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        signUp,
        resendConfirmation,
        requestPasswordReset,
        updatePassword,
        signIn,
        signInWithGoogle,
        signInWithApple,
        signOut,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

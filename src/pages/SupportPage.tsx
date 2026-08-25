import { Link } from 'react-router-dom';
import { ChevronLeft, Mail, Flag, UserX, Trash2 } from 'lucide-react';
import { FaqSection } from '@/components/profile/FaqSection';

/** 탈퇴·문의 접수 채널. ProfilePage와 같은 주소를 쓴다. */
const SUPPORT_EMAIL = 'admin@moabook.app';

/**
 * 공개 고객지원 페이지 (`/support`).
 *
 * App Store / Play 심사에 **로그인 없이 열리는 지원 URL**이 필수다.
 * FAQ는 지금까지 프로필 탭 안(로그인 뒤)에만 있었으므로 여기서 같은
 * `FaqSection`을 그대로 재사용한다 — 내용이 두 곳으로 갈라지지 않게 한다.
 *
 * ⚠️ 이 페이지는 **비로그인 상태에서 열린다.** 인증이 필요한 훅이나
 *    데이터를 끌어오는 컴포넌트를 여기에 붙이지 말 것.
 */
export const SupportPage = () => {
  return (
    <div className="min-h-screen bg-background">
      <header className="header-safe sticky top-0 z-10 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="flex items-center gap-3 px-4 h-14 max-w-2xl mx-auto">
          {/* 스토어에서 바로 열리면 히스토리가 없다 → navigate(-1) 대신 홈 링크 */}
          <Link
            to="/"
            aria-label="홈으로"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-muted transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <h1 className="font-display text-lg font-medium">고객 지원</h1>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8 space-y-10">
        <section className="space-y-3">
          <p className="eyebrow">SUPPORT</p>
          <h2 className="font-display text-[26px] font-medium leading-tight tracking-tight">
            무엇을 도와드릴까요
          </h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Moabook은 싱가포르에 사는 이웃끼리 한국 책을 빌려주고 나누는 서비스입니다.
            아래에서 답을 찾지 못하셨다면 언제든 메일로 알려주세요. 보통 하루 안에 답장드립니다.
          </p>

          <a
            href={`mailto:${SUPPORT_EMAIL}`}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Mail className="w-4 h-4" />
            {SUPPORT_EMAIL}
          </a>
        </section>

        {/* 프로필 탭과 같은 FAQ를 그대로 쓴다 */}
        <section className="space-y-3">
          <h2 className="font-semibold text-foreground">자주 묻는 질문</h2>
          <FaqSection showReplayOnboarding={false} />
        </section>

        <section className="space-y-4">
          <h2 className="font-semibold text-foreground">안전과 계정</h2>

          <div className="space-y-3">
            <div className="flex gap-3">
              <Flag className="w-[18px] h-[18px] shrink-0 mt-0.5 text-primary" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <b className="text-foreground font-semibold">부적절한 책·게시물 신고</b>
                <br />
                책 상세를 연 뒤 맨 아래 <b className="text-foreground">신고</b>를 누르세요.
                접수된 신고는 24시간 안에 확인하고, 문제가 있으면 해당 콘텐츠를 숨기거나 삭제합니다.
              </p>
            </div>

            <div className="flex gap-3">
              <UserX className="w-[18px] h-[18px] shrink-0 mt-0.5 text-primary" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <b className="text-foreground font-semibold">사용자 신고·차단</b>
                <br />
                닉네임이나 프로필 사진을 눌러 프로필을 연 뒤 아래쪽{' '}
                <b className="text-foreground">신고</b> / <b className="text-foreground">차단</b>을
                누르세요. 차단하면 그 사람의 책과 메시지가 바로 보이지 않습니다.
                차단 목록은 프로필 탭에서 관리할 수 있습니다.
              </p>
            </div>

            <div className="flex gap-3">
              <Trash2 className="w-[18px] h-[18px] shrink-0 mt-0.5 text-primary" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <b className="text-foreground font-semibold">계정 삭제</b>
                <br />
                프로필 탭 맨 아래 <b className="text-foreground">회원 탈퇴</b>에서 직접 삭제할 수
                있습니다. 탈퇴하면 등록한 책·메시지·위시리스트가 함께 삭제됩니다. 앱에서 처리되지
                않으면{' '}
                <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
                  {SUPPORT_EMAIL}
                </a>
                로 요청해 주세요.
              </p>
            </div>
          </div>
        </section>

        <div className="pt-4 border-t border-border flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <Link to="/terms" className="underline">
            이용약관
          </Link>
          <Link to="/privacy" className="underline">
            개인정보 처리방침
          </Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="underline">
            문의하기
          </a>
        </div>
      </main>
    </div>
  );
};

export default SupportPage;

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Sparkles, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { GenreChips } from '@/components/GenreChips';
import { useFavoriteGenres } from '@/hooks/useFavoriteGenres';
import { useAuth } from '@/hooks/useAuth';
import type { Genre } from '@/lib/genre';

/**
 * 관심 장르를 아직 안 고른 사람(주로 이 기능 전에 가입한 사람)에게 서가 위 한 줄 안내.
 * 고르면 사라지고, ×로 닫으면 이 기기에선 다시 안 뜬다(프로필 편집에서 언제든 고를 수 있다).
 * 시트는 커스텀 오버레이 — Radix 모달 중첩 시 내부 클릭으로 닫히는 문제를 피한다.
 */
export const FavoriteGenrePrompt = () => {
  const { user } = useAuth();
  const { genres, loaded, save } = useFavoriteGenres();
  const key = user ? `moa_genre_prompt_dismissed_${user.id}` : '';
  const [dismissed, setDismissed] = useState(() => !!key && !!localStorage.getItem(key));
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Genre[]>([]);
  const [saving, setSaving] = useState(false);

  if (!user || !loaded || genres.length > 0 || dismissed) return null;

  const submit = async () => {
    if (!picked.length) return;
    setSaving(true);
    const err = await save(picked);
    setSaving(false);
    if (err) { toast.error('저장하지 못했어요. 잠시 후 다시 시도해주세요.'); return; }
    toast.success('관심 장르 책을 맨 윗줄에 모았어요');
    setOpen(false);
  };

  return (
    <>
      <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5">
        <Sparkles className="w-4 h-4 text-primary shrink-0" />
        <button type="button" onClick={() => setOpen(true)} className="flex-1 text-left text-[13px] text-foreground leading-snug">
          관심 장르를 고르면 <b>맨 윗줄</b>에 모아드려요 <span className="text-primary font-semibold">고르기 ›</span>
        </button>
        <button
          type="button"
          aria-label="닫기"
          onClick={() => { localStorage.setItem(key, '1'); setDismissed(true); }}
          className="p-1 text-muted-foreground hover:text-foreground"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {open && createPortal(
        <div data-ptr-ignore className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-hidden />
          <div
            className="relative w-full max-w-md bg-background rounded-t-2xl sm:rounded-2xl p-5"
            style={{ paddingBottom: 'calc(var(--safe-bottom, 0px) + 1.25rem)' }}
          >
            <p className="eyebrow">관심 장르</p>
            <h3 className="font-display text-[20px] text-foreground mt-0.5 mb-1">주로 어떤 책을 읽으세요?</h3>
            <p className="text-[13px] text-muted-foreground mb-4">여러 개 골라도 돼요. 프로필 편집에서 언제든 바꿀 수 있어요.</p>
            <GenreChips value={picked} onChange={setPicked} />
            <Button onClick={submit} disabled={!picked.length || saving} className="w-full h-11 rounded-full mt-5 text-sm font-semibold">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : '저장'}
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};

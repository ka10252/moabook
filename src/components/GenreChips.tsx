import { Check } from 'lucide-react';
import { PICKABLE_GENRES } from '@/hooks/useFavoriteGenres';
import type { Genre } from '@/lib/genre';

/** 관심 장르 여러 개 고르기 — 온보딩·프로필 설정·프로필 편집·서가 안내에서 같은 모양으로 쓴다 */
export const GenreChips = ({
  value,
  onChange,
  className = '',
}: {
  value: Genre[];
  onChange: (next: Genre[]) => void;
  className?: string;
}) => (
  <div className={`flex flex-wrap gap-2 ${className}`}>
    {PICKABLE_GENRES.map((g) => {
      const on = value.includes(g);
      return (
        <button
          key={g}
          type="button"
          aria-pressed={on}
          onClick={() => onChange(on ? value.filter((x) => x !== g) : [...value, g])}
          className={`h-9 px-3.5 rounded-full text-[14px] border transition-colors inline-flex items-center gap-1 ${
            on
              ? 'bg-primary text-primary-foreground border-primary font-semibold'
              : 'bg-card text-foreground border-border hover:bg-muted'
          }`}
        >
          {on && <Check className="w-3.5 h-3.5" />}
          {g}
        </button>
      );
    })}
  </div>
);

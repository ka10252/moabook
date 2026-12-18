/** 서가 칸 위 섹션 라벨 메타 — 장르 칸이면 영문 큰 글씨·색·권수·관심 표시 */
export type ShelfLabelMeta = { count?: number; dot?: string; fav?: boolean; en?: string };

/**
 * 장르 칸 라벨(시안 H, 2026-12-19 확정): 칸 **뒷판**에 영문 장르명을 크고 옅게 깔고 책이 그 앞에 선다.
 * 한글 장르명·권수는 오른쪽 위에 작게. 키 큰 책에 큰 글씨가 일부 가려지는 게 의도다(잡지 같은 겹침).
 * ⚠️ 부모(칸 뒷판)는 `relative overflow-hidden`, 책 자리는 `relative z-[1]` 이어야 한다.
 * meta 가 없으면 예전 라벨(Instrument Serif 이탤릭) 그대로.
 */
export const ShelfLabel = ({ label, meta }: { label: string; meta?: ShelfLabelMeta }) =>
  meta ? (
    <>
      {meta.en && (
        <span
          aria-hidden="true"
          className="absolute left-2 -top-1 font-display italic leading-none whitespace-nowrap pointer-events-none select-none"
          style={{ fontSize: 66, color: meta.dot, opacity: 0.4, letterSpacing: '-0.02em' }}
        >
          {meta.en}
        </span>
      )}
      <div className="relative z-[2] flex items-center justify-end gap-1.5 h-[18px] text-[12.5px] text-[#6f6352] dark:text-[#cbbfa9]">
        <span className="font-semibold">{label}</span>
        {meta.count != null && <span className="tabular-nums opacity-80">· {meta.count}</span>}
        {meta.fav && <span className="text-primary font-semibold">★ 관심</span>}
      </div>
    </>
  ) : (
    <p className="font-display italic text-[17px] text-foreground mb-0.5">{label}</p>
  );

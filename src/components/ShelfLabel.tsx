/** 서가 칸 위 섹션 라벨 메타 — 장르 칸이면 색 점·권수·관심 표시 */
export type ShelfLabelMeta = { count?: number; dot?: string; fav?: boolean };

/**
 * 장르 칸 라벨(시안 A): 색 점 + 장르 이름 + 권수, 관심 장르면 '관심' 표시.
 * meta 가 없으면 예전 라벨(Instrument Serif 이탤릭) 그대로.
 */
export const ShelfLabel = ({ label, meta }: { label: string; meta?: ShelfLabelMeta }) =>
  meta ? (
    <div className="flex items-center gap-2 mb-0.5">
      {meta.dot && <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: meta.dot }} />}
      <span className="text-[15px] font-bold text-foreground tracking-tight">{label}</span>
      {meta.count != null && <span className="text-[13px] text-muted-foreground tabular-nums">{meta.count}</span>}
      {meta.fav && (
        <span className="ml-0.5 text-[11px] font-semibold text-primary border border-primary/40 rounded-full px-1.5 leading-[18px]">
          관심
        </span>
      )}
    </div>
  ) : (
    <p className="font-display italic text-[17px] text-foreground mb-0.5">{label}</p>
  );

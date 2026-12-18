/** 서가 칸 위 섹션 라벨 메타 — 장르 칸이면 권수·관심 표시 */
export type ShelfLabelMeta = { count?: number; dot?: string; fav?: boolean };

/**
 * 장르 칸 라벨: 칸 오른쪽 위에 한글 장르명 · 권수(· ★ 관심)만 작게.
 * (2026-12-19 시안 H의 뒷판 영문 큰 글씨는 사용자 요청으로 뺐다.)
 * meta 가 없으면 예전 라벨(Instrument Serif 이탤릭) 그대로.
 */
export const ShelfLabel = ({ label, meta }: { label: string; meta?: ShelfLabelMeta }) =>
  meta ? (
    <div className="relative z-[2] flex items-center justify-end gap-1.5 h-[18px] text-[12.5px] text-[#6f6352] dark:text-[#cbbfa9]">
      <span className="font-semibold">{label}</span>
      {meta.count != null && <span className="tabular-nums opacity-80">· {meta.count}</span>}
      {meta.fav && <span className="text-primary font-semibold">★ 관심</span>}
    </div>
  ) : (
    <p className="font-display italic text-[17px] text-foreground mb-0.5">{label}</p>
  );

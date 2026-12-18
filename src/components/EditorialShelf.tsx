import { ReactNode } from 'react';
import { ShelfLabel, type ShelfLabelMeta } from '@/components/ShelfLabel';

interface EditorialShelfProps {
  children: ReactNode;
  /** 선반 위 섹션 라벨 (예: "내 서가") — Instrument Serif italic */
  label?: string;
  /** 장르 칸 라벨 메타(색 점·권수·관심) */
  labelMeta?: ShelfLabelMeta;
  /**
   * 책이 서는 자리의 높이(px). 기본 SHELF_BOOK_AREA_H(224).
   * 빈 칸으로 화면을 채울 때만 넘긴다 — 남는 높이를 칸들이 나눠 가져
   * 서가 아래에 빈 배경이 남지 않게 한다.
   */
  bookAreaH?: number;
}

/**
 * 라이트 내추럴 우드 서가의 "한 칸"(시안 F).
 *
 * 모서리·테두리는 이 컴포넌트가 아니라 바깥 서가 프레임(Bookshelf)이 담당한다.
 * 여기서는 뒷판(stage) + 나뭇결 선반(plank)만 그려서, 칸을 여러 개 붙이면
 * 하나의 통짜 책꽂이처럼 이어지게 한다. 라이트/다크 테마 모두 대응.
 */
/**
 * 책이 서는 자리 높이(px). 위 여백 pt-3(12)을 빼면 책 최대 높이 240px.
 * 184(책 160px)였는데 폰에서 책등 글자가 안 읽혀 키웠다(2026-12-17). 사진 책등은 원본 비율을
 * 그대로 쓰므로(잘림·늘림 없음) 두께를 확보하려면 책 자체가 커야 한다 → 위 여백도 줄여 책에 줬다.
 * 바꾸면 spineImage.SHELF_BOOK_PX · BookSpine.SPAN_MAX_PX · Bookshelf.SHELF_ROW_H 도 같이.
 */
export const SHELF_BOOK_AREA_H = 252;

export const EditorialShelf = ({ children, label, labelMeta, bookAreaH = SHELF_BOOK_AREA_H }: EditorialShelfProps) => (
  <div>
    {/* 뒷판 — 옅은 우드 그라데이션 (모서리 없음) */}
    <div className="relative overflow-hidden px-3 pt-2.5 bg-gradient-to-b from-[#EFE3CE] to-[#F6EEDE] dark:from-[#2b2418] dark:to-[#332a1b]">
      {label && <ShelfLabel label={label} meta={labelMeta} />}

      {/* 책이 서는 자리 — 아래 정렬(flex-end)이라 책마다 높이가 달라도 바닥이 맞는다 */}
      <div data-shelf-row className="relative z-[1] flex items-end gap-1.5 pt-3" style={{ height: bookAreaH }}>{children}</div>
    </div>

    {/* 나뭇결 선반 — 칸과 칸을 나누는 가로 판. 아래로 은은한 그림자를 드리운다 */}
    <div
      className="h-[13px] bg-gradient-to-b from-[#E6CFA3] to-[#CBAF84]"
      style={{ boxShadow: '0 6px 9px -6px rgba(120, 95, 55, 0.4)' }}
    />
  </div>
);

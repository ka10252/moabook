import { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { differenceInCalendarDays } from 'date-fns';
import { Book } from '@/types/book';
import { cleanBookTitle } from '@/lib/bookTitle';
import { spineColorFor } from '@/lib/coverColor';
import {
  recordSpineDims, resolveSpine, spinePhotoFor, useSpineDimsVersion, getCoverTone, probeSpine,
  bookThicknessPx, bookHeightRatio, SHELF_BOOK_PX,
} from '@/lib/spineImage';
import { getYes24 } from '@/lib/yes24';

interface BookSpineProps {
  book: Book;
  onClick: () => void;
  isSelected: boolean;
  isLent?: boolean;
  isBorrowed?: boolean;
  borrowerNickname?: string;
  lenderNickname?: string;
  returnDate?: string | null;
  duplicateCount?: number;
}

/**
 * 세로쓰기 제목을 숫자 덩어리 기준으로 쪼갠다.
 *
 * 세로쓰기(vertical-rl)의 기본값은 숫자를 옆으로 눕힌다. 그런데 한 자리 숫자까지 눕히면
 * "현자의 질주 2"의 2만 혼자 누워 어색하다. 반대로 "1984", "82년생"처럼 여러 자리는
 * 세워서 한 글자씩 쌓으면 세로로 길어져 읽기 나쁘다.
 *   → 한 자리 숫자는 세우고(upright), 두 자리 이상은 눕힌다(기본값).
 */
const splitForVertical = (title: string) =>
  (title || '').split(/(\d+)/).filter(Boolean).map((part) => ({
    text: part,
    /** 한 자리 숫자만 세운다 */
    upright: /^\d$/.test(part),
  }));

/** 지금 빌릴 수 없는 책 (남이 이미 빌려간 상태) — 제목은 읽히되 비활성으로 보인다 */
const isUnavailable = (book: Book, isLent: boolean, isBorrowed: boolean) =>
  book.status === 'rented' && !isLent && !isBorrowed;


/**
 * 반납일 라벨.
 * `urgent`는 라벨 계산에만 남아 있고 색에는 쓰지 않는다 —
 * 반납이 임박해도 리본을 빨강으로 바꾸지 않는 것이 디자인 원칙이다(색으로 재촉하지 않는다).
 */
function getDDayLabel(returnDate: string | null | undefined): { label: string } | null {
  if (!returnDate) return null;
  const diff = differenceInCalendarDays(new Date(returnDate), new Date());
  if (diff > 7) return null;
  if (diff < 0) return { label: `D+${Math.abs(diff)}` };
  if (diff === 0) return { label: 'D-day' };
  return { label: `D-${diff}` };
}

/** 리본은 금색(빌려줌↑)/남색(빌림↓) 2종뿐. 상태별 색 분기는 없다. */
const RIBBON = {
  lent: {
    gradient: 'linear-gradient(180deg, #D4A827 0%, #A87010 55%, #7A4E08 100%)',
    chip: 'linear-gradient(135deg, #C68510, #8F5A05)',
    textColor: 'rgba(255,235,180,0.82)',
    arrow: '↑',
  },
  borrowed: {
    gradient: 'linear-gradient(180deg, #7478B8 0%, #484B8C 55%, #313468 100%)',
    chip: 'linear-gradient(135deg, #5658A0, #383A7E)',
    textColor: 'rgba(200,210,255,0.75)',
    arrow: '↓',
  },
};

/**
 * 책마다 높이가 다르다 — 실제 서가처럼 보이는 핵심.
 * 색과 마찬가지로 제목 해시로 결정론적으로 정해, 새로고침해도 같은 책은 같은 높이를 유지한다.
 */
const heightFromTitle = (title: string) => {
  const t = title || '';
  const hash = t.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 11);
  // 제목이 길수록 책등을 높게 → 한 열에 더 많은 글자가 …전에 보인다. + 약간의 해시 변주로 서가 느낌.
  const base = 74 + (hash % 4) * 3;                 // 74~83% 기본 변주
  const lengthBoost = Math.min(Math.max(t.length - 6, 0), 18) * 0.95; // 6자 넘으면 길이만큼 최대 +17%
  return Math.min(100, Math.round(base + lengthBoost));
};

/**
 * 제목 길이 하나가 글자 크기 · 책등 두께 · 책등 높이를 모두 정한다.
 *
 *   제목이 길수록 → 글자가 작아지고 → 책등이 얇아지고 → 길어진다
 *
 * 글자를 줄이면 세로로 더 많이 들어가고, 글자 폭이 줄어드니 책등도 얇아진다.
 * 두께가 제각각이라 서가에 리듬이 생기는 건 덤이다(예전엔 전부 같은 폭이었다).
 *
 * ⚠️ 아래 숫자는 **브라우저에서 실제로 잰 값**이다. 눈대중으로 바꾸면 제목이 다시 잘린다.
 *    확인: `npm run audit:spine` — 글자 영역(clientHeight)과 실제 글자 길이(scrollHeight)를
 *    비교해 잘린 책을 찍어준다.
 *
 * 지난번 계산이 틀렸던 두 가지(다시 밟지 말 것):
 *   1. 100% 책등의 글자 영역을 160×0.92=147 로 어림했다 → 실제는 **145px**
 *   2. **공백을 반각(0.55칸)으로 셌다** → 세로쓰기에서 공백은 0.30칸뿐이다.
 */
const SPAN_MAX_PX = 217;      // heightPct=100 일 때 글자가 들어가는 세로 길이 (책 160px일 때 측정값 145 → 240px로 비례, audit:spine 재확인)
const LINE_RESERVE = 20;      // 위아래 장식 선이 차지하는 몫 — 글자가 선에 닿지 않게
const SAFETY_PX = 3;

/** 글자 하나가 세로로 차지하는 길이. 글자 크기에 비례한다. */
const advanceAt = (ch: string, font: number) => {
  if (ch === ' ') return font * 0.30;
  const code = ch.charCodeAt(0);
  if (code >= 128) return font * 1.02;              // 전각 = font-size + letter-spacing(0.02em)
  if (ch >= '0' && ch <= '9') return font * 0.59;
  if (/[a-zA-Z]/.test(ch)) return font * 0.56;
  return font * 0.32;                                // 문장부호
};

/** 글자 크기와 무관한 '길이 단위'. 1 = 한글 한 글자. */
const unitsOf = (t: string) => [...t].reduce((s, ch) => s + advanceAt(ch, 1), 0);

/**
 * 제목 길이 → 글자 크기. 6자 이하 16px, 16자 이상 12px, 사이는 선형.
 *
 * 예전엔 15→10.5px 였는데 22권 중 6권이 최소 크기에 걸려 **너무 얇은 책이 많아 보였다**
 * (한 칸에 8.4권). 지금은 한 칸에 7.2권이고, 두껍게 해도 잘리는 제목은 거의 안 늘었다 —
 * 글자가 커지면 세로로 덜 들어가지만 책등도 같이 길어져 상쇄되기 때문이다.
 */
const fontFor = (u: number) =>
  u <= 6 ? 16 : u >= 16 ? 12 : Math.round((16 - (u - 6) * 0.4) * 10) / 10;

/** 글자 크기 → 책등 두께. 글자 폭 + 좌우 여백. */
const widthFor = (font: number) => Math.round(font * 1.9 + 12);

export interface SpineMetrics {
  font: number;
  width: number;
  heightPct: number;
  shown: string;
}

/** 이 제목의 책등이 차지할 두께(px). 서가가 한 칸에 몇 권을 넣을지 계산할 때 쓴다. */
export const spineWidthFor = (title: string) => widthFor(fontFor(unitsOf(cleanBookTitle(title || ''))));

/**
 * 서가 배치용 두께. 사진 책등을 이미 잰 책은 그 실제 두께(= 페이지 수에 비례),
 * 아니면 제목 기반 CSS 책등 두께. 호출하는 쪽 useMemo 의존성에 useSpineDimsVersion()을 넣을 것.
 */
export const spineWidthForBook = (book: Pick<Book, 'id' | 'title' | 'cover'>) =>
  spinePhotoFor(book)?.widthPx ?? printedSpineFor(book).width;

const fitTitle = (title: string): SpineMetrics => {
  const t = title || '';
  const u = unitsOf(t);
  const font = fontFor(u);
  const width = widthFor(font);
  const usable = SPAN_MAX_PX - LINE_RESERVE - SAFETY_PX;
  const textPx = u * advanceAt('가', font);

  if (textPx <= usable) {
    const need = Math.ceil(((textPx + LINE_RESERVE) / SPAN_MAX_PX) * 100) + 1;
    return { font, width, heightPct: Math.min(100, Math.max(heightFromTitle(t), need)), shown: t };
  }

  // 가장 긴 책등으로도 안 담기는 제목 — '…' 자리를 남기고 자른다
  let acc = 0, out = '';
  for (const ch of t) {
    const w = advanceAt(ch, font);
    if (acc + w > usable - font) break;
    acc += w; out += ch;
  }
  return { font, width, heightPct: 100, shown: out.trimEnd() + '…' };
};

/** span(px) 안에 들어가게 자른다. 안 들어가면 '…' */
const fitIn = (t: string, font: number, span: number) => {
  if (!t) return '';
  if (unitsOf(t) * font <= span) return t;
  let acc = 0, out = '';
  for (const ch of t) {
    const w = advanceAt(ch, font);
    if (acc + w > span - font) break;
    acc += w; out += ch;
  }
  return out ? out.trimEnd() + '…' : '';
};

export interface PrintedSpine {
  width: number;
  heightPct: number;
  font: number;
  small: number;
  bandPx: number;
  title: string;
  author: string;
  publisher: string;
}

/**
 * 사진 책등이 없는 책 — **인쇄된 책등 흉내(A안)**.
 * 실제 책등은 대개 단색 바탕 + 세로 제목 + 저자 + 아래쪽 출판사 띠다. 그 구조를 따라야
 * 사진 책등 옆에 놓여도 '그림 조각'이 아니라 같은 책장의 책처럼 보인다.
 * 두께·높이는 YES24 치수(사진 책등과 같은 규칙), 없으면 제목 길이로 정하던 예전 값.
 */
export const printedSpineFor = (book: Pick<Book, 'id' | 'title'> & { author?: string | null }): PrintedSpine => {
  const y = getYes24(book.id) ?? null;
  const title = cleanBookTitle(book.title || '');
  const base = fitTitle(title);
  const width = bookThicknessPx(y) ?? base.width;
  const ratio = bookHeightRatio(y);
  const heightPct = ratio ? ratio * 100 : base.heightPct;
  // 글자는 책 두께 안에 들어가야 한다(세로 한 열 ≈ 글자 크기 × 1.25)
  const font = Math.min(base.font, Math.max(9, Math.floor(((width - 3) / 1.25) * 10) / 10));
  const small = Math.max(7.5, Math.min(10, Math.round(font * 0.64 * 10) / 10));
  const heightPx = (SHELF_BOOK_PX * heightPct) / 100;
  const publisher = y?.publisher ?? '';
  const bandPx = Math.round(heightPx * 0.13);
  const body = heightPx - 12 - bandPx - 8; // 위 여백 · 출판사 띠 · 아래 여백
  const author = (book.author ?? '').trim();
  // 제목이 먼저 — 저자는 남는 자리에만
  const shownTitle = fitIn(title, font, body);
  const left = body - unitsOf(shownTitle) * font - 8;
  return {
    width,
    heightPct,
    font,
    small,
    bandPx,
    title: shownTitle,
    author: left > small * 3 ? fitIn(author, small, left) : '',
    // 출판사는 잘린 글자(…)보다 비워두는 게 낫다 — 다 안 들어가면 첫 단어, 그것도 안 되면 띠만
    publisher: [publisher, publisher.split(/[\s(]/)[0]].find((p) => p && unitsOf(p) * small * 0.95 <= bandPx - 4) ?? '',
  };
};

export const BookSpine = ({
  book,
  onClick,
  isSelected,
  isLent = false,
  isBorrowed = false,
  borrowerNickname,
  lenderNickname,
  returnDate,
  duplicateCount,
}: BookSpineProps) => {
  const [isHovered, setIsHovered] = useState(false);
  // ── 사진 책등 (알라딘 spineflip) ──
  // 치수를 아직 모르는 책은 일단 CSS 책등으로 그리고 뒤에서 이미지를 재 본다.
  // 있으면 사진으로 바뀌고(다음부터는 캐시로 바로), 404면 CSS 책등에 머문다.
  useSpineDimsVersion();
  // YES24 책등(1순위) → 알라딘 책등(2순위). 아직 치수를 모르는 후보는 probe 로 잰다.
  const { photo, probe: probeUrl } = resolveSpine(book);
  // 사진 책등이 없으면 **인쇄된 책등(A안)** — 표지 평균색 단색 바탕. 표지가 없거나 색을 못 재면 팔레트 색.
  const coverUrl = !photo && book.cover ? book.cover.replace(/^http:/, 'https:') : null;
  const tone = coverUrl ? getCoverTone(coverUrl) : null;
  const coverStyle = useMemo(() => {
    if (!tone) return null;
    const light = tone.l > 0.62;
    return {
      bg: `rgb(${tone.r},${tone.g},${tone.b})`,
      fg: light ? '#2B2620' : '#F7F1E6',
      band: light ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.13)',
      line: light ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.28)',
    };
  }, [tone]);
  useEffect(() => {
    if (probeUrl) probeSpine(probeUrl);
  }, [probeUrl]);
  // 책등 색은 **표지에서 뽑은 색상(H)** 으로 만든다. 채도·명도는 우리가 정한 사다리에서 —
  // 표지색을 통째로 쓰면 탁한 표지가 탁한 책등이 되고, 밝은 표지에서는 제목이 사라진다.
  const color = useMemo(
    () => spineColorFor(book.title || book.id, book.coverHue),
    [book.title, book.id, book.coverHue],
  );
  // 인쇄된 책등 치수·글자(YES24 정보가 들어오면 다시 계산 — useSpineDimsVersion 으로 다시 그려짐)
  const printed = printedSpineFor(book);
  const { heightPct, width, font } = printed;
  const shownTitle = printed.title;

  const hasBookmark = (isLent && !!borrowerNickname) || (isBorrowed && !!lenderNickname);
  const chipName = isLent ? borrowerNickname : lenderNickname;
  const dday = useMemo(() => getDDayLabel(returnDate), [returnDate]);

  const r = isLent ? RIBBON.lent : RIBBON.borrowed;
  const unavailable = isUnavailable(book, isLent, isBorrowed);
  const titleParts = useMemo(() => splitForVertical(shownTitle), [shownTitle]);

  return (
    <motion.div
      /* 두께는 제목 길이가 정한다 (fitTitle) — 예전엔 flex-1 로 다 같은 폭이었다 */
      className="cursor-pointer shrink-0 flex items-center justify-center relative overflow-hidden" 
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      whileHover={{ y: unavailable ? -2 : -6, transition: { duration: 0.2 } }}
      animate={isSelected ? { y: -10, scale: 1.03 } : { y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      onClick={onClick}
      title={unavailable ? `${book.title} — 대여중` : undefined}
      style={{
        height: `${photo ? photo.heightPct : heightPct}%`,
        width: `${photo ? photo.widthPx : width}px`,
        background: photo ? '#d9d4ca' : coverStyle ? coverStyle.bg : color.bg,
        // 책은 바닥에 붙어 서 있다 — 위쪽만 둥글다
        borderRadius: '2px 2px 0 0',
        // 파스텔 책등에는 짙은 그림자가 때를 탄 것처럼 보인다 — 옅게, 하이라이트는 세게.
        // 사진·인쇄 책등 모두 같은 그림자·음영 — 한 책장의 같은 재질로 보이게
        boxShadow: '0 1px 2px rgba(0,0,0,.18)',
        outline: isLent ? '1px dashed #A89E88' : undefined,
        outlineOffset: isLent ? -2 : undefined,
        // 남이 빌려간 책 = 지금 빌릴 수 없음. 비활성으로 낮춰 보여준다(제목은 계속 읽힌다).
        opacity: unavailable ? 0.45 : 1,
        filter: unavailable ? 'saturate(0.6)' : undefined,
      }}
    >
      {/* ── Ghost in place ────────────────────────────────────────
          빌려준 책은 "자리를 지키되 비어 있음"으로 보인다.
          리본·이름칩은 이 오버레이보다 위(z-5/z-6)라 선명하게 남는다 —
          책은 비었어도 누가 가져갔는지, 돌아올 자리가 어딘지는 또렷해야 한다. */}
      {isLent && (
        <div
          className="absolute inset-0 z-[2] pointer-events-none"
          // 파스텔 책등은 원래 밝아서, 예전 값(0.6)으로 덮으면 책이 통째로 사라진다.
          // '비어 있음'은 알리되 어떤 책이 나갔는지는 읽혀야 한다.
          style={{ background: 'rgba(244, 241, 234, 0.42)' }}
        />
      )}

      {photo ? (
        <>
          {/* 실제 두께가 사진보다 두꺼우면: 뒤에 같은 사진을 흐리게 늘려 좌우를 채우고(책등 색이 이어짐),
              앞에는 원본 비율 그대로의 선명한 사진 — 글씨가 옆으로 늘어나지 않는다 */}
          {photo.widthPx > photo.imageWidthPx + 0.5 && (
            <img
              src={photo.url}
              alt=""
              aria-hidden="true"
              draggable={false}
              decoding="async"
              className="absolute inset-0 w-full h-full select-none"
              style={{ objectFit: 'fill', filter: 'blur(3px) saturate(1.05)', transform: 'scale(1.08)' }}
            />
          )}
          <img
            src={photo.url}
            alt=""
            draggable={false}
            decoding="async"
            title={book.title}
            className="absolute inset-y-0 left-1/2 h-full -translate-x-1/2 select-none"
            style={{ width: `${photo.imageWidthPx}px`, maxWidth: 'none', objectFit: 'fill' }}
            // 캐시엔 있었는데 지금은 못 받는 경우(경로 변경·차단) → CSS 책등으로 돌아간다
            onError={() => recordSpineDims(photo.url, null)}
          />
          {/* 둥근 책등 느낌 — 좌우 가장자리에 옅은 음영 */}
          <span
            aria-hidden="true"
            className="absolute inset-0 z-[1] pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(0,0,0,.22) 0%, rgba(255,255,255,.10) 18%, rgba(255,255,255,0) 45%, rgba(0,0,0,.06) 80%, rgba(0,0,0,.24) 100%)',
            }}
          />
        </>
      ) : (
      <>
      {/* ── 인쇄된 책등(A안): 위 여백 · 세로 제목 · 저자 · 아래 출판사 띠 ───────── */}
      <span
        title={book.title}
        className="absolute inset-0 z-[2] flex flex-col items-center overflow-hidden"
        style={{ paddingTop: 12, color: coverStyle ? coverStyle.fg : color.fg, opacity: isLent ? 0.62 : 1 }}
      >
        <span
          style={{
            fontFamily: "'Noto Sans KR', sans-serif",
            fontSize: `${font}px`,
            fontWeight: 600,
            writingMode: 'vertical-lr',
            whiteSpace: 'nowrap',
            letterSpacing: '0.02em',
            lineHeight: 1.15,
          }}
        >
          {titleParts.map((part, i) =>
            part.upright ? (
              <span key={i} style={{ textOrientation: 'upright' }}>{part.text}</span>
            ) : (
              <span key={i}>{part.text}</span>
            )
          )}
        </span>
        {printed.author && (
          <span
            style={{
              marginTop: 8,
              fontFamily: "'Noto Sans KR', sans-serif",
              fontSize: `${printed.small}px`,
              writingMode: 'vertical-lr',
              whiteSpace: 'nowrap',
              opacity: 0.78,
              lineHeight: 1.1,
            }}
          >
            {printed.author}
          </span>
        )}
        <span className="flex-1" />
        {/* 출판사 띠 — 실제 책등 아래쪽의 로고 자리 */}
        <span
          className="w-full flex justify-center items-start shrink-0"
          style={{
            height: printed.bandPx,
            paddingTop: 3,
            background: coverStyle ? coverStyle.band : 'rgba(0,0,0,.08)',
            borderTop: `1px solid ${coverStyle ? coverStyle.line : 'rgba(0,0,0,.12)'}`,
          }}
        >
          {printed.publisher && (
            <span
              style={{
                fontFamily: "'Noto Sans KR', sans-serif",
                fontSize: `${Math.round(printed.small * 0.95 * 10) / 10}px`,
                fontWeight: 600,
                writingMode: 'vertical-lr',
                whiteSpace: 'nowrap',
                opacity: 0.85,
                lineHeight: 1,
              }}
            >
              {printed.publisher}
            </span>
          )}
        </span>
      </span>
      {/* 사진 책등과 같은 둥근 책등 음영 */}
      <span
        aria-hidden="true"
        className="absolute inset-0 z-[3] pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,.22) 0%, rgba(255,255,255,.10) 18%, rgba(255,255,255,0) 45%, rgba(0,0,0,.06) 80%, rgba(0,0,0,.24) 100%)',
        }}
      />
      </>
      )}

      {/* ── Ribbon bookmark ───────────────────────────────────── */}
      {hasBookmark && (
        <motion.div
          className="absolute top-0 left-1/2 z-[5] pointer-events-none flex items-start justify-center"
          style={{
            x: '-50%',
            width: '64%',
            height: 34,
            background: r.gradient,
            clipPath: 'polygon(0 0, 100% 0, 100% 72%, 50% 100%, 0 72%)',
            boxShadow: '0 4px 9px rgba(0,0,0,0.3)',
            paddingTop: 4,
          }}
          animate={{ y: isHovered ? -3 : 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
        >
          {/* D-day — 색이 아니라 텍스트로만 알린다 */}
          {dday && (
            <span className="text-[9px] font-black leading-none" style={{ color: r.textColor }}>
              {dday.label}
            </span>
          )}
        </motion.div>
      )}

      {/* ── Name chip — 상시 노출 ─────────────────────────────── */}
      {hasBookmark && chipName && (
        <motion.div
          className="absolute left-1/2 z-[6] pointer-events-none flex items-center gap-[3px] rounded-full whitespace-nowrap text-white text-[9px] font-extrabold"
          style={{
            top: -15,
            x: '-50%',
            padding: '2px 6px',
            background: r.chip,
            boxShadow: '0 3px 7px rgba(0,0,0,0.28)',
          }}
          animate={{ scale: isHovered ? 1.08 : 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 26 }}
        >
          <span className="opacity-75">{r.arrow}</span>
          {chipName}
        </motion.div>
      )}

      {/* ── Duplicate count badge ─────────────────────────────── */}
      {(duplicateCount ?? 1) > 1 && !isHovered && (
        <div className="absolute bottom-1 left-1/2 -translate-x-1/2 z-[6] px-1.5 py-0.5 rounded-full text-[11px] font-black leading-none whitespace-nowrap pointer-events-none bg-white/85 text-foreground shadow-sm">
          ×{duplicateCount}
        </div>
      )}
    </motion.div>
  );
};

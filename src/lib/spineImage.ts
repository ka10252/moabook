import { useSyncExternalStore } from 'react';

/**
 * 사진 책등 — 알라딘이 표지 옆에 올려두는 실제 책등 스캔 이미지.
 *
 *   표지:  …/product/1621/17/cover200/8937462842_3.jpg
 *   책등:  …/product/1621/17/spineflip/8937462842_d.jpg
 *
 * ⚠️ 공식 API(TTB)가 아니라 문서화되지 않은 경로다. 책의 절반 정도만 있고(없으면 404),
 *    언제든 막힐 수 있다 → 실패하면 항상 CSS 책등으로 돌아간다(폴백 필수).
 *
 * 이미지의 가로/세로 비율 = 실제 책의 두께/높이 비율이다. 두께는 페이지 수가 정하므로
 * 이 비율을 그대로 쓰면 "두꺼운 책은 두껍게" 보인다(페이지 수를 따로 저장할 필요 없음).
 */

export type SpineDims = { w: number; h: number };

/** 책이 서는 자리 높이(px) — EditorialShelf SHELF_BOOK_AREA_H(224) - pt-6(24). 서가 배치 계산의 기준. */
export const SHELF_BOOK_PX = 200;

/** 이 높이(이미지 px)를 서가 100% 높이로 본다. 알라딘 책등은 대략 650~860px. */
const REF_IMAGE_H = 860;
const MIN_HEIGHT_PCT = 72;
/**
 * 두께 = 실제 두께 비율(w/h) × THICKNESS_PX — **모든 책에 같은 배율**.
 * 실제 비율 그대로(높이 200px 기준)면 얇은 책은 6~13px 라 폰에서 아무것도 안 읽힌다.
 * 그렇다고 범위를 압축하면 두께 차이가 사라진다(미국주식 처음공부 0.102 vs 데이터 문해력 0.065
 * 가 44 vs 36px 로 비슷해 보였다 — 2026-12-17 피드백). 그래서 같은 배율로 키워 **차이 비율을 유지**하고,
 * 너무 얇은 책만 최소 두께로 받친다.
 *   0.065 → 28px,  0.102 → 44px,  0.13 → 56px,  0.05 이하 → 24px(최소)
 */
const THICKNESS_PX = 430;
const MIN_WIDTH_PX = 24;
const MAX_WIDTH_PX = 60;
/** 넓힌 만큼 이미지를 키운다 — 가로로만 늘리면 찌그러지니 이 배율까지는 고르게 키우고(위아래 조금 잘림) 나머지만 가로로 늘린다. */
const MAX_UNIFORM_SCALE = 1.35;

export const spineUrlFrom = (cover?: string | null): string | null => {
  if (!cover || !cover.includes('image.aladin.co.kr/product/')) return null;
  const url = cover
    .replace(/^http:/, 'https:')
    .replace(/\/cover[a-z0-9]*\/([A-Za-z0-9]+)_\d+\.(jpe?g|png|gif)$/i, '/spineflip/$1_d.jpg');
  return url.includes('/spineflip/') ? url : null;
};

/* ── 측정 결과 캐시 (메모리 + localStorage) ─────────────────────────
 * 한 번 잰 책등은 다음 방문부터 처음부터 사진으로 그려지고, 서가 배치도 바로 맞는다.
 * null = 이 책은 책등 이미지가 없다(404) → 다시 요청하지 않는다. */
const STORAGE_KEY = 'moabook.spineDims.v1';
const cache = new Map<string, SpineDims | null>();
let version = 0;
const listeners = new Set<() => void>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 변경 알림은 **모아서 한 번에** 보낸다.
 * 책등·표지 톤이 수십 권 연달아 잡히는데, 매번 알리면 서가가 그때마다 칸을 다시 나누고
 * → 칸 수가 바뀌어 높이 측정 effect가 setState → 또 렌더… 가 겹쳐
 * 데스크톱에서 'Maximum update depth exceeded'로 화면이 죽었다(2026-12-17).
 */
let notifyTimer: ReturnType<typeof setTimeout> | null = null;
const bump = () => {
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    version++;
    listeners.forEach((l) => l());
  }, 150);
};

try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  if (raw) {
    const obj = JSON.parse(raw) as Record<string, [number, number] | 0>;
    for (const [k, v] of Object.entries(obj)) cache.set(k, v ? { w: v[0], h: v[1] } : null);
  }
} catch { /* 깨진 캐시는 무시 */ }

const persist = () => {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const obj: Record<string, [number, number] | 0> = {};
      cache.forEach((v, k) => { obj[k] = v ? [v.w, v.h] : 0; });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch { /* 저장 실패는 치명적이지 않다 */ }
  }, 500);
};

export const recordSpineDims = (url: string, dims: SpineDims | null) => {
  if (cache.has(url) && JSON.stringify(cache.get(url)) === JSON.stringify(dims)) return;
  cache.set(url, dims);
  bump();
  persist();
};

/** undefined = 아직 모름, null = 없음 */
export const getSpineDims = (url: string | null): SpineDims | null | undefined =>
  url ? cache.get(url) : null;

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
/** 책등 치수가 새로 잡힐 때마다 바뀐다 — 서가 배치(useMemo) 의존성에 넣는다. */
export const useSpineDimsVersion = () => useSyncExternalStore(subscribe, () => version, () => version);

export interface SpinePhotoMetrics {
  url: string;
  heightPct: number;
  widthPx: number;
  /** 이미지 높이 배율(≥1) — 1보다 크면 위아래가 조금 잘린다 */
  imgScaleY: number;
}

export const spinePhotoMetrics = (url: string, d: SpineDims): SpinePhotoMetrics => {
  const heightPct = Math.round(Math.min(100, Math.max(MIN_HEIGHT_PCT, (d.h / REF_IMAGE_H) * 100)));
  const heightPx = (SHELF_BOOK_PX * heightPct) / 100;
  const ratio = d.w / d.h;
  const widthPx = Math.round(Math.min(MAX_WIDTH_PX, Math.max(MIN_WIDTH_PX, ratio * THICKNESS_PX)));
  const naturalW = heightPx * ratio;
  const imgScaleY = Math.min(MAX_UNIFORM_SCALE, Math.max(1, widthPx / naturalW));
  return { url, heightPct, widthPx, imgScaleY };
};

/** 사진 책등을 쓸 수 있으면 그 치수, 아니면 null(아직 모르거나 없음). */
export const spinePhotoFor = (cover?: string | null): SpinePhotoMetrics | null => {
  const url = spineUrlFrom(cover);
  const d = getSpineDims(url);
  return url && d ? spinePhotoMetrics(url, d) : null;
};

/* ── 표지 기반 책등 (사진 책등이 없을 때) ───────────────────────────
 * 표지 이미지의 가운데 띠를 책등 배경으로 쓰고, 표지의 평균 톤을 얇게 덮어 제목을 읽히게 한다.
 * 톤은 캔버스로 표지 가운데 세로 띠를 평균 내 얻는다(표지 호스트들은 CORS 허용).
 * 실패(오염된 캔버스 등)하면 null → 중간 톤 스크림 + 크림 글씨로 그린다. */

export type CoverTone = { r: number; g: number; b: number; l: number };

const TONE_KEY = 'moabook.coverTone.v1';
const toneCache = new Map<string, CoverTone | null>();
const toneInflight = new Set<string>();

try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(TONE_KEY) : null;
  if (raw) {
    const obj = JSON.parse(raw) as Record<string, [number, number, number] | 0>;
    for (const [k, v] of Object.entries(obj)) toneCache.set(k, v ? toneOf(v[0], v[1], v[2]) : null);
  }
} catch { /* 무시 */ }

function toneOf(r: number, g: number, b: number): CoverTone {
  // 상대 휘도(sRGB 근사) — 글자색 선택용
  const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return { r, g, b, l };
}

let tonePersistTimer: ReturnType<typeof setTimeout> | null = null;
const persistTone = () => {
  if (tonePersistTimer) return;
  tonePersistTimer = setTimeout(() => {
    tonePersistTimer = null;
    try {
      const obj: Record<string, [number, number, number] | 0> = {};
      toneCache.forEach((v, k) => { obj[k] = v ? [v.r, v.g, v.b] : 0; });
      localStorage.setItem(TONE_KEY, JSON.stringify(obj));
    } catch { /* 무시 */ }
  }, 500);
};

/** undefined = 아직 모름(측정 시작), null = 못 잼 */
export const getCoverTone = (url: string): CoverTone | null | undefined => {
  if (toneCache.has(url)) return toneCache.get(url);
  // CORS 를 허용하지 않는 호스트(구글북스 등)는 캔버스로 못 읽는다 — 콘솔 에러만 남기므로 시도하지 않는다
  if (!/image\.aladin\.co\.kr|covers\.openlibrary\.org|\.supabase\.co\//.test(url)) return null;
  if (!toneInflight.has(url) && typeof document !== 'undefined') {
    toneInflight.add(url);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = (t: CoverTone | null) => {
      toneInflight.delete(url);
      toneCache.set(url, t);
      bump();
      persistTone();
    };
    img.onload = () => {
      try {
        const W = 24, H = 48;
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return done(null);
        // 책등에 보이는 건 표지의 가운데 띠다 — 그 부분만 평균 낸다
        const sx = img.naturalWidth * 0.38, sw = img.naturalWidth * 0.24;
        ctx.drawImage(img, sx, 0, sw, img.naturalHeight, 0, 0, W, H);
        const { data } = ctx.getImageData(0, 0, W, H);
        let r = 0, g = 0, b = 0;
        const n = data.length / 4;
        for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; }
        done(toneOf(Math.round(r / n), Math.round(g / n), Math.round(b / n)));
      } catch { done(null); }
    };
    img.onerror = () => done(null);
    img.src = url;
  }
  return undefined;
};

/* ── 책등 사진 측정 (BookSpine·서가 공용) ── */
const probing = new Set<string>();
/** 아직 모르는 책등 이미지를 재서 캐시에 넣는다. 중복 호출 안전. */
export const probeSpine = (url: string | null) => {
  if (!url || cache.has(url) || probing.has(url) || typeof Image === 'undefined') return;
  probing.add(url);
  const img = new Image();
  img.onload = () => {
    probing.delete(url);
    recordSpineDims(url, img.naturalWidth > 0 && img.naturalHeight > 0
      ? { w: img.naturalWidth, h: img.naturalHeight }
      : null);
  };
  img.onerror = () => { probing.delete(url); recordSpineDims(url, null); };
  img.src = url;
};

/**
 * 🧪 개발 서버 전용 — 책등 사진이 있는 책만 서가에 보여준다(사진 책등 확인용).
 * `npm run dev`에서만 켜지고 배포 빌드에서는 항상 꺼진다.
 * 끄려면 주소 뒤에 `?spineOnly=0`, 다시 켜려면 `?spineOnly=1` (탭을 닫을 때까지 유지).
 */
export const SPINE_PHOTO_ONLY: boolean = (() => {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('spineOnly');
    if (q === '0' || q === '1') sessionStorage.setItem('moa_spine_only', q);
    return (sessionStorage.getItem('moa_spine_only') ?? '1') === '1';
  } catch { return false; }
})();

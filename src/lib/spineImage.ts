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

/** 책이 서는 자리 높이(px) — EditorialShelf bookAreaH(184) - pt-6(24). 서가 배치 계산의 기준. */
export const SHELF_BOOK_PX = 160;

/** 이 높이(이미지 px)를 서가 100% 높이로 본다. 알라딘 책등은 대략 650~860px. */
const REF_IMAGE_H = 860;
const MIN_HEIGHT_PCT = 72;
/** 너무 얇은 책(시집 등)도 손가락으로 누를 수 있게 최소 두께를 둔다. */
const MIN_WIDTH_PX = 14;
const MAX_WIDTH_PX = 60;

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
  version++;
  listeners.forEach((l) => l());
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
}

export const spinePhotoMetrics = (url: string, d: SpineDims): SpinePhotoMetrics => {
  const heightPct = Math.round(Math.min(100, Math.max(MIN_HEIGHT_PCT, (d.h / REF_IMAGE_H) * 100)));
  const heightPx = (SHELF_BOOK_PX * heightPct) / 100;
  const widthPx = Math.round(Math.min(MAX_WIDTH_PX, Math.max(MIN_WIDTH_PX, (heightPx * d.w) / d.h)));
  return { url, heightPct, widthPx };
};

/** 사진 책등을 쓸 수 있으면 그 치수, 아니면 null(아직 모르거나 없음). */
export const spinePhotoFor = (cover?: string | null): SpinePhotoMetrics | null => {
  const url = spineUrlFrom(cover);
  const d = getSpineDims(url);
  return url && d ? spinePhotoMetrics(url, d) : null;
};

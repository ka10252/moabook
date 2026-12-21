import { useSyncExternalStore } from 'react';
import { getYes24, getSpineOverride, yes24SpineUrl, yes24Fallback, useYes24Version } from '@/lib/yes24';

/**
 * 사진 책등 — 1순위 YES24 sideCover(공식 API, 책 id → ISBN 으로 조회), 2순위 알라딘 spineflip.
 * YES24 는 책등이 없는 상품에도 '이미지 준비중'(420×600) 그림을 주므로 **가로/세로 비율**로 걸러낸다
 * (진짜 책등은 폭이 높이의 1/3을 넘지 않는다).
 *
 * 알라딘 책등 — 알라딘이 표지 옆에 올려두는 실제 책등 스캔 이미지.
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

/** 책이 서는 자리 높이(px) — EditorialShelf SHELF_BOOK_AREA_H(252) - pt-3(12). 서가 배치 계산의 기준. */
export const SHELF_BOOK_PX = 240;

/**
 * 사진 책등은 **원본 비율 그대로** 그린다(잘림·가로 늘림 없음 — 늘리면 글씨가 뚱뚱해진다).
 * 모든 책을 같은 배율(SHELF_BOOK_PX / REF_IMAGE_H)로 줄이므로
 *   · 두께 차이 = 실제 두께(페이지 수) 차이 그대로
 *   · 높이 차이 = 실제 판형 차이 그대로(큰 책은 크게)
 * 이미지가 REF_IMAGE_H 보다 크면 서가 높이에 맞춰 같은 비율로 줄인다.
 */
const REF_IMAGE_H = 860;
/** 너무 얇아 누르기 힘든 책만 최소 두께 */
const MIN_WIDTH_PX = 12;
const MIN_HEIGHT_RATIO = 0.75;
/** 이보다 넓으면 책등이 아니라 대체 이미지(YES24 '이미지 준비중' 420×600 등) */
const MAX_SPINE_ASPECT = 0.3;
/** YES24 책등은 모두 1200px 로 맞춰져 있어 픽셀로는 판형 차이를 알 수 없다 → 세로 mm(l)로 높이를 정한다 */
const REF_BOOK_MM = 240;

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
/**
 * 내려받기 실패로 '없음'이 된 책등(=일시 오류일 수 있음) → 실패 시각. 하루가 지나면 다시 잰다.
 * (책등이 아닌 그림이라 걸러낸 '없음'은 영구 — 여기 없음)
 */
const errAt = new Map<string, number>();
const ERROR_TTL_MS = 24 * 3600 * 1000;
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
    const obj = JSON.parse(raw) as Record<string, [number, number] | ['e', number] | 0>;
    const now = Date.now();
    for (const [k, v] of Object.entries(obj)) {
      if (Array.isArray(v) && v[0] === 'e') {
        // 실패 기록 — 하루 안이면 '없음', 지났으면 모르는 것으로(다시 잰다)
        if (now - (v[1] as number) < ERROR_TTL_MS) { cache.set(k, null); errAt.set(k, v[1] as number); }
      } else cache.set(k, v ? { w: v[0] as number, h: v[1] as number } : null);
    }
  }
} catch { /* 깨진 캐시는 무시 */ }

const persist = () => {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const obj: Record<string, [number, number] | ['e', number] | 0> = {};
      cache.forEach((v, k) => {
        const e = errAt.get(k);
        obj[k] = v ? [v.w, v.h] : e ? ['e', e] : 0;
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch { /* 저장 실패는 치명적이지 않다 */ }
  }, 500);
};

/**
 * failed=true: 이미지를 못 받아서 '없음'(네트워크 끊김 등 일시 오류일 수 있음) → 하루만 기억한다.
 * failed 없이 null: 받았지만 책등이 아닌 그림 → 영구.
 */
export const recordSpineDims = (url: string, dims: SpineDims | null, failed = false) => {
  if (dims || !failed) errAt.delete(url);
  else errAt.set(url, Date.now());
  if (cache.has(url) && JSON.stringify(cache.get(url)) === JSON.stringify(dims)) { if (failed) persist(); return; }
  cache.set(url, dims);
  bump();
  persist();
};

/** undefined = 아직 모름, null = 없음 */
export const getSpineDims = (url: string | null): SpineDims | null | undefined =>
  url ? cache.get(url) : null;

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
/** 책등 치수나 YES24 정보가 새로 잡힐 때마다 바뀐다 — 서가 배치(useMemo) 의존성에 넣는다. */
export const useSpineDimsVersion = () => {
  const v = useSyncExternalStore(subscribe, () => version, () => version);
  const y = useYes24Version();
  return v * 100000 + y;
};

export interface SpinePhotoMetrics {
  url: string;
  heightPct: number;
  widthPx: number;
  /** 이미지 원본 비율대로 그렸을 때의 폭. widthPx 가 더 넓으면 남는 좌우는 같은 이미지를 흐리게 늘려 채운다(글씨는 안 늘어남) */
  imageWidthPx: number;
  /**
   * 빈 구간을 뺀 뒤 **남길 구간**(이미지 높이 대비 0~1). null = 빼지 않음(통째로).
   * 남긴 구간을 이어 붙여 책 높이에 맞추므로 그만큼 확대된다 — imageWidthPx·widthPx 에 이미 반영.
   */
  keep: [number, number][] | null;
}

/* ── 빈 구간 빼기 (2026-12-19 사용자 선택) ─────────────────────────
 * 얇은 책등 사진은 글씨가 책 높이에 묶여 있어 폭만 넓혀서는 안 커진다.
 * 제목·그림이 없는 단색 구간(가로로 색이 균일한 줄이 높이의 5% 이상)을 1.5%만 남기고 빼고,
 * 남은 부분을 책 높이에 맞춰 확대한다(상한 1.7배). 꽉 찬 책등은 그대로.
 * 픽셀을 읽어야 해서 CORS 를 허용하는 호스트(YES24·알라딘)만. 결과는 '뺄 구간' 비율로 저장
 * (`moabook.spineCompact.v1`) — 다음 방문부터 바로 확대된 채로 그려진다.
 * 시안 비교: https://claude.ai/artifact/S7JkHwhzpbbB8AUsHMvp6P */
type Cut = [number, number][];
const COMPACT_KEY = 'moabook.spineCompact.v1';
const COMPACT_HOSTS = /^https:\/\/(image\.yes24\.com|image\.aladin\.co\.kr)\//;
const MAX_COMPACT_K = 1.7;
const compactCache = new Map<string, Cut | null>();
/** 내려받기 실패로 못 잰 책등 — 저장하지 않는다(다음 방문에 다시 잰다) */
const compactFailed = new Set<string>();
const compactQueue: string[] = [];
const compactQueued = new Set<string>();
let compactRunning = 0;
let compactPersistTimer: ReturnType<typeof setTimeout> | null = null;

try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(COMPACT_KEY) : null;
  if (raw) for (const [k, v] of Object.entries(JSON.parse(raw) as Record<string, Cut | 0>)) compactCache.set(k, v || null);
} catch { /* 무시 */ }

const persistCompact = () => {
  if (compactPersistTimer) return;
  compactPersistTimer = setTimeout(() => {
    compactPersistTimer = null;
    try {
      const obj: Record<string, Cut | 0> = {};
      compactCache.forEach((v, k) => { if (!compactFailed.has(k)) obj[k] = v ?? 0; });
      localStorage.setItem(COMPACT_KEY, JSON.stringify(obj));
    } catch { /* 무시 */ }
  }, 500);
};

/** 픽셀에서 뺄 구간 찾기 — 가운데 70% 폭의 밝기 표준편차가 작고 윗줄과 색이 같은 줄이 이어지는 곳 */
const findCuts = (d: Uint8ClampedArray, W: number, H: number): Cut => {
  const x0 = Math.floor(W * 0.15), x1 = Math.max(x0 + 1, Math.ceil(W * 0.85));
  const blank: boolean[] = [];
  let prev: number | null = null;
  for (let y = 0; y < H; y++) {
    let sum = 0, sq = 0, n = 0;
    for (let x = x0; x < x1; x++) {
      const o = (y * W + x) * 4;
      const l = 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];
      sum += l; sq += l * l; n++;
    }
    const m = sum / n, sd = Math.sqrt(Math.max(0, sq / n - m * m));
    blank.push(sd < 7 && (prev === null || Math.abs(m - prev) < 4));
    prev = m;
  }
  const gap = Math.round(H * 0.015);
  const runs: [number, number][] = [];
  let st = -1;
  for (let y = 0; y <= H; y++) {
    if (y < H && blank[y]) { if (st < 0) st = y; }
    else if (st >= 0) {
      if (y - st >= H * 0.05 && st > H * 0.03 && y - (st + gap) > 0) runs.push([st + gap, y]);
      st = -1;
    }
  }
  // 상한 — 큰 구간부터 넣고 넘치는 건 뺀다
  runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
  let left = H;
  const chosen: [number, number][] = [];
  for (const r of runs) {
    if (left - (r[1] - r[0]) < H / MAX_COMPACT_K) continue;
    left -= r[1] - r[0];
    chosen.push(r);
  }
  return chosen.sort((a, b) => a[0] - b[0]).map(([a, b]) => [Math.round((a / H) * 1000) / 1000, Math.round((b / H) * 1000) / 1000]);
};

const runCompact = () => {
  while (compactRunning < 3 && compactQueue.length) {
    const url = compactQueue.shift()!;
    compactRunning++;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = (cut: Cut | null) => {
      compactRunning--;
      compactQueued.delete(url);
      compactCache.set(url, cut);
      if (cut?.length) bump();
      persistCompact();
      runCompact();
    };
    img.onload = () => {
      try {
        const H = 400;
        const W = Math.max(4, Math.round((H * img.naturalWidth) / img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) return done(null);
        ctx.drawImage(img, 0, 0, W, H);
        const cut = findCuts(ctx.getImageData(0, 0, W, H).data, W, H);
        done(cut.length ? cut : null);
      } catch { done(null); }
    };
    img.onerror = () => { compactFailed.add(url); done(null); };
    img.src = url;
  }
};

/** 사진 책등의 빈 구간을 (아직 안 쟀으면) 재기 시작한다. 중복 호출 안전. */
export const analyzeSpine = (url?: string | null) => {
  if (!url || compactCache.has(url) || compactQueued.has(url) || typeof Image === 'undefined') return;
  if (!COMPACT_HOSTS.test(url)) { compactCache.set(url, null); return; }
  compactQueued.add(url);
  compactQueue.push(url);
  setTimeout(runCompact, 0);
};

/** 뺄 구간 → 남길 구간 */
const keepOf = (cut: Cut): [number, number][] => {
  const keep: [number, number][] = [];
  let y = 0;
  for (const [a, b] of cut) { if (a > y) keep.push([y, a]); y = b; }
  if (y < 1) keep.push([y, 1]);
  return keep;
};

/** 실제 두께(mm) 판단에 쓰는 YES24 값 */
export type BookSize = { l?: number | null; h?: number | null; pages?: number | null };

/**
 * 실제 책 두께(mm) — **YES24 가 지정한 두께(height) 그대로**. 없을 때만 쪽수로 추정(쪽당 0.06mm + 표지 2mm).
 */
export const bookThicknessMm = (s?: BookSize | null): number | null => {
  if (!s) return null;
  if (s.h && s.h > 0) return s.h;
  return s.pages && s.pages > 0 ? s.pages * 0.06 + 2 : null;
};

/** 책 높이 비율(서가 칸 대비) — YES24 판형 세로 mm 가 있으면 그걸로. 없으면 null */
export const bookHeightRatio = (s?: BookSize | null): number | null =>
  s?.l ? Math.min(1, Math.max(MIN_HEIGHT_RATIO, s.l / REF_BOOK_MM)) : null;

/** YES24 치수로 계산한 책 두께(px). 치수가 없으면 null */
export const bookThicknessPx = (s?: BookSize | null): number | null => {
  const t = bookThicknessMm(s);
  const r = bookHeightRatio(s);
  if (!t || !r || !s?.l) return null;
  return Math.max(MIN_WIDTH_PX, Math.round(((SHELF_BOOK_PX * r * t) / s.l) * 10) / 10);
};

export const spinePhotoMetrics = (url: string, d: SpineDims, size?: BookSize | null): SpinePhotoMetrics => {
  const bookMm = size?.l ?? null;
  // 알라딘 책등은 대개 650~860px 이지만 가끔 150px 짜리 저해상도가 섞인다(예: 고백록 15×150).
  // 픽셀 크기만 믿으면 그런 책이 장난감처럼 작아지므로 높이는 75%~100% 사이로 둔다(비율은 그대로).
  // YES24 는 판형 세로(mm)를 알려주므로 그걸로 높이를 정한다(이미지는 모두 1200px).
  const ratio = bookMm ? bookMm / REF_BOOK_MM : d.h / REF_IMAGE_H;
  const heightPx = SHELF_BOOK_PX * Math.min(1, Math.max(MIN_HEIGHT_RATIO, ratio));
  // 빈 구간을 뺐으면 남은 부분을 책 높이에 맞춰 확대 → 폭도 같은 배율로 넓어진다
  const cut = compactCache.get(url) ?? null;
  const keep = cut?.length ? keepOf(cut) : null;
  const k = keep ? 1 / keep.reduce((t, [a, b]) => t + b - a, 0) : 1;
  const imageWidthPx = Math.round(((heightPx * d.w * k) / d.h) * 10) / 10;
  // 두께는 YES24 가 지정한 치수 비율(두께/세로)로. 책등 사진은 실제보다 평균 1.26배 얇게 잘려 있다.
  // 이미지보다 얇게 줄이지는 않는다(사진이 잘리면 안 되므로).
  const t = bookThicknessMm(size);
  const apiWidthPx = t && bookMm ? ((heightPx * t) / bookMm) * k : 0;
  const widthPx = Math.max(MIN_WIDTH_PX, imageWidthPx, Math.round(apiWidthPx * 10) / 10);
  return { url, heightPct: (heightPx / SHELF_BOOK_PX) * 100, widthPx, imageWidthPx, keep };
};

export type SpineBook = { id?: string | null; cover?: string | null };

/**
 * 이 책의 사진 책등 결정 — YES24 → 알라딘 순으로 첫 번째 '실제 책등'.
 *   photo: 지금 그릴 수 있는 사진 책등(없으면 null → 표지/팔레트 책등)
 *   probe: 아직 치수를 모르는 후보 URL — 호출 쪽이 probeSpine 으로 재야 한다
 *   pending: 아직 확인 중(YES24 정보를 받는 중이거나 책등 후보를 재는 중) → 호출 쪽은 표지 없는 단색으로 그린다.
 *            확인 전에 E안을 그리면 사진이 있을 책까지 표지를 받아 회선을 잡아먹는다(2026-12-22).
 */
export const resolveSpine = (book: SpineBook): { photo: SpinePhotoMetrics | null; probe: string | null; pending: boolean } => {
  const y = getYes24(book.id);
  if (y === undefined) return { photo: null, probe: null, pending: true };
  const cands: [string, BookSize | null][] = [];
  // YES24 `/XL` 후보 뒤에는 같은 책등의 `/L`을 붙인다 — `/XL`이 막혀도 사진 책등이 유지되게
  const push = (url: string, size: BookSize | null) => {
    cands.push([url, size]);
    const fb = yes24Fallback(url);
    if (fb) cands.push([fb, size]);
  };
  // 책등 이미지 지정(다른 판본 책등·보존한 알라딘 책등)이 있으면 맨 앞 — 두께는 등록 판본 치수로
  const sUrl = getSpineOverride(book.id);
  if (sUrl) push(sUrl, y ?? null);
  const yUrl = yes24SpineUrl(y);
  if (yUrl) push(yUrl, y ?? null);
  const aUrl = spineUrlFrom(book.cover);
  if (aUrl) cands.push([aUrl, null]);
  for (const [url, size] of cands) {
    const d = getSpineDims(url);
    if (d === undefined) return { photo: null, probe: url, pending: true };
    // 알라딘 책등도 YES24 치수가 있으면 그 두께를 쓴다
    if (d) return { photo: spinePhotoMetrics(url, d, size ?? y), probe: null, pending: false };
  }
  return { photo: null, probe: null, pending: false };
};

/** 사진 책등을 쓸 수 있으면 그 치수, 아니면 null(아직 모르거나 없음). */
export const spinePhotoFor = (book: SpineBook): SpinePhotoMetrics | null => resolveSpine(book).photo;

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
  if (!/image\.aladin\.co\.kr|image\.yes24\.com|covers\.openlibrary\.org|\.supabase\.co\//.test(url)) return null;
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
    // YES24 `/XL`이 안 되면 `/L`로 한 번 더(색은 같은 이미지라 결과도 같다)
    const fb = yes24Fallback(url);
    img.onerror = () => {
      if (fb && img.src !== fb) img.src = fb;
      else done(null);
    };
    img.src = url;
  }
  return undefined;
};

/* ── 책등 사진 측정 (BookSpine·서가 공용) ── */
const probing = new Set<string>();
/**
 * 아직 모르는 책등 이미지를 재서 캐시에 넣는다. 중복 호출 안전.
 * 못 받으면 2초 뒤 한 번 더 — 그래도 안 되면 '없음'을 하루만 기억한다(일시 오류로 영영 E안에 머물지 않게).
 */
export const probeSpine = (url: string | null, retry = true) => {
  if (!url || cache.has(url) || (retry && probing.has(url)) || typeof Image === 'undefined') return;
  probing.add(url);
  const img = new Image();
  img.onload = () => {
    probing.delete(url);
    const ok = img.naturalWidth > 0 && img.naturalHeight > 0
      && img.naturalWidth / img.naturalHeight <= MAX_SPINE_ASPECT;
    recordSpineDims(url, ok ? { w: img.naturalWidth, h: img.naturalHeight } : null);
  };
  img.onerror = () => {
    if (retry) { setTimeout(() => probeSpine(url, false), 2000); return; }
    probing.delete(url);
    recordSpineDims(url, null, true);
  };
  img.src = url;
};

/**
 * 🧪 개발 서버 전용 — 책등 사진이 있는 책만 서가에 보여준다(사진 책등 확인용).
 * `npm run dev`에서만 켜지고 배포 빌드에서는 항상 꺼진다.
 * 기본은 꺼짐(전체 책). 사진 책등만 보려면 주소 뒤에 `?spineOnly=1`, 끄려면 `?spineOnly=0` (탭을 닫을 때까지 유지).
 */
export const SPINE_PHOTO_ONLY: boolean = (() => {
  if (!import.meta.env.DEV || typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('spineOnly');
    if (q === '0' || q === '1') sessionStorage.setItem('moa_spine_only', q);
    return sessionStorage.getItem('moa_spine_only') === '1';
  } catch { return false; }
})();

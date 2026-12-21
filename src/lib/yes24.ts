import { useSyncExternalStore } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * YES24 카탈로그 정보(표지·책등·상품 링크) — 책 id 로 조회한다.
 *
 * 약관상 YES24 상품 정보·이미지를 우리 DB에 쌓을 수 없어서 books 에는 ISBN13/상품번호만 두고,
 * 그리는 순간 Edge Function `yes24-books`(action: books)가 그 번호로 다시 조회한다.
 * 앱은 ISBN 컬럼을 몰라도 된다 — 서버가 books 에서 읽는다(마이그레이션 전엔 빈 결과).
 *
 * 성능: 여러 컴포넌트의 요청을 40ms 모아 60개씩 **순서대로** 보낸다(초당 한도 보호).
 * 결과는 localStorage 에 3일 일시 캐시(약관 허용 범위의 성능용 캐시).
 */

export interface Yes24Info {
  itemId: number;
  isbn13: string | null;
  title: string;
  publisher: string | null;
  cover: string | null;
  spine: string | null;
  link: string | null;
  pages: number | null;
  /** 판형 mm — w 가로 · l 세로 · h 두께(대개 20으로 뭉뚱그려져 있어 쓰지 않는다) */
  w: number | null;
  l: number | null;
  h: number | null;
}

const STORAGE_KEY = 'moabook.yes24.v4'; // v2: publisher 추가 · v3: 책등 지정(s) · v4: SQL 전에 저장된 '지정 없음' 버리기
const TTL_MS = 3 * 24 * 3600 * 1000;
/** 카탈로그 연결이 없던 책은 짧게만 기억한다 — 나중에 연결되면 곧 반영되게 */
const NULL_TTL_MS = 6 * 3600 * 1000;
/** 이보다 오래된 캐시는 그대로 쓰되 세션마다 한 번 뒤에서 다시 받는다 — 책등 지정·연결 변경이 3일씩 늦지 않게 */
const REVALIDATE_MS = 30 * 60 * 1000;

/** v = YES24 정보, s = 책등 이미지 지정(books.spine_url — 다른 판본·보존한 알라딘 책등) */
type Entry = { v: Yes24Info | null; s?: string | null; t: number };
const cache = new Map<string, Entry>();
const inflight = new Set<string>();
const queue = new Set<string>();
/** 이번 세션에서 못 받은 책 — 다시 요청하지 않고 '없음'으로 본다(저장하지 않음) */
const sessionMiss = new Set<string>();
/** 이번 세션에서 이미 다시 받은 책 */
const revalidated = new Set<string>();
/** 조회 실패 횟수 — 일시 오류면 몇 초 뒤 다시 묻는다(2026-12-22: 한 번 실패로 세션 내내 E안에 머물던 문제) */
const attempts = new Map<string, number>();
const MAX_RETRY = 2;
const retryLater = (id: string) => {
  const n = (attempts.get(id) ?? 0) + 1;
  attempts.set(id, n);
  if (n > MAX_RETRY) { sessionMiss.add(id); return; }
  setTimeout(() => request(id), 3000 * n);
};
let version = 0;
const listeners = new Set<() => void>();
let notifyTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  if (raw) {
    const obj = JSON.parse(raw) as Record<string, Entry>;
    const now = Date.now();
    for (const [k, e] of Object.entries(obj)) {
      if (e && now - e.t < (e.v || e.s ? TTL_MS : NULL_TTL_MS)) cache.set(k, e);
    }
  }
} catch { /* 깨진 캐시는 무시 */ }

// 서가 재배치가 연달아 일어나지 않게 알림은 모아서(spineImage 의 bump 와 같은 이유)
const bump = () => {
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    version++;
    listeners.forEach((l) => l());
  }, 150);
};

const persist = () => {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(cache)));
    } catch { /* 저장 실패는 치명적이지 않다 */ }
  }, 500);
};

const flush = async () => {
  flushTimer = null;
  const ids = [...queue];
  queue.clear();
  ids.forEach((id) => inflight.add(id));
  for (let i = 0; i < ids.length; i += 60) {
    const chunk = ids.slice(i, i + 60);
    try {
      const { data, error } = await supabase.functions.invoke('yes24-books', {
        body: { action: 'books', bookIds: chunk },
      });
      if (error) throw error;
      const items = (data?.items ?? {}) as Record<string, Yes24Info | null>;
      const spines = (data?.spines ?? {}) as Record<string, string>;
      const now = Date.now();
      for (const [id, v] of Object.entries(items)) cache.set(id, { v, s: spines[id] ?? null, t: now });
      // 응답에 없는 책(일시 실패·마이그레이션 전)은 저장하지 않는다 — 다음 방문에 다시 묻는다.
      // 몇 초 뒤 다시 묻고, 그래도 안 되면 이번 세션에선 '없음'
      for (const id of chunk) if (!(id in items)) retryLater(id);
    } catch {
      chunk.forEach((id) => retryLater(id));
    } finally {
      chunk.forEach((id) => inflight.delete(id));
    }
    bump();
  }
  persist();
};
/** 캐시가 오래됐으면 세션당 한 번 뒤에서 다시 받는다(화면은 캐시로 바로 그린다) */
const maybeRevalidate = (bookId: string, t: number) => {
  if (revalidated.has(bookId) || Date.now() - t < REVALIDATE_MS || typeof window === 'undefined') return;
  revalidated.add(bookId);
  request(bookId);
};

const request = (bookId: string) => {
  if (inflight.has(bookId) || queue.has(bookId) || sessionMiss.has(bookId)) return;
  queue.add(bookId);
  if (!flushTimer) flushTimer = setTimeout(flush, 40);
};

/**
 * undefined = 아직 모름(조회 시작함), null = YES24 연결 없음.
 * 렌더 중에 불러도 된다 — 네트워크 요청은 타이머로 미뤄서 보낸다.
 */
export const getYes24 = (bookId?: string | null): Yes24Info | null | undefined => {
  if (!bookId) return null;
  const hit = cache.get(bookId);
  if (hit) { maybeRevalidate(bookId, hit.t); return hit.v; }
  if (sessionMiss.has(bookId)) return null;
  if (typeof window !== 'undefined') request(bookId);
  return undefined;
};

/**
 * 책등 이미지 지정(books.spine_url). undefined = 아직 모름, null = 지정 없음.
 * 등록 판본에 책등 사진이 없을 때 같은 책 다른 판본의 책등, 또는 표지를 YES24 로 바꾸며 보존한 알라딘 책등.
 */
export const getSpineOverride = (bookId?: string | null): string | null | undefined => {
  if (!bookId) return null;
  const hit = cache.get(bookId);
  if (hit) { maybeRevalidate(bookId, hit.t); return hit.s ?? null; }
  if (sessionMiss.has(bookId)) return null;
  if (typeof window !== 'undefined') request(bookId);
  return undefined;
};

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
/** YES24 정보가 새로 들어올 때마다 바뀐다 — 서가 배치(useMemo) 의존성에 넣는다. */
export const useYes24Version = () => useSyncExternalStore(subscribe, () => version, () => version);

/** 책 하나의 YES24 정보를 구독한다. */
export const useYes24 = (bookId?: string | null) => {
  useYes24Version();
  return getYes24(bookId);
};

/** YES24 책등은 /L(400px)이 흐리다 — 같은 이미지의 /XL(1200px)을 쓴다. */
export const yes24SpineUrl = (info?: Yes24Info | null): string | null =>
  info?.spine ? info.spine.replace(/\/L$/, '/XL') : null;

/**
 * YES24 `/XL`(1200px)은 문서에 없는 주소다 — 막히거나 바뀌면 공식 `/L`(400px)로 다시 받는다.
 * YES24 `/XL` 주소면 같은 이미지의 `/L` 주소, 아니면 null. (표지 `goods/{id}/XL`·책등 `goods/{id}/SIDE/XL` 둘 다)
 */
export const yes24Fallback = (url?: string | null): string | null =>
  url && /^https?:\/\/image\.yes24\.com\/goods\/\d+(\/SIDE)?\/XL$/.test(url) ? url.replace(/\/XL$/, '/L') : null;

/**
 * 작은 표지 — 미니 표지 책등(E안)의 표지 조각·표지 색 측정용.
 * YES24 `/XL`(1200px, 평균 116KB)을 95권 받으면 15MB라 휴대폰에서 책등 사진 로딩이 밀렸다(2026-12-22).
 * 조각은 작게 보이므로 `/L`(400px, 평균 19KB)로 충분하다. YES24 가 아니면 그대로.
 */
export const smallCoverUrl = (url?: string | null): string | null => {
  if (!url) return null;
  const u = url.replace(/^http:/, 'https:');
  return /^https:\/\/image\.yes24\.com\/goods\/\d+\/XL$/.test(u) ? u.replace(/\/XL$/, '/L') : u;
};

/** 상품 링크(약관상 출처 표기와 함께 필수). API 가 링크를 안 주면 상품번호로 만든다. */
export const yes24Link = (info?: Yes24Info | null): string | null =>
  info ? info.link || `https://www.yes24.com/product/goods/${info.itemId}` : null;

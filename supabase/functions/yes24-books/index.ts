import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

/**
 * YES24 Open API 프록시 (알라딘 OpenAPI 2026-10-30 종료 대체).
 *
 * - 키는 Edge Function Secret `YES24_API_KEY` 에만 둔다(약관: 브라우저·앱에 키 노출 금지).
 * - 약관상 상품 정보·이미지를 자체 DB로 쌓으면 안 된다 → 책에는 ISBN13/itemId 만 저장하고
 *   표지·책등 URL은 화면에 그릴 때 여기서 다시 받는다. 성능을 위한 **일시 캐시**(7일)만 둔다.
 * - Basic 키: 하루 20,000회 · 초당 10회. 여러 권 조회 API가 없어 한 권씩 부른다(동시 4개).
 *
 * POST { action: 'search', query, foreign? }        → { results: BookSearchResult[] }
 * POST { action: 'lookup', isbns?: string[], itemIds?: number[] } → { items: { [key]: Info | null } }
 * POST { action: 'books', bookIds: string[] }      → { items: { [bookId]: Info | null }, spines: { [bookId]: url } }  (앱 서가용)
 *   spines = books.spine_url(책등 이미지 지정 — 다른 판본 책등·보존한 알라딘 책등). 있으면 앱이 최우선으로 쓴다.
 */
const API_KEY = Deno.env.get("YES24_API_KEY");
const BASE = "https://apis.yes24.com/v1/goods";
const CACHE_TTL_MS = 7 * 24 * 3600 * 1000;
const MAX_LOOKUP = 60;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

interface Yes24Item {
  itemId: number;
  title: string;
  subTitle?: string | null;
  author: string;
  publisher?: string;
  isbn13?: string;
  publishDate?: string;
  goodsType?: string;
  goodsSortNm?: string;
  cover?: string;
  sideCover?: string;
  link?: string;
  pages?: number | null;
  width?: number | null;
  length?: number | null;
  height?: number | null;
  itemFormat?: string | null;
  contentDetail?: { bookIntroduction?: string | null; bookSummary?: string | null } | null;
}

/** 화면에 필요한 것만. 출처 링크(link)는 약관상 필수 표기라 항상 함께 준다. */
export interface Info {
  itemId: number;
  isbn13: string | null;
  title: string;
  publisher: string | null;
  cover: string | null;
  spine: string | null;
  link: string | null;
  pages: number | null;
  /** 판형 mm — width(가로) · length(세로) · height(두께). 없으면 null */
  w: number | null;
  l: number | null;
  h: number | null;
}

const https = (u?: string | null) => (u ? u.replace(/^http:/, "https:") : null);

const toInfo = (it: Yes24Item): Info => ({
  itemId: it.itemId,
  isbn13: it.isbn13 || null,
  title: it.title,
  publisher: it.publisher || null,
  cover: https(it.cover),
  spine: https(it.sideCover),
  link: https(it.link),
  pages: it.pages ?? null,
  w: it.width ?? null,
  l: it.length ?? null,
  h: it.height ?? null,
});

const stripHtml = (s?: string | null) =>
  s ? s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/\n{3,}/g, "\n\n").trim() : null;

async function call(path: string, params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${BASE}/${path}?${qs}`, { headers: { "X-Api-Key": API_KEY!, Accept: "application/json" } });
  const text = await res.text();
  let body: { success?: boolean; errorCode?: string | null; message?: string; data?: { items?: Yes24Item[] } | null };
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, status: res.status, code: "NON_JSON", items: [] as Yes24Item[] };
  }
  // SEARCH_001 / GOODS_00x(404) = 결과 없음 — 오류가 아니라 빈 결과
  if (!body.success) return { ok: res.status === 404, status: res.status, code: body.errorCode ?? "UNKNOWN", items: [] as Yes24Item[] };
  return { ok: true, status: res.status, code: null, items: body.data?.items ?? [] };
}

const admin = () => {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 캐시 → YES24 itemDetail. 초당 10회 한도라 4개씩, 한 묶음에 최소 500ms(≈8회/초). */
async function lookupKeys(keys: string[]) {
  const uniq = [...new Set(keys)].slice(0, MAX_LOOKUP);
  const out: Record<string, Info | null> = {};
  const db = admin();

  if (db && uniq.length) {
    const { data } = await db.from("yes24_cache").select("key, info, fetched_at").in("key", uniq);
    const now = Date.now();
    for (const row of data ?? []) {
      const info = row.info as Info | null;
      // publisher 가 없는 옛 형식 캐시(2026-12-19 이전)는 다시 받는다
      const fresh = now - new Date(row.fetched_at as string).getTime() < CACHE_TTL_MS;
      if (fresh && (info === null || "publisher" in info)) out[row.key as string] = info;
    }
  }

  const todo = uniq.filter((k) => !(k in out));
  const fresh: { key: string; info: Info | null; fetched_at: string }[] = [];
  let failed = 0;
  const one = async (k: string, retry = true): Promise<void> => {
    const byId = k.startsWith("id:");
    const r = await call("itemDetail", { searchType: byId ? "ItemId" : "ISBN13", query: byId ? k.slice(3) : k, detail: "Y" });
    if (r.status === 429 && retry) { await sleep(1100); return one(k, false); }
    if (!r.ok) { failed++; return; } // 일시 오류는 캐시하지 않는다
    const info = r.items[0] ? toInfo(r.items[0]) : null;
    out[k] = info;
    fresh.push({ key: k, info, fetched_at: new Date().toISOString() });
  };
  for (let i = 0; i < todo.length; i += 4) {
    const t0 = Date.now();
    await Promise.all(todo.slice(i, i + 4).map((k) => one(k)));
    const spent = Date.now() - t0;
    if (i + 4 < todo.length && spent < 500) await sleep(500 - spent);
  }
  if (db && fresh.length) {
    const { error } = await db.from("yes24_cache").upsert(fresh, { onConflict: "key" });
    if (error) console.error("yes24_cache upsert failed", error.message);
  }
  return { out, failed };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!API_KEY) {
    console.error("YES24_API_KEY is not set");
    return json({ error: "not_configured", results: [], items: {} }, 500);
  }

  let body: { action?: string; query?: string; foreign?: boolean; isbns?: string[]; itemIds?: number[]; bookIds?: string[] };
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }

  /* ── 검색 ── */
  if ((body.action ?? "search") === "search") {
    const query = (body.query ?? "").toString().trim();
    // 예열용 빈 질의 — API를 부르지 않는다(한도 보호)
    if (query.length < 2) return json({ results: [] });
    const r = await call("itemList", {
      query: query.slice(0, 100),
      category: body.foreign ? "FOREIGN" : "BOOK",
      pageSize: "10",
      page: "1",
      detail: "Y",
    });
    if (!r.ok) {
      console.error("yes24 search error", r.status, r.code);
      return json({ error: "yes24_error", code: r.code, results: [] }, 502);
    }
    const results = r.items.map((it) => ({
      key: `yes24:${it.itemId}`,
      title: [it.title, it.subTitle].filter(Boolean).join(" - "),
      // "헤르만 헤세 저/전영애 역" → "헤르만 헤세" (첫 저자, 역할 표기 제거)
      author: (it.author ?? "").split(/[\/,·]/)[0].replace(/\s+(저|글|지음|역|옮김|편|엮음|그림|글그림|편저|공저)\s*$/, "").trim() || "저자 미상",
      cover: https(it.cover),
      description: stripHtml(it.contentDetail?.bookIntroduction) || stripHtml(it.contentDetail?.bookSummary),
      firstPublishYear: it.publishDate ? parseInt(it.publishDate.slice(0, 4)) || undefined : undefined,
      isbn: it.isbn13 || undefined,
      publisher: it.publisher || undefined,
      // YES24 응답엔 분류 경로가 없다. goodsSortNm(예: 국내도서)만 근거로 넘긴다.
      categoryName: it.goodsSortNm || it.goodsType || undefined,
      yes24: toInfo(it),
    }));
    return json({ results });
  }

  /* ── ISBN/itemId 로 표지·책등·링크 조회 (캐시 우선) ── */
  if (body.action === "lookup") {
    const keys = [
      ...(body.isbns ?? []).map(String).filter((s) => /^\d{13}$/.test(s)),
      ...(body.itemIds ?? []).map(String).filter((s) => /^\d{1,12}$/.test(s)).map((s) => `id:${s}`),
    ];
    const { out, failed } = await lookupKeys(keys);
    return json({ items: out, failed });
  }

  /* ── 책 id 로 조회 — 앱은 ISBN 컬럼을 몰라도 된다(서버가 books 에서 읽는다) ── */
  if (body.action === "books") {
    const ids = [...new Set((body.bookIds ?? []).map(String).filter((s) => /^[0-9a-f-]{36}$/i.test(s)))].slice(0, MAX_LOOKUP);
    const db = admin();
    if (!db || !ids.length) return json({ items: {} });
    type Row = { id: string; isbn13: string | null; yes24_item_id: number | null; spine_url?: string | null };
    let { data, error } = await db.from("books").select("id, isbn13, yes24_item_id, spine_url").in("id", ids) as { data: Row[] | null; error: { message: string } | null };
    // spine_url 마이그레이션 전이면 그 컬럼 없이 다시
    if (error) ({ data, error } = await db.from("books").select("id, isbn13, yes24_item_id").in("id", ids) as { data: Row[] | null; error: { message: string } | null });
    // 마이그레이션 전(컬럼 없음)이면 조용히 빈 결과 — 앱은 알라딘 책등으로 그린다
    if (error) {
      console.error("books lookup failed", error.message);
      return json({ items: {} });
    }
    const keyOf = new Map<string, string>();
    const spines: Record<string, string> = {};
    for (const b of data ?? []) {
      if (b.spine_url && /^https:\/\//.test(b.spine_url)) spines[b.id] = b.spine_url;
      const k = b.yes24_item_id ? `id:${b.yes24_item_id}` : b.isbn13 && /^\d{13}$/.test(b.isbn13) ? b.isbn13 : null;
      if (k) keyOf.set(b.id as string, k);
    }
    const { out, failed } = await lookupKeys([...keyOf.values()]);
    const items: Record<string, Info | null> = {};
    // 카탈로그 연결이 없는 책도 null 로 알려준다(앱이 다시 묻지 않게). 일시 실패한 책은 빼서 다음에 다시 묻게 한다.
    for (const id of ids) {
      const k = keyOf.get(id);
      if (!k) items[id] = null;
      else if (k in out) items[id] = out[k];
    }
    return json({ items, spines, failed });
  }

  return json({ error: "unknown_action" }, 400);
});

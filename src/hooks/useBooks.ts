import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { Book, transformDbBook } from '@/types/book';
import { RealtimeChannel } from '@supabase/supabase-js';

interface UseBooksOptions {
  communityId?: string | null;
  onlyMine?: boolean;
  onlyPublic?: boolean;
}

// 마지막 조회 결과를 옵션별로 캐시한다(SWR) — 메모리 + localStorage 이중.
// 탭 전환·소프트 새로고침·앱 재시작·느린망/오프라인에서도, 빈 화면·스피너 대신 **직전 목록을
// 즉시 보여주고** 뒤에서 조용히 갱신한다 → "책장이 느리게 뜬다"를 없앤다.
const booksCache = new Map<string, Book[]>();
const LS_PREFIX = 'moa_books_cache_';
const cacheKey = (o: UseBooksOptions) =>
  JSON.stringify([o.communityId ?? null, !!o.onlyMine, !!o.onlyPublic]);

/** 캐시 읽기 — 메모리에 없으면 localStorage 에서 한 번 끌어와 채운다. */
function loadBooksCache(key: string): Book[] | undefined {
  if (booksCache.has(key)) return booksCache.get(key);
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (raw) {
      const arr = JSON.parse(raw) as Book[];
      booksCache.set(key, arr);
      return arr;
    }
  } catch { /* JSON/스토리지 오류는 무시 */ }
  return undefined;
}

/** 캐시 쓰기 — 메모리 + localStorage(용량 초과 등은 조용히 무시). */
function saveBooksCache(key: string, books: Book[]): void {
  booksCache.set(key, books);
  try {
    // 목록이 아주 커도 localStorage 를 넘치지 않게 앞 300권만 저장(첫 화면·SWR 용도로 충분).
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(books.slice(0, 300)));
  } catch { /* quota 등 무시 */ }
}

export const useBooks = (options: UseBooksOptions = {}) => {
  const { user } = useAuth();
  const key = cacheKey(options);
  const [books, setBooks] = useState<Book[]>(() => loadBooksCache(key) ?? []);
  // 캐시가 있으면 즉시 그리기 위해 loading=false 로 시작(스피너/빈 화면 없이).
  const [loading, setLoading] = useState(() => loadBooksCache(key) === undefined);
  const [error, setError] = useState<string | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const channelIdRef = useRef(Math.random().toString(36).slice(2, 10));

  const fetchBooks = useCallback(async () => {
    // 캐시가 있으면 스피너를 띄우지 않고 조용히(백그라운드) 갱신한다.
    if (loadBooksCache(cacheKey(options)) === undefined) setLoading(true);
    setError(null);

    try {
      let query = supabase
        .from('books')
        /**
         * ⚠️ `communities` 임베드는 **FK 이름을 못박아야 한다.**
         * `book_community_visibility`(마이그 20260820000001)가 books·communities 를 각각
         * 참조하면서 두 표 사이에 경로가 둘이 됐다:
         *   books.community_id → communities
         *   books → book_community_visibility → communities
         * 그러면 PostgREST 가 어느 쪽인지 못 정해 **HTTP 300(Multiple Choices)** 을 낸다.
         * 증상은 "책 목록을 불러오지 못했습니다" — 4xx가 아니라 콘솔에도 안 걸린다.
         */
        .select(`
          *,
          profile:profiles!books_owner_id_fkey(nickname, avatar_url, district, mrt_station),
          community:communities!books_community_id_fkey(name)
        `)
        .neq('status', 'sold') // Exclude sold books from bookshelf
        .order('created_at', { ascending: false });

      // Filter by community
      if (options.communityId) {
        query = query.eq('community_id', options.communityId);
      }

      // Only show user's books
      if (options.onlyMine && user) {
        query = query.eq('owner_id', user.id);
      }

      // Only public books
      if (options.onlyPublic) {
        query = query.eq('is_public', true);
      }

      const { data, error: fetchError } = await query;

      if (fetchError) throw fetchError;

      /**
       * 관리자가 숨긴 책은 **서비스 화면에서 보이지 않는다.**
       *
       * ⚠️ RLS(`20260817000002`)는 관리자에게 숨긴 책까지 내준다 — 관리자 포털이
       *    그걸로 목록을 만들기 때문이다. 그래서 그대로 두면 **관리자만 메인 책장에서
       *    숨긴 책이 보이는** 상태가 된다. 관리는 포털에서만 하고, 서비스 화면은
       *    다른 유저와 똑같이 보여야 한다.
       *
       * 주인 본인에게는 계속 보인다 — 자기 책이 왜 안 보이는지 알 길이 없으면
       * 사라진 것으로 오해한다.
       */
      const visible = (data || []).filter((row) => {
        const r = row as { hidden_at?: string | null; owner_id?: string };
        return !r.hidden_at || r.owner_id === user?.id;
      });
      const transformedBooks = visible.map(transformDbBook);
      saveBooksCache(cacheKey(options), transformedBooks);
      setBooks(transformedBooks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load books');
    } finally {
      setLoading(false);
    }
  }, [user?.id, options.communityId, options.onlyMine, options.onlyPublic]);

  useEffect(() => {
    fetchBooks();
  }, [fetchBooks]);

  // Realtime — **내 책 변경만** 구독한다.
  //
  // 예전엔 books 테이블의 '모든' 변경을 구독해서, 한 명이 책을 올리면 접속자 전원이 조인 걸린
  // 풀 쿼리를 다시 던졌다(동접 늘수록 N×M 폭증 = 렉의 주범). 이제:
  //  · 내 업로드/수정 → 즉시 반영 (내 owner_id 이벤트만 받음, 트래픽 극소)
  //  · 남의 업로드    → 실시간 반영 안 함. 책장에 (다시) 들어와 마운트될 때 새로 불러온다.
  // 게스트(비로그인)는 구독하지 않는다.
  useEffect(() => {
    if (!user?.id) return;
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;

    channelRef.current = supabase
      .channel(`books-own:${channelIdRef.current}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'books', filter: `owner_id=eq.${user.id}` },
        () => {
          clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => fetchBooks(), 200);
        },
      )
      .subscribe();

    return () => {
      clearTimeout(debounceTimer);
      if (channelRef.current) supabase.removeChannel(channelRef.current);
    };
  }, [fetchBooks, user?.id]);

  // 차단/해제 시 즉시 재조회 — 차단한 사람 책은 RLS로 걸러져 목록에서 바로 사라진다.
  // 거래 변경(moa:tx-changed)에도 재조회 — 내가 빌리거나 빌려준 직후 책 상태(대여중/가능)가
  // 새로고침 없이 책장에 반영되게 한다.
  useEffect(() => {
    const refetch = () => fetchBooks();
    window.addEventListener('moa:blocked-changed', refetch);
    window.addEventListener('moa:tx-changed', refetch);
    window.addEventListener('moa:refresh', refetch); // 당겨서 새로고침(소프트)
    return () => {
      window.removeEventListener('moa:blocked-changed', refetch);
      window.removeEventListener('moa:tx-changed', refetch);
      window.removeEventListener('moa:refresh', refetch);
    };
  }, [fetchBooks]);

  const deleteBook = async (bookId: string) => {
    const { error } = await supabase
      .from('books')
      .delete()
      .eq('id', bookId);

    if (!error) {
      await fetchBooks();
    }
    return { error };
  };

  const updateBook = async (bookId: string, updates: Partial<Book>) => {
    const { error } = await supabase
      .from('books')
      .update({
        title: updates.title,
        author: updates.author,
        description: updates.description,
        cover_url: updates.cover,
        condition: updates.condition,
        mode: updates.mode,
        allow_rent: updates.allowRent,
        allow_sell: updates.allowSell,
        allow_give: updates.allowGive,
        price: updates.price,
        is_public: updates.is_public,
        community_id: updates.community_id,
      })
      .eq('id', bookId);

    if (!error) {
      await fetchBooks();
    }
    return { error };
  };

  return {
    books,
    loading,
    error,
    refresh: fetchBooks,
    deleteBook,
    updateBook,
  };
};

// Hook for fetching borrowed books (transactions)
export const useBorrowedBooks = () => {
  const { user } = useAuth();
  const [borrowedBooks, setBorrowedBooks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setBorrowedBooks([]);
      setLoading(false);
      return;
    }

    const fetchBorrowed = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('transactions')
        .select(`
          *,
          book:books(
            *,
            profile:profiles!books_owner_id_fkey(nickname)
          )
        `)
        .eq('borrower_id', user.id)
        .in('status', ['pending', 'active'])
        .order('created_at', { ascending: false });

      if (!error && data) {
        setBorrowedBooks(data.map(t => ({
          ...t,
          book: t.book ? transformDbBook(t.book) : null,
        })));
      }
      setLoading(false);
    };

    fetchBorrowed();
  }, [user?.id]);

  return { borrowedBooks, loading };
};

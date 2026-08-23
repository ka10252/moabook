import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export interface Transaction {
  id: string;
  book_id: string;
  owner_id: string;
  borrower_id: string;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  type: 'rent' | 'purchase';
  start_date: string | null;
  end_date: string | null;
  /** 진행 중이면 반납 예정일, 완료되면 실제 반납일 */
  return_date: string | null;
  created_at: string;
  book?: {
    id: string;
    title: string;
    author: string;
    cover_url: string | null;
    mode?: 'rent' | 'sell' | 'give' | null;
  };
  counterparty?: {
    id: string;
    nickname: string;
  };
  isMine: boolean; // true if current user is the owner
}

export const useTransactions = () => {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTransactions = useCallback(async () => {
    if (!user) {
      setTransactions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select(`
          *,
          book:books(id, title, author, cover_url, mode)
        `)
        .or(`owner_id.eq.${user.id},borrower_id.eq.${user.id}`)
        .in('status', ['pending', 'active'])
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Batch fetch all counterparty profiles in one query
      const counterpartyIds = (data || []).map(t =>
        t.owner_id === user.id ? t.borrower_id : t.owner_id
      );
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, nickname')
        .in('id', counterpartyIds);

      const profileMap = new Map((profiles || []).map(p => [p.id, p]));

      const transactionsWithDetails = (data || []).map(t => {
        const counterpartyId = t.owner_id === user.id ? t.borrower_id : t.owner_id;
        return {
          ...t,
          counterparty: profileMap.get(counterpartyId) || { id: counterpartyId, nickname: '알 수 없음' },
          isMine: t.owner_id === user.id,
        };
      });

      setTransactions(transactionsWithDetails);
    } catch (err) {
      console.error('Failed to fetch transactions:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  // 실시간 반영 — 상대가 수락/반납하면 내 '거래중' 배너·현황이 새로고침 없이 갱신된다.
  // owner/borrower 두 방향을 각각 구독(supabase 필터는 조건당 1개).
  useEffect(() => {
    if (!user?.id) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const refetch = () => { if (t) clearTimeout(t); t = setTimeout(() => fetchTransactions(), 300); };
    const ch = supabase
      .channel(`tx:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `owner_id=eq.${user.id}` }, refetch)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'transactions', filter: `borrower_id=eq.${user.id}` }, refetch)
      .subscribe();
    return () => { if (t) clearTimeout(t); supabase.removeChannel(ch); };
  }, [user?.id, fetchTransactions]);

  // 같은 탭 내 다른 useTransactions 인스턴스와 즉시 동기화.
  // 내가 채팅에서 수락/반납/취소한 직후 책장 탭의 대여 상태가 새로고침 없이 갱신되게 한다
  // (realtime이 늦거나 놓쳐도 내 액션은 확실히 반영).
  useEffect(() => {
    const onChanged = () => fetchTransactions();
    window.addEventListener('moa:tx-changed', onChanged);
    return () => window.removeEventListener('moa:tx-changed', onChanged);
  }, [fetchTransactions]);

  const updateTransaction = async (transactionId: string, updates: {
    status?: 'pending' | 'active' | 'completed' | 'cancelled';
    type?: 'rent' | 'purchase';
    return_date?: string | null;
  }) => {
    // '완료'로 바꾸는 경로가 여기에도 있다(거래 현황 → 수정). 채팅의 반납 확인과 마찬가지로
    // 실제 반납 시각을 남겨야 히스토리에서 "반납일: 미정"으로 남지 않는다.
    const patch = updates.status === 'completed' && updates.return_date === undefined
      ? { ...updates, return_date: new Date().toISOString() }
      : updates;

    const { error } = await supabase
      .from('transactions')
      .update(patch)
      .eq('id', transactionId);

    if (error) throw error;

    // 거래가 완료(반납)되거나 취소되면 책을 다시 '대여 가능'으로 되돌린다.
    // (예전엔 completed만 처리해, 대여를 '취소'하면 book.status가 'rented'로 남아
    //  얽힌 거래가 없는데도 책이 '대여중'으로 굳는 버그가 있었다.)
    const transaction = transactions.find(t => t.id === transactionId);
    if (transaction && (updates.status === 'completed' || updates.status === 'cancelled')) {
      await supabase
        .from('books')
        .update({ status: 'available' })
        .eq('id', transaction.book_id);
    }

    await fetchTransactions();
    window.dispatchEvent(new Event('moa:tx-changed')); // 다른 인스턴스(책장 등) 동기화
  };

  const createTransaction = async (bookId: string, ownerId: string, borrowerId: string, type: 'rent' | 'purchase', returnDate?: string) => {
    const { data, error } = await supabase
      .from('transactions')
      .insert({
        book_id: bookId,
        owner_id: ownerId,
        borrower_id: borrowerId,
        type,
        // 대여는 반납이 남아 있어 '진행 중'(active)이지만,
        // 판매·나눔(purchase)은 수락하는 순간 거래가 끝나므로 바로 '완료'(히스토리)로 넣는다.
        // 예전엔 둘 다 active로 넣어서 판매·나눔이 진행 중에 영영 남아 있었다.
        status: type === 'rent' ? 'active' : 'completed',
        start_date: new Date().toISOString(),
        return_date: returnDate || null,
      })
      .select()
      .single();

    if (error) throw error;

    // Update book status
    await supabase
      .from('books')
      .update({ status: type === 'purchase' ? 'sold' : 'rented' })
      .eq('id', bookId);

    await fetchTransactions();
    window.dispatchEvent(new Event('moa:tx-changed')); // 다른 인스턴스(책장 등) 동기화
    return data;
  };

  // Get lent book IDs (books the current user owns but lent out)
  const getLentBookIds = useCallback((): Set<string> => {
    return new Set(
      transactions
        .filter(t => t.isMine && t.status === 'active' && t.type === 'rent')
        .map(t => t.book_id)
    );
  }, [transactions]);

  // Get lent books info with borrower nickname (books the current user owns but lent out)
  const getLentBooksInfo = useCallback((): Map<string, string> => {
    return new Map(
      transactions
        .filter(t => t.isMine && t.status === 'active' && t.type === 'rent')
        .map(t => [t.book_id, t.counterparty?.nickname || '대여자'])
    );
  }, [transactions]);

  // Get rented book IDs (books rented by current user from others)
  const getRentedBooksInfo = useCallback((): Map<string, string> => {
    return new Map(
      transactions
        .filter(t => !t.isMine && t.status === 'active' && t.type === 'rent')
        .map(t => [t.book_id, t.counterparty?.nickname || '알 수 없음'])
    );
  }, [transactions]);

  // Return dates for books I lent out (bookId → returnDate)
  const getLentReturnDates = useCallback((): Map<string, string | null> => {
    return new Map(
      transactions
        .filter(t => t.isMine && t.status === 'active' && t.type === 'rent')
        .map(t => [t.book_id, t.return_date])
    );
  }, [transactions]);

  // Return dates for books I borrowed (bookId → returnDate)
  const getBorrowedReturnDates = useCallback((): Map<string, string | null> => {
    return new Map(
      transactions
        .filter(t => !t.isMine && t.status === 'active' && t.type === 'rent')
        .map(t => [t.book_id, t.return_date])
    );
  }, [transactions]);

  // 내가 지금까지 빌린 횟수 (상태 무관) — "첫 대여는 무료" 게이트 판단용.
  // 빌림 = 내가 소유자가 아닌(!isMine) rent 거래.
  const getMyBorrowCount = useCallback((): number => {
    return transactions.filter(t => !t.isMine && t.type === 'rent').length;
  }, [transactions]);

  return {
    transactions,
    loading,
    refresh: fetchTransactions,
    updateTransaction,
    createTransaction,
    getMyBorrowCount,
    getLentBookIds,
    getLentBooksInfo,
    getRentedBooksInfo,
    getLentReturnDates,
    getBorrowedReturnDates,
  };
};

export const useTransactionHistory = () => {
  const { user } = useAuth();
  const [history, setHistory] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHistory = useCallback(async () => {
    if (!user) { setHistory([]); setLoading(false); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select(`*, book:books(id, title, author, cover_url, mode)`)
        .or(`owner_id.eq.${user.id},borrower_id.eq.${user.id}`)
        .in('status', ['completed', 'cancelled'])
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      const counterpartyIds = (data || []).map(t =>
        t.owner_id === user.id ? t.borrower_id : t.owner_id
      );
      const { data: profiles } = await supabase
        .from('profiles').select('id, nickname').in('id', counterpartyIds);
      const profileMap = new Map((profiles || []).map(p => [p.id, p]));

      setHistory(
        (data || []).map(t => {
          const cpId = t.owner_id === user.id ? t.borrower_id : t.owner_id;
          return {
            ...t,
            counterparty: profileMap.get(cpId) || { id: cpId, nickname: '알 수 없음' },
            isMine: t.owner_id === user.id,
          };
        })
      );
    } catch (e) {
      console.error('Failed to fetch history:', e);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  return { history, loading, refresh: fetchHistory };
};

import { useEffect, useSyncExternalStore } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { GENRES, type Genre } from '@/lib/genre';

/**
 * 관심 장르(profiles.favorite_genres, 마이그 20261219000003).
 * 온보딩·프로필 설정·프로필 편집·서가 안내에서 고르고, 서가가 맨 윗줄에 그 장르 책을 모은다.
 * 여러 화면이 같은 값을 보므로 모듈 상태 하나로 공유한다(저장하면 서가가 바로 바뀐다).
 * 컬럼이 아직 없으면(마이그 전) 빈 목록으로 보고 저장은 실패를 돌려준다 — 화면은 안 깨진다.
 */

/** 고를 수 있는 장르 — '기타'는 관심사가 아니라 분류 실패라 뺀다 */
export const PICKABLE_GENRES: Genre[] = GENRES.filter((g) => g !== '기타');

type State = { uid: string | null; genres: Genre[]; loaded: boolean };
let state: State = { uid: null, genres: [], loaded: false };
const listeners = new Set<() => void>();
const set = (s: State) => { state = s; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
let loading: string | null = null;

const clean = (v: unknown): Genre[] =>
  Array.isArray(v) ? (v.filter((g) => (PICKABLE_GENRES as string[]).includes(g)) as Genre[]) : [];

const load = async (uid: string) => {
  if (loading === uid) return;
  loading = uid;
  const { data, error } = await supabase
    .from('profiles')
    .select('favorite_genres' as never)
    .eq('id', uid)
    .maybeSingle();
  loading = null;
  if (state.uid !== uid) return;
  set({ uid, genres: error ? [] : clean((data as { favorite_genres?: unknown } | null)?.favorite_genres), loaded: true });
};

/** 저장. 실패하면 에러 메시지를 돌려준다(성공은 null). */
export const saveFavoriteGenres = async (uid: string, genres: Genre[]): Promise<string | null> => {
  const next = clean(genres);
  const { error } = await supabase
    .from('profiles')
    .update({ favorite_genres: next } as never)
    .eq('id', uid);
  if (error) return error.message;
  if (state.uid === uid) set({ uid, genres: next, loaded: true });
  return null;
};

export const useFavoriteGenres = () => {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => {
    if (state.uid !== uid) set({ uid, genres: [], loaded: !uid });
    if (uid && !state.loaded) void load(uid);
  }, [uid]);
  const mine = s.uid === uid;
  return {
    genres: mine ? s.genres : [],
    loaded: mine ? s.loaded : !uid,
    save: (g: Genre[]) => (uid ? saveFavoriteGenres(uid, g) : Promise.resolve('로그인이 필요해요')),
  };
};

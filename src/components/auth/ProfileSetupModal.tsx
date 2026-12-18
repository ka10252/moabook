import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { User, MapPin, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { MrtStationPicker } from '@/components/MrtStationPicker';
import { getStation } from '@/data/mrtStations';
import { ALLOWED_COUNTRY } from '@/data/countries';
import { GenreChips } from '@/components/GenreChips';
import { saveFavoriteGenres } from '@/hooks/useFavoriteGenres';
import type { Genre } from '@/lib/genre';

/**
 * 프로필 최초 설정 — 닉네임/지역 등이 비어 있는 계정을 위한 게이트.
 * 이메일 가입은 가입 폼에서 이 정보를 받지만, 구글 로그인은 그 단계가 없어서
 * 빈 프로필로 앱에 떨어졌다(#1). 그래서 로그인 후 여기서 같은 양식으로 채운다.
 * self-gating: 프로필에 닉네임이 이미 있으면 아무것도 렌더하지 않는다.
 */
export const ProfileSetupModal = () => {
  const { user } = useAuth();
  const [needed, setNeeded] = useState<boolean | null>(null); // null=확인중
  const [nickname, setNickname] = useState('');
  const [residence, setResidence] = useState<'' | 'yes' | 'no'>('');
  const [station, setStation] = useState('');
  const [saving, setSaving] = useState(false);
  // 관심 장르(선택) — 서가 맨 윗줄에 모인다
  const [genres, setGenres] = useState<Genre[]>([]);

  useEffect(() => {
    if (!user) { setNeeded(false); return; }
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('nickname, mrt_station, district')
        .eq('id', user.id)
        .maybeSingle();
      if (!alive) return;
      // 닉네임/지역(역·구) 중 하나라도 비었거나, 트리거가 넣는 임시 닉네임(User_xxxxxxxx)이면 설정 필요.
      const isTemp = /^User_[0-9a-f]{8}$/i.test(data?.nickname ?? '');
      const incomplete = !data?.nickname?.trim() || isTemp || (!data?.mrt_station && !data?.district);
      setNeeded(incomplete);
      // 임시 닉네임은 사용자가 정하도록 비워서 보여준다.
      if (data?.nickname && !isTemp) setNickname(data.nickname);
      // 설정이 필요없으면(=이미 완성) 바로 '완료'를 알려 온보딩이 이어서 뜨게 한다.
      if (!incomplete) window.dispatchEvent(new Event('moa:profile-setup-done'));
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const handleSubmit = async () => {
    if (!user) return;
    if (nickname.trim().length < 2) { toast.error('닉네임은 2자 이상이어야 합니다'); return; }
    if (residence !== 'yes') { toast.error('싱가포르 거주자만 이용할 수 있어요'); return; }
    if (!station) { toast.error('집에서 가까운 역을 골라주세요'); return; }

    setSaving(true);
    try {
      // 닉네임 중복 검사(대소문자 무시, 본인 제외)
      const { data: dup } = await supabase
        .from('profiles')
        .select('id')
        .ilike('nickname', nickname.trim())
        .neq('id', user.id)
        .maybeSingle();
      if (dup) { toast.error('이미 쓰이는 닉네임이에요. 다른 이름을 골라주세요.'); return; }

      const picked = getStation(station);
      const { error } = await supabase
        .from('profiles')
        .update({
          nickname: nickname.trim(),
          country: ALLOWED_COUNTRY,
          region: picked?.region ?? null,
          mrt_station: station,
          district: picked?.district ?? null,
        })
        .eq('id', user.id);
      if (error) {
        toast.error('저장에 실패했어요. 잠시 후 다시 시도해주세요.');
        return;
      }
      // 관심 장르는 선택 항목 — 따로 저장해서, 실패해도(마이그 전 등) 가입 마무리는 막지 않는다
      if (genres.length) {
        const gErr = await saveFavoriteGenres(user.id, genres);
        if (gErr) toast.error('관심 장르는 저장하지 못했어요. 프로필 편집에서 다시 골라주세요.');
      }
      toast.success('환영해요! 설정을 마쳤어요.');
      setNeeded(false);
      // 프로필 설정 완료 → 사용설명 온보딩을 이제 시작한다(#1 순서).
      window.dispatchEvent(new Event('moa:profile-setup-done'));
    } catch {
      toast.error('저장에 실패했어요. 잠시 후 다시 시도해주세요.');
    } finally {
      setSaving(false);
    }
  };

  if (!needed) return null;

  return createPortal(
    <div data-ptr-ignore className="fixed inset-0 z-[95] bg-background overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="min-h-full flex flex-col max-w-md mx-auto w-full px-6"
        style={{ paddingTop: 'calc(var(--safe-top) + 2.5rem)', paddingBottom: 'calc(var(--safe-bottom) + 2.5rem)' }}
      >
        <p className="eyebrow">ONE LAST STEP</p>
        <h1 className="font-display text-[28px] font-medium leading-tight text-foreground mt-1 mb-1">
          시작하기 전에
        </h1>
        <p className="text-[14px] text-muted-foreground leading-relaxed mb-6">
          이웃에게 보일 닉네임과 가까운 역을 알려주세요.
        </p>

        <div className="space-y-4">
          <div className="relative">
            <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
            <Input
              type="text"
              placeholder="닉네임을 입력하세요"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="pl-12 h-12 rounded-xl bg-muted/50 border-0 focus-visible:ring-2 focus-visible:ring-primary"
              maxLength={30}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <MapPin className="w-4 h-4" />
              <span>싱가포르에 거주하고 계신가요? <span className="text-primary">*</span></span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {([['yes', '네, 거주 중이에요'], ['no', '아니요']] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setResidence(val)}
                  className={`h-12 rounded-xl text-sm font-medium border transition-colors ${
                    residence === val
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-muted/50 text-foreground border-transparent hover:bg-muted'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {residence === 'no' && (
              <p className="text-[13px] text-destructive pl-1">
                MOA Book은 싱가포르 거주자를 위한 서비스예요.
              </p>
            )}
          </div>

          {residence === 'yes' && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>집에서 가까운 MRT <span className="text-primary">*</span></span>
              </div>
              <MrtStationPicker value={station} onChange={setStation} />
              <p className="text-[11px] text-faint pl-1">
                내 책이 이 역에 표시돼요. 집 위치는 다른 사람에게 보이지 않아요.
              </p>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <div className="text-sm text-muted-foreground">
              주로 읽는 장르 <span className="text-faint">(선택 · 여러 개)</span>
            </div>
            <GenreChips value={genres} onChange={setGenres} />
            <p className="text-[11px] text-faint pl-1">고른 장르의 책을 책장 맨 윗줄에 모아드려요.</p>
          </div>

          <Button
            onClick={handleSubmit}
            disabled={saving || residence !== 'yes' || !station || nickname.trim().length < 2}
            className="w-full h-12 rounded-full text-sm font-semibold mt-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : '시작하기'}
          </Button>
        </div>
      </motion.div>
    </div>,
    document.body,
  );
};

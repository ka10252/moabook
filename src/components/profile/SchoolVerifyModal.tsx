import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { GraduationCap, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface SchoolVerifyModalProps {
  open: boolean;
  onClose: () => void;
  /** 인증 성공 시 학교명을 넘긴다 — 부모가 배지를 즉시 반영한다 */
  onVerified: (school: string | null) => void;
}

// 별도 팝업 + data-ptr-ignore 로 실수 새로고침(당겨서 새로고침)을 막고,
// 그래도 앱이 완전히 리로드되는 경우를 대비해 단계/이메일을 sessionStorage에 남긴다.
// (인증번호 입력 칸이 사라져 다시 발송해야 했던 문제 해결)
const STEP_KEY = 'moa.school.step';
const EMAIL_KEY = 'moa.school.email';

const readStep = (): 'email' | 'code' => {
  try { return sessionStorage.getItem(STEP_KEY) === 'code' ? 'code' : 'email'; } catch { return 'email'; }
};
const readEmail = (): string => {
  try { return sessionStorage.getItem(EMAIL_KEY) ?? ''; } catch { return ''; }
};

export const SchoolVerifyModal = ({ open, onClose, onVerified }: SchoolVerifyModalProps) => {
  const [step, setStep] = useState<'email' | 'code'>(readStep);
  const [email, setEmail] = useState(readEmail);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  // 열릴 때 저장된 진행 상태를 복원(사고성 리로드 후에도 코드 입력 단계 유지)
  useEffect(() => {
    if (open) {
      setStep(readStep());
      setEmail(readEmail());
    }
  }, [open]);

  const persist = (nextStep: 'email' | 'code', nextEmail: string) => {
    try {
      sessionStorage.setItem(STEP_KEY, nextStep);
      sessionStorage.setItem(EMAIL_KEY, nextEmail);
    } catch { /* private mode 등 — 무시 */ }
  };
  const clearPersist = () => {
    try {
      sessionStorage.removeItem(STEP_KEY);
      sessionStorage.removeItem(EMAIL_KEY);
    } catch { /* 무시 */ }
  };

  const callSchoolFn = async (body: Record<string, unknown>) => {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/school-verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    return res.json() as Promise<{ ok?: boolean; school?: string; error?: string }>;
  };

  const sendCode = async () => {
    if (!email.trim()) return;
    setBusy(true);
    try {
      const r = await callSchoolFn({ action: 'send', email: email.trim() });
      if (r.error) { toast.error(r.error); return; }
      toast.success('인증 코드를 보냈어요. 학교 메일함을 확인하세요.');
      setStep('code');
      persist('code', email.trim());
    } catch {
      toast.error('발송에 실패했어요. 잠시 후 다시 시도해주세요.');
    } finally { setBusy(false); }
  };

  const confirmCode = async () => {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const r = await callSchoolFn({ action: 'confirm', email: email.trim(), code: code.trim() });
      if (r.error) { toast.error(r.error); return; }
      onVerified(r.school ?? null);
      toast.success(`${r.school} 학교 이메일이 인증됐어요 🎓`);
      clearPersist();
      setCode('');
      onClose();
    } catch {
      toast.error('인증에 실패했어요.');
    } finally { setBusy(false); }
  };

  const handleClose = () => {
    // 닫아도 진행 상태(단계·이메일)는 남겨둔다 — 다시 열면 이어서 코드 입력 가능.
    onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="school-verify-backdrop"
          data-ptr-ignore
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={handleClose}
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            className="w-full max-w-sm bg-card rounded-2xl p-5 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-primary" />
                <h2 className="font-sans text-[17px] font-bold text-foreground">학교 이메일 인증</h2>
              </div>
              <button onClick={handleClose} className="p-1 -mr-1 -mt-1 rounded-lg hover:bg-muted transition-colors">
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>

            <p className="text-[13px] text-muted-foreground leading-relaxed">
              학교 이메일(@u.nus.edu 등)로 코드를 받아 인증하면 학교 배지가 붙어요.
            </p>

            {step === 'email' ? (
              <>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="학교 이메일 주소"
                  className="w-full h-11 px-3 rounded-xl border border-border bg-background text-[15px] outline-none focus:ring-2 focus:ring-primary/40"
                />
                <button
                  onClick={sendCode}
                  disabled={busy}
                  className="w-full h-12 rounded-xl bg-primary text-primary-foreground text-[15px] font-bold disabled:opacity-60"
                >
                  {busy ? '보내는 중…' : '인증 코드 받기'}
                </button>
              </>
            ) : (
              <>
                <p className="text-[13px] text-foreground">
                  <span className="font-semibold">{email}</span> 로 보낸 6자리 코드를 입력하세요.
                </p>
                <input
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="메일로 받은 6자리 코드"
                  autoFocus
                  className="w-full h-11 px-3 rounded-xl border border-border bg-background text-[15px] tracking-[0.3em] text-center outline-none focus:ring-2 focus:ring-primary/40"
                />
                <button
                  onClick={confirmCode}
                  disabled={busy}
                  className="w-full h-12 rounded-xl bg-primary text-primary-foreground text-[15px] font-bold disabled:opacity-60"
                >
                  {busy ? '확인 중…' : '인증 완료'}
                </button>
                <div className="flex items-center justify-between text-[13px]">
                  <button
                    onClick={() => { setStep('email'); persist('email', email.trim()); }}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    이메일 변경
                  </button>
                  <button
                    onClick={sendCode}
                    disabled={busy}
                    className="text-primary font-medium disabled:opacity-60"
                  >
                    코드 재발송
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

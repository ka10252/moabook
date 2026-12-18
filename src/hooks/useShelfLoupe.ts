import { useEffect, type RefObject } from 'react';

/**
 * 서가 돋보기 — 책등을 **길게 누르면** 손가락 위에 그 주변을 2.4배로 보여준다.
 * 얇은 책은 책등 사진 속 글씨 자체가 작아서, 칸을 넓혀도 안 읽힌다 → 확대해서 보여주는 수밖에 없다.
 *
 *  · 길게 누름(380ms, 그 전에 8px 넘게 움직이면 스크롤로 보고 취소) → 돋보기 표시 + 짧은 진동
 *  · 누른 채 움직이면 돋보기가 따라온다(이때는 스크롤을 막는다). 다른 칸으로 가면 그 칸을 보여준다.
 *  · 손을 떼면 닫힌다. 이때 생기는 클릭(책 상세 열림)은 한 번 막는다 — 보려고 누른 거지 열려던 게 아니다.
 *
 * 구현: 칸(`[data-shelf-row]`) DOM을 통째로 복제해 확대한다. 책등은 같은 이미지라 캐시에서 즉시 뜬다.
 * React 상태를 쓰지 않는다 — 손가락을 따라 매 프레임 다시 그리면 서가 전체가 다시 렌더된다.
 */
const HOLD_MS = 380;
const MOVE_TOLERANCE = 8;
const SCALE = 2.4;
const LENS_W = 230;
const LENS_H = 170;

export function useShelfLoupe(frameRef: RefObject<HTMLElement>, enabled = true) {
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !enabled) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let start: { x: number; y: number } | null = null;
    let active = false;
    let lens: HTMLDivElement | null = null;
    let inner: HTMLDivElement | null = null;
    let currentRow: HTMLElement | null = null;
    let suppressUntil = 0;

    const rowAt = (x: number, y: number) =>
      (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-shelf-row]') ?? null;

    const ensureLens = () => {
      if (lens) return;
      lens = document.createElement('div');
      lens.setAttribute('aria-hidden', 'true');
      Object.assign(lens.style, {
        position: 'fixed', zIndex: '80', width: `${LENS_W}px`, height: `${LENS_H}px`,
        borderRadius: '18px', overflow: 'hidden', pointerEvents: 'none',
        background: '#F3E8D3', border: '2px solid rgba(255,255,255,.9)',
        boxShadow: '0 12px 32px rgba(40,28,10,.35), 0 2px 6px rgba(0,0,0,.2)',
        transition: 'opacity .12s', opacity: '0',
      } as CSSStyleDeclaration);
      inner = document.createElement('div');
      Object.assign(inner.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
      lens.appendChild(inner);
      document.body.appendChild(lens);
      requestAnimationFrame(() => { if (lens) lens.style.opacity = '1'; });
    };

    const show = (x: number, y: number) => {
      const row = rowAt(x, y) ?? currentRow;
      if (!row) return;
      ensureLens();
      if (!lens || !inner) return;
      const r = row.getBoundingClientRect();
      if (row !== currentRow) {
        currentRow = row;
        const clone = row.cloneNode(true) as HTMLElement;
        clone.style.width = `${r.width}px`;
        clone.style.height = `${r.height}px`;
        inner.replaceChildren(clone);
      }
      // 확대된 칸에서 손가락 지점이 렌즈 가운데에 오도록
      const fx = Math.min(Math.max(x - r.left, 0), r.width);
      const fy = Math.min(Math.max(y - r.top, 0), r.height);
      inner.style.transform =
        `translate(${LENS_W / 2 - fx * SCALE}px, ${LENS_H / 2 - fy * SCALE}px) scale(${SCALE})`;
      // 렌즈는 손가락 위쪽(가려지지 않게), 화면 밖으로 나가지 않게
      const left = Math.min(Math.max(x - LENS_W / 2, 8), window.innerWidth - LENS_W - 8);
      const top = y - LENS_H - 36 < 8 ? y + 36 : y - LENS_H - 36;
      lens.style.left = `${left}px`;
      lens.style.top = `${top}px`;
    };

    const hide = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      start = null;
      currentRow = null;
      if (active) suppressUntil = Date.now() + 450;
      active = false;
      if (lens) { lens.remove(); lens = null; inner = null; }
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) { hide(); return; }
      const t = e.touches[0];
      if (!rowAt(t.clientX, t.clientY)) return;
      start = { x: t.clientX, y: t.clientY };
      timer = setTimeout(() => {
        timer = null;
        if (!start) return;
        active = true;
        try { navigator.vibrate?.(8); } catch { /* 지원 안 하면 무시 */ }
        show(start.x, start.y);
      }, HOLD_MS);
    };

    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      if (active) {
        e.preventDefault(); // 돋보기 중엔 스크롤하지 않는다
        show(t.clientX, t.clientY);
        return;
      }
      if (start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > MOVE_TOLERANCE) {
        // 스크롤하려는 손짓 — 돋보기 취소
        if (timer) { clearTimeout(timer); timer = null; }
        start = null;
      }
    };

    // 돋보기를 띄웠던 손짓의 클릭은 삼킨다(캡처 단계에서 BookSpine 의 onClick 보다 먼저)
    const onClickCapture = (e: MouseEvent) => {
      if (Date.now() < suppressUntil) { e.stopPropagation(); e.preventDefault(); suppressUntil = 0; }
    };
    // iOS 길게 누르기 메뉴(이미지 저장 등) 막기
    const onContextMenu = (e: Event) => { if (active || start) e.preventDefault(); };

    frame.addEventListener('touchstart', onStart, { passive: true });
    frame.addEventListener('touchmove', onMove, { passive: false });
    frame.addEventListener('touchend', hide);
    frame.addEventListener('touchcancel', hide);
    frame.addEventListener('click', onClickCapture, true);
    frame.addEventListener('contextmenu', onContextMenu);
    const onScroll = () => { if (!active && timer) hide(); };
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      hide();
      frame.removeEventListener('touchstart', onStart);
      frame.removeEventListener('touchmove', onMove);
      frame.removeEventListener('touchend', hide);
      frame.removeEventListener('touchcancel', hide);
      frame.removeEventListener('click', onClickCapture, true);
      frame.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('scroll', onScroll);
    };
  }, [frameRef, enabled]);
}

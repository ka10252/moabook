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
/** 둥근 렌즈(시안 3 '말풍선 렌즈') — 지름 · 손가락에서 렌즈 중심까지 거리 */
const LENS = 156;
const LENS_W = LENS;
const LENS_H = LENS;
const LIFT = 118;

export function useShelfLoupe(frameRef: RefObject<HTMLElement>, enabled = true) {
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !enabled) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    let start: { x: number; y: number } | null = null;
    let active = false;
    let lens: HTMLDivElement | null = null;
    let inner: HTMLDivElement | null = null;
    let tail: HTMLDivElement | null = null;
    let currentRow: HTMLElement | null = null;
    let suppressUntil = 0;

    const rowAt = (x: number, y: number) =>
      (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-shelf-row]') ?? null;

    const ensureLens = () => {
      if (lens) return;
      lens = document.createElement('div');
      lens.setAttribute('aria-hidden', 'true');
      // 흰 테두리는 border 대신 box-shadow 로 — border 를 쓰면 렌즈 안 좌표가 4px 밀린다
      Object.assign(lens.style, {
        position: 'fixed', zIndex: '81', width: `${LENS_W}px`, height: `${LENS_H}px`,
        borderRadius: '50%', overflow: 'hidden', pointerEvents: 'none',
        background: '#F3E8D3',
        boxShadow: '0 0 0 4px #fff, 0 12px 28px rgba(60,40,10,.3), 0 2px 6px rgba(0,0,0,.18)',
        transition: 'opacity .12s, transform .12s', opacity: '0', transform: 'scale(.85)',
      } as CSSStyleDeclaration);
      // 말풍선 꼬리 — 손가락(확대 중인 자리)을 가리킨다
      tail = document.createElement('div');
      tail.setAttribute('aria-hidden', 'true');
      Object.assign(tail.style, {
        position: 'fixed', zIndex: '80', width: '18px', height: '18px', background: '#fff',
        pointerEvents: 'none', boxShadow: '3px 3px 6px rgba(60,40,10,.15)',
        transition: 'opacity .12s', opacity: '0',
      } as CSSStyleDeclaration);
      document.body.appendChild(tail);
      inner = document.createElement('div');
      Object.assign(inner.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0' });
      lens.appendChild(inner);
      document.body.appendChild(lens);
      requestAnimationFrame(() => {
        if (lens) { lens.style.opacity = '1'; lens.style.transform = 'scale(1)'; }
        if (tail) tail.style.opacity = '1';
      });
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
      // 렌즈는 손가락 위쪽(가려지지 않게). 위에 자리가 없으면 아래로. 화면 밖으로 나가지 않게.
      const above = y - LIFT - LENS_H / 2 >= 8;
      const cy = above ? y - LIFT : y + LIFT;
      const left = Math.min(Math.max(x - LENS_W / 2, 8), window.innerWidth - LENS_W - 8);
      const top = cy - LENS_H / 2;
      lens.style.left = `${left}px`;
      lens.style.top = `${top}px`;
      if (tail) {
        // 꼬리는 렌즈 가장자리에서 손가락 쪽으로. 렌즈가 화면 끝에 밀려도 손가락 x를 따라가되 원 안쪽에 머문다.
        const tx = Math.min(Math.max(x, left + 30), left + LENS_W - 30);
        tail.style.left = `${tx - 9}px`;
        tail.style.top = above ? `${top + LENS_H - 12}px` : `${top - 6}px`;
        tail.style.transform = 'rotate(45deg)';
      }
    };

    const hide = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      start = null;
      currentRow = null;
      if (active) suppressUntil = Date.now() + 450;
      active = false;
      if (lens) { lens.remove(); lens = null; inner = null; }
      if (tail) { tail.remove(); tail = null; }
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

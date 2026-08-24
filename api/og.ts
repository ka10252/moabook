import { createElement as h } from 'react';
import { ImageResponse } from '@vercel/og';

// 공유 OG 합성 카드(1200×630):
//  - ?book=<id>   : 안3 — 제목/저자 좌측, 표지 크게 우측(중앙쪽), 태그는 텍스트
//  - ?invite=<t>  : 안2 — 중앙 정렬, 원형 아바타 + 커뮤니티명 + 멤버수
export const config = { runtime: 'edge' };

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || '';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
// 커뮤니티 커버는 Supabase 스토리지 URL(확장자 제각각)이라 확장자 화이트리스트로 거르면
// 멀쩡한 이미지도 안 뜬다. SVG만 satori가 원격 URL로는 못 그리니 data URI로 인라인한다.
async function avatarSrc(u?: string | null): Promise<string | null> {
  if (!u) return null;
  if (/\.svg(\?|$)/i.test(u)) {
    try {
      const r = await fetch(u);
      if (!r.ok) return null;
      const svg = await r.text();
      return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
    } catch { return null; }
  }
  return u; // 래스터(jpg/png/webp…)는 satori가 직접 fetch해서 그린다
}

async function loadFont(weight: number): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(
      `https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-kr/files/noto-sans-kr-korean-${weight}-normal.woff`,
    );
    return res.ok ? await res.arrayBuffer() : null;
  } catch { return null; }
}

async function sb(path: string): Promise<any[] | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
    });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
async function rpc(fn: string, body: Record<string, unknown>): Promise<any[] | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

function render(node: any) {
  return async () => {
    const [f400, f700] = await Promise.all([loadFont(400), loadFont(700)]);
    const fonts = [
      f400 && { name: 'NotoKR', data: f400, weight: 400 as const, style: 'normal' as const },
      f700 && { name: 'NotoKR', data: f700, weight: 700 as const, style: 'normal' as const },
    ].filter(Boolean) as any[];
    return new ImageResponse(node, {
      width: 1200, height: 630, fonts: fonts.length ? fonts : undefined,
      headers: { 'cache-control': 'public, max-age=86400, s-maxage=86400, immutable' },
    });
  };
}

export default async function handler(req: Request) {
  const url = new URL(req.url);
  const bookId = url.searchParams.get('book');
  const invite = url.searchParams.get('invite');

  // ── 책 카드 (안3) ─────────────────────────────
  if (bookId) {
    const b = (await sb(`books?id=eq.${encodeURIComponent(bookId)}&select=title,author,cover_url,allow_rent,allow_sell,allow_give&limit=1`))?.[0];
    if (!b) return new Response('not found', { status: 404 });
    const modes = [b.allow_rent && '대여', b.allow_give && '나눔', b.allow_sell && '판매'].filter(Boolean) as string[];

    const cover = b.cover_url
      ? h('img', { src: b.cover_url, width: 344, height: 516, style: { borderRadius: '20px', objectFit: 'cover', boxShadow: '0 26px 64px rgba(60,45,30,0.4)' } })
      : h('div', { style: { display: 'flex', width: '344px', height: '516px', borderRadius: '20px', background: 'linear-gradient(160deg,#3f5d52,#2f4a40)', alignItems: 'flex-end', padding: '30px', color: '#f4f1ea', fontSize: '44px', fontWeight: 700 } }, b.title);

    const text = h('div', { style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1, marginRight: '58px' } },
      modes.length ? h('div', { style: { display: 'flex', fontSize: '32px', color: '#2f6b4f', fontWeight: 700, marginBottom: '20px', letterSpacing: '0.02em' } }, modes.join('  ·  ')) : null,
      h('div', { style: { display: 'flex', fontSize: '84px', fontWeight: 700, color: '#20241f', lineHeight: 1.08 } }, b.title),
      h('div', { style: { display: 'flex', fontSize: '46px', color: '#6d7268', marginTop: '22px' } }, b.author || ''),
    );

    // 표지를 크게 + 오른쪽 여백(130)으로 살짝 중앙쪽에 오도록.
    const root = h('div', { style: { display: 'flex', width: '1200px', height: '630px', backgroundColor: '#F4F1EA', alignItems: 'center', padding: '0 130px 0 84px', fontFamily: 'NotoKR' } }, text, cover);
    return (await render(root)());
  }

  // ── 커뮤니티 카드 (안2, 중앙 정렬) ─────────────
  if (invite) {
    const c = (await rpc('community_preview', { p_token: invite }))?.[0];
    if (!c) return new Response('not found', { status: 404 });

    const src = await avatarSrc(c.cover_url);
    const avatar = src
      ? h('img', { src, width: 200, height: 200, style: { borderRadius: '100px', objectFit: 'cover', marginBottom: '30px' } })
      : h('div', { style: { display: 'flex', width: '200px', height: '200px', borderRadius: '100px', background: 'linear-gradient(150deg,#3f5d52,#294238)', alignItems: 'center', justifyContent: 'center', color: '#f4f1ea', fontSize: '96px', fontWeight: 700, marginBottom: '30px' } }, (c.name || '?').slice(0, 1));

    const root = h('div', { style: { display: 'flex', flexDirection: 'column', width: '1200px', height: '630px', backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center', fontFamily: 'NotoKR' } },
      avatar,
      h('div', { style: { display: 'flex', fontSize: '84px', fontWeight: 700, color: '#20241f' } }, c.name),
      h('div', { style: { display: 'flex', fontSize: '38px', color: '#6d7268', marginTop: '14px' } }, `멤버 ${c.member_count ?? 0}명`),
      h('div', { style: { display: 'flex', fontSize: '32px', color: '#2f6b4f', fontWeight: 700, marginTop: '24px' } }, 'MOA 커뮤니티에 초대합니다'),
    );
    return (await render(root)());
  }

  return new Response('missing book or invite', { status: 400 });
}

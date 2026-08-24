import { createElement as h } from 'react';
import { ImageResponse } from '@vercel/og';

// 책 공유용 합성 OG 카드(1200×630): 표지 + 태그(대여/나눔/판매) + 제목 + 저자.
export const config = { runtime: 'edge' };

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || '';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

// 한글이 필요해 Satori 기본 폰트로는 안 된다 — Noto Sans KR(한글 서브셋 woff)을 받아 쓴다.
async function loadFont(weight: number): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(
      `https://cdn.jsdelivr.net/npm/@fontsource/noto-sans-kr/files/noto-sans-kr-korean-${weight}-normal.woff`,
    );
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function handler(req: Request) {
  const id = new URL(req.url).searchParams.get('book');
  if (!id) return new Response('missing book', { status: 400 });

  let b: any = null;
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/books?id=eq.${encodeURIComponent(id)}&select=title,author,cover_url,allow_rent,allow_sell,allow_give&limit=1`,
      { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } },
    );
    b = (await res.json())?.[0] ?? null;
  } catch { /* below */ }
  if (!b) return new Response('not found', { status: 404 });

  const modes = [b.allow_rent && '대여', b.allow_give && '나눔', b.allow_sell && '판매'].filter(Boolean) as string[];
  const [f400, f700] = await Promise.all([loadFont(400), loadFont(700)]);
  const fonts = [
    f400 && { name: 'NotoKR', data: f400, weight: 400 as const, style: 'normal' as const },
    f700 && { name: 'NotoKR', data: f700, weight: 700 as const, style: 'normal' as const },
  ].filter(Boolean) as any[];

  const cover = b.cover_url
    ? h('img', {
        src: b.cover_url,
        width: 316,
        height: 474,
        style: { borderRadius: '18px', objectFit: 'cover', boxShadow: '0 24px 60px rgba(60,45,30,0.35)' },
      })
    : h('div', {
        style: {
          display: 'flex', width: '316px', height: '474px', borderRadius: '18px',
          background: 'linear-gradient(160deg,#3f5d52,#2f4a40)', alignItems: 'flex-end', padding: '28px',
          color: '#f4f1ea', fontSize: '40px', fontWeight: 700,
        },
      }, b.title);

  const tag = (t: string) =>
    h('div', {
      style: {
        display: 'flex', backgroundColor: '#2f6b4f', color: '#ffffff', fontSize: '26px', fontWeight: 700,
        padding: '7px 22px', borderRadius: '999px',
      },
    }, t);

  const right = h('div', {
    style: { display: 'flex', flexDirection: 'column', justifyContent: 'center', marginLeft: '60px', flex: 1 },
  },
    modes.length
      ? h('div', { style: { display: 'flex', gap: '12px', marginBottom: '24px' } }, ...modes.map(tag))
      : null,
    h('div', { style: { fontSize: '64px', fontWeight: 700, color: '#20241f', lineHeight: 1.12, display: 'flex' } }, b.title),
    h('div', { style: { fontSize: '34px', color: '#6d7268', marginTop: '14px', display: 'flex' } }, b.author || ''),
    h('div', { style: { fontSize: '27px', color: '#2f6b4f', fontWeight: 700, marginTop: '34px', display: 'flex' } },
      'MOA에서 빌리거나 나눠 받으세요'),
  );

  const root = h('div', {
    style: {
      display: 'flex', width: '1200px', height: '630px', backgroundColor: '#F4F1EA',
      padding: '78px', alignItems: 'center', fontFamily: 'NotoKR',
    },
  }, cover, right);

  return new ImageResponse(root, {
    width: 1200,
    height: 630,
    fonts: fonts.length ? fonts : undefined,
    // 한 번 만든 카드는 CDN에 오래 캐시 — 크롤러가 다시 가져올 때 즉시(콜드 스타트/타임아웃 방지).
    headers: { 'cache-control': 'public, max-age=86400, s-maxage=86400, immutable' },
  });
}

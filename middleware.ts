import { next } from '@vercel/edge';

/**
 * 동적 OG (링크 미리보기 카드) — ?book / ?invite 링크에 맞는 og:title·description·image 주입.
 *
 * ⚠️ 예전엔 "봇 UA일 때만" 메타를 줬는데, opengraph.xyz·실제 카톡 등 UA가 목록에 없으면
 *    기본 카드로 넘어갔다. 그래서 이제 **UA로 거르지 않고**, 실제 SPA HTML을 가져와
 *    메타 태그만 바꿔 돌려준다. 사람은 앱 그대로, 크롤러는 바뀐 메타를 읽는다.
 */
export const config = { matcher: '/' };

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

const esc = (s: string) =>
  (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function sb(path: string): Promise<any[] | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` },
    });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

async function rpc(fn: string, body: Record<string, unknown>): Promise<any[] | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}

type Meta = { title: string; desc: string; image: string; card: string };

// SPA HTML 안의 기존 메타 태그를 교체한다(index.html에 이미 있는 태그들).
function inject(htmlDoc: string, m: Meta): string {
  const t = esc(m.title), d = esc(m.desc), img = esc(m.image), card = esc(m.card);
  return htmlDoc
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
    .replace(/<meta[^>]*property="og:title"[^>]*>/i, `<meta property="og:title" content="${t}"/>`)
    .replace(/<meta[^>]*property="og:description"[^>]*>/i, `<meta property="og:description" content="${d}"/>`)
    .replace(/<meta[^>]*property="og:image"[^>]*>/i, `<meta property="og:image" content="${img}"/>`)
    .replace(/<meta[^>]*name="twitter:card"[^>]*>/i, `<meta name="twitter:card" content="${card}"/>`)
    .replace(/<meta[^>]*name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${t}"/>`)
    .replace(/<meta[^>]*name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${d}"/>`)
    .replace(/<meta[^>]*name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${img}"/>`);
}

export default async function middleware(request: Request) {
  const url = new URL(request.url);

  // 루프 방지: 아래에서 원본 SPA를 이 파라미터로 가져온다.
  if (url.searchParams.has('__raw')) return next();

  const bookId = url.searchParams.get('book');
  const invite = url.searchParams.get('invite');
  if (!bookId && !invite) return next(); // 일반 링크는 기본 메타 그대로

  const origin = url.origin;
  const defaultImage = `${origin}/og-image.png`;
  // 크롤러는 OG 이미지로 SVG를 대개 못 읽는다 → 래스터(jpg/png/webp/gif)만 허용, 아니면 기본 카드.
  const raster = (u?: string | null) =>
    u && /\.(jpe?g|png|webp|gif)(\?|$)/i.test(u) ? u : defaultImage;
  let meta: Meta | null = null;

  if (bookId) {
    const b = (await sb(`books?id=eq.${encodeURIComponent(bookId)}&select=title,author,cover_url&limit=1`))?.[0];
    if (b?.title) {
      meta = {
        title: `${b.title}${b.author ? ` — ${b.author}` : ''}`,
        desc: 'MOA에서 이 책을 빌리거나 나눠 받을 수 있어요.',
        image: raster(b.cover_url),
        // 실제 표지(세로형)면 작은 썸네일 카드, 기본 이미지로 폴백됐으면 큰 카드.
        card: raster(b.cover_url) === defaultImage ? 'summary_large_image' : 'summary',
      };
    }
  } else if (invite) {
    const c = (await rpc('community_preview', { p_token: invite }))?.[0];
    if (c?.name) {
      meta = {
        title: `‘${c.name}’ 커뮤니티 초대`,
        desc: `MOA에서 ${c.name} 멤버들과 책을 함께 나눠보세요${c.member_count ? ` · 멤버 ${c.member_count}명` : ''}.`,
        image: raster(c.cover_url),
        card: 'summary_large_image',
      };
    }
  }

  // 데이터를 못 읽으면 앱을 그대로 준다(기본 메타).
  if (!meta) return next();

  // 원본 SPA HTML을 가져와 메타만 교체.
  try {
    const raw = await fetch(`${origin}/?__raw=1`, { cache: 'no-store' });
    if (!raw.ok) return next();
    const htmlDoc = await raw.text();
    return new Response(inject(htmlDoc, meta), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=120' },
    });
  } catch {
    return next();
  }
}

import { next } from '@vercel/edge';

/**
 * 동적 OG (링크 미리보기 카드) — 카카오톡·페북 등 크롤러가 링크를 읽을 때,
 * URL(?book / ?invite)에 맞는 og:title·description·image 를 넣어준다.
 *
 * · 일반 사용자(브라우저)는 그대로 SPA를 받는다(next()). 크롤러만 메타 HTML을 받는다.
 * · og:image 는 실제 책 표지 / 커뮤니티 커버 URL. 없으면 기본 카드(og-image.png).
 * · Supabase REST 를 anon 키로 읽는다(공개 책/커뮤니티만 노출되면 되므로).
 */
export const config = { matcher: '/' };

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || '';
// ⚠️ 이 프로젝트의 anon 키 이름은 VITE_SUPABASE_PUBLISHABLE_KEY 다(ANON_KEY 아님).
const SUPABASE_ANON =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

// 링크 미리보기를 읽어가는 크롤러들
const BOT_RE = /facebookexternalhit|Facebot|kakaotalk|Twitterbot|Slackbot|TelegramBot|Discordbot|WhatsApp|LinkedInBot|Line|Pinterest|redditbot|Applebot|Google-InspectionTool|bingbot/i;

const esc = (s: string) =>
  (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function sb(path: string): Promise<any[] | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// 커뮤니티는 RLS로 anon 직접 조회가 막혀 있어(초대 미리보기용) SECURITY DEFINER RPC로 읽는다.
async function rpc(fn: string, body: Record<string, unknown>): Promise<any[] | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function page(meta: { title: string; desc: string; image: string; url: string; card: 'summary' | 'summary_large_image' }) {
  const { title, desc, image, url, card } = meta;
  return `<!doctype html><html lang="ko"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"/>
<meta property="og:title" content="${esc(title)}"/>
<meta property="og:description" content="${esc(desc)}"/>
<meta property="og:image" content="${esc(image)}"/>
<meta property="og:type" content="website"/>
<meta property="og:url" content="${esc(url)}"/>
<meta property="og:site_name" content="MOA"/>
<meta property="og:locale" content="ko_KR"/>
<meta name="twitter:card" content="${card}"/>
<meta name="twitter:title" content="${esc(title)}"/>
<meta name="twitter:description" content="${esc(desc)}"/>
<meta name="twitter:image" content="${esc(image)}"/>
</head><body>${esc(title)}</body></html>`;
}

export default async function middleware(request: Request) {
  const ua = request.headers.get('user-agent') || '';
  // 사람이 여는 요청은 건드리지 않는다 — SPA 그대로.
  if (!BOT_RE.test(ua)) return next();

  const url = new URL(request.url);
  const origin = url.origin;
  const defaultImage = `${origin}/og-image.png`;
  const bookId = url.searchParams.get('book');
  const invite = url.searchParams.get('invite');

  // 책 공유 카드
  if (bookId) {
    const rows = await sb(`books?id=eq.${encodeURIComponent(bookId)}&select=title,author,cover_url&limit=1`);
    const b = rows?.[0];
    if (b?.title) {
      return html(page({
        title: `${b.title}${b.author ? ` — ${b.author}` : ''}`,
        desc: 'MOA에서 이 책을 빌리거나 나눠 받을 수 있어요.',
        image: b.cover_url || defaultImage,
        url: request.url,
        card: b.cover_url ? 'summary' : 'summary_large_image', // 표지는 세로형이라 summary가 자연스럽다
      }));
    }
  }

  // 커뮤니티 초대 카드 — RLS 우회용 RPC로 미리보기 정보만 읽는다.
  if (invite) {
    const rows = await rpc('community_preview', { p_token: invite });
    const c = rows?.[0];
    if (c?.name) {
      return html(page({
        title: `‘${c.name}’ 커뮤니티 초대`,
        desc: `MOA에서 ${c.name} 멤버들과 책을 함께 나눠보세요${c.member_count ? ` · 멤버 ${c.member_count}명` : ''}.`,
        image: c.cover_url || defaultImage,
        url: request.url,
        card: c.cover_url ? 'summary_large_image' : 'summary_large_image',
      }));
    }
  }

  // 기본 카드 (그 외 모든 링크)
  return html(page({
    title: 'MOA | 함께 읽는 책장',
    desc: '싱가포르에서 이웃과 한국 책을 빌리고 나누고 사고파세요.',
    image: defaultImage,
    url: request.url,
    card: 'summary_large_image',
  }));
}

function html(body: string) {
  return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}

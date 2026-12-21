import { App } from '@capacitor/app';
import { isNative } from '@/lib/native';

/**
 * OTA — 앱의 웹 화면을 앱스토어 심사 없이 바꾼다(2026-12-22~, 1.0.2(25)부터).
 *
 * 플러그인은 @capgo/capacitor-updater 지만 **Capgo 클라우드는 쓰지 않는다**(수동 모드, 통계 전송 끔).
 * 번들은 Vercel 배포에 같이 실린다(scripts/ota-bundle.mjs): `/ota/manifest.json` + `/ota/<version>.zip`.
 *
 * 흐름: 앱 시작·다시 앞으로 올 때 manifest 확인 → 지금 버전보다 **새 것**이면 뒤에서 내려받아 `next`
 *       → 앱이 백그라운드로 가거나 다시 켜질 때 새 화면으로 바뀐다(쓰는 도중엔 안 바뀜).
 * 안전장치:
 *   · notifyAppReady — 새 번들이 첫 화면까지 못 가면 플러그인이 이전 번들로 자동 롤백
 *   · builtAt 비교 — 앱에 든 것보다 오래된 웹으로는 내려가지 않는다(앱스토어 새 빌드 직후 등)
 *   · minBuild — 네이티브가 바뀐 웹은 그 빌드 이상 앱만 받는다(package.json otaMinNativeBuild)
 *   · 한 번 실패한 버전은 다시 받지 않는다
 */
// 시뮬레이터 시험용으로만 바꾼다(VITE_OTA_MANIFEST_URL). 배포 빌드는 항상 운영 주소.
const MANIFEST_URL: string =
  (import.meta.env.VITE_OTA_MANIFEST_URL as string | undefined) || 'https://moabook.vercel.app/ota/manifest.json';
const CHECK_GAP_MS = 10 * 60 * 1000;

type Manifest = { version: string; builtAt: number; zip: string; checksum?: string; minBuild?: number };
type OwnId = { version: string; builtAt: number };

let lastCheck = 0;
let running = false;

/**
 * ⚠️ 플러그인 객체를 async 함수에서 **그대로 반환하면 안 된다** — Capacitor 플러그인은 어떤 속성이든
 * 네이티브 메서드로 받는 Proxy 라서, await 가 `.then` 을 찾는 순간 네이티브 'then' 호출이 되고 영영 안 끝난다
 * (2026-12-22 시뮬레이터에서 OTA 가 시작조차 안 되던 원인). 그래서 { u } 로 감싸서 넘긴다.
 */
const loadUpdater = async () => {
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    return { u: CapacitorUpdater };
  } catch {
    return null;
  }
};
type Updater = NonNullable<Awaited<ReturnType<typeof loadUpdater>>>['u'];

/** 지금 돌고 있는 웹 화면의 버전(빌드 때 dist/ota-id.json 으로 같이 들어감) */
const ownId = async (): Promise<OwnId | null> => {
  try {
    const r = await fetch('/ota-id.json', { cache: 'no-store' });
    return r.ok ? ((await r.json()) as OwnId) : null;
  } catch {
    return null;
  }
};

const check = async (Updater: Updater) => {
  if (running || Date.now() - lastCheck < CHECK_GAP_MS) return;
  running = true;
  lastCheck = Date.now();
  try {
    const [own, res, info] = await Promise.all([
      ownId(),
      fetch(`${MANIFEST_URL}?t=${Date.now()}`, { cache: 'no-store' }),
      App.getInfo(),
    ]);
    if (!res.ok) return;
    const m = (await res.json()) as Manifest;
    if (!m?.version || !m.zip) return;
    if (own && (own.version === m.version || m.builtAt <= own.builtAt)) return;
    if ((m.minBuild ?? 0) > (Number(info.build) || 0)) return;

    const { bundles } = await Updater.list();
    const prev = bundles.find((b) => b.version === m.version);
    if (prev?.status === 'error') return; // 실패했던 버전은 다시 받지 않는다
    const bundle =
      prev && prev.status !== 'downloading'
        ? prev
        : await Updater.download({
            url: new URL(m.zip, MANIFEST_URL).toString(),
            version: m.version,
            checksum: m.checksum,
          });
    await Updater.next({ id: bundle.id });
  } catch {
    // 네트워크 실패 등 — 다음 확인 때 다시
  } finally {
    running = false;
  }
};

export const initOta = async () => {
  if (!isNative) return;
  const loaded = await loadUpdater();
  if (!loaded) return;
  const Updater = loaded.u;
  try {
    // "이 번들 정상" — 제때 안 부르면 플러그인이 방금 적용한 번들을 이전 것으로 되돌린다
    await Updater.notifyAppReady();
  } catch {
    return; // 플러그인이 없는 옛 빌드
  }
  void check(Updater);
  App.addListener('resume', () => void check(Updater));
};

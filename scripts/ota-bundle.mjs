#!/usr/bin/env node
/**
 * OTA(앱 웹 화면 무심사 업데이트) 번들 만들기 — `npm run build` 뒤에 자동으로 돈다(postbuild).
 *
 * 항상:   dist/ota-id.json   = { version, builtAt }  ← 이 웹 화면의 버전. 앱이 "지금 내가 어떤 버전인지" 읽는다.
 * Vercel: dist/ota/<version>.zip + dist/ota/manifest.json ← 앱이 확인하는 최신 버전 안내.
 *         (로컬 빌드에서는 만들지 않는다 — `cap sync` 로 앱 안에 zip 이 통째로 들어가면 안 되므로.
 *          로컬에서 시험하려면 OTA_BUNDLE=1 npm run build)
 *
 * version = dist 파일 내용의 해시 → 웹 내용이 같으면 같은 버전(문서만 바뀐 푸시는 앱이 다시 받지 않는다).
 * minBuild = package.json 의 otaMinNativeBuild. 네이티브(플러그인·권한)가 바뀌어 새 앱스토어 빌드가
 *            필요해지면 그 빌드 번호로 올린다 → 옛 앱은 새 웹을 받지 않는다(없는 플러그인을 부르다 죽지 않게).
 * 앱 쪽: src/lib/ota.ts · 설명: docs/NATIVE_APP.md "OTA 업데이트"
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, rmSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { zipSync } from 'fflate';

const DIST = 'dist';
if (!existsSync(join(DIST, 'index.html'))) {
  console.error('[ota] dist/index.html 이 없습니다 — vite build 가 먼저 돌아야 합니다');
  process.exit(1);
}

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

// 이전 산출물은 지운다(로컬에서 OTA_BUNDLE=1 로 여러 번 빌드할 때)
rmSync(join(DIST, 'ota'), { recursive: true, force: true });
rmSync(join(DIST, 'ota-id.json'), { force: true });

const files = walk(DIST)
  .map((p) => relative(DIST, p).split(sep).join('/'))
  .sort();

const h = createHash('sha256');
for (const f of files) {
  h.update(f);
  h.update(readFileSync(join(DIST, f)));
}
const version = h.digest('hex').slice(0, 16);
const builtAt = Date.now();
const idJson = JSON.stringify({ version, builtAt });
writeFileSync(join(DIST, 'ota-id.json'), idJson);

const wantZip = process.env.VERCEL === '1' || process.env.OTA_BUNDLE === '1';
if (!wantZip) {
  console.log(`[ota] version ${version} (zip 생략 — 로컬 빌드)`);
  process.exit(0);
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const minBuild = Number(pkg.otaMinNativeBuild) || 0;

// zip 루트에 index.html (ota-id.json 포함 — 받은 앱이 자기 버전을 알 수 있게)
const entries = {};
for (const f of [...files, 'ota-id.json']) entries[f] = readFileSync(join(DIST, f));
const zip = zipSync(entries, { level: 9 });
const checksum = createHash('sha256').update(zip).digest('hex');

mkdirSync(join(DIST, 'ota'), { recursive: true });
writeFileSync(join(DIST, 'ota', `${version}.zip`), zip);
writeFileSync(
  join(DIST, 'ota', 'manifest.json'),
  JSON.stringify({ version, builtAt, zip: `${version}.zip`, checksum, minBuild }, null, 2),
);
console.log(`[ota] version ${version} · zip ${(zip.length / 1024 / 1024).toFixed(1)}MB · minBuild ${minBuild}`);

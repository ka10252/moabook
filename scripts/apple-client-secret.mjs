#!/usr/bin/env node
/**
 * Supabase Apple provider 의 "Secret Key (for OAuth)" 에 넣을 **client secret JWT** 를 만든다.
 *
 * 왜 필요한가: 그 칸은 .p8 파일 내용을 그대로 받는 칸이 아니다. .p8 개인키로 **서명한 JWT**
 * 를 받는다. Apple 은 이 토큰의 유효기간을 **최대 6개월(15777000초)** 로 제한하므로,
 * 만료 전에 다시 만들어 Supabase 에 갈아끼워야 한다. 안 하면 그날부터 Apple 로그인이 죽는다.
 * → 일회용 명령이 아니라 레포에 남겨두는 스크립트인 이유다.
 *
 * ⚠️ 키를 헷갈리지 말 것. 이 프로젝트에는 .p8 이 두 종류다.
 *      - APNs(푸시)용  : supabase/AuthKey_*.p8  ← 이건 아니다
 *      - Sign in with Apple 용 : Apple Developer > Keys 에서 "Sign In with Apple" 체크하고 만든 키
 *    서로 바꿔 넣으면 로그인도 푸시도 안 된다.
 *
 * ⚠️ 출력된 JWT 도 비밀이다. 채팅·이슈·커밋에 붙여넣지 말 것.
 *
 * 사용법:
 *   node scripts/apple-client-secret.mjs \
 *     --key ~/Downloads/AuthKey_XXXXXXXXXX.p8 \
 *     --team 32V76LWQJH \
 *     --kid XXXXXXXXXX \
 *     --sid app.moabook.web
 *
 *   --sid 는 Apple Developer 에서 만든 **Services ID**(웹 OAuth 용 client id)다.
 *   App ID(app.moabook)가 아니다.
 */
import { readFileSync } from 'node:fs';
import { createSign, createPrivateKey } from 'node:crypto';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, [])
);

const { key: keyPath, team: teamId, kid: keyId, sid: servicesId } = args;
if (!keyPath || !teamId || !keyId || !servicesId) {
  console.error('필요: --key <.p8 경로> --team <Team ID> --kid <Key ID> --sid <Services ID>');
  process.exit(1);
}

const b64url = (buf) =>
  Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const now = Math.floor(Date.now() / 1000);
const SIX_MONTHS = 15777000; // Apple 이 허용하는 상한. 넘기면 invalid_client 로 거부된다.

const header = { alg: 'ES256', kid: keyId };
const payload = {
  iss: teamId,
  iat: now,
  exp: now + SIX_MONTHS,
  aud: 'https://appleid.apple.com',
  sub: servicesId, // Apple 이 보는 client_id = Services ID
};

const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;

// ES256 은 서명이 raw R||S 여야 한다. Node 기본은 DER 이라 ieee-p1363 을 명시한다.
// (DER 로 넣으면 Apple 이 조용히 invalid_client 를 돌려준다 — 원인 찾기 어려운 함정이다)
const privateKey = createPrivateKey(readFileSync(keyPath, 'utf8'));
const signer = createSign('SHA256');
signer.update(signingInput);
signer.end();
const signature = signer.sign({ key: privateKey, dsaEncoding: 'ieee-p1363' });

const jwt = `${signingInput}.${b64url(signature)}`;

console.log(jwt);
console.error(''); // 아래 안내는 stderr 로 — 파이프로 넘겨도 토큰만 깨끗이 나가게
console.error(`만료: ${new Date((now + SIX_MONTHS) * 1000).toISOString().slice(0, 10)}`);
console.error('Supabase > Authentication > Providers > Apple > Secret Key (for OAuth) 에 붙여넣으세요.');
console.error('만료일 전에 이 스크립트를 다시 돌려 갈아끼워야 Apple 로그인이 안 끊깁니다.');

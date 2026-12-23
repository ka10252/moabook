# 네이티브 앱 (F11) — iOS · Android

> 방식: **Capacitor 8**. 지금 웹앱(Vite + React + Phaser)을 그대로 네이티브 셸에 담는다.
> React Native는 전면 재작성이라 해당 없다.
> 시작: 2026-08-19

---

## 1. 지금까지 된 것

```
capacitor.config.ts          앱 id/이름/webDir + 스플래시·키보드 설정
src/lib/native.ts            isNative 판별 + 상태바·스플래시·안드로이드 뒤로가기
src/main.tsx                 네이티브에서만 초기화 호출
src/index.css                .safe-top / .safe-bottom (노치·홈 인디케이터)
android/  ios/               플랫폼 프로젝트 생성 완료 (cap add)
```

**npm 스크립트**
```bash
npm run native:sync      # 웹 빌드 → 네이티브로 복사
npm run native:ios       # 빌드 + 복사 + Xcode 열기
npm run native:android   # 빌드 + 복사 + Android Studio 열기
```

CocoaPods는 **필요 없다.** Capacitor 8은 Swift Package Manager를 쓴다.

### 손댄 이유가 있는 것들

- **서비스워커 리로드 로직을 네이티브에서 끈다** (`main.tsx`)
  앱은 번들을 파일로 들고 있어 "새 배포로 갈아타기"가 없고, 웹뷰의 서비스워커 지원이
  불안정해 `controllerchange`가 엉뚱하게 떠 **무한 새로고침**이 될 수 있다.
- **스플래시를 코드에서 내린다** (`launchAutoHide: false`)
  자동으로 내리면 React가 첫 화면을 그리기 전에 흰 화면이 한 번 보인다 — PWA에서 이미 겪었다.
- **키보드가 웹뷰를 밀지 않게 한다** (`resize: 'none'`)
  밀면 하단 탭바가 같이 올라와 게시판·채팅 입력 중에 탭바가 화면 중간에 뜬다.
- **안전영역은 한 규칙으로 웹·앱을 같이 덮는다**
  웹에서는 `env(safe-area-inset-*)`가 0이라 변화가 없다.
  ⚠️ 탭바는 `h-20` → `min-h-20`으로 바꿨다. 고정 높이에 padding만 더하면 안쪽이 눌린다.
- **안드로이드 하드웨어 뒤로가기를 히스토리와 연결했다** (`initAndroidBackButton`)
  우리 오버레이는 `useBackClose`가 history를 쌓아 닫는다. Capacitor의 `backButton`은
  history와 **별개로** 오므로, 그냥 두면 모달이 떠 있는데 앱이 종료된다.

---

## 2. 남은 것 — 큰 것부터

### 2.1 🔴 푸시 재작업 (가장 큼)

지금은 **Web Push(VAPID) + 서비스워커 + `send-push` 엣지 함수**다.
네이티브는 **APNs(iOS) / FCM(Android)** 토큰이라 채널이 다르다.

해야 할 것
- `push_subscriptions`에 **토큰 종류 구분** 추가 (`web` | `apns` | `fcm`)
- `send-push`가 종류에 따라 갈라 보내게 수정
- `@capacitor/push-notifications` 붙이고 토큰 등록 흐름 작성
- Firebase 프로젝트 + APNs 인증키(Apple Developer) 발급

⚠️ **웹 푸시를 깨뜨리지 않아야 한다.** 지금 실유저는 웹(PWA)에 있다.

### 2.2 🔴 Apple 심사 4.2 (Minimum Functionality)

웹을 감싸기만 한 앱은 **반려된다.** 네이티브 기능이 최소 하나 필요하다.

**후보 (결정 필요)**
| 후보 | 이 앱에 맞는가 | 비용 |
|---|---|---|
| **카메라로 표지 촬영** | 책을 올릴 때 실물이 손에 있다 — 가장 자연스럽다. 등록 화면 D안과 겹친다 | 중 |
| 네이티브 푸시 | 어차피 2.1에서 한다 | (포함) |
| 공유 시트 | "이 책 봐봐"를 카톡으로 보내는 흐름 | 소 |
| 생체인증 로그인 | 있으면 좋지만 이 앱의 정체성과는 무관 | 소 |

**권장: 카메라 + 공유 시트.** 카메라는 `docs/BACKLOG.md` F23의 D안(표지 사진으로 등록 시작)과
같은 기능이라 **두 문제가 한 번에 풀린다.**

### 2.3 🟡 인증 리다이렉트 → 딥링크

앱에서는 페이지가 `capacitor://`로 열린다. 그런데 **이메일 인증·비밀번호 재설정**은
메일 링크를 눌러 웹 주소로 돌아온다 → 앱으로 다시 들여보내야 한다.

- Universal Links(iOS) / App Links(Android) 설정
- Supabase Auth의 redirect URL에 앱 스킴 추가
- `@capacitor/app`의 `appUrlOpen` 리스너에서 토큰을 받아 세션 복원

⚠️ 이걸 안 하면 **앱에서 가입한 사람이 이메일 인증을 마칠 수 없다.** 치명적이다.

### 2.4 🟡 Phaser(가상공간) 웹뷰 확인

가상 커뮤니티룸이 Phaser 4 캔버스다. 웹뷰에서
- 프레임이 떨어지지 않는지
- 멀티터치(핀치)와 스크롤이 충돌하지 않는지
- 메모리 때문에 백그라운드에서 죽지 않는지

를 실기로 봐야 한다. 인터뷰상 가상룸 사용 동기는 낮으니, **너무 느리면 앱에서는
진입을 감추는 것도 선택지**다.

### 2.5 🟢 스토어 제출 준비물

`docs/STORE_RELEASE_CHECKLIST.md`에 이미 정리돼 있다. 요약하면
아이콘·스플래시 에셋, 스크린샷, 개인정보 처리방침 URL(있음), 데이터 수집 신고(App Privacy),
연령 등급, 테스트 계정.

---

## 3. 이 컴퓨터에 없어서 지금 못 하는 것

빌드·실기 확인은 아래를 설치해야 한다. **코드 작업은 설치 없이도 계속할 수 있다.**

| 필요 | 상태 | 무엇에 쓰나 |
|---|---|---|
| **Xcode** | ❌ 없음 (Command Line Tools만) | iOS 빌드·시뮬레이터·제출 |
| **Android Studio + SDK** | ❌ 없음 | Android 빌드·에뮬레이터 |
| Java 20 | ✅ 있음 | (Gradle은 17을 권장 — 문제 시 17로) |
| CocoaPods | 불필요 | Capacitor 8은 SPM |

설치 후
```bash
npm run native:android   # Android Studio 열림 → Run
npm run native:ios       # Xcode 열림 → 서명 팀 지정 후 Run
```

---

## 4. android/ · ios/ 를 커밋하는 이유

지우고 다시 만들 수 있지만, **서명 설정·권한 문구·아이콘·딥링크 설정이 이 폴더에 들어간다.**
`cap add`를 다시 하면 그게 전부 날아간다. 그래서 폴더는 커밋하고,
**빌드 산물과 웹 자산 복사본만** `.gitignore`에 넣었다(`android/app/src/main/assets/public/`,
`ios/App/App/public/` 등 — 이건 `cap sync`가 매번 다시 만든다).

---

## 5. 검증 현황 (2026-08-19)

### 딥링크 — 전 구간 동작 확인 ✅
`xcrun simctl launch --console-pty` 로그에서 끝까지 확인했다:

```
⚡️  TO JS {"url":"moabook://space", ...}      Capacitor → JS
⚡️  [log] - [deeplink] 받음: moabook://space   우리 핸들러 진입
⚡️  [log] - [deeplink] 이동: /space            경로 결정
⚡️  [log] - Phaser v4.2.1 (WebGL | Web Audio)  /space 가 실제로 로드됨
```

### ⚠️ 여기서 오래 헤맸다 — 헤드리스 시뮬레이터
`xcrun simctl boot` 만으로는 **Simulator.app UI가 없는 헤드리스 상태**가 된다.
그 상태에서는 iOS가 `scene(_:openURLContexts:)` 를 **호출하지 않는다.**
`simctl openurl` 은 성공을 반환하는데 앱은 아무것도 못 받는다 — 조용히 실패한다.

**딥링크를 시험할 땐 반드시 UI를 먼저 띄운다:**
```bash
open -a Simulator
xcrun simctl boot <UDID>          # 이미 부팅됐으면 405 에러 — 무시해도 된다
xcrun simctl launch --console-pty <UDID> app.moabook
xcrun simctl openurl <UDID> "moabook://space"
```

같은 이유로 **Safari 웹 인스펙터에도 기기가 안 뜬다.** Safari는 살아있는 웹뷰가
있을 때만 목록에 띄운다 — 시뮬레이터가 꺼져 있거나 앱이 안 돌면 아무것도 안 보인다.
메뉴에서 찾을 이름은 `Simulator`가 아니라 **기기 이름**(예: `iPhone 17`)이다.

### 웹뷰 로그 보기
`ios.webContentsDebuggingEnabled: true` 를 켜면 `console.log` 가
`⚡️ [log] -` 로 `--console-pty` 에 나온다.
⚠️ Capacitor 8은 SPM xcframework라 `#if DEBUG` 자동 판단이 안 먹는다 — 명시해야 한다.
**배포 전 되돌릴 것** → `docs/STORE_RELEASE_CHECKLIST.md`

### 그 밖에 확인됨
- **iOS 빌드** — `** BUILD SUCCEEDED **`. CocoaPods 불필요(SPM).
- **네이티브 초기화** — `KeyboardPlugin: no resize` · `StatusBar setStyle` ·
  `SplashScreen hide` · `App getLaunchUrl` · `App addListener`
- **안전영역** — 상태바 영역 `#F4F1EA`, 홈 인디케이터 영역 `#FAF8F3`. 잘림 없음.
- **URL 스킴** — 빌드본 `Info.plist`에 `moabook` 등록. 미등록 스킴은 OS가 거부.
- **파서** — `npm run test:deeplink` 10/10.

### 아직 안 한 것
- **실제 인증 메일 흐름** — 앱에서 가입 → 메일 링크 탭. 스킴 배선은 확인됐으니
  Supabase Redirect URLs 등록(완료)과 함께 동작할 것으로 보이나, 실제로는 안 해봤다.
- **Android** 동일 확인.

## OTA 업데이트 — 현재 꺼짐 (1.0.2(27)에서 제거)
**지금은 앱에 OTA가 없다.** 앱 화면은 앱스토어 빌드로만 바뀐다.

- **경과**: 빌드 25·26에 아래 구조로 넣었다(커밋 cfb319b, 시뮬레이터 확인 완료). 그런데 1.0.2(24)가 심사 **5.6**("심사 중 기능을 숨김")으로 리젝돼서, 빌드 27에서 플러그인·`src/lib/ota.ts`·`scripts/ota-bundle.mjs`·vercel 헤더를 모두 뺐다. 25·26은 출시되지 않았다.
- **다시 넣을 때(1.0.3 이후 계획)**
  1. `git show cfb319b`에서 파일을 되살린다(`src/lib/ota.ts`, `scripts/ota-bundle.mjs`, main.tsx 호출, capacitor.config 플러그인·설정, vercel 헤더, `otaMinNativeBuild`, fflate).
  2. **심사 메모(App Review Notes)에 처음부터 밝힌다**: 자체 서버에서 JS/HTML/CSS만 받는다, 버그 수정·작은 화면 수정에만 쓴다, 새 기능은 심사를 거친다(가이드라인 2.5.2, DPLA 3.3.1(B)).
  3. 심사자만 업데이트를 못 받게 막는 식(Apple IP 차단 등)은 쓰지 않는다 — 그 자체가 5.6 위반.
  4. OTA로는 새 기능을 내보내지 않는다.

### (참고) 빌드 25·26의 구조

- **구성**: 플러그인 `@capgo/capacitor-updater`를 **수동 모드 + 자체 서버**로 쓴다. Capgo 클라우드(유료)는 쓰지 않는다.
  - `capacitor.config.ts`: `autoUpdate: false`(Capgo 서버에 스스로 묻지 않음), `statsUrl: ''`(통계 전송 끔), `appReadyTimeout: 15000`.
  - 빌드: `npm run build` = `vite build && node scripts/ota-bundle.mjs`.
    - 항상 `dist/ota-id.json`(`{version, builtAt}`, version = dist 내용 해시)을 만든다.
    - **Vercel에서만**(`VERCEL=1`) `dist/ota/<version>.zip` + `dist/ota/manifest.json`을 만든다.
    - 로컬 빌드에는 zip이 없다. `cap sync`로 zip이 앱 안에 들어가면 안 되기 때문이다.
  - 앱: `src/lib/ota.ts`. 앱 시작 때와 다시 앞으로 올 때(10분 간격) `https://moabook.vercel.app/ota/manifest.json`을 확인한다.
    - 새 버전이면 `download` 후 `next` → 다음 백그라운드나 재시작 때 적용된다.
- **안전장치**
  - 새 번들이 15초 안에 `notifyAppReady`를 못 부르면 이전 번들로 자동 롤백한다.
  - manifest의 `builtAt`이 지금 돌고 있는 웹보다 오래됐으면 받지 않는다(앱스토어 새 빌드 직후 옛 웹으로 내려가지 않음).
  - 실패했던 버전은 다시 받지 않는다.
  - 앱스토어로 새 앱이 깔리면 받아둔 번들을 지운다(`resetWhenUpdate` 기본값).
- ⚠️ **네이티브를 바꿀 때**(플러그인 추가·권한·Info.plist 등):
  1. 새 앱스토어 빌드 번호를 정한다.
  2. `package.json`의 `otaMinNativeBuild`를 그 번호로 올린다. 그러면 옛 앱은 새 웹을 받지 않는다(없는 플러그인을 부르다 죽지 않게).
  3. 새 플러그인은 `capacitor.config.ts`의 `ios.includePlugins`에도 추가한다.
- ⚠️ **Capacitor 플러그인 객체를 async 함수에서 그대로 반환하지 말 것.** Proxy라서 `await`가 `.then`을 네이티브 호출로 보내고 영영 안 끝난다. `{ u: Plugin }`처럼 감싼다(`ota.ts` 주석).
- **시험(시뮬레이터)**
  1. `VITE_OTA_MANIFEST_URL=http://localhost:8765/ota/manifest.json npm run build` → `cap sync` → 설치.
  2. 표시를 넣은 새 빌드를 `OTA_BUNDLE=1 node scripts/ota-bundle.mjs`로 묶어 CORS 허용 로컬 서버(8765)에 둔다.
  3. 앱 재시작 → 다른 앱으로 갔다가 돌아오면 바뀐다.
  4. 2026-12-22에 다운로드·적용·롤백 없음까지 확인했다.
- **Apple 규정**: 웹(JS/CSS)만 바뀌고 앱의 주된 목적을 바꾸지 않는 한 허용된다. 새 네이티브 기능은 여전히 심사가 필요하다.
- **옛 앱(1.0.1, 1.0.2(24))** 에는 플러그인이 없어 OTA를 못 받는다. 앱스토어 업데이트 후부터 적용된다.

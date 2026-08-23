# App Store 제출 가이드 (모아북 / app.moabook)

> "어디에 무엇을 넣는지" 순서대로. 도구는 3곳뿐:
> **① Apple Developer**(developer.apple.com/account) · **② Xcode** · **③ App Store Connect**(appstoreconnect.apple.com)

---

## ① Apple Developer 사이트 — 키/식별자 (한 번만)

`developer.apple.com/account` → **Certificates, Identifiers & Profiles**

- **Identifiers**: Bundle ID `app.moabook` 등록. (Xcode 자동 서명이 대신 만들어주기도 함 — 없으면 Xcode가 등록)
- **Keys → +** : **Apple Push Notifications service (APNs)** 키 생성 → `.p8` **다운로드(딱 한 번만 됨)** + **Key ID**, **Team ID** 기록.
  - 용도: 푸시를 서버(Supabase Edge/`send-push`)에서 APNs로 보낼 때 필요. 앱 "제출" 자체엔 필수 아님 → 푸시를 실제로 켤 때 설정.
- 인증서/프로파일: **수동으로 안 만든다.** Xcode 자동 서명이 배포 인증서 + App Store 프로파일을 알아서 처리.

---

## ② Xcode — 빌드 서명 & 업로드

`npx cap open ios` 로 열기.

1. **Signing & Capabilities** (App 타겟)
   - Team: **유료 개발자 팀 선택**
   - Bundle Identifier: `app.moabook`
   - **Automatically manage signing** 체크
   - Capabilities: **Push Notifications** 있는지 확인(현재 `App.entitlements`에 `aps-environment` 있음 ✓)
2. **General → Identity**
   - Version(마케팅 버전): `1.0.0`
   - Build: `1` (재업로드마다 +1)
3. (권장) **Info.plist에 암호화 면제 플래그 추가** → 업로드 때마다 뜨는 수출규정 질문 스킵:
   ```xml
   <key>ITSAppUsesNonExemptEncryption</key>
   <false/>
   ```
   (HTTPS/표준 암호화만 쓰므로 면제. 현재 이 키가 없어 매번 물어봄)
4. 상단 기기 선택 = **Any iOS Device (arm64)** → **Product → Archive**
5. Organizer 창 → **Distribute App → App Store Connect → Upload**
6. 업로드 후 App Store Connect에서 빌드 "처리 중"(수 분~1시간). 처리되면 버전/TestFlight에 나타남.

> 빌드 전 웹 최신 반영: `npm run build && npx cap sync ios` 먼저.

---

## ③ App Store Connect — 앱 생성 & 메타데이터 입력

`appstoreconnect.apple.com`

### 3-0. 앱 생성
**나의 앱 → (+) → 신규 앱**
- 플랫폼: iOS / 이름: **모아북**(스토어 내 유일해야 함) / 기본 언어: 한국어
- Bundle ID: `app.moabook` / SKU: 임의(예: `moabook-001`) / 사용자 액세스: 전체

### 3-1. 앱 정보 (좌측 **앱 정보 / App Information**) — 버전 무관 공통
| 넣을 것 | 위치·비고 |
|---|---|
| 부제(Subtitle) | 30자, 예: "함께 만드는 우리 동네 책장" |
| **카테고리** | 기본 **도서(Books)**, 보조 **소셜 네트워킹**(선택) |
| **개인정보 처리방침 URL** | `https://moabook.vercel.app/privacy` (필수) |
| 콘텐츠 권리 | 제3자 콘텐츠 포함 여부 → 아니오 |

### 3-2. 앱 개인정보 보호 (**App Privacy**) — 필수 설문
"데이터 수집" = 예 → 아래 유형 체크(대략):
- **연락처 정보**: 이메일 주소, 이름(닉네임)
- **사용자 콘텐츠**: 사진(책 표지), 채팅/게시글 등 기타 사용자 콘텐츠
- **식별자**: 사용자 ID, (푸시)디바이스 토큰
- **위치**: 대략적 위치(거주 권역) — 정밀 위치는 **아니오**
- **사용 데이터/진단**: 트래킹용 아님 → "앱 기능"용으로 표시, **App Tracking(추적) 아니오**
- 각 항목: "사용자에게 연결됨" 여부는 로그인 기반이라 대부분 **예(연결됨)**

### 3-3. 가격 및 사용 가능 여부 (**Pricing and Availability**)
- 가격: **무료** / 국가: 싱가포르(+한국 등 원하는 국가)

### 3-4. 버전별 페이지 (**iOS 앱 → 1.0 제출 준비 중**)
| 넣을 것 | 비고 |
|---|---|
| **스크린샷** | **6.9″ 아이폰 필수**(예: iPhone 17 Pro Max), 6.5″ 있으면 좋음. 각 1~10장. 시뮬레이터 스샷 활용 가능(`xcrun simctl io … screenshot`) |
| **프로모션 텍스트** | 수시 변경 가능(선택) |
| **설명(Description)** | 앱 소개 본문 |
| **키워드** | 쉼표구분, 예: 책,중고책,책공유,도서,대여,동네 |
| **지원 URL** | 필수(예: 소개/문의 페이지 또는 인스타 링크) |
| 마케팅 URL | 선택 |
| **빌드** | ②에서 올린 빌드 연결 |
| **App Store 아이콘** | 1024×1024, 알파 없음(보통 Xcode 에셋에서 자동) |
| **앱 심사 정보(App Review Information)** | 연락처 + **데모 계정(로그인 이메일/비번)** ← 로그인 필수 앱이라 **반드시**. "비고"에 **신고·차단 기능 있음(UGC)** 명시 |
| 버전 출시 | 수동 출시 권장(승인 후 내가 버튼) |

### 3-5. 연령 등급 (앱 정보 내 설문)
- 폭력/성인 콘텐츠 없음 → 대체로 4+/12+. **사용자 생성 콘텐츠(채팅·게시판)** 문항에 정직하게 → 신고·차단 있으니 통과 가능.

### 3-6. 제출
- 우상단 **"심사에 제출"**. (수출규정 질문이 뜨면 면제 — ③3 플래그 넣었으면 안 뜸)

---

## ⚠️ 심사 리스크 & 대비 (모아북 특성)
- **UGC(가이드 1.2)**: 채팅·커뮤니티가 있어 Apple은 ①부적절 콘텐츠 신고 ②사용자 차단 ③약관 동의 ④악성 사용자 조치를 요구. → **이미 신고·차단 있음** → 심사 비고에 명시.
- **로그인 필수**: 데모 계정 없으면 즉시 반려. 전용 테스트 계정 하나 만들어 제공.
- **푸시**: 제출엔 필수 아님. 실제 작동은 ①APNs 키 + 서버 설정 후.
- **딥링크/이메일 인증**: 앱은 `capacitor://`라 이메일 인증·비번 재설정이 딥링크로 앱에 돌아와야 함(docs/NATIVE_APP.md) — 심사 전 TestFlight로 이 흐름 확인.

## 준비물 체크박스
- [ ] APNs .p8 키 (+Key ID/Team ID)  ※푸시 켤 때
- [ ] Info.plist `ITSAppUsesNonExemptEncryption=false`
- [ ] 6.9″ 스크린샷 세트
- [ ] 1024 아이콘
- [ ] 설명/키워드/지원 URL
- [ ] 개인정보 처리방침 URL (있음)
- [ ] App Privacy 설문 완료
- [ ] 데모 계정(리뷰어용)
- [ ] 심사 비고: 신고·차단(UGC) 명시

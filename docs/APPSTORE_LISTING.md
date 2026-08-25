# App Store 등재 텍스트 (초안)

> 작성 2026-08-24 · 앱 이름 **Moabook** 확정 · 복사·붙여넣기용
> 글자수 제한은 App Store Connect에서 최종 확인할 것. 아래 카운트는 작성 시점 기준.

---

## 0. 언어 설정 — 먼저 정할 것

**기본 언어(Primary Language) = English (U.S.)**, **한국어 로컬라이제이션 추가**를 권장한다.

- 이름을 `Moabook`(영문)으로 가는 이상 기본 언어가 영어인 편이 자연스럽다.
- 싱가포르 스토어프론트는 영어권이라, 기본 언어가 한국어면 영어 사용자에게 한글 설명이 노출된다.
- 앱 스토어 설명은 **기기 언어**를 따라간다 → 한국어 기기 유저는 한국어 로컬라이제이션을 본다. 둘 다 넣으면 양쪽 다 커버된다.
- ⚠️ 기본 언어는 앱 생성 후 **변경이 까다롭다.** 앱 만들기 전에 확정할 것.

### 홈 화면 이름도 바꿀지 결정
현재 홈 화면에 뜨는 이름은 **모아북**이다 (`ios/App/App/Info.plist` 의 `CFBundleDisplayName`, `capacitor.config.ts` 의 `appName`).
스토어 이름과 통일하려면 두 곳 다 `Moabook` 으로 바꾼다. 한국인 타깃이라 한글 이름을 유지하는 것도 선택지다.

---

## 1. 앱 정보 (버전 무관 공통)

| 항목 | 값 |
|---|---|
| 이름 (EN) | `Moabook` |
| 이름 (KO) | `Moabook 모아북` — 한글 검색어를 이름에 태울 수 있다. 30자 이내 |
| 기본 카테고리 | **도서 (Books)** |
| 보조 카테고리 | 소셜 네트워킹 (Social Networking) |
| 개인정보 처리방침 URL | `https://<도메인>/privacy` |
| 지원 URL | ⚠️ **아직 없음** — 아래 §6 참고 |
| 콘텐츠 권리 | 제3자 콘텐츠 포함 → **아니오** |
| 가격 | 무료 |
| 배포 국가 | 싱가포르 · 대한민국 (필요 시 확대) |

---

## 2. 부제 (Subtitle) — 30자

**EN**: `Borrow Korean books nearby` (26)
- 대안 A: `Your neighbors' Korean books` (28)
- 대안 B: `Share Korean books next door` (28)

**KO**: `이웃의 한국 책, 빌려 읽기` (14)
- 대안 A: `우리 동네 한국 책장을 하나로` (16)
- 대안 B: `한국 책, 이웃에게 빌리고 나누고` (17)

---

## 3. 키워드 — 100자, 쉼표 구분, **공백 금지**

앱 이름·부제에 이미 들어간 단어는 넣지 않는다 (별도로 색인된다).

**EN** (89자)
```
books,korean,lending,borrow,library,neighbor,secondhand,swap,share,expat,reading,bookclub
```

**KO** (91자)
```
한국책,책공유,책대여,중고책,도서교환,싱가포르,유학생,책장,독서,동네,커뮤니티,책나눔,헌책,교환,한인,책모임,빌려주기
```

---

## 4. 프로모션 텍스트 — 170자 (심사 없이 언제든 교체 가능)

**EN**
```
Looking for a Korean book in Singapore? Chances are a neighbor already has it on their shelf. Add it to your wishlist and we'll tell you the moment it shows up.
```

**KO**
```
싱가포르에서 한국 책 읽고 싶을 때. 이웃의 책장에는 이미 그 책이 꽂혀 있을지도 모릅니다. 위시리스트에 담아두면 그 책을 가진 이웃이 나타났을 때 알려드려요.
```

---

## 5. 설명 (Description) — 4000자

### 5-1. 한국어

```
싱가포르에서 한국 책, 어디서 구하세요?

전자도서관에도 없는 소설, 다시 읽고 싶은 에세이.
한국에서 사 오기엔 무겁고, 여기서 사기엔 비쌉니다.
그런데 옆집 이웃의 책장에는 이미 그 책이 꽂혀 있을지도 모릅니다.

Moabook은 흩어져 있는 우리의 책장을 하나로 모읍니다.


■ 내 책장을 등록하세요
제목만 검색하면 표지·저자·소개가 자동으로 채워집니다.
사진 한 장 찍으면 등록 끝. 빌려주기 · 나눔 · 판매 중 원하는 방식을 고르세요.

■ 읽고 싶은 책은 위시리스트에
담아두면 그 책을 가진 이웃이 나타났을 때 알려드립니다.
기다리는 동안 무엇을 할 필요가 없습니다.

■ 가까운 이웃부터 보여줍니다
같은 동네, 같은 캠퍼스. 만나기 편한 사람의 책이 먼저 뜹니다.

■ 우리끼리의 책장, 커뮤니티
학교·교회·독서모임 단위로 커뮤니티를 만들고 멤버들의 책을 한 서가에 모으세요.
초대 코드를 받은 사람만 들어올 수 있습니다.

■ 픽셀 도서관에서 만나요
커뮤니티룸에 내 캐릭터로 입장해 다른 멤버와 인사하고,
지금 읽는 책을 머리 위에 띄워두세요. 책 이야기는 거기서 시작됩니다.

■ 안심하고 주고받으세요
학교 이메일 인증 배지 · 완료 거래 수 · 신고와 차단.
약속은 앱 안 채팅으로 잡고, 반납일은 앱이 대신 챙깁니다.


책은 한 번 읽히고 나면 책장에서 잠듭니다.
이웃에게 건네는 순간 다시 살아납니다.

Moabook — 우리 동네의 책장을 하나로.
```

### 5-2. English

```
Where do you find Korean books in Singapore?

The novel that isn't in any e-library. The essay you want to reread.
Too heavy to fly in, too expensive to buy here.
And yet it may already be sitting on a neighbor's shelf.

Moabook brings those scattered shelves together.


■ Put your books on the shelf
Search the title and the cover, author and blurb fill themselves in.
One photo and you're done. Choose to lend, give away, or sell.

■ Wishlist what you want to read
We'll let you know the moment a neighbor with that book appears.
Nothing to do but wait.

■ Neighbors first
Same district, same campus. The people you can actually meet come first.

■ Communities — a shelf just for your group
Create one for your school, church, or book club and gather every member's
books onto a single shelf. Invite code required to join.

■ Meet in the pixel library
Walk into your community room as your own character, say hello,
and float the book you're reading above your head.

■ Trade with confidence
School email verification, completed-trade counts, reporting and blocking.
Arrange everything in the in-app chat; we keep track of the return date.


A book that's been read once falls asleep on the shelf.
Handing it to a neighbor wakes it back up.

Moabook — every shelf in the neighborhood, in one place.
```

---

## 6. 지원 URL — 만들어야 함 ⚠️

App Store 필수 항목인데 현재 `/terms`, `/privacy` 라우트만 있다 (`src/App.tsx:98-99`).

선택지 (위에서부터 권장):
1. `/support` 정적 페이지 추가 — FAQ 요약 + `admin@moabook.app` + 계정 삭제 안내
2. 노션 공개 페이지
3. 인스타그램 프로필 (심사에서 거절당할 수 있음 — 문의 수단이 명확해야 한다)

문의 이메일은 이미 코드에 있다: `admin@moabook.app` (`src/components/profile/ProfilePage.tsx:78`)

---

## 7. 버전 정보 (What's New) — 1.0

**EN**: `First release. Welcome to Moabook.`
**KO**: `첫 출시입니다. 모아북에 오신 것을 환영합니다.`

---

## 8. 심사 정보 (App Review Information) — **영어로 작성**

심사자는 영어를 읽는다. 아래를 "메모(Notes)" 칸에 그대로 넣는다.

```
ABOUT THE APP
Moabook is a peer-to-peer book sharing app for the Korean community in
Singapore. Members list Korean-language books they own, and neighbors can
borrow, receive, or buy them. All arrangements happen in the in-app chat.

DEMO ACCOUNT
Email:    <데모 계정 이메일>
Password: <비밀번호>
The account already has books on its shelf, one community membership, and
an existing chat thread, so every flow can be tested immediately.

USER-GENERATED CONTENT — moderation features and where to find them
1) REPORT a book listing:
   Bookshelf tab > tap any book that is NOT yours > scroll to the bottom of
   the detail sheet > "신고" (Report) with the flag icon.
2) REPORT or BLOCK a member:
   Tap a member's nickname or avatar (in chat, community member list, or the
   pixel room) > member profile sheet > bottom row > "신고" (Report) /
   "차단" (Block). Blocking immediately hides that user's books and messages.
3) MANAGE BLOCKED USERS:
   Profile tab > blocked users list > unblock.
4) DELETE ACCOUNT (in-app, permanent):
   Profile tab > scroll to bottom > "회원 탈퇴" (Delete account) > confirm.
5) TERMS OF SERVICE with a zero-tolerance policy for objectionable content
   are shown at sign-up and at Profile tab > Terms.
Reports are reviewed by an admin within 24 hours; offending content can be
hidden or deleted and repeat offenders are banned.

COMMUNITIES
Communities are invite-only and joined with a PIN. The demo account is
already a member of one, so no code is needed to see the feature.

PERMISSIONS
- Camera / Photo Library: used only to photograph or pick a book cover when
  listing a book. The app works fully without granting them.
- Notifications: optional. Users who decline can receive the same alerts via
  Telegram instead.

LANGUAGE
The interface is Korean, as the app serves the Korean community in
Singapore. Please let us know if you need any screen explained.
```

**연락처**: 이름 / `admin@moabook.app` / 전화번호
**첨부**: 필요 없음

---

## 9. App Privacy (개인정보 보호) 설문 답안

실제 수집과 **정확히** 일치해야 한다. 거짓 신고는 앱 내림 사유.

| 데이터 유형 | 수집 | 용도 | 사용자에 연결 | 추적 |
|---|---|---|---|---|
| 이메일 주소 | 예 | 앱 기능(계정) | 예 | 아니오 |
| 이름/닉네임 | 예 | 앱 기능 | 예 | 아니오 |
| 사진 (책 표지·프로필) | 예 | 앱 기능 | 예 | 아니오 |
| 대략적 위치 (거주 권역) | 예 | 앱 기능(근처 책 매칭) | 예 | 아니오 |
| 정밀 위치 | **아니오** | — | — | — |
| 기타 사용자 콘텐츠 (채팅·게시글·책 정보) | 예 | 앱 기능 | 예 | 아니오 |
| 사용자 ID | 예 | 앱 기능 | 예 | 아니오 |
| 디바이스 ID (푸시 토큰) | 예 | 앱 기능(알림) | 예 | 아니오 |
| 제품 상호작용 (이벤트 로그) | 예 | **분석** | 예 | 아니오 |

- **App Tracking Transparency = 아니오** (제3자 광고·데이터 브로커 없음)
- 제3자 처리자: **Supabase**(DB·인증·스토리지) · **Telegram**(선택 알림) · 도서 정보 API(표지·메타데이터)

---

## 10. 연령 등급 설문

- 폭력·성적 콘텐츠·도박·약물: 전부 **없음**
- **사용자 생성 콘텐츠 / 무제한 웹 접근**: 채팅·게시판 있음 → **예** (신고·차단 있으므로 통과 가능)
- 예상 등급: **12+** (UGC 항목 때문에 4+는 어렵다)

---

## 11. 남은 준비물 체크

- [ ] 기본 언어 확정 (§0) — 앱 생성 전
- [ ] 홈 화면 이름 `모아북` 유지 vs `Moabook` 통일 결정
- [ ] 지원 URL 페이지 제작 (§6)
- [ ] 데모 계정 생성 + 더미 데이터 시딩
- [ ] 스크린샷 6.9″ 3~10장
- [ ] `capacitor.config.ts` `webContentsDebuggingEnabled` → **false**
- [ ] APNs .p8 키 → Supabase Edge Secrets

---

# ▣ 확정본 — App Store Connect 붙여넣기용 (한국어 로컬라이제이션)

> 2026-08-25 확정. 앱은 이미 기본 언어 **한국어**로 생성됨 → 이 값들을 그대로 넣고,
> English 로컬라이제이션은 나중에 추가한다(기본 언어 변경은 까다로우므로 되돌리지 않는다).

## 프로모션 텍스트 (170자, 심사 없이 언제든 교체 가능)
```
싱가포르에서 한국 책 읽고 싶을 때. 이웃의 책장에는 이미 그 책이 꽂혀 있을지도 모릅니다. 위시리스트에 담아두면 그 책을 가진 이웃이 나타났을 때 알려드려요.
```

## 설명 (Description)
```
싱가포르에서 한국 책, 어디서 구하세요?

전자도서관에도 없는 소설, 다시 읽고 싶은 에세이.
한국에서 사 오기엔 무겁고, 여기서 사기엔 비쌉니다.
그런데 옆집 이웃의 책장에는 이미 그 책이 꽂혀 있을지도 모릅니다.

Moabook은 흩어져 있는 우리의 책장을 하나로 모읍니다.


■ 내 책장을 만드세요
제목만 검색하면 표지·저자·소개가 자동으로 채워집니다.
사진 한 장 찍으면 등록 끝. 빌려주기·나눔·판매 중 원하는 방식을 고르세요.

■ 읽고 싶은 책은 위시리스트에
담아두면 그 책을 가진 이웃이 나타났을 때 알려드립니다.
기다리는 동안 따로 할 일은 없습니다.

■ 가까운 이웃부터 보여줍니다
같은 동네, 같은 캠퍼스. 만나기 편한 사람의 책이 먼저 뜹니다.

■ 요청도 약속도 한 대화 안에서
버튼 하나로 빌려달라고 말하고, 언제 어디서 만날지는 채팅에서 정합니다.
대여일과 반납일은 앱이 기록해 둡니다.

■ 읽고 나서 한마디
별점과 짧은 리뷰가 다음 사람에게 그대로 남습니다.

■ 우리끼리 쓰는 책장, 커뮤니티
학교·교회·독서모임 단위로 커뮤니티를 만들고 멤버들의 책을 한 서가에 모으세요.
초대 코드를 받은 사람만 들어올 수 있습니다.

■ 믿고 주고받으세요
학교 이메일 인증 배지 · 완료 거래 수 · 신고와 차단.
불편한 상황은 언제든 신고하거나 차단할 수 있습니다.


책은 한 번 읽히고 나면 책장에서 잠듭니다.
이웃에게 건네는 순간 다시 살아납니다.

Moabook — 우리 동네의 책장을 하나로.
```

## 키워드 (100자, 쉼표 구분, 공백 없이)
```
한국책,책공유,책대여,중고책,도서교환,싱가포르,유학생,책장,독서,동네,커뮤니티,책나눔,헌책,교환,한인,책모임
```

## URL
| 필드 | 값 |
|---|---|
| 지원 URL | ⚠️ **아직 없음** — 아래 §지원 URL 참고 |
| 마케팅 URL (선택) | `https://moabook.vercel.app` |
| 개인정보 처리방침 URL (App Information) | `https://moabook.vercel.app/privacy` |

## 그 외 필드
| 필드 | 값 |
|---|---|
| 버전 (Version) | `1.0` |
| 저작권 (Copyright) | `2026 Youngjin Lee` |
| Routing App Coverage File | **비워둔다** (내비게이션 경로 안내 앱 전용. 모아북의 지도는 위치 표시용) |
| 이 버전의 새로운 기능 (What's New) | 1.0에는 없음 (업데이트부터 입력) |

## 앱 심사 정보 (App Review Information — 같은 페이지 하단)
| 필드 | 값 |
|---|---|
| 로그인 필요 (Sign-In required) | **예 (체크)** |
| 사용자 이름 | 데모 계정 이메일 |
| 암호 | 데모 계정 비밀번호 |
| 연락처 이름 / 성 | 이영진 |
| 전화번호 | 본인 번호 (국가번호 포함) |
| 이메일 | `admin@moabook.app` |
| 첨부 파일 | 없음 |

### 메모(Notes) — 영어로, 아래를 그대로 붙여넣는다
(§8 참고. 데모 계정 이메일/비밀번호만 채워 넣을 것)

## 지원 URL — 만들어야 함 ⚠️
현재 `/terms`, `/privacy` 라우트만 있다 (`src/App.tsx:102-103`). App Store 필수 항목.
선택지 (위에서부터 권장):
1. `/support` 정적 페이지 추가 후 배포 → `https://moabook.vercel.app/support`
2. 노션 공개 페이지 (배포 없이 즉시 가능)
3. 인스타그램 프로필 — 문의 수단이 불명확해 반려 위험

어느 쪽이든 담아야 할 것: 문의 이메일(`admin@moabook.app`) · 자주 묻는 질문 요약 ·
계정 삭제 방법(프로필 탭 → 회원 탈퇴) · 신고/차단 방법.

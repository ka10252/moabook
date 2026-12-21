# moabook 핵심 기능 명세 (회귀 방지 문서)

> **목적** — 기능을 추가하거나 버그를 고칠 때, **이미 잘 작동하던 기능이 깨지지 않도록** 하는 안전장치.
> 각 기능마다 ① 무엇을 하는가 ② 데이터 흐름(테이블·트리거·Edge Function·RLS) ③ 절대 깨지면 안 되는 불변식 ④ 변경 시 확인할 것 ⑤ 작동 상태 를 정리한다.
>
> **가장 큰 교훈 (2026-07-30 실제 사고):** 공용 테이블(`notifications`, `messages`)에 트리거를 붙이면 그 트리거 오류가 **부모 INSERT 전체를 롤백**시켜 핵심 거래가 마비될 수 있다. → 아래 [트리거 안전 규칙](#트리거-안전-규칙) 필독.

---

## 작동 상태 범례
| 표시 | 의미 |
|---|---|
| ✅ | 코드 경로 완전 + 빌드 통과 (+ 일부는 실사용 확인). 정상 작동. |
| ⚠️ | 작동하지만 주의할 이슈/한계 있음. |
| 🐛 | 배선은 됐으나 **실제로는 작동하지 않음**(확인된 버그). |
| 🧩 | 구현됐으나 앱에서 진입 불가(데드코드/프리뷰). |

### QA 방법 (이 문서 기준)
- **정적/구조 QA**: 코드 경로 추적 + `npm run build` 통과 + 마이그레이션/트리거/RLS 검토로 확인. (2026-07-31)
- **실사용 확인됨**: 대여 요청→수락, 텔레그램 수신(푸시 OFF 시), 벨 알림/푸시 수신 — 사용자가 직접 확인.
- **스모크 QA (2026-08-17~)**: `npm run smoke` — 로그인해서 주요 화면을 돌며 JS 예외·콘솔 에러·
  Supabase 4xx·에러 바운더리를 모은다. **기능을 붙였으면 넘기기 전에 반드시 돌린다.**
  - ⚠️ **화면을 열기만 하면 부족하다.** 실제로 죽었던 것들(남의 프로필, 반납 카드 버튼)은
    전부 **한 번 더 눌러야** 드러났다. 새 진입점을 만들면 스모크에도 그 클릭을 추가한다.
  - 계정 상태에 따라 없을 수 있는 버튼은 `click(..., optional=true)` 로 둔다.
    없는 걸 실패로 세면 매번 빨간불이 떠서 진짜 실패를 못 알아본다.

---

## 우선순위 개요
- **P0 (마비되면 서비스 정지)**: 회원가입/로그인, 책 등록, **대여/구매/나눔 요청→수락→반납**, 채팅, 알림 파이프라인.
- **P1 (핵심 경험)**: 서가/도서관, 책 상세·좋아요·위시·대기열, 커뮤니티(가입/게시판/책장), 푸시·텔레그램 알림, 프로필/차단/신고.
- **P2 (부가/차별화)**: 가상공간(멀티플레이어·캐릭터·이모트·읽는 책), 회원탈퇴, 관리자.

---

## 최근 변경 (2026-07-31 세션)
이번 세션 추가/수정 기능 요약. 상세는 각 P섹션 참고.

### 가상공간(P2 #13) 인터랙션 보강 ✅
- **이모트**: 흰 말풍선 → 캐릭터 주변 파티클(투명 배경).
- **읽는 책 말풍선**: 표지를 만화 말풍선(둥근사각+꼬리)에 둥근 클립(누끼)로 채움. 표지는 4x 슈퍼샘플+LINEAR 필터로 모자이크 방지. 클릭 → ReadingBookModal(책 소개).
  - **불변식**: 말풍선 클릭은 **별도의 최상위 Zone**(`this.add.zone`, 가구 게시판/책장 Zone과 동일 방식)으로 잡고, 그 Zone을 매 프레임 말풍선 위치로 옮긴다(`update()`에서 `hitZone.setPosition`). 이 씬에선 **컨테이너 자체·컨테이너 자식**(이미지/Zone) 입력이 안 잡힌다 — 최상위 Zone만 신뢰할 것. Zone은 컨테이너 `hitZone` 데이터로 보관하고 컨테이너 destroy 시 함께 파괴.
- **읽는 책 지정**: 보유/대여 책 + **검색으로 아무 책이나**(useBookSearch). `profiles.reading_book` jsonb 스냅샷 `{id?,title,author,coverUrl,description}`. ⚠️ 마이그레이션 `20260731000002` 필요.
- **오프라인 멤버 배치**: 고정 슬롯 → **방 바닥 영역 안 userId-해시 무작위**(화면 밖 이탈 수정, 깜빡임 없음).
- **책장 라벨**: 커뮤니티룸 low_shelf 위 '책장' 픽셀 라벨. 이름표·라벨은 배경 없이 텍스트만.
- **프로필 책 클릭 → 요청**: MemberProfileModal `onBookClick` → `/?tab=shelf&book=<id>`로 메인 앱 책 상세(요청·채팅 배선 재사용).

### 커뮤니티 보안·접근제어 (QA High 수정) ✅
- **PIN**: base64(가역)+클라 비교 → **bcrypt 해시 + 서버측 RPC 검증**. 마이그레이션 `20260801000002_community_pin_bans.sql`.
  - 저장: `communities.pin_hash`는 트리거 `hash_community_pin`이 평문을 bcrypt로. 클라는 평문만 보낸다.
  - 검증: 가입=`join_community_with_pin(id,pin)`, 책장 게이트=`verify_community_pin(id,pin)`. **클라는 pin_hash를 절대 읽지 않는다**(`revoke select(pin_hash)`), "PIN 필요 여부"는 `communities.requires_pin` 컬럼으로만.
  - **불변식**: communities를 `select('*')`로 읽으면 pin_hash 권한오류. 명시 컬럼만. 새 PIN 검증은 반드시 RPC.
- **3회 방출 영구차단**: kick이 kick_count가 든 멤버십 행을 DELETE해 카운트 소멸 → 발동 불가였음. **영구 flags 테이블 `community_member_flags`(멤버십 삭제와 무관)** + `kick_community_member(id,user,ban)` RPC(소유자만, 3회=자동 is_banned). 가입 RPC가 flags.is_banned 확인.
- **멤버십 게이트**: 커뮤니티룸 입장(`VirtualSpacePage`)·게시판(`CommunityBoard`)에서 비멤버 접근 차단(RLS 방어선 보강). 게시판 딥링크(`?board=`)·방 가구 공통.

### 가상공간 커뮤니티 집중 + 사서 NPC (2차) ✅
- **전역 가상 도서관 진입 숨김**(코드 보존) → 커뮤니티룸 중심. 캐릭터 에디터는 프로필(아바타 클릭)에서 진입.
- **사서 NPC**(커뮤니티룸=게시판 가구 있는 방에만): 아바타 시스템 기본룩, 게시판·블랙보드 사이 **벽에 붙여** 배치(`wall_rows*T + T*0.45`).
- **안내 투어**: 사서 탭/첫 방문 자동 시 Phaser `onTourStart` 콜백 → **React가 화면 중앙 픽셀 팝업**으로 단계 표시(상단 UI 나가기·제목·캐릭터 버튼에 안 가림, Galmuri 폰트+코랄 픽셀 테두리로 픽셀톤 유지). [닫기]/[다음]으로 진행, 대상 가구(책장/게시판)는 Phaser `highlightFurniture(action)` 코랄 하이라이트. 첫 방문 1회 `moa_room_tour_seen`.
  - **데이터흐름**: TOUR 단계 배열은 `VirtualSpacePage`가 소유. `tourStep` 상태 변경 → `sceneApi().highlightFurniture(step.highlight ?? null)`. 팝업 닫기/완료 시 하이라이트 해제 + localStorage 기록.
- 커뮤니티룸 우상단 '게시판' 버튼 제거(가구 클릭으로 접근), 게시판 가구에 '책장'과 동일 픽셀 라벨.
- **채팅 말풍선**: 수동 그래픽 측정 불일치로 글자 잘리던 것 → 텍스트에 자동 맞는 불투명 배경+꼬리. 캐릭터당 1개(반복 방지).
  - **불변식**: 채팅/이모지 말풍선은 캔버스 내 픽셀. **사서 안내 문구만** 상단 UI 가림 방지를 위해 React 중앙 팝업(픽셀톤 유지). 사서 아바타 config는 CharacterEditor 큐레이션 옵션 내 값 사용(없는 id면 레이어 누락).

### 알림 자동 읽음·동기화(#6) ✅
- 알림창을 열면(로딩 후) **자동 일괄 읽음** → 헤더 종 배지 **새로고침 없이 즉시** 사라짐.
- **미확인 빨간 점·강조 배경은 "창 여는 순간의 스냅샷" 기준**으로 표시 → 창이 열려 있는 동안 유지, **닫으면 사라짐**. 여러 알림이 쌓였을 때 열자마자 점이 다 사라지면 뭐가 새 알림이었는지 구분 못 하므로. (헤더 배지는 종전대로 열 때 즉시 0)
  - 데이터흐름: NotificationPopup이 open 시 `sessionUnreadIds`(그 시점 !is_read id)를 얼려 점/배경에 사용, `markAllAsRead`는 그 직후 호출(배지용). close 시 스냅샷 비움.
- `useNotifications`를 **모듈 공유 스토어(useSyncExternalStore)** 로 전환 → 헤더 배지·팝업이 같은 상태를 봐서 읽음/삭제가 모든 곳에 즉시 반영. `unreadCount`는 목록에서 파생. realtime INSERT/UPDATE/DELETE는 다른 기기/탭 동기화용으로 유지.
  - **불변식**: 공유 스토어는 모듈 전역 1개. 인스턴스별 별도 상태로 되돌리면(예전 구조) 헤더 배지가 새로고침 전엔 안 줄어든다.
  - **불변식**: OS(잠금화면) 알림은 useNotifications 단일 채널에서만 띄운다. useChat 등 다른 realtime 구독에서 `new window.Notification`을 또 띄우면 마운트 수만큼 중복된다(과거 "대여수락 3연속" 원인).

### 인앱 실시간 알림·관심도서·요청팝업(유저테스트 4·5·6) ✅
- **대여요청 후 상세 팝업 닫힘**: BookDetailWithActions의 요청 CTA·형제책 요청이 onChat 후 onClose로 시트를 닫고 채팅으로 이동.
- **관심도서 즉시 반영**: `useLikedBooks`를 모듈 공유 스토어로 → 상세 하트 ↔ 서가 FAB 배지 ↔ 관심도서 팝업이 한 상태. 인스턴스 분리로 새로고침 전 안 뜨던 버그 해소.
- **인앱 실시간 알림**: `notifications` 테이블을 supabase_realtime publication에 추가(마이그레이션 20260731000003). **불변식**: 이 publication에서 notifications가 빠지면 벨 실시간 INSERT가 죽어 새 알림이 새로고침 전엔 안 뜬다. 새 공용 테이블 실시간 필요 시 publication 등록 확인 필수.

### 메시지 미읽음 실시간(#10) ✅
- 대화를 읽으면(useMessages가 messages를 is_read=true로 UPDATE) **`window` 이벤트 `moa:messages-read`** 발생 → 같은 클라이언트의 `useChat`가 수신해 헤더 채팅 아이콘 총 미읽음 수를 **새로고침 없이** 갱신(디바운스). realtime UPDATE 구독도 병행(크로스-디바이스용).
  - **불변식**: 읽음 처리 → `moa:messages-read` dispatch(useMessages) → useChat 리스너, 이 경로를 끊으면 미읽음 수가 새로고침 전까지 안 줄어든다.

### PWA 배포 안정성(#7 인접) ✅
- `sw.ts`에 `skipWaiting`+`clientsClaim` → 홈스크린 PWA가 새 배포 즉시 반영.
- 새 배포로 옛 청크 404 시 하얀 화면 방지: `lazyRetry`(1회 자동 새로고침)·`RouteErrorBoundary`·`vite:preloadError` 핸들러.
- **로그인 후 딥링크 복귀**: AuthPromptModal→`redirect` 파라미터→AuthPage 복귀(내부 경로만 허용).

---

# P0 — 마비되면 서비스 정지

## 1. 회원가입 / 로그인 / 세션  ✅
- **무엇**: 이메일·비밀번호 가입(닉네임+거주국가 필수), 로그인, 로그아웃, 이메일 인증, 비밀번호 재설정.
- **데이터 흐름**:
  - `useAuth.tsx` → Supabase Auth. 가입 시 `options.data={nickname,country}` → 트리거 `handle_new_user`(SECURITY DEFINER)가 `profiles` 행 생성. (세션 없는 인증대기 상태라 RLS 우회 위해 트리거로 넣음)
  - 비밀번호 재설정은 `/auth/reset` 전용 페이지(세션이 홈으로 튕기지 않게 분리).
  - 로그인 후 딥링크 복귀: `AuthPromptModal`이 현재 URL을 `redirect` 파라미터로 넘기고 `AuthPage`가 로그인 후 그리로 복귀. **내부 경로만 허용**(`^\/(?!\/)`) — 오픈 리다이렉트 방지.
- **불변식**:
  - `handle_new_user`는 SECURITY DEFINER여야 함(가입 시 profiles 생성). 지우면 프로필 없는 유저 발생.
  - 가입 성공 ≠ 로그인. `needsEmailConfirmation`을 UI가 존중해야 함(“환영합니다”로 뭉개지 말 것).
  - 재설정 세션은 `/auth`가 아니라 `/auth/reset`에서만 소비.
- **변경 시 확인**: 가입→인증메일→로그인, 비번찾기→재설정, 로그인 후 `?chat=1` 딥링크 복귀.
- **주의(비차단)**: `signInWithGoogle`는 구현됐으나 UI 미연결(🧩 데드코드). 프로필 비번변경은 최소 6자인데 가입/재설정은 `passwordSchema`(더 강함) — 기준 불일치.

## 2. 책 등록  ✅
- **무엇**: `UploadBookForm`으로 `books` 행 생성. 제목 입력이 곧 카탈로그 검색(제목/저자/표지 자동완성).
- **데이터 흐름**: `books` INSERT (RLS: `auth.uid()=owner_id`). 표지는 사용자 사진 → 없으면 검색 매칭 표지. 사진은 Storage `book-covers`(공개 버킷). 등록 시 트리거 `trg_set_book_spine_color`(랜덤 1~6), `trg_notify_wishlist_match`(위시 매칭 알림), `trg_notify_community_new_book`(커뮤니티 새 책 알림).
- **불변식**:
  - 판매(sell) 책은 가격>0 + 사진 필수. 비공개 책은 커뮤니티 선택 필수.
  - `books.status`는 폼이 아니라 **거래가** 바꾼다(available↔rented/sold). 폼에서 직접 건드리지 말 것.
- **카탈로그 검색 (2026-12-19~)**: `useBookSearch` → Edge Function **`yes24-books`**(action `search`, Secret `YES24_API_KEY`). 한글 질의=국내도서(`BOOK`), 영문=외국도서(`FOREIGN`, 요약본류는 뒤로). YES24 결과가 없거나 실패하면 **구글북스**(영문은 Open Library+구글) 폴백. 알라딘(`aladin-search`)은 2026-10-30 API 종료로 더 이상 부르지 않는다(함수는 배포된 채 남아 있음).
  - 등록 시 `books.isbn13`·`books.yes24_item_id` 저장(마이그 `20261219000001`). 컬럼이 아직 없으면 키 없이 재시도해 등록은 막지 않는다. 표지 URL(`cover_url`)은 예전처럼 매칭 표지 URL을 저장한다(이미지 복사 아님).
  - **YES24 약관**: 키는 서버에만. 상품 정보·이미지를 **대량으로 자체 DB화 금지**(일시 캐시만) → 책엔 식별자만 두고 표지·책등·링크는 그릴 때 조회. 화면에 **출처 표기 + 상품 링크 필수**(책 상세 "도서 정보 제공: 예스24 ↗"). 한도 Basic 하루 20,000회·초당 10회.
- **변경 시 확인**: 대여/판매/나눔 각각 등록, 공개/비공개, 커뮤니티 지정, 등록 후 서가 실시간 반영(`useBooks` realtime). 한글·영문 검색 각각 결과 → 등록 후 서가에 YES24 책등.
- **주의**: `EditBookModal`은 판매-사진 필수 검증이 없음(UploadBookForm과 불일치), 영어 토스트 잔존.

## 3. 거래 플로우: 요청 → 수락 → 반납  ✅ (단, 반납 리마인더는 🐛 — 4-1 참조)
> **이 앱의 심장.** 요청·수락·반납은 **전용 테이블이 아니라 접두사 붙은 채팅 메시지**로 흐른다. `transactions` 행은 *수락 시점*에만 생긴다.
- **무엇**: 책 상세 “요청” → 채팅방 자동 생성 + `[대여/구매/나눔 요청] … [BOOK_ID:uuid]` 메시지. 소유자가 수락(`AcceptRentalModal`, 날짜 입력) → `transactions` 생성 + `[대여 수락]/[판매 완료]/[나눔 완료]`. 반납은 `[반납 요청]`(대여자) → 소유자 확인 → `transactionHelpers.completeReturn`이 (1) `transactions.status=completed` (2) `books.status=available` (3) `[반납 완료]` 메시지 (4) `conversations.last_message_at` 갱신.
- **데이터 흐름**:
  - `messages` INSERT → 트리거 `notify_on_new_message`가 접두사 파싱해 `notifications`(book_request/request_accepted/return_requested/new_message) 생성.
  - 수락 시 `useTransactions.createTransaction`: `status = rent?'active':'completed'`(구매/나눔은 즉시 completed), `books.status`→sold/rented.
  - `transactions` INSERT/UPDATE → 트리거 `notify_transaction_completed`(return_completed/purchase_completed/first_transaction).
  - RLS: `messages` INSERT는 `auth.uid()=sender_id AND is_conversation_participant`. `transactions` INSERT는 **owner·borrower 모두 허용**(마이그레이션 `20260131045549`가 borrower-only 정책을 교체함 — 이거 되돌리면 수락이 깨진다).
- **불변식 (⚠️ 최중요)**:
  - **접두사 어휘는 4곳이 동기화돼야 함**: `ChatView.tsx`의 `RESERVED_PREFIXES`/`parseMessage`, `ConversationList.tsx`의 `SPECIAL_PREFIX_MAP`, SQL `notify_on_new_message`의 `prefix IN (...)`. 한 곳만 오타나도 메시지가 평문으로 뜨거나 알림 분류가 틀어진다.
  - **give/purchase 이중성**: `transactions.type`에는 `give`가 없다. 나눔 = `type='purchase'` + `price=NULL`. “판매냐 나눔이냐”는 반드시 `books.mode`로 판단(‑type으로 판단하면 틀림).
  - 중복 대화방 방지: `conversations` 유니크 인덱스(참여자쌍) + 앱단 23505 복구. 되돌리면 요청 1건에 방 2개.
  - **수락은 소유자가 `transactions`를 INSERT**한다 → INSERT 정책이 borrower-only면 깨짐(위 참조).
- **변경 시 확인**: 대여 요청→수락→반납요청→반납완료 왕복, 구매/나눔 즉시완료, 대여중 서가 dimming, 반납 후 `available` 복귀 + 대기자 알림.

## 4. 채팅  ✅
- **무엇**: 1:1 실시간 채팅, 읽음 표시, 이미지(QR) 첨부, 거래 카드(RentalMessageCard) 렌더.
- **데이터 흐름**: `conversations` + `messages`. `messages`는 realtime publication에 포함. `useChat`(목록/총 미읽음), `useMessages`(방 내부). 이미지는 `book-covers/chat/...`.
- **불변식**:
  - `messages`가 realtime publication에서 빠지면 실시간 채팅이 죽는다.
  - 거래 카드는 `isSpecialMessage && bookInfo`일 때만 렌더 — 책이 삭제되면 카드가 사라짐(평문도 안 뜸). 알아둘 엣지.
- **변경 시 확인**: 메시지 송수신 실시간, 읽음 배지, 이미지 업로드, 거래 카드 버튼 노출 로직.
- **주의**: `useChat`가 **모든** `messages` INSERT를 구독 후 refetch(정확하나 chatty). `conversations`는 publication에 없어 새 방은 첫 메시지의 refetch로만 나타남.

---

# P0 알림 파이프라인 (거래와 한 몸)

## 5. 알림 팬아웃 구조  ✅ (푸시 트리거는 ⚠️ 레포 밖)
- **무엇**: 모든 알림은 **한 테이블 `notifications`** 에서 갈라진다: (a) realtime→인앱 벨/토스트, (b) 트리거 `trg_notifications_push`→`send-push`(웹푸시), (c) 트리거 `trg_notifications_telegram`→`telegram-notify`(텔레그램).
- **데이터 흐름**: 각 DB 트리거 함수는 “`notifications` 행 하나 만들기”만 함. 전달(푸시/텔레그램)은 그 위에 얹힌다.
- **불변식 (🔴 트리거 안전 규칙 — 아래 별도 섹션)**.
- **⚠️ 주의**: `trg_notifications_push`(웹푸시 발송 트리거)는 **공유 비밀키 때문에 레포에 없음**(저장소 밖 관리, `scripts/push_subscriptions_table.sql` 참고). 마이그레이션만으로 DB를 재구축하면 인앱·텔레그램은 되지만 **웹푸시는 조용히 안 됨**. 재구축 시 이 트리거를 반드시 다시 적용.

## 6. 인앱 벨 + 딥링크  ✅
- **무엇**: 헤더 벨 + 미읽음 배지, 팝업(읽음/모두읽음/삭제), type→화면 라우팅.
- **데이터 흐름**: `notifications` 최근 50개 + user_id 필터 realtime. `notificationRoutes.ts`가 type→목적지 단일 소스. `npm run check:notifications`(CI 가드)가 DB가 넣는 모든 type이 라우트에 있는지 검사.
- **불변식**: 새 알림 type을 추가하면 **반드시** `NOTIFICATION_ROUTES`에도 추가(안 하면 죽은 링크 → 가드 스크립트가 잡음).
- **변경 시 확인**: `npm run check:notifications` 통과, 벨 클릭 시 해당 화면 이동.

## 7. 웹 푸시  ⚠️
- **무엇**: `push_subscriptions` 구독, `send-push` Edge Function(web-push+VAPID), SW `push`/`notificationclick` 핸들러.
- **데이터 흐름**: `usePushNotifications` 구독 upsert. `send-push`는 `x-push-secret` 필요, 404/410 구독 정리.
- **불변식**: `sw.ts`의 push 핸들러 + `skipWaiting/clientsClaim`(2026-07-31 추가) 유지. VAPID 키 없으면 UI가 정직하게 “준비 중” 표시.
- **주의**: 발송 트리거가 레포 밖(5번 참조). VAPID 미설정 시 미작동(정상 degrade).

## 8. 텔레그램 알림  ✅ (실사용 확인)
- **무엇**: 앱 미설치(=활성 푸시 구독 0) + 동의한 유저에게 **Tier1만** 텔레그램 발송: `book_request, request_accepted, return_due, return_overdue, waitlist_available`.
- **데이터 흐름**: `telegram-webhook`(`/start CODE`로 연동), `telegram-notify`(게이팅+발송), 트리거 `notify_telegram_tier1`(`supabase/telegram_trigger.sql`, 레포엔 있으나 마이그레이션 아님 — URL·시크릿 포함). `profiles.telegram_chat_id/opt_in/link_code`.
- **불변식 (사고 재발 방지)**: `notify_telegram_tier1`는 **반드시** `set search_path to 'public','net','extensions'` + `net.http_post`를 `BEGIN…EXCEPTION WHEN OTHERS THEN raise warning…END`로 감쌀 것. (둘 중 하나만 빠져도 대여요청/수락 메시지 INSERT가 통째로 실패 — 2026-07-30 실제 사고.)
- **변경 시 확인**: 다른 계정으로 대여요청 → (푸시 OFF 유저에게) 텔레그램 수신, 링크 클릭. 그리고 **반드시 대여요청/수락/반납 메시지가 여전히 저장되는지**.

---

# P1 — 핵심 경험

## 9. 서가 / 도서관 뷰  ✅
- **무엇**: `Bookshelf`(스파인 뷰, 메인). 범위(전체/내책/커뮤니티), 상태칩, 지역/정렬 필터, 검색, 중복 제거, 대여중 뒤로, 좋아요 위로.
- **데이터 흐름**: `useBooks({})`가 sold 제외 전량 + owner/community 조인, `books` realtime로 300ms 디바운스 refetch.
- **불변식**: sold 책은 서가에서 제외. 비공개 책은 커뮤니티 멤버에게만(RLS `is_community_member`).
- **표지·책등 데이터 정리 (2026-12-19, `20261219000004/5`)**: `books.spine_url` 추가. 알라딘 책등을 쓰던 10권은 그 주소를 `spine_url`로 보존한 뒤, YES24에 연결된 책의 알라딘 표지(67권)를 YES24 `/XL` 표지로 교체(유저가 찍은 사진·구글·오픈라이브러리 표지는 그대로, YES24 미연결 알라딘 표지 3권(국가는 왜 실패하는가·오베라는 남자·아르테미스)은 유지 — 알라딘 이미지 서버는 API 종료와 별개로 아직 응답). 다른 판본 책등 연결 3권(오베라는 남자·총 균 쇠(⚠️ 등록본 문학사상판, 책등은 김영사판)·스크루테이프의 편지). 나머지 사진 없는 책은 어느 판본에도 YES24 책등이 없어 인쇄된 책등. 같은 저자의 다른 책·번역본 책등은 쓰지 않는다.
- **빈 구간 빼기 (2026-12-19~, 사용자 선택)**: 사진 책등 글씨는 책 높이에 묶여 폭만 넓혀선 안 커진다 → 책등 사진에서 **제목·그림 없는 단색 구간**(가운데 70% 폭의 밝기 표준편차 < 7이고 윗줄과 색이 같은 줄이 높이의 5% 이상, 맨 위 3% 제외)을 1.5%만 남기고 빼고, 남은 부분을 책 높이에 맞춰 확대(상한 1.7배, 큰 구간부터). `analyzeSpine(url)`이 사진 책등이 정해질 때 한 번 400px 캔버스로 재서 '뺄 구간' 비율을 `moabook.spineCompact.v1`에 저장(동시 3개, CORS 허용 호스트 YES24·알라딘만 — 나머지는 그대로). `spinePhotoMetrics`가 `keep`(남길 구간)과 확대 배율을 `imageWidthPx`·`widthPx`(YES24 두께 상자도 같은 배율)에 반영 → 서가 배치도 넓어진 폭으로. `BookSpine`은 남길 구간마다 같은 사진을 잘라(`overflow-hidden` + `%` top/height) 위에서부터 이어 붙인다. 꽉 찬 책등은 그대로. 첫 방문엔 재는 동안 한 번 다시 배치된다. 시안(평균 1.35배): https://claude.ai/artifact/S7JkHwhzpbbB8AUsHMvp6P
- **책등 로딩 속도·실패 복구 (2026-12-22~)**: 원인 — 책등 사진 여부를 확인하는 동안 모든 책이 E안으로 그려져 95권의 표지 `/XL`(평균 116KB, 합 15MB)을 받느라 책등 사진(합 0.7MB)이 밀렸다(4G 9Mbps에서 사진 책등이 다 뜨는 데 10.3초, 3Mbps 26초). ① **확인 중엔 단색**: `resolveSpine`이 `pending`(YES24 정보 받는 중 또는 책등 후보 재는 중)을 돌려주고, `BookSpine`은 그동안 표지·제목 없는 팔레트 단색만 그린다 → 사진이 없다고 확정된 책만 E안(표지 요청). ② **E안 표지는 작게**: `smallCoverUrl` — YES24 `/XL`→`/L`(평균 19KB), 표지 색 측정도 같은 주소. ③ **실패 재시도**: `yes24-books` 호출 실패·응답 누락 책은 3초·6초 뒤 최대 2번 다시 묻고 그래도 안 되면 그 세션만 '없음'(예전엔 첫 실패로 세션 내내 E안). 책등 이미지 내려받기 실패는 2초 뒤 한 번 더, 그래도 안 되면 '없음'을 **하루만** 기억(`moabook.spineDims.v1`에 `['e', 시각]`; 비율로 걸러낸 '책등 아님'은 영구 `0`). 빈 구간 측정 실패는 저장하지 않는다. 측정(로컬 프리뷰, 첫 방문): 4G 4.2초 · 3Mbps 9.4초, 표지 다운로드 15.9MB→0.25MB. 서버 함수 1회 실패 + 책등 `/XL` 첫 시도 전부 실패를 넣어도 6초에 사진 책등 72권 복구.
- **YES24 `/XL` 실패 시 `/L` 대체 (2026-12-19~)**: `/XL`(1200px)은 문서에 없는 주소라 막히면 표지 68권·책등 61권이 한꺼번에 깨진다. ① `main.tsx` 전역 캡처 `error` 리스너 — 어떤 `<img>`든 `image.yes24.com/goods/{id}(/SIDE)/XL` 실패 시 `/L`로 다시 받음(`/L`도 실패하면 반복 안 함) ② `resolveSpine` — YES24 `/XL` 후보 뒤에 `/L` 후보(`yes24Fallback`) ③ `getCoverTone` — `/XL` 실패 시 `/L`로 재시도(YES24는 CORS 허용이라 표지 색 측정 대상에 포함) ④ E안 표지 조각은 `background-image`가 아니라 `<img>`(①이 걸리게). `/XL` 전부 404로 막은 Playwright 테스트: 사진 책등 72권 유지(62권 `/L`), 깨진 이미지 0.
- **사진 책등 출처 순서 (2026-12-19~)**: `resolveSpine(book)` = ⓪ **책등 이미지 지정 `books.spine_url`**(있으면 최우선, 함수 `books` 응답의 `spines`로 옴 — 등록 판본에 책등이 없을 때 같은 책 다른 판본의 YES24 책등, 또는 표지를 YES24로 바꾸며 보존한 알라딘 spineflip. 두께는 등록 판본 치수) → ① **YES24 `sideCover`**(책 id → Edge Function `yes24-books` action `books`가 서버에서 `isbn13/yes24_item_id`를 읽어 조회, `/L`→`/XL` 1200px) → ② 알라딘 `spineflip`(아래) → ③ 미니 표지 책등(E안) → ④ 팔레트. YES24는 책등이 없는 상품에도 "이미지 준비중"(420×600)을 주므로 **가로/세로 > 0.3이면 책등 아님**으로 거른다(`probeSpine`). YES24 이미지는 모두 1200px라 높이는 판형 세로 mm(`l`)로: `240px × clamp(l/240mm, 0.75, 1)`. **두께 = YES24가 지정한 두께(`height` mm) 그대로 ÷ 세로(`l`)**(`bookThicknessMm`, 사용자 결정 2026-12-19 — 쪽수 보정 안 함. `height` 없을 때만 쪽수×0.06+2mm, 최소 12px). YES24 책등 사진은 실제보다 평균 1.26배 얇게 잘려 있어(61권 실측) 사진 비율로 그리면 너무 가늘다 → 상자는 실제 두께로, 사진은 **원본 비율로 가운데** 두고 남는 좌우는 같은 사진을 흐리게 늘려 채운다(글씨는 안 늘어남 — 가로 늘림은 폐기된 방식). 사진보다 얇게는 줄이지 않는다. 조회 결과는 `src/lib/yes24.ts`가 40ms 모아 60권씩 순차 요청 + localStorage 3일 캐시(`moabook.yes24.v4` — 항목 `{v: YES24정보, s: spine_url}`; 30분 넘은 항목은 화면은 캐시로 그리고 세션당 한 번 뒤에서 다시 받음 → `spine_url`·연결 변경이 3일 늦지 않음), 서버는 `yes24_cache` 테이블 7일 캐시(service_role 전용). 서가 의존성은 `useSpineDimsVersion()`이 YES24 버전까지 합쳐 준다.
  - **기존 98권 연결(2026-12-19)**: 92권 연결(ISBN 정확 41·표지 대조 43·제목만 추정 8), 6권은 같은 판본이 YES24에 없어 미연결(알라딘 책등 유지) — `20261219000002_yes24_backfill.sql`. 연결 92권 중 YES24 실제 책등 61권.
- **사진 책등(알라딘)** (`src/lib/spineImage.ts`, `BookSpine`): 표지가 알라딘 이미지면 `cover*/<ID>_N.jpg → spineflip/<ID>_d.jpg`로 실제 책등 스캔을 그린다. 가로/세로 비율 = 실제 두께/높이(두께는 페이지 수에 비례). **원본 비율 그대로** 그린다(잘림·가로 늘림 없음 — 늘리면 글씨가 뚱뚱해지고, 범위 압축하면 두께 차이가 사라져 둘 다 폐기). 모든 책 같은 배율: 높이 `240px × clamp(h/860, 0.75, 1)`(저해상도 150px 스캔 대비 하한), 두께 = 높이 × w/h(최소 8px). 두께를 확보하려고 서가 칸 책 자리를 252px(위 여백 pt-3, 책 최대 240px)로 키웠다 — `SHELF_BOOK_AREA_H`·`SHELF_BOOK_PX`·`SPAN_MAX_PX(217)`·`SHELF_ROW_H(275)` 함께 변경.
  - 🧪 **개발 서버 전용 `SPINE_PHOTO_ONLY`**: `npm run dev`에서 `?spineOnly=1`이면 책등 사진 있는 책만 서가에 표시(기본 꺼짐 — 2026-12-19부터, `?spineOnly=0`으로 끔, 탭 세션 유지). 배포 빌드는 `import.meta.env.DEV`라 항상 꺼짐. 처음 보는 책은 CSS 책등으로 그리고 `new Image()`로 재서 치수를 메모리+localStorage(`moabook.spineDims.v1`)에 캐시. 책등이 아닌 그림은 `null`(영구), 내려받기 실패는 하루만 `null`(아래 '책등 로딩 속도·실패 복구'). 서가 칸 나누기(`Bookshelf`·`CommunityShelfPanel`)는 `spineWidthForBook` + `useSpineDimsVersion()` 의존성으로 치수가 잡히면 재배치.
  - **미니 표지 책등(E안, 2026-12-19 사용자 선택 — A안 인쇄된 책등 대체)** — 사진 책등이 없는 모든 책(`printedSpineFor`): 위쪽 **24%에 표지 조각**(표지를 책 높이 90%로 키워 `center 30%` 크롭, 아래 2px 흰 경계) + 아래 단색 바탕(표지 가운데 띠 평균색, 캔버스 샘플 `moabook.coverTone.v1` / 못 재면 팔레트 색)에 **세로 제목 좌우 가운데**(`lineHeight:1`로 줄 상자=글자 크기 → 가운데가 글자 기준). 저자·출판사 띠는 없음. 표지가 없으면 조각 없이 제목만. 사진 책등과 같은 좌우 음영·그림자. 두께·높이는 YES24 치수, 없으면 제목 길이 기반 옛 값. 글자 크기 = min(제목 길이 기반 × 0.75 (9~12px), (두께-4)/1.4, 최소 8px) — 사진 책등 글씨보다 크면 튀어서 줄임(2026-12-19). 시안 비교: https://claude.ai/artifact/NFedBXxtL8SAYJbCaZQMFb
  - **사진 책등이 없는 이유(2026-12-17 실측, 공개 95권)**: 알라딘 표지 68권 중 54권 있음/14권 404 — 알라딘이 **상품(판본)별로** 책등을 스캔해서, 구판·특별판·초판본 등 특정 판본은 없다(예: 총 균 쇠 12307/56 판은 없고 다른 판은 있음). 나머지 27권은 표지가 알라딘이 아님(사용자 사진 11·오픈라이브러리 11·구글북스 2·없음 3) → 책등 소스 자체가 없다.
  - **불변식**: 사진 책등이 없거나(약 40~50%) 로드 실패하면 **항상 CSS 책등 폴백**. 리본·이름칩·대여중 흐림·×N 배지는 사진 위에도 그대로. `spineflip`은 **알라딘 비공식 경로**라 막힐 수 있다(폴백이 있으니 깨지진 않음). Storage로 복사 저장하지 않는다(저작권·약관).
- **주의**: `LibraryPage`/`BorrowedBooksTab`은 `/library` 프리뷰로만 접근 가능(🧩 정식 미도입). `BookCover`는 `MemberProfileModal`에서만 사용.

- **관심 장르 맨 윗줄 (2026-12-19~)**: `profiles.favorite_genres text[]`(마이그 `20261219000003`, 컬럼 GRANT select/update authenticated — profiles는 컬럼 단위 권한). 공유 상태 `useFavoriteGenres`(저장 즉시 서가 반영). 고르는 곳 4군데, 모두 `GenreChips`('기타' 제외 11개): ① 온보딩 `genres` 단계(소개 다음, 로그인 시만, 건너뛰기 가능) ② `ProfileSetupModal`(선택 항목, 따로 저장 — 실패해도 가입 마무리는 진행) ③ 프로필 편집 "주로 읽는 장르" ④ 서가 위 `FavoriteGenrePrompt`(안 고른 사람에게만, ×로 닫으면 이 기기에서 다시 안 뜸 — 기존 가입자용). 서가 순서는 아래 '장르별 칸' 참고(관심 장르가 맨 위). 컬럼이 없으면(마이그 전) 빈 목록으로 보고 저장만 실패 토스트.
- **영문 도서 필터 (2026-12-19~)**: 장르가 아니라 **필터**. 장르 드롭다운 맨 아래 '영문 도서만 N권'(영문 제목 = 한글 없음 + 로마자 있음, `isEnglishTitle`). 켜면 영문 제목 책만, 장르와 같이 켜면 그 장르의 영문 도서만(AND). 장르 권수·영문 권수는 서로의 선택 안에서 센다. 트리거 라벨 '영문 도서, …', 필터 뱃지·초기화 포함. **책의 장르는 원래 값 유지** — 한때 영문 서적 장르로 일괄 변경(`20261219000006`, 지금은 no-op)했다가 `20261219000007`로 원래 장르 복구(사용자 결정).
- **장르별 칸 (2026-12-19~)**: 책등·표지 보기 모두 **장르마다 새 칸**에서 시작, 칸 라벨(`ShelfLabel`): 칸 오른쪽 위에 한글 장르명·권수·'★ 관심'만 작게(2026-12-19 시안 H의 뒷판 영문 큰 글씨는 사용자 요청으로 제거). 칸 뒷판은 `relative overflow-hidden`, 책 자리는 `relative z-[1]`(EditorialShelf·CoverShelf 둘 다). 순서: 거래 중인 책 → 관심 장르(고른 순서) → 나머지 `GENRES` 순('기타' 맨 끝). 장르 안 순서는 정렬 옵션 그대로. 라벨 시안 비교: https://claude.ai/artifact/VQChHdT6ZZjR5GPiTx4d4f
- **돋보기 (2026-12-19~)**: 책등 보기에서 **길게 누르면(380ms, 그 전에 8px 넘게 움직이면 스크롤로 보고 취소)** 손가락 위에 그 칸을 2.4배로(`useShelfLoupe`, **둥근 말풍선 렌즈** 지름 156px·흰 4px 테두리(box-shadow — border면 좌표 밀림)·손가락을 가리키는 꼬리, 손가락 위 118px, 위에 자리 없으면 아래로). 누른 채 움직이면 따라가고(스크롤 막음), 떼면 닫힘 + 그 손짓의 클릭은 삼켜 상세가 열리지 않음. 칸 DOM(`[data-shelf-row]`)을 복제해 확대(React 리렌더 없음). 서가 틀에 `select-none`·`-webkit-touch-callout:none`. ⚠️ 훅은 `shelfFrameRef` 선언 **뒤**에서 호출할 것(앞이면 런타임 TDZ — tsc가 못 잡음).

## 10. 책 상세 · 좋아요 · 위시리스트 · 대기열  ✅
- **책 상세**(`BookDetailWithActions`): 소유자정보/상태/같은 책 가진 이웃/대기열/좋아요/신고/모드별 CTA.
- **좋아요**(`liked_books`, UNIQUE(user,book)): 하트 + “관심 도서” FAB. ⚠️ 생성 types.ts에 없어 `as any` 캐스팅.
- **위시리스트**(`wishlists`): 갖고 싶은 책(좋아요와 별개). 이웃이 채팅으로 응답. 등록 시 위시 매칭 알림.
- **대기열**(`book_waitlist`, UNIQUE(book,user)): 대여중 책 줄서기. 반납되어 `available`되면 트리거 `notify_waitlist_on_available`가 **첫 대기자+소유자**에게 알림.
- **YES24 출처 표기**: YES24에 연결된 책(`useYes24(book.id)`)은 소개 아래 "도서 정보 제공: 예스24 ↗"(상품 상세 링크, 새 탭). 약관 필수 — 지우지 말 것.
- **불변식**: 대기열은 **자동 배정 안 함**(알림만). 대기자는 성공 대여 후에도 자동 제거 안 됨(수동/책삭제 cascade). 알아둘 한계.
- **변경 시 확인**: 좋아요 토글, 위시 추가→채팅, 대기 등록→반납 시 알림.

## 11. 커뮤니티 (가입/게시판/책장)  ⚠️
- **무엇**: 커뮤니티 생성/가입(PIN·초대링크)/탈퇴, 멤버·역할·강퇴/밴, 게시판(글·댓글·책카드), 커뮤니티 책장.
- **데이터 흐름**: `communities`(+ `communities_public` 뷰), `community_members`(role, is_banned, kick_count, notifications_enabled, member_count), `community_posts`/`community_comments`, `books.community_id`. 초대는 SECURITY DEFINER `join_via_invite`(밴 인지, 서버 검증).
- **불변식**: 밴된 멤버는 재가입/게시판 접근 불가(RLS `is_banned`). 게시판 글/댓글은 비밀번호 아닌 **멤버십**으로 보호.
- **⚠️ 이슈**:
  - **PIN이 해시가 아니라 base64**(`btoa`)이고 `pin_hash`가 인증 유저에게 읽힘 → 클라 우회 가능. 서버 검증되는 유일한 경로는 초대링크. (보안 개선 필요)
  - **밴 시 `member_count` drift**: 밴은 UPDATE인데 `update_member_count` 트리거는 INSERT/DELETE에만 반응 → 밴 멤버가 카운트를 부풀림(목록엔 안 보임).
  - communities SELECT 정책 중복(`20260214084619`가 전체 공개로 재개방) → `pin_hash` 노출.
- **변경 시 확인**: 생성→자동 admin 가입, 초대링크 가입, 게시판 글/댓글 CRUD, 커뮤니티 책 필터(`?community=`).

## 12. 프로필 · 차단 · 신고  ✅
- **프로필**: 닉네임/아바타/국가/지역/성별/나이/소개. `profiles`(SELECT 전체 공개, UPDATE 본인). 아바타 Storage `avatars`. 닉네임 유니크 재검사(23505).
- **차단**(`blocked_users`): 양방향 `is_blocked_between()`가 `messages`/`books`/`conversations` RLS에 반영(클라 숨김 + 서버 차단).
- **신고**(`reports`, context 스냅샷, 신고자-대상 유니크). 관리자 해결 UI.
- **⚠️ 주의**: `profiles` SELECT가 전체 공개라 `gender`/`age`의 `*_public` 프라이버시가 **UI에서만** 걸림(원시 쿼리엔 노출). 이용약관 4조②가 “대한민국 거주자”라 코드(SG 전용)와 불일치.

---

# P2 — 부가 / 차별화

## 13. 가상공간 (Phaser)  ✅
- **무엇**: `/space`(전체 도서관), `/space/community/:id`(커뮤니티룸). 매니페스트 기반 룸, 상호작용 가구(게시판/책장), 캐릭터 에디터, 멀티플레이어(Presence), 오프라인 멤버 zzz, 이름표, 이모트 파티클, 근접 채팅, 읽는 책 말풍선(표지+클릭 상세).
- **데이터 흐름**: 정적 `manifest.json`. `profiles.pixel_avatar`(jsonb) + `reading_book`(jsonb 스냅샷)/`reading_book_id`. Realtime 채널 `space:global`/`space:community:{id}` — Presence(track: userId,nickname,avatar,readingBook,x,y,dir,moving) + broadcast(bubble). 원격 아바타는 캔버스 텍스처로 합성. 표지는 HTMLImageElement→텍스처(`loadCover`).
- **불변식**:
  - 저장된 아바타가 삭제된 에셋을 참조해도 죽지 않게: `loadImageSafe` + `clampToManifest` + 존재하는 텍스처만 필터(회귀 주의).
  - 입력 포커스 중 WASD 이동 억제.
  - 읽는 책 표지 텍스처/변경감지 키 = `id || coverUrl || title`(임의의 책은 id=null).
  - **전체 도서관 매니페스트엔 action(게시판/책장)이 없음** — 책장 클릭→책은 커뮤니티룸에서만.
- **변경 시 확인**: 캐릭터 저장→반영, 다른 접속자 표시/이동, 이모트, 근접 채팅, 읽는 책 검색 지정→말풍선 표지→클릭 상세. ⚠️ **마이그레이션 `20260731000002_reading_book_snapshot.sql`(profiles.reading_book jsonb) 실행 필요.**

## 14. 회원 탈퇴 · 관리자  ✅
- **탈퇴**: `delete-account` Edge Function(본인 JWT 검증→admin.deleteUser), 불가 시 PDPA 메일 폴백.
- **관리자**: `AdminPortal`(유저/책/신고/대시보드), 밴/해제 RPC(`admin_ban_user` 등, types 미포함 `as any`).

---

# 알려진 버그 · 리스크 (착수 후보)

| 심각도 | 항목 | 상태 |
|---|---|---|
| ✅ 해결 | 반납 임박/연체 알림 미작동 | 20260731000004 `COALESCE(return_date,end_date)` + DB_CHECKS 4번 true 확인(2026-08-02) |
| ✅ 확인 | 웹푸시 트리거 레포 밖 | DB_CHECKS 1번 true — `notifications` push 트리거 **존재 확인**(2026-08-02). 여전히 레포 밖이라 재구축 시 주의 |
| ✅ 해결 | 커뮤니티 PIN 우회 | 20260802000007 동적 GRANT로 `pin_hash` SELECT 회수(pin은 bcrypt, 검증은 RPC) |
| ✅ 해결 | member_count drift(밴) | 20260731000005 `UPDATE OF is_banned` 트리거 + DB_CHECKS 5번 true |
| ✅ 해결 | notify_on_new_message `::uuid` 무방비 캐스트 | 20260802000004 `safe_uuid()`로 교체(notify_pending_requests 포함) |
| ✅ 해결 | profiles gender/age·telegram_chat_id 프라이버시 | 20260802000005/6 `profiles_public` 뷰(_public 게이트) + RPC + base 컬럼 회수 |
| ✅ 해결 | 이용약관 지역(KR) vs 코드(SG) | TermsPage 4조·12조 싱가포르로 수정(2026-08-02) |
| ✅ 해결(2026-12-19) | ~~알라딘 OpenAPI 2026-10-30 종료~~ → 검색·책등을 **YES24 Open API**로 전환(구글북스 폴백 유지) | 마이그 `20261219000001`·`…02` 실행 필요. YES24 Basic 한도(하루 2만) 초과 시 429 → 검색은 구글 폴백, 책등은 알라딘/표지 폴백 |
| ⚠️ 리스크 | YES24 `/XL` 책등 크기는 문서에 없는 경로(문서엔 `/L`만) | 실패하면 `onError`로 알라딘/표지 책등 폴백 |
| ⚠️ 리스크 | 사진 책등 `spineflip`은 알라딘 비공식 경로 | 막히면 CSS 책등으로 자동 폴백(기능 손상 없음, 모양만 복귀) |
| 🧩 잔여 | LibraryPage/BorrowedBooksTab 프리뷰·`signInWithGoogle` 등 데드코드 | 정리 대상(진행 예정) |

---

# 공용 뷰 안전 규칙

**사고 (2026-08-17):** 남의 프로필을 열면 "프로필을 찾을 수 없습니다"만 떴다.
원인은 `profiles_public` 뷰에서 `featured_badge`·`badges_public` 두 컬럼이 사라진 것.

무슨 일이 있었나 —
1. `20260802000008_badges.sql` 이 뷰에 배지 컬럼 두 개를 더했다.
2. `20260811000001_profiles_mrt_station.sql` 이 `mrt_station` **하나를 넣으려고**
   `DROP VIEW` → `CREATE VIEW` 하면서 **컬럼 목록을 그 이전 버전 기준으로 다시 적었다.**
3. 배지 컬럼이 조용히 빠졌다. 마이그레이션은 성공, 빌드도 통과.
   깨지는 건 그 컬럼을 select 하는 화면 하나뿐이라 아무도 몰랐다.

## 규칙
- **뷰를 고칠 때 컬럼 목록을 새로 쓰지 않는다.** 바로 위 정의를 복사해 붙이고 한 줄만 더한다.
- `DROP VIEW` → `CREATE VIEW` 를 하기 전에, **그 뷰를 만든 가장 최근 마이그레이션을 찾아 읽는다.**
  `grep -n "CREATE VIEW public.<이름>" supabase/migrations/*.sql | tail -1`
- 이 함정이 있는 공용 객체: `profiles_public`(남의 프로필을 보는 **유일한** 통로),
  `handle_new_user`(가입 트리거 — 컬럼 하나 빠지면 그 값이 영영 안 들어간다).
- 뷰는 **컬럼이 없어도 만들어진다.** 타입체크·빌드·마이그레이션 어느 것도 못 잡는다.
  잡을 수 있는 건 실제로 그 화면을 열어보는 것뿐 → `npm run smoke`.

---

# 트리거 안전 규칙
> 공용 테이블(`notifications`, `messages`, `transactions`, `books`)에 트리거를 붙일 때 **반드시**:

1. **외부 호출은 감싼다** — `net.http_post` 등은 `BEGIN … EXCEPTION WHEN OTHERS THEN raise warning … END`. 안 감싸면 발송 실패가 부모 INSERT를 롤백시켜 **거래가 마비**된다.
2. **pg_net 쓰는 함수는 `set search_path to 'public','net','extensions'`** — 빠지면 pg_net 내부 참조 실패(과거 OOM).
3. **AFTER INSERT 트리거에서 던지는 예외 = 부모 INSERT 롤백**. 타입 캐스트(`::uuid` 등) 같은 throw 지점을 조심.
4. **새 트리거/알림 추가 후 반드시** 대여 요청·수락·반납 메시지 저장(tier1 경로)을 **실제로 테스트**. `npm run build` + `npm run check:notifications`도 통과시킬 것.

**실제 사고 기록** — 2026-07-30 텔레그램 트리거 추가 시 `search_path` 누락 → `net.http_post` OOM → `[대여 요청]/[대여 수락]` 메시지 INSERT가 통째로 실패(핵심 거래 마비). search_path 지정 + EXCEPTION 래핑으로 해결.

---

_최종 갱신: 2026-08-02. 정적 QA + 빌드 통과 기준. 기능 변경 시 이 문서의 해당 항목 불변식/작동상태를 함께 갱신할 것._
_2026-08-02 세션 반영: 위 알려진 버그 대부분 해소(반납알림·pin_hash·member_count·uuid캐스트·프라이버시·약관). 관련: docs/DB_CHECKS.sql, docs/ACCESS_AUDIT.md, docs/FUNNEL_METRICS.md._

# 새 표를 만들 때 — 두 가지를 반드시 같이 한다

`book_community_visibility`(2026-08-20)를 만들면서 **둘 다 빠뜨려 화면이 죽었다.**

## 1. RLS 정책만으로는 못 읽는다 — GRANT가 따로 필요하다
Postgres에서 RLS는 "어느 **행**을 볼까"를 거르는 층이고, 그 앞에 "이 **표**에 접근할 수 있는가"라는
권한 층이 따로 있다. 정책이 아무리 허용해도 GRANT가 없으면 `42501`로 막힌다.

```sql
GRANT SELECT ON public.<표> TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.<표> TO authenticated;
```

## 2. 두 표를 함께 참조하면 기존 임베드가 깨진다 (PostgREST 300)
새 표가 `books` 와 `communities` 를 각각 참조하자, 그 둘 사이에 경로가 **둘**이 됐다.

```
books.community_id → communities
books → book_community_visibility → communities
```

PostgREST 는 어느 쪽인지 못 정해 **HTTP 300 (Multiple Choices)** 를 낸다.
증상이 고약하다 — **4xx가 아니라 콘솔 에러에도 안 걸리고**, 화면에는
"책 목록을 불러오지 못했습니다"만 뜬다.

해결: 임베드에 **FK 이름을 못박는다.**
```ts
community:communities!books_community_id_fkey(name)
```

⚠️ **연결 표(junction table)를 추가하면, 그 표가 잇는 두 표 사이의 기존 임베드를 전부 찾아
FK를 명시한다.** 이번엔 6개 파일이었다.

---

# 외부 도서 API 문자열 — 반드시 엔티티를 푼다

알라딘·구글 도서는 제목/저자/소개를 **HTML에 꽂힐 것을 전제로 이스케이프해서** 준다.
그래서 『"나는 맞고 너는 틀리다"』가 `&quot;나는 맞고 너는 틀리다&quot;` 로 온다.

우리는 그 값을 React 텍스트로 그리므로(=이미 안전하게 이스케이프된다) **엔티티가 글자 그대로 보이고**,
그 상태로 등록하면 **DB에 `&quot;` 가 박혀** 검색·정렬까지 어긋난다. 화면 버그가 아니라 데이터 버그다.

- 푸는 곳은 **`src/hooks/useBookSearch.ts` 한 곳**이다. 세 소스가 전부 여기를 지난다.
  화면단에서 각자 풀면 새 화면이 생길 때마다 다시 샌다.
- `src/lib/decodeEntities.ts` 는 문자열 치환만 한다.
  ⚠️ `innerHTML` 로 푸는 흔한 요령은 쓰지 않는다 — 외부 문자열을 HTML로 해석시키는 것이라
  `<img onerror=...>` 가 그대로 실행된다.
- 회귀 검사: `npm run test:decode` (실제 소스를 트랜스파일해 검사한다)

**검색 소스를 추가하면** 매퍼에서 `decodeEntities` 를 통과시키고 `scripts/decode.test.mjs` 에
그 소스가 주는 형태를 한 줄 추가한다.

## 첫 검색만 유독 느린 이유 — Edge Function 콜드 스타트

Supabase Edge Function 은 한동안 안 부르면 잠든다. 그래서 **그 세션의 첫 검색만**
콜드 스타트를 뒤집어쓴다("갑자기 느려졌다"의 정체). 깨어 있으면 왕복 0.4~0.7초다.

검색창이 뜨는 순간 `warmBookSearch()` 로 빈 질의를 한 번 보내 깨워둔다 —
대기 시간이 사용자가 제목을 입력하는 시간과 겹쳐 사라진다.
질의가 2글자 미만이면 함수(`yes24-books`)는 YES24를 부르지 않고 즉시 빈 배열을 주므로 API 한도를 쓰지 않는다.

## 앱 OTA 업데이트 (2026-12-22~, iOS 1.0.2(25)부터)
- **무엇**: iOS 앱의 웹 화면을 앱스토어 심사 없이 갱신한다. Vercel에 배포하면 앱도 다음 실행 때 같은 화면이 된다.
- **데이터 흐름**:
  1. Vercel 빌드(`scripts/ota-bundle.mjs`)가 `/ota/manifest.json` + `/ota/<version>.zip`을 만든다.
  2. 앱(`src/lib/ota.ts`)이 manifest를 확인한다.
  3. 플러그인 `@capgo/capacitor-updater`(수동 모드, Capgo 서버·통계 미사용)가 `download` → `next`로 처리한다.
  4. 다음 백그라운드나 재시작 때 적용된다.
- **불변식**:
  - 자기보다 오래된 웹(`builtAt`)으로 내려가지 않는다.
  - `otaMinNativeBuild` 미만 앱은 받지 않는다.
  - 새 번들이 15초 안에 `notifyAppReady`를 못 하면 자동 롤백한다.
  - 로컬 빌드(`cap sync`)에는 zip이 들어가지 않는다.
  - 웹(브라우저)에서는 아무 요청도 하지 않는다.
- **작동 상태**: 시뮬레이터에서 확인 — 다운로드, 적용(화면 바뀜), 롤백 없음. 실제 기기는 1.0.2(25) 출시 후 첫 배포 때 확인 필요.


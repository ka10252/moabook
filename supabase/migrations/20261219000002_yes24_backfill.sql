-- 기존 책 98권 YES24 연결 (2026-12-19, Claude 매칭)
-- 판정: isbn = 알라딘 표지 URL의 ISBN으로 정확히 같은 판본 / image = 등록 표지와 YES24 표지를 눈으로 대조
--       guess = 제목·저자만 확인(등록 이미지가 실물 사진이 아니거나 없음)
-- 연결 안 함 6권: 같은 판본이 YES24에 없어 알라딘 책등을 유지한다(목록은 맨 아래 주석).
-- updated_at 이 바뀌어 '최근 수정순'이 섞이지 않게 트리거를 잠시 끈다. 재실행 안전.
BEGIN;
ALTER TABLE public.books DISABLE TRIGGER update_books_updated_at;
UPDATE public.books SET isbn13 = '9788937477317', yes24_item_id = 148743172 WHERE id = 'd6ece31f-fd67-4318-8aae-10561a8bd9e2';  -- [isbn] 꽤 낙천적인 아이
UPDATE public.books SET isbn13 = '9791194324799', yes24_item_id = 147562218 WHERE id = '309055c5-5fae-4012-b586-3f7317298e33';  -- [image] 여름어 사전
UPDATE public.books SET isbn13 = '9791195327799', yes24_item_id = 44375225 WHERE id = 'fee0d758-bbda-458a-b7db-f5c6df62bc8e';  -- [image] 빅데이터를 활용한 예측마케팅 전략
UPDATE public.books SET isbn13 = '9788937460449', yes24_item_id = 176787, cover_url = COALESCE(NULLIF(cover_url, ''), 'https://image.yes24.com/goods/176787/L') WHERE id = '9b3a621a-a50e-4042-8b8c-379c8306b5f1';  -- [guess] 데미안
UPDATE public.books SET isbn13 = '9791196918033', yes24_item_id = 91165789 WHERE id = 'a6e1d91c-42fc-42f9-bbf0-8d33a9bb972d';  -- [image] 비전공자를 위한 이해할 수 있는 IT 지식
UPDATE public.books SET isbn13 = '9788956605593', yes24_item_id = 6111280 WHERE id = 'b8503e84-1fdf-4958-9d73-155175887b5d';  -- [isbn] 불안
UPDATE public.books SET isbn13 = '9780804139298', yes24_item_id = 9109477 WHERE id = '0dd41b68-ec45-42d9-8093-b192f9a10609';  -- [guess] Zero to One
UPDATE public.books SET isbn13 = '9788962185638', yes24_item_id = 142691383 WHERE id = '161ae046-abea-4982-9ae2-01a98fd210d9';  -- [isbn] 맨큐의 경제학
UPDATE public.books SET isbn13 = '9791198698025', yes24_item_id = 153525816 WHERE id = 'e5d92f29-f3dd-400d-8e48-44dc69481a3b';  -- [image] 자유론
UPDATE public.books SET isbn13 = '9788965402916', yes24_item_id = 97701103 WHERE id = 'aad3e574-3e9c-40f1-8fab-bcd72c7a76e7';  -- [isbn] 빅데이터 시대, 성과를 이끌어 내는 데이터 문해력
UPDATE public.books SET isbn13 = '9788931480634', yes24_item_id = 152443479 WHERE id = 'e4719528-0f0b-4ebb-82cd-c353c18dc9f2';  -- [isbn] 데이터 시각화와 탐색 with POWER BI 3rd
UPDATE public.books SET isbn13 = '9791193394151', yes24_item_id = 124491741 WHERE id = '606aeb84-5893-4d6a-a7c9-c0154ec3bc15';  -- [image] 미국주식 처음공부
UPDATE public.books SET isbn13 = '9781501139239', yes24_item_id = 33197577 WHERE id = 'a4023568-f63f-4ba9-a983-085c96100fd1';  -- [image] The Seven Husbands of Evelyn Hugo
UPDATE public.books SET isbn13 = '9791143012821', yes24_item_id = 167507480 WHERE id = 'e4aef210-8c22-46e0-80ab-40e4bc405650';  -- [image] 기독교와 AI
UPDATE public.books SET isbn13 = '9791191891287', yes24_item_id = 117716170 WHERE id = '89dde90f-fd3e-4e1d-87a5-99d71844dedb';  -- [image] 메리골드 마음 세탁소
UPDATE public.books SET isbn13 = '9780141441146', yes24_item_id = 2003275 WHERE id = '759a6fc3-1664-45fd-9b07-2b3b1308a600';  -- [guess] Jane Eyre
UPDATE public.books SET isbn13 = '9788954651868', yes24_item_id = 62001724 WHERE id = '418b1345-0cea-4cc6-b692-1d52b4d8305b';  -- [isbn] 야간비행
UPDATE public.books SET isbn13 = '9780241252086', yes24_item_id = 23106619, cover_url = COALESCE(NULLIF(cover_url, ''), 'https://image.yes24.com/goods/23106619/L') WHERE id = '6b1dd249-1aa6-4ea1-9bae-ca7f18e32ac4';  -- [guess] White Nights by Fyodor Dostoyevsky
UPDATE public.books SET isbn13 = '9791170610359', yes24_item_id = 122457906 WHERE id = '03ac045f-a143-4bb3-b373-1023cead3993';  -- [image] 시대예보: 핵개인의 시대
UPDATE public.books SET isbn13 = '9788953119901', yes24_item_id = 11301835 WHERE id = '0b59823c-2a8c-4e85-a9ae-175f7cab38f5';  -- [isbn] 팀 켈러의 일과 영성
UPDATE public.books SET isbn13 = '9791167901484', yes24_item_id = 116586056 WHERE id = '49808fff-3357-4152-9ca6-12423d2b8cbc';  -- [image] 나미야 잡화점의 기적
UPDATE public.books SET isbn13 = '9791170832454', yes24_item_id = 143549259 WHERE id = '3b2ac400-c43c-41da-bd64-a50acd22d11b';  -- [image] 새가족반
UPDATE public.books SET isbn13 = '9788960921504', yes24_item_id = 3931104 WHERE id = '22236f1f-93c2-4fb9-b631-f7c03a73f960';  -- [image] 개혁주의 서론
UPDATE public.books SET isbn13 = '9788956605593', yes24_item_id = 6111280 WHERE id = '61b3c975-c40c-4455-8ff6-b2b62d844149';  -- [isbn] 불안
UPDATE public.books SET isbn13 = '9788954646079', yes24_item_id = 42798224 WHERE id = 'aa2f9fa5-c965-405c-8d93-47e9f784b287';  -- [image] 바깥은 여름
UPDATE public.books SET isbn13 = '9788932023151', yes24_item_id = 7328528 WHERE id = 'df75e5d8-dd25-414c-8aa8-569d0bf506e9';  -- [isbn] 비행운
UPDATE public.books SET isbn13 = '9788998441012', yes24_item_id = 8759796 WHERE id = '99417230-80e6-4adb-a7fb-ae2862a2ae09';  -- [isbn] 모순
UPDATE public.books SET isbn13 = '9788988027400', yes24_item_id = 1377517 WHERE id = 'ad2b09bc-d27a-491e-b4c8-46c0e725a457';  -- [isbn] 죽은 시인의 사회
UPDATE public.books SET isbn13 = '9788996792970', yes24_item_id = 8255290 WHERE id = 'b34543b4-80f1-4fb4-8dce-a370e6717e3a';  -- [isbn] 구본형의 그리스인 이야기
UPDATE public.books SET isbn13 = '9791194530527', yes24_item_id = 163335102 WHERE id = '2d90799a-1add-477b-81f8-b3e0e6baa475';  -- [image] 삶이 흔들릴 때 뇌과학을 읽습니다
UPDATE public.books SET isbn13 = '9791193078082', yes24_item_id = 121511651 WHERE id = 'e149281c-0cf9-45ce-9abb-f0d682bbd334';  -- [image] 오펜하이머 각본집
UPDATE public.books SET isbn13 = '9788936400002', yes24_item_id = 152110464 WHERE id = '7b98cbd3-3536-46db-92c6-eab4a053028e';  -- [isbn] [큰글자도서] 혼모노
UPDATE public.books SET isbn13 = '9791192908236', yes24_item_id = 119650815 WHERE id = '1e5bb916-1603-4bd7-b8dd-459b359da442';  -- [image] 아메리칸 프로메테우스
UPDATE public.books SET isbn13 = '9788932814681', yes24_item_id = 33569915 WHERE id = 'd1a88ce4-31c7-4e29-8b54-0e203cc46c00';  -- [isbn] 하나님 나라를 욕망하라
UPDATE public.books SET isbn13 = '9788932821085', yes24_item_id = 2359641 WHERE id = '63884083-9976-45f9-9579-e11a40ed5551';  -- [isbn] 아무도 보는 이 없을 때 당신은 누구인가?
UPDATE public.books SET isbn13 = '9788932814322', yes24_item_id = 24263217 WHERE id = '0a18dbdd-bc94-4242-b474-4ded9d913bd6';  -- [guess] 하나님의 음성
UPDATE public.books SET isbn13 = '9791192675244', yes24_item_id = 116618353 WHERE id = '3cd2e226-976e-4758-8291-16d7d5c0b31a';  -- [image] 옥중서신
UPDATE public.books SET isbn13 = '9788976048370', yes24_item_id = 196574992 WHERE id = '3563527d-6d39-44cc-ab3b-90452ffef16a';  -- [isbn] 그리움이 나를 밀고 간다
UPDATE public.books SET isbn13 = '9780061129735', yes24_item_id = 2070969 WHERE id = '5d609862-b883-4250-84a3-a3760ef79435';  -- [guess] The Art of Loving
UPDATE public.books SET isbn13 = '9788944724442', yes24_item_id = 23164832 WHERE id = '58354279-ff2c-4528-bf2e-5593798c2556';  -- [isbn] 기독교강요
UPDATE public.books SET isbn13 = '9791188331796', yes24_item_id = 90428162 WHERE id = 'ae7d1708-99b6-4b73-aeaf-1657dbc27118';  -- [image] 돈의 속성
UPDATE public.books SET isbn13 = '9788954672214', yes24_item_id = 90367403 WHERE id = '2f3e559d-332a-43c8-a835-467819a71644';  -- [image] 시선으로부터,
UPDATE public.books SET isbn13 = '9788932815640', yes24_item_id = 2715839 WHERE id = '4fbe6b23-ddda-4487-b78d-80fbb785199a';  -- [image] 톰 라이트와 함께하는 기독교 여행
UPDATE public.books SET isbn13 = '9781250123824', yes24_item_id = 72249410 WHERE id = '7517d1fc-ceae-4ee1-930b-936467a0c52b';  -- [image] Factfulness
UPDATE public.books SET isbn13 = '9788986836837', yes24_item_id = 115275383 WHERE id = '4a427b81-40ec-4e82-9753-dc2ddef5d089';  -- [isbn] 왜 나는 너를 사랑하는가
UPDATE public.books SET isbn13 = '9791191183351', yes24_item_id = 180207187 WHERE id = 'ebd72856-7d4c-4bca-bf88-d46c034c6ea8';  -- [image] 경제기사 궁금증 300문 300답
UPDATE public.books SET isbn13 = '9791141602376', yes24_item_id = 147560984 WHERE id = '437c6ee2-8d2f-48ad-955d-98d0275f1efc';  -- [image] 안녕이라 그랬어
UPDATE public.books SET isbn13 = '9788973432158', yes24_item_id = 1466841 WHERE id = 'f982b301-33de-4493-bf17-2c0059547887';  -- [isbn] 미국을 움직이는 작은 공동체, 세이비어교회
UPDATE public.books SET isbn13 = '9791167960887', yes24_item_id = 117482838 WHERE id = '56c4f0c6-a925-44a0-b8f6-28deaa25837f';  -- [image] 퀀텀스토리
UPDATE public.books SET isbn13 = '9788937463105', yes24_item_id = 9397881 WHERE id = 'e1b2870b-b8e9-46c7-8f0f-a549b89eff07';  -- [isbn] 노르웨이의 숲
UPDATE public.books SET isbn13 = '9788998046682', yes24_item_id = 23599602 WHERE id = 'e9c59152-8b6a-4011-8106-109ecf406ad2';  -- [image] 초판본 하늘과 바람과 별과 詩
UPDATE public.books SET isbn13 = '9788962623512', yes24_item_id = 94457850 WHERE id = '5dfe9b37-64de-4bb5-ae6e-97cf1077b61b';  -- [isbn] 장애의 역사
UPDATE public.books SET isbn13 = '9780340863541', yes24_item_id = 6817849 WHERE id = 'd6b9e5d2-4bed-447e-9c5f-dd9dbe1dc844';  -- [image] Knowing God
UPDATE public.books SET isbn13 = '9781534401198', yes24_item_id = 61531958 WHERE id = 'f542d64c-6904-44fe-9258-7ea410f079ec';  -- [image] Shoe Dog
UPDATE public.books SET isbn13 = '9780804137409', yes24_item_id = 95459987 WHERE id = 'fea9bcf5-fae2-4bee-9959-bd2085c950c7';  -- [image] Essentialism
UPDATE public.books SET isbn13 = '9791160947045', yes24_item_id = 96565175 WHERE id = '931a1126-3346-4ddb-84f2-3e8ce426cde0';  -- [image] 사이보그가 되다
UPDATE public.books SET isbn13 = '9788965966524', yes24_item_id = 133846643 WHERE id = 'e1f165a3-d516-44a9-a264-28bb85199eb5';  -- [isbn] 골든아워 1
UPDATE public.books SET isbn13 = '9788965966531', yes24_item_id = 133846649 WHERE id = '637cb382-bf8f-43c3-ba48-d92e2c774e77';  -- [isbn] 골든아워 2
UPDATE public.books SET isbn13 = '9791191590289', yes24_item_id = 134869255 WHERE id = '5a31b27b-9b6d-4538-9753-eae912447670';  -- [image] 진짜 하루만에 이해하는 제약·바이오 산업
UPDATE public.books SET isbn13 = '9788932474892', yes24_item_id = 119014992 WHERE id = '53384a56-2e37-4752-b4ba-d1ba982f5e1b';  -- [isbn] 유현준의 인문 건축 기행
UPDATE public.books SET isbn13 = '9791189995522', yes24_item_id = 89329140 WHERE id = '17f091b0-5d74-4d36-bd63-95544a583fae';  -- [image] 조이 오브 워크
UPDATE public.books SET isbn13 = '9788960973923', yes24_item_id = 16510814 WHERE id = '06eb5e08-d57d-404a-9dd2-152fea5974a5';  -- [isbn] 킹덤 빌더
UPDATE public.books SET isbn13 = '9788932022888', yes24_item_id = 6425989 WHERE id = 'af06427e-1318-4687-8371-7008f9fc60bf';  -- [isbn] 피로사회
UPDATE public.books SET isbn13 = '9788932817989', yes24_item_id = 102816121 WHERE id = '10f13bd9-52aa-4f0f-a632-fca8b4f38804';  -- [isbn] 배제와 포용
UPDATE public.books SET isbn13 = '9788901297453', yes24_item_id = 154168402 WHERE id = '0a10ae91-bab7-4b97-97df-a4997d65dd67';  -- [isbn] 나는 메트로폴리탄 미술관의 경비원입니다
UPDATE public.books SET isbn13 = '9780553383713', yes24_item_id = 1578775 WHERE id = '6294211f-a6e0-47e8-afea-d4e0378d61f1';  -- [guess] Emotional Intelligence
UPDATE public.books SET isbn13 = '9788970129754', yes24_item_id = 56790392 WHERE id = 'c9c67468-ec8e-4d6a-805d-7ad884111008';  -- [isbn] 총 균 쇠
UPDATE public.books SET isbn13 = '9791169813419', yes24_item_id = 136274983 WHERE id = '45a499c3-92c7-421f-ae59-f6910cee208b';  -- [image] 어떤 어른
UPDATE public.books SET isbn13 = '9788932475134', yes24_item_id = 128724602 WHERE id = '36437383-f739-4313-a9a6-83541492d3d3';  -- [isbn] [큰글자도서] 도시는 무엇으로 사는가
UPDATE public.books SET isbn13 = '9791188047093', yes24_item_id = 45070042 WHERE id = 'e68bed94-083a-4e51-9171-1d814061f0bd';  -- [image] 의문은 지성을 낳고 믿음은 영성을 낳는다
UPDATE public.books SET isbn13 = '9788950994518', yes24_item_id = 99640630 WHERE id = '46a5b62d-62a5-448e-b259-087192462e0a';  -- [isbn] 프레임
UPDATE public.books SET isbn13 = '9781529915945', yes24_item_id = 117708511 WHERE id = 'b79d985b-ec16-486d-bb8c-5164264ec55b';  -- [image] Clear Thinking
UPDATE public.books SET isbn13 = '9780735221994', yes24_item_id = 69077299 WHERE id = '16c59ff7-1f42-44ce-af0b-b4ec09b1f82c';  -- [image] The Meritocracy Trap
UPDATE public.books SET isbn13 = '9781647823290', yes24_item_id = 102985033, cover_url = COALESCE(NULLIF(cover_url, ''), 'https://image.yes24.com/goods/102985033/L') WHERE id = '5d698101-bd3b-44ad-b52b-b11edbf24006';  -- [image] Virtual EI
UPDATE public.books SET isbn13 = '9791190582353', yes24_item_id = 93172450 WHERE id = 'dd99015d-5122-428a-8305-5a234b691590';  -- [image] 우리가 우리를 우리라고 부를 때 : N번방 추적기와 우리의 이야기
UPDATE public.books SET isbn13 = '9788925552774', yes24_item_id = 13437692 WHERE id = 'bdb74c04-cf38-45e8-97eb-86d54999e53b';  -- [isbn] 흔들리지 않고 피는 꽃이 어디 있으랴
UPDATE public.books SET isbn13 = '9788954658133', yes24_item_id = 80349064 WHERE id = '7687ee4d-913f-4a96-9429-cfb28ff07d59';  -- [isbn] 판사유감
UPDATE public.books SET isbn13 = '9788936513252', yes24_item_id = 67726743 WHERE id = '6e1cd7dc-8668-4ed7-909c-fbb4b1d6d144';  -- [isbn] 고통의 문제
UPDATE public.books SET isbn13 = '9788936506940', yes24_item_id = 1792639 WHERE id = '704b7561-9a11-4936-bfa6-8530266f8a02';  -- [isbn] 스크루테이프의 편지
UPDATE public.books SET isbn13 = '9788934108252', yes24_item_id = 1404386 WHERE id = '638fd35d-f697-43ab-a47a-ddab2bcb0ed0';  -- [isbn] 성 어거스틴의 고백록
UPDATE public.books SET isbn13 = '9791191211795', yes24_item_id = 112925077 WHERE id = 'a0589920-40ad-4192-acdc-d440c40e3253';  -- [image] 재즈의 계절
UPDATE public.books SET isbn13 = '9788953125780', yes24_item_id = 29379142 WHERE id = '2e66868e-03c7-43f5-9814-76d89d5fd789';  -- [isbn] 팀 켈러의 탕부 하나님
UPDATE public.books SET isbn13 = '9788956251622', yes24_item_id = 5802530 WHERE id = '325fc87a-587e-4ff3-8374-5388dfcc6f4d';  -- [isbn] 흑산
UPDATE public.books SET isbn13 = '9788932816142', yes24_item_id = 73166183 WHERE id = 'd2166c67-1538-448c-961b-9833c214280d';  -- [isbn] 오늘이라는 예배
UPDATE public.books SET isbn13 = '9780735278516', yes24_item_id = 72310821 WHERE id = 'b654f470-f23b-48eb-a9fe-3503b374e789';  -- [guess] 12 Rules for Life
UPDATE public.books SET isbn13 = '9788977823389', yes24_item_id = 22704960 WHERE id = 'c1e69c65-e96c-4966-b6d2-3b2f4229180b';  -- [isbn] 주님은 나의 최고봉
UPDATE public.books SET isbn13 = '9788954682152', yes24_item_id = 103495056 WHERE id = 'e686b42e-7053-4f8a-8c24-f2d4adefbc3c';  -- [isbn] 작별하지 않는다
UPDATE public.books SET isbn13 = '9788904168590', yes24_item_id = 124152769 WHERE id = 'e2fa81ab-708f-420b-9c4c-832d2b4fa247';  -- [image] 복음대로 삶
UPDATE public.books SET isbn13 = '9780830823147', yes24_item_id = 950057 WHERE id = '8c6a828b-2f47-4416-9069-e892b70010b5';  -- [image] Intelligent design
UPDATE public.books SET isbn13 = '9788937443848', yes24_item_id = 4827613 WHERE id = '187cf257-b46c-4787-8f12-899a605d9cdc';  -- [image] 이방인
UPDATE public.books SET isbn13 = '9791162243091', yes24_item_id = 111378840 WHERE id = '3ec2bfaa-7625-4098-813c-00c3814d8817';  -- [image] 혼자 공부하는 컴퓨터 구조+운영체제
UPDATE public.books SET isbn13 = '9791191600650', yes24_item_id = 105911017 WHERE id = '165ed8c1-ef0e-47f3-8784-22929e45e0c2';  -- [image] 프로그래머의 뇌
ALTER TABLE public.books ENABLE TRIGGER update_books_updated_at;
COMMIT;

-- 연결 안 함:
--   국가는 왜 실패하는가 — 등록된 시공사 옛 판본이 YES24에 없음(리커버판만)
--   오베라는 남자 — 등록된 옛 표지 판본이 YES24에 없음
--   This is what inequality looks like — YES24에 없음
--   아르테미스 — 등록된 2025 신판이 YES24에 없음
--   Systematic Theology 2판 — 단권 상품 없음(세트·워크북만)
--   Institutes of the Christian Religion — 리프린트만 있고 이미지 없음

-- 2026-12-19 책등·표지 정리 (먼저 20261219000004 실행)
-- 1) 알라딘 책등을 쓰던 10권: 표지가 YES24로 바뀌어도 책등을 잃지 않게 spine_url 로 보존
-- 2) 등록 판본에 책등 사진이 없지만 같은 책의 다른 YES24 판본에 있는 3권: 그 책등 연결
-- 3) 알라딘 표지 → YES24 표지(XL). YES24에 연결된 책만(67권). 유저가 찍은 사진·구글·오픈라이브러리 표지는 그대로
-- updated_at 이 바뀌어 '최근 수정순'이 섞이지 않게 트리거를 잠시 끈다. 재실행 안전.
BEGIN;
ALTER TABLE public.books DISABLE TRIGGER update_books_updated_at;

-- 1) 알라딘 책등 보존
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/1992/2/spineflip/8952766989_d.jpg' WHERE id = '2036bb2c-7248-4455-9eea-2a1a2dbb51d8' AND spine_url IS NULL;  -- 국가는 왜 실패하는가
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/3332/59/spineflip/8953119901_d.jpg' WHERE id = '0b59823c-2a8c-4e85-a9ae-175f7cab38f5' AND spine_url IS NULL;  -- 팀 켈러의 일과 영성
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/2220/45/spineflip/8996792977_d.jpg' WHERE id = 'b34543b4-80f1-4fb4-8dce-a370e6717e3a' AND spine_url IS NULL;  -- 구본형의 그리스인 이야기
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/37045/40/spineflip/8936400002_d.jpg' WHERE id = '7b98cbd3-3536-46db-92c6-eab4a053028e' AND spine_url IS NULL;  -- [큰글자도서] 혼모노
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/7086/13/spineflip/894472444x_d.jpg' WHERE id = '58354279-ff2c-4528-bf2e-5593798c2556' AND spine_url IS NULL;  -- 기독교강요
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/25468/30/spineflip/896262351x_d.jpg' WHERE id = '5dfe9b37-64de-4bb5-ae6e-97cf1077b61b' AND spine_url IS NULL;  -- 장애의 역사
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/31704/67/spineflip/8932474893_d.jpg' WHERE id = '53384a56-2e37-4752-b4ba-d1ba982f5e1b' AND spine_url IS NULL;  -- 유현준의 인문 건축 기행
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/34253/98/spineflip/893247513x_d.jpg' WHERE id = '36437383-f739-4313-a9a6-83541492d3d3' AND spine_url IS NULL;  -- [큰글자도서] 도시는 무엇으로 사는가
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/8716/84/spineflip/8953125782_d.jpg' WHERE id = '2e66868e-03c7-43f5-9814-76d89d5fd789' AND spine_url IS NULL;  -- 팀 켈러의 탕부 하나님
UPDATE public.books SET spine_url = 'https://image.aladin.co.kr/product/39679/81/spineflip/8925568659_d.jpg' WHERE id = 'f5f3ca40-6bff-48cd-9e4e-dd74027554b5' AND spine_url IS NULL;  -- 아르테미스

-- 2) 다른 판본 책등
UPDATE public.books SET spine_url = 'https://image.yes24.com/goods/17932082/SIDE/XL' WHERE id = '28f0ec85-ca94-4ddd-9c42-2ed0780d4d92';  -- 오베라는 남자 (다산책방 같은 책 신판)
UPDATE public.books SET spine_url = 'https://image.yes24.com/goods/120527998/SIDE/XL' WHERE id = 'c9c67468-ec8e-4d6a-805d-7ad884111008';  -- 총 균 쇠 (⚠️ 등록본은 문학사상 20주년판, 책등은 김영사 2023판)
UPDATE public.books SET spine_url = 'https://image.yes24.com/goods/67114707/SIDE/XL' WHERE id = '704b7561-9a11-4936-bfa6-8530266f8a02';  -- 스크루테이프의 편지 (홍성사 2018)

-- 3) 표지 교체
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/148743172/XL' WHERE id = 'd6ece31f-fd67-4318-8aae-10561a8bd9e2' AND cover_url LIKE '%image.aladin.co.kr%';  -- 꽤 낙천적인 아이
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/147562218/XL' WHERE id = '309055c5-5fae-4012-b586-3f7317298e33' AND cover_url LIKE '%image.aladin.co.kr%';  -- 여름어 사전
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/44375225/XL' WHERE id = 'fee0d758-bbda-458a-b7db-f5c6df62bc8e' AND cover_url LIKE '%image.aladin.co.kr%';  -- 빅데이터를 활용한 예측마케팅 전략
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/91165789/XL' WHERE id = 'a6e1d91c-42fc-42f9-bbf0-8d33a9bb972d' AND cover_url LIKE '%image.aladin.co.kr%';  -- 비전공자를 위한 이해할 수 있는 IT 지식
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/6111280/XL' WHERE id = 'b8503e84-1fdf-4958-9d73-155175887b5d' AND cover_url LIKE '%image.aladin.co.kr%';  -- 불안
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/142691383/XL' WHERE id = '161ae046-abea-4982-9ae2-01a98fd210d9' AND cover_url LIKE '%image.aladin.co.kr%';  -- 맨큐의 경제학
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/97701103/XL' WHERE id = 'aad3e574-3e9c-40f1-8fab-bcd72c7a76e7' AND cover_url LIKE '%image.aladin.co.kr%';  -- 빅데이터 시대, 성과를 이끌어 내는 데이터 문해력
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/152443479/XL' WHERE id = 'e4719528-0f0b-4ebb-82cd-c353c18dc9f2' AND cover_url LIKE '%image.aladin.co.kr%';  -- 데이터 시각화와 탐색 with POWER BI 3rd
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/124491741/XL' WHERE id = '606aeb84-5893-4d6a-a7c9-c0154ec3bc15' AND cover_url LIKE '%image.aladin.co.kr%';  -- 미국주식 처음공부
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/167507480/XL' WHERE id = 'e4aef210-8c22-46e0-80ab-40e4bc405650' AND cover_url LIKE '%image.aladin.co.kr%';  -- 기독교와 AI
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/117716170/XL' WHERE id = '89dde90f-fd3e-4e1d-87a5-99d71844dedb' AND cover_url LIKE '%image.aladin.co.kr%';  -- 메리골드 마음 세탁소
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/62001724/XL' WHERE id = '418b1345-0cea-4cc6-b692-1d52b4d8305b' AND cover_url LIKE '%image.aladin.co.kr%';  -- 야간비행
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/122457906/XL' WHERE id = '03ac045f-a143-4bb3-b373-1023cead3993' AND cover_url LIKE '%image.aladin.co.kr%';  -- 시대예보: 핵개인의 시대
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/11301835/XL' WHERE id = '0b59823c-2a8c-4e85-a9ae-175f7cab38f5' AND cover_url LIKE '%image.aladin.co.kr%';  -- 팀 켈러의 일과 영성
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/116586056/XL' WHERE id = '49808fff-3357-4152-9ca6-12423d2b8cbc' AND cover_url LIKE '%image.aladin.co.kr%';  -- 나미야 잡화점의 기적
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/6111280/XL' WHERE id = '61b3c975-c40c-4455-8ff6-b2b62d844149' AND cover_url LIKE '%image.aladin.co.kr%';  -- 불안
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/42798224/XL' WHERE id = 'aa2f9fa5-c965-405c-8d93-47e9f784b287' AND cover_url LIKE '%image.aladin.co.kr%';  -- 바깥은 여름
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/7328528/XL' WHERE id = 'df75e5d8-dd25-414c-8aa8-569d0bf506e9' AND cover_url LIKE '%image.aladin.co.kr%';  -- 비행운
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/8759796/XL' WHERE id = '99417230-80e6-4adb-a7fb-ae2862a2ae09' AND cover_url LIKE '%image.aladin.co.kr%';  -- 모순
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/1377517/XL' WHERE id = 'ad2b09bc-d27a-491e-b4c8-46c0e725a457' AND cover_url LIKE '%image.aladin.co.kr%';  -- 죽은 시인의 사회
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/8255290/XL' WHERE id = 'b34543b4-80f1-4fb4-8dce-a370e6717e3a' AND cover_url LIKE '%image.aladin.co.kr%';  -- 구본형의 그리스인 이야기
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/163335102/XL' WHERE id = '2d90799a-1add-477b-81f8-b3e0e6baa475' AND cover_url LIKE '%image.aladin.co.kr%';  -- 삶이 흔들릴 때 뇌과학을 읽습니다
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/121511651/XL' WHERE id = 'e149281c-0cf9-45ce-9abb-f0d682bbd334' AND cover_url LIKE '%image.aladin.co.kr%';  -- 오펜하이머 각본집
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/152110464/XL' WHERE id = '7b98cbd3-3536-46db-92c6-eab4a053028e' AND cover_url LIKE '%image.aladin.co.kr%';  -- [큰글자도서] 혼모노
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/119650815/XL' WHERE id = '1e5bb916-1603-4bd7-b8dd-459b359da442' AND cover_url LIKE '%image.aladin.co.kr%';  -- 아메리칸 프로메테우스
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/33569915/XL' WHERE id = 'd1a88ce4-31c7-4e29-8b54-0e203cc46c00' AND cover_url LIKE '%image.aladin.co.kr%';  -- 하나님 나라를 욕망하라
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/2359641/XL' WHERE id = '63884083-9976-45f9-9579-e11a40ed5551' AND cover_url LIKE '%image.aladin.co.kr%';  -- 아무도 보는 이 없을 때 당신은 누구인가?
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/116618353/XL' WHERE id = '3cd2e226-976e-4758-8291-16d7d5c0b31a' AND cover_url LIKE '%image.aladin.co.kr%';  -- 옥중서신
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/196574992/XL' WHERE id = '3563527d-6d39-44cc-ab3b-90452ffef16a' AND cover_url LIKE '%image.aladin.co.kr%';  -- 그리움이 나를 밀고 간다
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/23164832/XL' WHERE id = '58354279-ff2c-4528-bf2e-5593798c2556' AND cover_url LIKE '%image.aladin.co.kr%';  -- 기독교강요
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/90428162/XL' WHERE id = 'ae7d1708-99b6-4b73-aeaf-1657dbc27118' AND cover_url LIKE '%image.aladin.co.kr%';  -- 돈의 속성
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/90367403/XL' WHERE id = '2f3e559d-332a-43c8-a835-467819a71644' AND cover_url LIKE '%image.aladin.co.kr%';  -- 시선으로부터,
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/115275383/XL' WHERE id = '4a427b81-40ec-4e82-9753-dc2ddef5d089' AND cover_url LIKE '%image.aladin.co.kr%';  -- 왜 나는 너를 사랑하는가
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/180207187/XL' WHERE id = 'ebd72856-7d4c-4bca-bf88-d46c034c6ea8' AND cover_url LIKE '%image.aladin.co.kr%';  -- 경제기사 궁금증 300문 300답
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/147560984/XL' WHERE id = '437c6ee2-8d2f-48ad-955d-98d0275f1efc' AND cover_url LIKE '%image.aladin.co.kr%';  -- 안녕이라 그랬어
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/1466841/XL' WHERE id = 'f982b301-33de-4493-bf17-2c0059547887' AND cover_url LIKE '%image.aladin.co.kr%';  -- 미국을 움직이는 작은 공동체, 세이비어교회
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/117482838/XL' WHERE id = '56c4f0c6-a925-44a0-b8f6-28deaa25837f' AND cover_url LIKE '%image.aladin.co.kr%';  -- 퀀텀스토리
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/9397881/XL' WHERE id = 'e1b2870b-b8e9-46c7-8f0f-a549b89eff07' AND cover_url LIKE '%image.aladin.co.kr%';  -- 노르웨이의 숲
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/23599602/XL' WHERE id = 'e9c59152-8b6a-4011-8106-109ecf406ad2' AND cover_url LIKE '%image.aladin.co.kr%';  -- 초판본 하늘과 바람과 별과 詩
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/94457850/XL' WHERE id = '5dfe9b37-64de-4bb5-ae6e-97cf1077b61b' AND cover_url LIKE '%image.aladin.co.kr%';  -- 장애의 역사
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/96565175/XL' WHERE id = '931a1126-3346-4ddb-84f2-3e8ce426cde0' AND cover_url LIKE '%image.aladin.co.kr%';  -- 사이보그가 되다
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/133846643/XL' WHERE id = 'e1f165a3-d516-44a9-a264-28bb85199eb5' AND cover_url LIKE '%image.aladin.co.kr%';  -- 골든아워 1
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/133846649/XL' WHERE id = '637cb382-bf8f-43c3-ba48-d92e2c774e77' AND cover_url LIKE '%image.aladin.co.kr%';  -- 골든아워 2
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/134869255/XL' WHERE id = '5a31b27b-9b6d-4538-9753-eae912447670' AND cover_url LIKE '%image.aladin.co.kr%';  -- 진짜 하루만에 이해하는 제약·바이오 산업
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/119014992/XL' WHERE id = '53384a56-2e37-4752-b4ba-d1ba982f5e1b' AND cover_url LIKE '%image.aladin.co.kr%';  -- 유현준의 인문 건축 기행
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/89329140/XL' WHERE id = '17f091b0-5d74-4d36-bd63-95544a583fae' AND cover_url LIKE '%image.aladin.co.kr%';  -- 조이 오브 워크
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/16510814/XL' WHERE id = '06eb5e08-d57d-404a-9dd2-152fea5974a5' AND cover_url LIKE '%image.aladin.co.kr%';  -- 킹덤 빌더
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/6425989/XL' WHERE id = 'af06427e-1318-4687-8371-7008f9fc60bf' AND cover_url LIKE '%image.aladin.co.kr%';  -- 피로사회
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/102816121/XL' WHERE id = '10f13bd9-52aa-4f0f-a632-fca8b4f38804' AND cover_url LIKE '%image.aladin.co.kr%';  -- 배제와 포용
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/154168402/XL' WHERE id = '0a10ae91-bab7-4b97-97df-a4997d65dd67' AND cover_url LIKE '%image.aladin.co.kr%';  -- 나는 메트로폴리탄 미술관의 경비원입니다
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/56790392/XL' WHERE id = 'c9c67468-ec8e-4d6a-805d-7ad884111008' AND cover_url LIKE '%image.aladin.co.kr%';  -- 총 균 쇠
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/136274983/XL' WHERE id = '45a499c3-92c7-421f-ae59-f6910cee208b' AND cover_url LIKE '%image.aladin.co.kr%';  -- 어떤 어른
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/128724602/XL' WHERE id = '36437383-f739-4313-a9a6-83541492d3d3' AND cover_url LIKE '%image.aladin.co.kr%';  -- [큰글자도서] 도시는 무엇으로 사는가
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/45070042/XL' WHERE id = 'e68bed94-083a-4e51-9171-1d814061f0bd' AND cover_url LIKE '%image.aladin.co.kr%';  -- 의문은 지성을 낳고 믿음은 영성을 낳는다
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/99640630/XL' WHERE id = '46a5b62d-62a5-448e-b259-087192462e0a' AND cover_url LIKE '%image.aladin.co.kr%';  -- 프레임
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/93172450/XL' WHERE id = 'dd99015d-5122-428a-8305-5a234b691590' AND cover_url LIKE '%image.aladin.co.kr%';  -- 우리가 우리를 우리라고 부를 때 : N번방 추적기와 우
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/13437692/XL' WHERE id = 'bdb74c04-cf38-45e8-97eb-86d54999e53b' AND cover_url LIKE '%image.aladin.co.kr%';  -- 흔들리지 않고 피는 꽃이 어디 있으랴
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/80349064/XL' WHERE id = '7687ee4d-913f-4a96-9429-cfb28ff07d59' AND cover_url LIKE '%image.aladin.co.kr%';  -- 판사유감
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/67726743/XL' WHERE id = '6e1cd7dc-8668-4ed7-909c-fbb4b1d6d144' AND cover_url LIKE '%image.aladin.co.kr%';  -- 고통의 문제
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/1792639/XL' WHERE id = '704b7561-9a11-4936-bfa6-8530266f8a02' AND cover_url LIKE '%image.aladin.co.kr%';  -- 스크루테이프의 편지
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/1404386/XL' WHERE id = '638fd35d-f697-43ab-a47a-ddab2bcb0ed0' AND cover_url LIKE '%image.aladin.co.kr%';  -- 성 어거스틴의 고백록
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/112925077/XL' WHERE id = 'a0589920-40ad-4192-acdc-d440c40e3253' AND cover_url LIKE '%image.aladin.co.kr%';  -- 재즈의 계절
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/29379142/XL' WHERE id = '2e66868e-03c7-43f5-9814-76d89d5fd789' AND cover_url LIKE '%image.aladin.co.kr%';  -- 팀 켈러의 탕부 하나님
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/5802530/XL' WHERE id = '325fc87a-587e-4ff3-8374-5388dfcc6f4d' AND cover_url LIKE '%image.aladin.co.kr%';  -- 흑산
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/73166183/XL' WHERE id = 'd2166c67-1538-448c-961b-9833c214280d' AND cover_url LIKE '%image.aladin.co.kr%';  -- 오늘이라는 예배
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/22704960/XL' WHERE id = 'c1e69c65-e96c-4966-b6d2-3b2f4229180b' AND cover_url LIKE '%image.aladin.co.kr%';  -- 주님은 나의 최고봉
UPDATE public.books SET cover_url = 'https://image.yes24.com/goods/103495056/XL' WHERE id = 'e686b42e-7053-4f8a-8c24-f2d4adefbc3c' AND cover_url LIKE '%image.aladin.co.kr%';  -- 작별하지 않는다

ALTER TABLE public.books ENABLE TRIGGER update_books_updated_at;
COMMIT;

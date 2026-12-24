# 출처와 이용 조건

NF3007 기록이다. 호출 한도와 약관은 2026-11-20에 확인한 공개 안내 기준이며, 수치가 바뀔 수 있다. Google Places의 무료 사용량·단가는 가격 안내 페이지에 있고, Horizons는 숫자 상한 대신 공정 이용 조건을 공개한다.

## 외부 API

| 출처 | 쓰는 곳 | 키 | 호출 한도와 과금 | 약관과 표시 의무 | 이 프로젝트의 대응 |
| --- | --- | --- | --- | --- | --- |
| Google Places API (New) | `search_places`, `get_place_details` | `GOOGLE_MAPS_API_KEY` | 요청 종류(SKU)별 무료 사용량과 단가는 [Google Maps Platform 가격 안내](https://developers.google.com/maps/billing-and-pricing/pricing?hl=ko)에 있다. 결제 계정 연결이 필요하다. | Google Maps Platform 이용약관. 지도 없이 장소 정보를 보일 때 Google 출처를 표시해야 한다. 장소 내용을 장기 저장하지 않는다. | 서버에서만 호출. 후보 수 제한(`PLANNER_PLACE_LIMIT`, 기본 5). 장소 내용은 요청 안의 메모리 캐시에만 둔다. 플래너 화면 하단에 출처를 표시한다. |
| Google Routes API | `get_route` | 같은 키 | 요청당 과금. | Google Maps Platform 이용약관. | **제외.** 200 응답이 비어 있어(`{}`) 쓰지 않는다. `PLANNER_ROUTES_ENABLED=false`가 기본이다. |
| NASA JPL Horizons | `get_ephemeris`, 천구 소천체 위치·궤도 | 없음 | 숫자로 적힌 호출 상한은 없다. [SSD API 공정 이용](https://ssd-api.jpl.nasa.gov/doc/)은 필요한 요청만, 한 번에 하나씩, 같은 결과는 캐시하라고 정한다. 부하가 크면 JPL이 속도를 제한하거나 막을 수 있다. 2026-03-25 안내도 API 경로의 연결·속도 제한이 명령줄보다 낮다고만 하고 횟수는 밝히지 않는다. | JPL 공개 API. 천문력 결과의 출처를 밝힌다. 브라우저에서 이 API를 직접 부르지 않는다(NASA CORS 정책). | 서버에서만 호출한다. 후보 수와 샘플 간격으로 호출을 제한하고, 플래너의 `get_ephemeris`는 한 번에 하나씩만 요청하며 같은 밤의 태양 고도는 캐시한다. 화면 하단에 출처를 표시한다. |
| NASA GIBS `VIIRS_Black_Marble`(2016) | `get_night_lights`(관측지 비교의 주변 불빛) | 없음 | 숫자로 적힌 호출 상한을 확인하지 못했다. | NASA EOSDIS GIBS 영상. 출처를 밝힌다. | 서버에서만 호출하고 타일을 캐시한다. 좌표가 아니라 타일 번호만 보낸다. 화면에는 2016년 위성 사진으로 어림한 값이라고 적는다. |
| Open-Meteo | `get_weather` | 없음 | 무료 API는 분당 600회, 시간당 5,000회, 하루 10,000회까지다. 비상업 이용이 조건이다. | CC BY 4.0. 출처 표기가 필요하다. | 같은 입력은 캐시한다. 예보 구간 밖은 `FORECAST_UNAVAILABLE`로 돌려주고 값을 대체하지 않는다. 화면 하단에 `Open-Meteo.com (CC BY 4.0)`을 표시한다. |
| SSAFY GMS `claude-haiku-5-5`(LLM, 크롤링 번역), `gemini-embedding-2`(색인·질문 임베딩, 3072차원) | 의도 분석, 작업 계획, 챗봇 답변 생성, 지식 검색의 질문 임베딩 | `GMS_KEY` | 조직 단위 지출 한도가 있다. 2026-11-20 OpenAI 경로는 한도 초과(HTTP 429)였고, LLM(Claude)과 임베딩(Gemini) 경로는 같은 날 정상 응답을 받았다. | SSAFY 교육 과정 내 사용. | 키는 서버 환경변수로만 읽는다. 실패하면 일반 안내 문장만 보인다. 임베딩 모델을 바꿨으므로 기존 색인은 새로 만들어야 검색에 쓸 수 있다. |

## 로컬 자료

| 출처 | 쓰는 곳 | 조건 |
| --- | --- | --- |
| 2차 프로젝트 Chroma 색인 (`backend/chroma_db`, Wikipedia·Wikidata 등에서 모은 문서) | `search_knowledge` | 본문은 원문 라이선스를 따른다(Wikipedia는 CC BY-SA). 응답은 문서 제목, 출처 URL, 본문 일부(최대 600자)만 돌려준다. 색인이 없으면 `NO_INDEX`다. |
| astronomy-engine, Three.js | 지상 천구의 화면 계산 | 각 패키지 라이선스. 태양계 천체의 최종 적합 판정은 Horizons다. 별자리와 유성우 복사점은 Horizons에 없어 astronomy-engine으로 판정한다. |
| [IMO 2027 Meteor Shower Calendar](https://imo.net/files/meteor-shower/cal2027.pdf) 표 5 | 유성우 9개의 활동 기간, 극대 태양 황경, 복사점, 속도, ZHR(`sky_targets.json`) | 수치만 옮기고 달력 화면에 출처를 적는다. 해마다 새 달력과 비교해야 한다. |
| 천구 엔진의 `frontend/public/sky/data/asterisms.dat` | 플래너 별자리 34개의 선과 중심 좌표(`sky_targets.json`) | 아래 "천구 엔진 크레딧"의 조건을 따른다. |
| 밝은 별 좌표 | 화면에 그리는 별과 별자리 선 | 공개 카탈로그의 J2000 적경·적위. 좌표를 만들지 않는다. |

## 키와 캐시

- API 키는 저장소 루트 `.env`(Git에서 제외)와 임베딩 전용 `.env.embedding`에서만 읽는다. 소스, 로그, 응답, 문서에 값을 쓰지 않는다. 점검 방법과 결과는 `docs/TEST_REPORT.md`의 비기능 점검 절에 있다.
- 캐시는 프로세스 메모리의 Tool 결과만 잠시 보관한다. 외부 응답 원문은 대화 메모리와 로그 이벤트에 넣지 않는다.

## 천구 엔진 크레딧

- [Celestiary](https://github.com/celestiary/web), Pablo Mayrgundter. Celestiary 패키지의 라이선스 표기는 ISC입니다.
- 사전 빌드 번들은 [Solar Atlas 배포판 441e236](https://github.com/Nekerworld/Solar-Atlas/tree/441e236649e2e4328110782cb045d3f85f8e2669/frontend/sky-static)에서 가져왔습니다.
- 번들의 Gaia 데이터 고지는 `frontend/public/sky/large/gaia/v1/LICENSE.txt`에 포함되어 있습니다. Stellarium 별자리 그림 고지는 `frontend/public/constellation-art/NOTICE.md`에 있습니다.

## 음악 플레이어 음원

2026-12-14에 기존 64곡(영화·게임 OST, 대중음악)을 지우고, 재배포 조건을 확인한 57곡으로 바꿨다. 곡 목록은 `frontend/src/data/musicTracks.js`다. 곡별 저작자, 출처, 라이선스 전문 표기는 `frontend/public/assets/music/CREDITS.txt`에 있고, 플레이어의 "전체 곡" 창이 이 파일로 링크한다. 음원은 받은 뒤 모두 128kbps MP3(44.1kHz, 스테레오)로 다시 인코딩했다. 형식만 바꿨고 곡은 편집하지 않았다(자르기, 섞기, 효과 없음). CC 라이선스에서 형식 변환은 2차적 저작물(개작)로 보지 않는다.

| 묶음 | 곡 수 | 출처 | 라이선스 | 조건 |
| --- | --- | --- | --- | --- |
| Scott Buckley | 20 | scottbuckley.com.au/library 각 곡 페이지의 MP3 | CC BY 4.0 | 출처 표기. 표기 형식은 "[곡명] by Scott Buckley – released under CC-BY 4.0. www.scottbuckley.com.au". 작가 이용 안내는 웹사이트 배경음악과 앱·게임 사용을 CC BY로 허용한다. 음원만 따로 팔거나 음악 스트리밍·유통 서비스에 올리는 것, YouTube Content ID 같은 음원 지문 서비스 등록은 금지한다. 그래서 플레이어는 앱의 배경음악 기능으로만 두고, 음원 다운로드 기능은 넣지 않는다. |
| 홀스트 《행성》 7악장 | 7 | Wikimedia Commons | 퍼블릭 도메인 | 미 공군 군악대 5곡(화성·금성·수성·목성·천왕성), 미 해병대 군악대 2곡(토성·해왕성). 미국 연방정부 저작물이고, 관현악이 아니라 취주악 편곡 연주다. |
| 그 밖의 클래식 | 16 | Wikimedia Commons | 퍼블릭 도메인 11, CC0 2, CC BY 4.0 1, CC BY 3.0 1, CC BY-SA 4.0 1 | CC BY 곡: 생상스 〈백조〉(Matilda Colliard, Stefano Ligoratti), 슈트라우스 〈차라투스트라〉(Kevin MacLeod 편곡). CC BY-SA 곡: 드뷔시 〈아라베스크 1번〉(Patrizia Prati). 이 세 곡은 저작자·출처·라이선스를 표기한다. CC BY-SA 곡은 편집하면 같은 라이선스로 공개해야 하므로 형식 변환 말고는 손대지 않는다. Commons가 제공하는 MP3 변환본을 받았다. |
| Kevin MacLeod | 6 | incompetech.com | CC BY 4.0 | 표기 형식은 "[곡명]" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 License. |
| 우주 앰비언트 | 8 | OpenGameArt.org | CC0 | 표기 의무는 없지만 CREDITS.txt에 작가와 출처를 적었다. |

- 작곡가는 모두 사망 후 70년이 지났다(홀스트 1934, R. 슈트라우스 1949 등). 녹음의 권리는 위 표와 같이 녹음별로 확인했다.
- 처음 후보 목록에서 다음 곡은 넣지 않았다.
  - NCS 곡: 무료 허가가 개인 크리에이터의 영상과 방송에만 해당하고, 웹사이트, 앱, 음악 플레이어는 별도 라이선스가 필요하다(ncs.io 약관, 2026-12-04 갱신본).
  - 아르보 패르트 〈거울 속의 거울〉: 작곡 저작권이 남아 있다.
  - 본 윌리엄스 〈종달새의 비상〉: 국가별 권리 상태가 다르다.
  - 베토벤 교향곡 7번 2악장, 포레 〈파반〉: Commons에서 자유 라이선스 관현악 녹음을 찾지 못했다.
  - DavidKBD 《Cosmic Journey》: 페이지에는 CC BY 4.0이라고 되어 있지만, itch.io의 금액 입력 화면을 거쳐야만 받을 수 있어 직접 내려받을 링크가 없다.
  - OpenGameArt "Space Music" 1·2: 22~26초짜리 반복 구간이라 재생 목록에 맞지 않는다.

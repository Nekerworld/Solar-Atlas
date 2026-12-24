# 개발 기록 2026-11-23: 첫 커밋과 의존성 정리

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드 주석과 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `a8d960c` | 21:06 | initial commit | 파일 5,760개 추가 |
| `b8ad04e` | 21:13 | 리드미 최신화 | 9개 파일, +12/−433 |
| `46eecbd` | 23:34 | 의존성 문제 해결 | 21개 파일, +501/−2,947 |
| `ed0f25e` | 23:56 | 천구 의존성 문제 해결 | 14개 파일, +2,899/−423 |
| `d818f83` | 23:58 | Include deployed planetarium bundle by default | 2,789개 파일, +19,025/−2 |

## a8d960c: initial commit

저장소의 첫 상태다. 이때 이미 들어 있던 구성은 다음과 같다.

- **백엔드 `backend`**
  - Django 설정 `config`
  - `api` 앱
    - 모델: `Conversation`, `ChatTurn`
    - 마이그레이션: 0001~0003
    - 채팅 처리: `chat_service.py`, `chat_stream.py`, `chat_interim.py`
    - 관리 명령: `index_solar`, `search_solar`, `answer_solar`
    - 테스트 파일 16개
  - RAG 모듈 `rag`(31개 파일), `rag_runtime`(JSON 47개), `chroma_db` 색인
- **플래너 백엔드 `planner_backend`**: `app` 아래 파이썬 파일 20개, 테스트 6개, 스크립트 2개.
- **프론트엔드 `frontend`**
  - `src`: 화면 3개, 컴포넌트 17개, `scene` 15개, `data` 15개, `api` 5개, `planner` 3개, `utils` 5개
  - `sky`: 천구 엔진 번들 소스
  - `public/assets`: 3D 모델(glb·gltf·obj)과 텍스처
  - `public/constellation-art`: 별자리 그림 PNG 85개
  - 테스트 파일 34개
- **수집기 `crawling`**: 수집 스크립트와 `crawling/data`(HTML 86개, JSON 4,960개).
- **문서와 실행**: `docs`(문서 8개, 증거 자료 `evidence`, 샘플), `data/readme_media`(README용 gif·mp4·png), 실행 스크립트 `scripts/dev.mjs`.
- **README**: 서비스 소개, 시스템 아키텍처, ERD, 기술 스택, 실행 방법, 지상 천구, 관측 플래너(Agent와 Tool), 데이터 및 출처, 프론트엔드만 배포. `README_legacy.md`와 `TODO.md`도 함께 있었다.
- **설정 주석에 적힌 내용**
  - `GMS_KEY`는 저장소 루트 `.env`(또는 프로세스 환경 변수)에서만 읽는다. 플래너와 같은 파일을 쓴다.
  - 임베딩 색인은 gemini-embedding-2를 쓴다. 이전 OpenAI 임베딩 색인과는 벡터를 섞을 수 없어 폴더를 나눴다.
  - 모델은 claude-haiku-5-5로 고정한다(`rag/gms.py`). 상위 모델로 올리는 설정은 없고, 상위 모델 호출 한도는 0이다.
  - 임베딩 요청은 전송 오류, 5xx, 일시적인 429만 다시 시도한다. 응답 본문, 요청 헤더, API 키는 출력하지 않는다.

## b8ad04e: 리드미 최신화

- `README_legacy.md`와 `TODO.md`를 삭제했다.
- `README.md`를 줄였다(+12/−122).
- README 미디어 이미지를 정리했다(1개 추가, 2개 수정, 2개 삭제).
- `.gitattributes`를 삭제했다.

## 46eecbd: 의존성 문제 해결

- `frontend/sky`의 천구 엔진 소스 9개를 삭제했다: `entry.js`, `ground.js`, `horizon.js`, `skyBodies.js`, `koNames.js`, `constellationArt.js`, `constellationBounds.js`, `starReadability.js`, `bundle.mjs`.
- 그 자리에 `frontend/sky/planetarium.js`와 `frontend/planetarium.html`을 추가했다.
- `planner_backend/requirements.txt`를 삭제했다. 루트 `requirements.txt`에 4줄을 추가했다.
- 그 밖의 수정
  - 실행 스크립트 `scripts/dev.mjs`(+64/−34)
  - `vite.config.js`, `atlasSky.js`, `GroundView.vue`
  - `.env.example`을 새로 추가했다.
- README 맨 위에 "수정 금지!!" 제목을 추가했다.

## ed0f25e: 천구 의존성 문제 해결

- 바로 앞 커밋과 반대로, `frontend/sky`의 천구 엔진 소스 9개를 다시 추가했다.
- `planetarium.js`와 `planetarium.html`은 삭제했다.
- 다시 추가한 모듈과 주요 함수
  - `constellationArt`: 별자리 그림 메시
  - `constellationBounds`: 별자리 경계
  - `ground`: 지면 텍스처·조명, 밤하늘 어둡게 하기
  - `horizon`: 지평선
  - `koNames`: 한글 이름, 캔버스 글자 한글화
  - `skyBodies`: 천체 오버레이
  - `starReadability`: 별 가독성 배치
- `bundle.mjs` 주석에 적힌 번들 방식
  - 천구 엔진을 `public/sky/`에 번들한다(`npm run build:sky`).
  - 엔진 저장소를 이 저장소 옆(기본 `../web`, 다르면 `SKY_ENGINE_SRC`)에 clone하고 `yarn install`을 해 둔다.
  - 엔진 소스는 고치지 않고, 번들할 때만 아래 네 가지를 바꾼다.
    1. 지상에서 발밑이 보이도록 near plane을 100m에서 0.3m로 줄인다.
    2. near plane을 줄여도 먼 별이 클릭·강조에서 빠지지 않게 깊이 판정을 고친다.
    3. 이름표 글자 크기를 거리와 상관없이 일정하게 한다.
    4. 한글 이름표의 위아래 획이 잘리지 않게 칸을 늘린다.
  - 한글 경로에서 Node의 `fs.rmSync`/`cpSync`가 조용히 죽는 경우가 있어 직접 지우고 복사한다.

## d818f83: Include deployed planetarium bundle by default

- 빌드된 천구 엔진 번들을 `frontend/public/sky`에 커밋했다(파일 2,789개).
  - jpg 2,111개, bin 541개, json 75개, js 24개 등
  - 천체 데이터 `data/`: 지구·달·목성 위성의 지명, 위성 목록 등
- `.gitignore`를 수정했다.
- `docs/SOURCES_AND_LICENSES.md`에 "천구 엔진 크레딧" 절을 추가했다.

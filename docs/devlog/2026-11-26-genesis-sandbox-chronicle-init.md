# 개발 기록 2026-11-26: Genesis·Sandbox·Chronicle 첫 구현, 음악, 외계 행성, 특수 천체

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `2f02cf9` | 01:11 | 음악 추가 및 달과 화성 지명 추가 | 21개 파일, +990/−26 |
| `f1c19eb` | 02:29 | Genesis, Chronicle, Sandbox 모드 추가 | 9개 파일, +573/−118 |
| `a3155f3` | 03:50 | Genesis Initial | 35개 파일, +4,507/−4 |
| `97cf915` | 03:57 | Sandbox Initial | 10개 파일, +817/−7 |
| `fa864fa` | 04:09 | Chronicle Initial | 11개 파일, +794/−12 |
| `8c9f92c` | 07:10 | Chronicle 1 | 17개 파일, +603/−36 |
| `6ab74f3` | 10:15 | 새로 추가된 요소들에 대한 RAG용 DB 추가 (임베딩 미완료) | 56개 파일, +1,000/−92 |
| `30dbf2b` | 11:57 | 음악 추가 | 38개 파일, +51/−10 |
| `3c4affc` | 14:48 | 음악 플레이어 개선 | 4개 파일, +173/−39 |
| `b146a44` | 15:23 | 외계 행성 추가 | 8개 파일, +5,194/−32 |
| `f105952` | 15:50 | 특수천체 추가 | 10개 파일, +6,732/−63 |
| `16b93ea` | 17:52 | 타 컴퓨터 호환성 패치 | 2개 파일, +141/−4 |

## 2f02cf9: 음악 추가 및 달과 화성 지명 추가

- 음악 플레이어 `components/MusicPlayer.vue`(470줄)와 wav 음원 5개를 추가했다.
- 표면 지명 기능을 추가했다.
  - `data/surfacePlaces.js`: `loadSurfacePlaces`, `surfacePlaceBodies`
  - `scene/surfaceLabels.js`: `SurfaceLabels`
  - 천구 엔진용 달 지명 `sky/moonNames.js`. 소스(`frontend/sky`)와 번들(`public/sky`) 양쪽에 추가했다.
- `store.js`에 `focusBody`를 추가했다. `astronomicalBody.js`와 `BodyPicker.vue`를 수정했다.

## f1c19eb: Genesis, Chronicle, Sandbox 모드 추가

- `viewMode.js`에 세 모드를 여는 함수를 추가했다: `openGenesis`, `openSandbox`, `openChronicle`.
- 아직 비어 있는 모드를 위한 `views/EmptyModeView.vue`를 추가했다. `modePreparation.js`에 `emptyModes`를 추가했다.
- `ModeSwitch.vue`를 크게 고쳤다(+403/−84). `ModePreparationNotice.vue`도 수정했다.
- `viewTransitions.js`에 `leavePlanner`를 추가했다.

## a3155f3: Genesis Initial

- `views/GenesisView.vue`(253줄)와 `scene/genesisScene.js`를 추가했다.
- 타임라인 샘플링 `utils/genesisTimeline.js`와 테스트를 추가했다.
- 태양 미래 데이터 `data/genesis/solarFuture.json`을 추가했다.
- `data/genesis`에 원본 데이터를 추가했다. 문서 제목은 "Genesis 태양 진화 데이터"이고, Fortran(.f90) 파일 2개, 목록 파일 2개, 데이터 파일 19개다.
- 같은 커밋에 샌드박스의 바탕도 들어갔다.
  - 물리 `scene/sandbox/physics.js`: 진단, 천체 검증, `createPhysics`
  - 장면 `scene/sandbox/scene.js`
  - 프리셋 `data/sandbox/presets.js`: 중력 상수 G, 소프트닝, 스텝 같은 상수와 원궤도 속도 계산

## 97cf915: Sandbox Initial

- `views/SandboxView.vue`(577줄)를 추가했다.
- 물리 테스트 `tests/unit/sandboxPhysics.test.js`를 추가했다.
- `data/sandbox/README.md`("Sandbox 실행 데이터")를 추가했다.
- 같은 커밋에 크로니클용 자료도 들어갔다.
  - 스크립트 `scripts/chronicle/export_voyager.py`: 가져오기, 보간, JSON 쓰기
  - 데이터 `public/data/chronicle/voyager-jupiter.v1.json`과 manifest

## fa864fa: Chronicle Initial

- `views/ChronicleView.vue`(388줄)와 `scene/chronicleScene.js`를 추가했다.
- 궤적 처리 `utils/chronicleTrajectory.js`를 추가했다. 궤적 검증, 샘플링, 장면 좌표 변환, UTC 표시를 한다. 테스트도 추가했다.
- 임무 목록 `data/chronicle/catalog.js`를 추가했다. `missions`, `defaultMission`, `searchMissions`가 있다.
- `data/chronicle/README.md`의 절은 "보이저 1호 목성 근접 통과", "아폴로 11호", "참고 구현"이다.

## 8c9f92c: Chronicle 1

- `data/chronicle/history.js`를 추가했다. 역사 임무 목록과 임무 국가가 들어 있다.
- `data/chronicle/groups.js`를 추가했다. 임무 탭, 그룹, 발사체 정보가 들어 있다.
- 역사 카드 이미지 9개(jpg·png·svg)를 추가했다. README에 "역사 카드 에셋" 절을 추가했다.
- `ChronicleView.vue`를 +243/−24 수정했다.

## 6ab74f3: 새로 추가된 요소들에 대한 RAG용 DB 추가 (임베딩 미완료)

- 우주 천체 문서 수집기 `backend/rag/universe_index.py`(576줄)를 추가했다.
  - 위키백과·위키데이터 조회, 문서 찾기, 표면 지명 문서 매칭, 영문 문서
  - 배치 쓰기, 감사(audit)
- 마이그레이션 `api/0004_expand_rag_item_ids`를 추가했다. 이름으로 보면 RAG 항목 ID 확장이다.
  - 식별자 규칙 `rag/identifiers.py`
  - 프론트 검증 `api/chatIdentifiers.js`의 `validChatItemId`
- 프론트 카탈로그를 RAG용으로 내보내는 `scripts/export-rag-catalog.mjs`를 추가했다.
- RAG 모듈을 여럿 수정했다: `scoped_retrieval.py`, `agent_policy.py`, `discovery.py`, `embeddings.py`, `presentation.py`, `model_routing.py`.
- `scripts/dev.mjs`를 수정했다. 주석: "서비스 전체를 한 명령으로 띄운다: node dev".
- 테스트 `api/test_universe_index.py`를 추가했다.
- 커밋 메시지에 "임베딩 미완료"라고 적혀 있다.

## 30dbf2b: 음악 추가

- mp3 음원 32개를 추가했다. 앞서 넣은 wav 5개는 삭제했다.
- `MusicPlayer.vue`를 수정했다.

## 3c4affc: 음악 플레이어 개선

- `MusicPlayer.vue`(+59/−11)와 `style.css`를 수정했다.
- 같은 커밋에서 `nearbyLayer.js`도 +98/−27 수정했다.

## b146a44: 외계 행성 추가

- 외계 행성 데이터 `data/exoplanets.js`(4,868줄)를 추가했다.
- `universeCatalog.js`에 다음을 추가했다.
  - 외계 행성 쪽: `exoplanetHosts`, `exoplanetById`
  - 밀집 천체 쪽: `compactObjects`, `compactTypeLabels`
- `stellarOrbits.js`에 행성 궤도 `buildPlanetOrbit`, `updatePlanetOrbit`을 추가했다.
- `stellarSystemLayer.js`, `nearbyLayer.js`, `BodyPicker.vue`를 수정했다.

## f105952: 특수천체 추가

- 밀집 천체 데이터 `data/compactObjectsData.js`(6,303줄)를 추가했다.
- 블랙홀 중력 렌즈 `scene/blackHoleLens.js`(`BlackHoleLens`)를 추가했다.
- `scene/compactStarModel.js`를 추가했다. 중성자별 표면, 자기권, 외형 스타일을 만든다.
- `universeCatalog.js`에 `CRAB_NEBULA_ID`와 `hasPulsarBeam`을 추가했다.

## 16b93ea: 타 컴퓨터 호환성 패치

- `scripts/dev.mjs`를 +127줄 수정했다. 주석에 적힌 새 옵션은 다음과 같다.
  - `--snapshot=<폴더>`: 보관한 RAG 데이터 중 빠진 항목을 복원한다.
  - `--export-snapshot=<새 폴더>`: 로컬 RAG 데이터를 내보낸다.
  - `--setup-only`: 설정만 준비하고 서버는 띄우지 않는다.
- `README.md`에 14줄을 추가했다.

# 개발 기록 2026-12-10: 낮음(low) 품질 수정, 크로니클 사진 무대, 실행 스크립트 버전 문제

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드와 문서에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `329071c` | 03:25 | low 세팅 추가적인 수정 | 23개 파일, +978/−29 |
| `1099ac3` | 08:53 | low 수정 2 | 4개 파일, +19/−29 |
| `65e9b82` | 09:27 | 실행 스크립트 버전 문제 수정 | 2개 파일, +15/−7 |
| `be130b0` | 09:34 | low 수정 3 | 2개 파일, +32/−5 |

## 329071c: low 세팅 추가적인 수정

- 낮음 품질 테스트 문서 2개를 추가했다.
  - `docs/LOW_SPEC_TEST_SCENARIOS.md`
  - `docs/LOW_SPEC_TEST_RESULT_2026-12-10.md`: 제목은 "낮음(low) 품질 테스트 결과 — 개발 PC 1차 (크로니클 수정 전)". 결과 요약, 장시간 연속 사용, 결론, 확인하지 못한 것, 오디세이 낮음 품질 조정, 조종석 항목이 있다.
- 크로니클 사진 무대 `scene/chronicle/slideStage.js`를 추가했다. 주석에 따르면 다음과 같다.
  - 3D(WebGL) 대신 임무의 실제 사진을 챕터마다 넘겨 보여 준다.
  - 저사양 기기(낮음 품질)에서 3D 무대의 VRAM 부족과 하얀 화면을 피하려고 만들었다.
  - 3D 무대와 같은 모양의 컨트롤러를 돌려주므로 재생 시계, 교신 녹음, 자막, 챕터 타임라인은 그대로 동작한다.
  - 사진은 저장소에 넣지 않고 위키미디어 공용 링크(`public/data/chronicle/slides.json`)만 쓴다. 링크를 못 읽으면 앱에 들어 있는 임무 사진으로 대신한다.
- 사진 목록을 만드는 `scripts/build_chronicle_slides.py`를 추가했다. 위키미디어 공용 검색, 파일 정보, 사진 고르기 함수가 있다.
- `preferences.js`에 `chronicleStageMode`와 `textureMaxWidth`를 추가했다.
- `cockpit.js`, `MissionStage.vue`, `atlasSky.js`, `terrainTile.js`, `AppSettings.vue`를 수정했다.
- `frontend/_dump.mjs`가 커밋에 들어갔다. 다음 커밋에서 삭제했다.

## 1099ac3: low 수정 2

- `frontend/_dump.mjs`를 삭제했다.
- 사진 고르기 `scripts/chronicle_slide_picks.json`(+17/−17)과 `slides.json`을 수정했다.

## 65e9b82: 실행 스크립트 버전 문제 수정

- `scripts/dev.mjs`를 수정했다(+14/−6). 주석에 따르면 다음과 같다.
  - 지원하는 파이썬 버전은 3.11~3.14다. 3.15는 chromadb가 쓰는 onnxruntime 설치 파일(휠)이 없어 pip 설치가 실패한다.
  - Windows의 py 런처로 새 버전부터 차례로 시도한다.
  - 기존 venv가 지원하지 않는 버전이면 비우고 다시 만든다.
- `README.md`의 1줄을 바꿨다.

## be130b0: low 수정 3

- `slideStage.js`를 수정했다(+28/−1). 주석에 따르면 다음과 같다.
  - 낮음 품질에서는 위키미디어 썸네일을 1280px로 받는다. 1920px 대비 디코딩과 GPU 메모리가 절반 이하다.
  - 확대·이동은 사진 요소의 transform만 바꾸고, 초당 30번까지만 갱신한다.
- `MissionStage.vue`를 조금 수정했다.

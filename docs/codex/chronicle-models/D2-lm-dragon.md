# D2 달 착륙선 · 드래곤

2026-12-23. **검수 반영 완료.** LM 상승단과 Crew Dragon의 GLB 및 SOURCE를 최종 경로에 직접 출력했다. Blender 5.3.1 백그라운드에서 `scripts/blender/chronicle/d2_lm_dragon.py -- apollo-lm crew_dragon`으로 두 파일을 재현할 수 있다.

## 파일과 임무

| 경로 | 작업 | 삼각형 | 바이트 | 임무 |
|---|---|---:|---:|---|
| `landers/apollo-lm.glb` | 상승단 수정 | 12,576 | 583,628 | Apollo 달 착륙 임무 |
| `library/falcon/crew_dragon.glb` | 엔진 덮개 수정 | 13,564 | 489,176 | Demo-2 등 유인 임무 |
| `library/new_missions/dragon_c2_cargo.glb` | 교체 | 8,600 | 351,280 | Dragon C2 (2012) 궤도·접근 |
| `library/new_missions/dragon_c2_launch.glb` | 교체 | 7,422 | 275,660 | Dragon C2 발사 |

## 자료와 형상

- LM: 첨부 1 첫 줄 가운데와 첨부 2 첫 줄 참고. 주황·금색 주름 단열재, 회색 금속과 검은 열차폐 판, 삼각 창 2개, RCS 4묶음(각 4기), 다리 4개와 트러스·발판·사다리, S-band 안테나 2개. 명목 높이 6.985 m, 발판 폭 9.4488 m. chronicle 폴더에 Apollo LM 제작 스크립트가 발견되지 않아 기존 GLB 분리점·치수를 사용했다. [NASA Apollo 11](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=100), [Apollo 17 press kit](https://www.nasa.gov/wp-content/uploads/static/apollo50th/pdf/A17_PressKit.pdf#page=152).
- Crew Dragon: 첨부 1 둘째 줄 왼쪽 참고. 흰 캡슐·열차폐 띠·창 3개·옆 해치·8 SuperDraco 및 16 Draco·노즈커버·트렁크 반쪽 전지판과 반대쪽 방열판·핀 4개. 명목 높이 8.1 m, 지름 4 m. 회수 부착점 유지. [SpaceX Dragon](https://www.spacex.com/vehicles/dragon/), [NASA Commercial Crew press kit](https://www.nasa.gov/commercial-crew-program-press-kit/).
- C2: 첨부 1 둘째 줄 가운데와 셋째 줄, 첨부 2 둘째 줄 왼쪽 참고. 흰 캡슐과 트렁크, 전방 원형 결합링 및 주황색 내부 해치, 양쪽 4장씩 전지판과 격자, 18 Draco. 발사판은 덮개·노즈캡·접은 패널 분리. **공식 자료의 C2 치수는 캡슐 4.4 m, 트렁크 2.8 m, 지름 3.66 m, 전개 폭 16.5 m로 기존 GLB(발사 높이 6.06 m, 궤도 높이 5.16 m, 전개 폭 12.324 m)와 차이가 있다.** 기존 조립 기준을 유지하라는 지시에 따라 후자의 크기를 적용하고 SOURCE에 두 값을 기록했다. [NASA COTS 2 press kit 26–27쪽](https://www.nasa.gov/wp-content/uploads/2015/06/649910main_cots2_presskit_051412.pdf#page=29).

## 교체 전후 검증

교체 전 Blender 재임포트로 전체 노드 이름·부모·로컬 및 세계 원점과 바운딩박스를 `%TEMP%/d2-lm-dragon-before.json`에 저장했다. 최종 비교 파일은 `%TEMP%/d2-lm-dragon-after.json`. 전자는 객체 바운딩박스 모서리로 집계, 후자는 실제 월드 정점으로 집계해 회전된 장식물의 구간은 약간 차이가 날 수 있다. 다음 표는 GLB 좌표(+Y 상방, m) 기준이다.

| 파일 | 기존 폭×높이×깊이 (m) | 최종 폭×높이×깊이 (m) | 의미 노드 |
|---|---|---|---|
| `apollo-lm` | 9.4488 × 7.5882 × 9.4488 | 9.4488 × 7.2464 × 9.4488 | 15 / 15 |
| `crew_dragon` | 4.4000 × 8.0900 × 4.0000 | 4.4000 × 8.0900 × 4.0331 | 8 / 8 |
| `dragon_c2_cargo` | 12.3240 × 5.1600 × 3.7000 | 12.3240 × 5.1653 × 3.7420 | 7 / 7 |
| `dragon_c2_launch` | 3.7800 × 6.0600 × 3.7000 | 3.7800 × 6.0600 × 3.7331 | 10 / 10 |

LM 기존 발판 하단 y=-3.5715 m, 접촉 프로브 포함 바운딩박스 y=-3.8…3.7882 m. 발판 하단 y=0에 맞춰 전체 뿌리를 +3.5715 m 이동하고 프로브는 지면에 접힌 형태로 표현했다. 폭 9.4488 m 유지. 모든 의미 노드 세계 원점은 +Y로 같은 양 이동했으며 뿌리 이외 로컬 원점과 부모는 동일하다. LM은 안테나와 프로브 형상 변경으로 총 높이가 감소했다. Dragon 3종의 세계 원점·부모는 1e-5 m 이내 모두 일치했다. 표의 수 cm 차이는 노즐·방열판·추가 핀 등의 외곽 변화다.

### 의미 노드 원점 (GLB 세계 좌표 m)

장식 메시 이름은 병합했다. 기존 빈 노드 40개는 이름·직계 부모를 모두 유지했다.

| 파일 | 기존 의미 노드 | 부모 | 기존 → 최종 세계 원점 |
|---|---|---|---|
| apollo-lm | `Eagle LM-5` | `scene` | (0, 0, 0) → (0, 3.5715, 0) |
| apollo-lm | `lm_ascent` | `Eagle LM-5` | (0, 0.4000, 0) → (0, 3.9715, 0) |
| apollo-lm | `port_zenith` | `lm_ascent` | (0, 3.2800, 0.0600) → (0, 6.8515, 0.0600) |
| apollo-lm | `RCS cluster` | `lm_ascent` | (1.5800, 1.9400, 0) → (1.4800, 5.5115, -1.4800) |
| apollo-lm | `RCS cluster.001` | `lm_ascent` | (0, 1.9400, -1.5800) → (-1.4800, 5.5115, -1.4800) |
| apollo-lm | `RCS cluster.002` | `lm_ascent` | (-1.5800, 1.9400, 0) → (-1.4800, 5.5115, 1.4800) |
| apollo-lm | `RCS cluster.003` | `lm_ascent` | (0, 1.9400, 1.5800) → (1.4800, 5.5115, 1.4800) |
| apollo-lm | `S-band assembly` | `lm_ascent` | (-1.0500, 2.6500, -0.3700) → (-1.0500, 6.2215, -0.3700) |
| apollo-lm | `S-band assembly.001` | `lm_ascent` | (1.0800, 2.6800, -0.2800) → (1.0800, 6.2515, -0.2800) |
| apollo-lm | `lm_descent` | `Eagle LM-5` | (0, -1.3800, 0) → (0, 2.1915, 0) |
| apollo-lm | `engine_descent` | `lm_descent` | (0, -1.7400, 0) → (0, 1.8315, 0) |
| apollo-lm | `leg_0` | `lm_descent` | (0, 0.0800, 1.7100) → (0, 3.6515, 1.7100) |
| apollo-lm | `leg_1` | `lm_descent` | (1.7100, 0.0800, 0) → (1.7100, 3.6515, 0) |
| apollo-lm | `leg_2` | `lm_descent` | (0, 0.0800, -1.7100) → (0, 3.6515, -1.7100) |
| apollo-lm | `leg_3` | `lm_descent` | (-1.7100, 0.0800, 0) → (-1.7100, 3.6515, 0) |
| crew_dragon | `dragon` | `scene` | (0, 0, 0) (동일) |
| crew_dragon | `capsule` | `dragon` | (0, 3.2800, 0) (동일) |
| crew_dragon | `attach_drogue` | `capsule` | (0, 6.9600, 1.1200) (동일) |
| crew_dragon | `attach_main` | `capsule` | (0, 6.6900, 1.3300) (동일) |
| crew_dragon | `nosecone` | `capsule` | (0, 7.4700, -0.6300) (동일) |
| crew_dragon | `port_dock` | `capsule` | (0, 7.5700, 0) (동일) |
| crew_dragon | `Vehicle identification` | `capsule` | (0, 4.8100, 1.6730) (동일) |
| crew_dragon | `trunk` | `dragon` | (0, 0, 0) (동일) |
| dragon_c2_cargo | `dragon_c2` | `scene` | (0, 0, 0) (동일) |
| dragon_c2_cargo | `capsule` | `dragon_c2` | (0, 2.2800, 0) (동일) |
| dragon_c2_cargo | `grapple_fixture` | `capsule` | (1.2000, 3.3900, 0) (동일) |
| dragon_c2_cargo | `port_berth` | `capsule` | (0, 5.1600, 0) (동일) |
| dragon_c2_cargo | `trunk` | `dragon_c2` | (0, 0, 0) (동일) |
| dragon_c2_cargo | `array_0` | `trunk` | (-1.8500, 0.9000, 0) (동일) |
| dragon_c2_cargo | `array_1` | `trunk` | (1.8500, 0.9000, 0) (동일) |
| dragon_c2_launch | `dragon_c2` | `scene` | (0, 0, 0) (동일) |
| dragon_c2_launch | `capsule` | `dragon_c2` | (0, 2.2800, 0) (동일) |
| dragon_c2_launch | `grapple_fixture` | `capsule` | (1.2000, 3.3900, 0) (동일) |
| dragon_c2_launch | `nose_cap` | `capsule` | (0, 5.1600, 0) (동일) |
| dragon_c2_launch | `port_berth` | `capsule` | (0, 5.1600, 0) (동일) |
| dragon_c2_launch | `trunk` | `dragon_c2` | (0, 0, 0) (동일) |
| dragon_c2_launch | `array_0` | `trunk` | (-1.7000, 0.9000, 0) (동일) |
| dragon_c2_launch | `array_1` | `trunk` | (1.7000, 0.9000, 0) (동일) |
| dragon_c2_launch | `array_cover_0` | `trunk` | (0, 0, 0) (동일) |
| dragon_c2_launch | `array_cover_1` | `trunk` | (0, 0, 0) (동일) |

## 가동·검증

- `leg_0…3`: 배치 0°, 바깥 방향 110°까지 근사 접힘. 실제 여러 링크 기구는 단일 강체로 근사했다. 축은 SOURCE 참조. `nosecone`: +X축 0° 닫힘, -95° 열림. C2 궤도 `array_0/1`: 기존 로컬 방향의 +Y축 -180…180° 추적. C2 발사판 전지판은 접힌 메시이고 전개판 GLB로 상태를 바꾼다.
- 1차 제작 시 C2 전지판 2개 -180…180°를 1° 간격으로 검사했다. 피벗 결합부 반경 0.32 m 바깥에서 몸체 교차 0회. C2 nose_cap +Y 투기 및 array_cover_0/1 좌우 투기는 0.05, 0.1, 0.2, 0.5, 1, 2, 3, 5, 10 m에서 교차 0회. LM 및 Crew Dragon 재검사 결과는 아래에 기록했다.
- 정면·측면·상면·사선 16장과 사진에 맞춘 LM 정면/위 사선, Crew Dragon 열린 노즈, C2 사선/전방 렌더 확인. 초기 렌더에서 창·노즐, 단열재 색과 주름, C2 전방 링 및 단간부 겹침을 수정 후 최종 재렌더. `%TEMP%/d2-lm-dragon-review/contact.jpg` 및 `reference-comparison.jpg`에 모아 두었다. 사진과 시점은 근사했다. C2 발사판은 첨부 실물 사진이 없어 자료 및 기존 형태를 근거로 했다.
- 지정 Vitest 2개 파일 99개 통과. GLB 4개 재임포트, 삼각형 예산(5천~1만5천) 확인.

## 추정 및 추가 사진 요청

- LM: 상승단 일부 판 경계와 뒷면 흑백 배치, 안테나·RCS 장착부와 각도, 하강단 단열재 패치 경계와 주름, 다리 보조 스트럿·접힌 프로브 및 110° 가동은 추정. LM-5 뒤쪽과 아래쪽, 실제 다리 접힘 연속 도면·사진이 필요하다.
- Crew Dragon: SuperDraco 흰 페어링 윤곽과 노즐 정확한 좌표, 창·해치·핀 위치 및 치수, 방열판 경계·노즈 경첩과 내벽·간략 표식은 추정. Demo-2 양측·뒷면, 열린 노즈 안쪽, 트렁크 전체 둘레 사진이 필요하다.
- C2: 개별 전지판 폭·힌지, 트렁크 내부와 방열부, 전방 결합부 세부·표식·노즐 배열, 접은 전지판 커버 및 노즈캡 형태는 추정. 2012년 발사 직전 캡슐·트렁크 양측 및 덮개 제거 전후·전지판 후면 사진이 필요하다. 실제 치수와 기존 파일 차이 해결은 앱 조립 기준 변경 여부를 검수자가 결정해야 한다.

## 검수 반영

- **A · 구현 실수.** 스크립트는 비대칭 상승단을 표방했지만 좌우 대칭 단면 위에 삼각 창을 따로 얹었다. 사진을 따라 앞쪽으로 돌출된 둥근 조종실, 안쪽으로 기운 패널에 매립한 삼각 창 두 개, 크기가 다른 추진제 탱크 덮개, 검은색·은색 판과 접힌 단열재를 모델링했다. 창의 기울기와 덮개 단면, 단열재 경계는 사진 기반 추정이다. [Apollo 11 상승단 도면](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=102)
- **B · 추정.** 기존 기록에 덮개 윤곽을 추정으로 명시했고, 스크립트는 선체를 따라 얕은 타원 패치를 붙였다. 세로로 길게 솟은 흰 페어링 4개에 각각 노즐 2개가 들어가도록 홈을 만들었다. 덮개 단면, 노즐 간격과 깊이는 사진 기반 추정이다. [NASA Demo-2 접근 사진](https://www.nasa.gov/image-article/spacex-crew-dragon-as-it-approached-space-station/)
- 최종 GLB를 Blender로 재임포트해 LM 15개, Crew Dragon 8개 의미 노드 이름·부모·로컬/세계 변환과 도킹 포트 위치를 비교했다. LM 발바닥 y=0과 두 모델 외곽 치수는 위 표와 일치한다. LM 하강단 메시와 C2 두 종의 GLB/SOURCE를 대조했다.
- BVH 재검사에서 LM 다리 4개의 0…110° 접힘(1° 간격, 피벗 주변 0.43 m 제외)은 새 상승단과 교차 0회다. 이전 상승단은 앞다리와 96…110°에서 교차했다. 다리 스트럿과 하강단 사이의 기존 접촉은 같은 각도에서 재현됐다. Crew Dragon 노즈커버 0…-95°(1° 간격, 피벗 주변 0.24 m 제외)와 두 기체의 단 분리(0.05~10 m, 기존 9개 위치)에서 교차 0회다.
- 최종 GLB 정면·측면·상면·사선 8장과 첨부 사진을 비교했다. 렌더는 `%TEMP%/d2-lm-dragon-review/`에 있다. 지정 Vitest 99개 통과.

### RCS 배치 재검수

- 기존 축 위 배치는 원본 GLB의 RCS 원점을 보존한 결과였다. 네 원점을 45° 대각선으로 이동하고 위·아래 및 서로 직교하는 바깥쪽 수평 노즐 두 개를 각 묶음에 배치했다. 높이는 5.5115 m이며 수평 이격과 지지대 치수는 시각 자료에 맞춘 근사치다. [Apollo 11 상승단 도면](https://science.nasa.gov/wp-content/uploads/2023/09/Apollo_11.pdf#page=102) · [Apollo LM 운용 핸드북](https://web.mit.edu/digitalapollo/Documents/Chapter8/lemhandbook.pdf#page=300)
- LM GLB와 SOURCE만 다시 출력했다. 정면·상면 렌더, RCS 네 노드의 이름·부모 및 나머지 11개 의미 노드 변환, 발바닥 Y=0, 외곽 치수를 확인했다. 네 지지대는 몸체와 하우징에 접합한다. 노즐·하우징과 몸체·안테나 사이, 다리 0…110° 접힘과 상승단 사이(1° 간격, 피벗 주변 0.43 m 제외), 단 분리 9개 위치에서 교차 0회. 지정 Vitest 99개 통과.

## 다음 할 일

상승단 형상과 Crew Dragon 덮개 검수 통과. LM RCS 수정본 육안 재검수 대기.

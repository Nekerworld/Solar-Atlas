# D2 바이킹 · 화성 3호

## 상태

완료. 바이킹 착륙선과 화성 3호는 검수 통과. 바이킹 궤도선은 검수 A에서 발견한 추진부 덮개 누락을 수정하여 재검수 대기 중이다. 세 GLB와 SOURCE는 최종 경로에 직접 저장했다. 재생성 스크립트는 `scripts/blender/chronicle/viking-mars3.py`이며, `-- <임시 폴더>`로 네 방향 렌더를 생성한다. 궤도선만 다시 제작하려면 `-- --orbiter-only <임시 폴더>`를 사용한다.

## 근거와 치수

- 제공 사진 `d2_viking.jpg`에서 바이킹 착륙선은 밝은 천으로 덮인 양쪽 탱크, 카메라 원통 2기, 접시, 기상 측정 막대, 검은 샘플러, 다리·발판 3개를 확인했다. 궤도선은 팔각형 버스, 경사진 추진부, 네 방향에 2판씩 전개된 태양전지판, 접시, 분리된 생물 차폐막을 확인했다. 화성 3호는 밝은 구체 및 4개의 곡면 꽃잎, 검은 띠와 계기, 돌출된 안테나를 확인했다.
- [NASA 바이킹 비행 보도자료 착륙선](https://science.nasa.gov/wp-content/uploads/2023/09/viking-encounter-press-kit.pdf#page=97): 착륙선 약 3 m × 2 m, 다리 1.3 m, 지상고 .22 m. [궤도선](https://science.nasa.gov/wp-content/uploads/2023/09/viking-encounter-press-kit.pdf#page=106): 전개 폭 9.7 m, 장착점 간 높이 3.3 m, 전지판 면적 15 m². [NASA 구조](https://science.nasa.gov/mission/viking/spacecraft-and-science/): 팔각형 버스 2.5 m. [JPL 착륙선 기기](https://planetarydata.jpl.nasa.gov/img/data/viking_lander/vl_0001/document/volinfo.htm): 카메라 2기, RTG 2기, 시료 포트, 기상 붐. 기존 GLB의 스케일 및 연결 원점을 우선 적용했다.
- C3–C4의 바이킹 차폐막 Ø3.70 m, 진입 장치 데크 반경 1.29 m 및 궤도선 장착면 Y=0을 참고했다. C5–C6의 화성 3호 캡슐 형상, 꽃잎 경첩 반경 .510 m, 높이 .163 m, 전개 각도 100°를 참고했다. [LPI 임무 카탈로그](https://www.lpi.usra.edu/vexag/russian_plan_miss.pdf#page=71): 화성 3호 캡슐 공칭 Ø1.2 m, 원뿔 방열판 Ø2.9 m. 기존 표면 모델/EDL 내부 본체와 맞춘 Ø1.074 m를 적용했다.

## 제작 및 검증

| library/ 기준 경로 | 구분 | 삼각형 | 바이트 | 임무 |
|---|---|---:|---:|---|
| early_missions/viking_orbiter.glb | 교체(A 수정) | 13,432 | 442,332 | 바이킹 1·2 |
| early_missions/viking_lander.glb | 교체 | 11,860 | 427,376 | 바이킹 1·2 |
| payloads/mars_3_lander.glb | 교체 | 9,988 | 330,564 | 화성 3호 |


### 교체 전후 크기 및 원점

GLTF +Y가 위이며 모든 치수는 m다. 비교 허용오차는 부모 이름 일치 및 월드 원점 각 성분 1e-5 m 이하다. 기존 빈 노드 전부(7+5+7=19개)의 이름, 직계 부모, 월드 원점 일치. 원래 장식 메시들은 재질별로 병합하여 새 이름을 부여했다. 기존 회전 프레임은 제작 시 유지했다.

| 모델 | 기존 전체 크기 XYZ | 신규 전체 크기 XYZ | 기존 → 신규 최저 Y |
|---|---|---|---|
| viking_orbiter | [9.838642, 1.7692, 9.847001] | [9.84, 2.37, 9.84] | 0.0 → 0.0 |
| viking_lander | [3.205, 1.65571, 3.379846] | [3.205, 1.653, 3.379846] | -0.255717 → 0.0 |
| mars_3_lander | [2.440032, 1.060001, 2.440034] | [2.426076, 0.974299, 2.426076] | -0.09 → 0.0 |


- 궤도선 Y=0 장착면과 전개 폭을 유지했다. A 수정으로 표시 모델 높이가 1.770138 m에서 2.37 m로 증가했다. 기존 표시 모델은 NASA의 장착점 간 높이 3.29 m와 다르다. 조립 렌더에서 C3 차폐막과 기존 궤도선 배치 방향을 맞췄다. 차폐막 캡·베이스, 열차폐판, 뒷덮개, 접힌 착륙선 다섯 부품과 궤도선 사이 메시 교차 0건.
- 바이킹 착륙선은 기존 전개 폭과 전체 높이를 유지하면서 다리 끝 형상을 고쳐 발판 최저 Y를 0으로 맞췄다. 루트 및 장착 원점은 이동하지 않았다. 기존 C3의 landed_ground_y=-.256 설명은 새 착륙체에서 0으로 바뀌었다. 앱 연결 담당자가 이 기준값을 참고한다.
- 화성 3호는 기존 구체 중심 Y=.44, PROP-M 접지 위치와 루트 원점을 유지했다. 기존 구체 하단이 Y=-.09 깊이까지 내려간 부분을 C6의 평탄한 하단 형상으로 교체해 착지면을 0으로 맞췄다. 최대 Y .9743 m(기존 .9700 m)이며 하단이 올라가 전체 높이가 0.0857 m 줄었다. 꽃잎 폭 2.4261 m는 기존 2.4400 m와 약 .014 m 차이다.
- 지정 Vitest 2개 파일 99개 테스트 통과. 세 GLB 재임포트 성공. 검사에서 모든 가동 노드의 범위를 40구간(양 끝 포함 41 자세)으로 나눠 고정 기체 메시와 BVH 교차 검사했다. 아래 각 가동 노드의 고정 본체 교차 0건. 복합 동시 가동 경로, 개별 메시 내부의 설계상 체결면은 별도 검사하지 않았다.
- 정면·측면·상면·사시도, C3 조립 측면·사시도를 렌더링했다. 최초 비교 후 외장 판, 카메라 띠, 다리 경첩, 전지판 확장부, 궤도선 안테나 기울기·지지부, 화성 3호 꽃잎 폭과 원형 포트 및 상부 계기 간섭을 수정하고 최종 렌더를 확인했다. 비교 합성본은 `%TEMP%/viking-mars3-review/compare.jpg`에 있다.

### 가동 및 연결

- 궤도선 `array_0…3`은 전개 0°, 방사형 축 추적 ±180°. 기존 로컬 회전 프레임과 어레이 피벗을 유지했다. `hga`는 로컬 +Y 축 ±180°. 전지판 두 장의 접힘, 발사 격납은 모델링 범위에서 생략했다.
- 착륙선 `leg_0…2`는 초기 전개 0°, 접힘 −35°의 표시용 가동 범위다. 로컬 축 GLTF 번호순 [0,0,-1], [-.866025,0,.5], [.866025,0,.5]. 접힌 진입 상태는 C3 `lander_stowed`를 사용한다. `hga`는 로컬 +Y 축 ±180°. 시료채취 팔은 사진의 전개 형태로 고정했다.
- 화성 3호 `petal_0…3`는 원래 본체 중심 (0,.44,0)에 있으며 아래 경첩이 아니었다. 부모 관계와 기존 원점을 유지하고 각 꽃잎 아래에 `petal_hinge_0…3` 경첩을 추가했다. 전개 0°, 닫힘 −100°의 상대 회전이며 순서대로 로컬 축 [0,0,-1], [1,0,0], [0,0,1], [-1,0,0]. 경첩 위치는 반경 .510 m, Y=.163 m. 실제 전개 장면은 C6의 별도 진입 장비를 사용하고 Y=0에서 교대한다. `prop_m` 원점 (0.95,.09,.69)을 유지했다. 정확한 가동축과 원점은 SOURCE를 기준으로 한다.
- 모든 모델은 펼친 출고 상태다. 기존 의미 노드 전후 목록은 아래 표에 있다. 모든 부모와 세계 원점이 허용 오차 내에서 동일하다.

### 추정 및 추가 사진 필요

- 바이킹 궤도선 — 버스 패널·후면 라디에이터 배치와 마감, 추진부 덮개의 정확한 치수·주름·깃발 크기와 방위, 스캔 플랫폼 세부, HGA 방위와 지지 구조 위치, 전지셀 개수·격자 색은 추정이다. 첨부 조립 사진의 접시는 전지판보다 캡슐 쪽에 보이지만 기존 모델 장착면과 HGA 원점 및 전개 공간을 적용한 결과 접시는 추진부 쪽에 배치했다. 분리된 궤도선 양쪽 면, 특히 주엔진 주변 및 HGA 실제 회전 축이 잘 보이는 실물 다방향 사진과 전지판 뒷면 사진이 필요하다.
- 바이킹 착륙선 — 사진의 장비와 흰색 천·밝은 맨 금속·검은 채취기·구리색 배관을 반영했다. 탱크 천 주름은 직접 만든 저밀도 메시이며 정확한 주름 위치와 재질 톤, RTG 방열핀 개수·위치, 노즐 묶음, 연결부 치수, 배관, 흰 방열판 세부, 시료 끝부분과 기상 센서 형상, 뒤쪽 장비 배치는 추정이다. 윗면 및 뒷면, 착륙 다리 힌지와 시료채취기 말단의 상세 사진이 필요하다.
- 화성 3호 — 사진의 밝은 구형 몸체와 곡면 꽃잎 4장, 검은 상부 계기·띠, 안테나 및 원형 포트를 반영했다. C6 닫힘/열림 치수를 참고했다. 실제 열린 꽃잎 각도, 꽃잎 안쪽 보강 채널·도색, 캡슐 계기와 안테나 길이·방향, PROP-M 보행 스키 및 테더 배치는 추정이다. 열린 실제 착륙선의 측면·윗면·꽃잎 안쪽 및 PROP-M 근접 사진이 필요하다.

## 검수 A 수정 (바이킹 궤도선만)

- 원인은 실물 사진에서 흰 추진부 단열 덮개를 놓친 실수였다. 셋째 전시 모형과 넷째 분리 그림을 다시 대조하여 노출 탱크·배관·추진부 골조를 제거하고, 베이스 지름 2.18 m, 끝 지름 .98 m, 높이 1.24 m의 흰 원뿔대 천 덮개를 제작했다. 표면 주름과 성조기, 끝에 노출된 주 엔진 노즐을 표현했다. 덮개 치수, 주름 패턴 및 깃발 크기와 위치는 사진 비례 추정이다.
- 수정 직전 9.84 × 1.770138 × 9.84 m에서 9.84 × 2.37 × 9.84 m로 높이만 .599862 m 증가했다. 장착면 Y=0, 원래 7개 의미 노드 및 추가 스캔 플랫폼까지 총 8개 빈 노드의 이름·부모·로컬 변환을 비교해 일치했다. 비버스 메시 27개의 접근자 데이터와 재질 이름, SOURCE 가동값도 일치했다. 통과된 바이킹 착륙선 및 화성 3호 GLB와 SOURCE의 SHA256 해시 일치 확인.
- 재임포트 후 전지판 4개와 HGA 각각 ±180°를 41 자세로 검사해 고정 몸체 교차 0건. C3 장착면에 조립하여 차폐막 캡·베이스, 열차폐판, 뒷덮개, 접힌 착륙선과의 메시 간섭 0건. 지정 Vitest 99개 재통과. 정면·측면·상면·사시도 및 조립 측면·사시도 렌더를 재확인했다. 사진과 렌더 비교본은 `%TEMP%/viking-a-review/compare.jpg`이다.

## 교체 전 전체 노드 기록

GLTF 세계 좌표 m. 아래 이름은 Blender 재임포트 시 원래 이름을 복원한 결과다. 빈 노드(*)는 의미 노드이며 모두 유지했다.

### viking_orbiter

범위 [-4.919321, 0.0, -4.923501] ~ [4.919321, 1.7692, 4.9235].

| 노드 | 부모 | 월드 원점 XYZ |
|---|---|---|
| Viking_Orbiter (*) | — | [0.0, 0.0, -0.0] |
| array_0 (*) | Viking_Orbiter | [-1.1515, 0.6608, -0.0] |
| Blanket edge tension cable | array_0 | [-3.015439, 0.791275, -0.15] |
| Blanket edge tension cable.001 | array_0 | [-3.01544, 0.791275, 1.0045] |
| Blanket edge tension cable.002 | array_0 | [-3.015439, 0.791275, 0.15] |
| Blanket edge tension cable.003 | array_0 | [-3.015439, 0.791275, -1.0045] |
| Blanket spreader | array_0 | [-1.1515, 0.6608, -0.0] |
| Blanket spreader.001 | array_0 | [-4.842469, 0.919167, 0.0] |
| Deployable central mast | array_0 | [-2.996984, 0.789983, 0.0] |
| Photovoltaic blanket | array_0 | [-3.015439, 0.791275, 0.0] |
| Photovoltaic cell matrix | array_0 | [-1.1515, 0.6608, -0.0] |
| array_1 (*) | Viking_Orbiter | [1.1515, 0.6608, -0.0] |
| Blanket edge tension cable.004 | array_1 | [3.015439, 0.791275, 0.15] |
| Blanket edge tension cable.005 | array_1 | [3.015439, 0.791275, -1.0045] |
| Blanket edge tension cable.006 | array_1 | [3.015439, 0.791275, -0.15] |
| Blanket edge tension cable.007 | array_1 | [3.01544, 0.791275, 1.0045] |
| Blanket spreader.002 | array_1 | [1.1515, 0.6608, -0.0] |
| Blanket spreader.003 | array_1 | [4.842469, 0.919167, 0.0] |
| Deployable central mast.001 | array_1 | [2.996984, 0.789983, 0.0] |
| Photovoltaic blanket.001 | array_1 | [3.015439, 0.791275, 0.0] |
| Photovoltaic cell matrix.001 | array_1 | [1.1515, 0.6608, -0.0] |
| array_2 (*) | Viking_Orbiter | [0.0, 0.33, 1.1515] |
| Blanket edge tension cable.008 | array_2 | [-0.32, 0.329999, 3.02] |
| Blanket edge tension cable.009 | array_2 | [-0.15, 0.329999, 3.02] |
| Blanket edge tension cable.010 | array_2 | [0.32, 0.329999, 3.02] |
| Blanket edge tension cable.011 | array_2 | [0.15, 0.329999, 3.02] |
| Blanket spreader.004 | array_2 | [0.0, 0.33, 1.1515] |
| Blanket spreader.005 | array_2 | [0.0, 0.329999, 4.8515] |
| Deployable central mast.002 | array_2 | [0.0, 0.329999, 3.0015] |
| Photovoltaic blanket.002 | array_2 | [0.0, 0.329999, 3.02] |
| Photovoltaic cell matrix.002 | array_2 | [0.0, 0.33, 1.1515] |
| array_3 (*) | Viking_Orbiter | [0.0, 0.33, -1.1515] |
| Blanket edge tension cable.012 | array_3 | [0.32, 0.33, -3.02] |
| Blanket edge tension cable.013 | array_3 | [0.15, 0.33, -3.02] |
| Blanket edge tension cable.014 | array_3 | [-0.32, 0.33, -3.02] |
| Blanket edge tension cable.015 | array_3 | [-0.15, 0.33, -3.02] |
| Blanket spreader.006 | array_3 | [0.0, 0.33, -1.1515] |
| Blanket spreader.007 | array_3 | [-0.0, 0.33, -4.851501] |
| Deployable central mast.003 | array_3 | [-0.0, 0.33, -3.0015] |
| Photovoltaic blanket.003 | array_3 | [-0.0, 0.33, -3.02] |
| Photovoltaic cell matrix.003 | array_3 | [0.0, 0.33, -1.1515] |
| bus (*) | Viking_Orbiter | [0.0, 0.0, -0.0] |
| Faceted spacecraft body | bus | [0.0, 0.0, -0.0] |
| hga (*) | Viking_Orbiter | [0.0, 1.26, -0.0] |
| Feed mast | hga | [0.0, 1.5146, -0.0] |
| Paraboloid | hga | [0.0, 1.26, -0.0] |
| Low gain communications whip | Viking_Orbiter | [-1.176, 1.1446, 1.18825] |
| Low gain communications whip.001 | Viking_Orbiter | [1.176, 1.1446, 1.18825] |

### viking_lander

범위 [-1.29, -0.255717, -1.689923] ~ [1.915, 1.399993, 1.689923].

| 노드 | 부모 | 월드 원점 XYZ |
|---|---|---|
| Viking_lander (*) | — | [0.0, 0.0, -0.0] |
| hga (*) | Viking_lander | [-0.52, 0.96, -0.0] |
| Feed mast | hga | [-0.52, 1.065593, -0.032734] |
| Paraboloid | hga | [-0.52, 0.96, -0.0] |
| Imaging head | Viking_lander | [0.38, 1.32, 0.52] |
| Imaging mast | Viking_lander | [0.38, 1.055, 0.52] |
| Lander insulated descent body | Viking_lander | [0.0, 0.0, -0.0] |
| leg_0 (*) | Viking_lander | [1.1481, 0.47, -0.0] |
| Foot pad | leg_0 | [1.68, -0.22, -0.0] |
| Lander secondary strut | leg_0 | [1.297032, 0.1618, -0.0] |
| Landing leg | leg_0 | [1.41405, 0.125, -0.0] |
| leg_1 (*) | Viking_lander | [-0.57405, 0.47, -0.994284] |
| Foot pad.001 | leg_1 | [-0.84, -0.22, -1.454923] |
| Lander secondary strut.001 | leg_1 | [-0.648516, 0.1618, -1.123263] |
| Landing leg.001 | leg_1 | [-0.707025, 0.125, -1.224603] |
| leg_2 (*) | Viking_lander | [-0.57405, 0.47, 0.994284] |
| Foot pad.002 | leg_2 | [-0.84, -0.22, 1.454923] |
| Lander secondary strut.002 | leg_2 | [-0.648516, 0.1618, 1.123263] |
| Landing leg.002 | leg_2 | [-0.707025, 0.125, 1.224603] |
| RTG radiator fin | Viking_lander | [-0.89, 0.91, -0.48] |
| RTG radiator fin.001 | Viking_lander | [-0.838, 0.91, -0.48] |
| RTG radiator fin.002 | Viking_lander | [-0.786, 0.91, -0.48] |
| RTG radiator fin.003 | Viking_lander | [-0.734, 0.91, -0.48] |
| RTG radiator fin.004 | Viking_lander | [-0.682, 0.91, -0.48] |
| RTG radiator fin.005 | Viking_lander | [-0.63, 0.91, -0.48] |
| RTG radiator fin.006 | Viking_lander | [0.55, 0.91, -0.48] |
| RTG radiator fin.007 | Viking_lander | [0.602, 0.91, -0.48] |
| RTG radiator fin.008 | Viking_lander | [0.654, 0.91, -0.48] |
| RTG radiator fin.009 | Viking_lander | [0.706, 0.91, -0.48] |
| RTG radiator fin.010 | Viking_lander | [0.758, 0.91, -0.48] |
| RTG radiator fin.011 | Viking_lander | [0.81, 0.91, -0.48] |

### mars_3_lander

범위 [-1.220016, -0.09, -1.220017] ~ [1.220016, 0.970001, 1.220017].

| 노드 | 부모 | 월드 원점 XYZ |
|---|---|---|
| mars_3_surface (*) | — | [0.0, 0.0, -0.0] |
| petal_lander (*) | mars_3_surface | [0.0, 0.44, -0.0] |
| petal_0 (*) | petal_lander | [0.0, 0.44, -0.0] |
| Open protective petal | petal_0 | [0.0, 0.44, -0.0] |
| petal_1 (*) | petal_lander | [0.0, 0.44, -0.0] |
| Open protective petal.001 | petal_1 | [0.0, 0.44, -0.0] |
| petal_2 (*) | petal_lander | [0.0, 0.44, -0.0] |
| Open protective petal.002 | petal_2 | [0.0, 0.44, -0.0] |
| petal_3 (*) | petal_lander | [0.0, 0.44, -0.0] |
| Open protective petal.003 | petal_3 | [0.0, 0.44, -0.0] |
| Sealed spherical payload | petal_lander | [0.0, 0.44, -0.0] |
| PROP-M tether | mars_3_surface | [0.655, 0.19, 0.5] |
| prop_m (*) | mars_3_surface | [0.95, 0.09, 0.69] |
| PROP-M science instrument housing | prop_m | [0.95, 0.14, 0.69] |
| Walking ski | prop_m | [0.95, 0.027, 0.797] |
| Walking ski.001 | prop_m | [0.95, 0.027, 0.583] |

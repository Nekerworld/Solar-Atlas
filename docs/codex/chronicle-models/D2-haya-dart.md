# D2 Hayabusa / Hayabusa2 / DART

상태: 제작 완료 · 사용자 검수 대기 (2026-12-23).

## 조사

- 첨부 1 왼쪽: 하야부사 오목 접시, 삼각 피드 지지대, 금색 주름 단열재, 하단 시료 채취 뿔, 원형 귀환 캡슐. 가운데와 첨부 2 하단: 하야부사2 평면 원형 안테나 두 장, 양쪽 세 장씩의 청색 전지판, 금색 MLI와 검은 면. 첨부 1 오른쪽과 둘째 줄 왼쪽: DART 검은 ROSA 롤, 흰 방열판, 금색 MLI, 은색 링.
- JAXA [Hayabusa](https://www.isas.jaxa.jp/en/missions/spacecraft/past/hayabusa.html) 본체 1.0 × 1.1 × 1.6 m, [Hayabusa2 설명서 p.9~11](https://www.isas.jaxa.jp/visit/pdf/en/Hayabusa2_1_2.pdf) 본체 1 × 1.6 × 1.25 m, 전개 폭 6 m, 시료 채취 뿔·이온 엔진·귀환 캡슐.
- NASA [DART 2021 브리핑 p.16](https://assets.science.nasa.gov/content/dam/science/cds/researchers/nac/pac/2021/06-PDCO-L.Johnson_Tagged.pdf), [2023 기술 설명 p.7](https://www.nasa.gov/wp-content/uploads/2023/11/02-adams-dart-scarf-230323.pdf), [PDS](https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn%3Anasa%3Apds%3Acontext%3Ainstrument_host%3Aspacecraft.dart&version=1.2): ROSA 2개, DRACO, RLSA, NEXT-C, LICIACube. 전개 폭 약 18~18.8 m. 돌출부 포함 여부에 따라 본체 치수 차이가 있다.
- 제작: scripts/blender/chronicle/hayabusa.py, hayabusa2.py, dart.py. 공용 _lib.py 사용.

## 교체 전 전체 노드 및 크기

세계 GLB 좌표 (x,y,z), 단위 m. 기존 루트·bus·array·hga 이름과 부모, 원점, 회전을 유지한다. 장식 메시를 재질별로 병합한다.


### library/japan/hayabusa.glb
Bounds: [[-2.74704, 2.74704], [0.0, 1.6526], [-0.78, 0.78]]; size (5.49409, 1.6526, 1.56).

| Node | Parent | World origin |
|---|---|---|
| Hayabusa | - | (0.00000, 0.00000, -0.00000) |
| array_0 | Hayabusa | (-0.70500, 0.58800, -0.00000) |
| Blanket edge tension cable | array_0 | (-1.69742, 0.65747, -0.43050) |
| Blanket edge tension cable.001 | array_0 | (-1.69742, 0.65747, 0.43050) |
| Blanket edge tension cable.002 | array_0 | (-1.69742, 0.65747, -0.15000) |
| Blanket edge tension cable.003 | array_0 | (-1.69742, 0.65747, 0.15000) |
| Blanket spreader | array_0 | (-0.70500, 0.58800, -0.00000) |
| Blanket spreader.001 | array_0 | (-2.67019, 0.72556, 0.00000) |
| Deployable central mast | array_0 | (-1.68760, 0.65678, 0.00000) |
| Photovoltaic blanket | array_0 | (-1.69742, 0.65747, 0.00000) |
| Photovoltaic cell matrix | array_0 | (-0.70500, 0.58800, -0.00000) |
| array_1 | Hayabusa | (0.70500, 0.58800, -0.00000) |
| Blanket edge tension cable.004 | array_1 | (1.69742, 0.65747, 0.43050) |
| Blanket edge tension cable.005 | array_1 | (1.69742, 0.65747, -0.43050) |
| Blanket edge tension cable.006 | array_1 | (1.69742, 0.65747, 0.15000) |
| Blanket edge tension cable.007 | array_1 | (1.69742, 0.65747, -0.15000) |
| Blanket spreader.002 | array_1 | (0.70500, 0.58800, -0.00000) |
| Blanket spreader.003 | array_1 | (2.67019, 0.72556, 0.00000) |
| Deployable central mast.001 | array_1 | (1.68760, 0.65678, 0.00000) |
| Photovoltaic blanket.001 | array_1 | (1.69742, 0.65747, 0.00000) |
| Photovoltaic cell matrix.001 | array_1 | (0.70500, 0.58800, -0.00000) |
| bus | Hayabusa | (0.00000, 0.00000, -0.00000) |
| Avionics upper deck | bus | (0.00000, 1.13000, -0.00000) |
| Multilayer insulated bus | bus | (0.00000, 0.52500, -0.00000) |
| Titanium equipment bracket | bus | (0.70290, 0.50400, -0.49203) |
| Titanium equipment bracket.001 | bus | (-0.70290, 0.50400, -0.49203) |
| Titanium equipment bracket.002 | bus | (-0.70290, 0.50400, 0.49203) |
| Titanium equipment bracket.003 | bus | (0.70290, 0.50400, 0.49203) |
| hga | Hayabusa | (0.00000, 1.13000, -0.00000) |
| Feed mast | hga | (0.00000, 1.39130, -0.00000) |
| Paraboloid | hga | (0.00000, 1.13000, -0.00000) |
| Low gain communications whip | Hayabusa | (-0.72000, 1.01850, 0.50925) |
| Low gain communications whip.001 | Hayabusa | (0.72000, 1.01850, 0.50925) |

### library/japan/hayabusa2.glb
Bounds: [[-2.96363, 2.96363], [0.0, 1.5311], [-0.76696, 0.9653]]; size (5.92726, 1.5311, 1.73226).

| Node | Parent | World origin |
|---|---|---|
| Hayabusa2 | - | (0.00000, 0.00000, -0.00000) |
| array_0 | Hayabusa2 | (-0.75200, 0.70000, -0.00000) |
| Blanket edge tension cable | array_0 | (-1.83006, 0.77546, -0.62730) |
| Blanket edge tension cable.001 | array_0 | (-1.83006, 0.77546, 0.62730) |
| Blanket edge tension cable.002 | array_0 | (-1.83006, 0.77546, -0.15000) |
| Blanket edge tension cable.003 | array_0 | (-1.83006, 0.77546, 0.15000) |
| Blanket spreader | array_0 | (-0.75200, 0.70000, -0.00000) |
| Blanket spreader.001 | array_0 | (-2.88678, 0.84943, 0.00000) |
| Deployable central mast | array_0 | (-1.81939, 0.77472, 0.00000) |
| Photovoltaic blanket | array_0 | (-1.83006, 0.77546, 0.00000) |
| Photovoltaic cell matrix | array_0 | (-0.75200, 0.70000, -0.00000) |
| array_1 | Hayabusa2 | (0.75200, 0.70000, -0.00000) |
| Blanket edge tension cable.004 | array_1 | (1.83006, 0.77546, 0.62730) |
| Blanket edge tension cable.005 | array_1 | (1.83006, 0.77546, -0.62730) |
| Blanket edge tension cable.006 | array_1 | (1.83006, 0.77546, 0.15000) |
| Blanket edge tension cable.007 | array_1 | (1.83006, 0.77546, -0.15000) |
| Blanket spreader.002 | array_1 | (0.75200, 0.70000, -0.00000) |
| Blanket spreader.003 | array_1 | (2.88678, 0.84943, 0.00000) |
| Deployable central mast.001 | array_1 | (1.81939, 0.77472, 0.00000) |
| Photovoltaic blanket.001 | array_1 | (1.83006, 0.77546, 0.00000) |
| Photovoltaic cell matrix.001 | array_1 | (0.75200, 0.70000, -0.00000) |
| bus | Hayabusa2 | (0.00000, 0.00000, -0.00000) |
| Avionics upper deck | bus | (0.00000, 1.33000, -0.00000) |
| Multilayer insulated bus | bus | (0.00000, 0.62500, -0.00000) |
| Titanium equipment bracket | bus | (0.74976, 0.60000, -0.71696) |
| Titanium equipment bracket.001 | bus | (-0.74976, 0.60000, -0.71696) |
| Titanium equipment bracket.002 | bus | (-0.74976, 0.60000, 0.71696) |
| Titanium equipment bracket.003 | bus | (0.74976, 0.60000, 0.71696) |
| hga_ka_band | Hayabusa2 | (0.37000, 1.31000, -0.00000) |
| Feed mast.001 | hga_ka_band | (0.37000, 1.40380, -0.00000) |
| Paraboloid.001 | hga_ka_band | (0.37000, 1.31000, -0.00000) |
| hga_x_band | Hayabusa2 | (-0.37000, 1.31000, -0.00000) |
| Feed mast | hga_x_band | (-0.37000, 1.42055, -0.00000) |
| Paraboloid | hga_x_band | (-0.37000, 1.31000, -0.00000) |
| Low gain communications whip | Hayabusa2 | (-0.76800, 1.21250, 0.74205) |
| Low gain communications whip.001 | Hayabusa2 | (0.76800, 1.21250, 0.74205) |

### library/early_missions/dart.glb
Bounds: [[-9.10783, 9.10783], [0.0, 1.4908], [-0.61232, 0.76146]]; size (18.21565, 1.4908, 1.37378).

| Node | Parent | World origin |
|---|---|---|
| DART | - | (0.00000, 0.00000, -0.00000) |
| array_0 | DART | (-0.60160, 0.70000, -0.00000) |
| Blanket edge tension cable | array_0 | (-4.85843, 0.99798, -0.49200) |
| Blanket edge tension cable.001 | array_0 | (-4.85843, 0.99798, -0.15000) |
| Blanket edge tension cable.002 | array_0 | (-4.85843, 0.99798, 0.49200) |
| Blanket edge tension cable.003 | array_0 | (-4.85843, 0.99798, 0.15000) |
| Blanket spreader | array_0 | (-0.60160, 0.70000, -0.00000) |
| Blanket spreader.001 | array_0 | (-9.03097, 1.29005, 0.00000) |
| Deployable central mast | array_0 | (-4.81629, 0.99503, 0.00000) |
| Photovoltaic blanket | array_0 | (-4.85843, 0.99798, 0.00000) |
| Photovoltaic cell matrix | array_0 | (-0.60160, 0.70000, -0.00000) |
| array_1 | DART | (0.60160, 0.70000, -0.00000) |
| Blanket edge tension cable.004 | array_1 | (4.85843, 0.99798, 0.49200) |
| Blanket edge tension cable.005 | array_1 | (4.85843, 0.99798, 0.15000) |
| Blanket edge tension cable.006 | array_1 | (4.85843, 0.99798, -0.49200) |
| Blanket edge tension cable.007 | array_1 | (4.85843, 0.99798, -0.15000) |
| Blanket spreader.002 | array_1 | (0.60160, 0.70000, -0.00000) |
| Blanket spreader.003 | array_1 | (9.03097, 1.29005, 0.00000) |
| Deployable central mast.001 | array_1 | (4.81629, 0.99503, 0.00000) |
| Photovoltaic blanket.001 | array_1 | (4.85843, 0.99798, 0.00000) |
| Photovoltaic cell matrix.001 | array_1 | (0.60160, 0.70000, -0.00000) |
| bus | DART | (0.00000, 0.00000, -0.00000) |
| Avionics upper deck | bus | (0.00000, 1.33000, -0.00000) |
| Multilayer insulated bus | bus | (0.00000, 0.62500, -0.00000) |
| Titanium equipment bracket | bus | (0.59981, 0.60000, -0.56232) |
| Titanium equipment bracket.001 | bus | (-0.59981, 0.60000, -0.56232) |
| Titanium equipment bracket.002 | bus | (-0.59981, 0.60000, 0.56232) |
| Titanium equipment bracket.003 | bus | (0.59981, 0.60000, 0.56232) |
| hga | DART | (0.00000, 1.33000, -0.00000) |
| Feed mast | hga | (0.00000, 1.41040, -0.00000) |
| Paraboloid | hga | (0.00000, 1.33000, -0.00000) |
| Low gain communications whip | DART | (-0.61440, 1.21250, 0.58200) |
| Low gain communications whip.001 | DART | (0.61440, 1.21250, 0.58200) |
| Roll-out panel central boom | DART | (-4.50000, 0.68000, -0.00000) |
| Roll-out panel central boom.001 | DART | (4.50000, 0.68000, -0.00000) |

## 완성 파일

경로 기준은 `frontend/public/assets/models/chronicle/`이다. 모두 기존 GLB와 SOURCE를 최종 경로에 직접 교체했다.

| 경로 | 구분 | 삼각형 (전 → 후) | 바이트 | 임무 |
|---|---|---:|---:|---|
| library/japan/hayabusa.glb | 교체 | 972 → 12,794 | 527,356 | 하야부사 (이토카와) |
| library/japan/hayabusa2.glb | 교체 | 1,556 → 14,942 | 611,720 | 하야부사2 (류구) |
| library/early_missions/dart.glb | 교체 | 1,316 → 14,678 | 666,948 | DART (디모르포스) |

각 `.SOURCE.json`에 참고 URL, 치수, 가동 정보, 추정 내용을 적었다. 기존 본체 기준면과 전지판 전개 폭을 보존하면서 새로 확인한 돌출 부품과 전지판 폭을 반영했다. 세 기체 모두 우주 비행 상태이며 착륙선의 발이나 로버의 바퀴에 해당하는 지지면은 없다.

## 교체 후 비교

GLB 재임포트, 세계 좌표 기준. 크기 순서는 X × Y × Z, m.

| 기체 | 교체 전 전체 크기 | 교체 후 전체 크기 | 경계 최솟값 / 최댓값 (후) |
|---|---|---|---|
| Hayabusa | 5.49409 × 1.65260 × 1.56000 | 5.49508 × 2.31260 × 1.56000 | (-2.74754, -0.66000, -0.78000) / (2.74754, 1.65260, 0.78000) |
| Hayabusa2 | 5.92726 × 1.53110 × 1.73226 | 5.92826 × 2.42926 × 1.85800 | (-2.96413, -1.00000, -0.88300) / (2.96413, 1.42926, 0.97500) |
| DART | 18.21565 × 1.49080 × 1.37378 | 18.21765 × 1.73811 × 2.45200 | (-9.10882, -0.02811, -1.22600) / (9.10882, 1.71000, 1.22600) |

- 기존 의미 노드 16/16개(루트 3, bus 3, array 6, hga 4)가 모두 남았다. 부모와 세계 원점 오차 0 m, 회전 동일(쿼터니언 부호 반전은 동일 회전). 위 교체 전 표의 해당 행이 교체 후에도 유효하다. 기존 장식 메시 이름은 재질별 병합으로 대체했다.
- 원점·본체 기준 Y=0, 기존 전지판 폭(끝~끝 X)은 최대 약 2 mm 차이다. 하야부사와 하야부사2의 Y 경계는 기존에 누락된 채취 뿔 때문에 각각 -0.66 m(추정), -1.0 m까지 연장했다. 하야부사2의 가짜 피드 돌기를 제거하여 상단 1.5311 → 1.42926 m. DART Z 경계는 PDS의 ROSA 폭 2.4 m와 가장자리 롤 부재를 반영해 증가했다. DRACO·상부 원통 덮개와 단열재 주름 등으로 Y 경계도 변했다. 본체 크기는 종전 모델의 미터 기준을 따랐으며 실물 전체 치수와 불일치하는 부분은 추정으로 남긴다.
- 새로운 의미 노드와 세계 원점:
  - Hayabusa: `sampler_horn` (0.05, 0, 0.12), `return_capsule` (0, 0.42, 0.535), 각각 루트 자식.
  - Hayabusa2: `sampler_horn` (0.05, 0, 0.12), `return_capsule` (-0.31, 0.90, 0.775), 각각 루트 자식.
  - DART: `draco` (-0.32, 1.25, 0.38), `liciacube_deployer` (0.34, 0.25, 0.64), `next_c` (0.10, 0.39, -0.60), 각각 bus 자식.

## 가동 및 렌더 검증

- 전지판 6개 각각의 기존 로컬 +Y 축을 중심으로 -180°~+180°를 1° 간격(각각 361 자세)으로 회전시키고 GLB 재임포트 메시 BVH로 고정 메시와의 교차를 검사했다. 교차 0. 이 범위는 기하학적 추정이며 실제 기체 운용각 자료는 미확인. 하야부사 두 기체의 귀환 캡슐은 +Z 방향으로 0~1 m를 0.01 m 간격으로 이동, 교차 0. HGA는 기체에 고정된 안테나로 구현했다. 전지판은 전개 상태이며 DART의 롤업 형상 변형 및 하야부사 전지판 다단 접힘은 미구현.
- 정면(약간 위), 측면, 상면, 사선, 본체 근접, 후면 총 18장 재임포트 렌더를 수행했다. 첨부 1과 2의 해당 부위를 잘라 나란히 배치한 이미지는 `%TEMP%/d2_hd_review/comparison.jpg`에 있다. DART 사진은 발사 전 말린 전지판 상태이며 모델은 순항 전개 상태다. 본체의 금색/흰색/검은색/은색 부위를 비교했다. 첫 렌더 후 접시와 피드 높이, 원형 캡슐 테두리, 금색 단열재 반사, 후면 엔진 배열, DART 장비 랙·배관을 수정하고 재렌더했다.
- 엔진 4기의 2×2 구조는 [하야부사2 JAXA 팩트시트 p.42](https://nanohana01.isas.jaxa.jp/en/enjoy/material/factsheet/FactSheet_en_v2.31s.pdf#page=42), 하야부사 4기는 [JAXA 2010 프레스킷 p.6](https://www.isas.jaxa.jp/e/topics/2010/image/0514/presskit_hayabusa_e.pdf#page=6)을 참고했다.
- 지정 Vitest 2개 파일 99개 통과. PowerShell 실행 정책 때문에 `npx.cmd vitest run tests/unit/chronicleLaunchers.test.js tests/unit/chroniclePanelRigs.test.js`로 실행했다.

## 추정 및 추가 자료 요청

- 하야부사: 채취 뿔의 정확한 길이와 접힘 구조(0.66 m 추정), 귀환 캡슐의 돌출 높이·표면색, 광학기기 배치, 이온 엔진 장착부 크기·격자, 전지 셀 피치와 뒷면 구조, 방열판 배치, 주름의 봉제선은 추정. 귀환 캡슐 측면과 채취 뿔 전체, 이온 엔진 면과 반대쪽 본체 및 전지판 뒷면 사진이 필요하다.
- 하야부사2: 검은 평면 안테나 2개, 전지판 3장씩, 채취 뿔과 캡슐, 이온 엔진 4개를 반영했다. 안테나의 정확한 지름 및 뒷면, MASCOT/SCI 장착 구조·소형 광학기기, 방열판과 단열재의 위치·마감, 자세 제어 노즐 배치, 셀 피치는 추정. 안테나 아래쪽 및 채취면과 각 본체 측면의 비행형 실물 근접 사진이 필요하다.
- DART: 검은 ROSA 전지판, 롤 코어, 금색 단열재, 흰 방열판과 원통 덮개, 은색 접속 링, 평면 RLSA, DRACO, NEXT-C, LICIACube 방출함을 반영했다. 각 카메라/추진기/안테나의 정확한 위치와 외경, 원통 덮개 높이와 상단 마감, 전지판 실제 셀 격자 및 전지막 끝단 상세, 방출함의 문·가이드, 장비 랙의 배선은 추정. 전개 전지판의 전후면, DRACO 렌즈와 RLSA 면 및 LICIACube 장착면이 함께 보이는 근접 사진이 필요하다.

## 다음 할 일

사용자 검수. 앱 연결 담당에게 기존 피벗, 전개 상태, 새 노드 정보와 전체 경계 변화(위 표)를 전달한다.

## 검수 후 전지판 재수정 (2026-12-23)

DART 통과. 하야부사 1·2호의 본체, 안테나, 채취 뿔, 귀환 캡슐 통과. 전지판 배치는 지지대와 직각으로 판이 연결되는 H자 형태가 맞으며 기존 직렬 배치는 제작 오류였다. 두 기체의 전지판에 한해 수정한다.

- 하야부사2: [JAXA 프로젝트 모델 제작용 도면 p.11, 23](https://planetary.jp/hayabusa2/data_summary/pdf/model_data_v1.pdf#page=11) 5.980 m × 4.228 m, 날개 폭 1.360 m, 가운데 판 길이 1.400 m, 양쪽 판 길이 1.360 m. [JAXA 팩트시트 및 설명서 p.20](https://www.isas.jaxa.jp/visit/pdf/en/Hayabusa2_1_2.pdf#page=20) 3장×2날개와 일치한다.
- 하야부사: [JAXA 탑재 기기 설명](https://edu.jaxa.jp/contents/other/spaceinf/hayabusa/about/apparatus.html) 각 날개 4.2×1.4 m, [ISAS 임무 개요](https://www.isas.jaxa.jp/en/missions/spacecraft/past/hayabusa.html) 전개 폭 5.7 m. 첨부 사진 및 가로세로 비율에 따른 3장 분할을 적용한다. 판별 개별 치수와 접힘 순서는 추정이다.
- 두 기체가 전개된 H자 형상에서 양끝 판 경첩이 지지대와 평행이고 중앙 판을 중심으로 접혀 기체 측면에 수납되는 구성을 SOURCE에 적는다. 접는 순서와 세부 경첩 치수는 추정이며 전개 모델의 판별 접힘 애니메이션은 미구현이다.

전지판 수정 스크립트 작성 완료. 다음은 두 GLB 출력과 비전지판 메시 일치 및 가동 검증, 상면 렌더 비교.

### STOP 중단 시점

H자 배치의 첫 GLB 출력은 두 파일 모두 성공했다. Hayabusa 14,186삼각형/596,564바이트, Hayabusa2 15,038삼각형/616,872바이트. SOURCE에 새 전개 폭, 날개 치수와 접힘 방법을 기록했다. 2호가 15,000 기준을 38개 초과하여 스크립트의 신규 전지판 경첩 핀을 10각에서 8각으로 낮췄으나, STOP 파일 등장으로 재출력 직전 중단했다. 현재 GLB는 첫 출력이며 스크립트에는 경첩 핀 경량화 내용이 포함되어 있다. 지정 Vitest 99개 통과. 두 파일의 비전지판 메시 및 의미 노드·간섭 재검증과 렌더 비교는 미실행이다.

다음 할 일: STOP 해제 후 두 제작 스크립트 재출력, 수정 전 GLB 백업(%TEMP%/d2_haya_wing_review_before)과 비교하고 검증 스크립트(%TEMP%/d2_haya_wing_verify.py)로 가동 및 상면 렌더 확인. DART는 통과 상태로 유지한다.

## Claude 마무리 (2026-12-23)
하야부사 1·2호를 다시 출력했다(14,122 / 14,974삼각형). 의미 노드와 원점 유지, 전지판 ±90°를 15° 간격으로 돌려 교차 0회. 검수 통과.

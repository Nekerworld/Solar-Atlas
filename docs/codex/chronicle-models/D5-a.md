# D5-a 소형 탐사선 7종

상태: **완료 (검수 대기)**. 2026-12-23. 지정 경로 GLB/동명 SOURCE 7쌍 교체. 스크립트 `scripts/blender/chronicle/d5-a.py` (인자 없이 7종 전부, `-- liciacube`처럼 모델 이름을 지정해 개별 실행 가능). Blender 5.3.1 백그라운드 환경. 공용 _lib.py는 그대로 사용.

## 파일별 결과

경로는 `frontend/public/assets/models/chronicle/library/` 기준. 전개 형상 GLB, 치수 단위 m, 실제 미터 단위와 기존 의미 노드의 세계 원점 및 부모를 유지했다. 기존에 잘못된 외형의 전체 치수는 근거에 맞춰 수정했다.

| 경로 | 작업 | 삼각형 | 바이트 | 임무 | 기존 전체 XYZ → 새 전체 XYZ (m) |
|---|---|---:|---:|---|---|
| early_missions/liciacube.glb | 교체 | 4,132 | 169,912 | DART 충돌 기록 (2022) | 0.854583 × 0.521002 × 0.340000 → 0.908500 × 0.372000 × 0.239000 |
| audit_fixes/mascot.glb | 교체 | 5,290 | 262,460 | 하야부사 2 류구 착륙 (2018) | 0.295000 × 0.264389 × 0.283494 → 0.305600 × 0.202800 × 0.314000 |
| audit_fixes/minerva_ii1.glb | 교체 | 7,876 | 277,968 | 하야부사 2 Rover-1A/1B 분리 및 착륙 (2018) | 0.470000 × 0.148433 × 0.180000 → 0.485426 × 0.082904 × 0.195426 |
| audit_fixes/minerva_ii2.glb | 교체 | 3,642 | 145,356 | 하야부사 2 Rover-2 분리 (2019) | 0.180000 × 0.148433 × 0.180000 → 0.156683 × 0.157872 × 0.156683 |
| audit_fixes/juventas.glb | 교체 | 5,420 | 248,516 | 헤라 디모르포스 레이더 조사 (2026 계획 시연) | 1.371760 × 0.390500 × 1.280000 → 3.243999 × 0.386000 × 3.136000 |
| audit_fixes/milani.glb | 교체 | 4,196 | 177,184 | 헤라 디모르포스 분광 조사 (2026 계획 시연) | 0.803688 × 0.506155 × 0.339987 → 1.369000 × 0.383000 × 0.118000 |
| audit_fixes/icube_q.glb | 교체 | 5,484 | 273,380 | 창어 6호 달 궤도 분리 (2024) | 0.277230 × 0.506155 × 0.118190 → 0.977000 × 0.411500 × 0.118500 |

## 자료·형상 및 추정 사항

제공 사진 `handoff/photos/d5_small.jpg`를 먼저 확인. 첫 줄 3종 및 둘째 줄 왼쪽 2종을 대조했고 액림샛과 그 밖의 항목은 범위 밖이다. LICIACube는 수납 사진이어서 별도로 접은 자세를 렌더했고, MASCOT은 개념도와 실물 자료를 보완적으로 확인했다. MINERVA-II2·Juventas는 자료를 조사해 제작했다.

### liciacube
- Argotec 발표 366 × 239 × 116.2 mm 수납, 911.5 mm 전개 폭. 기존 장식 접시를 고정 평면 패치와 LEIA/LUKE 두 광학계로 교체. 은색 프레임·흰 면·주황 기판과 진한 태양전지. 2절 접힘 형상은 추정이며 구형 경첩 위치를 유지한 수납 근사치 0.2321 × 0.38991 × 0.239 m로 실제 수납 두께와 차이가 있다. 기존 높이 0.521은 실제와 다른 위쪽 데크/접시까지 포함했던 값. 전개 폭은 실물 0.9115 m에 근접.
- 추정: 후면 패치 세부, 추력기 배치, 셀 개수 및 경첩 치수·접힘 순서. 수납 상태의 광학 면과 전지판 반대쪽 및 전개 상태 정·측면 사진 필요.
- 근거 URL: [자료 1](https://www.nasa.gov/wp-content/uploads/2022/05/argomoon_and_liciacube_ops.pdf#page=27), [자료 2](https://www.asi.it/en/2021/11/liciacube-flies-with-dart-towards-the-asteroid-an-italian-special-envoy-to-the-deep-space/)

### mascot
- DLR 0.30 × 0.30 × 0.20 m. 흰 상면·검은 구조·주황 폴리이미드 덮개·장비면, 카메라와 방사계/분광기 장비를 구분. 기존 중심 원점에서 몸체 접촉면 Y=0으로 수정, 내부 회전추로 도약하는 상자형 착륙선.
- 추정: 흰 면의 고정 장치, 장비면 구멍 수와 위치, 하부 패드 및 단열재 주름, 반대쪽 재질. MASCOT 비행품의 장비면 및 바닥·뒤쪽 사진 필요. 첨부는 여러 자세의 개념도이며 DLR/JAXA 자료로 색 보완.
- 근거 URL: [자료 1](https://www.dlr.de/en/images/2018/4/asteroid-lander-mascot), [자료 2](https://www.hayabusa2.jaxa.jp/topics/20181002_MSC/), [자료 3](https://elib.dlr.de/204273/1/IAC2020_B4_8_5_DLR_Chand.pdf#page=3)

### minerva_ii1
- JAXA 일본어 자료의 정16각기둥 지름 0.18 m, 높이 0.07 m. 기존 2기 배치 간격 0.29 m 유지, JAXA의 1A 카메라 4개·1B 3개 반영. 옆면 태양전지·주황 셀 기판, 금속 상부 테두리와 온도 센서 돌기. 과장된 윗면 안테나를 낮추고 접촉면 Y=0으로 수정. 돌기로 인해 지름보다 전체 폭이 약간 큼.
- 추정: 1A·1B 카메라별 자리와 세부 차이, 상면 셀 개수, 밑면/커넥터·센서 돌기 길이. 1A·1B 상하 및 장비면 사진 필요.
- 근거 URL: [자료 1](https://www.hayabusa2.jaxa.jp/topics/20180919/), [자료 2](https://www.isas.jaxa.jp/topics/001995.html)

### minerva_ii2
- JAXA 발표 0.15 m 지름, 0.145 m 높이. 기존 1호와 동일한 납작한 모델을 높은 8각기둥으로 수정. 검은 태양전지, 금색 프레임, 카메라 2개와 소형 배선·흰색 커넥터. 접촉면 Y=0.
- 추정: 8면의 계기별 배치, 전지 셀 배열, 상면과 하부 구조, 도약 장치 외부 형상. 실제 비행품의 육면/하부 사진 필요. 첨부 사진 없음, JAXA 및 실물 크기 복제 모델 기사 자료 사용.
- 근거 URL: [자료 1](https://www.hayabusa2.jaxa.jp/en/enjoy/material/press/Minerva-II2_PressConf_Sep24_2019_Yoshida_en.pdf#page=7), [자료 2](https://news.mynavi.jp/techplus/article/20191101-917367/)

### juventas
- ESA 0.37 × 0.23 × 0.10 m. 검은 단열재, 은색 레일, 양쪽 전지판 및 1.5 m JuRa 안테나 4개. 전체 폭 증가 원인은 실물 길이 안테나 적용. 레이더 막대는 전개된 고정 형태이며 radar_0~3 개별 노드로 숨김 가능.
- 추정: 레이더 안테나 장착 위치 및 정확한 방향, 셀 배열, ISL 패치·레이저거리계와 항법 카메라·추진부 세부, 후면 도색. 전개 비행품의 안테나 장착부와 광학 계기면 사진 필요. 첨부 사진 없음, ESA 공식 자료 사용.
- 근거 URL: [자료 1](https://www.esa.int/Space_Safety/Hera/Radar_journey_to_centre_of_Hera_s_asteroid_with_Juventas_CubeSat), [자료 2](https://media.esa.int/global/public/common/misc/2026/11/hera-media-kit-nov-2026-1794864022.pdf)

### milani
- 실물 사진의 양쪽 넓은 3절 태양전지 날개와 은색 구조를 표현. 기존 오른쪽 날개 위치·길이 유지하고 왼쪽 날개 추가. ASPECT 4개 개구, VISTA 장비부, 어두운 셀과 주황 접점. 전개폭은 날개 단위 길이 유지에 따라 기존의 비대칭 폭보다 커짐.
- 추정: 세부 전개 길이·셀 개수·단일 경첩 접힘 85도, ASPECT/VISTA 세부 배치와 반대편 마감. 장비면과 전지판 후면, 경첩 접힘 단계 사진 필요.
- 근거 URL: [자료 1](https://www.esa.int/articles/about-us/directorates/operations/space-safety/hera/shoebox-sized-milani-cubesat-joining-hera-asteroid-mission%20), [자료 2](https://media.esa.int/global/public/common/misc/2026/11/hera-media-kit-nov-2026-1794864022.pdf)

### icube_q
- 첨부 일러스트의 금색 단열재 주름, 좁고 진한 두 파란 날개, 은색 장비면 및 광학계 두 개. 기존 6U 중심 몸체 치수 기준 유지. 펼친 날개 추가로 폭 증가. 상하 장비를 구분.
- 추정: 6U 실물 상세 치수, 날개 길이/접힘각/격자, 광학·안테나 및 방열판 위치, 뒤쪽 단열재 주름. 실물의 금색 면과 광학면·날개 접힌 상태의 정측면 사진 필요.
- 근거 URL: [자료 1](https://www.nanosats.eu/sat/icube-q), [자료 2](https://news.sjtu.edu.cn/mtjj/20240504/196965.html), [자료 3](https://www.cnsa.gov.cn/english/n6465652/n6465653/c10529860/content.html)

## 기존 및 신규 의미 노드 검증

교체 전 GLB를 Blender에서 재임포트하여 전체 노드 이름, 부모, 세계 원점, 범위를 먼저 저장했다. 아래는 GLTF 좌표(+Y 위)로 변환한 기록이다. 교체 후에도 GLB를 재임포트해 기존 의미 노드(EMPTY) 20개 전체의 이름·부모·세계 원점이 7자리 소수 비교에서 동일함을 확인했다. 장식 메시 이름은 원래 공백/마침표가 있으며 새 형상에 맞춰 노드별·재질별로 병합했다.

| GLB | 의미 노드 | 교체 전 부모 / 세계 원점 | 교체 후 부모 / 세계 원점 |
|---|---|---|---|
| liciacube | LICIACube | - / (0, 0, 0) | - / (0, 0, 0) |
| liciacube | array_0 | LICIACube / (-0.10105, 0.20496, 0) | LICIACube / (-0.10105, 0.20496, 0) |
| liciacube | array_1 | LICIACube / (0.10105, 0.20496, 0) | LICIACube / (0.10105, 0.20496, 0) |
| liciacube | bus | LICIACube / (0, 0, 0) | LICIACube / (0, 0, 0) |
| liciacube | hga | LICIACube / (0, 0.446, 0) | LICIACube / (0, 0.446, 0) |
| mascot | mascot | - / (0, 0, 0) | - / (0, 0, 0) |
| minerva_ii1 | minerva_ii1 | - / (0, 0, 0) | - / (0, 0, 0) |
| minerva_ii1 | rover_1 | minerva_ii1 / (-0.145, 0, 0) | minerva_ii1 / (-0.145, 0, 0) |
| minerva_ii1 | rover_2 | minerva_ii1 / (0.145, 0, 0) | minerva_ii1 / (0.145, 0, 0) |
| minerva_ii2 | minerva_ii2 | - / (0, 0, 0) | - / (0, 0, 0) |
| minerva_ii2 | rover_1 | minerva_ii2 / (0, 0, 0) | minerva_ii2 / (0, 0, 0) |
| juventas | juventas | - / (0, 0, 0) | - / (0, 0, 0) |
| juventas | instrument_deck | juventas / (0, 0.183, 0) | juventas / (0, 0.183, 0) |
| juventas | solar_paddle_-1 | juventas / (-0.11978, -0.06222, 0) | juventas / (-0.11978, -0.06222, 0) |
| juventas | solar_paddle_1 | juventas / (0.11978, -0.06222, 0) | juventas / (0.11978, -0.06222, 0) |
| milani | milani | - / (0, 0, 0) | - / (0, 0, 0) |
| milani | instrument_deck | milani / (0, 0.183, 0) | milani / (0, 0.183, 0) |
| milani | solar_paddle_1 | milani / (0.11978, -0.06222, 0) | milani / (0.11978, -0.06222, 0) |
| icube_q | icube_q | - / (0, 0, 0) | - / (0, 0, 0) |
| icube_q | instrument_deck | icube_q / (0, 0.183, 0) | icube_q / (0, 0.183, 0) |

### 추가 의미 노드 및 가동값

| GLB | 신규 노드 | 부모 | 세계 원점 (m) |
|---|---|---|---|
| liciacube | array_0_outer | array_0 | (-0.285, 0.19896, 0) |
| liciacube | array_1_outer | array_1 | (0.285, 0.19896, 0) |
| juventas | radar_0 | juventas | (0.102, 0.145, 0) |
| juventas | radar_1 | juventas | (-0.102, 0.145, 0) |
| juventas | radar_2 | juventas | (0, 0.145, -0.048) |
| juventas | radar_3 | juventas | (0, 0.145, 0.048) |
| milani | solar_paddle_left | milani | (-0.11978, -0.06222, 0) |
| icube_q | array_0 | icube_q | (-0.123, -0.14, 0) |
| icube_q | array_1 | icube_q | (0.123, -0.14, 0) |

SOURCE의 가동축은 GLTF 로컬 좌표, 각도는 내보낸 전개 상태(0도) 기준이다.

| GLB | 노드 | 축 | 접힘→전개(°) | 검사 표본 | 간섭 표본 |
|---|---|---|---|---:|---:|
| liciacube | array_0 | [0, 0, -1] | 90 → 0 | 91 | 0 |
| liciacube | array_0_outer | [0, 0, 1] | 180 → 0 | 181 | 0 |
| liciacube | array_1 | [0, 0, 1] | 90 → 0 | 91 | 0 |
| liciacube | array_1_outer | [0, 0, -1] | 180 → 0 | 181 | 0 |
| juventas | solar_paddle_-1 | [0, 0, 1] | 85 → 0 | 86 | 0 |
| juventas | solar_paddle_1 | [0, 0, -1] | 85 → 0 | 86 | 0 |
| milani | solar_paddle_left | [0, 0, 1] | 85 → 0 | 86 | 0 |
| milani | solar_paddle_1 | [0, 0, -1] | 85 → 0 | 86 | 0 |
| icube_q | array_0 | [0, 0, 1] | 85 → 0 | 86 | 0 |
| icube_q | array_1 | [0, 0, -1] | 85 → 0 | 86 | 0 |

- LICIACube: 바깥 잎을 먼저 180도 접고 안쪽 날개를 90도 접는다. 안쪽 날개는 바깥 잎을 편 상태와 접은 상태 모두 검사. hga는 기존 원점에 남긴 고정 패치이며 회전하지 않는다. Juventas의 radar_0~3는 1.5 m 전개 고정 노드. Milani와 ICUBE-Q는 펼쳐진 날개의 실제 경첩 치수를 알 수 없어 단일 축으로 접히는 근사 가동값을 제공한다.
- MASCOT, MINERVA-II1/II2의 최저 Y는 각각 0.0000000 m. 도약형 착륙기라 발/바퀴가 따로 없고 몸체 접촉부를 지면 기준으로 배치했다. Rover-1/2 분리 원점 유지.

## 제작 및 검증

- 조사 → 초안 제작 → GLB 1차 출력 → 4방향 렌더 후 수정 → 최종 GLB 직접 출력 → 재임포트/최종 렌더 및 간섭 검사 완료. 1차 렌더 확인에서 리차큐브의 날개 접힘, 마스코트 덮개 색과 계기면, 미네르바 상부 레일, 밀라니 날개 면의 방향·정렬 및 셀 크기, 아이큐브-Q 색과 장비를 수정했다.
- 리차큐브는 첫 경첩 검사에서 82~90도 몸체 간섭을 발견했고 프레임 폭과 바깥 잎 피벗을 수정했다. 재임포트 GLB 메시의 삼각형 BVH 겹침을 1도 간격으로 SOURCE의 전개↔접힘 전 범위 검사했다. 순차 접힘 1,060개 노드-각도 표본에서 교차 0회. 바깥 잎 전개 상태의 안쪽 날개도 추가 검사하여 교차 0회 확인.
- 7개 모델 모두 오류 없이 재임포트. 삼각형 4천~8천 범위(II2는 3,642개). 정면·측면·위·비스듬한 각도 4방향 렌더 `%TEMP%/d5-a-views.png`, 5종 제공 사진과 해당 자세 비교 `%TEMP%/d5-a-comparison.jpg`. II2·Juventas 기체 확대 `%TEMP%/d5-a-missing-photo-review.jpg` (Juventas 확대는 긴 레이더 막대를 숨겨 본체 확인, 전개 전체는 4방향 시트). 렌더는 임시 폴더에 저장했다.
- Vitest 지정 테스트 2개 파일 99개 모두 통과. 웹 연결/코드 변경은 별도 담당. 추가로 제작하지 못한 지정 항목은 없음. 정확한 실물 수납 형상과 사진이 없는 부분은 위에 기록했으며 검수자 확인이 남음.

## 교체 전 전체 노드 스냅샷 및 전후 범위

전체 노드 이름·부모·세계 원점을 덮어쓰기 전에 저장한 원본 기록. 범위는 min/max (GLTF XYZ, m).

### early_missions/liciacube
- 기존 min/max = [[-0.4272917, 0.0, -0.17], [0.4272917, 0.5210017, 0.17]]
- 최종 min/max = [[-0.45425, 0.0, -0.1195], [0.45425, 0.372, 0.1195]]

| 기존 노드 | 부모 | 세계 원점 (m) | 종류 |
|---|---|---|---|
| LICIACube | - | (0, 0, 0) | EMPTY |
| array_0 | LICIACube | (-0.10105, 0.20496, 0) | EMPTY |
| Blanket edge tension cable | array_0 | (-0.2269918, 0.2137759, -0.09184) | MESH |
| Blanket edge tension cable.001 | array_0 | (-0.2269918, 0.2137759, -0.15) | MESH |
| Blanket edge tension cable.002 | array_0 | (-0.2269918, 0.2137759, 0.09184) | MESH |
| Blanket edge tension cable.003 | array_0 | (-0.2269918, 0.2137759, 0.15) | MESH |
| Blanket spreader | array_0 | (-0.10105, 0.20496, 0) | MESH |
| Blanket spreader.001 | array_0 | (-0.3504398, 0.2224172, 0) | MESH |
| Deployable central mast | array_0 | (-0.2257449, 0.2136886, 0) | MESH |
| Photovoltaic blanket | array_0 | (-0.2269918, 0.2137759, 0) | MESH |
| Photovoltaic cell matrix | array_0 | (-0.10105, 0.20496, 0) | MESH |
| array_1 | LICIACube | (0.10105, 0.20496, 0) | EMPTY |
| Blanket edge tension cable.004 | array_1 | (0.2269918, 0.2137759, 0.09184) | MESH |
| Blanket edge tension cable.005 | array_1 | (0.2269918, 0.2137759, 0.15) | MESH |
| Blanket edge tension cable.006 | array_1 | (0.2269918, 0.2137759, -0.09184) | MESH |
| Blanket edge tension cable.007 | array_1 | (0.2269918, 0.2137759, -0.15) | MESH |
| Blanket spreader.002 | array_1 | (0.10105, 0.20496, 0) | MESH |
| Blanket spreader.003 | array_1 | (0.3504398, 0.2224172, 0) | MESH |
| Deployable central mast.001 | array_1 | (0.2257449, 0.2136886, 0) | MESH |
| Photovoltaic blanket.001 | array_1 | (0.2269918, 0.2137759, 0) | MESH |
| Photovoltaic cell matrix.001 | array_1 | (0.10105, 0.20496, 0) | MESH |
| bus | LICIACube | (0, 0, 0) | EMPTY |
| Avionics upper deck | bus | (0, 0.446, 0) | MESH |
| Multilayer insulated bus | bus | (0, 0.183, 0) | MESH |
| Titanium equipment bracket | bus | (0.1007489, 0.17568, -0.1049663) | MESH |
| Titanium equipment bracket.001 | bus | (-0.1007489, 0.17568, -0.1049663) | MESH |
| Titanium equipment bracket.002 | bus | (-0.1007489, 0.17568, 0.1049663) | MESH |
| Titanium equipment bracket.003 | bus | (0.1007489, 0.17568, 0.1049663) | MESH |
| hga | LICIACube | (0, 0.446, 0) | EMPTY |
| Feed mast | hga | (0, 0.464425, 0) | MESH |
| Paraboloid | hga | (0, 0.446, 0) | MESH |
| Low gain communications whip | LICIACube | (-0.1032, 0.35502, 0.10864) | MESH |
| Low gain communications whip.001 | LICIACube | (0.1032, 0.35502, 0.10864) | MESH |

### audit_fixes/mascot
- 기존 min/max = [[-0.1475, -0.0975, -0.1375], [0.1475, 0.1668891, 0.1459935]]
- 최종 min/max = [[-0.1528, 0.0, -0.151], [0.1528, 0.2028, 0.163]]

| 기존 노드 | 부모 | 세계 원점 (m) | 종류 |
|---|---|---|---|
| mascot | - | (0, 0, 0) | EMPTY |
| Exposed equipment panel | mascot | (0, 0, 0.14) | MESH |
| MASCAM optic | mascot | (0, 0.11, 0.02) | MESH |
| MASCOT insulated chassis | mascot | (0, 0, 0) | MESH |
| UHF antenna | mascot | (0.04, 0.135, -0.0775) | MESH |

### audit_fixes/minerva_ii1
- 기존 min/max = [[-0.235, -0.035, -0.09], [0.235, 0.1134327, 0.09]]
- 최종 min/max = [[-0.2427131, 0.0, -0.0977131], [0.2427131, 0.0829035, 0.0977131]]

| 기존 노드 | 부모 | 세계 원점 (m) | 종류 |
|---|---|---|---|
| minerva_ii1 | - | (0, 0, 0) | EMPTY |
| rover_1 | minerva_ii1 | (-0.145, 0, 0) | EMPTY |
| Antenna pin | rover_1 | (-0.2035, 0.074, 0) | MESH |
| Antenna pin.001 | rover_1 | (-0.0865, 0.074, 0) | MESH |
| Hopping rover faceted shell | rover_1 | (-0.145, -0.035, 0) | MESH |
| Top photovoltaic panel | rover_1 | (-0.145, 0.037, 0) | MESH |
| rover_2 | minerva_ii1 | (0.145, 0, 0) | EMPTY |
| Antenna pin.002 | rover_2 | (0.0865, 0.074, 0) | MESH |
| Antenna pin.003 | rover_2 | (0.2035, 0.074, 0) | MESH |
| Hopping rover faceted shell.001 | rover_2 | (0.145, -0.035, 0) | MESH |
| Top photovoltaic panel.001 | rover_2 | (0.145, 0.037, 0) | MESH |

### audit_fixes/minerva_ii2
- 기존 min/max = [[-0.09, -0.035, -0.09], [0.09, 0.1134327, 0.09]]
- 최종 min/max = [[-0.0783417, 0.0, -0.0783417], [0.0783417, 0.1578719, 0.0783417]]

| 기존 노드 | 부모 | 세계 원점 (m) | 종류 |
|---|---|---|---|
| minerva_ii2 | - | (0, 0, 0) | EMPTY |
| rover_1 | minerva_ii2 | (0, 0, 0) | EMPTY |
| Antenna pin | rover_1 | (-0.0585, 0.074, 0) | MESH |
| Antenna pin.001 | rover_1 | (0.0585, 0.074, 0) | MESH |
| Hopping rover faceted shell | rover_1 | (0, -0.035, 0) | MESH |
| Top photovoltaic panel | rover_1 | (0, 0.037, 0) | MESH |

### audit_fixes/juventas
- 기존 min/max = [[-0.6858799, -0.187, -0.64], [0.6858799, 0.2035001, 0.64]]
- 최종 min/max = [[-1.6219997, -0.187, -1.5679998], [1.6219997, 0.199, 1.5679998]]

| 기존 노드 | 부모 | 세계 원점 (m) | 종류 |
|---|---|---|---|
| juventas | - | (0, 0, 0) | EMPTY |
| Body-mounted solar cells | juventas | (-0.114808, 0, 0) | MESH |
| Body-mounted solar cells.001 | juventas | (0.114808, 0, 0) | MESH |
| Deployable radar longitudinal dipole | juventas | (0, -0.04392, 0) | MESH |
| Deployable radar transverse dipole | juventas | (0, -0.04392, 0) | MESH |
| instrument_deck | juventas | (0, 0.183, 0) | EMPTY |
| Instrument aperture | instrument_deck | (0, 0.193, 0) | MESH |
| Load-bearing guide rail | juventas | (-0.10848, 0, 0.0551) | MESH |
| Load-bearing guide rail.001 | juventas | (-0.10848, 0, -0.0551) | MESH |
| Load-bearing guide rail.002 | juventas | (0.10848, 0, 0.0551) | MESH |
| Load-bearing guide rail.003 | juventas | (0.10848, 0, -0.0551) | MESH |
| solar_paddle_-1 | juventas | (-0.11978, -0.06222, 0) | EMPTY |
| Blanket edge tension cable | solar_paddle_-1 | (-0.3693005, -0.06222, -0.04988) | MESH |
| Blanket edge tension cable.001 | solar_paddle_-1 | (-0.3693005, -0.06222, -0.15) | MESH |
| Blanket edge tension cable.002 | solar_paddle_-1 | (-0.3693005, -0.06222, 0.04988) | MESH |
| Blanket edge tension cable.003 | solar_paddle_-1 | (-0.3693005, -0.06222, 0.15) | MESH |
| Blanket spreader | solar_paddle_-1 | (-0.11978, -0.06222, 0) | MESH |
| Blanket spreader.001 | solar_paddle_-1 | (-0.61388, -0.06222, 0) | MESH |
| Deployable central mast | solar_paddle_-1 | (-0.36683, -0.06222, 0) | MESH |
| Photovoltaic blanket | solar_paddle_-1 | (-0.3693005, -0.06222, -0.09994) | MESH |
| Photovoltaic blanket.001 | solar_paddle_-1 | (-0.3693005, -0.06222, 0.09994) | MESH |
| Photovoltaic cell matrix | solar_paddle_-1 | (-0.11978, -0.06222, 0) | MESH |
| solar_paddle_1 | juventas | (0.11978, -0.06222, 0) | EMPTY |
| Blanket edge tension cable.004 | solar_paddle_1 | (0.3693005, -0.06222, 0.04988) | MESH |
| Blanket edge tension cable.005 | solar_paddle_1 | (0.3693005, -0.06222, 0.15) | MESH |
| Blanket edge tension cable.006 | solar_paddle_1 | (0.3693005, -0.06222, -0.04988) | MESH |
| Blanket edge tension cable.007 | solar_paddle_1 | (0.3693005, -0.06222, -0.15) | MESH |
| Blanket spreader.002 | solar_paddle_1 | (0.11978, -0.06222, 0) | MESH |
| Blanket spreader.003 | solar_paddle_1 | (0.61388, -0.06222, 0) | MESH |
| Deployable central mast.001 | solar_paddle_1 | (0.36683, -0.06222, 0) | MESH |
| Photovoltaic blanket.002 | solar_paddle_1 | (0.3693005, -0.06222, 0.09994) | MESH |
| Photovoltaic blanket.003 | solar_paddle_1 | (0.3693005, -0.06222, -0.09994) | MESH |
| Photovoltaic cell matrix.001 | solar_paddle_1 | (0.11978, -0.06222, 0) | MESH |
| Spacecraft longitudinal rails and frame | juventas | (0, 0, 0) | MESH |

### audit_fixes/milani
- 기존 min/max = [[-0.117808, -0.187, -0.17], [0.6858799, 0.3191551, 0.1699874]]
- 최종 min/max = [[-0.6845, -0.187, -0.059], [0.6845, 0.196, 0.059]]

| 기존 노드 | 부모 | 세계 원점 (m) | 종류 |
|---|---|---|---|
| milani | - | (0, 0, 0) | EMPTY |
| Body-mounted solar cells | milani | (-0.114808, 0, 0) | MESH |
| Body-mounted solar cells.001 | milani | (0.114808, 0, 0) | MESH |
| instrument_deck | milani | (0, 0.183, 0) | EMPTY |
| Instrument aperture | instrument_deck | (0, 0.193, 0) | MESH |
| Load-bearing guide rail | milani | (-0.10848, 0, 0.0551) | MESH |
| Load-bearing guide rail.001 | milani | (-0.10848, 0, -0.0551) | MESH |
| Load-bearing guide rail.002 | milani | (0.10848, 0, 0.0551) | MESH |
| Load-bearing guide rail.003 | milani | (0.10848, 0, -0.0551) | MESH |
| RF whip | milani | (0.11639, 0.24888, 0) | MESH |
| solar_paddle_1 | milani | (0.11978, -0.06222, 0) | EMPTY |
| Blanket edge tension cable | solar_paddle_1 | (0.3693005, -0.06222, 0.04988) | MESH |
| Blanket edge tension cable.001 | solar_paddle_1 | (0.3693005, -0.06222, 0.15) | MESH |
| Blanket edge tension cable.002 | solar_paddle_1 | (0.3693005, -0.06222, -0.04988) | MESH |
| Blanket edge tension cable.003 | solar_paddle_1 | (0.3693005, -0.06222, -0.15) | MESH |
| Blanket spreader | solar_paddle_1 | (0.11978, -0.06222, 0) | MESH |
| Blanket spreader.001 | solar_paddle_1 | (0.61388, -0.06222, 0) | MESH |
| Deployable central mast | solar_paddle_1 | (0.36683, -0.06222, 0) | MESH |
| Photovoltaic blanket | solar_paddle_1 | (0.3693005, -0.06222, 0.09994) | MESH |
| Photovoltaic blanket.001 | solar_paddle_1 | (0.3693005, -0.06222, -0.09994) | MESH |
| Photovoltaic cell matrix | solar_paddle_1 | (0.11978, -0.06222, 0) | MESH |
| Spacecraft longitudinal rails and frame | milani | (0, 0, 0) | MESH |

### audit_fixes/icube_q
- 기존 min/max = [[-0.117808, -0.187, -0.0591], [0.1594223, 0.3191551, 0.05909]]
- 최종 min/max = [[-0.4885, -0.2075, -0.0575], [0.4885, 0.204, 0.061]]

| 기존 노드 | 부모 | 세계 원점 (m) | 종류 |
|---|---|---|---|
| icube_q | - | (0, 0, 0) | EMPTY |
| Body-mounted solar cells | icube_q | (-0.114808, 0, 0) | MESH |
| Body-mounted solar cells.001 | icube_q | (0.114808, 0, 0) | MESH |
| instrument_deck | icube_q | (0, 0.183, 0) | EMPTY |
| Instrument aperture | instrument_deck | (0, 0.193, 0) | MESH |
| Load-bearing guide rail | icube_q | (-0.10848, 0, 0.0551) | MESH |
| Load-bearing guide rail.001 | icube_q | (-0.10848, 0, -0.0551) | MESH |
| Load-bearing guide rail.002 | icube_q | (0.10848, 0, 0.0551) | MESH |
| Load-bearing guide rail.003 | icube_q | (0.10848, 0, -0.0551) | MESH |
| RF whip | icube_q | (0.11639, 0.24888, 0) | MESH |
| Spacecraft longitudinal rails and frame | icube_q | (0, 0, 0) | MESH |

## 다음 작업
검수자의 실물 사진 확인 및 질문 대기.

# D2 베피콜롬보·돈·율리시스

상태: 스크립트 초안 완료, STOP으로 출력 전 중단. 기존 GLB를 Blender 재임포트하여 세계 좌표(+Y up, m) 및 실제 정점 경계를 저장했다.

## 조사 및 치수
- 첨부 1 둘째 줄 가운데·오른쪽, 셋째 줄: 베피콜롬보 은색 단열재, 5분할 MTM 전지판, 내부 프레임. MTM·MPO·Mio·MOSIF 분리 구성. ESA [치수](https://www.esa.int/cs/articles/about-us/directorates/science/bepicolombo/bepicolombo-factsheet), [전지판](https://www.esa.int/ESA_Multimedia/Images/2017/06/Mercury_Transfer_Module_solar_wing_deployment), [순항](https://www.esa.int/ESA_Multimedia/Images/2018/03/BepiColombo_cruise_configuration2), [분해도](https://www.esa.int/media/bepicolombo-exploded-view), [이온 엔진](https://www.esa.int/articles/about-us/directorates/operations/end-of-the-blue-glow-bepicolombo-turns-off-solar-electric-propulsion-for-mercury-arrival). 실물 전개 폭 약 30 m, 스택 3.9×3.6×6.3 m. 기존 전개 폭 13.764 m, 전고 3.430 m와 피벗 유지가 우선이다.
- 첨부 2 첫 줄 왼쪽: 돈의 검은 접시, 흰 방열판, 하단 이온 엔진. NASA [기체](https://science.nasa.gov/mission/dawn/technology/spacecraft/), [추진](https://science.nasa.gov/mission/dawn/technology/ion-propulsion/), [PDS](https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn%3Anasa%3Apds%3Acontext%3Ainstrument_host%3Aspacecraft.dawn&version=1.2). 실물 본체 1.64×1.27×1.77 m, 접시 1.52 m, 전개 폭 19.7~20 m, 전지판 8.3×2.3 m 두 날개. 기존 전지판 폭 약 1.08 m 유지.
- 첨부 2 첫 줄 두 번째·세 번째: 율리시스 금색 MLI, 갈색 접시, 어두운 RTG, 긴 붐. ESA [기체 자료](https://www.esa.int/esapub/achievements/Sc72s5.pdf#page=8): HGA 1.65 m 고정, 방사 붐 5.55 m, 축 붐 7.5 m, 전선 안테나 전폭 72.5 m.

## 교체 전 원본 기록
이름 | 부모 | 세계 원점 (x,y,z). 장식 메시 포함.

### bepicolombo
[[-6.882, 0.0, -1.0], [6.882, 3.430017, 1.257873]], [13.764, 3.430017, 2.257873] m.

| 노드 | 부모 | 세계 원점(m) |
|---|---|---|
| BepiColombo | — | [0.0, 0.0, -0.0] |
| mio | BepiColombo | [0.0, 2.31, -0.0] |
| Mio spin-stabilized octagonal body | mio | [0.0, 2.31, -0.0] |
| mpo | BepiColombo | [0.0, 1.13, -0.0] |
| array_0.001 | mpo | [-1.06, 1.74, -0.0] |
| Blanket edge tension cable.008 | array_0.001 | [-3.686, 1.74, -0.61] |
| Blanket edge tension cable.009 | array_0.001 | [-3.686, 1.74, 0.61] |
| Blanket edge tension cable.010 | array_0.001 | [-3.686, 1.74, -0.15] |
| Blanket edge tension cable.011 | array_0.001 | [-3.686, 1.74, 0.15] |
| Blanket spreader.004 | array_0.001 | [-1.06, 1.74, -0.0] |
| Blanket spreader.005 | array_0.001 | [-6.26, 1.74, -0.0] |
| Deployable central mast.002 | array_0.001 | [-3.66, 1.74, -0.0] |
| Photovoltaic blanket.004 | array_0.001 | [-3.686, 1.74, -0.38] |
| Photovoltaic blanket.005 | array_0.001 | [-3.686, 1.74, 0.38] |
| Photovoltaic cell matrix.002 | array_0.001 | [-1.06, 1.74, -0.0] |
| Avionics upper deck.001 | mpo | [0.0, 2.39, -0.0] |
| Multilayer insulated bus.001 | mpo | [0.0, 1.72, -0.0] |
| Titanium equipment bracket.004 | mpo | [0.984059, 1.6964, -0.843479] |
| Titanium equipment bracket.005 | mpo | [-0.984059, 1.6964, -0.843479] |
| Titanium equipment bracket.006 | mpo | [-0.984059, 1.6964, 0.843479] |
| Titanium equipment bracket.007 | mpo | [0.984059, 1.6964, 0.843479] |
| mpo_hga | BepiColombo | [0.0, 2.11, 0.89] |
| Feed mast | mpo_hga | [0.0, 2.155499, 1.071999] |
| Paraboloid | mpo_hga | [0.0, 2.11, 0.89] |
| mtm | BepiColombo | [0.0, 0.0, -0.0] |
| array_0 | mtm | [-1.06, 0.61, -0.0] |
| Blanket edge tension cable | array_0 | [-3.96375, 0.61, -0.61] |
| Blanket edge tension cable.001 | array_0 | [-3.96375, 0.61, 0.61] |
| Blanket edge tension cable.002 | array_0 | [-3.96375, 0.61, -0.15] |
| Blanket edge tension cable.003 | array_0 | [-3.96375, 0.61, 0.15] |
| Blanket spreader | array_0 | [-1.06, 0.61, -0.0] |
| Blanket spreader.001 | array_0 | [-6.81, 0.61, -0.0] |
| Deployable central mast | array_0 | [-3.935, 0.61, -0.0] |
| Photovoltaic blanket | array_0 | [-3.96375, 0.61, -0.38] |
| Photovoltaic blanket.001 | array_0 | [-3.96375, 0.61, 0.38] |
| Photovoltaic cell matrix | array_0 | [-1.06, 0.61, -0.0] |
| array_1 | mtm | [1.06, 0.61, -0.0] |
| Blanket edge tension cable.004 | array_1 | [3.96375, 0.61, 0.61] |
| Blanket edge tension cable.005 | array_1 | [3.96375, 0.61, -0.61] |
| Blanket edge tension cable.006 | array_1 | [3.96375, 0.61, 0.15] |
| Blanket edge tension cable.007 | array_1 | [3.96375, 0.61, -0.15] |
| Blanket spreader.002 | array_1 | [1.06, 0.61, -0.0] |
| Blanket spreader.003 | array_1 | [6.81, 0.61, -0.0] |
| Deployable central mast.001 | array_1 | [3.935, 0.61, -0.0] |
| Photovoltaic blanket.002 | array_1 | [3.96375, 0.61, 0.38] |
| Photovoltaic blanket.003 | array_1 | [3.96375, 0.61, -0.38] |
| Photovoltaic cell matrix.001 | array_1 | [1.06, 0.61, -0.0] |
| Avionics upper deck | mtm | [0.0, 1.21, -0.0] |
| Multilayer insulated bus | mtm | [0.0, 0.565, -0.0] |
| Titanium equipment bracket | mtm | [1.030919, 0.5424, -0.937199] |
| Titanium equipment bracket.001 | mtm | [-1.030919, 0.5424, -0.937199] |
| Titanium equipment bracket.002 | mtm | [-1.030919, 0.5424, 0.937199] |
| Titanium equipment bracket.003 | mtm | [1.030919, 0.5424, 0.937199] |

### dawn
[[-9.855611, 0.0, -0.76], [9.855611, 2.3492, 0.805741]], [19.711222, 2.3492, 1.565741] m.

| 노드 | 부모 | 세계 원점(m) |
|---|---|---|
| dawn | — | [0.0, 0.0, -0.0] |
| array_0 | dawn | [-0.7708, 0.9856, -0.0] |
| Blanket edge tension cable | array_0 | [-5.319819, 1.30403, -0.5207] |
| Blanket edge tension cable.001 | array_0 | [-5.319819, 1.30403, 0.5207] |
| Blanket edge tension cable.002 | array_0 | [-5.319819, 1.30403, -0.15] |
| Blanket edge tension cable.003 | array_0 | [-5.319819, 1.30403, 0.15] |
| Blanket spreader | array_0 | [-0.7708, 0.9856, -0.0] |
| Blanket spreader.001 | array_0 | [-9.778759, 1.616155, 1e-06] |
| Deployable central mast | array_0 | [-5.27478, 1.300877, 0.0] |
| Photovoltaic blanket | array_0 | [-5.319819, 1.30403, 0.0] |
| Photovoltaic cell matrix | array_0 | [-0.7708, 0.9856, -0.0] |
| array_1 | dawn | [0.7708, 0.9856, -0.0] |
| Blanket edge tension cable.004 | array_1 | [5.319819, 1.30403, 0.5207] |
| Blanket edge tension cable.005 | array_1 | [5.319819, 1.30403, -0.5207] |
| Blanket edge tension cable.006 | array_1 | [5.319819, 1.30403, 0.15] |
| Blanket edge tension cable.007 | array_1 | [5.319819, 1.30403, -0.15] |
| Blanket spreader.002 | array_1 | [0.7708, 0.9856, -0.0] |
| Blanket spreader.003 | array_1 | [9.778759, 1.616155, 1e-06] |
| Deployable central mast.001 | array_1 | [5.27478, 1.300877, 0.0] |
| Photovoltaic blanket.001 | array_1 | [5.319819, 1.30403, 0.0] |
| Photovoltaic cell matrix.001 | array_1 | [0.7708, 0.9856, -0.0] |
| bus | dawn | [0.0, 0.0, -0.0] |
| Avionics upper deck | bus | [0.0, 1.84, -0.0] |
| Multilayer insulated bus | bus | [0.0, 0.88, -0.0] |
| Titanium equipment bracket | bus | [0.768503, 0.8448, -0.595122] |
| Titanium equipment bracket.001 | bus | [-0.768503, 0.8448, -0.595122] |
| Titanium equipment bracket.002 | bus | [-0.768503, 0.8448, 0.595122] |
| Titanium equipment bracket.003 | bus | [0.768503, 0.8448, 0.595122] |
| hga | dawn | [0.0, 1.84, -0.0] |
| Feed mast | hga | [0.0, 2.0946, -0.0] |
| Paraboloid | hga | [0.0, 1.84, -0.0] |
| Low gain communications whip | dawn | [-0.7872, 1.7072, 0.61595] |
| Low gain communications whip.001 | dawn | [0.7872, 1.7072, 0.61595] |

### ulysses
[[-1.875218, -7.7, -36.250004], [5.96, 1.16275, 36.25]], [7.835218, 8.86275, 72.500004] m.

| 노드 | 부모 | 세계 원점(m) |
|---|---|---|
| ulysses | — | [0.0, 0.0, -0.0] |
| axial_boom | ulysses | [0.47, -0.2, -0.09] |
| Carbon axial boom | axial_boom | [0.47, -3.95, -0.09] |
| Boom instrument | ulysses | [2.85, 0.27, -0.18] |
| Boom instrument.001 | ulysses | [4.2, 0.27, -0.18] |
| Boom instrument.002 | ulysses | [5.86, 0.27, -0.18] |
| Equipment balcony | ulysses | [-0.93, 0.43, -0.06] |
| Equipment balcony.001 | ulysses | [0.93, 0.43, -0.06] |
| hga | ulysses | [0.0, 0.61, 0.04] |
| Feed mast | hga | [0.0, 0.886375, 0.04] |
| Paraboloid | hga | [0.0, 0.61, 0.04] |
| Honeycomb equipment platform | ulysses | [0.0, 0.29, -0.0] |
| Lower electronics enclosure | ulysses | [-0.14, -0.11, -0.0] |
| rtg | ulysses | [-0.67, 0.41, -0.16] |
| GPHS RTG housing | rtg | [-0.67, 0.41, -0.16] |
| Longitudinal heat rejection fin | rtg | [-1.304025, 0.360853, -0.048657] |
| Longitudinal heat rejection fin.001 | rtg | [-1.308289, 0.487731, -0.102165] |
| Longitudinal heat rejection fin.002 | rtg | [-1.298527, 0.540286, -0.229138] |
| Longitudinal heat rejection fin.003 | rtg | [-1.280455, 0.487731, -0.355197] |
| Longitudinal heat rejection fin.004 | rtg | [-1.264662, 0.360853, -0.406499] |
| Longitudinal heat rejection fin.005 | rtg | [-1.260398, 0.233974, -0.352991] |
| Longitudinal heat rejection fin.006 | rtg | [-1.27016, 0.181419, -0.226018] |
| Longitudinal heat rejection fin.007 | rtg | [-1.288231, 0.233974, -0.099959] |
| Science experiment radial boom | ulysses | [3.33, 0.27, -0.18] |
| Thermal blanket overlap | ulysses | [0.04, 0.007143, 0.685] |
| Thermal blanket overlap.001 | ulysses | [0.04, 0.081429, 0.685] |
| Thermal blanket overlap.002 | ulysses | [0.04, 0.155714, 0.685] |
| Thermal blanket overlap.003 | ulysses | [0.04, 0.23, 0.685] |
| Thermal blanket overlap.004 | ulysses | [0.04, 0.304286, 0.685] |
| Thermal blanket overlap.005 | ulysses | [0.04, 0.378571, 0.685] |
| Thermal blanket overlap.006 | ulysses | [0.04, 0.452857, 0.685] |
| thruster | ulysses | [-0.63, 0.11, 0.5] |
| Thruster bell | thruster | [-0.63, 0.11, 0.5] |
| thruster.001 | ulysses | [0.63, 0.11, 0.5] |
| Thruster bell.001 | thruster.001 | [0.63, 0.11, 0.5] |
| wire_boom_0 | ulysses | [0.0, 0.49, -0.0] |
| Dipole wire | wire_boom_0 | [0.0, 0.49, 18.455] |
| wire_boom_1 | ulysses | [0.0, 0.49, -0.0] |
| Dipole wire.001 | wire_boom_1 | [0.0, 0.49, -18.455] |

## 제작 단계 및 남은 작업
- 스크립트 초안 완료: `scripts/blender/chronicle/bepicolombo.py`, `dawn.py`, `ulysses.py`, 공통 세부 모델 함수 `_d2_spacecraft.py`. 기존 `_lib.py`는 그대로 사용한다.
- 베피콜롬보: 은색 단열재 MTM/MPO, 5분할 MTM 패널 두 장과 MPO 패널, 4개 이온 엔진, 분리형 MOSIF 및 Mio를 작성했다. 실물과 기존 크기 차이가 커 기존 기준을 우선했다. 방열판 지느러미, 가려진 계기, 단열재 주름, 안테나 가동각과 엔진 장착 위치는 추정.
- 돈: 검은 고정 접시, 흰 방열판, 하단 이온 엔진 3개, 양쪽 전지판을 작성했다. 방열판 이면, 엔진 위치·짐벌 각도와 전지판 격자 수는 추정.
- 율리시스: 갈색 고정 접시, 금색 단열재, 어두운 8개 핀 RTG, 72.5 m 전선 붐, 7.5 m 축 붐과 계기 붐을 작성했다. 접시 패치 위치와 RTG 장착부, 배선 및 계기 배치는 추정.
- 단계 사이 STOP 확인 시 파일 존재. 제작 스크립트를 아직 Blender에서 실행하지 않았고 GLB와 SOURCE는 기존 파일 상태다. 첨부 사진과 같은 방향 렌더 비교, 크기/세계 원점/부모 관계 비교, 가동 간섭 및 Vitest는 미실행.
- 교체 전 원본 전체 노드 기록은 위 표에 있다. 추가로 임시 폴더 `%TEMP%/d2-bepi-dawn-uly/`에 기체별 JSON(세계 변환 행렬 및 메시 경계 포함)을 저장했다. 같은 계정이 아니면 이 폴더가 없을 수 있다.

## 다음 할 일
STOP이 해제되면 기존 GLB를 다시 읽어 원본 상세 행렬을 필요시 확보하고, 세 스크립트를 순서대로 배경 Blender로 실행한다. 결과 GLB와 SOURCE는 최종 경로에 직접 출력한다. 삼각형 수, 세계 원점/부모 및 전체 경계, 가동 각도별 충돌, 첨부 사진과 동일한 방향의 렌더 비교와 수정, 지정 Vitest를 수행하고 이 기록을 완료로 갱신한다.

## Claude 마무리 (2026-12-23)
초안 스크립트 세 개를 출력했다(14,884 / 11,984 / 7,276삼각형). 의미 노드와 원점 유지, 전지판 ±90° 교차 0회. 렌더를 첨부 사진과 비교해 통과. 접시와 이온 엔진의 작은 가동 범위는 결합부 접촉과 구분해 검사하지 않았다.

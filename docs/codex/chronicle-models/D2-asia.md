# D2 아시아 탐사선

## 진행

- 조사 및 교체 전 실측 완료. `%TEMP%/chronicle-d2-asia/before.json`에 다섯 파일의 전체 노드 이름, 직계 부모, 세계 좌표 원점과 변환, 메시 전체 경계를 저장했다.
- 첨부 `handoff/photos/d2_dawn_uly.jpg` 하단 좌·우에서 다누리·찬드라얀 2호의 형상과 도색을 확인했다. `handoff/photos/d1_moon.jpg` 중단 가운데에서 위투 2호의 은빛 전개판, 어두운 하부, 마스트와 바퀴를 확인했다. 중단 오른쪽과 아래는 비크람 및 프라기안 자료도 포함한다.
- 다누리 KARI 본체 기준 1.82 × 2.14 × 2.29m, 전개도와 추진기 4+8 확인. [KARI](https://www.kari.re.kr/KOR/contents/67), [비행팀 논문 그림 1](https://www.nature.com/articles/s41598-025-95655-x)
- 아스트로샛 ISRO 1.96 × 1.75 × 1.30m, 양쪽 각 전지판 2장(1.4 × 1.8m), UVIT 쌍경통·LAXPC 3기·SXT·CZTI·SSM·평면 안테나 확인. [ISRO 제작 자료](https://www.isro.gov.in/ISRO_EN/AstroSat-Spacecraft.html), [발사 브로셔](https://www.isro.gov.in/media_isro/pdf/Publications/Brochures/publication%284%29.pdf), [ISRO 탑재체 도해](https://www.isro.gov.in/Astrosat_Spacecraft.html)
- 창어 1호 NSSDC 본체 2 × 1.72 × 2.2m, 당시 기사 본체 장변 2.22m 및 전개 폭 18m. CAST 전시 모형 및 NSSDC 자료를 참조한다. [NSSDC](https://vsso.nssdc.ac.cn/mobile/nssdc_zh/html/task/change1.html), [CAST](https://www.cast.cn/english/channel/2018), [당시 보도](https://news.ifeng.com/mainland/200710/1024_17_270253.shtml)
- 찬드라얀 2호 ISRO 궤도선 3.2 × 5.8 × 2.1m, 비크람 2.54 × 2 × 1.2m. [ISRO 브로셔](https://www.isro.gov.in/media_isro/pdf/GSLVMkIII_M1.pdf), [조립 사진](https://www.planetary.org/space-images/chandrayaan-2-integrated)
- 위투 2호 좌우 수평 전개판 2개, 립이 있는 바퀴 6개, 카메라 마스트 확인. NASA 자료 전고 약 1.5m. 홍콩 우주박물관의 1.5 × 1 × 1.1m는 초대 위투의 접힌 상태다. [NASA LROC](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/l/LROC_rovers_of_the_solar_system.pdf#page=11), [CNSA/CLEP 사진](https://www.planetary.org/space-images/yutu-2-rover-in-high-resolution)

다음 할 일은 기존 변환에 맞춰 제작 스크립트를 작성하는 것이다.

제작 스크립트 초안: scripts/blender/chronicle/d2_asia.py. 다음은 첫 GLB 출력과 검증이다.

첫 GLB 다섯 개와 SOURCE 출력 완료. 다음은 재임포트, 가동 간섭 검증과 4방향·사진 방향 렌더다.

첫 사진 대조 및 가동 검수 완료. 베어링과 가동 부품의 접합부 교차, 비크람 경사로 동선, 다누리·위투 2호 전지판 톤을 수정했다. 다음은 수정본 재검수다.

## 완료

제작 스크립트 `scripts/blender/chronicle/d2_asia.py`를 Blender 5.3.1 백그라운드에서 실행하면 다섯 GLB와 각 SOURCE를 최종 경로에 직접 쓴다. 스크립트 뒤에 `-- danuri`처럼 모델명을 붙이면 해당 모델만 출력한다.

| GLB 경로 | 구분 | 삼각형 | 바이트 | 임무 | 전후 전체 크기 X × Y × Z (m) |
|---|---|---:|---:|---|---|
| `library/south_korea/danuri.glb` | 교체 | 12,436 | 397,600 | 다누리 | 6.095 × 2.669 × 2.414 → 6.112 × 3.092 × 2.569 |
| `library/new_missions/astrosat.glb` | 교체 | 12,240 | 476,020 | 아스트로샛 | 11.134 × 2.510 × 2.022 → 9.622 × 2.510 × 2.126 |
| `library/new_missions/change_1.glb` | 교체 | 11,852 | 470,156 | 창어 1호 | 17.596 × 2.860 × 1.945 → 18.040 × 3.149 × 1.840 |
| `library/new_missions/chandrayaan_2.glb` | 교체 | 14,180 | 599,652 | 찬드라얀 2호 | 5.724 × 3.205 × 3.930 → 6.105 × 3.205 × 2.911 |
| `library/china/yutu_2.glb` | 교체 | 10,960 | 472,544 | 창어 4호 | 1.557 × 1.554 × 2.784 → 1.535 × 1.350 × 2.740 |

- 다섯 모델은 m 단위, +Y 위를 유지한다. 기체 루트 5개 모두 세계 원점 (0, 0, 0)이다. 다누리 전개 폭과 찬드라얀 2호 적층 높이는 기존 기준에 가깝다. 다누리는 접시 마스트, 창어 1호는 접시와 탑재체 구성을 보강하며 전고가 늘었다. 아스트로샛은 ISRO의 장당 1.4 × 1.8m인 2장씩과 추정 연결부를 적용해 폭을 줄였다. 창어 1호는 보도된 전개 폭 약 18m와 NSSDC의 본체 치수를 기준으로 제작했다. 위투 2호는 바퀴 접지면을 기존 Y=−0.209m에서 0m로 고쳤다.
- 다누리의 `bus` 원점은 (0, 0, 0), `array_0/1`은 (∓0.846, 1.2824, 0), `hga`는 (0, 2.370, 0)이다. 전지판은 추적 ±180°, 접시는 ±35°다. `kmag_boom`은 전개 상태다.
- 아스트로샛의 `bus`는 (0, 0, 0), `array_0/1`은 (∓0.9212, 1.0416, 0), `hga`는 (0, 1.940, 0), `instrument_deck`은 (0, 2.110, 0)이다. 전지판은 추적 ±180°다. `hga`는 ISRO 자료의 하부 고정 평면 안테나를 담는다.
- 창어 1호의 `bus`는 (0, 0, 0), `array_0/1`은 (∓0.94, 1.2376, 0), `hga`는 (0, 2.290, 0), `instrument_deck`은 (0, 2.460, 0)이다. 전지판은 추적 ±180°, 접시는 ±40°다.
- 최초 출력 당시 찬드라얀 2호의 `orbiter`는 (0, 0, 0), `array_0/1`은 (∓1.110, 0.820, 0), `hga`는 (0, 1.480, 0.970)이다. 전지판은 추적 ±180°, 접시는 ±20°다. `vikram_2`는 (0, 1.680, 0), `lander_avionics`는 (0, 2.340, 0), `rover_ramp`는 (0, 1.680, 0)이다. `leg_0…3` 세계 Y는 2.150m이고 XZ 피벗은 (+0.9078, 0), (0, −0.9078), (−0.9078, 0), (0, +0.9078) 순이다. 다리는 0° 전개·82° 접힘, `ramp_hinge`는 (0.470, 1.990, 0.826)에서 0° 폐쇄·114° 전개다. 경사로는 착륙선을 분리한 상태에서 연다. 발바닥은 적층 세계 Y=1.680m이며 기존 `#vikram_2` 추출 로직이 위치를 0으로 만들면 접지면은 Y=0m이다.
- 위투 2호 `array_0/1`은 (0, 0.620, ±0.550), 0° 전개·78° 접힘이다. 기존 `wheel_-1_0…2`와 `wheel_1_0…2` 원점은 X=−0.5796, 0, +0.5796, Y=−0.010, Z=+0.546과 −0.546이다. 실제 회전은 새 `wheel_hub_0_0…2`, `wheel_hub_1_0…2`에 적용한다. 세계 X·Z는 해당 바퀴 부모와 같고 Y=0.190m이다. 회전 범위 ±180°, 정지 상태의 여섯 접지점은 Y=0m이다. 현가장치는 평탄면 자세로 모델링했다.

### 검증

- 최종 GLB 5개를 재임포트했다. 기존 의미 노드 38개 전부 이름·직계 부모·세계 좌표 원점과 휴지 변환을 유지했다. 모델별 5, 6, 6, 12, 9개이며 세계 변환 행렬 성분의 최대 오차는 0.00000012 이하다. 아래에 교체 전 전체 노드를 기록했다.
- SOURCE의 로컬 축과 양 끝 각도를 사용해 약 2° 간격으로 2,938개 단일 관절 자세를 검사했다. 움직이는 메시와 고정 메시의 삼각형 BVH 교차 0건. 찬드라얀 2호 적층 기본 자세에서도 궤도선·비크람 교차 0건이다. 경사로는 분리한 비크람을 기준으로 검사했다.
- 정면·측면·상면·사선 및 사진 유사 시점을 렌더했다. 다누리·찬드라얀 2호·위투 2호는 첨부 이미지와 나란히 대조했다. 찬드라얀 2호 비교에서 GLB 궤도선 날개는 전개 상태이고, 비크람 경사로는 접힌 상태다. 아스트로샛과 창어 1호는 공식 설명·도해나 전시 모형의 형태를 따랐다. 최종 비교판과 실측 JSON은 `%TEMP%/chronicle-d2-asia/`의 `comparison.jpg` 및 모델별 파일에 있다.
- 같은 스크립트를 연속 두 번 실행해 다섯 GLB의 SHA-256이 파일별로 일치함을 확인했다. 지정 Vitest 두 파일 99개 통과.

### 추정 및 추가 자료

- 다누리. 전개판 폭·후면 보강재, 접시 지름·기울기·마스트 형상, 흰 방열판과 금색 단열재 경계, 밑면 추진기 배치는 추정했다. 달 궤도 구성의 기체 밑면·접시 뒷면 정사영 또는 고해상도 사진이 필요하다.
- 아스트로샛. 센서별 외장 색, UVIT·SXT의 높이와 개구, LAXPC 상면 리브, SSM의 고정 자세, 방열판 분할과 날개 지지대 길이는 추정했다. 청정실의 상면 사진과 하부 평면 안테나·날개 후면 사진이 필요하다.
- 창어 1호. 비행 기체의 단열재 경계, 전지 색과 분할, 접시 지름·지지대, 월면 관측 장비의 정확한 위치와 추진기 배치는 추정했다. 비행품의 달 관측면·반대면, 날개 접합부와 접시 전체를 보여 주는 사진이 필요하다. NSSDC 본체 가로 2.00m와 당시 보도 2.22m 가운데 NSSDC 기준을 택했다.
- 최초 출력 당시 찬드라얀 2호. 궤도선 안테나·계기·방열판 배치와 비크람 하부, 다리 연결부, 가동 범위는 추정했다. 기존 다리 피벗을 유지하면서 몸체 교차를 피하도록 경사로 경첩은 정면 중앙에서 오른쪽으로 옮겼다. 궤도선 날개 힌지·뒷면, 비크람 경사로와 다리의 분리 상태를 함께 보여 주는 공학 도면이 필요하다. ISRO 브로셔의 모듈 치수는 SOURCE에 적었고 GLB 적층 높이는 기존 3.205m에 맞췄다.
- 위투 2호. 마스트 높이와 관절, 허브·트레드 수, 현가 단면, 전지판 후면과 계기 외장은 추정했다. 차체 하부와 바퀴 안쪽의 주행 장치 사진, 마스트와 전지판 경첩 근접 사진이 필요하다.

다음 할 일은 검수자가 사진 대조와 조립 자세를 확인하는 것이다.

<details>
<summary>교체 전 전체 노드 기록</summary>

GLB의 축을 사용한 세계 좌표(m)이며, 이름과 직계 부모를 기록했다. 장식 노드의 교체 전 목록을 포함한다.


`danuri` / ?? XYZ: `[[-3.04765272, 3.04765272], [0.0, 2.66875648], [-1.07000005, 1.34395528]]`

```text
Danuri | ? | 0.0000000, 0.0000000, -0.0000000
array_0 | Danuri | -0.8460000, 1.2824000, -0.0000000
Blanket edge tension cable | array_0 | -1.9190247, 1.3575115, -0.8774000
Blanket edge tension cable.001 | array_0 | -1.9190247, 1.3575115, 0.8774002
Blanket edge tension cable.002 | array_0 | -1.9190247, 1.3575115, -0.1499999
Blanket edge tension cable.003 | array_0 | -1.9190247, 1.3575115, 0.1500001
Blanket spreader | array_0 | -0.8460000, 1.2824000, -0.0000000
Blanket spreader.001 | array_0 | -2.9708009, 1.4311355, 0.0000002
Deployable central mast | array_0 | -1.9084005, 1.3567678, 0.0000001
Photovoltaic blanket | array_0 | -1.9190245, 1.3575114, 0.0000001
Photovoltaic cell matrix | array_0 | -0.8460000, 1.2824000, -0.0000000
array_1 | Danuri | 0.8460000, 1.2824000, -0.0000000
Blanket edge tension cable.004 | array_1 | 1.9190247, 1.3575115, 0.8774002
Blanket edge tension cable.005 | array_1 | 1.9190247, 1.3575115, -0.8774000
Blanket edge tension cable.006 | array_1 | 1.9190247, 1.3575115, 0.1500001
Blanket edge tension cable.007 | array_1 | 1.9190247, 1.3575115, -0.1499999
Blanket spreader.002 | array_1 | 0.8460000, 1.2824000, -0.0000000
Blanket spreader.003 | array_1 | 2.9708009, 1.4311355, 0.0000002
Deployable central mast.001 | array_1 | 1.9084005, 1.3567678, 0.0000001
Photovoltaic blanket.001 | array_1 | 1.9190245, 1.3575114, 0.0000001
Photovoltaic cell matrix.001 | array_1 | 0.8460000, 1.2824000, -0.0000000
bus | Danuri | 0.0000000, 0.0000000, -0.0000000
Avionics upper deck | bus | 0.0000000, 2.3699999, -0.0000000
Multilayer insulated bus | bus | 0.0000000, 1.1450000, -0.0000000
Titanium equipment bracket | bus | 0.8434794, 1.0992000, -1.0028033
Titanium equipment bracket.001 | bus | -0.8434794, 1.0992000, -1.0028033
Titanium equipment bracket.002 | bus | -0.8434794, 1.0992000, 1.0028033
Titanium equipment bracket.003 | bus | 0.8434794, 1.0992000, 1.0028033
hga | Danuri | 0.0000000, 2.3699999, -0.0000000
Feed mast | hga | 0.0000000, 2.5006499, -0.0000000
Paraboloid | hga | 0.0000000, 2.3699999, -0.0000000
Low gain communications whip | Danuri | -0.8640000, 2.2213001, 1.0379000
Low gain communications whip.001 | Danuri | 0.8640000, 2.2213001, 1.0379000
```

`astrosat` / ?? XYZ: `[[-5.56687212, 5.56687212], [0.0, 2.50999999], [-0.89499998, 1.12728286]]`

```text
AstroSat | ? | 0.0000000, 0.0000000, -0.0000000
array_0 | AstroSat | -0.9212000, 1.0416000, -0.0000000
Blanket edge tension cable | array_0 | -3.2284546, 1.2031072, -0.7338999
Blanket edge tension cable.001 | array_0 | -3.2284546, 1.2031072, 0.7339003
Blanket edge tension cable.002 | array_0 | -3.2284546, 1.2031072, -0.1499998
Blanket edge tension cable.003 | array_0 | -3.2284546, 1.2031072, 0.1500002
Blanket spreader | array_0 | -0.9212000, 1.0416000, -0.0000000
Blanket spreader.001 | array_0 | -5.4900203, 1.3614163, 0.0000004
Deployable central mast | array_0 | -3.2056105, 1.2015082, 0.0000002
Photovoltaic blanket | array_0 | -3.2284546, 1.2031072, 0.0000002
Photovoltaic cell matrix | array_0 | -0.9212000, 1.0416000, -0.0000000
array_1 | AstroSat | 0.9212000, 1.0416000, -0.0000000
Blanket edge tension cable.004 | array_1 | 3.2284546, 1.2031072, 0.7339003
Blanket edge tension cable.005 | array_1 | 3.2284546, 1.2031072, -0.7338999
Blanket edge tension cable.006 | array_1 | 3.2284546, 1.2031072, 0.1500002
Blanket edge tension cable.007 | array_1 | 3.2284546, 1.2031072, -0.1499998
Blanket spreader.002 | array_1 | 0.9212000, 1.0416000, -0.0000000
Blanket spreader.003 | array_1 | 5.4900203, 1.3614163, 0.0000004
Deployable central mast.001 | array_1 | 3.2056105, 1.2015082, 0.0000002
Photovoltaic blanket.001 | array_1 | 3.2284546, 1.2031072, 0.0000002
Photovoltaic cell matrix.001 | array_1 | 0.9212000, 1.0416000, -0.0000000
bus | AstroSat | 0.0000000, 0.0000000, -0.0000000
Avionics upper deck | bus | 0.0000000, 1.9400001, -0.0000000
Multilayer insulated bus | bus | 0.0000000, 0.9300000, -0.0000000
Titanium equipment bracket | bus | 0.9184554, 0.8928000, -0.8387934
Titanium equipment bracket.001 | bus | -0.9184554, 0.8928000, -0.8387934
Titanium equipment bracket.002 | bus | -0.9184554, 0.8928000, 0.8387934
Titanium equipment bracket.003 | bus | 0.9184554, 0.8928000, 0.8387934
hga | AstroSat | 0.0000000, 1.9400001, -0.0000000
Feed mast | hga | 0.0000000, 2.0673001, -0.0000000
Paraboloid | hga | 0.0000000, 1.9400001, -0.0000000
instrument_deck | AstroSat | 0.0000000, 2.1099999, -0.0000000
Optical instrument | instrument_deck | 0.2400000, 2.3199999, -0.0000000
Optical instrument.001 | instrument_deck | 0.0000000, 2.3199999, -0.2400000
Optical instrument.002 | instrument_deck | -0.2400000, 2.3199999, -0.0000000
Optical instrument.003 | instrument_deck | 0.0000000, 2.3199999, 0.2400000
Low gain communications whip | AstroSat | -0.9408000, 1.8041999, 0.8681500
Low gain communications whip.001 | AstroSat | 0.9408000, 1.8041999, 0.8681500
Radiator network | AstroSat | 0.0000000, 0.9858000, 0.9150000
```

`change_1` / ?? XYZ: `[[-8.79781246, 8.79781246], [0.0, 2.86000013], [-0.86000001, 1.08451128]]`

```text
Change_1 | ? | 0.0000000, 0.0000000, -0.0000000
array_0 | Change_1 | -0.9400000, 1.2376000, -0.0000000
Blanket edge tension cable | array_0 | -4.8693852, 1.5126560, -0.7051997
Blanket edge tension cable.001 | array_0 | -4.8693852, 1.5126560, 0.7052004
Blanket edge tension cable.002 | array_0 | -4.8693852, 1.5126560, -0.1499997
Blanket edge tension cable.003 | array_0 | -4.8693852, 1.5126560, 0.1500004
Blanket spreader | array_0 | -0.9400000, 1.2376000, -0.0000000
Blanket spreader.001 | array_0 | -8.7209606, 1.7822653, 0.0000007
Deployable central mast | array_0 | -4.8304806, 1.5099326, 0.0000003
Photovoltaic blanket | array_0 | -4.8693852, 1.5126560, 0.0000003
Photovoltaic cell matrix | array_0 | -0.9400000, 1.2376000, -0.0000000
array_1 | Change_1 | 0.9400000, 1.2376000, -0.0000000
Blanket edge tension cable.004 | array_1 | 4.8693852, 1.5126560, 0.7052004
Blanket edge tension cable.005 | array_1 | 4.8693852, 1.5126560, -0.7051997
Blanket edge tension cable.006 | array_1 | 4.8693852, 1.5126560, 0.1500004
Blanket edge tension cable.007 | array_1 | 4.8693852, 1.5126560, -0.1499997
Blanket spreader.002 | array_1 | 0.9400000, 1.2376000, -0.0000000
Blanket spreader.003 | array_1 | 8.7209606, 1.7822653, 0.0000007
Deployable central mast.001 | array_1 | 4.8304806, 1.5099326, 0.0000003
Photovoltaic blanket.001 | array_1 | 4.8693852, 1.5126560, 0.0000003
Photovoltaic cell matrix.001 | array_1 | 0.9400000, 1.2376000, -0.0000000
bus | Change_1 | 0.0000000, 0.0000000, -0.0000000
Avionics upper deck | bus | 0.0000000, 2.2900000, -0.0000000
Multilayer insulated bus | bus | 0.0000000, 1.1050000, -0.0000000
Titanium equipment bracket | bus | 0.9371993, 1.0608000, -0.8059914
Titanium equipment bracket.001 | bus | -0.9371993, 1.0608000, -0.8059914
Titanium equipment bracket.002 | bus | -0.9371993, 1.0608000, 0.8059914
Titanium equipment bracket.003 | bus | 0.9371993, 1.0608000, 0.8059914
hga | Change_1 | 0.0000000, 2.2900000, -0.0000000
Feed mast | hga | 0.0000000, 2.4775999, -0.0000000
Paraboloid | hga | 0.0000000, 2.2900000, -0.0000000
instrument_deck | Change_1 | 0.0000000, 2.4600000, -0.0000000
Optical instrument | instrument_deck | 0.2400000, 2.6700001, -0.0000000
Optical instrument.001 | instrument_deck | 0.0000000, 2.6700001, -0.2400000
Optical instrument.002 | instrument_deck | -0.2400000, 2.6700001, -0.0000000
Optical instrument.003 | instrument_deck | 0.0000000, 2.6700001, 0.2400000
Low gain communications whip | Change_1 | -0.9600000, 2.1437001, 0.8342000
Low gain communications whip.001 | Change_1 | 0.9600000, 2.1437001, 0.8342000
Radiator network | Change_1 | 0.0000000, 1.1713000, 0.8800000
```

`chandrayaan_2` / ?? XYZ: `[[-2.86199999, 2.86199999], [0.0, 3.20496511], [-1.96500003, 1.96500003]]`

```text
Chandrayaan_2 | ? | 0.0000000, 0.0000000, -0.0000000
orbiter | Chandrayaan_2 | 0.0000000, 0.0000000, -0.0000000
array_0 | orbiter | -1.1100000, 0.8200000, -0.0000000
Blanket edge tension cable | array_0 | -1.9584000, 0.8200000, -0.6750000
Blanket edge tension cable.001 | array_0 | -1.9584000, 0.8200000, 0.6750000
Blanket edge tension cable.002 | array_0 | -1.9584000, 0.8200000, -0.1500000
Blanket edge tension cable.003 | array_0 | -1.9584000, 0.8200000, 0.1500000
Blanket spreader | array_0 | -1.1100000, 0.8200000, -0.0000000
Blanket spreader.001 | array_0 | -2.7900000, 0.8200000, -0.0000000
Deployable central mast | array_0 | -1.9500001, 0.8200000, -0.0000000
Photovoltaic blanket | array_0 | -1.9584000, 0.8200000, -0.0000000
Photovoltaic cell matrix | array_0 | -1.1100000, 0.8200000, -0.0000000
array_1 | orbiter | 1.1100000, 0.8200000, -0.0000000
Blanket edge tension cable.004 | array_1 | 1.9584000, 0.8200000, 0.6750000
Blanket edge tension cable.005 | array_1 | 1.9584000, 0.8200000, -0.6750000
Blanket edge tension cable.006 | array_1 | 1.9584000, 0.8200000, 0.1500000
Blanket edge tension cable.007 | array_1 | 1.9584000, 0.8200000, -0.1500000
Blanket spreader.002 | array_1 | 1.1100000, 0.8200000, -0.0000000
Blanket spreader.003 | array_1 | 2.7900000, 0.8200000, -0.0000000
Deployable central mast.001 | array_1 | 1.9500001, 0.8200000, -0.0000000
Photovoltaic blanket.001 | array_1 | 1.9584000, 0.8200000, -0.0000000
Photovoltaic cell matrix.001 | array_1 | 1.1100000, 0.8200000, -0.0000000
Avionics upper deck | orbiter | 0.0000000, 1.6300000, -0.0000000
hga | orbiter | 0.0000000, 1.4800000, 0.9700000
Feed mast | hga | 0.0000000, 1.5321966, 1.1149907
Paraboloid | hga | 0.0000000, 1.4800000, 0.9700000
Multilayer insulated bus | orbiter | 0.0000000, 0.7750000, -0.0000000
Titanium equipment bracket | orbiter | 1.0074893, 0.7440000, -0.9371993
Titanium equipment bracket.001 | orbiter | -1.0074893, 0.7440000, -0.9371993
Titanium equipment bracket.002 | orbiter | -1.0074893, 0.7440000, 0.9371993
Titanium equipment bracket.003 | orbiter | 1.0074893, 0.7440000, 0.9371993
vikram_2 | Chandrayaan_2 | 0.0000000, 1.6800000, -0.0000000
Body-mounted cells | vikram_2 | -0.7400000, 2.6599999, -0.0000000
Body-mounted cells.001 | vikram_2 | 0.7400000, 2.6599999, -0.0000000
Lander insulated descent body | vikram_2 | 0.0000000, 1.6800000, -0.0000000
lander_avionics | vikram_2 | 0.0000000, 2.3399999, -0.0000000
Avionics upper deck.001 | lander_avionics | 0.0000000, 3.1299999, -0.0000000
Multilayer insulated bus.001 | lander_avionics | 0.0000000, 2.6949999, -0.0000000
Titanium equipment bracket.004 | lander_avionics | 0.6700975, 2.6808000, -0.6794695
Titanium equipment bracket.005 | lander_avionics | -0.6700975, 2.6808000, -0.6794695
Titanium equipment bracket.006 | lander_avionics | -0.6700975, 2.6808000, 0.6794695
Titanium equipment bracket.007 | lander_avionics | 0.6700975, 2.6808000, 0.6794695
leg_0 | vikram_2 | 0.9078000, 2.1499999, -0.0000000
Foot pad | leg_0 | 1.7300000, 1.4599998, -0.0000000
Lander secondary strut | leg_0 | 1.1380160, 1.8417999, -0.0000000
Landing leg | leg_0 | 1.3189000, 1.8049998, -0.0000000
leg_1 | vikram_2 | 0.0000000, 2.1499999, -0.9078000
Foot pad.001 | leg_1 | 0.0000000, 1.4599998, -1.7300000
Lander secondary strut.001 | leg_1 | 0.0000000, 1.8417999, -1.1380160
Landing leg.001 | leg_1 | 0.0000000, 1.8049998, -1.3189000
leg_2 | vikram_2 | -0.9078000, 2.1499999, -0.0000000
Foot pad.002 | leg_2 | -1.7300000, 1.4599998, -0.0000000
Lander secondary strut.002 | leg_2 | -1.1380160, 1.8417999, -0.0000000
Landing leg.002 | leg_2 | -1.3189000, 1.8049998, -0.0000000
leg_3 | vikram_2 | 0.0000000, 2.1499999, 0.9078000
Foot pad.003 | leg_3 | 0.0000000, 1.4599998, 1.7300000
Lander secondary strut.003 | leg_3 | 0.0000000, 1.8417999, 1.1380160
Landing leg.003 | leg_3 | 0.0000000, 1.8049998, 1.3189000
rover_ramp | vikram_2 | 0.0000000, 1.6800000, -0.0000000
Rover ramp | rover_ramp | 0.0000000, 2.0500000, 0.9400000
```

`yutu_2` / ?? XYZ: `[[-0.77868003, 0.77868003], [-0.20908004, 1.34499574], [-1.3920002, 1.39200008]]`

```text
Yutu_2 | ? | 0.0000000, 0.0000000, -0.0000000
array_0 | Yutu_2 | 0.0000000, 0.6200000, 0.5500000
Blanket edge tension cable | array_0 | -0.3400000, 0.6199999, 0.9388499
Blanket edge tension cable.001 | array_0 | -0.1500000, 0.6199999, 0.9388499
Blanket edge tension cable.002 | array_0 | 0.3400000, 0.6199999, 0.9388499
Blanket edge tension cable.003 | array_0 | 0.1500000, 0.6199999, 0.9388499
Blanket spreader | array_0 | 0.0000000, 0.6200000, 0.5500000
Blanket spreader.001 | array_0 | 0.0000000, 0.6199998, 1.3200000
Deployable central mast | array_0 | 0.0000000, 0.6199999, 0.9349999
Photovoltaic blanket | array_0 | 0.0000000, 0.6199999, 0.9388499
Photovoltaic cell matrix | array_0 | 0.0000000, 0.6200000, 0.5500000
array_1 | Yutu_2 | 0.0000000, 0.6200000, -0.5500000
Blanket edge tension cable.004 | array_1 | 0.3400001, 0.6199999, -0.9388500
Blanket edge tension cable.005 | array_1 | 0.1500000, 0.6199999, -0.9388500
Blanket edge tension cable.006 | array_1 | -0.3400001, 0.6199999, -0.9388500
Blanket edge tension cable.007 | array_1 | -0.1500000, 0.6199999, -0.9388500
Blanket spreader.002 | array_1 | 0.0000000, 0.6200000, -0.5500000
Blanket spreader.003 | array_1 | -0.0000000, 0.6199999, -1.3200002
Deployable central mast.001 | array_1 | -0.0000000, 0.6199999, -0.9350001
Photovoltaic blanket.001 | array_1 | -0.0000000, 0.6199999, -0.9388500
Photovoltaic cell matrix.001 | array_1 | 0.0000000, 0.6200000, -0.5500000
Avionics upper deck | Yutu_2 | 0.0000000, 0.6900000, -0.0000000
Camera yoke | Yutu_2 | 0.0000000, 1.2600000, -0.3000000
Multilayer insulated bus | Yutu_2 | 0.0000000, 0.3050000, -0.0000000
Panoramic mast | Yutu_2 | 0.0000000, 0.9500000, -0.3000000
Titanium equipment bracket | Yutu_2 | 0.6794695, 0.2928000, -0.4873436
Titanium equipment bracket.001 | Yutu_2 | -0.6794695, 0.2928000, -0.4873436
Titanium equipment bracket.002 | Yutu_2 | -0.6794695, 0.2928000, 0.4873436
Titanium equipment bracket.003 | Yutu_2 | 0.6794695, 0.2928000, 0.4873436
wheel_-1_0 | Yutu_2 | -0.5796000, -0.0100000, 0.5460000
Lunar mesh wheel | wheel_-1_0 | -0.5796000, -0.0100000, 0.5460000
Wheel titanium hub | wheel_-1_0 | -0.5796000, -0.0100000, 0.4704000
wheel_-1_1 | Yutu_2 | 0.0000000, -0.0100000, 0.5460000
Lunar mesh wheel.001 | wheel_-1_1 | 0.0000000, -0.0100000, 0.5460000
Wheel titanium hub.001 | wheel_-1_1 | -0.0000000, -0.0100000, 0.4704000
wheel_-1_2 | Yutu_2 | 0.5796000, -0.0100000, 0.5460000
Lunar mesh wheel.002 | wheel_-1_2 | 0.5796000, -0.0100000, 0.5460000
Wheel titanium hub.002 | wheel_-1_2 | 0.5796000, -0.0100000, 0.4704000
wheel_1_0 | Yutu_2 | -0.5796000, -0.0100000, -0.5460000
Lunar mesh wheel.003 | wheel_1_0 | -0.5796000, -0.0100000, -0.5460000
Wheel titanium hub.003 | wheel_1_0 | -0.5796000, -0.0100000, -0.6216000
wheel_1_1 | Yutu_2 | 0.0000000, -0.0100000, -0.5460000
Lunar mesh wheel.004 | wheel_1_1 | 0.0000000, -0.0100000, -0.5460000
Wheel titanium hub.004 | wheel_1_1 | -0.0000000, -0.0100000, -0.6216000
wheel_1_2 | Yutu_2 | 0.5796000, -0.0100000, -0.5460000
Lunar mesh wheel.005 | wheel_1_2 | 0.5796000, -0.0100000, -0.5460000
Wheel titanium hub.005 | wheel_1_2 | 0.5796000, -0.0100000, -0.6216000
```

</details>

## 찬드라얀 2호 재검수

A의 축 위 다리는 기존 피벗 유지의 결과였고 중앙 다리를 피하려고 경사로를 옮겼다. B의 좌우 한 장씩은 기존 대칭 구성을 따랐던 추정이다. ISRO 가이드 그림 1.3과 7쪽의 단일 전지판 측 설명을 AIAA 자료의 전지판 두 장 설명과 함께 적용해 한쪽 2연판으로 보강한다. [ISRO 핸드북](https://new1.isro.gov.in/media_isro/pdf/science/hand_book_payloads_data_and_science.pdf#page=11), [AIAA IV절](https://epizodsspace.airbase.ru/bibl/inostr-yazyki/AIAA/2018/Chandrayaan-2.pdf#page=4)

`bakedMissionAssets.js`와 `bakedModelViews.js`는 `vikram_2`를 이름으로 분리하고 루트 위치를 0으로 둔다. 내부 다리·경사로 피벗을 하드코딩하지 않는다. `launchPayloadModels.js`의 축 고정 `foldLander`는 창어 4호와 찬드라얀 3호용이고 `payloadDeployment.js`의 배열 구동은 오리온용이다. 찬드라얀 2호에는 현재 이 원점 변경을 위한 앱 수정이 필요 없다.

### 수정 완료

- `chandrayaan_2.glb`와 SOURCE를 같은 경로에서 교체했다. 최종 GLB는 14,180삼각형, 599,652바이트이다. 재검수 직전 5.820 × 3.205 × 3.846m에서 6.105 × 3.205 × 2.911m로 바뀌었다. 이번 수정 전 GLB의 노드 63개 이름과 직계 부모가 모두 일치한다.
- 비크람 다리 피벗의 부모 기준 XZ는 (+0.7, −0.7), (−0.7, −0.7), (−0.7, +0.7), (+0.7, +0.7)m이고 Y는 0.47m이다. 0° 전개, 82° 접힘이다. 중앙 `ramp_hinge`는 부모 기준 (0, 0.31, 0.826)m, +X축 0° 닫힘, 111.79° 전개다. 분리 좌표에서 발바닥 4개는 Y=0m, 전개한 경사로 끝은 Y=0.000019m이다.
- 한쪽 날개는 `array_0`와 `array_1`이 맡으며 각각 `orbiter`의 자식이다. 피벗은 (−1.11, 0.82, 0) 및 (−2.91, 0.82, 0)m다. 현재 GLB는 전개 자세다. 추후 배열 회전을 적용하면 SOURCE의 두 로컬 축에 같은 각도를 적용한다. 공식 자료의 전지판 두 장 및 한쪽 배치를 반영했고, 장착 좌표와 판별 치수, 추적 가동범위는 모델링 추정이다.
- 재임포트하고 정면·측면·상면·사선과 중앙 경사로가 열린 비크람을 렌더했다. 약 2° 간격의 단일 가동 608자세, 전지판 동시 회전 181자세, 기본 적층 상태에서 삼각형 교차 0건이다. 경사로는 분리된 착륙선에서 검사했다. 지정 Vitest 99개 통과. 최종 렌더 비교판은 `%TEMP%/chronicle-d2-asia/comparison.jpg`에 있다.

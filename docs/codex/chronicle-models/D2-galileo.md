# D2 Galileo — 제작 완료, 검수 대기

## 조사 및 제작 근거

- 제공 사진의 상단 차광판, 검은 단열재, 펼친 시험 안테나와 검은 자력계 붐, 접힌 안테나의 금색 망과 검은 살대, 진입체 내부 은색 하강 모듈과 감속 모듈을 확인했다.
- [NASA 임무 설명](https://science.nasa.gov/mission/galileo/)에서 궤도선 높이 5.3 m(탐침 포함), 자력계 붐 11 m, 진입 탐침 지름 1.27 m 및 높이 0.91 m, 추진기 12×10 N 및 1×400 N을 확인했다.
- [JPL 안테나 설명](https://www.jpl.nasa.gov/news/galileo-unfurl-its-16-foot-antenna/)에서 완전 전개 안테나 4.8 m, 18개 흑연 에폭시 살대, 금도금 몰리브덴 망을 확인했다. [NASA 기술 보고](https://ntrs.nasa.gov/api/citations/19990078738/downloads/19990078738.pdf#page=7)의 3개 살대 고착과 [NASA 역사서 그림 7.2](https://www.nasa.gov/wp-content/uploads/2023/04/sp-4231.pdf#page=196)의 반대쪽 살대 35.3° 추정치를 반영했다.
- [NASA 우주선 부품 도면](https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/g/galileo-end_presskit.pdf#page=17)을 부품 배치의 보조 근거로 삼았다. 기존 모델의 축, 접속점 및 전체 크기를 유지했다. 실제 치수와 다른 기존 탐침 지름 1.42 m, 높이 0.75 m와 궤도선 모델 높이 5.06~5.12 m를 기록한다.

## 교체 전 원본 조사

GLB 재임포트의 세계 좌표(m, glTF XYZ)와 직계 부모. 장식 메시도 포함했다.


### galileo
- AABB min [-1.46,0.0,-1.670001], max [10.835,5.06,1.15], size [12.295,5.06,2.820001].

| 노드 | 부모 | 세계 원점 |
|---|---|---|
| `galileo` | `—` | [0.0,0.0,0.0] |
| `atmospheric_probe` | `galileo` | [0.0,0.92,-0.92] |
| `Entry probe aeroshell` | `atmospheric_probe` | [0.0,0.92,-0.92] |
| `failed_high_gain_antenna` | `galileo` | [0.0,2.04,0.0] |
| `Antenna rib extension` | `failed_high_gain_antenna` | [0.6981,3.92,0.0] |
| `Antenna rib extension.001` | `failed_high_gain_antenna` | [0.713529,3.937101,-0.259703] |
| `Antenna rib extension.002` | `failed_high_gain_antenna` | [0.253676,3.952139,-0.212859] |
| `Antenna rib extension.003` | `failed_high_gain_antenna` | [0.165575,3.963301,-0.286784] |
| `Antenna rib extension.004` | `failed_high_gain_antenna` | [0.057504,3.96924,-0.326119] |
| `Antenna rib extension.005` | `failed_high_gain_antenna` | [-0.151835,3.96924,-0.861097] |
| `Antenna rib extension.006` | `failed_high_gain_antenna` | [-0.426559,3.963301,-0.738822] |
| `Antenna rib extension.007` | `failed_high_gain_antenna` | [-0.622916,3.952139,-0.522689] |
| `Antenna rib extension.008` | `failed_high_gain_antenna` | [-0.713529,3.937101,-0.259703] |
| `Antenna rib extension.009` | `failed_high_gain_antenna` | [-0.6981,3.92,0.0] |
| `Antenna rib extension.010` | `failed_high_gain_antenna` | [-0.59847,3.902899,0.217825] |
| `Antenna rib extension.011` | `failed_high_gain_antenna` | [-0.446635,3.887861,0.374772] |
| `Antenna rib extension.012` | `failed_high_gain_antenna` | [-0.271541,3.876699,0.470322] |
| `Antenna rib extension.013` | `failed_high_gain_antenna` | [-0.090613,3.870759,0.513892] |
| `Antenna rib extension.014` | `failed_high_gain_antenna` | [0.090613,3.870759,0.513892] |
| `Antenna rib extension.015` | `failed_high_gain_antenna` | [0.271541,3.876699,0.470322] |
| `Antenna rib extension.016` | `failed_high_gain_antenna` | [0.446635,3.887861,0.374772] |
| `Antenna rib extension.017` | `failed_high_gain_antenna` | [0.59847,3.902899,0.217825] |
| `Central deployment mast` | `failed_high_gain_antenna` | [0.0,3.55,0.0] |
| `Partially deployed antenna rib` | `failed_high_gain_antenna` | [0.465,2.615,0.0] |
| `Partially deployed antenna rib.001` | `failed_high_gain_antenna` | [0.469096,2.615,-0.170737] |
| `Partially deployed antenna rib.002` | `failed_high_gain_antenna` | [0.199172,2.615,-0.167125] |
| `Partially deployed antenna rib.003` | `failed_high_gain_antenna` | [0.13,2.615,-0.225167] |
| `Partially deployed antenna rib.004` | `failed_high_gain_antenna` | [0.045149,2.615,-0.25605] |
| `Partially deployed antenna rib.005` | `failed_high_gain_antenna` | [-0.097847,2.615,-0.55492] |
| `Partially deployed antenna rib.006` | `failed_high_gain_antenna` | [-0.275801,2.615,-0.477702] |
| `Partially deployed antenna rib.007` | `failed_high_gain_antenna` | [-0.405451,2.615,-0.340214] |
| `Partially deployed antenna rib.008` | `failed_high_gain_antenna` | [-0.469096,2.615,-0.170737] |
| `Partially deployed antenna rib.009` | `failed_high_gain_antenna` | [-0.465,2.615,0.0] |
| `Partially deployed antenna rib.010` | `failed_high_gain_antenna` | [-0.404818,2.615,0.147342] |
| `Partially deployed antenna rib.011` | `failed_high_gain_antenna` | [-0.30697,2.615,0.257579] |
| `Partially deployed antenna rib.012` | `failed_high_gain_antenna` | [-0.189199,2.615,0.327702] |
| `Partially deployed antenna rib.013` | `failed_high_gain_antenna` | [-0.063645,2.615,0.360951] |
| `Partially deployed antenna rib.014` | `failed_high_gain_antenna` | [0.063645,2.615,0.360951] |
| `Partially deployed antenna rib.015` | `failed_high_gain_antenna` | [0.189199,2.615,0.327702] |
| `Partially deployed antenna rib.016` | `failed_high_gain_antenna` | [0.30697,2.615,0.257579] |
| `Partially deployed antenna rib.017` | `failed_high_gain_antenna` | [0.404818,2.615,0.147342] |
| `ius_interface` | `galileo` | [0.0,0.0,0.0] |
| `Magnetometer boom` | `galileo` | [5.775,1.52,0.37] |
| `Magnetometer head` | `galileo` | [6.6,1.52,0.37] |
| `Magnetometer head.001` | `galileo` | [10.75,1.52,0.37] |
| `probe_relay_antenna` | `galileo` | [-0.58,0.89,0.67] |
| `Feed mast` | `probe_relay_antenna` | [-0.61041,0.847426,0.82205] |
| `Paraboloid` | `probe_relay_antenna` | [-0.58,0.89,0.67] |
| `RTG exterior fins` | `galileo` | [-1.22,1.39,0.0] |
| `RTG exterior fins.001` | `galileo` | [1.22,1.39,0.0] |
| `RTG stowed support` | `galileo` | [-0.976,1.44,0.0] |
| `RTG stowed support.001` | `galileo` | [0.976,1.44,0.0] |
| `Spun spacecraft structure` | `galileo` | [0.0,0.0,0.0] |

### galileo_entry
- AABB min [-0.71,0.0,-0.71], max [0.71,0.750001,0.71], size [1.42,0.750001,1.42].

| 노드 | 부모 | 세계 원점 |
|---|---|---|
| `atmospheric_probe` | `—` | [0.0,0.0,0.0] |
| `Entry probe aeroshell` | `atmospheric_probe` | [0.0,0.0,0.0] |

### galileo_stowed
- AABB min [-1.46,0.0,-1.670001], max [1.460022,5.12,1.15], size [2.920022,5.12,2.820001].

| 노드 | 부모 | 세계 원점 |
|---|---|---|
| `galileo` | `—` | [0.0,0.0,0.0] |
| `atmospheric_probe` | `galileo` | [0.0,0.92,-0.92] |
| `Entry probe aeroshell` | `atmospheric_probe` | [0.0,0.92,-0.92] |
| `ius_interface` | `galileo` | [0.0,0.0,0.0] |
| `RTG exterior fins` | `galileo` | [-1.22,1.39,0.0] |
| `RTG exterior fins.001` | `galileo` | [1.22,1.39,0.0] |
| `RTG stowed support` | `galileo` | [-0.976,1.44,0.0] |
| `RTG stowed support.001` | `galileo` | [0.976,1.44,0.0] |
| `Spun spacecraft structure` | `galileo` | [0.0,0.0,0.0] |
| `Stowed high-gain antenna ribs` | `galileo` | [0.0,0.0,0.0] |

### galileo_tour
- AABB min [-1.46,0.0,-1.15], max [10.835,5.06,1.15], size [12.295,5.06,2.3].

| 노드 | 부모 | 세계 원점 |
|---|---|---|
| `galileo` | `—` | [0.0,0.0,0.0] |
| `failed_high_gain_antenna` | `galileo` | [0.0,2.04,0.0] |
| `Antenna rib extension` | `failed_high_gain_antenna` | [0.6981,3.92,0.0] |
| `Antenna rib extension.001` | `failed_high_gain_antenna` | [0.713529,3.937101,-0.259703] |
| `Antenna rib extension.002` | `failed_high_gain_antenna` | [0.253676,3.952139,-0.212859] |
| `Antenna rib extension.003` | `failed_high_gain_antenna` | [0.165575,3.963301,-0.286784] |
| `Antenna rib extension.004` | `failed_high_gain_antenna` | [0.057504,3.96924,-0.326119] |
| `Antenna rib extension.005` | `failed_high_gain_antenna` | [-0.151835,3.96924,-0.861097] |
| `Antenna rib extension.006` | `failed_high_gain_antenna` | [-0.426559,3.963301,-0.738822] |
| `Antenna rib extension.007` | `failed_high_gain_antenna` | [-0.622916,3.952139,-0.522689] |
| `Antenna rib extension.008` | `failed_high_gain_antenna` | [-0.713529,3.937101,-0.259703] |
| `Antenna rib extension.009` | `failed_high_gain_antenna` | [-0.6981,3.92,0.0] |
| `Antenna rib extension.010` | `failed_high_gain_antenna` | [-0.59847,3.902899,0.217825] |
| `Antenna rib extension.011` | `failed_high_gain_antenna` | [-0.446635,3.887861,0.374772] |
| `Antenna rib extension.012` | `failed_high_gain_antenna` | [-0.271541,3.876699,0.470322] |
| `Antenna rib extension.013` | `failed_high_gain_antenna` | [-0.090613,3.870759,0.513892] |
| `Antenna rib extension.014` | `failed_high_gain_antenna` | [0.090613,3.870759,0.513892] |
| `Antenna rib extension.015` | `failed_high_gain_antenna` | [0.271541,3.876699,0.470322] |
| `Antenna rib extension.016` | `failed_high_gain_antenna` | [0.446635,3.887861,0.374772] |
| `Antenna rib extension.017` | `failed_high_gain_antenna` | [0.59847,3.902899,0.217825] |
| `Central deployment mast` | `failed_high_gain_antenna` | [0.0,3.55,0.0] |
| `Partially deployed antenna rib` | `failed_high_gain_antenna` | [0.465,2.615,0.0] |
| `Partially deployed antenna rib.001` | `failed_high_gain_antenna` | [0.469096,2.615,-0.170737] |
| `Partially deployed antenna rib.002` | `failed_high_gain_antenna` | [0.199172,2.615,-0.167125] |
| `Partially deployed antenna rib.003` | `failed_high_gain_antenna` | [0.13,2.615,-0.225167] |
| `Partially deployed antenna rib.004` | `failed_high_gain_antenna` | [0.045149,2.615,-0.25605] |
| `Partially deployed antenna rib.005` | `failed_high_gain_antenna` | [-0.097847,2.615,-0.55492] |
| `Partially deployed antenna rib.006` | `failed_high_gain_antenna` | [-0.275801,2.615,-0.477702] |
| `Partially deployed antenna rib.007` | `failed_high_gain_antenna` | [-0.405451,2.615,-0.340214] |
| `Partially deployed antenna rib.008` | `failed_high_gain_antenna` | [-0.469096,2.615,-0.170737] |
| `Partially deployed antenna rib.009` | `failed_high_gain_antenna` | [-0.465,2.615,0.0] |
| `Partially deployed antenna rib.010` | `failed_high_gain_antenna` | [-0.404818,2.615,0.147342] |
| `Partially deployed antenna rib.011` | `failed_high_gain_antenna` | [-0.30697,2.615,0.257579] |
| `Partially deployed antenna rib.012` | `failed_high_gain_antenna` | [-0.189199,2.615,0.327702] |
| `Partially deployed antenna rib.013` | `failed_high_gain_antenna` | [-0.063645,2.615,0.360951] |
| `Partially deployed antenna rib.014` | `failed_high_gain_antenna` | [0.063645,2.615,0.360951] |
| `Partially deployed antenna rib.015` | `failed_high_gain_antenna` | [0.189199,2.615,0.327702] |
| `Partially deployed antenna rib.016` | `failed_high_gain_antenna` | [0.30697,2.615,0.257579] |
| `Partially deployed antenna rib.017` | `failed_high_gain_antenna` | [0.404818,2.615,0.147342] |
| `ius_interface` | `galileo` | [0.0,0.0,0.0] |
| `Magnetometer boom` | `galileo` | [5.775,1.52,0.37] |
| `Magnetometer head` | `galileo` | [6.6,1.52,0.37] |
| `Magnetometer head.001` | `galileo` | [10.75,1.52,0.37] |
| `probe_relay_antenna` | `galileo` | [-0.58,0.89,0.67] |
| `Feed mast` | `probe_relay_antenna` | [-0.61041,0.847426,0.82205] |
| `Paraboloid` | `probe_relay_antenna` | [-0.58,0.89,0.67] |
| `RTG exterior fins` | `galileo` | [-1.22,1.39,0.0] |
| `RTG exterior fins.001` | `galileo` | [1.22,1.39,0.0] |
| `RTG stowed support` | `galileo` | [-0.976,1.44,0.0] |
| `RTG stowed support.001` | `galileo` | [0.976,1.44,0.0] |
| `Spun spacecraft structure` | `galileo` | [0.0,0.0,0.0] |

## 제작과 결과

공용 `_lib.py`를 사용한 제작 스크립트 `scripts/blender/chronicle/galileo.py`를 실행해서 네 GLB와 SOURCE를 최종 경로에 직접 출력했다. `frontend/public/assets/models/chronicle/library/payloads/` 기준.

| 파일 | 구분 | 삼각형 | 바이트 | 임무 시점 | 교체 후 크기 XYZ(m) |
|---|---|---:|---:|---|---|
| `galileo.glb` | 교체 | 14,634 | 587,452 | 탐침 탑재, 안테나 부분 전개 | 12.295 × 5.06 × 2.82 |
| `galileo_tour.glb` | 교체 | 11,100 | 471,560 | 목성 궤도 순회, 탐침 분리 후 | 12.295 × 5.06 × 2.30 |
| `galileo_stowed.glb` | 교체 | 13,602 | 543,288 | 셔틀 발사·초기 순항, 안테나 접힘 | 2.92 × 5.12 × 2.82 |
| `galileo_entry.glb` | 교체 | 5,054 | 153,132 | 목성 대기 진입 | 1.42 × 0.75 × 1.42 |

- 기존 의미 노드(EMPTY) 각각 5·4·3·1개를 유지했다. 재임포트 비교에서 이름, 직계 부모, 세계 원점 불일치 0개. 모든 파일의 최소·최대 좌표와 크기는 교체 전과 0.00003 m 이내 일치했다. 기존 장식 메시들은 새 메시로 교체했다.
- 세 궤도선의 `galileo` 및 `ius_interface` 원점은 (0,0,0). `atmospheric_probe`는 탑재형에서 (0,0.92,-0.92), 독립 진입체에서 (0,0,0). `failed_high_gain_antenna`는 일반형·순회형에서 (0,2.04,0). `probe_relay_antenna`는 (-0.58,0.89,0.67), 기존 회전도 유지. `stowed_high_gain_antenna`는 발사형 (0,2.04,0). `rtg_0/1`은 (-1.22,1.39,0)/(1.22,1.39,0). 자력계 붐 `magnetometer_boom`의 기부는 (0.80,1.52,0.37).
- 독립 진입체의 새 `heatshield` 원점 (0,0,0), `backshell` (0,0.365,0), `descent_module` (0,0.22,0). 모두 `atmospheric_probe` 아래에 있다. 분리는 탐침 로컬 +Y(backshell), -Y(heatshield) 방향으로 각각 1 m; 탐침 탑재형은 궤도선 부모 -Z 방향으로 2 m 분리. HGA는 발사형·부분전개형 파일을 교환하며 회전 articulation 없음. SOURCE에 분리축과 거리를 명시했다.

## 검증

- 출력 후 네 파일 모두 Blender에서 GLB 재임포트했다. 첨부 사진과 정면·측면·사선 및 전경을 한 장으로 배치해 비교했다. 진입체는 덮개 제거 및 하강 모듈 상향 분리 렌더도 확인했다. 렌더 모음 `%TEMP%/galileo-review/comparison.jpg`.
- 첫 렌더 뒤 금속 망의 투과성, 차광판 곡률, 접힌 살대 윤곽, 붐 단열재 두께, 은색 감속 모듈 내부와 계기 종류를 보강했다. 최초 분리 검사에서 탐침 열차폐판과 동체 구역의 배관·방열판 간섭을 발견해 분리 통로를 비우고 접속부를 추가했다.
- 최종 BVH 삼각형 교차 검사: 독립 진입체 `heatshield`와 `backshell` 각각 0.025 m 간격 40개 이동 위치에서 다른 모듈과 교차 0회. 탑재형 두 파일 각각 0~2 m, 0.025 m 간격 81개 위치에서 궤도선과 탐침 교차 0회. 접시와 RTG, 자력계 붐은 고정 형상으로 제작했다.
- 지정 Vitest 두 파일 99개 통과. 삼각형 수 모두 5천~1만5천 범위. 각 SOURCE에 출처와 단순화 및 분리 정보를 작성했다.

## 추정 및 검수 요청

- 동체: 사진의 뒷면이 보이지 않아 spun/despun 구역의 세부 폭, 계기·루버·추진기·배관의 위치와 형상, 차광판 직경과 경사, 단열재 주름을 추정했다. 본체만의 여러 방향 근접 사진과 하부 추진부 사진이 필요하다.
- HGA: 부분 전개 상태 반대쪽 35.3°를 근사 전개각으로 사용했다. 고착 살대 세 개의 방위, 나머지 살대별 각도·곡률, 망의 접힘과 투과도 및 접힌 HGA 상단 차광판 크기는 추정이다. NASA 자료의 추정 상태를 적용했으며 궤도상 실제 촬영 사진은 없다. 지상 시험의 비대칭 부분 전개 사진이나 도면이 있으면 정밀도를 높일 수 있다.
- RTG 지지대 및 붐: 사진에서 RTG 정확한 위치와 방열 핀 높이를 확인할 수 없어 원본 배치를 따르고 8방향 핀과 지지부 치수는 추정했다. 실물 RTG 장착 방향과 양쪽 지지대, 자력계 붐 연결부가 보이는 사진이 필요하다. 붐 피복의 주름·센서 헤드 세부도 추정했다.
- 진입체: 사진의 내부 금속·검은 외장과 포트 색상은 반영했다. 흑갈색 외부 열차폐판, 후방 덮개 표면색, 외형의 곡률·깊이, 내부 감속 모듈·하강 계기 배치와 개수는 추정했다. 조립된 진입체의 정면·측면, 하강 모듈의 둘레·상면, 감속 모듈 내부 사진이 필요하다.

## 다음 할 일

네 파일 제작·재임포트·렌더 확인·분리 검사를 완료했다. Claude의 실물 사진 대조 검수를 기다린다.


# D2 Parker Solar Probe · Cassini-Huygens

상태 · 완료. 두 GLB 교체, 사진 대조 렌더, 의미 노드·크기·가동 간섭 비교 및 지정 테스트를 마쳤다.

- 첨부 사진의 파커 검은 방열판 뒷면, 어두운 방열기, 흰 지지 트러스, 은색 단열재 본체와 접시를 확인했다. 카시니는 4 m 흰 접시, 원통형 다층 본체, 계기, 엔진 두 개와 하위헌스 내부를 확인했다. 지상 엔진 붉은 덮개는 제거된 비행 상태로 만든다.
- [NASA Parker TPS](https://science.nasa.gov/mission/parker-solar-probe/), [NASA 전지판](https://science.nasa.gov/blogs/parker-solar-probe/2018/06/06/power-up-solar-arrays-installed-on-nasas-mission-to-touch-the-sun/), [FIELDS 논문](https://escholarship.org/content/qt7tw842bh/qt7tw842bh.pdf) — TPS 약 2.4 m, 두께 0.1143 m, 전기장 안테나 4개 각 2 m, 후방 붐 3.5 m, 센서 위치 1.9/2.72/3.08/3.5 m.
- [NASA Cassini 도착 자료](https://science.nasa.gov/wp-content/uploads/2023/09/cassini-arrival-1.pdf), [NASA 사양](https://science.nasa.gov/mission/cassini/quick-facts/), [NASA 탐사선](https://science.nasa.gov/mission/cassini/spacecraft/cassini-orbiter/) — 접시 4 m, 실물 전고 6.7 m, 하위헌스 2.7 m, MAG 붐 11 m, RPWS 3개 각 10 m, RTG 3기, 엔진 2기. 기존 카시니 높이는 5.03 m로 압축되어 있다. 기존 원점/앵커 및 접시 지름을 유지하고 누락된 전개 붐은 실제 길이로 추가하므로 전체 전개 경계는 달라진다.
- 교체 전 모든 노드의 이름, 부모, 세계 원점 및 실제 정점 경계는 `%TEMP%/d2_parker_cassini_before.json`에 저장했다. GLB XYZ 경계: 파커 (-1.359670,0,-1.21)~(1.359670,2.387392,1.21), 크기 2.719340×2.387392×2.42 m. 카시니 (-11.900465,0,-2)~(2.830042,5.03,2), 크기 14.730507×5.03×4 m.
- 의미 노드 세계 GLB XYZ (m): 파커 `parker` 원점, `bus` (0,0,0), `tps` (0,2.22,0), `array_0/1` (∓0.5546,1.148,0), 모두 parker 직계. 카시니 `cassini` 원점, `orbiter` (0,0,0), `huygens` (1.86,1.78,0) 모두 cassini 직계, `attach_chute` (2.82,1.78,0) huygens 직계, `hga` (0,3.69,0), `magnetometer_boom` (-0.92,2.4,0), `rtg_0` (1.13,0.42,0), `rtg_1/2` (-0.565,0.42,∓0.978609) orbiter 직계.

- 제작 스크립트 초안 작성 완료. 다음은 GLB 직접 출력과 재임포트 검증이다.
 - 첫 GLB 출력 성공. 파커 10,276 삼각형, 카시니 26,088에서 15,888로 감축 중. 다음은 재임포트 렌더 및 가동 간섭 검증, 카시니 추가 경량화.
## 완료 · 검증

| 경로 (chronicle 기준) | 상태 | 삼각형 | 파일 크기 | 임무 |
|---|---|---:|---:|---|
| `library/delta_iv_heavy/parker_solar_probe.glb` | 교체 완료 | 10,276 | 394,540 B | Parker (2018) |
| `library/cassini_huygens/cassini_huygens.glb` | 교체 완료 | 14,964 | 507,604 B | Cassini–Huygens (1997, 크루즈) |

- 재생성 스크립트는 `scripts/blender/chronicle/parker_solar_probe.py`, `cassini_huygens.py`다. 각 GLB의 SOURCE도 최종 경로에 직접 출력했다. 공용 _lib.py는 그대로 사용했다.
- Blender에서 최종 GLB 재임포트 성공. 기존 의미 노드 파커 5/5, 카시니 9/9의 이름·부모·세계 원점·방향을 비교하여 모두 일치(허용치 0.00001 m, 쿼터니언 부호 동치 포함). 파커 전 27개, 후 48개 노드. 카시니 전 46개, 후 45개 노드. 장식 메시를 재질별로 병합했다.
- GLB XYZ 전체 전개 경계: 파커 (-2.062714,-3.5,-2.062714)~(2.062714,2.3343,2.062714), 크기 4.125428×5.8343×4.125428 m. 카시니 (-12.02,-6.149953,-2.283366)~(10.040197,11.249954,2), 크기 22.060197×17.399907×4.283366 m. 파커 2.42 m급 TPS 및 기존 2.22 m TPS 피벗, 카시니 4 m HGA 및 기존 5.03 m 전고(엔진 바닥~접시 피드)를 스케일 기준으로 유지했다. 경계 증가의 원인은 실제 길이의 3.5 m 후방 붐·2 m 전기장 안테나 4개 및 RPWS 10 m 안테나 3개, 2.7 m 하위헌스다. 전개 상태를 발사 수납 경계와 동일하게 가정하면 안 된다.
- 파커 `array_0/1` 기존 피벗·회전 보존, 상대 각도 0° 전개~70° 접힘. SOURCE의 로컬 축 사용. `hga` 신규 피벗 GLB (0,0.65,0.64), Y축 ±35° 추정 추적. 최종 재임포트 삼각형 BVH를 1° 간격으로 순회하여 각각 71개 자세에서 타 메시와 교차 0건 확인했다. 전기장 안테나 4개와 자력계 붐은 전개된 독립 노드다.
- 카시니 HGA는 실물대로 고정, `huygens`는 기존 로컬 +Y로 분리한다(세계 +X). 분리 0/0.05/0.1/0.25/0.5/1/2/4 m에서 타 메시와 교차 0건. 기존 RTG 피벗은 유지하고 Huygens 쪽 RTG 1기의 외형을 접선 방향으로 옮겨 열차폐판 및 분리 경로를 확보했다. RTG 실제 위치는 추가 확인 필요.
- 비교 렌더: `%TEMP%/d2_pc_review/comparison.jpg`(첨부 사진과 비슷한 후면 아래쪽 시점, 측면, 상면, 전개 사선). 최종 이미지를 직접 확인했다. 초기 렌더에서 은색 MLI 주름이 약하고 카시니 엔진이 본체에 묻혀 보였으므로 주름 진폭을 조정하고 하부 장비 단을 올려 엔진 두 기를 노출했다. 메쉬 간섭 수정 이후 다시 GLB를 재임포트하여 렌더 및 BVH를 확인했다. Cassini 삼각형 15,000 이하로 감축.
- 지정 Vitest 2개 파일 99개 통과. PowerShell npx.ps1 실행 정책 때문에 npx.cmd로 실행했다.

## 추정 및 검수 요청

- 파커: TPS 외곽 모서리·뒷면 체결부, 방열기 4면의 윤곽·냉각 배관 및 지지 트러스, 은색 단열재 주름 배치, 옆 계기·배선 위치, 전지판 세그먼트·셀 배열과 접힘 범위, HGA 지지대 및 회전 범위, 전기장 안테나의 정확한 방위와 붐 센서 외장 형상은 추정이다. 실물 전지판 전개/수납 상태의 측면, TPS 뒷면과 네 방열기의 근접 사진, 본체 4면과 뒷 데크 사진이 필요하다.
- 카시니: 비행 상태 금색·검은 MLI의 부위별 분포와 주름, 장비 상단/하단의 세부 형상과 배치, 바깥으로 옮긴 RTG 0의 정확한 위치와 핀 개수, MAG 붐 세부·RPWS 안테나 방위 및 경사, 하위헌스 외장 열차폐판 및 뒷덮개 색·곡률·체결부는 추정이다. 첨부 내부 사진은 구조 참고로 썼으며 크루즈 상태에서 내부가 보이지 않도록 외장 셸로 덮었다. 비행 상태 전방향 도면/사진, 하부 추진계 덮개를 뗀 사진, 하위헌스 외장 사진이 필요하다. 실제 6.7 m 전고와 기존 5.03 m의 차이는 기존 원점과 고정 접시 피벗을 지키기 위해 남아 있다.
- 앱 담당 참고: 전개 모델은 붐까지 포함한 전체 경계로 스케일을 재계산하지 않아야 한다. 발사 수납 상태나 신규 안테나 전개 동작은 별도 구현이 필요하다.
- 다음 할 일: 검수자 사진 대조 및 앱 연동 확인. 이 요청의 두 GLB 교체 완료.

<details>
<summary>?? ? ?? ???????? ?? ??? (GLB XYZ m)</summary>

### library/delta_iv_heavy/parker_solar_probe.glb

| ?? | ?? | ?? ?? |
|---|---|---|
| `parker` | ? | (0.0, 0.0, -0.0) |
| `array_0` | parker | (-0.5546, 1.148, -0.0) |
| `Blanket edge tension cable` | array_0 | (-0.92235, 1.173742, -0.4838) |
| `Blanket edge tension cable.001` | array_0 | (-0.92235, 1.173742, -0.15) |
| `Blanket edge tension cable.002` | array_0 | (-0.92235, 1.173742, 0.4838) |
| `Blanket edge tension cable.003` | array_0 | (-0.92235, 1.173742, 0.15) |
| `Blanket spreader` | array_0 | (-0.5546, 1.148, -0.0) |
| `Blanket spreader.001` | array_0 | (-1.282818, 1.198975, 0.0) |
| `Deployable central mast` | array_0 | (-0.918709, 1.173488, 0.0) |
| `Photovoltaic blanket` | array_0 | (-0.92235, 1.173742, 0.0) |
| `Photovoltaic cell matrix` | array_0 | (-0.5546, 1.148, -0.0) |
| `array_1` | parker | (0.5546, 1.148, -0.0) |
| `Blanket edge tension cable.004` | array_1 | (0.92235, 1.173742, 0.4838) |
| `Blanket edge tension cable.005` | array_1 | (0.92235, 1.173742, 0.15) |
| `Blanket edge tension cable.006` | array_1 | (0.92235, 1.173742, -0.4838) |
| `Blanket edge tension cable.007` | array_1 | (0.92235, 1.173742, -0.15) |
| `Blanket spreader.002` | array_1 | (0.5546, 1.148, -0.0) |
| `Blanket spreader.003` | array_1 | (1.282818, 1.198975, 0.0) |
| `Deployable central mast.001` | array_1 | (0.918709, 1.173488, 0.0) |
| `Photovoltaic blanket.001` | array_1 | (0.92235, 1.173742, 0.0) |
| `Photovoltaic cell matrix.001` | array_1 | (0.5546, 1.148, -0.0) |
| `bus` | parker | (0.0, 0.0, -0.0) |
| `Faceted spacecraft body` | bus | (0.0, 0.0, -0.0) |
| `Low gain communications whip` | parker | (-0.5664, 1.9885, 0.5723) |
| `Low gain communications whip.001` | parker | (0.5664, 1.9885, 0.5723) |
| `tps` | parker | (0.0, 2.22, -0.0) |
| `Thermal protection shield` | tps | (0.0, 2.22, -0.0) |

### library/cassini_huygens/cassini_huygens.glb

| ?? | ?? | ?? ?? |
|---|---|---|
| `cassini` | ? | (0.0, 0.0, -0.0) |
| `huygens` | cassini | (1.86, 1.78, -0.0) |
| `attach_chute` | huygens | (2.82, 1.78, -0.0) |
| `Huygens entry aeroshell` | huygens | (1.86, 1.78, -0.0) |
| `orbiter` | cassini | (0.0, 0.0, -0.0) |
| `Avionics upper deck` | orbiter | (0.0, 3.68, -0.0) |
| `hga` | orbiter | (0.0, 3.69, -0.0) |
| `Feed mast` | hga | (0.0, 4.36, -0.0) |
| `Paraboloid` | hga | (0.0, 3.69, -0.0) |
| `magnetometer_boom` | orbiter | (-0.92, 2.4, -0.0) |
| `Extended magnetometer boom` | magnetometer_boom | (-6.41, 2.475, -0.0) |
| `Multilayer insulated bus` | orbiter | (0.0, 1.8, -0.0) |
| `rtg_0` | orbiter | (1.13, 0.42, -0.0) |
| `RTG canister` | rtg_0 | (1.13, 1.01, -0.0) |
| `RTG cooling fin` | rtg_0 | (1.419, 1.01, -0.0) |
| `RTG cooling fin.001` | rtg_0 | (1.334354, 1.01, -0.204354) |
| `RTG cooling fin.002` | rtg_0 | (1.13, 1.01, -0.289) |
| `RTG cooling fin.003` | rtg_0 | (0.925646, 1.01, -0.204354) |
| `RTG cooling fin.004` | rtg_0 | (0.841, 1.01, -0.0) |
| `RTG cooling fin.005` | rtg_0 | (0.925646, 1.01, 0.204354) |
| `RTG cooling fin.006` | rtg_0 | (1.13, 1.01, 0.289) |
| `RTG cooling fin.007` | rtg_0 | (1.334354, 1.01, 0.204354) |
| `rtg_1` | orbiter | (-0.565, 0.42, -0.978609) |
| `RTG canister.001` | rtg_1 | (-0.565, 1.01, -0.978609) |
| `RTG cooling fin.008` | rtg_1 | (-0.276, 1.01, -0.978609) |
| `RTG cooling fin.009` | rtg_1 | (-0.360646, 1.01, -1.182963) |
| `RTG cooling fin.010` | rtg_1 | (-0.565, 1.01, -1.267609) |
| `RTG cooling fin.011` | rtg_1 | (-0.769354, 1.01, -1.182963) |
| `RTG cooling fin.012` | rtg_1 | (-0.854, 1.01, -0.978609) |
| `RTG cooling fin.013` | rtg_1 | (-0.769354, 1.01, -0.774255) |
| `RTG cooling fin.014` | rtg_1 | (-0.565, 1.01, -0.689609) |
| `RTG cooling fin.015` | rtg_1 | (-0.360646, 1.01, -0.774255) |
| `rtg_2` | orbiter | (-0.565, 0.42, 0.978609) |
| `RTG canister.002` | rtg_2 | (-0.565, 1.01, 0.978609) |
| `RTG cooling fin.016` | rtg_2 | (-0.276, 1.01, 0.978609) |
| `RTG cooling fin.017` | rtg_2 | (-0.360646, 1.01, 0.774255) |
| `RTG cooling fin.018` | rtg_2 | (-0.565, 1.01, 0.689609) |
| `RTG cooling fin.019` | rtg_2 | (-0.769354, 1.01, 0.774255) |
| `RTG cooling fin.020` | rtg_2 | (-0.854, 1.01, 0.978609) |
| `RTG cooling fin.021` | rtg_2 | (-0.769354, 1.01, 1.182963) |
| `RTG cooling fin.022` | rtg_2 | (-0.565, 1.01, 1.267609) |
| `RTG cooling fin.023` | rtg_2 | (-0.360646, 1.01, 1.182963) |
| `Titanium equipment bracket` | orbiter | (0.843479, 1.728, -0.843479) |
| `Titanium equipment bracket.001` | orbiter | (-0.843479, 1.728, -0.843479) |
| `Titanium equipment bracket.002` | orbiter | (-0.843479, 1.728, 0.843479) |
| `Titanium equipment bracket.003` | orbiter | (0.843479, 1.728, 0.843479) |

</details>


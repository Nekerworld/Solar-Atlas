# G — Delta IV Heavy · Parker Solar Probe (2018)

## 조사 및 기존 파일 기록

상태 **조사 완료**. STOP 없음. 기존 GLB 전체 54개 노드의 이름·부모·로컬 원점을 덮어쓰기 전에 `L.nodes(path, names)`로 저장했다. 원본 전체 JSON은 시스템 임시 폴더 `chronicle-delta4h-review/old_nodes.json`에 있다. 아래 의미 노드 기록은 계정이 바뀌어도 이어받을 수 있다.

| 기존 노드 | 부모 | 기존 로컬 원점 (GLTF m) |
|---|---|---|
| Delta_IV_Heavy | 루트 | (0, 0, 0) |
| stage1 / stage2 / stage3 | Delta_IV_Heavy | (0, 0, 0) / (0, 40.700, 0) / (0, 54.400, 0) |
| booster_0 / booster_1 | Delta_IV_Heavy | (3.496643, 0, −3.496643) / (−3.496643, 0, 3.496643) |
| attach_booster_0 / attach_booster_1 | 각 booster_N | (0, 31.5, 0) |
| engine_booster_0 / engine_booster_1 | 각 booster_N | (0, −0.14, 0) |
| engine_s0_0 / engine_s1_0 / engine_s2_0 | 각각 stage1 / stage2 / stage3 | (0, 0, 0) / (0, −0.55, 0) / (0, −0.55, 0) |
| fairing_L / fairing_R | Delta_IV_Heavy | (0, 56.5, 0) |
| payload | Delta_IV_Heavy | (0, 56.71, 0) |

- 첨부 좌상 사진 원본 좌표에서 중앙 팁 y≈135px, 가려진 1단 하단 기준 y≈738px. 흰 꼬리 상단 y≈678, 흰 중간 띠 하단/상단 y≈468/428, 세 코어 상부 주황 끝 y≈373, 부스터 흰 팁 y≈319. 72m를 603px에 대응하면 차례로 Y≈7.2, 32.2/37.0, 43.6, 50.0m. 받침이 가리는 하단과 원근은 오차 요인이다. 좌하 사진과 상단 가운데 사진에서 흰 꼬리/띠, 주황 단열폼, 둥글게 올라가는 흰 부스터 앞머리, 검은 중앙 팁을 교차 확인했다.
- NASA의 파커 캡슐화 기록에서 62.7ft와 Star 48BV 확인. ULA 사용자 매뉴얼 §1.2·§6.2에서 이 길이의 5.131m 복합재 페어링은 두 쪽, 19.8m 금속형은 세 쪽임을 확인했다. 5m 단간부와 DCSS, RS-68A 3기 및 RL10B-2를 적용한다. [NASA 캡슐화](https://science.nasa.gov/blogs/parker-solar-probe/2018/07/31/parker-solar-probe-prepares-to-head-toward-launch-pad/) · [ULA Parker 발사](https://www.ulalaunch.com/missions/archived-launched/delta-iv-parker-solar-probe) · [ULA 매뉴얼](https://www.ulalaunch.com/docs/default-source/rockets/delta-iv-user%27s-guide.pdf#page=189) · [NASA 발사대 사진](https://www.nasa.gov/image-article/ula-delta-iv-heavy-rocket-with-parker-solar-probe/).
- 기존 발사대의 세 받침과 부스터 방향 유지. 기존 파커 GLB는 비행용 전개 형상이며 앱과 같은 발사 자세로 접어 끼움새를 확인할 예정이다.

다음 할 일은 제작 스크립트를 작성하고 GLB를 교체한 뒤 노드·조립·렌더·Vitest를 검증하는 것이다.


## 제작 초안

`scripts/blender/chronicle/delta_iv_heavy.py`를 작성했다. 사진의 경계를 Y 7.11 / 32.20 / 36.98 / 43.62m에 두고 부스터 팁은 50.15m로 정했다. 1·2단 분리면은 Y 46.65m, 페어링 시트는 Y 52.902m, 파커 장착점은 Y 58.925m로 정했다. 페어링은 안벽과 분리면 끝단을 닫은 셸 두 장이다. 부스터끼리의 기존 중심 간격을 유지하기 위해 마주보는 면을 최대 33mm 평탄화했다. 발사대와 탐사선 파일은 검수 입력이다.

다음 할 일은 Blender를 실행하고 재임포트한 GLB로 검수하는 것이다.

## 첫 GLB

첫 내보내기는 성공했다. 41,962삼각형으로 상한을 넘었으므로 원형 셸 분할을 112에서 96으로 줄여 다시 내보낸다. 마감 검수는 예산 이내 파일에서 진행한다.
96분할로 재출력했다. 38,490삼각형, 981,220바이트. 다음은 재임포트 후 노드·발사대·수납·렌더 확인이다.

## 1차 재임포트와 렌더 확인

의미 노드 16개 모두 이름·부모 일치, 11개 로컬 원점 일치. 실측 범위 Y −0.14~72m. 파커 GLB를 앱 발사 자세로 접고 배치한 결과 최대 반경 1.614m, Y 58.925~61.333m이며 안벽과 교차하지 않았다. 1·2·3단·부스터 분리와 페어링 열림 경로에서 본체 침범이 없다. 닫힘 포즈에서 시트 접촉과 팁 접촉 검출. 지정 Vitest 132개 통과. 비교 렌더로 앞머리 윤곽과 띠 높이를 확인했다.

받침은 0쌍, 팔 철수 뒤 상승 0.2~90m는 0쌍. 연결 상태 상부 팔, 기존 각도로 움직이는 하부·중간 팔, 정비탑 이동 일부 구간은 새 외형과 교차했다. 다음 할 일은 발사대 변경 없이 간섭 지점을 분리하고 이동량을 산출한 뒤 최종 기록하는 것이다.

## 완료 및 연결

- 교체 `frontend/public/assets/models/chronicle/library/delta_iv_heavy/delta_iv_heavy.glb` (38,490삼각형, 981,220바이트) 및 `delta_iv_heavy.SOURCE.json`. 재제작은 Blender 5.3.1에서 `-b --factory-startup --python-exit-code 3 --python scripts/blender/chronicle/delta_iv_heavy.py`. 앱은 `attach_vehicle`에 원점 그대로 붙인다. Y=0은 1단 기준면, 꼭대기는 72m, 세 노즐 끝은 −0.14m다.
- 변경한 로컬 원점 5개. `stage2` (0, 46.650, 0)은 전폭 단간부와 DCSS의 분리면으로 이동했다. `engine_s1_0` (0, −3.160, 0)은 분리면 아래 RL10B-2 노즐 끝에 맞췄다(세계 Y 43.490m). `fairing_L/R` (±2.5655, 52.902, 0)은 각 셸의 바깥쪽 하단이다. `payload` (0, 58.925, 0)은 Star 48BV 위 탐사선 받침 상면으로 옮겼다. 부모는 모두 그대로다. `stage3`의 기존 Y 54.400과 `engine_s2_0`의 로컬 Y −0.55도 유지했다. 전체 전후 JSON은 임시 폴더 `node_comparison.json`에 있다.
- `fairing_L/R`은 초기 닫힘 0°, 각각 GLTF −Z/+Z축으로 71.62°까지 열린다. 페어링 투기 뒤에도 Star 48BV와 파커는 임무 순서대로 따로 분리한다. 앱이 기존 파커 GLB의 전개 붐과 FIELDS 안테나를 생략하고 두 어레이를 접은 상태로 빈 `payload`에 배치하는 조건으로 끼움새를 검증했다. 닫힌 페어링은 시트 및 두 팁에서 맞닿고, 앱의 열림 운동을 0.1초 간격으로 검사했을 때 수납부와 본체에 교차가 없었다.
- 기존 발사대 기본 포즈에서 받침·고정탑 본체·정비탑과 교차 0쌍. 연결된 `service_arm_2_equipment`만 `fairing_L_white_paint`와 12개 삼각형 쌍이 교차했다. 상부 팔은 +X 0.05m 이동 시 연결 포즈가 해소되며, 전체 −90° 철수 검증에는 `service_arm_2` +X 0.10m를 사용했다. `service_arm_0/1`은 기본 +Y축 기준 −각도 철수 중 양의 X를 가진 부스터 쪽을 스친다. 기존 −90° 방향을 쓸 경우 각각 +X 2.70/1.70m 이동한 상태의 1° 간격 검사에서 0쌍이었다. 연결 포즈에 이 두 이동량은 필요 없다. 철수 뒤 0.2~90m 상승 검사 0쌍.
- 정비탑은 +X로 73~84m 이동하는 일부 구간에서 상부 전면 패널이 새 부스터 노즈와 교차한다. `mst_off_white_panels`의 해당 개구 양쪽 안쪽 모서리(이음부 포함)를 GLTF ±Z 방향으로 각각 1.00m 넓혀 폭 10→12m로 만든 임시 시험용 변형에서, 0~91.44m 이동을 0.5m 간격과 종점에서 검사해 0쌍을 확인했다. 저장소의 발사대 파일은 이 시험에 사용한 변경을 적용하지 않았다.
- 비교 렌더는 `%TEMP%/chronicle-delta4h-review/comparison.jpg`. 정면과 사선 조립 사진 대조 외에 측면·상면·노즐·페어링 열림·단 분리를 확인했다. 지정 Vitest 2파일 132개 통과. 앱 브라우저 재생은 실행하지 않았다.
- **부위별 추정** — 받침에 가린 흰 엔진부의 정확한 도색 경계와 엔진 내부 덮개, 뒤쪽 배관 덮개와 점검 패널의 방위, 코어 연결 지지대 세부와 노즐 내부 형상, DCSS 내부·Star 48BV 장착대·탑재체 장착 높이, 페어링 안감의 팁 형상과 문자 간격. 단열폼의 세부 표면과 임무·기관 로고는 생략했다.

다음 할 일은 코드 담당자가 위 간섭값을 반영해 발사대 팔·정비탑의 가동을 연결하는 것이다. 이번 로켓 교체 작업은 완료했다.


# D4 일본 발사대

상태 **완료**. 두 GLB와 같은 이름의 SOURCE를 최종 경로에 직접 썼다. 제작 스크립트는 `scripts/blender/chronicle/tanegashima_yoshinobu.py`, `scripts/blender/chronicle/uchinoura_m.py`다. 우치노우라는 `ela1-m3s2.py`의 테라스 단면과 층별 정비탑 구성을 M-V 크기로 조정했고, 블록·난간·사면·원형 궤도 함수는 직접 불러왔다.

| `library/japan/` 경로 | 작업 | 삼각형 | 바이트 | 임무 |
|---|---|---:|---:|---|
| `tanegashima_yoshinobu.glb` | 교체 | 7,904 | 423,784 | 하야부사2, 가구야, 이카로스, 아카쓰키, HOPE, SLIM, 칼리파샛 |
| `uchinoura_m.glb` | 교체 | 7,276 | 393,092 | 하야부사 |

## 치수와 출처

- 교체 직전 전체 노드 이름, 부모, glTF 세계 원점과 메시 경계는 시스템 임시 폴더 `solar-d4-japan/*.before.json`에 저장했다. 요시노부는 121개 노드, 경계 −27.5/−8.7/−32.45 ~ 27.5004/66.0572/32.45 m. 우치노우라는 69개 노드, 경계 −15/−8.7/−28 ~ 15/31.0568/28 m. 두 `attach_vehicle`은 (0, 0, 0) m.
- 요시노부는 [제공 사진](handoff/photos/d4_jp_cn_ela2.jpg) 첫 줄 왼쪽 두 장과 [JAXA 시설 가이드 11–12쪽](https://global.jaxa.jp/countdown/f11/presskit/tnsc_guide_e.pdf#page=14)을 확인했다. LP2 낙뢰탑 74.5 m, ML1 65.5 × 22 × 21 m, H형 엄빌리컬 마스트를 기준으로 삼는다.
- 우치노우라는 [제공 사진](handoff/photos/d4_a5_slc41_misc.jpg) 셋째 줄 오른쪽의 연초록 골판 외피, 붉은 골조, 창 격자와 열린 측면을 확인했다. [ISAS M-V-5 기록](https://www.isas.jaxa.jp/j/japan_s_history/chapter09/06/03.shtml), [JAXA 발사 사진](https://edu.jaxa.jp/contents/other/spaceinf/hayabusa/photo/satellite03.html), [JAXA M 로켓 조립실 건축 기록](https://stage.tksc.jaxa.jp/shisetsu/business/uchinoura/M_rocket/)도 참조했다. 사진의 작은 녹색 구조는 기존 이동 셸터 노드에 대응시켰다. 건물의 공식 명칭과 치수는 확인이 필요하다.

## 기존 의미 노드 비교

| 모델 | 노드 | 직계 부모 | 전후 glTF 세계 원점 (m) |
|---|---|---|---|
| 요시노부 | `Tanegashima_Yoshinobu` | 루트 | (0, 0, 0) |
| 요시노부 | `attach_vehicle` | `Tanegashima_Yoshinobu` | (0, 0, 0) |
| 요시노부 | `tower` | `Tanegashima_Yoshinobu` | (12, 0, −2) |
| 요시노부 | `crew_access_arm` | `tower` | (9.4, 42.900002, −2) |
| 우치노우라 | `Uchinoura_M` | 루트 | (0, 0, 0) |
| 우치노우라 | `attach_vehicle` | `Uchinoura_M` | (0, 0, 0) |
| 우치노우라 | `tower` | `Uchinoura_M` | (12, 0, −2) |
| 우치노우라 | `crew_access_arm` | `tower` | (9.4, 20.15, −2) |
| 우치노우라 | `launch_rail` | `Uchinoura_M` | (−3.4, 0, 0) |
| 우치노우라 | `Rolling launcher shelter` | `Uchinoura_M` | (−11, 0, −5) |

- 두 GLB 모두 지면 Y = **−8.7 m**. 마당 상면 Y는 요시노부 −5.9 m, 우치노우라 −4.8 m. 최종 외곽 X × Y × Z는 요시노부 55.0000 × 74.7572 × 64.9000 m(기존 55.0004 × 74.7572 × 64.9000 m), 우치노우라 30.0000 × 39.7568 × 56.0000 m(기존과 동일)다.
- 두 `crew_access_arm`은 기존 피벗을 보존한 빈 노드다. 요시노부는 발사 자세에 고정했다. 우치노우라의 가이드 레일은 세운 자세다. 셸터 기본값은 0 m이며 선택 이동은 glTF +Z로 0~6 m다. glTF의 기존 이름을 유지했고 Three.js에서는 `Rolling_launcher_shelter`로 읽힌다. 가시성 변경은 필요 없다.

## 렌더와 간섭

- Blender 5.3.1에서 최종 GLB를 재임포트했다. 의미 노드 10개의 이름과 부모가 일치했고, 세계 원점 변화는 0.00001 m 이내였다. H-IIA 202·2022와 M-V를 기준점 및 Y +0.1, +1, +3, +10, +25, +45, +70 m에서 검사해 메시 교차가 없었다. 셸터는 0.1 m 간격으로 61개 위치를 검사했다. 주행 레일과 차륜의 접촉을 허용했고 로켓, 발사 레일, 고정 정비탑 및 나머지 마당 메시와 교차가 없었다.
- 정면·측면·상면·사선 렌더와 제공 사진에 대응하는 근사 시점 렌더를 나란히 확인했다. 마스트 높이 차, 격자탑 도색 띠, 창 크기, 개구부 내부 골조, 우치노우라 레일 및 발사 지지대 받침을 보정했다. 대조 이미지와 전후 기록은 `%TEMP%/solar-d4-japan/`에 있다. `comparison.jpg` 왼쪽에 제공 사진과 렌더, 오른쪽에 4방향 검사가 있다. 지정 Vitest 2개 파일 99개 통과.

## 추정 및 재검수

- 요시노부 **추정**. 낙뢰탑 간격·가새·도색 띠 경계, 작은 마스트 높이와 배관 경로, 갑판 하부와 화염 배출로 단면, 부지 방위. 정밀 검수에는 발사대 상공 사진과 발사대 바로 아래에서 본 마스트·갑판 사진이 필요하다. JAXA 수치는 LP2·ML1 기준이며 공용 에셋에 적용했다.
- 우치노우라 **추정**. 사진 속 녹색 구조를 기존 셸터로 대응시킨 것, 셸터 깊이·뒤쪽 외피·창 격자·이동 거리, 고정탑 층수·후면·도색, 가이드와 화염로 세부. 정밀 검수에는 2003년 M-V-5 발사 직전의 개구부 쪽 전경과 셸터 뒷면 및 주행 궤도 사진이 필요하다.
- 다음 할 일은 이 기록과 대조 이미지로 검수하는 것이다.

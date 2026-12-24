# D4 LC-39B 셔틀 · LC-39A STS-1

**완료.** 두 GLB와 각각의 `.SOURCE.json`을 기존 경로에 교체했다. Blender 5.3.1에서 `scripts/blender/chronicle/lc39b-shuttle.py`를 백그라운드 실행하면 두 모델을 다시 내보낸다. `lc39a_sts1.py`는 39A만 생성한다. 지면과 MLP에 새턴 IB 발사대의 트렌치 라이너, 편향판, 분할 상판, 페데스털 및 외벽 공법을 재사용했다.

| 모델 | 작업 | 삼각형 | 파일 크기 | 임무 |
|---|---|---:|---:|---|
| `ground/lc39b-shuttle.glb` | 교체 | 14,672 | 778,328 B | 공용 셔틀 발사 장면 |
| `library/audit_fixes/lc39a_sts1.glb` | 교체 | 14,544 | 771,456 B | STS-1 |

## 노드와 연결 기준

| 기존 의미 노드 | 부모 | GLB 세계 원점 X, Y, Z (m) |
|---|---|---|
| `LC39A_STS1` | 루트, STS-1에만 있음 | 0, 0, 0 |
| `LC39B` | 39B 루트 / STS-1의 `LC39A_STS1` | 0, 0, 0 |
| `attach_vehicle`, `mlp` | `LC39B` | 0, 0, 0 |
| `fss` | `LC39B` | 19.700, 0, −8.500 |
| `rss` | `fss` | 25.796, 0, −2.404 |
| `orbiter_access_arm` | `fss` | 13.604, 40.100, −5.560 |
| `gox_vent_arm` | `fss` | 13.604, 55.200, −5.540 |

- 기존 의미 노드 7개와 8개의 이름·부모·세계 원점이 모두 일치했다. 세계 경계 크기 X×Y×Z는 39B 107.100×107.640×97.000 m, STS-1 112.359×107.640×97.000 m다. Draco 디코딩한 원본의 경계와 축별 최대 0.779 mm 차이다. 원본 전체 노드·메시 경계와 최종 대조 자료는 시스템 임시 폴더 `solar-atlas-d4-lc39`의 `before.json`, `before_mesh.json`, `after-final.json`에 저장했다.
- MLP 상판과 부착점은 Y=0 m, 콘크리트 평탄면은 Y=−8.1 m, 바깥 흙 지면과 만나는 트렌치 최저점은 Y=−16.2 m다. 앱의 기존 Z축 −7.12 m 배치를 재현했다. 흰 STS-1 외부 탱크는 기존 Columbia 모델에 포함된다.
- 각도는 내보낸 자세 기준 +Y축 회전이다. RSS는 열린 발사 자세 0°에서 정비 자세 −91°까지 움직인다. RSS 가동 동안 두 팔은 0°로 둔다. RSS가 열린 0°에서 두 팔을 0→77.4°로 철수한다. GOX 벤트 덮개는 미리 들어 올린 상태다. 두 팔을 철수한 채 RSS를 돌리면 간섭한다.

## 사진, 근거와 검증

- [제공 사진](handoff/photos/d4_lc39_mech.jpg) 첫 줄의 39B와 둘째 줄 왼쪽 STS-1 사진을 기존 셔틀을 조립한 최종 재임포트 렌더와 나란히 대조했다. 정면·측면·상면·사시 및 참조 사진에 가까운 방향을 한 장으로 묶었다. 회색 39B FSS, 붉은 기가 도는 39A FSS, 밝은 RSS 교환실, MLP와 배출로를 확인했다. 기존 좌표 배치와 발사 준비 자세를 따르므로 사진마다 RSS의 상대 위치와 각도가 다르다. 비교 시트는 시스템 임시 폴더 `solar-atlas-d4-lc39/comparison.jpg`에 있다.
- MLP 치수 160×135×25 ft를 썼다. FSS 12층과 RSS 교환실을 반영했다. NASA의 FSS 높이 347 ft, RSS 가동 120°·반경 160 ft는 원본 피벗 및 경계에 맞춘 모델 값과 차이가 있다. [NASA LC-39 시설 자료](https://www3.nasa.gov/centers/kennedy/pdf/168440main_LC39-06.pdf) · [NASA 셔틀 시설 자료](https://ntrs.nasa.gov/api/citations/20050172128/downloads/20050172128.pdf#page=56) · [NASA STS-1 출격](https://www.nasa.gov/history/40-years-ago-space-shuttle-columbia-rolls-out-to-launch-pad-39a/) · [NASA STS-1 카운트다운](https://www.nasa.gov/history/40-years-ago-the-countdown-begins-for-sts-1-first-launch-attempt-scrubbed/)
- 재임포트한 39B+Discovery와 39A+Columbia에서 위 순서로 가동 부품마다 양 끝을 포함한 401 자세를 검사했다. 셔틀, FSS, MLP, 지면과 함께 상대 가동 부품도 검사했다. 경첩 결합부를 제외한 삼각형 교차는 0건이다. 철수 후 셔틀 상승 0~90 m의 13개 높이에서도 교차 0건이다. 지정 Vitest 2개 파일 99개가 통과했다.
- **추정** — FSS의 계단·배관·인하선 배치와 39A 붉은 도색 범위, RSS 판넬 이음새·경첩·대차·레일, MLP 배기구 경계와 페데스털 배치, 편향판 및 비상 탈출선 세부. 수소 인터탱크 접근 팔, GOX 덮개 자체의 가동, 조명은 생략했다. 초기 39A FSS의 반대쪽 도색, RSS 경첩 하부·대차, MLP 상판·하부 지지대를 보여 주는 촬영일이 확인된 사진이 있으면 이 부위들을 더 정확히 맞출 수 있다.

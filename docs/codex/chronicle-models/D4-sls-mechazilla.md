# D4 SLS 이동 발사대 · 스타베이스 발사대

상태 **검수 수정 완료**. SLS ML1은 검수를 통과했고 GLB와 SOURCE의 SHA-256이 수정 전과 일치한다. Mechazilla 두 파일은 Blender 5.3.1에서 [제작 스크립트](../../../scripts/blender/chronicle/d4_sls_mechazilla.py)에 `-- --starbase-only`를 주어 최종 경로의 GLB와 SOURCE를 함께 갱신했다.

| 교체 파일 | 삼각형 | GLB 바이트 | 임무 |
| --- | ---: | ---: | --- |
| `library/sls_orion/sls_mobile_launcher.glb` | 8,948 | 483,420 | Artemis I·II |
| `library/starship/mechazilla.glb` | 8,064 | 442,456 | Starship IFT-5 발사 |
| `library/starship/mechazilla_recovery.glb` | 8,064 | 442,440 | Starship IFT-5 부스터 회수 |

## 노드와 크기

교체 전 전체 노드의 이름·부모·세계 원점과 실제 정점 AABB를 저장하고 GLB를 재임포트했다. 기존 의미 노드 4/4, 7/7, 8/8의 이름과 부모가 일치하고 세계 원점 차이는 0.00001 m 미만이다. 이번 수정 직전과 직후 스타베이스 전체 노드 자료는 각각 `%TEMP%/d4_starbase_before_revision.json`과 `%TEMP%/d4_starbase_revision/after.json`에 있다.

| 파일 | 전 AABB 크기 X × Y × Z (m) | 후 AABB 크기 X × Y × Z (m) | 지면 Y (m) |
| --- | --- | --- | --- |
| SLS ML1 | 26.765 × 115.558 × 56.000 | 50.292 × 115.824 × 41.547 | −6.500 → −14.326 |
| Mechazilla 발사 | 28.500 × 149.352 × 26.447 | 28.500 × 149.352 × 68.830 | −6.500 → −20.000 |
| Mechazilla 회수 | 28.500 × 149.352 × 19.560 | 45.540 × 149.352 × 19.560 | −6.500 → −20.000 |

- ML1의 `ml_sls`와 자식 `attach_vehicle`는 세계 원점 (0, 0, 0), `tower`는 (12, 0, −2), 그 자식 `crew_access_arm`은 (9.4, 70.85, −2) m다. 승무원 팔과 새 `umbilical_0…2`는 연결 상태로 내보냈다. GLB +Y축 기준 0° 연결, 83° 철수다. 차량 부착 기준은 데크 Y = 0이다.
- 두 스타베이스 파일의 `mechazilla`, `attach_vehicle`, `olm`은 (0, 0, 0), `tower`는 (12, 0, −2) m다. 탑 자식 `chopstick_L`은 (9.6, 72.5, 0.75), `chopstick_R`은 (9.6, 72.5, −4.75), `crew_access_arm`은 (9.4, 92.95, −2) m다. 회수판의 `recovery_contact`는 루트 자식 (3.6, 74.33, −2) m다. 두 파일의 고정 탑 정점과 면은 일치한다. 퀵디스커넥트는 기존 이름으로 −68° 주차 상태이고 별도 숨김 노드는 없다.
- 차량 기준면 Y = 0, 고리 윗면 Y = −0.12 m, 지면 Y = −20 m, 탑 지붕 Y = 126.304 m, 피뢰침 끝 Y = 129.352 m다. 고리 아래 검은 다리 여섯 개의 높이는 약 18 m다. 발사판은 기존 피벗을 보존하고 팔과 캐리지의 시각적 축만 Y = 100 m에 놓았다. 발사 팔은 ±58° 주차다. 회수판은 캐리지 축 Y = 72.50 m, 중립 상태로 내보냈고 앱의 기존 +Y축 회전 왼쪽 48→22°, 오른쪽 −48→−22°를 적용한다. 앱은 타워 회수 임무에서 발사 구간부터 회수판을 불러오므로 별도 발사 자세를 화면에 표시하려면 앱 쪽에서 장면별 에셋이나 자세를 선택해야 한다.

## 사진 대조와 검증

- [첨부 합성 사진](handoff/photos/d4_lc39_mech.jpg)과 수정 후 정면·측면·상면·사진 유사각, 장착 상태와 다리 확대를 대조했다. 수정 비교판은 `%TEMP%/d4_starbase_revision/comparison.jpg`다. 상부 폭 대비 다리 외곽과 보강 트러스 윤곽을 확인했다.
- 회수는 22~48°를 0.5° 간격으로 검사했다. 회수점 수직선 위로 0~30 m는 0.5 m 간격, 35·40·45·50·60·70·80 m를 추가해 각 각도의 부스터 외형과 BVH 교차를 검사했다. 팔끼리, 고정탑 및 캐리지와의 교차도 검사했다. 보강재 시작을 경첩에서 떨어뜨린 최종 형상은 경첩 접합면을 제외하고 교차가 없었다. 이 검사 범위에서 앱의 회수 각도 변경은 필요 없다. 별도 발사판 ±58°와 앱이 회수판을 사용하는 발사 ±48°는 발사체의 발사점 및 상승 11개 높이 표본에서 교차가 없었다. ML1 최초 검증 기록은 `%TEMP%/d4_sls_mechazilla_review/`에 있다.
- `npx.cmd vitest run tests/unit/chronicleLaunchers.test.js tests/unit/chroniclePanelRigs.test.js` 2파일 99개 통과. 세 GLB 모두 5천~2만 삼각형 예산 안에 있다.

## 근거와 추정

- ML1은 베이스 165 × 135 × 25 ft, 지상 데크 47 ft, 탑 380 ft, 배기구 34 × 64 ft를 적용했다. 사진의 크롤러와 LC-39B의 고정 낙뢰보호탑 3기, 지하 화염 트렌치는 주변 시설이다. 회색 철골과 밝은 장비실을 구현했다. **추정**은 아웃리거·지지대 형태, 배관·장비 배치, 도장 톤, 엄빌리컬 높이·철수각, 배기구 방향이다. 정확한 확인에는 Artemis I 당시 ML1 데크의 수직 촬영본이 필요하다. [NASA ML1](https://www.nasa.gov/humans-in-space/exploration-ground-systems/mobile-launcher/) · [Artemis I Reference Guide](https://www.nasa.gov/wp-content/uploads/2023/05/artemis-i-reference-guide-inter.pdf#page=73) · [LC-39B 낙뢰 보호](https://www.nasa.gov/missions/artemis/lightning-towers-stand-tall-at-nasa-kennedys-launch-pad-39b/)
- 스타베이스는 FAA 계획의 탑 480 ft와 피뢰침 10 ft, 그리고 설치 보도의 집게 끝~탑 약 36 m를 적용했다. 고리 사진의 부스터 지름 9 m를 외형 비교 기준으로 썼다. 탑 사진에서 집게는 사선으로 투영되어 사진만으로 36 m의 양 끝을 정할 수 없다. **추정**으로 탑 앞면부터 끝까지 약 36 m, 피벗부터 끝까지 35.85 m를 사용하고 탑을 감싸는 캐리지는 별도로 만들었다. 발사판 캐리지 높이는 첨부 측면 사진의 상단 집게 위치를 따라 Y ≈ 100 m로 잡았다. ±58°와 Flight 5 발사 순간의 높이는 실측 미확인이며, 각도는 발사체 여유를 확인해 채택한 추정이다. 고리·다리 세부 치수, 도장, 배관 등도 추정이다. [SpaceX Flight 5](https://www.spacex.com/launches/starship-flight-5) · [FAA Boca Chica 그림 2-8](https://www.faa.gov/sites/faa.gov/files/space/stakeholder_engagement/spacex_starship/Appendix_D_Biological_Resources.pdf#page=26) · [집게 설치 보도](https://www.teslarati.com/spacex-starship-launch-tower-mechazilla-catch-arm-installation/)

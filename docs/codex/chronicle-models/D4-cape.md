# D4 케이프 발사대

완료. 교체 전 GLB와 전체 노드의 이름·부모·세계 원점, 외곽 좌표를 시스템 임시 폴더 `solar-d4-cape`에 저장했다. `scripts/blender/chronicle/d4_cape.py`를 실행하면 최종 경로에 세 GLB와 같은 이름의 SOURCE를 직접 쓴다.

| 모델 | 전후 GLB 외곽 X × Y × Z (m) | 지면 Y (m) |
|---|---|---|
| LC-14 | 34.000 × 36.190 × 27.880 | 앱 −2.620, 화염 배출로 바닥 −4.575 |
| LC-19 | 37.001 × 39.155 × 30.340 | 앱 −2.620, 화염 배출로 바닥 −4.575 |
| SLC-41 | 81.999 × 59.297 × 83.620 | −4.575 |

세 발사대의 `attach_vehicle`은 (0, 0, 0)이다. 사진은 인계 폴더의 `d4_lc14_19_proton.jpg`와 `d4_a5_slc41_misc.jpg`를 확인했다.

- LC-14는 Friendship 7 발사 시의 좁은 붉은 배관탑을 기준으로 한다. 박물관의 154′8″ 수치는 별도 이동 정비 구조물 높이이며, 101′는 후기 Atlas-Agena 배관탑 치수다. [NASA Friendship 7 사진](https://www.nasa.gov/history/60-years-ago-john-glenn-the-first-american-to-orbit-the-earth-aboard-friendship-7/) · [Cape Canaveral Space Force Museum LC-14](https://ccspacemuseum.org/facilities/launch-complex-14/)
- LC-19는 붉은 기립 장치와 고정 배관탑을 분리한다. 기립 장치 상부의 밀폐실과 인양 프레임을 사진 및 현존 구조물 설명에서 확인했다. [미 공군 역사 시설 안내서](https://tdglobal.ksc.nasa.gov/servlet/sm.web.Fetch/Historic_Properties_Guide.pdf?did=941446&rhid=1000&type=released#page=41) · [박물관 LC-19 화이트룸](https://ccspacemuseum.org/artifacts/launch-complex-19-white-room/)
- SLC-41은 이동식 발사대의 서비스 탑과 낙뢰 보호탑 네 기를 반영한다. 조립동은 발사점 약 549 m 남쪽에 있어 발사대 범위에서 이어지는 철로만 표현한다. [NASA Solar Orbiter 롤아웃](https://science.nasa.gov/blogs/solar-orbiter/2020/02/08/atlas-v-rocket-solar-orbiter-spacecraft-arrive-at-launch-pad/) · [ULA Atlas V 사용자 안내서](https://www.ulalaunch.com/docs/default-source/rockets/atlasvusersguide2010.pdf#page=305) · [ULA 조립동과 발사점 거리](https://www.ulalaunch.com/missions/archived-launched/atlas-v-ses-20-ses-21)

## 교체 파일

| 경로 | 작업 | 삼각형 | 크기 (바이트) | 사용 임무 |
|---|---|---:|---:|---|
| `library/payloads/cape_lc14.glb` | 교체 | 8,964 | 488,832 | Friendship 7, Gemini 8 아제나 표적기 |
| `library/payloads/cape_lc19.glb` | 교체 | 8,796 | 486,188 | Gemini 4·8 |
| `library/payloads/cape_slc41.glb` | 교체 | 18,872 | 981,116 | New Horizons, Juno, Curiosity, OSIRIS-REx, Perseverance, Lucy |

## 노드와 연결 기준

- 각 파일의 루트 및 직속 `attach_vehicle` 세계 원점은 (0, 0, 0) m다. 세 GLB의 최저 Y는 −4.575 m다. LC-14·19는 기존 앱 지면 −2.620 m 및 `padRigs.js`의 화염 배출로 바닥·편향판 숨김 대상 세 개를 유지한다.
- LC-14의 `mercury_red_gantry`는 (5.8, 0, 0) m다. 직속 `service_arm_0…3`의 원점은 (3.6, Y, 0) m이고 Y는 8.2, 16.1, 24.0, 28.05 m다. 로컬 +Y 회전 기준 0° 연결 자세로 저장했으며 85°에서 철수한다.
- LC-19의 `titan_erector_pivot`과 그 자식 `hinged_titan_erector`의 세계 원점은 (−3.65, 0.27, 0) m다. 저장 자세는 뒤로 21° 기울어져 있다. 로컬 GLB −Z축 기준 저장 자세에서 +21° 돌리면 직립한다. 추가한 고정 `tower`의 원점은 (5.35, −2.62, 0) m다.
- SLC-41의 `mobile_launch_platform` 원점은 (0, 0, 0) m다. 직속 `tower` 세계 원점은 (9.7, −0.34, 0) m다. 낙뢰 보호탑 `lightning_mast_0…3` 세계 원점은 (−24, 0, 25), (34, 0, 21), (34, 0, −29), (−24, 0, −29) m다. 발사 위치에 정차한 상태이며 가동값은 없다.

## 검증과 추정

- Blender 5.3.1로 재임포트했다. 기존 의미 노드와 함께 보존한 주요 메시 노드는 LC-14 17개, LC-19 16개, SLC-41 20개다. 이름·직계 부모·세계 원점이 0.01 mm 이내로 일치한다. 전체 외곽 여섯 면의 좌표 차이는 최대 0.004 mm다. 장식용 베이, 반복 부재, 주변 시설은 원본 노드 보존 대상에서 제외했다.
- 첨부 사진과 유사한 사선, 정면, 측면, 상면을 묶어 대조했다. LC-14 상부 작업 발판과 LC-19 하부 작업대 및 기립 장치 받침을 보강했다. LC-14 사진 각도 렌더에서만 로켓을 5 m 상승시켰다. SLC-41의 Atlas V 411·541·551 조립에서 확인한 고체 부스터 노즐 간섭은 지지대 반경을 4.05 m로 넓혀 해소했다. 최종 렌더는 `%TEMP%/solar-d4-cape/comparison.jpg`에 있다.
- Friendship 7 Atlas, Gemini 4 Titan II와 Atlas V 401·411·541·551 조립에서 메시 교차가 없었다. LC-14는 팔당 86개 자세, LC-19는 22개 자세를 1° 간격으로 검사했고 로켓과의 교차는 0건이다. 지정 Vitest 2개 파일 99개 통과.
- **LC-14 추정**은 트러스 층별 폭, 청록색 상부 부스의 정확한 색과 후면, 배관 및 팔의 세부 형상과 철수각이다. Mercury 형상을 아제나 발사에도 공유한다. 발사 전 후면·상부 부스와 배관 접속부 사진이 있으면 보정할 수 있다.
- **LC-19 추정**은 예각으로 물린 기립 장치의 정확한 정차각, 화이트룸 후면과 문 리브, 고정 배관탑의 층별 폭, 유압 하우징이다. 포즈 범위는 사진의 경사와 직립 사이로 잡았다. 화이트룸 반대쪽 및 기립 장치 힌지의 정면 사진이 있으면 보정할 수 있다.
- **SLC-41 추정**은 플랫폼 하부 및 서비스 탑 도장, 네 낙뢰탑 사이 케이블 경로·처짐이다. 탑 높이는 기존 54.722 m 외곽을 유지하여 사진 속 로켓과 탑의 높이 비율과 차이가 있다. 이동 발사대 하부 정면과 네 탑 전체를 담은 항공 사진이 있으면 확인할 수 있다. VIF는 발사점에서 약 549 m 떨어져 있어 철로 접근부로만 표현했다. [ULA 조립동과 발사점 거리](https://www.ulalaunch.com/missions/archived-launched/atlas-v-ses-21)

다음 할 일은 검수 결과 확인이다.

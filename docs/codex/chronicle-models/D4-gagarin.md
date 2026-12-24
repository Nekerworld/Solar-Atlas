# D4 가가린 발사대

상태: 완료. 출력하고 웹에 연결함.

- 대상은 `library/r7/gagarin_start.glb` 하나. 교체 전 원본과 전체 32개 노드 이름·부모·세계 원점, 실제 메시 AABB를 임시 폴더 `solar-d4-gagarin`에 저장했다. AABB (X·Y·Z)는 (−12, −11.10, −17.50)~(12.0004, 19, 17.50)m, 전체 24.0004 × 30.10 × 35.00m. 기존 갑판은 폭 24m, 길이 26m, 상면 Y = −2.475m였다. 앱의 기존 지면값 Y = −3.54m에 새 갑판 상면을 맞춘다. 지지대 피벗 Y = −2.60m와 기존 축, 로켓 결합점 (0, 0, 0)을 유지한다.
- 첨부 사진 셋째 줄에서 평평한 지평선 위의 격자탑, 카키색 두 갈래 정비 구조, 지지대 주변 녹색 구조물, 갱 내부의 검게 그을린 강판과 베이지색 콘크리트·노란 난간을 확인했다. 초창기 장면의 외형은 NASA [SP-4408](https://www.nasa.gov/wp-content/uploads/static/history/SP-4408pt2.pdf#page=422), [Site 1 개발 및 사진](https://www.russianspaceweb.com/baikonur_r7_1.html)과 대조하고, [NASA의 빈 Site 1 발사대](https://www.nasa.gov/image-article/soyuz-launch-pad-baikonur-cosmodrome/)와 [NASA의 Site 1 정비 구조](https://www.nasa.gov/image-article/expedition-47-soyuz-raising/)는 후대 보조 자료로 사용한다. [유산 조사 자료](https://web.astronomicalheritage.net/show-entity?identity=82&idsubentity=1)의 발사장 250 × 100m, 깊이 45m 중 부지 길이는 발사대 주변만 표현한다.
- 앱 현재 설정의 지면 높이는 Y = −3.54m, 기존 벽 숨김 이름은 `Trench_wall`, `Trench_wall001`이다. 새 구덩이 주변 지면과 앱 평면의 연결 조건은 렌더 후 기록한다.

## 출력과 연결 (Claude)
- STOP으로 멈춘 스크립트를 실행해 최종 경로에 출력했다. 21,950삼각형, 1,203,464 B.
- 갱 둘레 땅의 윗면과 바깥 옆면을 모두 `steppe` 재질로 바꾸고 잘린 출구를 막았다. 앱은 이 재질을 색 없이 깊이만 그려(`padRigs.js`의 `mask`) 앱의 지면이 이어져 보인다.
- 갱 벽과 갑판은 점화 불빛에 하얗게 떠서 앱에서 어둡게 한다(`dim`). 보스토크 1호 T−5초와 T+4초 화면을 확인했다.
- 지지대 네 개를 0~52°까지 2° 간격으로 돌려 고정 구조물과의 교차 0회를 확인했다.

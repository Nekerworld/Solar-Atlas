# B2 — SLC-37B Delta IV Heavy (Parker, 2018)

상태: **완료** (2026-12-23). GLB·SOURCE 생성, 사진 비교와 재임포트 검수 완료. STOP 없음.

## 만든 파일

- `frontend/public/assets/models/chronicle/ground/cape_slc37_delta4.glb` (신규, 19,117삼각형, 980,584바이트), `.SOURCE.json` (4,464바이트).
- `scripts/blender/chronicle/cape_slc37_delta4.py` (Blender 5.3.1, `_lib.py` 사용, 실행 시 최종 경로에 직접 저장). 기존 파일 교체 없음.

## 자료와 치수

- 사용자 사진 상단 좌측에서 로켓 약 200px/72m, MST 높이 약 280px, 폭 약 90px(원근 포함), FUT 몸체 폭 약 45px, 팔은 로켓 바닥 기준 약 29/47/60m로 판독. 하단 좌측 MST 폭/높이 약 100/360, 상부 모서리 절각, 중앙 개구와 하부 노출 트러스. 상단 우측 정면의 두 피뢰탑, 진입로와 파커 발사 장면의 구조 참고.
- [ULA 2013 사용자 매뉴얼](https://www.ulalaunch.com/docs/default-source/rockets/delta-iv-user%27s-guide.pdf) §7.1.4, Fig.7-8~12: FUT 73.15m, 세 팔 level 7/10/12(CBC/DCSS/PLF), MST 레일 이동과 작업 플랫폼 철수, 두 피뢰탑. [ULA Parker 발사 기록](https://www.ulalaunch.com/missions/archived-launched/delta-iv-parker-solar-probe)은 MST 철수·급유 확인.
- [MST 철수 300ft NE](https://spaceflightnow.com/2020/09/30/mobile-gantry-wheeled-away-from-delta-4-heavy-rocket-at-cape-canaveral/), [MST 높이 330ft](https://spaceflightnow.com/2016/12/07/photos-launch-pad-gantry-retracted-from-delta-4-rocket/), [피뢰탑 건설 당시 400ft](https://spaceflightnow.com/news/0003/03slc37bmst/index.html)를 적용. 사진 비율과 공개 치수에 맞춰 MST 100.584m, FUT 73.15m, LPT 121.92m로 제작.
- 로켓은 `bakedMissionAssets.js`의 `library/delta_iv_heavy/delta_iv_heavy.glb` 재임포트 기준 72m. 중앙 반경 2.5m, 부스터 중심 Blender XY ±(3.497,3.497), 부스터 노즐 하단 -0.14m. 받침 3개는 중심에 맞춰 각각 열린 배기구(내반경 1.91m)와 지지 링을 제작. 지지면 Y=-0.015m. 현장 배기구 아래 개방된 덕트를 두고 부지 경계를 바닥까지 닫음. GLB 바닥 Y=-12m, 주변 지표 Y=-9m, 덕트 바닥 Y=-11.65m. 범위 X=-109~65m, Y=-12~112.92m, Blender 수평 Y=-50~48m(GLTF Z=-48~50m).

## 연결 및 의미 노드

- `attach_vehicle` (0,0,0). 로켓을 원점에 그대로 배치하고 발사방향 +Y. `tower` 세계 원점 (23,-8.68,11). 고정탑 +X(SW 추정), MST 철수 NE에 대응하는 -X.
- `mst` 세계 원점 (-91.44,-8.16,0), 기본 철수. GLTF +X축 방향 +91.44m 이동하면 정비 위치. 작업 플랫폼은 철수 상태로 표현.
- `service_arm_0…2`는 `tower` 자식, 세계 경첩 (15,29,1.8), (15,47.5,1.8), (15,59,1.8)m. 로컬 원점 (-8,37.68,-9.2), (-8,56.18,-9.2), (-8,67.68,-9.2). +Y 회전축, 0° 연결 기본, -90° 철수. 상승 및 MST 이동 전 팔 철수. 상부 팔 끝은 경첩보다 2.7m 높은 위치. 가동값 SOURCE에 기록.
- `launch_table`, `lightning_tower_0/1`, `site`, `propellant_tank` 별도 고정 노드. 실제 ULA 로고는 작은 직접 제작 글자·국기 색 면으로 표현.

## 검수

- 최초 렌더에서 MST의 하부 개구와 이동 중 부스터 교차를 확인해 개구를 넓혔다. 추가 검수에서 받침대와 MST 하부 지지재 교차를 찾아 하단 개구를 ±10.6m로 넓히고 지지재를 수정했다. 정비탑 전면 노출부·FUT 폭·플랫폼은 사진 대조로 수정했다. GLB 재임포트, 원점·크기 확인, 20,000삼각형 이내.
- 최종 로켓+발사대 BVH 교차 검사: 기본 0쌍, 세 팔 동시 0~-90°(5° 간격 19상태) 0쌍, 철수 후 상승 0.2/1/5/20/40/65/90m 0쌍, MST 이동 0~91.44m(1m 단위 및 끝점) 0쌍. MST 가동 범위에서 다른 고정 장비(레일/지면 접촉 제외)와도 0쌍. 13개 높이(-0.13~72m) 단면 비교 및 노즐/링/팔의 간격 확인.
- 재임포트 후 정면·측면·상면·사진 유사 전경·팔과 받침 확대·팔 철수 렌더를 육안 비교. `%TEMP%/slc37-delta4-review/comparison.png`, `sections.png`, `sections.json` (계정 간 임시 파일 공유 보장 없음). 기존 로켓의 단간부·페어링 사이 단순화된 외형/도색은 이번 작업 범위의 발사대와 별개이며 조립 시 보인다.
- 지정 Vitest 2파일 99개 통과(최종 GLB 생성 후). Blender 확장 캐시 경고가 있었으나 GLB 재임포트 및 렌더 정상.

## 추정 및 보완 사진

- 추정: 발사대 지면·배기구 깊이와 덕트 방향/폭, 실제 받침대 내부 강재 및 구속장치(로켓 GLB에 맞춤). 실제 발사 테이블의 상/하부 및 배기구 측면 사진 필요.
- 추정: FUT 폭 변화, 정확한 플랫폼·팔 높이 및 경첩 위치, 철수각, 서비스 접속구·배관·도색. 각 팔의 연결/철수 정면 및 평면 사진, 탑 4면 사진 필요.
- 추정: MST 폭·깊이·전면 개구부 및 측면 패널 분할, 구동 보기·작업발판 상세, 로고 위치/크기. 철수 위치의 후면/측면 및 레일 평면 사진 필요.
- 추정: 두 피뢰탑 위치·테이퍼·색, 구형 탱크 크기/위치·지지다리·배관, 부지와 접근로 경계. 케이블 및 미세 부재는 생략. 현장 수직 항공 사진과 피뢰탑 상단 케이블 연결 사진 필요.

다음 할 일: 검수자 의견 대기 및 코드 담당자의 연결. 이번 항목 제작 작업 완료.

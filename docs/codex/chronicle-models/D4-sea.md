# D4 회수 시설

상태: 완료 (2026-12-23). 이전 초안 `scripts/blender/chronicle/d4_sea.py`를 이어서 세 GLB와 SOURCE를 최종 경로에 직접 출력했다. 원본 측정 → 초판 출력·4방향 렌더 → 사진 대조와 보강 → 최종 출력·재임포트·검사를 완료했다.

- 첨부 `handoff/photos/d4_a5_slc41_misc.jpg`의 셋째 줄 왼쪽과 `handoff/photos/d4_lc14_19_proton.jpg`의 둘째 줄 가운데를 확대해 확인했다. 호넷은 우현 함교와 높은 중앙 마스트, 좌현으로 벌어진 짙은 착함 구역, 선수에 주기한 항공기가 보인다. 회수선은 낮은 검은 선체, 노란 가장자리, 양끝의 짙은 방호판·장비 상자와 노란 구조물이 보인다. [1969년 미 해군 호넷 사진](https://commons.wikimedia.org/wiki/File:USS_Hornet_(CVS-12)_underway_in_1969.jpg) · [Apollo 11 회수 보고](https://www.history.navy.mil/about-us/leadership/director/directors-corner/h-grams/h-gram-033/h-033-4.html) · [SpaceX Thaicom 8 포트 복귀 사진](https://commons.wikimedia.org/wiki/File:THAICOM_8_first-stage_arriving_in_port_(26814484893).jpg)
- 호넷은 Apollo 11·12 회수 당시 CVS-12, OCISLY는 첨부의 2016년 초기 배치, JRTI는 Inspiration4의 2021년 대서양 배치로 잡았다. 호넷 SH-3D 66번과 E-1B 참여는 확인했으나 사진 속 개별 주기 위치/편성은 추정한다. JRTI의 양끝 모듈 위치·배색은 사진에서 가려진 부분이 있어 추정한다. [호넷 박물관 선박 제원](https://uss-hornet.org/history/) · [Apollo 11 항공기 구성](https://www.history.navy.mil/our-collections/artifacts/ephemera/certificates/apollo-11-recovery-hornet.html) · [Inspiration4 SpaceX 영상](https://www.youtube.com/watch?v=3pv01sSq44w) · [Marmac 선체 제원](https://www.mcdonoughmarine.com/ocean-barges.html)
- Blender에서 원본 세 파일을 열어 전 노드 이름·부모·세계 좌표 원점·행렬과 메시 전체 경계 상자를 `%TEMP%/solar-atlas-d4-sea/before.json`에 저장했다. 호넷 35노드, 무인 회수선 각각 40노드다. GLB +Y 위, X/Y/Z 경계 호넷 (−23, −7, −133)–(28, 30.875, 133) m, 회수선 각각 (−25.5, −7, −45.5)–(25.5, 0.6, 45.5) m. 호넷 비행갑판 Y=10, 무인 회수선 착륙면 Y=0, 부스터 부착점 Y=0.045 m.

## 결과

경로는 `frontend/public/assets/models/chronicle/` 기준이며 각 파일과 같은 이름의 SOURCE.json을 함께 작성했다.

| 경로 | 작업 | 삼각형 | GLB 바이트 | 임무 |
|---|---|---:|---:|---|
| ground/uss-hornet.glb | 교체 | 11,781 | 603,856 | Apollo 11·12 |
| library/falcon/ocisly_recovery.glb | 교체 | 9,333 | 439,820 | Falcon 9 해상 회수 (Demo-2 등) |
| library/falcon/jrti_recovery.glb | 교체 | 10,239 | 481,408 | Inspiration4 1단 |

## 기존 연결 기준 및 크기

- 호넷 루트 `uss-hornet`과 그 자식 `hull`은 (0, 0, 0), `deck`은 (0, 10, 0), `island`는 (15, 13, 22) m. 함교·굴뚝·레이더와 갑판 노드의 원점은 전체 스냅샷에서 확인한다. 호넷을 여는 앱 코드에서 함선 자체를 배치한다.
- 두 회수선의 `landing_zone`은 루트 (0, 0, 0) m. 자식 `recovery_contact`는 (0, 0, 0), `attach_landed_stage`는 (0, 0.045, 0) m. 앱은 `recovery_contact`와 흘수 보정 2.3 m를 사용한다. articulation은 세 파일 모두 `{}`이며 호넷의 주기 항공기와 JRTI의 착륙 전 대기 상태 Octagrabber도 고정 형상이다.
- 호넷의 세계 경계는 전후 (−23, −7, −133)–(28, 30.875, 133) m로 완전히 같다. 폭 51, 높이 37.875, 길이 266 m다. 박물관의 개장 후 길이 894 ft(272.49 m), 극한 폭 192 ft(58.52 m), 수면에서 마스트 끝까지 190 ft(57.91 m)와의 차이는 기존 전체 크기 기준을 지키기 위해 유지했다. 따라서 사진에서 함교와 마스트의 상대 높이, 갑판 폭이 실제보다 작다. [박물관 제원](https://uss-hornet.org/history/) · [교육 자료](https://uss-hornet.org/wp-content/uploads/2024/07/EDU-S2S-Teacher-Guide.pdf).
- 회수선의 세계 경계는 두 파일 모두 (−25.5, −7, −45.5)–(25.5, 5.7, 45.5) m다. 기존 길이 91 m와 폭 51 m, 하단 Y=−7 m와 착륙면 Y=0을 유지했다. 중앙 Marmac 선체는 제원 300×100 ft(91.44×30.48 m)의 폭을 반영하고 확장 갑판과 4개 추진기 지지부를 분리했다. 원본 최고점 0.6 m에서 신규 5.7 m로 증가한 부분은 갑판 위 장비와 카메라 마스트다.
- 교체 전후 Blender 재임포트 세계 좌표 비교(허용 오차 0.00001 m)에서 호넷 기존 35/35, OCISLY 40/40, JRTI 40/40 노드의 이름·직계 부모·세계 원점 일치, 누락/변경 0개. 고정 장식 복제 노드까지 보존했다. 새 메시를 포함한 전체 노드 수는 95/126/134개다. 각 SOURCE의 `nodes_local_gltf_m`에 이름과 직계 부모·로컬 원점이 있다. 전체 원본 및 최종 비교 데이터는 `%TEMP%/solar-atlas-d4-sea/before.json`, `after.json`이다.

## 사진 대조와 추정

- 호넷은 사진의 짙은 회수 활주로와 흰 중심·양옆 표지, 회색 갑판과 선수 번호 12, 우현 단차 함교와 굴뚝, 격자 레이더·마스트, 좌우 격납고 개구부를 구현했다. 주기 항공기는 SH-3D 5대(66번 포함), 접힌 날개의 쌍발기 4대(그중 레이돔이 달린 E-1B 형태 2대)로 표현했다. NHHC 문서상 SH-3 Sea King 8대가 회수 임무에 배정됐으나 첨부에서 정확한 주기 항공기별 기종·위치·수량은 식별할 수 없어 이 배치는 추정이다. [NHHC 회수 항공기 구성](https://www.history.navy.mil/our-collections/artifacts/ephemera/certificates/apollo-11-recovery-hornet.html)
- OCISLY는 사진의 검은 선체, 진회색 착륙면, 노란 가장자리, 흰색·노란색 착륙 원과 이름, 청색·노란색·회색 컨테이너, 양끝 검은 방호벽과 카메라 지지부를 구현했다. JRTI는 2020년 대서양 이전 후 장비 보강과 Octagrabber 추가 자료를 근거로 모듈 배치, 확장부 끝 형상과 이름을 구별했다. [SpaceX OCISLY 초기 사진](https://www.flickr.com/photos/spacex/19128420045/) · [JRTI 개장 이력](https://space-offshore.com/just-read-the-instructions) · [2021 NASA 착륙 기록](https://www.nasa.gov/blogs/commercialresupply/2021/12/21/successful-landing-for-falcon-9-first-stage/).
- 첫 렌더 대조 뒤 호넷 회수 활주로 길이와 경사, 중심선, 마스트 색과 선수 번호를 수정했다. 두 무인 회수선의 방호판 폭·높이, 보강대, 카메라 마스트 및 장비 상자를 보강했고 장식 복제 노드를 복원했다. 사진과 유사한 방향에서 최종 렌더를 다시 확인했다.
- **추정 부위** — 호넷 선체 단면·도색, 비행갑판 가장자리·표지 간격·승강기 외곽, 함교 창·레이더 배치, 주기기 세부와 개별 편성. OCISLY와 JRTI의 추진기 수중 형상, 갑판 표식 반경·문자, 방호벽·컨테이너·전장품의 정확한 위치·치수·색, JRTI Octagrabber 대기 위치 및 외형. SOURCE에 부위별로 기록했다. JRTI는 해당 시기 사진의 직접 확대 비교 자료가 없어 첨부 OCISLY와 공개 자료에서 확인한 공통 형식에 의존했다.
- 검수용 추가 사진은 1969년 호넷의 비행갑판 수직 항공사진과 함교 좌우 근접 사진, 2021년 Inspiration4 당시 JRTI 양끝을 보여 주는 고각 사진 및 Octagrabber 대기 위치, OCISLY 첨부에서 예인선에 가린 장비와 반대쪽 장비 사진이다.

## 검증

- Blender 5.3.1에서 GLB를 최종 경로에서 재임포트했다. 삼각형 수는 SOURCE와 일치하고 세 파일 모두 시설 예산 5천–2만 이내다. 좌표 유한성 검사 통과.
- 실제 갑판 메시 정점에서 호넷 Y=10, 회수선 Y=0을 확인했다. 각 무인 회수선 중앙 반경 12 m 구간을 1 m 간격 격자로 수직 레이캐스트한 결과 전 지점이 갑판에 닿았고 최고 높이는 도색 표식 Y=0.02 m였다. 부착점 Y=0.045 m 위로 솟는 장애물은 없다. 독립 가동 부품이 없어 가동 범위 간섭 검사는 해당 사항이 없다.
- 최종 정면·측면·상면·첨부 유사 방향 렌더 12장을 합친 `%TEMP%/solar-atlas-d4-sea/grid.jpg`와 첨부 사진 나란히 비교한 `photo_comparison.jpg`를 직접 확인했다. 이미지 및 측정 JSON은 사용자 환경 임시 폴더에 보관했다. JRTI의 2021년 사진 직접 비교는 위에 적은 자료 한계가 있다.
- `frontend`에서 `npx.cmd --no-install vitest run tests/unit/chronicleLaunchers.test.js tests/unit/chroniclePanelRigs.test.js` 실행 결과 2파일, 99개 통과.
- 재현 명령: 백그라운드 Blender의 `--factory-startup --python-exit-code 3 --python scripts/blender/chronicle/d4_sea.py -- --render-dir <임시 폴더>`. 공용 `_lib.py`를 그대로 사용했다.

## 다음 할 일

요청받은 세 파일 제작 완료. 검수자 사진 추가 제공 또는 검수 결과에 따른 후속 작업을 기다린다.


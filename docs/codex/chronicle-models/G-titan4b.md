# G Titan IVB/Centaur (Cassini, 1997)

## 조사 완료

- STOP 없음, PROGRESS 및 B2-SLC40 기록 확인. 지정 GLB와 SOURCE, 제작 스크립트만 교체/생성.
- 첨부 `handoff/photos/rk_titan4b.jpg` 대조. 흰 페어링의 긴 원통과 둥근 첨두, 하단 축소 콘, 두 흰 SRMU의 원추 코와 얇은 마디, 하단 확장 스커트/삼각 지지틀, 맨 금속·옅은 도색·갈색 띠의 3.04m 중심체와 쌍발 LR87 확인. 실제 사진 문자 `US AIR FORCE`, 로고는 생략.
- [NASA Cassini press kit pp.34–36](https://science.nasa.gov/wp-content/uploads/2023/09/cassini.pdf#page=36): 183 ft(55.7784m), SRMU 112.4ft(34.26m) × 10.5ft(3.20m), 3구획, LR87 2기/LR91 1기. [NASA Ready for Launch](https://science.nasa.gov/resource/ready-for-launch-2/) 페어링 66ft(20.1168m), 약 17ft, 센타우르 포함. [NASA SP-4012 v7](https://www.nasa.gov/wp-content/uploads/2023/04/sp-4012v7.pdf#page=191) 센타우르 T 29.45ft(8.98m) × 14.2ft(4.33m), RL10 2기. [USAF 박물관](https://www.nationalmuseum.af.mil/Visit/Museum-Exhibits/Fact-Sheets/Display/Article/692874/lockheed-martin-titan-ivb-rocket/) 1단 엔진 보조 근거. NASA 키트의 183ft=55.90m 및 16.7ft=5.9m 표기 환산 오류는 ft 기준으로 적용.
- 계획: 최저 노즐 -0.14m, 끝 55.6384m(총 55.7784m), 페어링 분리면 35.5216m, 외경 5.08m. stage1/2 분리면 약 26.2m, Centaur 길이 8.98m, 위치 및 세부 단 치수 추정. 받침 접촉부와 부스터 축 유지.

## 기존 노드 스냅샷 (L.nodes, 로컬 glTF XYZ m)

| 이름 | 부모 | 원점 |
|---|---|---|
| Titan_IVB | 없음 | (0,0,0) |
| stage1 | Titan_IVB | (0,0,0) |
| stage2 | Titan_IVB | (0,23.4,0) |
| stage3 | Titan_IVB | (0,30,0) |
| booster_0 / booster_1 | Titan_IVB | (±2.17081785,0,∓2.17081785) |
| attach_booster_0 / attach_booster_1 | 해당 booster | (0,25.65,0) |
| engine_booster_0 / engine_booster_1 | 해당 booster | (0,-.14,0) |
| engine_s0_0 / engine_s0_1 | stage1 | (±.74725002,0,0) |
| engine_s1_0 | stage2 | (0,-.54999924,0) |
| engine_s2_0 / engine_s2_1 | stage3 | (±.74479997,-.54999924,0) |
| fairing_L / fairing_R | Titan_IVB | (0,36.04,0) |
| payload | Titan_IVB | (0,36.25,0) |
| Launcher identity | stage1 | (0,12.87,1.563), 장식용 |

- 다음: 스크립트 제작, GLB·SOURCE 생성, 재임포트/발사대/가동·탑재체 검증과 사진 비교 렌더.

- 재개 확인: STOP 없음. L.nodes 재확인, 기존 기록과 일치. 앱 launchPayloadModels.js와 동일한 MAG/RPWS 4개 제거 후 Cassini 정점 측정: Blender X=-2~2.79, Y=-2~2, Z=0~5.03m. 중심 배치 최대 반경 2.79179m, X=-0.40m 이동 시 2.40000m로 5.08m 페어링 0.06m 벽 안에 맞음. payload 원점 이동 이유 기록. 로켓 중심/부스터/발사대는 유지.

- 스크립트 초안 작성 완료: `scripts/blender/chronicle/titan_ivb_centaur.py`. 55.7784m, SRMU 34.25952m/3.2m, fairing 20.1168m/5.08m, 센타우르 8.97636m/4.32m. 다음: 실행, 재임포트·간섭·렌더 확인 및 필요한 수정.
- 첫 GLB 생성·SOURCE 기록 완료. 73,096 삼각형으로 예산 초과. 기존 의미 노드의 부모 유지, 변경은 stage2/3, payload, fairing L/R, 장식 Launcher identity 삭제에 한정. 경량화 및 검증 진행 예정.
- 경량화 후 34,584 삼각형, 1,080,844 B. 노드 변경 없음(첫 생성판 대비). 다음: 발사대/카시니/분리 작동 검증 및 렌더.

## 중단 기록 (STOP 감지, 2026-12-23)
- 최종 생성판 현재 경로에 직접 저장되어 정상 GLB 재임포트됨. 34,052 삼각형, 1,048,608 B. SOURCE 및 제작 스크립트 있음. 경계 Y=-0.14000009~55.638401m → 55.778401m. STOP은 그대로 둠. 마지막 묶음 명령 내부에서 STOP=True 이후 이미 시작한 빌드/수치 검증이 진행되었으므로 추가 단계는 시작하지 않음.
- 노드 전후: 의미 노드 이름/부모 전부 동일. stage1, 두 booster, attach_booster, 모든 engine_* 로컬 원점 그대로. stage2 (0,23.4,0)→(0,26.2,0), stage3 (0,30,0)→(0,36.9116,0) 실제 단 비율·센타우르 엔진 공간/페어링 분리 여유. fairing_L/R (0,36.04,0)→(±1.524,35.5216,0), payload (0,36.25,0)→(-0.4,45.64796,0) 카시니 맞춤. 장식 Launcher identity 삭제. fairing 회전축 glTF (0,0,∓1), 0→71.62°; 앱 hinge는 AABB 외측 x≈±2.55m, 바닥 Y=35.5216m. 
- 최종 수치 검증: 발사대 원점 조립 교차 422쌍 모두 Y=0 받침 접촉, 관통 0. 상승 .01~60m 12 위치 교차 0, 팔 6개 각각 0~90° 19 위치 교차 0. 카시니 안테나 4개 제외, 원점 맞춰 높이 45.64796~50.67796m, 반경 2.4000m; 닫힌 fairing과 탑재체/센타우르 교차 0. 앱 fairingHinge/openFairing 재현 0.05초 간격 3초까지 양쪽 각각 교차 0. 단간부 접면 BVH 접촉 stage1/2 60쌍, stage2/3 64쌍, 부스터 부착부 두 쪽 각 48쌍. 이들의 접촉 위치 추가 확인 필요.
- 첫 34,584삼각형판 정면/측면/위/비스듬/엔진부/페어링 제거 렌더와 첨부 비교 완료. `%TEMP%/titan4b-review/comparison.jpg`. 해당 판에서 지지대 하단과 노즐 관통, 페어링 회전 중 센타우르 간섭 발견 후 지지틀 상승, LR87 노즐 반경 .63m, 3단 .8m 상향 및 탱크 하부 경사 수정. 마지막 판은 수치 검증 완료했으나 수정 후 렌더 미실행.
- 추정: 단 분리면/센타우르 수직 위치·탱크 내부 형상·고정 연결부, LR87/LR91/RL10/SRMU 노즐 길이·직경·SRMU 4° 경사, 바닥 지지틀·부스터 마디·근소한 내측 평면·배관, 안 보이는 면의 문자/띠/점검 패널 위치, 페어링 이음매 방위·벽 두께. 자료와 치수 차이는 이전 조사 기록 참조.
- 다음 할 일: STOP 해제 확인 후 현재 GLB로 정면/측면/상면/사선·엔진부 및 발사대 조립/분리 상태 렌더 다시 확인, 삼각형 접촉 위치 검토, articulation 및 SOURCE 문구 점검, 지시서 8장 Vitest 2개 실행, 완료 보고. `%TEMP%/titan4b-review/verify.py`, appcheck.py 및 이전 렌더가 남아 있음. 다른 스레드의 임시폴더에 없을 수 있음.

## 부스터 코끝 검수
- 모델링 실수. 첨부 사진 윗줄 첫째·둘째의 SRMU 끝은 둥글지만 기존 단면은 작은 반지름에서 꼭짓점까지 직선이었다. 제작 스크립트에 곡면을 추가했다. 정확한 곡률은 사진에서 추정했다. 다음은 GLB 생성 및 검증.
- GLB·SOURCE 재생성. 34,852 삼각형, 1,063,020 B. L.nodes 비교에서 변경 없음. 다음은 전고 및 네 방향 렌더 확인.
- 정면·측면·상면·사선 전체 및 코끝 확대 렌더를 사진과 대조해 둥근 윤곽을 확인했다. 비교 이미지 `%TEMP%/titan4b-nose-review/comparison.jpg`. 전체 90개 노드의 이름·계층·변환 동일. 전고 55.7784m와 양쪽 부스터 끝 Y=34.11952m 동일. 코끝 검수 수정 완료.

## 부스터 코 윤곽 재검수
- 직선에 가까운 사진의 측면을 볼록한 단면으로 만들고 좁은 끝만 둥글린 점, 코 높이를 4.42m로 잡은 점은 모델링 실수. 사진 추정으로 높이 3.2m, 구면 끝 반경 0.768m(몸통 반경의 48%)를 적용하고 원뿔과 구면을 접선으로 이었다. NASA 카시니 발사 보도자료 인쇄면 34쪽의 SRMU 길이 112.4ft(자료 병기 34.2m, 직접 환산 34.25952m)에 맞춰 끝 높이는 유지한다. https://science.nasa.gov/wp-content/uploads/2023/09/cassini.pdf#page=36
- 다음은 GLB 재생성, 노드·전고 비교와 확대 렌더.
- GLB·SOURCE·제작 스크립트 갱신 완료. 34,852 삼각형, 1,063,024 B. 재임포트하여 전체 90개 노드 이름·계층·변환, 로켓 전고 55.7784m, 두 부스터 끝 Y=34.11952m가 동일함을 확인했다. 사진과 유사한 두 확대 구도로 렌더하여 직선 옆선과 넓고 둥근 끝을 대조했다. 비교 이미지 `%TEMP%/titan4b-nose-v2/comparison.jpg`.

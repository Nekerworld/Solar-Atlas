# B2 SLC-40 Titan (1997 Cassini)

- 조사 완료. 신규 ground/cape_slc40_titan.glb, SOURCE 및 scripts/blender/chronicle/cape_slc40_titan.py 제작 예정.
- NASA [PIA00747](https://science.nasa.gov/photojournal/cassini-orbiter-and-huygens-probe-aboard-the-titan-iv/) / [Ready for Launch](https://science.nasa.gov/resource/ready-for-launch/): 183 ft(55.78 m), 66 ft fairing, 112 ft SRMU. [USAF tower demolition](https://www.patrick.spaceforce.mil/News/Article-Display/Article/330385/bringing-down-the-house-old-tower-demolished-to-make-way-for-new-programs/) 1992 신설 MST 265 ft(80.772 m). [1990 EA Fig. 1.13](https://netspublic.grc.nasa.gov/main/Titan%20IV%20SRM%20Upgrade%20Program%20USAF%20EIA%20CCAFS-VAFB-2-1990.pdf#page=50) 배치 및 OSS.
- 첨부 사진 픽셀 계측: 위 중간 로켓 27~414(387px), UT 지붕 약 72~414(342px), 비율 0.88. 골판 긴 측면은 위 우측 약 40px/330px로 폭 약 6m. 아래 우측 MST 약 160×245px(사선 투영), 하부 개방 골조 약 55/245, 상부 골조 약 35/245. 피뢰탑은 격자 하부와 가는 봉 상부, 네 개 확인. 팔의 정확한 개수와 수직 좌표는 가려져 있어 여섯 개 추정.
- 실제 앱 로켓 GLB 높이 51m, 최저 -0.14m, 부스터 중심 Blender XY ±(2.171,2.171), 바닥 반경 1.487m, 노즐 반경 1.056m. 받침 외부 링으로 노즐을 비우고 UT는 +X, MST는 반대 쪽 이동 방향으로 구성. 실물과 기존 로켓 높이 차이는 SOURCE 명시.
- 다음: 제작 스크립트, GLB 내보내기, 단면·가동 검증, 사진 비교 렌더.

- 스크립트 초안 완료. 다음: GLB 생성 및 검증.
 - 첫 GLB 생성(27,312 삼각형); 예산 초과, 간섭 확인 후 경량화 예정.

## 완료 (2026-12-23)

- 신규 GLB `ground/cape_slc40_titan.glb` 19,924 삼각형, 1,108,476 bytes. SOURCE와 제작 스크립트도 최종 경로에 직접 생성. 공용 _lib.py 사용.
- UT 높이 49.4m(지면 기준), 폭 6.2×7.1m. MST 높이 80.772m(미 공군 확인), 30×38m(사진 추정). 회색 골판 벽, 검은 철골, 상부 크레인 및 외부 대형 배기관, 피뢰탑 4개와 철도 진입로를 구현.
- GLB 좌표 attach_vehicle=(0,0,0), tower=(7.8,-3.4,0), mst=(-63,-3.4,0), 발사 때 기본 위치. MST +X 53m 이동하면 정비 위치(-10,-3.4,0). 방위·거리 추정. service_arm_0~5는 tower 자식, 상대 회전축 +Y, 기본 철수 0°, 전개 -90°. 월드 원점 각각 (4.62, 높이, 0.48), 높이 5.5/12/19.2/26/33.3/42.5m. 기존 파일 없는 신규 작업.
- 부지 정상 지면 -3.4m, 최저 -6.2m(앱 지면). 외벽과 화염 통로까지 최저 높이에 닿고, 배기구 개방. 실제 titan_ivb_centaur.glb의 -0.14m 노즐과 51m 높이 및 대각선 부스터에 맞춰 부분 환형 받침과 외부 지지대를 구성.
- 검증: GLB 재임포트 성공. 0~60m 상승 13 위치에서 관통 0, 초기 663 삼각형 접촉 쌍은 Y=0 받침 접면에 한정. 팔 0~-90° 19 위치 및 MST 이동 54 위치에서 로켓 간섭 0, MST-UT 간섭 0. 15 높이의 단면 좌표 저장, 8개 높이 단면 그림 확인. 정면·반대면·MST·전경·받침·상면 6가지 렌더를 첨부 사진과 대조하고 받침 골조/덕트/골판 방향/철도 지지 보정. 최종 렌더·단면은 %TEMP%/slc40-titan-review/ (comparison.jpg, photo_sections.jpg, sections.json).
- 추정: MST 평면 폭·철수 거리·배기관 실제 경로/반대면, UT 정확한 단수와 움직이는 팔 개수·높이·힌지·도색, 피뢰탑 높이/간격/연결선, 발사대 철도 간격/배기구 단면·받침 고정부·OSS 배관, 지원 건물 위치 및 외형. NASA 실물 로켓 높이 55.78m, 기존 GLB 51m이므로 사진 비율에는 차이가 남음.
- 필요한 검수 사진: 1997 UT의 로켓 쪽 정면(팔 개수, 각 높이, 전개 상태), 발사체 없는 받침 및 화염 배출구 상면/측면, MST 정면·반대면·상면(덕트 경로와 너비), 철수 위치까지 포함한 1997 LC-40 배치도/항공사진.
- 다음: 검수자 확인 대기.
- Vitest 최종 2개 파일 99개 테스트 통과. STOP 없음.

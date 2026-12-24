# B2 — Vandenberg SLC-3E (InSight, 2018)

상태: 조사 완료. STOP 없음.
- 제공 사진 오른쪽에서 로켓 끝 y≈65, 바닥 y≈378(313px), 탑 기둥 상단 y≈25, 하단 y≈356, 탑 투영 폭 상단 약 60px·하단 약 80px. 팔의 로켓 쪽 접속 y≈110/148/185, 즉 실물 높이 57.3m 기준 약 49/42/35m. 원근에 의한 오차가 있어 추정으로 기록. 연회색 격자, 황색 난간, 늘어진 밝은 덕트, 높인 갑판과 낮은 주름 배관, 정비탑 중앙 세로 개구를 확인.
- [ULA Atlas V User’s Guide, Rev.11 §7.2.3, Fig.7.2.3.1-2](https://www.ulalaunch.com/docs/default-source/rockets/atlasvusersguide2010.pdf#page=324): UT 16층, MST 19층 및 상부 해머헤드 크레인, 남쪽 약 76.2m 철수, MST 지붕 EL 378′2¼″ 및 갑판 EL 115′4″(차이 80.1m), 콘크리트·철골 LSB.
- [JPL InSight Press Kit](https://www.jpl.nasa.gov/news/press_kits/insight/launch/facts/): 401, 57.3m. [NASA 철수 사진](https://science.nasa.gov/resource/insight-on-the-pad/), [ULA 개조 기록](https://www.ulalaunch.com/missions/missions-details/2008/03/13/ula-inaugural-atlas-v-west-coast-launch-a-success): 250톤 고정 발사판, MST 30ft 증축.
- `bakedMissionAssets.js`: InSight `library/audit_fixes/atlas_v_401.glb`, booster_0 숨김. Blender 재임포트(부스터 제외): 높이 58.3m, 최대 반경 2.1m, 최저 z=0. 노즐 두 개와 1단 밑면 z=0. 기존 GLB 그대로 조립.
- 다음: 제작 스크립트, 접속부·단면·MST 이동·렌더 검증.
 - 제작 스크립트 초안 작성. 다음: GLB/SOURCE 생성 및 재임포트 검증.
 - 첫 GLB/SOURCE 생성(16,972 삼각형), 재임포트: 원점 및 지면 정상. 받침 접촉 64쌍, 상승 중 팔 교차 및 MST 일부 이동 위치에서 구조 교차 확인. 다음: 렌더 비교 및 교차 원인 보정.
 - 2차 재임포트: 받침·팔 회전·상승·MST 이동 교차 0. 사진 비교 후 탑 내부 부재와 개구 조명, 주름 배관 수정 및 삼각형 예산 조정 중. Vitest 99개 통과.

## 완료 — 2026-12-23
- 신규 `ground/vandenberg_slc3e.glb` 19,408삼각형, 981,776바이트. 동일 이름 SOURCE 및 `scripts/blender/chronicle/vandenberg_slc3e.py` 작성. GLB 기준 +Y 위, `attach_vehicle` (0,0,0), 주변 지면 Y=-10m, 갑판 Y=-2.75m. 화염 덕트는 +Z 출구로 열려 있으며 LSB/레일 부지 옆면을 Y=-10m까지 내렸다.
- `tower` 중심 (15,-2.75,0), `mst` 철수 원점 (-76.2,-2.75,0), 로켓 정비 위치까지 +X 76.2m 이동. ULA 문서상 남쪽 철수. `service_arm_0/1/2` 월드 피벗 (9.35,35/42/49,0), tower 자식. 파일 연결 0°, GLB +Y축 -90° 철수. MVP가 아닌 실제 GLB 원점과 치수 기준.
- 로켓을 원점에 놓고 booster_0 숨김. 마지막 GLB 재임포트 및 19개 높이 단면 추출. 연결 교차 0, 세 팔 0~90°(5° 단위) 로켓 및 고정 구조 교차 0, 로켓 상승 0/0.1/1/3/10/25/50/70m 교차 0, MST 이동 0~76.2m(1m 간격 및 끝점) 로켓/고정 구조 교차 0. 받침 접촉면은 5mm 여유. 로켓 GLB는 실물보다 1m 길다.
- 6방향 렌더(원경·근경·정면·측면·위·받침) 및 사진 좌우 비교, 19개 단면 시각 확인. 탑 내부/조명·배관·받침 개구·팔 경첩 보정 후 최종 렌더 확인. 이미지/단면/로그 `%TEMP%/slc3e-review/` (compare-final.png 및 section-grid.png는 마지막 경첩 0.33m 이동 직전 비교, wide.png 등은 최종). Vitest 지정 2개 파일 99개 통과.
- 추정: UT 폭·단차·층별 철골·도색과 뒷면 배관, 팔 접속 높이·경첩/회전각·늘어진 관, MST 폭·깊이·개구·외장과 내부 발판·조명·크레인·바퀴, LSB 갑판/지면 차·받침·배기구·주름 배관·주변 설비의 세부 배치. 사진 요청: 낮 시간 UT 정면/측면·팔 철수 모습, 발사판과 화염 배출구 근접, MST 철수 상태 개구 및 레일 상공 사진. 상세는 SOURCE의 estimated_or_simplified.
- 새 파일이라 기존 의미 노드 비교 대상 없음. 완료 후 STOP 확인되어 후속 단계 시작하지 않음. 다음: 검수자 확인.

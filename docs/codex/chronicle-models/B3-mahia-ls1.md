# B3 Māhia LC-1 · Launch Site One

상태 **완료 · 검수 대기**. 신규 GLB 두 개와 같은 이름의 `.SOURCE.json`을 최종 경로에 저장했다. 제작 및 검수 스크립트는 [mahia_ls1.py](../../../scripts/blender/chronicle/mahia_ls1.py)다.

| 경로 | 삼각형 | GLB 크기 | 임무 |
|---|---:|---:|---|
| `ground/mahia_lc1.glb` | 5,119 | 265,796 B | Electron Still Testing, 2018-01-21 |
| `ground/launch_site_one.glb` | 8,292 | 391,184 B | New Shepard 개발 시험비행, 2015 |

## 근거와 추정

- Māhia 첨부 첫 사진 좌하단에서 로켓 높이 약 221 px, 상부 고리 중심은 바닥에서 약 154 px, 기립 장치 상단은 약 199 px다. 18 m 기준으로 고리 약 12.5 m, 기립 장치 상단 약 16.2 m, 보이는 받침 폭 약 7.2 m다. 위쪽 두 컷은 건물·마스트 배치와 색, 해안 지형에 사용했다. 공용 지면 Y −15.00 m, 발사장 풀밭 기준 Y −2.70 m. 절벽과 옆면을 공용 지면까지 연결했다. **추정** 기립 장치 후면 깊이와 가새, 고리의 열린 방향, 받침 내부, 마스트 높이, 건물 뒤편, 절벽 높이와 현장 방위. 바다는 렌더 배경에만 넣었다. [Rocket Lab 임무](https://rocketlabcorp.com/missions/launches/still-testing/) · [당시 프레스 키트](https://rocketlabcorp.com/assets/Uploads/MED17-003-Launch-Media-Kit-Flight-two-StillTesting3.pdf)
- Launch Site One 첨부 둘째 사진 우하단은 먼 이륙 장면으로 지상 설비 치수를 잴 수 없다. 2015년 공개 자료와 FAA 2014년 보완평가 표 2-5를 기준으로 콘크리트 포장과 낮은 중앙 받침, 개방형 접근탑 및 탑승교 1개, 급유 배관, 방호벽과 초기 계획의 지상 탱크 3기(LOx 1기, LH₂ 2기)를 배치했다. 공용 지면 Y −1.25 m. **추정** 포장 면적과 줄눈, 받침 내부·도색, 계단과 탑승교의 외형·색·각도, 탱크 외형·도색·위치와 배관 노출 구간. 2015년 4월과 11월 사이의 세부 차이는 확인하지 못했다. [Blue Origin 4월 시험](https://www.blueorigin.com/news/first-developmental-test-flight-of-new-shepard) · [11월 시험 영상](https://www.youtube.com/watch?v=9pillaOxGCo) · [FAA 보완평가](https://www.faa.gov/about/office_org/headquarters_offices/ast/media/Blue_Origin_Supplemental_EA_and_FONSI.pdf#page=19)

## 조립과 검증

- GLB +Y 위, m 단위. 두 `attach_vehicle` 모두 (0, 0, 0). `bakedMissionAssets.js`의 `hangar-electron`과 `hangar-new_shepard`에 해당하는 격납고 GLB를 배치했다. Electron Y 0…18.00 m, New Shepard Y −0.08…17.93 m. 받침 상면은 Y −0.004 m이며 뉴 셰퍼드 노즐은 받침 중앙 구멍 안에 들어간다.
- Māhia `strongback` 바닥 경첩 (4.22, −2.04, 0), 축 (0, 0, −1), 기본 기립 0°, 추정 철수 +18°. 상부 고리 1개는 Y 12.53 m에 있다. Launch Site One `service_arm_0` 경첩 (4.33, 14.73, 0.055), 축 (0, 1, 0), 기본 연결 0°, 추정 철수 −90°. 접근탑은 고정 노드 `access_tower`다.
- 재수입한 GLB에서 높이 11개 단면, 경첩별 19개 회전 위치와 철수 후 0.005·0.10·0.50·1·2·5·10·15·20 m 상승을 검사했다. 로켓 교차 0건이며 경첩 결합부를 제외한 고정 구조물과 가동부의 교차도 0건이다. 마히아 고리 높이의 반경 여유는 약 0.134 m, 뉴 셰퍼드 탑승교 바닥 높이의 반경 여유는 약 0.185 m다. 두 파일 모두 신규라 교체 전후 노드 비교는 해당하지 않는다.
- 사진 방향과 측면·상면·부지 전경을 확인했다. 격납고의 가림, 기립 장치 상부 보강, 절벽 연결, 탑승교 회전부와 고정 발판, 탱크 배관을 수정하고 다시 렌더링했다. 뉴 셰퍼드는 먼 첨부 사진에 지상 설비가 가려져 공개 자료로 탑 실루엣을 대조했다. 렌더 묶음은 `%TEMP%/sa-b3-mahia-ls1/contact.png`에 있다. 지정 Vitest 2개 파일 99개 통과.

검수 때 필요한 사진은 Māhia 기립 장치의 바닥 경첩과 상부 고리를 동시에 보여 주는 발사대 옆면, 2015년 Launch Site One의 탑 상단·탑승교·받침이 함께 나온 발사 전 측면, 방호벽 안의 탱크를 볼 수 있는 당시 부지 사진이다.

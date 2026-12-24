# 2026-12-21 오디세이 구름판 원반 · GPU 가속 안내 모달

## 문제
- 지구 상공(3인칭)에 커다란 흰 원반이 남아 보였다.
- 로컬 앱이 `GpuAccelerationNotice.vue` import 실패로 열리지 않았다(커밋 b3fa4f1에 파일 누락).

## 원인
- `odysseyScene.js`가 매 프레임 `clouds.object.visible = debugFlags.clouds`로 덮어써서, 고도가 높아 꺼진 구름판이 마지막 위치·불투명도로 카메라에 붙어 남았다.
- 구름판이 평평한 700 km 판이라, 층 위로 올라가면 곡면과 어긋난 원반 가장자리가 보였다.

## 변경
- `odysseyScene.js`: 디버그로 끌 때만 숨기도록 변경.
- `cloudLayer.js`:
  - 판을 천체 곡면(r²/2R)에 맞게 휘게 함(`scale.z = 지름²/층 반지름`).
  - 고도에 따라 판 지름을 지평선 거리까지 넓힘(최대 층 반지름 ×1.2).
  - 층 위 페이드를 smoothstep으로 바꿈. 지구는 18~60 km에서 궤도 구름 껍질이 이어받는다.
- `GpuAccelerationNotice.vue` 새로 작성: Chromium에서 소프트웨어 렌더러이거나, 8초 뒤 5초 평균이 24 FPS 미만이면 하드웨어 가속 안내. "다시 보지 않기"는 localStorage에 저장.

## 확인
- 브라우저(로컬) 1·3인칭: 지구 12/20/28/50/400 km, 금성 80/150/400 km, 타이탄 110/300/700 km, 화성 40 km. 원반이 보이지 않았다.
- 모달은 상태를 강제로 열어 화면을 확인했다.
- vitest 492 passed, vite build 성공.

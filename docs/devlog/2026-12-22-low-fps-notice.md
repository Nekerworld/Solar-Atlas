# 저프레임 안내창: 로딩 후 프레임 기준, 브라우저별 문구, 품질 버튼 (2026-12-22)

## 배경
- 같은 환경에서 Firefox는 평균 100프레임이 나왔지만 Chrome은 10프레임이었다. 원인은 Chrome 하드웨어 가속이었다.
- 기존 안내창은 Chromium에서만 떴다. 렌더러 이름이 소프트웨어면 바로 띄웠고, 아니면 앱을 켠 뒤 8초가 지나면 프레임을 쟀다. 그래서 로딩이 오래 걸리면 로딩 중의 끊김까지 함께 쟀다.

## 바꾼 것 (`frontend/src/components/GpuAccelerationNotice.vue`)
- 측정 시점
  - `startup.loading`이 false가 된 뒤 2초를 기다렸다가 5초 동안 평균 프레임을 잰다.
  - 로딩 중이거나 로그인 화면이 떠 있거나 탭이 가려지면 처음부터 다시 잰다.
  - 평균이 24fps 미만일 때만 띄운다. 그 이상이면 브라우저와 상관없이 띄우지 않는다.
- 문구
  - Chrome·Edge: 하드웨어 가속 확인 안내(`chrome://settings/system`, Edge는 `edge://settings/system`)와 "설정 주소 복사" 버튼, 그래픽 낮추기 안내를 함께 보여 준다.
  - 그 밖의 브라우저: 그래픽 낮추기 안내만 보여 준다.
- 공통으로 **낮음**, **초저사양** 버튼을 넣었다. 누르면 `setQualityPreset`을 적용하고 안내창을 닫는다.
- 렌더러 이름만 보고 바로 띄우던 처리는 뺐다. 이제 로딩 후 프레임만으로 판단한다.
- "다시 보지 않기"와 닫기 동작은 그대로다.

## 확인
- vitest 515 passed, vite build OK.
- 인앱 브라우저(Chromium)에서 저장소를 비우고 확인했다.
  - 평소(약 120fps): 안내창이 뜨지 않았다. 로그인 화면에서도 뜨지 않았다.
  - 매 프레임 70ms를 쓰는 인위 부하를 건 경우: 로딩이 끝난 뒤 Chrome용 문구가 떴다.
  - "낮음"을 누르면 quality가 low로 저장되고 안내창이 닫혔다.

## 추가: Edge·Firefox 가속 안내, 모달 크기 (같은 날)
- 브라우저별 안내(`GUIDES`)로 나눴다. 각 브라우저의 설정 주소와 복사 버튼을 함께 보여 준다.

  | 브라우저 | 주소 | 확인할 옵션 |
  |---|---|---|
  | Chrome | `chrome://settings/system` | 가능한 경우 그래픽 가속 사용 |
  | Edge | `edge://settings/system` | 가능한 경우 그래픽 가속 사용 |
  | Firefox | `about:preferences#general` | 성능에서 "권장 성능 설정 사용"을 끈 뒤 "가능한 경우 하드웨어 가속 사용" |

  - Firefox 옵션 이름은 한국어와 영어를 함께 적었다. 이 PC의 Firefox가 영어판이라 영어 이름(Use recommended performance settings / Use hardware acceleration when available)은 설치본에서 확인했다. 한국어 이름은 확인하지 못했다.
  - 판별은 UA 문자열 기준이다: Firefox → Edge(`Edg/`) → Chrome 순서. 그 밖의 브라우저는 가속 안내 없이 품질 버튼만 보여 준다.
- 모달 크기: 너비를 460px에서 560px로 늘렸다(화면보다 크면 화면에 맞춘다). 안쪽 여백, 간격, 제목 글자, 품질 버튼 높이도 키웠다. 화면보다 길어지면 모달 안에서 스크롤된다.
- 확인: Playwright로 실제 Chrome(설치본), Edge(설치본), Firefox(Playwright Gecko 빌드)를 띄웠다.
  - 각 브라우저에서 "로그인 없이 사용"을 누른 뒤 매 프레임 70ms 부하를 걸었다.
  - 세 브라우저 모두 로딩이 끝난 뒤 12~13fps로 측정되어 안내창이 떴고, 각자 맞는 주소가 나왔다.
  - 스크린샷은 확인용으로만 찍고 저장소에 남기지 않았다.
- vitest 515 passed.

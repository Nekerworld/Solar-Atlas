# 오디세이 녹음 효과음 추가 (2026-12-22)

## 배경
- 오디세이 소리가 모두 Web Audio 합성이라 부실하다는 의견.
- 무료 음원 후보를 찾아 라이선스를 확인하고, 받아서 수치로 분석했다(길이, 음량, 대역별 에너지, 루프 이음매).
  - Kenney "Sci-fi Sounds"(CC0): 채택.
  - OpenGameArt "Rocket Engine"(CC0): 95%가 150Hz 아래이고 최대 음량이 +2.6 dBFS라 제외.
  - OpenGameArt "Space Flight" spaceflight3(CC0): 무게중심이 20~30Hz인 초저음이라 제외.

## 바꾼 것
- `frontend/public/audio/odyssey/`: Kenney 파일 10개(약 0.9 MB), `Kenney-License.txt`, `NOTICE.md`(파일별 쓰임).
- `frontend/src/scene/odyssey/odysseyAudio.js`
  - 오디오가 켜질 때 샘플을 불러온다. 못 불러오면 예전처럼 합성음만 난다.
  - 루프
    - 엔진 몸통 `spaceEngineLarge_003`, 엔진 저음 `spaceEngineLow_004`: 추력에 따라 크기와 재생 속도가 오른다. 워프·사진 모드·일시정지 때 꺼진다.
    - 부스터 `engineCircular_002`: 부스트 중에만 겹친다.
    - 조종석 배경 `computerNoise_003`: 아주 작게.
    - 녹음 엔진이 있으면 합성 엔진은 절반 크기로 바탕만 남긴다.
  - 단발음(합성음 위에 겹침)
    - 이륙: 점화 `thrusterFire_001` + 기어 올림 `doorClose_001`
    - 착륙 하강: 기어 내림 `doorOpen_001` + 고정 `impactMetal_000`
    - 착지: `impactMetal_001`
    - 충돌: `lowFrequency_explosion_000`(세기에 따라 크기·음높이)
  - 개발 모드 전용 확인용 `window.__odysseyAudio()`.
- 바람·재진입·UI 알림음은 맞는 녹음이 없어 합성음 그대로.

## 확인
- vitest 521 passed, vite build 통과.
- 사용자 서버: 10개 모두 200으로 받아 디코딩됨, 콘솔 오류 없음.
  - 루프 음량: 평상시 엔진 몸통 0.08 / 저음 0.10 / 부스터 0, Shift 부스트 중 0.28 / 0.20 / 0.18.
- 소리 크기·어울림은 사람이 들어 보고 조정해야 한다.

## 2차: 엔진·부스터 음원 교체, 부스터 점화음, 엔진 불꽃
- 사용자 의견: 음량은 괜찮은데 Kenney 엔진 소리가 이상하다. 사용자가 지정한 유튜브 영상으로 교체했다(업로더 허락을 받았다고 함).
  - 엔진: "Fighter Jet Engine Startup Sound Effect"(https://youtu.be/O3SpU75ZpHY)의 66~78초. 시동이 끝나 소리가 고른 구간(rms -12 dB, 중심 약 370Hz).
  - 부스터: "Sounds of a Rocket Blasting in Space"(https://youtu.be/B-yqeT5cfPU, 1시간짜리)의 10:00~10:10.
  - 둘 다 끝 1초를 앞과 크로스페이드해 이음매 없는 루프 OGG로 만들었다(`engine-loop.ogg` 160 KB, `boost-loop.ogg` 127 KB).
  - Kenney 엔진 루프 3개(`spaceEngineLarge_003`, `spaceEngineLow_004`, `engineCircular_002`)는 지웠다.
- 부스터 켤 때 작은 폭발음: Kenney `explosionCrunch_000`(CC0, 0.8초)을 합성 boostOn 위에 겹친다.
- `NOTICE.md`에 유튜브 원본 출처와 구간을 적었다.
- 엔진 불꽃(`shipExterior.js`)
  - 예전: 한 가지 색의 원뿔 하나.
  - 이제: 바깥 겉불꽃 + 안쪽 속불꽃 두 겹, 셰이더로 그린다.
    - 노즐에서 끝으로 흰빛 → 본색(주 엔진 하늘색, 수직 엔진 주황) → 짙은 색으로 식으며 옅어진다.
    - 가장자리는 시선과 면이 비스듬할수록 옅어 부피감이 난다.
    - 길이 방향 잔물결로 일렁이고, 부스트 중에는 충격파 마디(다이아몬드)가 생긴다.
- 확인: vitest 521 passed, 빌드 통과. 사용자 서버에서 새 파일 모두 디코딩, 부스트 중 엔진 0.35 / 부스터 0.30. 달 위 3인칭에서 불꽃이 그려지고 부스트 때 길어짐, 셰이더·콘솔 오류 없음.

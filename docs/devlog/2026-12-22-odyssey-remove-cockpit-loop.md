# 오디세이: 조종석 배경음 루프 제거

## 문제
비행 중 배경에서 암호를 입력하는 듯한 소리가 계속 반복됐다. 조종석 분위기용 루프(`computerNoise_003.ogg`, 음량 0.02)였다. 1인칭·3인칭 가리지 않고 비행 중이면 항상 재생됐다.

## 변경 (`odysseyAudio.js`)
- `SAMPLE_FILES`에서 `cockpit` 항목 제거(파일을 더 이상 불러오지 않음)
- `LOOP_SAMPLES`에서 `cockpit` 제거
- 조종석 루프 음량을 조절하던 줄 제거
- 오디오 파일(`public/audio/odyssey/computerNoise_003.ogg`)은 남겨 둠. 코드에서는 쓰지 않는다

## 검증
- vitest 77 파일 / 524 테스트 통과

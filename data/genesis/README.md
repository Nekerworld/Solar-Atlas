# Genesis 태양 진화 데이터

일반 개발 실행은 저장소 루트에서 `node scripts/dev.mjs`를 사용한다.
Genesis가 읽는 기준점과 시각화 값은 프런트엔드의
`src/data/genesis/solarFuture.json`에 포함되며, MESA 설치나 외부 레퍼런스 폴더가 필요 없다.

기준점의 출처는 `solar_evolution` 리비전
`215b6a5e9d948fe85d8fefff3e6c2221018032ac`의 README와 모델 원고다.
수성·금성 포획은 레퍼런스의 행성 적분 결과를 인용한 사건이다.
장면의 시각적 크기·색·참조 궤도는 모델 출력과 별도다.

`mesa-input`에는 동일 리비전의 보정 입력과 빌드 파일을 MIT 라이선스와 함께 보관한다.
[MESA r26.04.1](https://zenodo.org/records/19722306)과 MESA SDK 26.6.1로
오프라인에서 모델을 재현할 수 있다. SDK를 초기화하고 MESA를 빌드한 Linux 환경에서
새 작업 디렉터리로 입력을 복사한 뒤 실행한다.

```bash
run_dir="$(mktemp -d)"
cp -R data/genesis/mesa-input/. "$run_dir/"
cd "$run_dir"
export USE_PGSTAR=NO
bash ./mk
bash ./rn_solar
```

전체 시계열은 여섯 단계의 `LOGS_*/history.data`를 생성한 뒤 오차를 검증해야 한다.
이 저장소에는 해당 계산 로그가 없으며, 앱은 확인된 시각의 기준점만 수치로 표시한다.
MESA와 REBOUND는 개발 서버의 런타임 의존성이 아니다.

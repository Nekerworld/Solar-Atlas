# Sandbox 실행 데이터

저장소 루트에서 `node scripts/dev.mjs`를 실행한다. Sandbox의 프리셋, 초기 질량과 반경, 렌더링 및 물리 상수는 `frontend/src/data/sandbox/presets.js`에 있다. 별 배경과 천체 모델은 브라우저에서 생성한다. 별도의 에셋 다운로드, 외부 레퍼런스 폴더, 데이터베이스 또는 Sandbox 전용 서버가 필요 없다.

궤도 배치와 Velocity Verlet의 참고는 [Orbital Playground](https://github.com/nordinbelkacemi/orbital-playground) (2b457e8)다. [Gravitas](https://gravitas-kappa.vercel.app/) (7b49a57)의 프리셋, 에디터, 관측 지표를 참고했다. 런타임 코드와 가상 프리셋은 Solar Atlas에서 구현한다.

시뮬레이션 단위는 AU, yr, M☉다. 가상 프리셋은 예제 장면이고 천체 크기는 보기 쉽게 확대한다. 물리는 반경과 고정 스텝을 사용하며 인접한 천체에서 완화 길이 0.001 AU가 힘에 영향을 준다.


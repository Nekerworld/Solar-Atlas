# D2 초기 탐사선 · 췌차오

상태 · 조사 및 교체 전 스냅샷 완료.

- 첨부 사진 8개 구역에서 네 기체의 재질·형태를 확인했다. 매리너는 팔각 금속 본체/4장 전지판/태양압력 날개/타원 접시/긴 막대, 루나 3은 은색 원통형 밀폐체/외장 전지/채찍, 익스플로러는 가늘고 긴 검은 계기부/백색 줄/은색 로켓/4개 안테나, 췌차오는 금색 상자/검은 전지판/망형 우산/긴 안테나다.
- 매리너 [NASA 사양](https://nssdc.gsfc.nasa.gov/planetary/mars/m4spec.html), [NASA 역사](https://www.nasa.gov/history/55-years-ago-mariner-4-first-to-explore-mars/), [JPL 안테나 보고서](https://ntrs.nasa.gov/api/citations/19680016782/downloads/19680016782.pdf), [JPL 접시 치수](https://ntrs.nasa.gov/api/citations/19660017576/downloads/19660017576.pdf) — 전개폭 6.88 m, 높이 2.89 m, 접시 1.168×0.538 m 고정.
- 루나 3 [NASA 기록](https://ntrs.nasa.gov/api/citations/19700012121/downloads/19700012121.pdf#page=76), [외형 및 치수](https://www.thespacereview.com/archive/4868-1.html) — 길이 1.30 m, 주 원통 0.95 m, 전지 링 1.20 m.
- 익스플로러 1 [NASA](https://www.nasa.gov/missions/explorer/explorer-1-fast-facts/), [NASA 기체 설명](https://science.nasa.gov/mission/explorer-1/about/) — 2.03 m 길이, 0.159 m 지름, 계기부 약 0.95 m, 4개 유연 채찍.
- 췌차오 [제작진 논문](https://spj.science.org/doi/10.34133/2021/3471608), [기술 사양](https://www.sciengine.com/doi/10.1360/N092018-00375), [ASTRON NCLE](https://www.astron.nl/dailyimage/main.php?date=20170704) — 1.4×1.4×0.85 m 본체, 4.2 m 고정 접시, 전지판 2장, 5 m 명목 안테나 3개.
- 교체 전 전체 노드 이름, 부모, 세계 및 로컬 원점, 회전, 정점 경계는 %TEMP%/D2-early-queqiao-before.json에 저장. GLB XYZ 크기(m) 매리너 3.422426×0.928600×3.417800, 루나 1.566864×1.300000×1.566864, 익스플로러 0.878788×2.030000×0.878788, 췌차오 5.281722×2.787000×4.200000. 원점은 모두 0,0,0. 실제 치수로 복원되는 누락 부품 때문에 전개 경계가 달라질 예정.
- 다음: 제작 스크립트 작성 후 직접 GLB 저장, 재임포트/사진 대조/가동 확인.
- 제작 스크립트 4종과 공통 보조 함수 초안 완료. 다음은 첫 GLB 출력.
- STOP 파일 확인으로 중단. 기존 GLB/SOURCE 4쌍은 아직 교체하지 않았다. 스크립트 초안은 scripts/blender/chronicle/mariner_4.py, luna_3.py, explorer_1.py, queqiao.py 및 early_queqiao_common.py에 저장했다.
- 다음 작업은 STOP 해제 후 스크립트 실행 전 검토(췌차오의 망 삼각형 예산 15,000 이하 조정, 매리너 날개 가동 구현 포함), 최종 경로에 직접 출력, 재임포트·사진 대조 렌더·가동 간섭 검사 및 지정 Vitest 실행이다. 기존 GLB 스냅샷은 %TEMP%/D2-early-queqiao-before.json에 있다. 현재 완료 상태가 아니다.

## Claude 마무리 (2026-12-23)
스크립트에 공용 모듈 경로를 넣고 네 개를 출력했다. 췌차오는 망을 성기게 해 예산에 맞췄다. 의미 노드와 원점 유지, 췌차오 전지판 교차 0회. 매리너 4 날개는 ±45°까지 교차 0회, 75°부터 몸체와 닿는다. 루나 3의 낱장 전지 노드 8개는 하나로 합쳐졌다. 렌더를 첨부 사진과 비교해 통과.

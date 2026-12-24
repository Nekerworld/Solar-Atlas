# B3 하마기르 브리지트 · 우메라 LA-5B

상태 — 제작·자체 검수 완료. 다음은 검수자 확인과 앱 연결이다.

| 신규 GLB | 임무 | 삼각형 | 바이트 | 지면 Y / 작업면 Y |
| --- | --- | ---: | ---: | --- |
| ground/hammaguir_brigitte.glb | 1965-11-26 아스테릭스 / 디아망 A | 7,676 | 408,260 | −1.65 / −1.42 m |
| ground/woomera_lc5b.glb | 1971-10-28 프로스페로 / 블랙 애로우 R3 | 6,070 | 322,488 | −6.65 / −2.45 m |

각 파일 옆의 SOURCE에 출처, 참고 치수, 노드 관계, 추정 항목을 기록했다. 두 모델은 Blender 5.3.1에서 'scripts/blender/chronicle/b3_hammaguir_woomera.py'를 실행해 재생성한다. '-- --review <임시 폴더>'로 재임포트·단면·렌더를 다시 검사할 수 있다.

## 자료와 추정

- 브리지트 — 초기 디아망 발사장 기록의 평탄한 사막 부지와 개방 격자식 레일 정비탑을 반영했다. 자료의 디아망 A 높이는 18.942 m, 1단 지름은 1.40 m다. 추정은 콘크리트 구획, 레일 간격, 네 다리 발사 받침·개구부·도색, 마스트의 격자·높이·색, 연결 암 하나의 경첩·접속 높이·회전량, 정비탑의 21.6 m 높이·작업층·색·이동 거리, 설비함이다. 정비탑과 레일 끝이 함께 보이는 1965년 측면 사진, 발사 받침과 마스트의 접속부 및 색이 보이는 사진이 있으면 좁힐 수 있다. [Moulin, 63·70–71쪽](https://epizodsspace.airbase.ru/bibl/inostr-yazyki/iaa/2001/Moulin_A-1_The_First_French_Satellite.pdf#page=23), [CNES](https://cnes.fr/actualites/y-60-ans-lavenement-de-france-spatiale-diamant-asterix), [COMAERO](https://fr.scribd.com/document/538068958/005251813)
- 우메라 — 첨부 왼쪽 아래 전시 사진에서 1단 폭 약 25 px, 격자 받침 폭 약 42 px·높이 약 31 px, 마스트 높이 약 166 px. 지름 2 m를 기준으로 약 3.4 m 폭·2.5 m 높이의 밝은 격자 받침, 약 13 m의 가는 밝은 마스트, 상부 처짐이 보이는 연결선 하나를 반영했다. 전시 원판이 있던 자리는 실제 부지의 콘크리트와 절벽 가장자리로 구성했다. 추정은 절벽 형상·단차·색, 화염 통로·난간, 접촉 링, 마스트의 상세 기울기와 암 경첩·접속 높이·각도, 정비탑의 15.4 m 높이·상단 폭·작업층·색·이동 거리, 설비함이다. 실제 LA-5B의 절벽·정비탑·레일 전체가 함께 보이는 측면 사진과 받침·마스트의 근접 컬러 사진이 필요하다. [당시 Woomera Range 기술 기사 재록](https://aventure-des-fusees-europa.blog4ever.com/articles/the-woomera-range-in-1962), [Science Museum Group, R3 사진 Fig. 7](https://journal.sciencemuseum.ac.uk/article/black-arrow-r4-the-object-behind-the-screen/), [UK Space Agency, 28쪽](https://assets.publishing.service.gov.uk/media/5a7e17dfe5274a2e8ab45cc2/space-uk-issue-34.pdf#page=28)

## 연결 기준과 가동

- 두 GLB 모두 'attach_vehicle', 'launch_mount', 'apron' 원점은 (0, 0, 0)이다. 'launchers/hangar/diamant_a.glb' / 'black_arrow.glb'의 원래 장착 위치·회전을 사용한다. 받침 윗면 Y=0, 노즐 끝은 윗면 아래 개구부에 위치한다. 'tower'는 고정 마스트이며 +X 방향이다. 앱의 외부 지면은 위 표의 최저 Y를 사용한다. 우메라의 절벽 옆면은 최저 Y까지 내려간다.
- 브리지트 — 'tower' (1.94, −1.42, 0). 'mst' 레일 접촉 원점 (−22.60, −1.26, 0). 정비 위치에서 축 −X로 18 m 철수하며, 파일은 철수 상태라 정비 위치는 파일 기준 +X 18 m. 'service_arm_0'의 경첩은 모델 좌표 (1.67, 8.96, 0), 부모 'tower' 기준 (−0.27, 10.38, 0). +Y축 0° 연결, +87° 철수.
- 우메라 — 'tower' (2.30, −2.45, 0). 'mst' 레일 접촉 원점 (−18.00, −2.29, 0). 정비 위치에서 축 −X로 14 m 철수하며, 파일은 철수 상태라 정비 위치는 파일 기준 +X 14 m. 'service_arm_0' 경첩은 모델 좌표 (2.64, 9.54, 0), 부모 기준 (0.34, 11.99, 0). +Y축 0° 연결, +88° 철수.
- 파일 기본값은 팔 연결·탑 철수다. 이륙 전에 팔을 철수한다. 숨길 노드는 없다. 별도 기립 장치의 외형과 동작은 자료에서 확인되지 않아 'strongback'을 생략했다. 두 파일 모두 신규이며 비교할 기존 발사대 노드는 없다.

## 검수

- 로켓과 패드를 각각 GLB에서 재임포트했다. 브리지트 13개, 우메라 10개 높이의 단면을 정비탑 접근 상태에서 확인했다. 받침 윗면 접촉 외에는 겹침이 없었다. 정비탑은 0.25 m 간격, 연결 팔은 1° 간격, 팔 철수 후 상승은 0.025–25.025 m에서 0.10 m 간격으로 검사했다. 단·페어링의 축 방향 경계도 이어진다. 디아망 A는 9.53·14.40·16.10 m, 블랙 애로우는 6.90·10.36 m.
- 정면·측면·위·사선과 받침 확대를 합쳐 봤다. 우메라는 전시 사진과 비슷한 각도를 추가해 격자 받침과 마스트를 나란히 확인했다. 브리지트는 같은 방향의 1965년 사진을 확보하지 못해 시대 자료에서 확인되는 실루엣을 기준으로 검수했다. 두 탑의 발판을 로켓에 더 가깝게 조정한 후 재검사했다. 합본은 '%TEMP%/b3-hammaguir-woomera/'에 있다.
- 'chronicleLaunchers.test.js'와 'chroniclePanelRigs.test.js' 99개 통과.

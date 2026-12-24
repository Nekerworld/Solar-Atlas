# G 델타 II 7925 · 7925H · 7426

## 조사와 교체 전 상태

- STOP 없음. 항목 범위는 지정된 GLB 3개, 그 SOURCE 3개, 단일 delta_ii.py다. 교체 전 L.nodes의 전체 이름·직계 부모·로컬 원점과 중복 이름을 %TEMP%/delta-ii-review/before.json에 보관했다. 세 기본 노드는 내부 Delta_II_7925의 직계 자식이다. 7925H/7426은 같은 이름의 바깥 형식 루트가 있다. stage1=0, stage2=25.70 m, stage3=31.36 m(7925 계열), payload=33.64 m. 7426은 원점의 빈 stage3과 높이 32.73 m에 실제 Star 37FM을 가진 stage3.001이 있다. 페어링 원래 원점은 중앙의 Y=33.43 m다.
- 첨부 사진에서 청록 동체와 흰 띠·사각형, 흰 원통 하부와 넓고 세로 결이 있는 어깨, 둥근 원뿔을 확인했다. Kepler 개방 사진은 내부 표면과 단 배치 참고다. 실제 Kepler는 10L을 사용했다. 이 세 공유 에셋에는 요청한 9.5 ft 외형을 적용한다. [Kepler 보도자료](https://www.jpl.nasa.gov/news/press_kits/Kepler-presskit-2-19-smfile.pdf#page=12)
- 제작사 가이드에서 코어 2.438 m, 페어링 2.896 × 8.488 m, GEM-40/46, 6+3 및 4+0 부스터 구성을 확인했다. 7426 형상과 Star 37FM은 NASA 자료로 확인했다. 7400 도해·SMAP 사진의 네 위치는 80° 세 구간과 120° 한 구간이다. 첨부 Stardust 사진은 보이는 부스터 간격과 일치하며 발사대 기준 절대 방위는 추정한다. [ULA §§1.2, 3.2](https://www.ulalaunch.com/docs/default-source/rockets/deltaiipayloadplannersguide2007.pdf#page=30) · [NASA Stardust Fig. 2-7](https://netspublic.grc.nasa.gov/main/Stardust%20FEA-3-1998.pdf#page=54) · [7400 상면 도해와 사진](https://space.stackexchange.com/questions/8083/why-were-delta-ii-srbs-asymmetrically-mounted) · [Northrop Grumman GEM 외형 치수](https://cdn.northropgrumman.com/-/media/wp-content/uploads/GEM-Motor-Series.pdf#page=2)
- 다음 할 일은 스크립트 작성, 첫 GLB 출력, 노드 비교, SLC-17 및 페어링·탑재체 형상 검증, 사진 대조다.

## 제작 스크립트
- scripts/blender/chronicle/delta_ii.py에 3종 제작 초안을 작성했다. 8.488 m 이중벽 페어링, 분리되는 1·2·3단, STAR 48B/37FM, GEM-40/46, 도장 및 노즐 메시를 정의했다.
- 다음 단계는 최종 경로 직접 출력과 정량·렌더 검사다.

## 첫 GLB
- 지정된 최종 경로에 직접 출력했다. 7925 28,772면 / 669,240 B, 7925H 28,772면 / 669,280 B, 7426 21,872면 / 534,440 B. SOURCE 3개도 함께 출력됐다.
- 다음 단계는 원점 비교, GLB 재임포트, 단 분리와 발사대 실측, 사진 각도 대조다.

## 정량 검증
- 세 파일 Blender 재임포트 및 이름 고유성 통과. 같은 이름·부모·로컬 원점은 7925 26개, 7925H 27개, 7426 15개다. 유지한 노드의 부모 변경 없음. 7426에서 미사용 부스터와 자식 15개 및 stage3.001 이름을 제거했다. 이동량의 상세 목록은 최종 기록에 적는다.
- 팁 Y=39 m, 최저 노즐 Y=−0.14 m. SLC-17을 원점에 함께 불러 팔·케이블 0–90°(5° 간격), 받침 철수 3점, 정비탑 7점, 상승 11점에서 삼각형 교차가 없음을 확인했다. 닫힌 접합부에 1 mm 이격을 적용한 수정판에서 페어링 개방 5각도의 교차도 해소됐다. 지름 2.5 m × 3 m부터 높이 4 m에 이르러 지름 1.76 m로 좁아지는 탑재체 검증 외피가 안벽과 최소 40 mm 떨어진다.
- 지정 Vitest 2개 파일 132개 통과. 임시 폴더에 렌더 8장과 comparison.json이 있다. 다음 단계는 사진 대조와 최종 기록이다.

## 렌더 대조
- %TEMP%/delta-ii-review/comparison.jpg에서 Stardust 정면, Opportunity 정면·상부, Kepler 페어링 개방 사진을 대응 렌더와 나란히 확인했다. 7426 상면에서 4개 부스터와 넓은 간격을 확인했다. 7925 분리 렌더에서 단 상부 마감과 노즐, 7925H 조립 렌더에서 탑과 케이블을 확인했다.
- 실제 three.js GLTFLoader로 세 로켓을 파싱해 단·부스터·페어링·빈 payload 이름, 부스터 수와 전체 높이를 확인했다. 현재 탐사선 GLB는 전개 상태 자산이다. 위 여유 검증은 발사용 외피 기준이다. 다음 단계는 최종 SOURCE 재출력과 변경 확인이다.

## 완료 · 인계

| 교체 경로 | 삼각형 | 바이트 | 임무 |
|---|---:|---:|---|
| library/delta_ii/delta_ii_7925.glb | 28,772 | 669,240 | 패스파인더, 스피릿, 딥 임팩트, 피닉스, 케플러 |
| library/audit_fixes/delta_ii_7925h.glb | 28,772 | 669,284 | 메신저, 돈, 오퍼튜니티 |
| library/audit_fixes/delta_ii_7426.glb | 21,872 | 534,440 | 스타더스트 |

- 같은 경로의 SOURCE도 갱신했다. 재생성은 Blender 5.3.1 백그라운드에서 scripts/blender/chronicle/delta_ii.py를 실행한다. 마지막 재출력 GLB의 SHA-256은 검수 렌더를 만든 판과 동일하다. 지시서의 Vitest 132개 통과. 후속 제작 없음.
- 세 형식의 stage1 Y=0, stage2 Y=25.70, payload Y=33.64 m다. 7925 계열 stage3 Y=31.36 m와 engine_s0_0, engine_s1_0, engine_s2_0의 로컬 원점은 유지했다. 7426 stage3에는 기존 실제 모터(stage3.001)의 Y=32.73 m 원점을 이관했다. engine_s2_0은 로컬 Y=0에서 −1.92 m로 내려 노즐 위치를 3단 하부 Y=30.81 m에 두었다. GLTFLoader에서 stage3이 하나만 존재한다.
- 부스터 원점 반지름은 GEM-40이 1.680 → 1.735 m, GEM-46이 1.756 → 1.8112 m다. 실측 지름의 코어와 케이싱이 교차하지 않게 했다. 7925 계열은 기존 40° 간격 슬롯에서 2↔6, 5↔7을 교환해 공중 점화 6–8번이 120° 간격이 되도록 했다. 7426은 Blender 기준 45°·135°·225°·315°에서 45°·125°·205°·285°로 바꾸었다. 기존 attach_booster_N과 engine_booster_N 로컬 원점은 유지했다. Heavy에 있던 부모 스케일은 실제 치수의 메시로 구현해 전역 attach 높이는 9.916 → 8.775 m, 노즐 기준은 −0.158 → −0.14 m다.
- fairing_L/R 원점은 (0, 33.43, 0)에서 (±1.219, 30.512, 0) m로 이동했다. 가동은 GLB Z축의 왼쪽 −방향, 오른쪽 +방향으로 0 → 71.62°다. 앱이 쓰는 외곽 피벗과 방향도 SOURCE에 기록했다. 받침·팔·탑의 이동 보정은 0 m다.
- 추정 부위는 7426의 발사대 기준 절대 방위, 기체 뒷면 도장·세부 판넬, 페어링 코 곡률과 안벽 색, 보조 탱크·장착구·노즐 형상, 공중 점화 부스터 케이싱 높이, 상단 내부와 탑재체 어댑터다. 9.5 ft 공유 페어링이라 Kepler의 실제 10L 외형과 차이가 있다. 탑재체 여유는 발사용 외피에 대해 확인했으며 기존 전개 탐사선 GLB를 그대로 넣는 검사는 범위 밖이다.

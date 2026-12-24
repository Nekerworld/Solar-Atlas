# Solar Atlas 크로니클 3D 모델 제작·보강 작업

## 1. 배경
Solar Atlas는 Vue 3 + three.js(r140) 웹앱이다. 크로니클 모드는 실제 우주 임무 약 135개를 발사부터 착륙까지 3D로 재현한다.
모델은 `frontend/public/assets/models/chronicle/`의 GLB를 쓴다. 전용 모델이 없으면 코드가 만든 단순 도형이나 다른 기체의 모델로 대신한다.
이 작업의 목표는 두 가지다.
- 빠진 모델을 새로 만든다.
- 실물과 다르거나 지나치게 단순한 모델을 교체한다.
앱 코드에 연결하는 일은 다른 담당자가 한다. 너는 모델 파일과 출처 문서만 만든다.

진행 방식: 메시지로 지정된 항목만 작업하고 8장 형식으로 보고한 뒤 멈춘다. 여러 Codex 스레드가 동시에 다른 항목을 만들 수 있으므로, 지정받지 않은 파일은 고치지 않는다.
검수: 묶음마다 Claude가 파일을 검사하고 렌더링해 본다. 문제가 있으면 먼저 "왜 이렇게 만들었는지, 의도인지 실수인지"를 묻는다. 그 질문에는 파일을 고치지 말고 근거와 함께 답한다. 의도였다면 자료를 제시한다. 수정은 그다음 메시지에서 한다.
참고: `docs/codex/chronicle-landing-models.md`는 이전 모델 작업 지시서다. 그 문서의 항목은 이미 파일로 있으니 다시 만들지 않는다.

## 2. 작업 범위
수정해도 되는 곳
- `frontend/public/assets/models/chronicle/` 아래의 `.glb`, `.SOURCE.json`
- `frontend/public/assets/models/natural/` 아래의 새 소천체 폴더와 `CREDITS.html` (묶음 E만)
- `scripts/blender/chronicle/` (새 폴더, 제작 스크립트 보관용)
- `docs/codex/chronicle-models/<항목>.md` (진행 기록)

하지 말 것
- `frontend/src/`, `backend/`, 테스트, `HANDOFF.md`, `README.md` 수정
- `frontend/dist`, `frontend/.static-test` 수정 (빌드 복사본)
- git add / commit / push
- `.env` 파일 열람
- 작업 트리에 이미 있는 다른 변경을 되돌리기

토큰 절약 (한도 대부분이 앞선 대화를 단계마다 다시 읽는 데 쓰인다. 단계 수와 대화 길이를 줄인다)
- 관련된 확인은 명령 하나로 묶어 실행한다. 파일 전체, 노드 전체 목록, 긴 로그를 출력하지 말고 필요한 줄만 출력한다.
- 스크립트는 한 번에 끝까지 쓴 뒤 실행하고, 고칠 것을 모아서 한 번에 고친다.
- 렌더링은 여러 각도를 이미지 한 장으로 합쳐 본다. 품질 검사(치수, 원점, 간섭, 렌더 확인)를 생략하지는 않는다.

파일 저장
- 결과 GLB와 SOURCE는 최종 경로에 직접 쓴다(`write_bytes`, `write_text`, `shutil.copyfile`). 임시 폴더에서 만든 파일을 `replace`, `move`, `rename`으로 옮기지 않는다. 샌드박스 임시 폴더의 권한이 따라와 사용자와 앱이 파일을 열 수 없게 된다.

이어받기 (사용량 제한으로 언제든 중단될 수 있다. 다음 스레드는 다른 계정이라 이 대화를 볼 수 없다)
- 시작할 때 `docs/codex/chronicle-models/PROGRESS.md`(전체 현황, Claude가 관리)와 `docs/codex/chronicle-models/<항목>.md`(항목별 기록)를 읽는다. 기록이 있으면 조사와 완성된 단계를 되풀이하지 말고 "다음 할 일"부터 이어서 한다.
- 항목마다 `docs/codex/chronicle-models/<항목>.md`를 직접 쓴다. 조사 끝, 스크립트 초안, 첫 GLB, 렌더 확인, 완료처럼 단계가 끝날 때마다 바로 갱신한다. 짧게 쓰되 확정한 치수와 출처 URL, 만든 파일, 정한 이유, 남은 문제, 다음 할 일이 있어야 한다.
- 제작 스크립트는 임시 폴더가 아니라 처음부터 `scripts/blender/chronicle/`에 쓴다. 스크립트만 다시 실행하면 같은 GLB가 나와야 한다.
- 단계 사이마다 `docs/codex/chronicle-models/STOP` 파일이 있는지 확인한다. 있으면 새 단계를 시작하지 말고, 깨진 GLB를 남기지 않게 정리한 뒤 항목 기록을 갱신하고 바로 끝낸다. STOP 파일은 지우지 않는다.

작업 환경 (2026-12-22 검증)
- Blender 5.3.1: "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 3 --python <스크립트> -- <인자>
- 항상 백그라운드(-b)로 실행한다. 창을 띄우는 Blender, Blender MCP, computer-use는 쓰지 않는다. 다른 사람이 띄운 프로세스를 끄지 않는다.
- GLB 내보내기는 export_yup=True, export_apply=True. Blender에서는 +Z를 위로 만들면 파일에서 +Y가 위가 된다.
- 제작 스크립트는 `scripts/blender/chronicle/<모델 이름>.py`. 공용 함수는 `_lib.py`에 있다. `_lib.py`는 고치라고 지정받은 스레드만 고친다.
- 임시 산출물과 렌더링 이미지는 시스템 임시 폴더에 둔다.

## 3. 제작 규칙
좌표와 크기
- 단위는 m, 실제 크기. +Y가 위쪽이자 발사 방향이다.
- 발사체: 1단 바닥 중심이 원점.
- 발사대: `attach_vehicle` 노드를 (0,0,0)에 둔다. 발사체 바닥 중심이 놓이는 점이다. 발사탑은 기존 발사대처럼 기본 +X 쪽에 두고, 실제 방위를 확인했으면 SOURCE에 적는다.
- 발사대의 지면: 앱은 발사대 GLB의 가장 낮은 y를 주변 땅 높이로 쓰고 그 높이에 불투명한 땅을 그린다. 그래서 (1) 숨은 기초나 말뚝을 땅 아래로 내리지 않는다. (2) 화염 구덩이처럼 지면보다 파인 곳이 있으면 발사대 부지의 옆면 벽을 구덩이 바닥 높이까지 내려 떠 보이지 않게 한다(`library/r7/gagarin_start.glb` 방식). (3) SOURCE에 지면 높이를 적는다.
- 착륙선·로버: 발이나 바퀴가 닿는 면이 y=0.
- 기존 파일을 교체할 때는 원점, 축, 실제 크기 기준을 그대로 유지한다.

노드
- 코드는 노드를 정확한 이름으로 찾는다. 기존 파일의 이름, 부모 관계, 원점을 유지하고 필요한 노드는 추가만 한다.
- 교체 작업은 먼저 아래 명령으로 기존 노드 목록을 저장하고, 작업 뒤 빠진 의미 노드가 없는지 비교한다.
  node -e 'const b=require("fs").readFileSync(process.argv[1]);const n=b.readUInt32LE(12);const j=JSON.parse(b.slice(20,20+n));console.log(j.nodes.map(x=>x.name).join("\n"))' <파일.glb>
- "의미 노드"는 stage1, array_0, hga, leg_0, attach_* 같은 이름이다. "Structural bay.003"처럼 장식용 메시 이름은 유지하지 않아도 된다.
- 새 노드 이름은 소문자 snake_case. 공백과 `[ ] . : /`를 쓰지 않는다. GLTFLoader가 공백을 `_`로 바꾸고 나머지는 지운다.
- 움직이거나 떨어지는 부품은 독립 노드로 만들고 원점을 경첩이나 분리면에 둔다. 가동 범위는 SOURCE의 `articulation`에 적는다.
  예: "leg_0": {"axis":[1,0,0],"retracted_deg":0,"deployed_deg":110}

공통 이름
- 발사체: stage1…N, booster_0…, fairing_L, fairing_R, payload, les 또는 escape_tower
- 탐사선: bus, hga, array_0…, 안테나·붐·캡슐은 개별 노드
- 착륙: heatshield, backshell, chute, bridle, cruise_stage, lander, leg_0…, petal_0…, rover_ramp

형상과 재질
- 직접 만든 메시만 쓴다. 외부 메시, 텍스처, 로고 파일을 넣지 않는다. 예외는 묶음 E의 공개 관측 형상 자료뿐이다.
- PBR 재질을 쓴다. 금색 상자 + 파란 판 조합을 모든 탐사선에 반복하지 말고 실제 사진의 재질을 구분한다(금색/은색/검은 단열재, 흰 방열판, 태양전지 격자, 맨 금속 등).
- 재질 색은 순백(1,1,1)이나 순흑을 피한다. 겹친 면은 같은 평면에 두지 말고 실제로 떼거나 합친다(깜빡임 방지).
- 가까이서도 보인다. 실루엣을 결정하는 부품(안테나, 트러스, 노즐, 다리, 계기 붐)을 먼저 정확히 만든다.

성능
- 삼각형 예산: 발사대 5천~2만 / 발사체 1만~4만 / 탐사선·착륙선 5천~1만5천 / 큐브샛 1천~3천 / 셔틀 약 4만 / 소천체 1만~2만
- 의미 노드 하나 안에서 재질이 같은 고정 메시는 합쳐 그리기 호출을 줄인다.
- 새 텍스처가 꼭 필요하면 1024px 이하로 GLB에 포함한다.
- 압축은 비압축 또는 Draco만 쓴다(앱에 Draco 디코더가 있다).

자료 조사
- 아래에 적은 수치와 외형 설명은 출발점이다. 제작 전에 우주기관, 제작사, 논문 같은 1차 자료로 확인하고, 다르면 자료를 따른 뒤 보고한다.
- 임무 당시의 형상을 만든다. 같은 이름의 후기형이나 현재 모습을 쓰지 않는다.
- 확인하지 못한 치수는 추정하되 SOURCE에 추정이라고 적는다.

SOURCE.json
- 새로 만들거나 교체한 GLB마다 같은 이름의 `.SOURCE.json`을 둔다. 형식은 기존 파일을 따른다(예: `library/payloads/shenzhou_5.SOURCE.json`).
- 필수 내용: 모델명, 삼각형 수, 참고 자료 URL, author "Solar Atlas project", license "Original exterior meshes.", reference_dimensions_m, articulation, 단순화·추정한 부분.

아래 경로는 따로 적지 않으면 `frontend/public/assets/models/chronicle/` 기준이다.

## 4. 새로 만들 모델

### 묶음 A. 전용 모델이 없어 다른 기체로 대신하는 것 (최우선)
A1. 새턴 IB — `launchers/saturn-ib-skylab.glb`
- 쓰임: 스카이랩 승무원 발사(1973). 지금 전용 모델이 없다.
- S-IB 1단(탱크 묶음 형태, H-1 엔진 8기, 핀), S-IVB, 아폴로 CSM, 비상탈출탑. 전체 약 68 m.
- 노드: stage1, stage2, payload, les. 우주선부 이름은 `launchers/saturn-v.glb`의 노드 목록을 보고 맞춘다.

A2. 39B 발사대, 새턴 IB용 — `ground/lc39b-saturn-ib.glb`
- 새턴 IB를 높이 올려놓은 받침대("milkstool")와 이동식 발사대, 발사탑. 형태 참고: `ground/lc39a-lut.glb`.
- `attach_vehicle`은 받침대 윗면이다. 탑의 회전 팔은 swing_arm_N으로 분리한다.

A3. 엔데버 — `launchers/shuttle-endeavour.glb`
- 쓰임: STS-61, 88, 97, 130, 134. 지금은 아틀란티스 모델을 쓴다.
- `launchers/shuttle-atlantis.glb`와 노드 이름, 원점, 구조가 같아야 한다. 1993~2011년 OV-105 형상(드래그 슈트 포함).
- 기체 이름은 코드가 붙인다. 동체와 날개에 이름을 넣지 않는다.

A4. 챌린저 — `launchers/shuttle-challenger.glb`
- 쓰임: STS-51-L(1986). 지금은 아틀란티스 선체에 이름만 바꿔 쓴다.
- 1986년 OV-099의 타일 색 배치. 드래그 슈트는 없다. 나머지 조건은 A3과 같다.

A5. 멍톈 모듈 — `library/payloads/mengtian.glb`
- 형식은 `library/payloads/wentian.glb`를 따른다(array_0, array_1, port_dock). 화물 에어록과 노출 실험부를 구분한다. 길이 약 17.9 m.

A6. 아제나 표적기 발사체 — `library/early_missions/atlas_slv3_agena_gatv.glb`
- 쓰임: 제미니 8호 표적기 발사(1966-03-16). 지금은 매리너 4호용 아틀라스-아제나 D를 쓴다.
- 노드는 `library/early_missions/atlas_agena_d.glb`를 따르고, 위쪽은 `library/audit_fixes/gemini_8_gatv.glb`와 맞춘다.

A7. 구형 소유스와 프로그레스
- `library/iss_additional/soyuz_tm.glb`: 소유스 TM-31(2000)
- `library/iss_additional/progress_m.glb`: 프로그레스 M-34(1997)
- `library/payloads/soyuz_7k_oks.glb`: 소유스 11호(1971)
- 노드는 `soyuz_ms.glb` / `progress_ms.glb`를 따른다(dock, orbital_module, descent_module 또는 cargo_module, service_module, array_0, array_1).

A8. 낙하산 추가 — `library/recovery/capsule_parachutes_2.glb`
- soyuz_drogue, soyuz_main, shenzhou_drogue, shenzhou_main. 지금은 오리온과 드래건 낙하산을 빌려 쓴다.
- `library/recovery/capsule_parachutes.glb`와 규칙이 같다. 줄이 모이는 점이 원점이고, 각 루트를 따로 복제할 수 있어야 한다. 이 기존 파일은 루트 스케일이 0이고 1로 바꿔 펼친다.
- 소유스 주 낙하산은 약 1,000 m²의 주황·흰색, 선저우는 약 1,200 m²의 붉은색·흰색이다. 무늬는 사진으로 확인한다.

### 묶음 B. 발사대 (지금은 모든 곳에 같은 범용 발사대가 나온다)
공통 노드: attach_vehicle, tower, 움직이는 팔(service_arm_N / umbilical_N / support_arm_N), 이동식 정비탑이 있으면 mst.
콘크리트 판 하나에 격자탑 하나를 세운 형태로 끝내지 않는다. 화염 배출로, 고정대, 급유·전원 연결부, 낙뢰탑, 정비탑 등 발사장마다 다른 특징이 보여야 한다. 넓은 지면은 코드가 그리므로 발사대 반경 약 100 m 안만 만든다.

B1. 여러 임무가 함께 쓰는 곳 (먼저)
- `ground/baikonur_proton.glb`: 살류트 1, 미르 모듈들, ISS 자랴·즈베즈다, 루나 16, 루노호트 1, 마르스 3, 베네라 9·13, 베가 1, 스펙트르-RG. 81번과 200번 발사장을 대표하는 하나로 만든다.
- `ground/cape_lc36.glb`: 아틀라스-센타우르. 서베이어 1, 매리너 9, 파이어니어 10, 파이어니어 비너스.
- `ground/cape_lc41_titan.glb`: 타이탄 IIIE. 바이킹 1·2, 보이저 1·2. 지금의 `cape_slc41.glb`는 아틀라스 V용이다.
- `ground/cape_slc17.glb`: 델타 II. 패스파인더, 스타더스트, 스피릿, 오퍼튜니티, 메신저, 딥 임팩트, 피닉스, 돈, 케플러.
- `ground/cape_slc40_falcon.glb`: 팰컨 9. 드래건 C2, falcon9-landing, 베레시트, 다누리, 헤라. 운반·기립 장치를 strongback 노드로 분리한다.
- `ground/ksc_lc39a_falcon.glb`: 팰컨 헤비 시험 비행, 크루 드래건 데모-2, 인스피레이션 4, 프시케, 유로파 클리퍼. strongback과 crew_access_arm을 분리한다.

B2. 임무 한두 개가 쓰는 곳
- `ground/cape_slc40_titan.glb`: 카시니(1997, 타이탄 IVB)
- `ground/cape_slc37_delta4.glb`: 파커(델타 IV 헤비)
- `ground/vandenberg_slc3e.glb`: 인사이트(아틀라스 V)
- `ground/vandenberg_slc4e.glb`: DART(팰컨 9)
- `ground/kourou_ela1.glb`: 아리안 1, 지오토
- `ground/uchinoura_m3s2.glb`: 사키가케·스이세이(경사 발사대)
- `ground/cape_lc26.glb`: 익스플로러 1
- `ground/cape_lc5.glb`: 프리덤 7
- `ground/cape_lc12.glb`: 매리너 4

B3. 각국의 첫 위성과 민간 발사장
- `ground/peenemunde_p7.glb`(V-2), `hammaguir_brigitte.glb`(아스테릭스), `kagoshima_lambda.glb`(오스미), `jiuquan_dfh1.glb`(둥팡훙 1), `woomera_lc5b.glb`(프로스페로), `kapustin_yar_107.glb`(아리아바타), `sriharikota_slv.glb`(SLV-3), `palmachim_shavit.glb`(오페크 1), `vandenberg_576e.glb`(아리랑 1, 토러스), `semnan_safir.glb`(오미드), `sohae.glb`(광명성 3-2), `omelek.glb`(팰컨 1), `mahia_lc1.glb`(일렉트론), `launch_site_one.glb`(뉴 셰퍼드)
- 모두 `ground/` 아래에 둔다. 공개 자료가 적은 곳은 확인된 실루엣만 만들고 세부는 추정으로 적는다.

### 묶음 C. 행성 진입·착륙 장비
C1. 화성 탐사 로버(MER) 착륙 세트 — `library/mars_edl/mer_edl.glb`
- 쓰임: 스피릿, 오퍼튜니티. 지금은 순항단과 진입체를 코드가 단순 도형으로 그린다.
- 노드: cruise_stage, backshell, heatshield, chute, bridle, airbags(부푼 상태), airbags_deflated, lander, petal_0…2, rover_stowed
- 펼친 로버는 `library/payloads/spirit.glb`, `opportunity.glb`를 쓴다. 치수를 맞춘다.

C2. 패스파인더 에어백·낙하산 — `library/mars_edl/pathfinder_edl.glb`
- 기존 `library/delta_ii/mars_pathfinder_sojourner.glb`에 없는 chute, bridle, airbags, airbags_deflated를 만든다. 기존 착륙선과 좌표와 크기를 맞춘다.

C3. 바이킹 진입 세트 — `library/mars_edl/viking_edl.glb`
- bioshield_cap, bioshield_base, backshell, heatshield, chute, lander_stowed(다리 접힘)

C4. 피닉스와 인사이트 진입 세트 — `library/mars_edl/phoenix_edl.glb`, `insight_edl.glb`
- cruise_stage, backshell, heatshield, chute, lander_stowed. 펼친 착륙선은 기존 `library/payloads/phoenix.glb`, `insight.glb`와 치수를 맞춘다.

C5. 톈원 1호 낙하산 — `library/mars_edl/tianwen_1_chute.glb`
- `library/payloads/tianwen_1_entry.glb`에 연결될 크기로 만든다. 부착점은 attach_chute.

C6. 소련 탐사선 진입 장비 — `library/early_missions/venera_9_descent.glb`, `venera_13_descent.glb`, `mars_3_descent.glb`
- 둘로 갈라지는 구형 진입체(shell_top, shell_bottom), 낙하산(chute), 착륙선 접속부. 마르스 3은 원뿔형 방열판이다.

C7. 접은 상태의 착륙선과 탑재체 (지금은 코드가 단순 도형으로 그린다)
- `library/payloads/luna_17_descent.glb`: 루노호트 1 하강단. 앞뒤 경사로 rover_ramp_0…3을 접고 펼 수 있게 한다.
- `library/payloads/stsat_2c.glb`: 나로호 3차 위성
- `library/early_missions/osiris_rex_stowed.glb`: 페어링 안에 접힌 형상
- 창어 4호와 비크람의 다리 접힘은 D1, D2에서 articulation으로 처리한다.

## 5. 기존 모델 교체·보강 (묶음 D)
실제로 화면에 띄워 확인한 결과, 많은 탐사선이 "금색 상자 + 파란 전지판 두 장 + 접시" 수준이다. 같은 경로에 교체하고 의미 노드를 유지한다.

D1. 형태가 실물과 다르거나 다른 기체와 구분되지 않는 것 (먼저)
- `library/china/change_4.glb`와 `library/india/vikram.glb`: 두 모델이 거의 똑같이 생겼다. 창어 4호는 펼친 태양전지판과 위투 2호 경사로가 있는 팔각형 착륙선이며 `library/payloads/change_3.glb`와 같은 계열이다. 비크람은 사다리꼴 몸체, 몸체 부착 전지판, 네 다리, 프라기안 경사로가 특징이다. 다리는 접힘 각도를 articulation에 적는다.
- `library/india/pragyan.glb`, `library/new_missions/pragyan_2.glb`: 상자에 바퀴만 달려 있다. 로커-보기 현가장치와 세워 펼치는 전지판(array_0)을 만든다.
- `library/iss_additional/progress_ms.glb`: `soyuz_ms.glb`와 형상이 완전히 같다. 프로그레스의 화물칸과 급유 구획 형태로 바꾼다.
- `library/delta_ii/messenger.glb`: 앞면을 덮는 큰 세라믹 천 햇빛 가리개와 자력계 붐이 핵심인데 없다. 지금 달린 접시안테나는 실물에 없는 것으로 보이니 확인한다. hga 노드는 남기고 실제 위상배열 안테나 위치로 옮긴다.
- `library/india/mangalyaan.glb`: 전지판이 양쪽에 있다. 실물은 한쪽에 세 장이 이어진 날개다. 확인 후 맞춘다. 없어지는 array 노드는 빈 노드로 남긴다.
- `library/new_missions/venera_9_lander.glb`, `venera_13.glb`: 위쪽 원판이 접시안테나처럼 보인다. 실물은 공기 제동판과 원통형 안테나다. 아래 충격 흡수 고리, 카메라 창, 시료 채취 장치를 구분한다.
- `library/early_missions/giotto.glb`: 매끈한 금색 통이다. 태양전지로 덮인 원통, 기울어진 접시, 삼각 지지대, 아래쪽 이중 먼지 방패가 필요하다.
- `library/new_missions/sakigake.glb`, `suisei.glb`: 태양전지로 덮인 원통형 회전 안정 위성으로 바꾼다. 두 기체의 계기 차이를 반영한다.
- `library/early_missions/osiris_rex.glb`: 접시안테나, 각도를 가진 두 날개, 관절이 있는 TAGSAM 팔, 귀환 캡슐.

D2. 유명해서 가까이 보는데 지나치게 단순한 것
- `probes/webb-orbit-deployed.glb`(882), `probes/webb-launch-stowed.glb`(872): 크로니클의 웹 망원경이 쓰는 파일이다. 육각 거울 18장, 부경 지지대, 층이 분리된 5겹 햇빛 가리개, 본체와 전지판. 코드가 전개 동작에 쓰는 bus, mirror_wing_L/R, primary_mirror, secondary_mirror, secondary_mirror_support, solar_panel_C, solar_array, sunshield_0…4, sunshield_mount, webb의 이름, 부모, 원점을 반드시 유지한다. `library/jwst/`의 두 파일은 화면에서 쓰이지 않으니 건드리지 않는다.
- `library/delta_iv_heavy/parker_solar_probe.glb`(624): 방열판 뒤 트러스, 방열기, 접히는 전지판, 안테나 4개, 자력계 붐.
- `library/cassini_huygens/cassini_huygens.glb`(1848): 4 m 접시, 층으로 된 본체, 주 엔진 2기, 하위헌스, 자력계 붐, 전파 안테나 3개.
- `library/payloads/galileo.glb`, `galileo_tour.glb`, `galileo_stowed.glb`, `galileo_entry.glb`: 덜 펴진 우산형 안테나, RTG 붐 2개, 자력계 붐, 진입체의 방열판과 뒷덮개 분리.
- `library/early_missions/viking_orbiter.glb`, `viking_lander.glb`: 착륙선은 RTG 덮개, 원통형 카메라 2개, 시료 채취 팔, S밴드 접시, 노즐 묶음 3개.
- `library/japan/hayabusa.glb`, `hayabusa2.glb`: 시료 채취 뿔(sampler_horn), 귀환 캡슐(return_capsule), 이온 엔진. 하야부사2는 평면 안테나 2개.
- `library/early_missions/dart.glb`: 말아서 펴는 ROSA 전지판, DRACO 카메라, 평면 안테나, LICIACube 방출함.
- `library/new_missions/bepicolombo.glb`: 전기 추진 모듈(MTM), MPO, 미오, 햇빛 가리개(MOSIF)를 노드로 분리한다.
- `library/early_missions/mariner_4.glb`, `luna_3.glb`, `explorer_1.glb`
- `library/delta_ii/dawn.glb`, `library/payloads/ulysses.glb`, `stardust.glb`, `gaia.glb`, `library/south_korea/danuri.glb`, `library/new_missions/herschel.glb`, `spektr_rg.glb`, `astrosat.glb`, `change_1.glb`, `chandrayaan_2.glb`
- `library/china/queqiao.glb`, `yutu_2.glb`, `library/payloads/mars_3_lander.glb`
- `library/falcon/crew_dragon.glb`(2628): 슈퍼드라코 돌출부, 창, 해치, 트렁크 핀과 몸체 부착 전지. `library/new_missions/dragon_c2_cargo.glb`, `dragon_c2_launch.glb`도 같은 수준으로.
- 귀환 캡슐과 상승선: `library/payloads/change_5_ascent.glb`, `change_6_ascent.glb`(각 520), `change_5_return.glb`, `change_6_return.glb`, `stardust_return.glb`(각 636). 창어 5·6호는 실제로도 거의 같으므로 형상을 공유해도 된다.
- `landers/apollo-lm.glb`(4390): 전체 비율은 좋다. 다리 트러스, 사다리와 플랫폼, RCS, 단열재 질감을 보강한다.

D3. 정거장 모듈 (매끈한 통에 띠만 둘러져 있다)
- `library/mir/`의 mir_core, kvant, kvant2, kristall, spektr, spektr_damaged, priroda, docking_module. 도킹 구, 손잡이, 방열판, 안테나, 계기, 모듈별 전지판 차이. 도킹 포트 위치는 그대로 유지한다.
- `library/iss_additional/soyuz_ms.glb`, `beam.glb`, `library/new_missions/tiangong_1.glb`
- 이 폴더의 leonardo_pmm, nauka, pirs, poisk, prichal, quest, canadarm2는 화면에서 쓰이지 않으므로 하지 않는다.

D4. 기존 발사대 보강 (대부분 같은 콘크리트 판에 격자탑 하나)
- 먼저: `library/r7/gagarin_start.glb`(324). 스푸트니크와 보스토크가 쓰는 대표 장면이다. 튤립형 지지 팔, 급유 마스트, 정비 발판, 거대한 화염 구덩이. attach_vehicle, support_arm_0…3, cable_mast_0/1의 이름과 원점을 유지한다. 코드가 지지 팔을 움직인다.
- 다음: `ground/lc39b-shuttle.glb`, `library/audit_fixes/lc39a_sts1.glb`, `library/sls_orion/sls_mobile_launcher.glb`, `library/starship/mechazilla.glb`와 `mechazilla_recovery.glb`
- 그다음: `library/japan/tanegashima_yoshinobu.glb`, `uchinoura_m.glb`, `library/india/sriharikota_flp.glb`, `sriharikota_slp.glb`, `library/china/xichang_lc2.glb`, `library/payloads/jiuquan_crewed.glb`, `wenchang_cz5.glb`, `library/south_korea/naro_lc1.glb`, `naro_lc2.glb`, `library/ariane_5/ela3.glb`, `library/payloads/kourou_ela2.glb`, `kourou_els.glb`, `cape_lc14.glb`, `cape_lc19.glb`, `cape_slc41.glb`
- 회수 시설: `ground/uss-hornet.glb`(474), `library/falcon/ocisly_recovery.glb`, `jrti_recovery.glb`. 착륙 갑판 높이와 원점은 바꾸지 않는다.

D5. 소형 위성 (마지막)
- `library/early_missions/liciacube.glb`, `library/audit_fixes/`의 mascot, minerva_ii1, minerva_ii2, juventas, milani, icube_q, ten_koh, autcube_2, stars_ao, s80_t, acrimsat, `library/payloads/ratsat.glb`, `library/new_missions/cas500_1.glb`, `khalifasat.glb`, `nilesat_101.glb`, `library/payloads/kompsat_1.glb`, `library/new_missions/ariane_1_l01_payload.glb`, `nuri_1_payload.glb`
- 방출 장면에 쓰이는 노드(cubesat_N 등)는 유지한다. 실제 형상이 단순한 시험용 중량체는 그대로 두고 사유를 보고한다.

D6. 파일 구조 결함 (코드가 임시로 보정 중)
- 프로톤-K 정거장용: `library/early_missions/proton_k.glb`에는 4단(블록 D)이 있다. 정거장 모듈 발사 때 이 단을 숨기면 페어링 아래가 비어, 코드가 페어링을 내려 맞춘다. 기존 파일은 두고 3단형 `library/early_missions/proton_k_station.glb`를 새로 만든다. 노드는 stage1, stage2, stage3, fairing_L, fairing_R, payload와 기존 파일의 해당 이름.
- 우주왕복선 표면 겹침: `launchers/shuttle-atlantis.glb`, `shuttle-discovery.glb`, `library/new_missions/columbia_sts1.glb`, `columbia_sts93.glb`의 타일·방열·단열 패널이 선체와 같은 평면이라 깜빡인다. 코드가 불러올 때 4 cm 밀어낸다. 파일에서 겹친 면을 없애고, 끝나면 코드의 보정을 지울 수 있도록 바뀐 노드 이름을 보고한다. 기존 노드의 원점은 유지한다.
- 같은 셔틀 파일의 착륙장치 격납부가 선체에 파여 있지 않다. 문과 격납부를 만들고 기존 gear 노드의 원점은 유지한다. 이 수정은 A3, A4에도 똑같이 적용한다.

## 6. 소천체 (묶음 E)
지금은 찌그러뜨린 다면체나 구로 그린다. 공개된 관측 형상 자료(NASA PDS 등)가 있으면 변환하고, 없으면 관측된 축 비율로 직접 만든다.
- 대상: Didymos, Dimorphos, Tempel1, Wild2, Dinkinesh, Selam, Donaldjohanson
- 위치: `frontend/public/assets/models/natural/<이름>/scene.glb`
- 축과 크기 정규화는 기존 natural 모델과 `natural/CREDITS.html`의 설명을 따른다. 출처, 라이선스, 관측하지 못한 면의 처리 방법을 CREDITS.html에 추가한다.
- Dimorphos는 DART 충돌 전 형상이다. Selam은 두 덩어리가 붙은 접촉 쌍성이다.
- 재배포할 수 없는 자료는 쓰지 말고 보고한다.
- 67P, Bennu, Itokawa, Ryugu, Vesta, Halley, Arrokoth는 이미 파일이 있다. 다시 만들지 않는다.

## 7. 정리·경량화 (묶음 F, 선택)
F1. SOURCE.json 누락 보충: `launchers/hangar/`에서 eve_unity를 뺀 27개, `library/payloads/` 대부분, `library/falcon/`의 lz1_recovery, lz2_recovery, ocisly_recovery, jrti_recovery, `library/starship/mechazilla_recovery`. 같은 폴더에 공용 출처 문서가 있는지 먼저 확인한다. 근거를 찾을 수 없는 내용은 지어내지 말고 "출처 미확인"으로 적는다.
F2. 무거운 외부 모델 경량화: `../community/tiangong/`(약 110만 삼각형), `../hubble.glb`(약 82만). 라이선스가 수정과 재배포를 허용하는지 확인한 뒤, 원본은 두고 옆에 `-light` 파일을 새로 만든다. 목표 15만 이하, 저작자 표시 유지.
F3. 조사만 하고 보고: `../natural/`의 Davida, Eros, Apophis, Pallas, Sylvia, Psyche, Kleopatra는 삼각형이 적거나 수가 서로 같다. 실제 형상 자료에서 나온 것인지, 더 나은 공개 자료가 있는지 확인한다. 형상 오류로 확정된 것은 아니다.

## 8. 검증과 보고
묶음마다 확인할 것
1. GLB가 오류 없이 열리고, 크기가 실제 치수와 맞는다.
2. 교체한 파일은 기존 의미 노드의 이름, 부모, 원점이 모두 남아 있다(전후 목록 비교).
3. 정면, 측면, 위, 비스듬한 각도로 렌더링해 실물 사진과 비교한다. 이미지는 저장소 밖 임시 폴더에 둔다.
4. 가동 부품을 끝까지 움직여도 몸체를 뚫지 않고, 단과 페어링 사이에 빈틈이 없다.
5. `frontend`에서 실행: npx vitest run tests/unit/chronicleLaunchers.test.js tests/unit/chroniclePanelRigs.test.js

보고 형식
- 파일별 표: 경로 / 신규·교체 / 삼각형 수 / 파일 크기 / 쓰이는 임무
- 의미 노드 이름과 원점, articulation 값
- 코드 담당자가 연결할 때 알아야 할 점(기준 높이, 접힘·펼침 상태, 숨길 노드)
- 기존 의미 노드를 유지했다는 비교 결과
- 추정하거나 단순화한 부분, 이 문서와 자료가 달랐던 부분
- 만들지 못한 항목과 이유, 실행하지 못한 검증

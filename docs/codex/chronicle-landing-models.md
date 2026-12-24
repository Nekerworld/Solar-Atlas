# Codex 작업 지시: 크로니클 "지구 귀환·착륙" 애니메이션용 3D 모델 보강

## 배경
Solar Atlas(Vue 3 + Three.js)의 크로니클 모드는 임무를 3D로 재현한다. 지금은 지구로 돌아오는 장면이 멀리서 본 지구본 위의 점으로만 끝난다. 실제 모델이 재진입하고, 낙하산을 펴고, 착수하거나 활주로에 착륙하는 장면을 만들려고 한다.
애니메이션 코드는 Claude가 따로 맡는다. 이 작업은 **모델(GLB)과 그 메타데이터만** 다룬다.

## 작업 범위와 규칙
- 수정·추가하는 파일은 `frontend/public/assets/models/chronicle/` 아래의 `.glb`와 같은 이름의 `.SOURCE.json`뿐이다.
- `frontend/src/` 코드는 건드리지 않는다. 새 파일의 경로·노드 이름은 이 문서의 이름을 그대로 쓴다. 코드가 그 이름으로 찾는다.
- **기존 노드 이름, 원점, 축, 배율을 바꾸지 않는다.** 노드를 추가만 한다. 지금의 발사 장면이 이 이름과 변환에 기대고 있다(예: `orbiter`, `rudder_L`, `elevon_L`, `et`, `booster_0`, `cm`).
- 단위는 미터, 위쪽은 +Y(glTF 기본). 같은 파일 안의 기존 기체 축을 따른다.
- 모든 메시는 이 프로젝트용으로 새로 만든다. 제3자 메시나 텍스처를 넣지 않는다. `.SOURCE.json`의 `license` 문구를 기존 파일과 같은 형식으로 쓴다.
- 움직이는 부품은 **회전축(힌지)에 원점을 둔 별도 노드**로 만든다. 펼침·접힘 각도와 회전축은 `.SOURCE.json`의 `articulation`에 기록한다(형식은 아래 예시).
- 기본 상태: 착륙 기어는 접힘(동체 안, 문 닫힘), 낙하산은 숨김(`visible`이 아니라 접힌 상태 노드가 기본, 아래 설명), 드래그 슈트는 숨김.
- 머티리얼은 기존 파일처럼 PBR 단색·간단한 텍스처로 둔다. 파일당 삼각형은 기존 비슷한 모델 수준(왕복선 약 3만, 캡슐 1만 이하)을 넘지 않게 한다.
- 커밋하지 않는다. 사용자가 직접 커밋한다.

`.SOURCE.json`의 `articulation` 예시:
```json
"articulation": {
  "gear_main_L": { "axis": [1, 0, 0], "retracted_deg": 0, "deployed_deg": 95, "note": "pivot at forward trunnion" },
  "gear_door_main_L_out": { "axis": [0, 0, 1], "retracted_deg": 0, "deployed_deg": -88 }
}
```

---

## 1. 우주왕복선 오비터: 착륙 기어·바디 플랩·드래그 슈트 (최우선)

대상 파일(오비터가 들어 있는 네 파일 모두 같은 구조로):
- `library/new_missions/columbia_sts1.glb` (STS-1 컬럼비아, 1981)
- `library/new_missions/columbia_sts93.glb` (STS-93 컬럼비아, 1999)
- `launchers/shuttle-discovery.glb`
- `launchers/shuttle-atlantis.glb`

현재 상태: `orbiter` 노드 아래에 `rudder_L/R`(스플릿 러더·스피드 브레이크)와 `elevon_L/R`은 있다. 착륙 기어, 기어 도어, 바디 플랩 노드는 없다.

추가할 노드(모두 `orbiter`의 자식):

| 노드 | 내용 | 실제 치수·위치 기준 |
|---|---|---|
| `gear_nose` | 앞바퀴 스트럿 + 바퀴 2개(`wheel_nose_L/R`) | 바퀴 지름 약 0.81 m(32 in). 조종석 아래 앞쪽 |
| `gear_main_L`, `gear_main_R` | 주 기어 스트럿 + 바퀴 2개씩(`wheel_main_L0/L1`, `wheel_main_R0/R1`) | 바퀴 지름 약 1.12 m(44.5 in). 날개 뿌리 아래, 좌우 간격(트랙) 약 6.9 m |
| `gear_door_nose_L`, `gear_door_nose_R` | 앞 기어 도어 2짝 | 안쪽 면은 일반 구조색, 바깥 면은 검은 타일 |
| `gear_door_main_L`, `gear_door_main_R` | 주 기어 도어(한 짝씩, 바깥쪽 힌지) | 같음 |
| `body_flap` | 동체 뒤 아래쪽 바디 플랩 | 폭 약 6.1 m, 메인 엔진 아래 |
| `drag_chute_stowed`, `drag_chute` | 드래그 슈트 수납통(수직 꼬리 아래쪽)과 펼친 낙하산 | 펼친 지름 약 12.2 m(40 ft). 기본 숨김. 1992년 이후 임무용이며 STS-1에는 없었다(그래도 노드는 넣고 `.SOURCE.json`에 "STS-1 미사용"이라 적는다) |

요구사항:
- 기어를 펼쳤을 때 바퀴 아래면이 동체 배 아래 약 2 m(실물 기준 착지 자세)에 오게 한다. 펼친 상태에서 앞바퀴와 주 바퀴가 같은 수평면에 닿아야 한다. 오비터가 활주로에 앉았을 때 기수가 살짝 들린 실물 자세가 나오면 된다.
- 접혔을 때 기어와 바퀴가 동체 표면 밖으로 튀어나오지 않게 한다. 도어를 닫으면 타일면이 이어져야 한다.
- 각 기어·도어·플랩의 펼침 각도와 축을 `articulation`에 적는다.
- `elevon_L/R`, `rudder_L/R`의 원점이 실제 힌지 선에 있는지 확인한다. 힌지가 아니면 기존 변환을 바꾸지 말고, 힌지에 원점을 둔 부모 노드(`elevon_L_hinge` 등)로 감싼 뒤 그 사실을 `.SOURCE.json`에 적는다.

참고 자료(치수 확인용): NASA Shuttle Reference Manual(Landing/Deceleration System), NSTS 1988 News Reference Manual.

## 2. 아폴로 사령선 귀환 세트

새 파일: `spacecraft/apollo-cm-recovery.glb` (+ `.SOURCE.json`)

- 기존 `spacecraft/apollo-csm.glb`의 `cm` 노드와 그 아래 형상(열차폐막 `Ablative heat shield` 포함)을 **같은 배율·같은 원점·같은 축**으로 옮겨 온다. 코드는 CSM의 `cm`과 이 파일의 `cm`을 바꿔 끼우므로 위치가 1 mm도 어긋나면 안 된다.
- 재진입 뒤 모습으로 바꾼다: 열차폐막과 아래쪽 외피를 그을린 갈색·검정으로(실물 사진처럼 가장자리 쪽이 더 탐). 노드 이름은 그대로 `cm`.

추가 노드(`cm`의 자식):

| 노드 | 내용 | 기준 |
|---|---|---|
| `apex_cover` | 꼭대기 전방 열차폐 덮개(약 7 km에서 분리) | 분리 뒤 위로 튀어 나가도록 원점은 덮개 중심 |
| `attach_drogue`, `attach_main` | 낙하산 줄이 모이는 지점(빈 노드) | 꼭대기 도킹 터널 위 |
| `drogue_0`, `drogue_1` | 드로그 낙하산(원뿔 리본형), 줄 포함 | 지름 약 5.0 m(16.5 ft), 흰색·주황 띠 |
| `main_0`, `main_1`, `main_2` | 주 낙하산(링세일형), 줄 포함 | 지름 약 25.4 m(83.5 ft), 주황·흰 방사 패널 |
| `main_0_reefed` 등 | 주 낙하산 리핑(덜 펼친) 형태 3개 | 펼친 지름의 약 1/3 |
| `uprighting_bag_0..2` | 착수 후 부풀리는 흰 바로세움 풍선 3개 | 꼭대기에 지름 약 1.5 m |
| `flotation_collar` | 해군 잠수부가 다는 회색·주황 부유 고리(선택) | 기본 숨김 |

요구사항:
- 낙하산 줄 끝은 `attach_drogue`/`attach_main`에 모이고, 캐노피는 그 위쪽(+Y 바깥)으로 줄 길이만큼 떨어져 있게 만든다. 3개 주 낙하산은 실물처럼 서로 바깥으로 벌어진 꽃다발 형태로 배치한다.
- 캐노피 원점은 `attach_main`/`attach_drogue` 위치에 둔다. 코드가 배율을 0→1로 키워 "펼침"을 표현한다.
- 캐노피는 양면이 보이게(double-sided) 하고, 줄은 아주 가는 원기둥이나 선으로 둔다.

참고: Apollo Operations Handbook의 Earth Landing System, NASA Apollo 11 Mission Report(재진입 시각표).

## 3. 공용 캡슐 낙하산 세트 (2단계)

새 파일: `library/recovery/capsule_parachutes.glb` (+ `.SOURCE.json`)

캡슐마다 낙하산이 다르므로, 한 파일에 캡슐별 캐노피를 노드로 따로 둔다. 각 캐노피는 원점이 줄이 모이는 지점이고, 위쪽(+Y)으로 펼쳐진 상태다.

| 노드 | 쓰는 임무 | 실제 기준(확인 후 반영) |
|---|---|---|
| `mercury_drogue`, `mercury_main` | 머큐리(프리덤 7, 프렌드십 7) | 메인 링세일 약 19.2 m(63 ft), 주황·흰 |
| `gemini_drogue`, `gemini_main` | 제미니 | 메인 링세일 약 25.6 m(84 ft) |
| `vostok_capsule_main`, `vostok_pilot_chute` | 보스토크·보스호트(캡슐과 사출 조종사) | 캡슐 메인 약 18 m, 흰·주황 |
| `dragon_drogue`, `dragon_main` | 크루 드래곤(메인 4개) | 메인 약 35 m(116 ft) |
| `orion_drogue`, `orion_main` | 오리온(아르테미스, 메인 3개) | 메인 약 35 m(116 ft), 주황·흰 |

- 기존 캡슐 모델의 착수용 노드도 확인해서 목록으로 보고한다(수정은 하지 않는다):
  - `library/early_missions/mercury_redstone.glb`의 `mercury_capsule`
  - `library/falcon/crew_dragon.glb`의 `capsule`, `trunk`
  - `library/sls_orion/orion_esm.glb`의 `cm`
  - `library/r7/vostok_3ka.glb`, `library/audit_fixes/gemini_8_gatv.glb` (지금은 캡슐을 따로 떼는 노드 이름이 없다. 어떤 메시가 귀환 캡슐인지 보고하고, 분리 가능한 `capsule` 노드로 묶는 방안을 제안한다)

## 4. 착륙 지점 지형·시설 (2단계)

새 파일, `ground/` 아래:

| 파일 | 내용 | 실제 치수 |
|---|---|---|
| `ground/edwards-runway-23.glb` | 에드워즈 공군기지 로저스 마른 호수 23번 활주로(STS-1 착륙지). 호수 바닥 질감의 넓은 평면 + 활주로 표시선·번호 | 활주로 약 4,570 m × 91 m(15,000 ft × 300 ft) 기준으로 표시. 평면은 활주로 양옆으로 넉넉히 |
| `ground/ksc-slf-15.glb` | 케네디 우주센터 셔틀 착륙 시설(SLF) 15번 활주로(이후 임무용) | 약 4,572 m × 91 m 콘크리트, 녹색 주변 |
| `ground/uss-hornet.glb` | 아폴로 11·12 회수선 USS 호넷(CVS-12), 단순화 | 전장 약 266 m. 비행갑판·함교·엘리베이터 정도. 노드 `deck`, `island` |

- 활주로 원점은 착지 기준점(활주로 시작 문턱 중심)에 두고, 활주로 방향을 +Z로 맞춘 뒤 실제 방위각(23번 = 약 230°)을 `.SOURCE.json`에 적는다.
- 큰 평면은 삼각형 수를 적게(수십 개) 하고, 표시선은 텍스처로 처리해도 된다.

## 결과 보고 형식
작업이 끝나면 다음을 한 번에 보고한다.
1. 바꾸거나 새로 만든 파일 목록(경로)
2. 파일마다 추가한 노드 이름 목록과 각 노드의 원점 위치(부모 기준, m)
3. 각 움직이는 부품의 회전축·펼침 각도(`articulation` 내용과 같으면 됨)
4. 기존 노드의 이름·원점·변환을 하나도 바꾸지 않았다는 확인(바꾼 게 있으면 이유와 함께 명시)
5. 실물 치수와 다르게 단순화한 부분, 확인하지 못한 치수

검증용으로, 각 GLB의 노드 이름을 다음 스크립트로 출력해 보고서에 붙인다.
```bash
node -e 'const b=require("fs").readFileSync(process.argv[1]);const n=b.readUInt32LE(12);const j=JSON.parse(b.slice(20,20+n));console.log(j.nodes.map(x=>x.name).join("\n"))' <파일.glb>
```

## 우선순위
1. 1번(오비터 착륙 기어 등)과 2번(아폴로 사령선 귀환 세트): 바로 필요
2. 3번(공용 캡슐 낙하산)과 4번(착륙 지점): 그다음

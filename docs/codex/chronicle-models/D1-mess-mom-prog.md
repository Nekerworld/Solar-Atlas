# D1 · MESSENGER / Mangalyaan / Progress MS

상태: 완료. 세 GLB와 짝 SOURCE를 최종 경로에서 교체하고, 다시 임포트해 노드·외곽·가동부·렌더를 검증했다. 재생성은 Blender 백그라운드에서 `scripts/blender/chronicle/`의 `messenger.py`, `mangalyaan.py`, `progress_ms.py`를 각각 실행한다. Progress MS는 `soyuz_family.py`에서 제작된 `progress_m.glb`와 SOURCE를 읽는다.

## 파일과 치수

경로는 `frontend/public/assets/models/chronicle/` 기준이다. 정점 외곽은 펼친 상태의 glTF 세계 X × Y × Z 길이(m)다.

| 경로 | 작업 | 삼각형 | 바이트 | 임무 | 이전 → 이후 외곽 |
|---|---|---:|---:|---|---|
| `library/delta_ii/messenger.glb` | 교체 | 10,732 | 352,512 | MESSENGER 수성 궤도 | 6.780743 × 1.778800 × 1.569518 → 6.780000 × 2.565000 × 5.536669 |
| `library/india/mangalyaan.glb` | 교체 | 12,748 | 427,992 | Mars Orbiter Mission | 5.793354 × 2.217000 × 2.200000 → 8.142000 × 2.210000 × 2.200000 |
| `library/iss_additional/progress_ms.glb` | 교체 | 13,294 | 548,036 | ISS Progress MS 보급 | 9.824000 × 5.895601 × 2.680000 → 10.599999 × 7.230000 × 3.169911 |

세 파일의 m 단위, +Y 발사축, 기준 원점을 유지했다. MESSENGER의 날개 전체 폭은 약 6.78 m를 유지했고 차양(2.5 m 높이)과 자력계 붐(3.60 m)을 추가하면서 Y·Z 외곽이 커졌다. MOM은 2.20 m 고정 접시와 1.80 × 1.40 m 패널 3장의 실제 편측 배열을 적용해 X 외곽이 늘었다. Progress MS의 전개 폭 10.60 m와 Y 길이 7.23 m는 Progress M과 일치한다. Z 길이는 외부 안테나를 포함한 값이며 선체 직경 기준은 2.72 m다. MESSENGER·MOM의 최저 Y는 0 m이고 Progress MS의 추진부는 기존 노드 원점 아래 Y=−1.42 m까지 뻗는다.

## 의미 노드와 가동 범위

교체 전 전체 노드 33 / 33 / 41개의 이름, 부모, 세계·로컬 원점, 회전 및 외곽을 `%TEMP%/solar-atlas-d1/before.json`에 기록했다. 검수본은 `after.json`이다. 기존 의미 노드 5 / 5 / 7개는 모두 남았고 부모와 세계·로컬 원점이 일치한다. 회전 쿼터니언 최대 차이는 1.72×10⁻⁷이다. Progress M에서 이어받은 메시 71개의 부모와 세계 외곽도 10⁻⁵ m 이내로 일치했다.

| 모델 | 기존 의미 노드와 세계 원점 (X, Y, Z) m |
|---|---|
| MESSENGER | `messenger` 루트 및 `bus` (0, 0, 0), `array_0/1` (±0.8695, 0.7112, 0), `hga` (0, 1.35, 0). 나머지 기존 노드의 부모는 `messenger`. |
| MOM | `Mangalyaan` 루트 및 `bus` (0, 0, 0), `array_0/1` (±0.705, 0.784, 0), `hga` (0, 1.48, 0). 나머지 기존 노드의 부모는 `Mangalyaan`. |
| Progress MS | `Progress_MS` 루트 및 `service_module` (0, 0, 0), `cargo_module` (0, 2.18, 0), `orbital_module` (0, 4.05, 0). `dock` (0, 5.81, 0)의 부모는 `orbital_module`. `array_0/1` (±1.32, 1.12, 0)의 부모는 `service_module`. |

± 표기는 `array_0`이 음수, `array_1`이 양수다. 각 축은 GLB 노드의 로컬 기준이며, 두 위성의 HGA는 고정이다. 펼침 기본 회전 오프셋은 0°다.

- **MESSENGER** · 양쪽 날개 추적 각 −180°~180°. 로컬 축은 `array_0` (0, −0.997559, −0.0698288), `array_1` (0, 0.997559, 0.0698288). `hga`는 차양 쪽 위상배열을, `hga_antisun`은 반대쪽 위상배열을 담는다. `sunshade`와 펼친 `magnetometer_boom`은 독립 노드다. 붐 접힘은 검증 자료가 없어 범위를 지정하지 않았다.
- **MOM** · `array_0` 추적 각 −180°~180°는 모델 검증 범위다. 축은 MESSENGER의 `array_0`과 같다. `array_1`은 빈 호환 노드다. 접을 때 추적은 0°에 두고 로컬 +Y 기준 바깥 잎 `array_0_panel_2` −180°, 중간 잎 `array_0_panel_1` +180° 순서다. 완전한 발사 수납 자세는 미확인이다.
- **Progress MS** · 잎 로컬 축 +Y. 바깥 잎 0/1은 −180°/+180°, 중간 잎 0/1은 +180°/−180° 순서로 접고, 마지막에 뿌리 로컬 축 −Z로 각각 −70°/+70° 회전한다. Progress M의 82° 설정은 끝 구간에서 경첩 배럴이 서비스부와 교차해 70°로 제한했다. `docking_probe` 로컬 +Y 이동은 0~0.36 m. 도킹 정합면은 세계 (0, 5.81, 0) m다. 레거시 `cargo_module` 아래에 급유부 `refueling_module`, `orbital_module` 아래에 전방 화물부 `cargo_hold`가 있다. Kurs 안테나는 펼친 상태다.

## 사진 대조와 추정

첨부 콜라주에서 형상·개수·재질을 먼저 확인했다. 완성 GLB의 정면·측면·위·비스듬한 렌더 12장과 첨부 방향에 가까운 별도 각도를 검사했다. 임시 폴더의 `reference-comparison.jpg`와 `orthographic-review.jpg`에 모았다. 두 궤도선의 조립실 사진에는 수납·시험 하드웨어가 있어 궤도 전개 모델과 겹쳐 보이는 부위의 차폐 상태가 다르다.

- **MESSENGER** · 흰 세라믹 천의 반원통, 주황 단열재, 반사경 2열당 전지 1열, 양쪽 날개와 긴 붐을 대조했다. 추정 부위는 차양 곡률과 봉제선, 전지 피치·뒷면·구동 암, 상부 탱크와 기기 하우징, 추진기·방열판 상세, 안테나 라돔과 붐 설치각이다. 후면 정면과 차양 안쪽 지지대를 보여 주는 조립 사진이 있으면 보정할 수 있다. [APL 발사 자료](https://www.jhuapl.edu/sites/default/files/2023-03/MESSENGER_Launch_Press_Kit.pdf#page=29) · [NASA 열설계 Fig. 2–4](https://tfaws.nasa.gov/TFAWS12/Proceedings/TFAWS2012-PT-003.pdf#page=3) · [NASA 치수](https://cdaweb.gsfc.nasa.gov/misc/NotesM.html)
- **MOM** · 실물의 금색·검은 단열재와 은색 상부 구조, 전개도의 편측 날개·반대편 접시·상부 탱크를 대조했다. 추정 부위는 선체 세부 치수, 탱크 배관, 접시 깊이와 급전 지지대, 중·저이득 안테나 장착부, 기기 하우징과 단열재 경계, 전개 경첩 및 추적 범위다. LAP·MENCA 외부 형상은 별도 메시로 재현하지 않았다. 탑재장비 면의 접사와 수납 날개의 측면 사진이 있으면 보정할 수 있다. [ISRO MOM Atlas](https://www.isro.gov.in/media_isro/pdf/Missions/PSLVC25/Mars-atlas-MOM.pdf) · [ISRO 브로슈어](https://www.isro.gov.in/media_isro/pdf/Publications/Brochures/publication%2810%29.pdf)
- **Progress MS** · 비행 사진의 도킹면과 좁게 보이는 양쪽 날개, 원형 Kurs 반사경 두 개를 대조했다. M의 화물·급유·서비스부에 AO-753A, EKTS/GNSS 안테나, SFOK 조명, 예비 전동 구동부를 반영했다. 추정 부위는 각 안테나 받침과 정확한 방위·치수, 예비 구동부 외부 하우징과 조명 렌즈다. 선체·전지판 재질은 Progress M 작업의 추정을 이어받았다. 도킹 링을 정면·측면에서 보여 주는 접사와 안테나 장착부 식별 사진이 있으면 보정할 수 있다. [NASA Progress 계보](https://www.nasa.gov/history/45-years-ago-progress-1-begins-the-era-of-space-station-resupply/) · [Progress-MS 개량 내역](https://russianspaceweb.com/progress-ms.html)

## 검증

- 최종 GLB 3개를 Blender로 다시 열었다. 예산은 각 5,000~15,000 삼각형이다.
- SOURCE에 수치를 지정한 회전은 끝점을 포함해 최대 1° 간격, Progress 도킹 탐침은 2 mm 간격으로 가동 메시와 선체의 삼각형 교차를 검사했다. 순서가 있는 접힘은 바깥 잎에서 뿌리 순으로 검사했다. 베어링 결합부 내부의 설계 접촉을 제외하고 선체 교차는 0쌍이었다.
- `npx vitest run tests/unit/chronicleLaunchers.test.js tests/unit/chroniclePanelRigs.test.js` 통과. 2개 파일, 99개 테스트. 발사체와 페어링은 이번 작업에 포함되지 않았다.

# D2 스타더스트 · 가이아 · 허셜 · 스펙트르-RG

상태 **재검수 수정 완료**. 가이아와 스펙트르-RG는 1차 검수 통과. 아래 첫 표부터 검증 절까지는 1차 납품 기록이며, 허셜과 스타더스트의 최신 수치는 마지막 절에 있다. Blender 5.3.1 제작 스크립트는 [d2_stardust_gaia.py](../../../scripts/blender/chronicle/d2_stardust_gaia.py)다. 기존 피벗은 대상 GLB에서 읽는다. 스크립트 실행 시 기존 경로에 직접 출력하며, `--` 뒤에 모델 ID를 붙이면 지정 모델만 다시 출력한다.

| 경로 (`frontend/public/assets/models/chronicle/` 아래) | 작업 | 삼각형 | 바이트 | 크로니클 임무 |
|---|---|---:|---:|---|
| `library/payloads/stardust.glb` | 교체 | 9,924 | 450,460 | 스타더스트 |
| `library/payloads/gaia.glb` | 교체 | 10,064 | 568,140 | 가이아 |
| `library/new_missions/herschel.glb` | 교체 | 14,296 | 631,972 | 허셜–플랑크 |
| `library/new_missions/spektr_rg.glb` | 교체 | 14,808 | 643,076 | 스펙트르-RG |

## 자료와 형상

- **스타더스트** — 날개 두 개, 세 구역으로 나뉜 Whipple 방패, 0.60 m 고이득 안테나, 약 0.81 m 귀환 캡슐을 만들었다. 단면에서 확인한 두 쉘과 접합선을 검은 열차폐면과 어두운 뒷덮개로 구분했다. 첨부는 회수 후 사진이고 모델은 순항 중 장착 상태다. NASA 캡슐 전고는 0.499 m이며, 모델의 노출 높이 0.32 m는 기존 조립 경계에 맞춘 추정이다. 단열재 주름·방열판 위치, 방패 치수, 셀 격자, 캡슐 체결부·에어로겔 트레이 배치와 안테나 가동각은 추정이다. 본체 전후면과 캡슐 결합부를 함께 보여 주는 발사 전 사진이 있으면 확인할 수 있다. [NASA/JPL PIA03182](https://science.nasa.gov/photojournal/stardust-spacecraft-artists-concept/) · [JPL 임무 자료](https://www.jpl.nasa.gov/news/press_kits/stardust-return-old.pdf) · [NASA 캡슐 사양](https://ntrs.nasa.gov/api/citations/20080013470/downloads/20080013470.pdf)
- **가이아** — 은색 차양을 직사각 구조 12개와 삼각막 12개로 나누고, 금색 서비스 모듈, 두 관측구, 아래쪽 전지판과 위상배열 안테나를 만들었다. 본체 기준 4.3 × 2.3 m, ESA 차양 지름 약 10 m, 모델 전개 차양 폭 9.68026 m다. 관측구의 내부 윤곽, 전지판과 셀 배치, 추진기 형상, 각 면의 색과 이음새는 추정이다. 전개 상태의 태양 방향 면과 두 관측구를 확인할 수 있는 사진이 있으면 보완할 수 있다. [ESA 차양 전개](https://www.esa.int/ESA_Multimedia/Videos/2013/06/Gaia_sunshade_deployment) · [ESA 차양 조립](https://blogs.esa.int/gaia/2013/10/10/installing-the-gaia-sunshield/) · [ESA 운용 자료](https://www.esa.int/nb/articles/about-us/directorates/operations/gaia-operations)
- **허셜** — 은색 원통형 크라이오스탯과 차양 안쪽, 고정 태양전지판, 3.5 m 주경과 부경을 구분했다. 첨부 조립 사진에는 보호 덮개가 씌워져 있어 노출된 주경은 ESA 비행 자료를 따랐다. ESA 실물 외곽은 약 7.5 × 4.0 m다. 모델은 허셜–플랑크 결합 기준에 맞춰 기존 외곽 6.3925 × 3.5 m를 유지하고 크라이오스탯과 차양의 비율을 조정했다. 차양 절곡·브래킷, 단열재 주름과 이음새, 서비스 모듈 외장 및 안테나 고정구는 추정이다. 덮개를 벗긴 상태에서 차양 안쪽과 크라이오스탯이 동시에 보이는 측면 사진이 있으면 확인할 수 있다. [ESA 치수](https://www.esa.int/Science_Exploration/Space_Science/Herschel/Vital_stats) · [ESA 차양](https://www.esa.int/ESA_Multimedia/Images/2007/09/Herschel_s_solar_array_and_sunshade) · [ESA 조립 자료](https://www.esa.int/articles/about-us/directorates/science/herschel/herschel-spacecraft-assembly-complete)
- **스펙트르-RG** — eROSITA와 ART-XC를 두 노드로 분리하고 각 망원경에 개구 7개를 만들었다. eROSITA의 육각에 가까운 개구 배치, 밝은 외곽, 열린 덮개와 별도 ART-XC 원통을 첨부와 대조했다. 실물 eROSITA의 약 1.9 × 3.2 m 구조를 기존 외곽에 맞춰 줄였고, 관당 겹거울 수는 외형에 필요한 만큼만 표현했다. ART-XC 차폐재 색, 두 기기의 지지구조, 덮개의 실제 전개각, 통신 안테나와 방열판 위치는 추정이다. Navigator 후면과 두 광학부의 측면이 보이는 사진이 있으면 확인할 수 있다. [MPE eROSITA 사양](https://www.mpe.mpg.de/455799/instrument) · [MPE 조립 사진](https://www.mpe.mpg.de/7604815/gallery) · [MPE 탑재 구조](https://www.mpe.mpg.de/~am/public/talks/Merloni_eROSITA_Ringberg_2016_web.pdf)

## 노드와 크기 비교

교체 전에 원본 GLB 네 개와 노드 전체 목록(각각 38, 166, 14, 39개), 부모, 세계 원점, 메시 경계를 `%TEMP%/D2-stardust-gaia/`의 `*.original.glb`와 `before.json`에 저장했다. 아래 좌표는 GLB 세계 좌표 `(X, Y, Z)`이며 단위는 m다. 루트 네 개는 모두 `(0, 0, 0)`이다.

| 기존 루트 | 유지한 이름·부모·세계 원점 |
|---|---|
| `stardust` | 직속 `bus` (0, 0, 0), `array_0/1` (±0.81, 0.31, 0)에서 0은 −X, `hga` (0.43, 0.66, −0.08), `return_capsule` (−0.40, 0.66, 0.06), `aerogel_collector` (−0.55, 0.58, −0.21) |
| `gaia` | 직속 `service_module` (0, 0, 0), `sunshield_0…11` (0, 0.03, 0), `Telescope viewing aperture`와 `.001` (−1.003824 및 +1.003824, 1.59, 1.167877). 기존 `Solar array patch` 12개는 각각 해당 차양의 자식이고 세계 원점 (0, −0.022, 0) |
| `Herschel` | 직속 `service_module` (0, 0, 0), `telescope` (0, 0.92, 0), 그 자식 `primary_mirror` (0, 5.22, 0) |
| `Spektr_RG` | 직속 `bus` (0, 0, 0), `array_0/1` (±1.1703, 1.848, 0)에서 0은 −X, `hga` (0, 3.38, 0), `instrument_deck` (0, 3.55, 0) |

기존 의미 노드 45개의 이름과 부모를 모두 확인했다. 교체 전후 세계 원점 차이는 최대 0.000001 m 미만이다. 형상 세부를 교체하면서 장식용 메시 노드는 새로 생성했다.

| 모델 | 교체 전 전체 크기 X × Y × Z (m) | 교체 후 전체 크기 X × Y × Z (m) |
|---|---:|---:|
| 스타더스트 | 5.164000 × 1.004989 × 0.891735 | 5.164000 × 1.005000 × 0.891500 |
| 가이아 | 9.680258 × 2.328945 × 9.680258 | 9.680258 × 2.329000 × 9.680258 |
| 허셜 | 3.500000 × 6.392500 × 3.500000 | 3.500000 × 6.392500 × 3.500000 |
| 스펙트르-RG | 10.474777 × 3.950000 × 2.247524 | 10.474777 × 3.950000 × 2.247500 |

## 가동과 연결

각 축은 GLB 노드 **로컬** 좌표이며 각도는 내보낸 전개 상태의 회전에 더한다.

| 모델 | 노드 | 축 | 범위 |
|---|---|---|---|
| 스타더스트 | `array_0/1` | (0, 1, 0) | −180°~180° 추적 |
| 스타더스트 | `hga` | (0, 0.898606, −0.438756) | −18°~18° |
| 스타더스트 | `return_capsule` | (0, 1, 0) | 0~1 m 분리 |
| 스펙트르-RG | `array_0/1` | (0, 0.997559, 0.069829) | −180°~180° 추적 |
| 스펙트르-RG | `hga` | (0, 1, 0) | −12°~12° |
| 스펙트르-RG | `erosita_cover` | (0, 0, −1) | 0° 열림, −180° 닫힘 |

- 네 파일은 모두 비행 상태다. 허셜과 스펙트르-RG 탑재 기준은 Y=0이다. 스타더스트 최저점은 −0.025 m, 가이아는 −0.029 m다.
- 스타더스트는 캡슐을 장착한 상태다. 코드의 Wild 2 표본 채취와 캡슐 분리 장면은 각각 기존 `stardust_sampling.glb`, `stardust_return.glb`를 사용한다.
- 가이아 전개 차양의 기존 중심 피벗은 유지했다. 발사는 기존 `gaia_stowed.glb`를 사용한다. 허셜의 차양과 전지판은 고정이며 천체 관측 상태에서 주경이 노출된다. 허셜은 기존 `Herschel` 루트로 플랑크 상단에 배치할 수 있다.

## 검증

- Blender에서 최종 GLB 네 개를 재임포트했다. 정의한 가동 범위에서 양 끝을 포함해 1° 또는 0.01 m 간격으로 정지부 메시와 삼각형 교차를 확인했다. 총 1,788개 자세에서 교차 0건이다. 첫 출력에서 확인한 안테나·덮개 간섭, 전지판 셀 면 방향과 허셜 단열재 겹침을 수정했다.
- 정면·측면·상면·사선 렌더와 첨부 사진 비교는 각각 `%TEMP%/D2-stardust-gaia/four-views.jpg`, `%TEMP%/D2-stardust-gaia/photo-comparison.jpg`다. 첨부 사진에는 스타더스트 캡슐과 단면, 허셜, 스펙트르-RG가 있다. 스타더스트 본체와 가이아는 기관 자료와 대조했다. 스펙트르-RG는 비교 렌더에서 ART-XC 입구가 가려진 것을 확인해 내부 격벽 높이를 수정했다. [첨부 원본](handoff/photos/d2_dawn_uly.jpg)
- `npx.cmd --no-install vitest run tests/unit/chronicleLaunchers.test.js tests/unit/chroniclePanelRigs.test.js` 2개 파일, 99개 테스트 통과.

## 재검수 수정

- 허셜의 낮은 차양은 판 높이와 전지판 영역을 잘못 추정한 제작 실수다. 스타더스트는 기존 원점을 유지하면서 본체 방향을 대조하지 않아 부품 배치까지 잘못 유지했다.
- NASA PDS 좌표에서 스타더스트 장축 +X는 캡슐에서 방패로 향하고, 전개 전지판의 수직과 HGA 시선은 +Z다. 논문은 혜성 접근의 상대속도 방향을 장축으로 명시한다. NASA 개요에서 전지판과 HGA가 고정식임을 확인했다. [PDS](https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=SDU-C-NAVCAM-3-RDR-WILD2-V3.0) · [Stardust Imaging Camera](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2003JE002081) · [NASA 개요](https://discovery.larc.nasa.gov/discovery/PDF_FILES/Discovery1.pdf#page=3)
- 앱은 Wild 2에서 `stardust_sampling`으로, 캡슐 분리에서 독립 `stardust_return`으로 교체한다. 이 임무에 전지판 추적이나 본체의 캡슐 노드 분리 애니메이션은 없다. `stardust_stowed` 계열은 없다. 허셜은 `upper_payload` 세계 위치에 루트를 얹으므로 바닥 Y=0을 유지한다. 원점이 달라지는 노드를 참조하는 앱 코드는 없다.
- 2차 수정 전 원본 세 개를 `%TEMP%/D2-stardust-gaia-revision/`에 복사했다. 다음 단계는 두 스타더스트 형상과 허셜 차양 출력이다.

| 최종 수정 경로 | 삼각형 | 바이트 |
|---|---:|---:|
| `library/payloads/stardust.glb` | 9,232 | 414,100 |
| `library/payloads/stardust_sampling.glb` | 10,208 | 457,976 |
| `library/new_missions/herschel.glb` | 14,384 | 665,456 |

- **스타더스트** — JPL 프레스킷 도면과 NASA PDS 좌표를 따라 1.71 × 0.66 × 0.66 m 본체의 +X 앞쪽에 본체 방패, −X 뒤쪽에 0.811 × 0.499 m 캡슐을 배치했다. 전지판은 좌우로 총 4.80 m 펼쳐지고 두 전지판의 +X 앞 모서리에 별도 방패가 있다. 장축은 Wild 2 접근 시 혜성 먼지에 대한 상대속도 방향이다. 캡슐을 연 채취형은 같은 본체·방패·피벗을 쓰고 트레이를 펼친다. 트레이 링크와 뚜껑 경첩 위치·각도, 방패 폭은 추정이다. [NASA PIA03182](https://science.nasa.gov/photojournal/stardust-spacecraft-artists-concept/) · [JPL 배치 도면](https://www.jpl.nasa.gov/news/press_kits/stardustflyby.pdf#page=29) · [JPL 치수](https://www.jpl.nasa.gov/news/press_kits/Stardust-NExT-PressKit.pdf#page=4)
- **허셜** — 한 장으로 이어진 곡면의 아래쪽은 전지판, 위쪽은 은색 OSR로 제작했다. GLB 바닥 Y=0, 차양 상단 Y=7.504 m, 주경 지름 3.50 m다. 모델의 X 폭은 3.624 m, 탑재축 기준 최대 외접 지름은 4.032 m다. Ariane 5 이중 탑재 도면의 상단 탑재체 유효 폭 4.480 m와 비교하면 지름 차는 0.448 m, 반경 여유는 0.224 m다. 이 값은 도면의 유효 폭과 모델 단면을 비교한 것으로 페어링 테이퍼 전체를 재현한 발사 적합성 검사는 수행 범위에 포함되지 않는다. 차양 곡률과 OSR 이음새, 거울 지지대의 치수는 추정이다. [Herschel Observers’ Manual](https://www.oan.es/hifi/documents/ao/herschel_om.pdf#page=10) · [Ariane 5 User’s Manual A5.2](https://courses.edx.org/asset-v1%3ADelftX%2BAEASM1x%2B1T2022%2Btype%40asset%2Bblock/Ariane5_Users-Manual_October2016_Red.pdf#page=208)
- **노드** — 세 원본의 의미 노드 21개 이름과 부모를 모두 보존했다. 두 스타더스트의 공통 GLB 세계 원점은 `array_0/1` (0, 0.516, ±0.358), `hga` (0.505, 0.666, 0), `return_capsule` (−0.901, 0.331, 0), `aerogel_collector` (−1.152, 0.377, 0)이다. 순항 캡슐은 로컬 −X로 분리한다. 허셜의 `primary_mirror` 세계 원점은 (0, 4.80, 0), `secondary_mirror`는 (0, 6.14, 0)이다.
- **검증** — GLB 재임포트 및 4방향 렌더를 확인했다. 순항 캡슐을 0~1 m까지 1 cm 간격으로 이동한 101개 자세에서 본체와 교차가 없었다. 채취형의 열린 캡슐과 트레이, 허셜 차양과 거울도 교차 0건이다. 허셜은 차양 정중앙 방위에서 태양각 60°, 60.8°, 75°, 90°, 110°, 120°를 표본으로 삼았다. 모든 각도에서 주경 표면 704개와 부경 표면 290개 정점에 이르는 광선이 차양에 막혔다. 지정 Vitest 99개 통과. 렌더는 `%TEMP%/D2-stardust-gaia-revision/revision-views.jpg`에 있다.

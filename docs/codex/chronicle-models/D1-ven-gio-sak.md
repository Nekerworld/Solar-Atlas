# D1 베네라 9·13 / 조토 / 사키가케·스이세이

상태: 5종 GLB 및 SOURCE 교체, 재임포트 검증을 마쳤다. `STOP` 확인으로 조토 지지대 최종 수정의 내보내기·재렌더 전에 중단했다.

## 교체 전 기준

원본 GLB의 모든 노드 이름·부모·로컬/세계 원점과 실제 정점 외곽을 시스템 임시 폴더 `solar-atlas-d1-ven-gio-sak/before.json`에 저장했다. 전체 크기는 GLB X×Y×Z, 단위 m. 5개 모두 원본 루트와 Y 최저점은 0이다.

| GLB | 원본 전체 노드 | 원본 전체 크기 | 유지할 의미 노드와 세계 원점 |
|---|---:|---|---|
| venera_9_lander | 22 | 2.0000×2.0193×2.0000 | Venera_9_Lander → surface_lander (0,0,0) → upper_antenna (0,1.49,0) |
| venera_13 | 24 | 2.2395×2.0193×2.0000 | Venera_13 → surface_lander (0,0,0) → upper_antenna (0,1.49,0), sample_arm (0,0,0) |
| giotto | 8 | 2.2893×1.7356×2.0879 | Giotto → bus (0,0,0), hga (0,1.28,0) |
| sakigake | 10 | 2.8038×1.0546×1.5496 | Sakigake → bus (0,0,0), hga (0,0.80,0), instrument_boom (−0.7124,0.3744,0) |
| suisei | 13 | 1.7024×1.3700×1.5496 | Suisei → bus (0,0,0), hga (0,0.80,0), instrument_deck (0,0.97,0) |

## 제작 근거

- 베네라 9호의 첨부 모형에서 회색 고리, 경사 지주, 은색 압력 용기, 수평 원판, 원통에 감긴 밝은 나선을 확인했다. 두 카메라와 HL 착륙 구조는 IKI 도면과 대조했다. 2.1 m 제동판은 Lund의 베네라 9호 제원에 따르고 접지 고리는 원래 2.0 m를 사용한다. [IKI 50주년 자료 p.48](https://iki.cosmos.ru/sites/default/files/publications/2015booklet_iki50.pdf#page=48), [Lund, 2023](https://www.scribd.com/document/769915257/Thomas-Lund-Springer-Practice-Books-Spacecraft-That-Explored-The-Inner-Planets-Venus-and-Mercury-Springer-Praxis-2023)
- 베네라 13호는 두 경사 카메라의 높이 0.90 m, 고리 톱니와 시료 드릴을 구별한다. [라보치킨 운용 및 드릴 설명](https://www.laspace.ru/ru/press/news/40-let-so-dnya-myagkoy-posadki-ams-venera-13-i-venera-14/), [카메라 연구팀 형상·사진](https://file.scirp.org/Html/7-4500130_29456.htm), [Venera 13/14 부위별 도해](https://nzdr.ru/data/media/biblio/kolxoz/P/PA/Ball%20A.J.%2C%20et%20al.%20Planetary%20landers%20and%20entry%20probes%20%28CUP%2C%202007%29%28ISBN%200521820022%29%28364s%29_PA_.pdf#page=248)
- 첨부 조토 사진의 밝은 접시·어두운 계기단·삼각 지지대, 도면의 원통형 청색 태양전지. 비행 상태는 ESA의 지름 1.867 m, 높이 2.848 m, 반사면 1.47 m, 기울기 44.3°, 이중 방패 간격 0.230 m를 사용한다. [ESA 임무 보고서](https://www.esa.int/esapub/achievements/Sc72s4.pdf#page=12), [ESA 제작·계기 자료](https://archives.esac.esa.int/psa/ftp/GIOTTO/JPA/GIO-C-JPA-4-DDR-HALLEY-MERGE-V1.0/DOCUMENT/GIOTTO.PDF#page=14)
- 일본 두 기체의 본체는 지름 1.4 m × 높이 0.7 m. 스이세이는 0.8 m 타원 접시, UVI 자외선 영상기와 ESP 분석기. 사키가케는 SOW 패러데이 컵, PWP 플라스마파 계기, IMF 자력계와 2 m 붐. 두 기체의 외부 마감 색은 사키가케의 ESA 이미지와 JAXA 도해를 사용하고 스이세이의 미확인 부분은 추정한다. [JAXA 사키가케](https://darts.isas.jaxa.jp/en/missions/sakigake), [JAXA 스이세이](https://darts.isas.jaxa.jp/en/missions/suisei), [ESA 외형 이미지](https://www.esa.int/ESA_Multimedia/Images/2004/01/Sakigake), [JAXA 부위별 도해](https://jda.jaxa.jp/result.php?id=b68eb8c4a3189e921019554dce0ab25b), [UCL 계기 제원 p.35](https://discovery.ucl.ac.uk/id/eprint/10107353/1/The_interaction_between_a_come.pdf#page=35)

## 현재 파일과 검증

제작 스크립트는 `scripts/blender/chronicle/d1_ven_gio_sak.py`다. 아래 경로에 GLB와 같은 이름의 SOURCE를 직접 썼다. 재임포트한 모든 파일에서 원본 의미 노드 18개의 이름·부모·로컬/세계 원점이 유지됐다. 이전 기준과 현재 외곽 차이는 표에 남겼다.

| 파일 | 변경 | 임무 | 삼각형 | 바이트 | 현재 X×Y×Z (m) |
|---|---|---|---:|---:|---|
| library/new_missions/venera_9_lander.glb | 교체 | 베네라 9 착륙 | 10,742 | 321,928 | 2.1000×2.0193×2.1000 |
| library/new_missions/venera_13.glb | 교체 | 베네라 13 착륙 | 12,282 | 382,156 | 2.2595×2.0193×2.0400 |
| library/early_missions/giotto.glb | 교체 | 조토 핼리 접근 | 14,500 | 544,800 | 2.1160×2.8480×2.1160 |
| library/new_missions/sakigake.glb | 교체 | 사키가케 핼리 접근 | 13,760 | 496,844 | 3.5043×1.0878×3.0140 |
| library/new_missions/suisei.glb | 교체 | 스이세이 핼리 접근 | 10,044 | 363,964 | 1.4000×1.1263×1.4629 |

- 베네라 두 기체는 접지고리 지름 2.0 m, 전체 높이 2.0193 m, 접지면 Y=0을 유지했다. 최대 폭은 제동판과 13호 드릴 외함 때문에 바뀌었다. `upper_antenna`는 고정. 카메라 뚜껑이 떨어진 표면 관측 상태다. 13호 드릴 `drill_slide`의 세계 원점은 (1.097,0.119,0)이다. 기본 0 m, −Y 방향 0.119 m까지 61개 위치에서 몸체 메시와 교차 0회.
- 조토는 기존 바닥 원점을 유지하고 ESA 전고 2.848 m와 몸체 지름 1.867 m를 구현했다. 바깥 계기 돌출부가 횡폭을 결정한다. `hga`는 +Y 축 0–360°, 내보낸 자세 0°, 접시 경사 44.3°다. 2° 간격 181개 자세에서 마지막 내보낸 GLB의 접시와 삼각 지지대 사이 교차가 남았다. 스크립트에 추가한 지지대 중간 절점의 재내보내기와 간섭 검사는 STOP으로 실행하지 못했다.
- 일본 두 기체는 기존 바닥 원점과 스핀 축을 유지하고 JAXA 기준 본체 1.4×0.7 m를 적용했다. 사키가케는 전개한 2.0 m IMF 붐과 PWP를 보여 주고, 스이세이는 원래의 긴 통신 휩과 상부 가상 계기 4개를 자료에서 확인한 UVI 1개와 ESP 2개로 바꿨다. `hga` 두 개는 +Y 축 0–360°에서 2° 간격으로 간섭 0회. PWP 전개 자세는 고정. 사키가케 `boom_extension`과 자식 `boom_tip` 세계 원점은 각각 (−1.365,0.3744,0), (−2.0224,0.3744,0)이다. 전개 상태에서 +X로 0.64 m, 0.62 m 동시에 후퇴하는 65개 위치에서 교차 0회. 전개·수납 외형의 추정치이며 발사 시 완전 수납 형상은 확인하지 못했다.
- 시스템 임시 폴더 `solar-atlas-d1-ven-gio-sak`에 전후 스냅샷, 정면·측면·위·비스듬한 렌더, 첫 비교판 `comparison.jpg`을 보관했다. 비교판은 첨부 베네라 9 모형과 조토 실물을 비슷한 방향에 두었다. 조토는 실물 조립 사진의 계기단과 첨부 도면의 청색 전지 원통을 함께 대조했다. 첫 렌더 뒤 베네라 원판과 원통 나선 주변, 조토 계기단, 사키가케 붐을 수정했다. 베네라 13과 일본 두 기체의 외부 사진은 파일로 받지 못해 비교판에 합치지 못했다. 지정 Vitest 2개 파일 99개 통과.

## 추정과 검수에 필요한 사진

- 베네라 9의 지주 정확한 개수·단면, 압력 용기 단열재 주름, 하부 계기 방향과 도색은 추정이다. 비행품 하부를 고리 높이에서 둘러 찍은 사진이 필요하다.
- 베네라 13의 제동판 지름과 톱니 개수, 드릴 지지대의 색·방위·행정, 샘플 전달관 세부는 추정이다. 드릴이 보이는 측면과 고리 바닥 사진이 필요하다.
- 조토는 지지대 절점, 개별 계기 방위, 접시 이면, 금·은색 단열 패치, 셀 개수와 색조를 추정했다. 전지 원통 장착 후 뒷면과 삼각대의 경사, 접시 회전부의 간격을 보여 주는 사진이 필요하다.
- 사키가케의 PWP 길이·방위와 붐의 텔레스코픽 수납 구조, 스이세이의 UVI·ESP 배플과 정확한 위치, 두 기체의 하부 배관·태양전지·접시 표면 색은 추정이다. 비행품의 계기 측면과 데크 상면, 사키가케의 붐 접합부 확대 사진이 필요하다.

## 지오토 재출력 (Claude)

STOP 뒤 `d1_ven_gio_sak.py -- giotto`로 다시 출력했다. 14,572삼각형, 548,688 B. `review.py`의 접시 회전 검사에서 교차 0회, 외곽은 2.1160×2.8480×2.1160 m로 같다.

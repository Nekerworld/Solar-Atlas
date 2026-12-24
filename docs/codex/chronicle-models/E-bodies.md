# E 소천체 7종

상태 · 완료(적도 능선 검수 수정 포함). Blender 5.3.1에서 일곱 GLB를 재임포트해 정면·측면·상부·사선 렌더로 검수했다. 첫 렌더에서 보인 격자 줄무늬를 줄인 뒤 디모르포스 암괴와 템펠 1 쌍구덩이를 보강하고 다시 렌더했다.

검수 지적에 대한 답: Didymos와 Dinkinesh의 적도 능선 자체는 의도한 관측 형상이다. 기존 1.32/1.42제곱 지수형 단면에 의해 봉우리가 너무 뾰족해진 것은 제작 실수다. [Didymos 지질 논문](https://www.nature.com/articles/s41467-024-50146-x)은 적도 평활 지역과 불규칙한 둘레를, [Dinkinesh 지질 논문](https://iopscience.iop.org/article/10.3847/PSJ/ae1968)의 그림 13~14는 경도별로 달라지는 완만한 능선 단면을 보고한다.

수정: 두 천체의 능선을 폭이 넓고 높이가 낮은 가우스형 단면으로 바꿨다. 사진에서 확인되는 적도 돌출과 경도별 높이 변화, Sumak Fossa, 극지 지형을 유지했다. 단면의 구체적인 폭·높이는 사진을 바탕으로 한 시각화용 추정이다. 기존 축 비율, +Y 북극, 체적 등가 반지름 1, 노드 이름·부모·원점, 파일 경로를 대조해 일치하는 것을 확인했다. 두 모델의 체적 중심 오차는 4 × 10⁻¹⁰ 미만이다. 첫 작업의 나머지 5종과 CREDITS는 해시가 같았다. 수정 전후 4방향 비교 렌더 `%TEMP%/chronicle-e-ridge-review.png`의 행은 Didymos 수정 전·후, Dinkinesh 수정 전·후 순서다. 능선이 둥글게 이어지는 것을 확인했다. `e-bodies.py -- Didymos Dinkinesh`로 재실행해 6개 산출물의 해시 일치를 확인했다. 지정 Vitest 99개 재통과. 다음은 검수자 사진 대조다.

## 제작 기준

| 천체 | 제작 기준축 (m, 장축 × 중간축 × 극축) | 근거 |
| --- | --- | --- |
| Didymos | 849 × 851 × 620 (논문 X/Y/Z 순서) | [Daly 외, 표 1](https://www.nature.com/articles/s41586-023-05810-5), [지질](https://www.nature.com/articles/s41467-024-50146-x) |
| Dimorphos | 177 × 174 × 116, 충돌 전 | [Daly 외, 표 1](https://www.nature.com/articles/s41586-023-05810-5), [지질](https://www.nature.com/articles/s41467-024-50146-x) |
| Tempel1 | 7600 × 5000(추정) × 4900 | [JPL 크기](https://www.jpl.nasa.gov/news/press_kits/Stardust-NExT-PressKit.pdf), [Deep Impact 지형](https://www.sciencedirect.com/science/article/abs/pii/S0019103507003946) |
| Wild2 | 5500 × 4000 × 3300, 영상 외곽 타원체 | [Duxbury 외, 축과 극](https://agupubs.onlinelibrary.wiley.com/doi/full/10.1029/2004JE002316), [Stardust 지형](https://www.jpl.nasa.gov/news/nasa-spacecraft-reveals-surprising-anatomy-of-a-comet/) |
| Dinkinesh | 910 × 870 × 716 | [Lucy 후속 지질·형상](https://iopscience.iop.org/article/10.3847/PSJ/ae1968) |
| Selam | 안쪽 240 × 200 × 200, 바깥쪽 280 × 220 × 210, 전체 길이 약 500(추정) | [Levison 외, 그림 2](https://www.nature.com/articles/s41586-024-07378-0) |
| Donaldjohanson | 8800 × 4400 × 3100, +Y는 표시용 짧은 축 | [Marchi 외, 후속 Lucy 분석](https://doi.org/10.1126/science.aec0503), [관측 영상](https://svs.gsfc.nasa.gov/5628) |

## 결과와 검증

| 신규 폴더 (`frontend/public/assets/models/natural/` 기준) | `scene.glb` 삼각형 | 바이트 | 임무 |
| --- | ---: | ---: | --- |
| Didymos | 32,000 | 822,392 | DART, Hera |
| Dimorphos | 32,000 | 770,452 | DART, Hera (DART 충돌 전 형상) |
| Tempel1 | 32,000 | 750,356 | Deep Impact, Stardust-NExT (Deep Impact 접근 형상) |
| Wild2 | 32,000 | 848,920 | Stardust |
| Dinkinesh | 32,000 | 715,796 | Lucy |
| Selam | 32,000 | 720,792 | Lucy |
| Donaldjohanson | 32,000 | 707,480 | Lucy |

- 각 폴더에 Bennu 구성의 `SOURCE.json`과 `ATTRIBUTION.txt`를 작성했다. `natural/CREDITS.html`에 E절을 추가했다. 제작은 `scripts/blender/chronicle/e-bodies.py`가 담당한다. 관측 파일을 내려받거나 GLB에 포함하지 않았다.
- 공통 노드는 `body` 아래 `body_regolith` 하나이며, 둘 다 로컬 원점은 (0, 0, 0)이다. 정점 색 `COLOR_0`, +Y 북극, 체적 중심 원점, 체적 등가 반지름 1. 표시할 때 임무의 체적 등가 반지름을 적용하고 `COLOR_0`을 보존한다. `SOURCE.json`의 재구성 반지름은 모델을 만든 축 길이로 환산한 값이다. 도널드조핸슨은 세차·장동을 하는 천체라 +Y를 표시용 짧은 축으로 잡았다. 이어받기 문서의 4 km를 체적 등가 반지름으로 쓰면 크기가 커진다. 후속 분석의 부피 약 58 km³에서 계산한 체적 등가 반지름은 약 2.40 km다. [Marchi 외](https://astro.troja.mff.cuni.cz/davok/papers/DJ_Science2026.pdf#page=4)
- GLB 바이너리에서 단일 프리미티브, 정점 색, 파일 해시, 축별 크기, 닫힌 표면과 일관된 면 방향을 확인했다. 체적 등가 반지름 오차는 10⁻⁶ 미만, 체적 중심 편차는 2.4 × 10⁻⁹ 미만이다. 교체 모델과 가동 부품 비교는 해당 사항이 없다.
- 최초 완료 렌더는 `%TEMP%/chronicle-e-bodies-review.png`에 있다. 행은 위 표 순서, 열은 왼쪽부터 사선·정면·측면·상부다. 적도 능선 수정본은 위의 수정 전후 비교 렌더를 참고한다. 최초 완료 시 스크립트 재실행으로 출처 문서를 포함한 22개 파일의 SHA-256이 모두 같았다. 지정 Vitest 2개 파일의 99개 테스트가 통과했다.

## 추정과 검수 인계

| 천체 | 추정한 부분 | 더 확인하려면 필요한 사진 |
| --- | --- | --- |
| Didymos | 반대편 적도 능선의 높이, 극지 구덩이와 암괴의 위치, 저지대의 밝기 차 | DART 당시 반대쪽 능선과 양극을 각각 보여 주는 조명 사진 |
| Dimorphos | 반대쪽 암괴와 골, 작은 암괴의 개별 위치 및 밝기 | 충돌 전, DRACO 접근 방향 반대쪽에서 암괴 형상을 구분할 수 있는 사진 |
| Tempel1 | 중간축 5.0 km, 쌍구덩이와 흐름 지형 경계의 정합, 반대편 저지대 | 딥 임팩트 접근면 전체가 선명하고 쌍구덩이와 흐름 끝 절벽이 함께 보이는 모자이크 |
| Wild2 | 구덩이 바닥 깊이, 절벽 윤곽, 그늘 쪽 완화 지형 | NAVCAM 반대편 또는 큰 함몰의 바닥과 벽이 같이 보이는 사선 사진 |
| Dinkinesh | 반대쪽 적도 능선의 연속성, 골의 양 끝과 깊이, 작은 돌 위치 | 적도 능선과 세로 골을 동시에 가로질러 보이는 반대편 사선 사진 |
| Selam | 전체 길이 500 m, 두 덩이의 접촉 폭·엇갈림, 그늘의 면과 밝기 | 두 덩이의 접합부를 옆에서 비추고 양쪽 윤곽이 함께 보이는 사진 |
| Donaldjohanson | 목의 가려진 단면과 경사, 반대편 구덩이의 위치와 깊이 | 두 덩이와 목 전체가 보이는 Lucy 사선 사진 및 반대편 사진 |

정점 색의 미세 밝기와 색조는 일곱 모델 모두 시각화용 추정이다. 다음 단계는 검수자의 사진 대조와 코드 담당자의 임무별 표시 검수다.

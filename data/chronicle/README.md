# Chronicle 데이터

개발 서버는 저장소 루트에서 `node scripts/dev.mjs`로 실행한다. Chronicle은 브라우저에서 저장소에 포함된 카탈로그, 목성 텍스처, 데이터팩과 매니페스트만 읽는다. 새 컴퓨터에서 Chronicle을 실행할 때 Horizons 요청, SPICE 커널, 레퍼런스 체크아웃이 필요 없다.

## 보이저 1호 목성 근접 통과

- 역사 사건은 [NASA 보이저 1호 임무 기록](https://science.nasa.gov/mission/voyager/voyager-1/)을 따른다. 1979년 3월 5일 12:05 UT는 NASA의 역사적 최근접 시각이다.
- 궤적은 [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/)에서 추출했다. `Voyager_1_ST+refit2022_m`의 1979년 구간은 JPL이 설명한 **근사 비행 설계 궤적**이다. JPL 샘플에서는 12:04:30 UTC, 약 348,435 km 중심 거리가 최소였다. 역사적 기록의 거리와 동일한 중심 기준이라고 가정하지 않는다.
- 1979년 3월 4일 00:00부터 7일 00:00까지 목성(599) 중심 ICRF의 기하학적 위치와 속도를 km·km/s로 저장한다. Horizons `TIME_TYPE=UT`의 현대 UTC 출력에 맞춰 상대 초를 기록한다. 이 72시간에는 윤초가 없다. 별도 TDB↔UTC 보정은 브라우저에서 수행하지 않는다.
- 8,641개 30초 샘플에서 5분 간격과 최근접 전후 1시간의 1분 간격을 남겼다. 전체 961개 샘플이다. 제외한 30초 샘플로 보간을 대조해 최대 약 0.43 m, 최근접 전후 약 2 mm 오차를 확인했다. 수치는 소스 모델에 대한 보간 오차이며 비행 위치의 측정 정확도를 나타내지 않는다.
- 데이터팩과 매니페스트는 `frontend/public/data/chronicle/`에 있다. 요청 파라미터, 소스 모델 ID, 원 응답 해시, 배포 파일 해시와 검증 오차를 매니페스트에 기록했다. 태양 조명 방향도 동일한 기준에서 수집했다. 목성 텍스처와 보이저 3D 모델은 유니버스 천체 카탈로그의 에셋을 재사용한다. 보이저의 표시 크기와 자세는 시각적 표현이다.
- 데이터 갱신 시에만 `python scripts/chronicle/export_voyager.py`를 실행한다. Python 표준 라이브러리와 네트워크가 필요하다. 생성물의 변경과 매니페스트 수치를 검토한 후 두 파일을 함께 저장소에 반영한다.

## 아폴로 11호

[NASA 사후 임무 보고서](https://ntrs.nasa.gov/citations/19700008096)와 [Apollo by the Numbers](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11a_Summary.htm)의 사건 요약을 기준으로 한다. 이벤트 시각은 분 단위로 표시한다. 카탈로그는 `frontend/src/data/chronicle/catalog.js`에 있다.

미션 재현에 사용하는 `frontend/public/data/chronicle/apollo11-saturn-v.glb`는 [NASA / Michael D. Carbajal의 Saturn V](https://science.nasa.gov/3d-resources/saturn-v/) 모델을 바탕으로 한다. 원본의 재질과 UV를 유지하고 주동체를 길이 방향으로 잘라 S-IC, S-II, S-IVB, 어댑터, 기계선, 사령선, 발사 탈출 시스템의 노드로 나눴다. 노드 절단 위치는 원본 모델 형상에서 추정한 시각화용 경계다.

## 참고 구현

4D Orbit Viewer `8ad5eab`의 궤적·시간 제어와 digital-orrery `bdd42d0`의 Horizons 탐사선 카탈로그를 참고했다. 사용 가능한 Horizons 자료로 초기 장면이 구성되어 SpiceyPy와 GMAT는 후속 오프라인 검증 경로로 남겼다.

## 역사 카드 에셋

임무 목록의 국가 표지는 국가의 당시 명칭을 사용한다. 유럽 표지는 ESA 참여를 나타낸다. 기업 줄의 SpaceX 로고는 발사 기업을 식별하는 데 사용한다.

- 미국·대한민국·유럽 표지 · [FlagCDN](https://flagcdn.com/)
- 소련 국기 · [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Flag_of_the_Soviet_Union.svg)
- SpaceX 워드마크 · [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:SpaceX_logo_black.svg)
- 고다드 사진 · [NASA 역사 자료](https://www.nasa.gov/history/95-years-ago-goddards-first-liquid-fueled-rocket/)
- 스푸트니크 모형 · [NASA 역사 자료](https://www.nasa.gov/history/65-years-ago-sputnik-ushers-in-the-space-age/)
- 아폴로 8호 지구돋이 · [NASA / 빌 앤더스](https://science.nasa.gov/resource/apollo-8s-iconic-earthrise/)
- 바이킹 1호 화성 표면 · [NASA / JPL](https://science.nasa.gov/image-detail/amf-a7d1fa7e-b2b0-44aa-8f4f-16d69a8676c4/)

위 자산은 `frontend/public/data/chronicle/history/`에 포함한다. 역사 영상과 혜성 형상 모형은 공식 기록 링크로 연다.

# 2026-12-15 13회차 명세 보완: 핵심 데이터 fixture, README 초안

이 작업은 `2026-12-15-pjt13-spec-check.md`에서 찾은 부족한 점에 대한 후속 작업이다.

## 한 일

- **NF1303 핵심 데이터 fixture**
  - `backend/api/fixtures/chronicle_missions.json`을 만들었다.
    - 크로니클 카탈로그 버전 1개, 임무 135개, 챕터 1,060개로 모두 1,196개 객체다. 크기는 약 690KB다.
    - 불러오기: `python manage.py loaddata chronicle_missions`
  - `backend/api/management/commands/export_chronicle_fixture.py`를 만들었다.
    - `seed_chronicle`로 DB를 갱신한 뒤 이 명령을 실행하면 fixture를 다시 쓴다.
  - `backend/api/test_fixtures.py`를 만들었다.
    - 빈 테스트 DB에 fixture만 넣고, 객체가 500개 이상인지 확인한다.
    - `/api/atlas/chronicle/` 목록과 상세가 200을 돌려주는지 확인한다. 테스트는 통과했다.
- **README 보강 초안**: `docs/submission/README_ADDITIONS_DRAFT.md`
  - 담은 절: 서비스 URL, 핵심 기능, 추천 알고리즘 5종(코드에서 확인한 방식), 생성형 AI 활용, fixture, Git 원칙, Bootstrap·Axios를 쓰지 않은 이유, API 접두사가 셋인 이유.
  - 팀원·업무 분담, Git 규칙 확정, GitLab 스크린샷, AI 도구 사용 설명은 `TODO`로 남겼다.

## 정한 것

- 천체 카탈로그(외계행성·성단)를 fixture로 뽑아 보니 외계행성과 성단만으로 25MB가 넘었다. 저장소에 넣기에는 너무 커서 버렸다.
  - 크로니클 fixture만으로 최소 500개 조건을 넘는다.
  - 카탈로그는 지금처럼 `seed_atlas`로 넣는다.
- README는 직접 고치지 않았다. 사용자가 개발을 끝낸 뒤 한꺼번에 고치기로 했다.

## 사용자가 할 일

- GitLab에 `13-pjt` 프로젝트를 만들고 미러로 푸시한다. 담당 강사를 Maintainer로 넣는다.
- 초안의 `TODO`를 채워 README에 옮겨 붙인다.
- 배포 DB에서 fixture로 데이터를 넣을 일이 있으면 `loaddata chronicle_missions`를 쓴다. 지금 배포는 시드 명령으로 넣은 상태다.

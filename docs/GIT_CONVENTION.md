# Git 규칙

## 이 저장소의 기록

Solar Atlas는 GitHub에서 개발했다. 개발 중에는 커밋과 브랜치 규칙을 따로 정하지 않았고, 대부분 `master`에 바로 커밋했다. "크로니클 7차 개선"처럼 목적이 드러나지 않는 메시지도 많았다.

이 GitLab 저장소의 기록은 2026-12-24부터 아래 규칙에 맞춰 GitHub 기록을 제출용으로 다시 정리한 것이다.

- 여러 목적이 섞인 원본 커밋은 파일 단위로 나눴다. 나눈 커밋은 원본 커밋의 날짜를 함께 쓰며, 중간 커밋 하나만으로는 실행되지 않을 수 있다.
- 커밋 본문의 `원본 커밋`은 GitHub 저장소의 커밋 번호와 메시지다.
- 날짜와 작업 순서는 원본을 따른다. 작성자 이름은 실명으로 통일했다.
- `develop`, `feature/*`, `bugfix/*`, `release/*` 브랜치와 병합 커밋은 정리하면서 작업 단위에 맞춰 만든 것이다. `release/*`의 날짜는 작업 묶음을 나눈 기준이며 실제 배포일이 아니다. 소준호가 GitHub에서 따로 작업한 초저사양 모드와 튜토리얼 브랜치는 갈라진 시점과 병합 결과를 원본대로 옮겼다.
- 다음 파일은 용량과 저작권 때문에 뺐다.
  - 다시 만들 수 있는 검색 색인 `backend/chroma_db`
  - 개발 중에 다른 곡으로 교체한 음원
  - 용량을 줄인 파일로 교체한 README 영상의 이전 판
  - 다시 만들어 교체한 도감 DB(`catalog/codex/codex.sqlite3`)의 이전 판

## 브랜치 (Git Flow)

| 브랜치 | 용도 | 갈라지는 곳 | 합치는 곳 |
|---|---|---|---|
| `master` | 작업 묶음이 끝난 기준 버전 | | |
| `develop` | 작업을 모으는 통합 브랜치 | `master` | |
| `feature/<기능>` | 새 기능과 개선 | `develop` | `develop` |
| `bugfix/<문제>` | `master`에 합치기 전에 찾은 문제 수정 | `develop` | `develop` |
| `release/<날짜>` (같은 날 두 번째부터는 뒤에 용도를 붙임) | `master`에 합치기 전 마지막 정리 | `develop` | `master`, `develop` |
| `hotfix/<문제>` | `master`에 있는 문제의 급한 수정 | `master` | `master`, `develop` |

- 합칠 때는 `--no-ff`로 병합 커밋을 남긴다.
- 작업이 여러 날 이어지면 끝날 때까지 기다리지 않고, 동작하는 단위마다 `develop`에 합친다.
- 작업하는 동안 `develop`이 앞서가면 `develop`을 작업 브랜치에 합쳐 차이를 줄인다.
- 작업 묶음이 끝나면 `release/*`를 거쳐 `master`에 합친다. 정리하면서 고친 내용은 `develop`에도 합친다.
- 문서, 설정처럼 작은 수정은 `develop`에 바로 커밋한다.
- 합친 브랜치도 용도를 확인할 수 있도록 지우지 않는다.

## 커밋 메시지

```
<유형>(<범위>): <무엇을 했는지>

- 바뀐 내용과 이유
```

| 유형 | 쓰는 때 |
|---|---|
| `feat` | 기능을 추가하거나 넓힐 때 |
| `fix` | 버그나 어긋난 표시를 고칠 때 |
| `refactor` | 기능은 두고 구조를 바꿀 때 |
| `perf` | 속도나 용량을 개선할 때 |
| `docs` | 문서를 고칠 때 |
| `test` | 테스트를 추가하거나 고칠 때 |
| `chore` | 설정, 의존성, 데이터, 실행 스크립트를 다룰 때 |

범위는 바뀐 곳을 적는다. 저장소 전체에 해당하면 생략한다.

- 모드: `universe`, `planetarium`, `planner`, `codex`, `odyssey`, `genesis`, `sandbox`, `chronicle`, `community`, `atlas`
- 공통: `mode`, `control`, `settings`, `music`, `sound`, `tutorial`, `ui`, `frontend`, `data`, `assets`, `crawling`, `dev`, `deps`, `deploy`, `repo`, `readme`, `license`

병합 커밋은 Git 기본 형식(예: `Merge branch 'feature/<기능>' into develop`)을 쓴다.

## 커밋 시점

- 한 커밋에는 한 가지 목적만 담는다.
- 기능과 관계없는 수정은 따로 커밋한다.

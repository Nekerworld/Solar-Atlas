# 2026-12-14 다국어 구조와 번역 플랫폼 조사

## 확인한 내용

- 프런트엔드는 Vue 3.5와 Vite를 사용한다. package.json에 vue-i18n 의존성은 없었다. 설정의 언어는 아틀라스 답변 언어로 요청에 전달된다.
- frontend/src의 Vue·JS 파일 379개 가운데 329개에 한글이 포함되어 있었다. 주석과 검색어도 포함하는 파일 단위 집계다. 3D 계기판은 Canvas에도 문자열을 그린다.
- 크로니클 원본에는 임무 135개와 챕터 1,060개가 있다. 원본 데이터는 시드 명령으로 Django DB에 들어가며, 프런트엔드는 임무를 API에서 받는다. 사진 무대에는 한국어 챕터 문구로 이미지를 고르는 규칙이 있다.
- 도감 SQLite에서 천체 172,569개, 별칭 310,140개, 탐색 항목 177,457개, 본문 글 101개를 확인했다. 본문 테이블에 언어 필드가 있고 천체 허브는 한국어 우선으로 조회한다.
- 아스테리아의 응답 지시와 날짜 처리에는 한국어와 한국 시간대가 사용된다. 아틀라스 API는 답변 언어를 별도로 받는다.
- Crowdin 공식 문서에서 GitHub 동기화, 번역 PR, 스크린샷과 용어집, 자리표시자 검사를 확인했다. 무료 플랜 안내에는 hosted words 4만과 번역 메모리 기여 조건이 있다. 오픈소스 지원은 별도 신청이며 공식 자격 조건이 있다. Weblate 공식 문서에서 자체 호스팅과 공개 자유 소프트웨어 프로젝트용 호스팅 신청, GitHub·GitLab 연동을 확인했다.

## 수행 범위

작업 트리와 도감 SQLite를 읽고 외부 도구 문서를 확인했다. 앱 코드를 변경하거나 번역 서비스에 저장소 데이터를 제출하지 않았다. 번역량은 집계하지 않았고 컴파일·브라우저 테스트와 실제 동기화는 수행하지 않았다.

- [Vue I18n 지연 로딩](https://vue-i18n.intlify.dev/guide/advanced/lazy)
- [Crowdin GitHub 연동](https://support.crowdin.com/github-integration/)
- [Crowdin 요금](https://crowdin.com/pricing)
- [Crowdin 오픈소스 신청](https://crowdin.com/product/for-open-source)
- [Weblate 호스팅](https://weblate.org/en/hosting/)
- [Weblate 버전 관리 연동](https://docs.weblate.org/en/latest/vcs.html)

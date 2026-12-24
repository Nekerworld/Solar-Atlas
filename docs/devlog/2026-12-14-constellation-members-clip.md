# 별자리 구성 별 목록: 글자 위쪽 잘림

날짜: 2026-12-14

## 증상

- 별자리를 고르면 오른쪽에 구성 별 목록(`constellation-members`)이 나온다.
- 그 목록의 별 이름 위쪽이 잘려 보였다(예: '북극성(폴라리스)').

## 원인

- 이름 글자 `span`은 긴 이름을 말줄임하려고 `overflow: hidden`을 쓴다.
- 부모 버튼의 `line-height: 1`(18px 글자에 18px 줄)을 물려받는다.
- `overflow: hidden` 상자는 줄 높이 안쪽만 그린다. 그래서 줄보다 높은 한글 글자의 위쪽이 잘렸다.

## 수정

- `GroundView.vue`의 `.constellation-member-name > span`에 `line-height: 1.3`을 줬다. 줄 높이가 23.4px가 된다.
- 바이어 배지와 버튼 배치는 그대로다.

## 확인

- `npx vite build`: 통과.
- 브라우저: 작은곰자리를 고른 뒤 이름 7개의 `clientHeight`가 `scrollHeight`와 같았다(23px). 글자가 줄 상자를 넘지 않는다.
- 확인 뒤 별자리 선택을 닫았다.

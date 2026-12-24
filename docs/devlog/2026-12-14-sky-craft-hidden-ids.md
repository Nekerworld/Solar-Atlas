# 천구: 보이저 1호를 켰다 끄면 주노가 보이고 사라지지 않던 문제

날짜: 2026-12-14

## 증상

- 천구의 기타 > 탐사선에서 보이저 1호를 켰다가 끄면, 목록에서는 꺼져 있는 주노가 하늘에 보였다.
- 주노를 끄려고 해도 사라지지 않았다.

## 원인

- `SkyPicker`는 Horizons 소천체(위성·왜소행성·소행성·혜성·탐사선)의 id를 `sky:juno`처럼 쓴다(`skyBodies.js` `toObjects`).
- 숨김 목록(`hiddenSkyList`)도 이 id를 그대로 천구에 보냈다.
- 천구 덧그림(`public/sky/entry.js`의 `createSkyOverlay`)은 숨김을 표의 id(`juno`, `voyager-1`)로 찾는다(`isHidden`: `S.has(String(id).toLowerCase())`).
- 그래서 Horizons 소천체의 개별 숨김은 천구에 하나도 닿지 않았고, 분류 숨김만 통했다.
  - 처음에는 탐사선 분류 전체가 숨겨져 있어 문제가 드러나지 않았다.
  - 보이저 1호를 켜면 분류가 열린다. 나머지 탐사선은 `sky:` id로 개별 숨김이 걸리지만 천구는 이를 모른다. 그래서 모든 탐사선이 보이게 되고, 시야에 있던 주노가 나타났다.
  - 이후 끄기도 `sky:` id로만 보내져 사라지지 않았다.

## 수정

- `src/scene/skyVisibility.js`의 `hiddenSkyList`: `sky:`로 시작하는 숨김 id에 대해 접두어를 뗀 표 id도 함께 보낸다.
  - 예: `sky:juno`이면 `juno`도 보낸다.
  - 기존 id는 그대로 둔다. 성운 등 다른 곳에서 쓰는 `nebula:m42` 같은 id도 영향이 없다.
- 같은 원인으로 기본에서 숨겨 둔 Horizons 위성(유니버스 기본 프리셋에 없는 위성)의 개별 숨김도 이제 천구에 닿는다.

## 확인

- `tests/unit/skyVisibility.test.js`에 회귀 테스트를 추가했다.
  - 탐사선 분류를 끈 뒤 보이저 1호를 켰다 끈다.
  - 숨김 목록에 `sky:juno`, `juno`, `sky:voyager1`, `voyager1`이 모두 들어 있는지 확인한다.
- `npx vitest run`: 71개 파일, 477개 통과.
- `npx vite build`: 통과.
- 브라우저: 보이저 1호를 켰다 끈 뒤 천구로 가는 `atlas:visibility` 메시지를 받아 봤다.
  - `sky:voyager-1`, `sky:juno` 등과 함께 `voyager-1`, `voyager-2`, `new-horizons`, `juno`, `pioneer-11`이 들어 있다.
  - 탐사선 분류는 열린 상태다(categories에 `craft` 없음).
  - 목성 주변을 확대한 화면에서는 주노 이름표가 보이지 않았다. 다만 이전 방식 목록을 보내 비교하는 화면 확인은 시야가 어긋나 하지 못했다.
- 확인 뒤 페이지를 새로 불러 상태를 되돌렸다.

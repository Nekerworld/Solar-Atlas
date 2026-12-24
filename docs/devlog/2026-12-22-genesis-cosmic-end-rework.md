# 2026-12-22 제네시스 '우주의 끝' 개편

세 가지 결말(열죽음·빅 립·빅 크런치)로 이어지는 6개 장은 그대로 두고, 대본·3D 장면·카드를 새로 만들었다. 자막은 19개, 약 8분 40초다.

## 고친 내용
| 구분 | 전 | 후 |
|---|---|---|
| 자막 위 글자 | 시간이 아닌 말이 섞임 | 모두 시각이나 남은 시간 |
| 빅 크런치 | 한 점으로 모인다고 설명 | 우주 전체가 한없이 압축됨. 그 뒤는 알 수 없음 |
| 원인 설명 | 결과만 말함 | 별이 멈추는 까닭, 은하가 흩어지는 까닭, 큰 것부터 풀려나는 까닭을 추가 |
| 근거의 세기 | 결말을 단정 | 열죽음이 가장 가능성 높음, 나머지는 어떤 계산의 예인지 밝힘 |
| 왼쪽 패널 시각 | "…(일어난다면)년"처럼 단위가 잘못 붙음 | 문장 전체를 데이터에 적음 |

## 장면
- `genesisFate.js`가 모드와 진행 p로 부품의 값을 정하고, `genesisFateParts.js`의 부품이 그린다. 값이 p로만 정해져 멈춤과 재생 바 이동에서도 장면이 맞는다(별의 표면 무늬처럼 되풀이되는 움직임만 시간을 쓴다).
- 새 장면: 먼 은하의 초신성, 붉어지며 사라지는 은하, 식는 적색왜성, 갈색왜성의 충돌, 블랙홀 증발, 온도 차이가 사라지는 하늘, 은하·행성계·지구·원자가 차례로 찢어지는 빅 립, 은하가 겹치고 별이 끓는 빅 크런치.
- 지구 조각: 조각 경계를 이웃한 두 중심의 이등분면에 맞춰 톱니 모양을 없앴다.
- 자막이 놓이는 자리에서는 은하·입자·조각을 옅게 그린다.

## 카드
- 20종을 새로 그렸다. 전에는 같은 막대와 목록이 모든 장에서 되풀이되었다.
- '세 가지 결말'은 왼쪽 강조선을 없애고, 암흑 에너지가 그대로일 때·강해질 때·약해질 때를 세 칸으로 나란히 놓았다. 카드에 색 있는 왼쪽 세로선은 쓰지 않는다.

## 다음 이야기
- 우주의 끝 → 우주의 시작으로 이었다.
- 이어 보기는 되풀이되는 '우주의 시작' 조각을 건너뛰는데, 그 조각이 이야기의 전부라 빈 화면이 될 뻔했다. 건너뛰고 남는 장이 없으면 건너뛰지 않는다(`buildStoryChapters`, 테스트 추가).

## 확인
- 6개 장을 구간으로 나누어 실제 속도로 재생하고, 사이의 짧은 구간은 시점을 옮겨 보았다. 다음 이야기 버튼도 눌러 확인했다.
- 1280×720에서 모든 자막의 카드를 두 시점씩 쟀다. 글자 잘림과 카드 밖 넘침이 없다.
- 단위 테스트와 빌드 통과.

## 참고
- 빅 립의 시각은 2003년 논문의 예(w = -1.5, 약 220억 년 뒤), 빅 크런치의 시각은 2025년 논문의 계산(수명 약 333억 년)이다. 은하 지도(DESI)의 결과가 바뀌면 함께 고쳐야 한다.
- 빅 크런치의 하늘은 자막이 읽히도록 실제보다 어둡게 그렸다. 온도에 맞는 색은 카드에 있다.
- `2026-12-22-genesis-card-text-scrub-bar.md`에 남겨 둔 '우주의 끝 미교정' 항목은 이 작업으로 끝났다.

## 남은 일: 왼쪽 강조선 없애기
카드와 목록에는 색 있는 왼쪽 세로선을 쓰지 않기로 했다. 아래 세 곳이 남아 있고, 아직 고치지 않았다. 경로는 `frontend/src/` 기준, 줄 번호는 2026-12-22 기준이다.

| 위치 | 화면 | 지금 |
|---|---|---|
| `components/genesis/GenesisDestiny.vue:95, 97` `.gd-row` | 제네시스: 질량에 따른 별의 운명 목록 | 갈래 색 3px 선 |
| `views/GenesisView.vue:1225, 1226` `.gx-climates li` | 제네시스: 행성별 기후 목록 | 기후 색 3px 선 |
| `components/ChatTurn.vue:382` `.chat-source-excerpt blockquote` | 챗봇: 출처 인용문 | 옅은 주황 2px 선 |

### 1. 별의 운명 목록
질량 범위 글자(`.gd-range`)에 이미 갈래 색이 있어 선만 지우면 된다.
- 95줄: `border-left: 3px solid var(--c);` 삭제. 앞의 `border: 1px solid #ffffff0c`가 네 변에 그대로 적용된다.
- 97줄: `border-left-color: var(--c);` 삭제. 고른 항목은 지금 있는 배경색과 테두리색으로 구분된다.

### 2. 행성별 기후 목록
기후를 나타내는 색이 선에만 있으므로, 색을 행성 이름으로 옮긴다. 1225~1227줄을 아래로 바꾼다.
```css
.gx-climates li { --c: #5bd08a; display: grid; grid-template-columns: auto 1fr; gap: 0 8px; padding: 5px 8px; border: 1px solid #ffffff0c; border-radius: 8px; background: #ffffff04; }
.gx-climates li.hot { --c: #ffb066; } .gx-climates li.runaway { --c: #ff6b5a; } .gx-climates li.cold { --c: #8fc6ff; }
.gx-climates b { color: var(--c); font-weight: 500; }
```

### 3. 챗봇 출처 인용문
선 대신 옅은 배경으로 인용문을 구분한다. 382줄을 아래로 바꾼다.
```css
.chat-source-excerpt blockquote { margin:7px 0;padding:8px 10px;border-radius:8px;background:#ffffff08;white-space:pre-wrap; }
```

### 고치지 않아도 되는 곳
`border-left`를 검색하면 함께 나오지만 카드 강조선이 아니다.
- 패널·구역을 나누는 옅은 1px 선: `ChatTurn.vue:320`, `LauncherHangar.vue:590`, `ObservationGlobe.vue:561`, `PlaceMap.vue:95`, `PlannerView.vue:1449`, `PostView.vue:216`
- 그림의 기준선·눈금: `GenesisRemnant.vue:140`, `GenesisSolar.vue:390`, `GenesisTimeline.vue:103`
- 재생 삼각형과 바늘 모양: `ChronicleGraph.vue:855`, `LauncherHangar.vue:626`, `OdysseyView.vue:1280`
- 비행 계기판의 속도·고도 칸(`OdysseyView.vue:1298, 1299`): 좌우 대칭인 계기 모양이다. 이것도 거슬리면 두 줄의 2px 선을 지운다.

### 고친 뒤 확인
- 별의 운명 목록에서 고른 항목이 다른 항목과 구분되는지, 기후 목록에서 네 가지 색이 구분되는지 본다.
- `frontend`에서 `npx vitest run`과 `npm run build`를 돌린다.

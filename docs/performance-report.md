# Solar Atlas 성능 최적화 보고서

- 작성일: 2026-12-04
- 범위: `frontend/` (Vue 3 + three.js). 백엔드는 이번에 보지 않았습니다.
- 방식: 코드는 고치지 않고 정적으로 분석했습니다. 수치는 `npx vite build`(임시 폴더로 출력) 결과와 `public/` 파일 크기에서 가져왔습니다.
- 한계: 브라우저에서 프레임 시간이나 힙을 재지는 않았습니다. 그래서 아래의 "예상 효과"는 코드 분석으로 추정한 값입니다. 고치기 전과 후에 DevTools Performance 기록으로 확인하는 것을 권합니다.

## 1. 우선순위 요약 (효과 대비 난이도 순)

| # | 문제 | 위치 | 효과 | 난이도 |
|---|---|---|---|---|
| 1 | 내비볼을 33ms마다 300×300 픽셀 JS 루프로 다시 그림(픽셀마다 배열 할당) | `MissionStage.vue:123`, `:185-219` | 큼 | 쉬움~중간 |
| 2 | 연기 입자 업데이트에서 입자마다 `Color.clone()` 2개와 `positions.set([..])` 배열 생성 | `scene/chronicle/models.js:611-635` | 중간~큼(GC) | 쉬움 |
| 3 | 연기 입자 약 1700개를 매 프레임 비교 함수로 전부 정렬 | `models.js:596-605` | 중간 | 쉬움 |
| 4 | `u.value`를 매 프레임 바꿔서 이에 의존하는 computed와 템플릿이 프레임마다 다시 평가됨 | `MissionStage.vue:91-100` | 중간~큼 | 중간 |
| 5 | 정보창 `readout`을 30ms마다 새 배열로 교체해서 매번 v-for를 다시 렌더 | `MissionStage.vue:119-121`, `:536` | 중간 | 쉬움 |
| 6 | 지명 콜아웃 rAF가 항상 돌고, 매 프레임 `getBoundingClientRect()`로 강제 레이아웃을 일으킴 | `components/PlaceMissionCallout.vue:19-29` | 중간 | 쉬움 |
| 7 | `surface` 청크 1.9MB(gzip 248KB) | `data/surfacePlaces.js:14` | 중간(첫 진입) | 중간 |
| 8 | 엔트리 경로의 `main` 597KB, `viewMode` 445KB, `three` 617KB 청크 | 빌드 결과 | 중간 | 중간 |
| 9 | 8k JPG 텍스처(달·수성 각각 15MB, 구름 12MB)와 압축 안 된 노멀맵 PNG | `data/astronomicalBodyData.js:34,66,83` | 큼(로딩·VRAM) | 중간 |
| 10 | 크로니클 프레임 루프의 `clone()`과 `new Vector3` 할당 | `scene/chronicle/stageScene.js:335-490` | 작음 | 쉬움 |
| 11 | 이벤트 리스너와 dispose 짝이 맞지 않는 곳 | `nearbyLayer.js:398,568-575,1738-1744`, `surfaceLabels.js:37`, `astronomicalBody.js:152` | 작음(누수) | 쉬움 |
| 12 | 음악 64곡(m4a, 241MB)과 GLB 370개(201MB)의 배포·캐시 전략 | `public/assets/music`, `public/assets/models` | 중간(배포) | 중간 |

빠르게 효과를 볼 수 있는 묶음은 **1·2·3·5·6**입니다. 모두 고칠 범위가 한 파일 안에 있고, 크로니클 임무 무대의 프레임 끊김과 GC 멈춤에 직접 영향을 줍니다.

---

## 2. 빌드·번들 측정값

`npx vite build` 결과에서 큰 청크만 골랐습니다. 빌드 시간은 7.5초였고, 500KB를 넘는 청크가 있다는 경고가 나왔습니다.

| 청크 | 크기 | gzip | 비고 |
|---|---:|---:|---|
| `surface-*.js` | 1,914 KB | 248 KB | `catalog/sqlite/surface.json` (동적 import) |
| `three.module-*.js` | 617 KB | 156 KB | three.js 전체 |
| `main-*.js` | 597 KB | 170 KB | 유니버스 본체 |
| `viewMode-*.js` | 445 KB | 170 KB | 여러 뷰가 함께 쓰는 공용 청크 |
| `catalog-*.js` | 296 KB | 78 KB | |
| `OdysseyView` | 144 KB | 55 KB | |
| `stageScene` | 132 KB | 51 KB | 크로니클 무대 |
| `ChronicleView` | 125 KB | 48 KB | `history.js`(원본 343KB)가 포함됨 |

- 엔트리 `index-*.js`는 26KB로 작고, 각 뷰는 이미 라우트 단위로 나뉘어 있습니다. 구조 자체는 잘 잡혀 있습니다.
- `surface.json`은 이미 동적 import로 불러옵니다(`surfacePlaces.js:14`). 다만 JSON 하나가 통째로 JS 청크가 되어서, 한 천체의 지명만 필요할 때도 1.9MB를 받아 파싱합니다.

### #7 surface 청크 (효과 중간 · 난이도 중간)

- **왜 느린가**: JS 청크로 된 JSON은 객체 리터럴 전체를 파싱하고 메모리에 올려야 합니다. 그래서 첫 지명 표시가 늦어집니다(BodyPicker, AtlasCodex).
- **개선 방법**:
  1. 빌드 스크립트에서 천체별 JSON으로 나눕니다(`public/data/surface/<body>.json`). 그다음 `fetch`로 필요한 천체만 받게 하고, `surfacePlaces.js`의 `seedByBody` 캐시를 천체 단위로 바꿉니다.
  2. 그보다 간단한 방법으로는 `?url`로 import한 뒤 `fetch().then(r => r.json())`을 써도 됩니다. JSON.parse는 JS 파싱보다 빠릅니다.
  3. 등급 0~1만 그리게 되었으므로, 유니버스용으로 등급 0~1만 담은 작은 파일을 따로 두는 것도 좋습니다.

### #8 큰 공용 청크 (효과 중간 · 난이도 중간)

- **개선 방법**: `rollup-plugin-visualizer`(또는 `vite-bundle-visualizer`)로 `main`과 `viewMode`에 무엇이 들어 있는지 먼저 확인합니다. `viewMode`가 445KB인 것은 대개 큰 데이터 모듈을 여러 뷰가 정적으로 import하기 때문입니다. 원인 모듈을 찾으면 동적 import로 돌립니다.
- three.js는 `three/examples` 대신 `three/addons`에서 필요한 것만 쓰는지 확인합니다. `three` 청크는 대부분의 뷰가 쓰므로 지금처럼 독립 청크로 두는 것이 맞습니다.
- `ChronicleView`에 들어간 `history.js`(343KB 원본)는 `ChronicleGraph.vue`만 사용합니다. 그래프 패널을 처음 열 때 `defineAsyncComponent`로 불러오면 크로니클의 첫 진입이 가벼워집니다.

---

## 3. 크로니클 임무 무대

### #1 내비볼 픽셀 루프 (효과 큼 · 난이도 쉬움~중간)

위치: `components/chronicle/MissionStage.vue:123-126`(호출), `:185-219`(그리기)

- **왜 느린가**:
  - 300×300 = 9만 픽셀 중 원 안쪽 약 7만 픽셀마다 `asin`, `atan2`, `sqrt`를 계산합니다.
  - 픽셀마다 `v = [..]`, `c = [..]`, `c.map(..)` 같은 **배열 2~3개를 새로 만듭니다**. 그러면 초당 약 30회 × 7만 × 2~3개 ≈ **초당 400만~600만 개의 단명 배열**이 생깁니다. 이것이 Minor GC를 계속 일으켜서 무대 렌더 프레임까지 흔듭니다.
  - `createImageData`도 매번 새로 만듭니다(360KB).
- **개선 방법** (효과가 큰 순서):
  1. **GPU로 옮기기**: 내비볼을 three.js 구체에 하늘/땅 텍스처를 입힌 것으로 바꿉니다. 작은 별도 렌더러나 메인 렌더러의 scissor 뷰포트로 그리고, 자세 쿼터니언만 바꾸면 됩니다. 이렇게 하면 CPU 비용이 거의 0이 됩니다.
  2. **최소 수정**: 배열 할당을 없앱니다. `v`와 `c`를 스칼라 변수(`vx, vy, vz, r, g, b`)로 바꾸고, `ImageData`는 한 번만 만들어 재사용합니다. 그리고 자세가 바뀌지 않았으면 다시 그리지 않습니다(`up·nose` 내적 차이 < 1e-4이면 건너뜀).
  3. 해상도를 150×150으로 줄입니다. CSS 크기가 150px이라 DPR 1에서는 차이가 없고, DPR 2에서만 약간 흐려집니다. 그러면 비용이 1/4이 됩니다.

### #2 연기 입자 업데이트의 할당 (효과 중간~큼 · 난이도 쉬움)

위치: `scene/chronicle/models.js:625-627`

```js
positions.set([x, y, z], i * 3);
c.copy(a < 1.5 ? hot.clone().lerp(warm, ...) : warm.clone().lerp(pale, ...));
colors.set([c.r, c.g, c.b], i * 3);
```

- **왜 느린가**: 입자 1개마다 배열 2개와 `Color` 1개를 새로 만듭니다. 1700개 × 60fps면 **초당 약 30만 개의 객체**가 생깁니다.
- **개선 방법**: `positions[i*3]=x; positions[i*3+1]=y; …`처럼 직접 대입합니다. 색은 `c.copy(hot).lerp(warm, t)`로 바꿔서 `clone()`을 없앱니다. 수정 범위는 세 줄입니다.
- 추가로, 살아 있는 입자가 없을 때(모두 `alphas=0`)는 4개 속성의 `needsUpdate`를 건너뛰어 GPU 업로드를 아낍니다.

### #3 연기 입자 깊이 정렬 (효과 중간 · 난이도 쉬움)

위치: `models.js:596-605` (`onBeforeRender`)

- **왜 느린가**: 매 프레임 `order.sort((x,y)=>depth[y]-depth[x])`를 실행합니다. 1700개를 비교 함수로 정렬하면 비교가 약 1.8만 번 일어나고, 그때마다 JS 콜백을 호출합니다. 여기에 `index` 버퍼 전체를 GPU로 다시 올리는 비용이 더해집니다. 죽은 입자(`depth=-1`)까지 모두 정렬합니다.
- **개선 방법**:
  1. 카메라가 거의 움직이지 않았으면(`camLocal` 이동이 작으면) 2~4프레임에 한 번만 정렬합니다. 연기가 천천히 움직이므로 눈으로는 차이가 거의 보이지 않습니다.
  2. 살아 있는 입자만 앞쪽에 모아서 정렬하고, `geometry.setDrawRange(0, alive)`로 그리는 개수도 줄입니다.
  3. 깊이를 정수 키로 바꿔 기수 정렬(radix sort)을 하거나, `Uint32Array`에 `(depthKey<<11)|index` 형태로 넣고 `TypedArray.prototype.sort()`(비교 함수 없음)를 쓰면 몇 배 빨라집니다.

### #4 매 프레임 `u.value` 변경으로 인한 반응성 연쇄 (효과 중간~큼 · 난이도 중간)

위치: `MissionStage.vue:91-100` (`tick`)

- **왜 느린가**: 재생 중에는 `u.value`가 매 프레임 바뀝니다. 그러면 `jd`, `chapter`, 진행률 같은 computed와 이를 쓰는 템플릿 부분(타임라인 `v-for chapters` ×2(`:652`, `:664`), 고도 눈금, 테이프)이 **60fps로 다시 평가되고 패치**됩니다. 엔진음, 분리 이벤트 검사(`events.value` 순회와 정규식 `/분리/`)도 매 프레임 돕니다.
- **개선 방법**:
  - 프레임 루프 안에서는 일반 변수 `uRaw`로 시간을 진행시키고, `u.value = uRaw`는 약 10~15Hz로만 반영합니다. 슬라이더 위치는 CSS 변수(`el.style.setProperty('--u', …)`)로 직접 갱신합니다.
  - 분리 이벤트 목록은 챕터마다 한 번 미리 걸러 둡니다(`events.filter(e => /분리/.test(e.title))`).
  - DevTools의 Vue 확장에서 "Performance → Component render"로 재생 중 MissionStage의 렌더 횟수를 재 보면 효과를 수치로 확인할 수 있습니다.

### #5 정보창 30ms 갱신 (효과 중간 · 난이도 쉬움)

위치: `MissionStage.vue:119-121`, 템플릿 `:536`

- **왜 느린가**: `controller.readout()`이 매번 새 배열(`[[key, value], …]`)을 돌려주고, 이를 `ref`에 넣습니다. 그러면 깊은 반응성 프록시가 만들어지고 v-for 전체가 다시 비교됩니다. 33Hz는 사람이 숫자를 읽을 수 있는 속도보다 빠릅니다.
- **개선 방법**: `readout`을 `shallowRef`로 바꾸고, 값 문자열이 같으면 대입하지 않습니다(이전 배열과 비교). 갱신 주기는 약 100ms(10Hz)로도 충분히 부드럽습니다. 숫자가 계속 변하는 칸만 `textContent`로 직접 쓰는 방법도 있습니다.

### #10 무대 프레임 루프의 소소한 할당 (효과 작음 · 난이도 쉬움)

위치: `scene/chronicle/stageScene.js:335-490`

- 프레임 함수 안에 `V()` 8곳, `new THREE.Vector3` 3곳, `.clone()` 6곳이 있습니다. 대부분은 전환이 시작될 때만 실행되지만, `:367`의 `desired.up ?? new THREE.Vector3(0,1,0)`은 매 프레임 실행될 수 있습니다. 모듈 수준 상수 `UP`을 하나 두고 재사용하면 됩니다.
- `stageGeo.js`에는 `.clone()`이 31곳 있습니다. 그중 `update()` 경로(`:789`, `:792`, `:1242-1246`)에서 호출되는 것만 모듈 스크래치 벡터로 바꾸면 됩니다.
- `const key = \`${world.name}|…\``처럼 매 프레임 문자열을 만드는 코드는 챕터가 바뀔 때만 다시 계산하도록 바꿀 수 있습니다.

### 렌더러 설정 참고

- `stageScene.js:31`: 렌더러를 `antialias: true`와 `logarithmicDepthBuffer: true`로 만듭니다. 로그 깊이 버퍼는 프래그먼트 셰이더에서 `gl_FragDepth`를 쓰기 때문에 early-Z가 꺼지고, 연기·플룸 같은 투명 오버드로가 많은 장면에서 비쌉니다. 원/근 두 씬으로 나눠 그리고 있으므로(`:102-103`) 근거리 씬에서는 로그 깊이를 꺼 볼 만합니다. 다만 두 씬이 렌더러를 공유하므로 이 경우 렌더러를 나눠야 합니다.
- `renderPixelRatio()`(`data/preferences.js:46`)에는 기본 상한이 없습니다. DPR 3 모바일·고해상도 모니터에서는 픽셀 수가 9배가 됩니다. 크로니클 무대에서는 `renderPixelRatio(2)`처럼 상한을 두기를 권합니다.

---

## 4. 유니버스 씬

### #6 지명 콜아웃 rAF (효과 중간 · 난이도 쉬움)

위치: `components/PlaceMissionCallout.vue:19-29`

- **왜 느린가**:
  - 콜아웃이 없을 때도 rAF가 **항상 돕니다**.
  - 콜아웃이 있을 때는 매 프레임 `getBoundingClientRect()`를 호출합니다. 같은 프레임에 `surfaceLabels.js:84-85`가 라벨 `style.transform`을 쓰고 있어서, **읽기·쓰기 순서가 엇갈리면 강제 동기 레이아웃(layout thrash)**이 생깁니다.
- **개선 방법**:
  1. `placeCallout`이 없으면 루프를 멈추고, `watch(placeCallout)`에서 다시 시작합니다.
  2. DOM을 측정하지 말고, `surfaceLabels.update()`가 이미 계산한 화면 좌표(`point.x/y`)를 store로 내보내 그대로 씁니다. 그러면 레이아웃을 읽을 일이 없어집니다.

### 표면 라벨 DOM 갱신 (`scene/surfaceLabels.js:62-86`) — 효과 작음

- 등급 0~1만 그리도록 줄였으므로 개수 부담은 이미 크게 줄었습니다.
- 남은 개선: 투명도가 0인 라벨은 `transform`도 쓰지 않습니다. `style.opacity`는 값이 바뀔 때만 씁니다(문자열 비교, 또는 이전 값을 숫자로 캐시). 카메라와 천체 행렬이 바뀌지 않은 프레임에서는 `update`를 통째로 건너뜁니다.

### `solarScene.js` 렌더 루프

- `:825`의 `animate`가 rAF로 계속 렌더합니다. 카메라나 시간이 멈춰 있고 애니메이션이 없을 때 렌더를 건너뛰는 "더티 플래그" 방식을 쓰면, 유휴 상태의 GPU·배터리 사용을 크게 줄일 수 있습니다(노트북에서 체감이 큼). 탭이 숨겨졌을 때는 브라우저가 rAF를 멈추므로 따로 처리할 필요가 없습니다.
- `:570, :586, :607, :611, :738, :773-801`의 `clone()`은 사용자 입력이나 전환 시점에만 실행되므로 문제가 되지 않습니다.
- `:900, :917, :926`의 `getBoundingClientRect()`는 포인터 이벤트에서만 호출되므로 문제가 되지 않습니다.

---

## 5. 자산

### #9 텍스처 (효과 큼 · 난이도 중간)

| 파일 | 크기 |
|---|---:|
| `8k_moon.jpg` | 15.0 MB |
| `8k_mercury.jpg` | 15.0 MB |
| `8k_earth_clouds.jpg` | 11.6 MB |
| `8k_mars.jpg` | 8.4 MB |
| `4k_ceres_fictional.jpg` | 5.3 MB |
| `8k_earth_daymap.jpg` | 4.6 MB |
| `8k_sun.jpg` | 3.7 MB |
| `models/natural/Haumea/normal_1.png` | 9.7 MB |
| `baked-nebulae/*/overview.png` | 각각 3.9~8.1 MB |

- **왜 느린가**: 8k RGBA 텍스처 하나는 GPU에서 약 **256MB(밉맵 포함 약 341MB)**를 차지합니다. JPG 디코딩도 메인 스레드에서 수백 ms가 걸립니다. 달과 수성의 JPG가 15MB인 것은 품질이 지나치게 높게 저장되었다는 뜻입니다(같은 해상도의 지구 데이맵은 4.6MB).
- **개선 방법**:
  1. **KTX2(Basis/UASTC·ETC1S)로 변환**하고 `KTX2Loader`를 씁니다. 그러면 VRAM이 1/4~1/8로 줄고 디코딩이 GPU에서 이루어집니다. 처음에는 `toktx` 같은 도구를 한 번 돌리면 됩니다.
  2. 단계적 로딩: 2k를 먼저 보여 주고, 해당 천체에 가까이 갔을 때만 8k로 바꿉니다. 수성, 세레스처럼 자주 보지 않는 천체는 8k를 기본으로 받지 않습니다.
  3. 당장 할 수 있는 일로는 JPG를 품질 85, 4:2:0으로 다시 저장하는 것만으로도 15MB → 5MB 안팎이 됩니다. 성운 `overview.png`는 WebP나 AVIF로 바꿉니다.
  4. `ImageBitmapLoader`(`createImageBitmap`)를 쓰면 디코딩이 워커 스레드에서 이루어집니다.

### GLB 모델 (370개, 201MB)

- 가장 큰 것은 `community/hubble/hubble.glb` 11.5MB, `juno.glb` 9.2MB입니다. `DRACOLoader` 청크가 이미 있으니, 큰 모델에 Draco나 meshopt 압축과 텍스처 KTX2 변환(`gltf-transform optimize`)을 적용하면 50~80%를 줄일 수 있습니다.
- `webb/textures/*_normal.png`(4~6MB) 같은 노멀맵도 KTX2로 바꾸는 것이 좋습니다.
- 크로니클에서는 같은 모델을 `clone()`으로 재사용하고 있어서(`stageScene.js:186, 269`) 지오메트리가 공유됩니다. 이 부분은 좋습니다.

### #12 오디오

- 효과음 mp3는 7개, 2.3MB로 문제가 없습니다.
- 음악은 **m4a 64곡, 241MB**입니다. 배포에 포함된다면 저장소와 배포 크기의 가장 큰 부분입니다. 재생할 때만 `<audio preload="none">`으로 스트리밍하는지 확인하고, 플레이리스트를 미리 로드하지 않도록 합니다. 가능하면 96~128kbps AAC나 Opus로 다시 인코딩하고, 저작권 문제가 있는 곡은 배포에서 빼는 것도 함께 검토하기를 권합니다.
- 엔진음 그레인 루프는 `AudioBufferSourceNode`를 그레인마다 만든다면 GC 부담이 생깁니다. 버퍼 하나를 `loop`로 재생하고 `playbackRate`나 `gain`만 바꾸는 방식이 더 가볍습니다.

---

## 6. 메모리 누수 가능성 (#11, 효과 작음 · 난이도 쉬움)

| 위치 | 내용 | 권고 |
|---|---|---|
| `nearbyLayer.js:398` | `controls.addEventListener("start", () => …)` — 익명 함수라 제거되지 않음 | 핸들러를 필드에 저장하고 `dispose`에서 `removeEventListener` 호출. controls를 dispose한다면 실제 누수는 없음 |
| `nearbyLayer.js:568-575, 1738-1744` | 버튼과 캡션 DOM에 리스너를 붙임 | DOM 노드를 제거하면 함께 수거되므로 노드가 확실히 `remove()`되는지만 확인. 목록을 다시 만들 때 이전 노드를 지우는지 점검 |
| `surfaceLabels.js:37`, `astronomicalBody.js:152` | 라벨 click 리스너(제거 코드 없음) | 위와 같음. 라벨 요소를 `dispose`에서 DOM에서 떼어내면 문제없음 |
| `stageScene.js:491` | rAF를 시작하고 `disposed` 플래그와 `cancelAnimationFrame` 1회로 정리 | 정상 |
| `MissionStage.vue` | rAF 3곳, 해제 1곳. `tick`은 `disposed`로 막힘 | 나머지 2곳(`nextTick` 성격의 1회성 rAF로 추정)이 반복 호출이 아닌지 확인 |
| `models.js` 연기·플룸 | `dispose` 8곳 | 챕터나 임무를 바꿀 때 `ShaderMaterial`과 `BufferGeometry`를 dispose하는지 `renderer.info.memory`로 확인 권장 |
| `plumeStyles.js` | `dispose` 0곳, 공유 유니폼(`:83-89`)은 모듈 싱글턴 | 재질을 임무마다 만든다면 호출하는 쪽에서 dispose해야 함 |

**확인 방법**: 크로니클에서 임무 A → B → A를 열 번 오간 뒤, `renderer.info.memory.geometries/textures`와 DevTools Memory 스냅샷의 `Detached HTMLElement` 수를 비교합니다.

---

## 7. 권장 진행 순서

1. **1단계 (반나절)**: #2, #3, #5, #6, #10을 고치고, 내비볼(#1-2)은 배열 할당 제거와 변화 없을 때 건너뛰기까지만 합니다. Performance 기록으로 크로니클 재생 중 GC 빈도와 프레임 시간을 전후 비교합니다.
2. **2단계 (1~2일)**: #4(반응성을 더 낮은 주기로 갱신), 내비볼 GPU화(#1-1), 렌더 더티 플래그, DPR 상한.
3. **3단계 (자산 파이프라인)**: #9 KTX2와 단계적 텍스처, GLB 압축, #7 surface 분할, #8 번들 분석.

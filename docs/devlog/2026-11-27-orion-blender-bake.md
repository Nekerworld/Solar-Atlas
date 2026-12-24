# 개발 기록 2026-11-27: 오리온 분자운 Blender 베이크, 편의 기능

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `ecb85a1` | 07:28 | Orion B 블렌더 기반 모델링으로 변경 | 16개 파일, +741/−128 |
| `2f17554` | 10:55 | 오리온 분자운 복합체 전체 블렌더 기반 모델링으로 수정 | 20개 파일, +606/−67 |
| `23f2798` | 16:29 | 각종 편의기능 및 버그 수정 | 46개 파일, +1,031/−265 |

## ecb85a1: Orion B 블렌더 기반 모델링으로 변경

- 베이크 스크립트 `scripts/bake_orion_b.py`를 추가했다. 그래디언트 노이즈와 프랙탈로 밀도를 계산해 PNG로 쓴다.
- 베이크 결과를 추가했다: `public/assets/orion-b/layout.json`과 PNG 7개.
- 베이크한 볼륨을 그리는 `scene/bakedOrionVolume.js`를 추가했다. Orion B의 중심·크기 상수와 생성·정리 함수가 있다.
- 성운 텍셀을 굽는 작업을 워커로 옮겼다.
  - `scene/nebulaBake.worker.js`를 추가했다.
  - `nebulaVolume.js`에 `bakeNebulaTexels`를 추가했다(+148/−88).
- `nearbyLayer.js`, `nebulaCatalog.js`, `InfoPanel.vue`를 수정했다.

## 2f17554: 오리온 분자운 복합체 전체 블렌더 기반 모델링으로 수정

- 복합체 전체용 스크립트 `scripts/bake_orion_complex.py`를 추가했다.
- 결과를 추가했다: `public/assets/orion-complex/layout.json`(254줄)과 PNG 9개.
- Blender 원본 파일 1개(`.blend`)를 추가했다.
- `data/orionClusters.json`을 추가했다.
- `nearbyLayer.js`(+143/−20), `bakedOrionVolume.js`, `universeCatalog.js`, `SolarCanvas.vue`, `BodyPicker.vue`를 수정했다.

## 23f2798: 각종 편의기능 및 버그 수정

- **시뮬레이션 단축키**: `utils/simulationControls.js`에 시간 단축키 처리(`timeShortcutForCode`, `timeShortcutForEvent`)와 일시정지 단축키 판정(`acceptsPauseShortcut`)을 추가했다.
- **오리온 강조**
  - `bakedOrionVolume.js`에 강조 영역과 `updateOrionVolumeHighlight`를 추가했다.
  - `nebulaVolume.js`에 `setNebulaOpacity`를 추가했다.
- **밀집 천체**: `universeCatalog.js`에 `compactMemberType`을 추가했다.
- **음악**: mp3 9개를 추가했다. `MusicPlayer.vue`를 +196/−61 수정했다.
- **파일 정리**: Blender 파일 이름을 `Orion_molecular_cloud_complex.blend`로 바꿨다.
- **그 밖의 수정**: `GroundView.vue`(+130/−26), `solarScene.js`(+111/−7), 천구 `entry.js`, `skyCatalog.js`, `compactStarModel.js`, `SkyControls.vue`.

# 개발 기록 2026-11-30: 성운 모델링 1차

> 커밋 기록을 바탕으로 나중에 정리한 사후 기록이다. 커밋 메시지, 바뀐 파일, 코드에 드러난 사실만 적었다.

## 이날의 커밋

| 커밋 | 시각 | 메시지 | 규모 |
|---|---|---|---|
| `9d33f69` | 14:05 | 성운 모델링 1차 추가 | 65개 파일, +1,465/−65 |
| `8daf62c` | 15:25 | 성운 비주얼 향상 및 편의성 추가 | 3개 파일, +91/−24 |

## 9d33f69: 성운 모델링 1차 추가

- `public/assets/baked-nebulae/` 아래에 성운 16개의 베이크 결과를 추가했다. 성운마다 `layout.json`, PNG, `.blend` 파일이 1개씩이다.
  - 성운 목록: boomerang, bubble, cas-a, crescent, ic443, m27, m57, mycn18, mz3, ngc3132, ngc6302, ngc6543, ngc7293, red-rectangle, sn1987a, thor-helmet
- 게 성운은 따로 다뤘다.
  - 스크립트 `scripts/bake_crab_nebula.py`: 보로노이 경계, 게 성운 노드, 베이크
  - 결과 `public/assets/crab-nebula/layout.json`
- `bakedOrionVolume.js`에 `createBakedCrabVolume`과 범용 `createBakedNebulaVolume`을 추가했다.
- `nebulaCatalog.js`(+126/−8), `nearbyLayer.js`(+97/−27), `vite.config.js`(+63/−1), `GroundView.vue`를 수정했다.
- mp3 1개를 추가하고 1개를 삭제했다.

## 8daf62c: 성운 비주얼 향상 및 편의성 추가

- `nearbyLayer.js`를 +85/−21 수정했다.
- `BodyPicker.vue`와 `universeCatalog.js`를 조금 수정했다.

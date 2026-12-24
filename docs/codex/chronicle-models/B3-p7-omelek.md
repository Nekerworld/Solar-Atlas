# B3 페네뮌데 P7 · 오멜렉

상태 **완료**. 1942-10-03 P7과 2008-09-28 팰컨 1 Flight 4 기준으로 신규 제작했다.

- P7 첨부 1. 하단 항공 컷의 흙둑 외곽 장단축은 약 1.5:1이고, 지상 컷에서 로켓은 약 150px, 작업탑은 약 155px, 상단 플랫폼 폭은 약 26px이다. 장축 약 150m, 단축 약 100m의 흙둑과 전고 약 14~15m의 좁은 작업탑을 기준으로 잡았다. 흙둑 출입부와 별도 궤도탑은 전시 모형과 항공 컷을 맞댔다. [페네뮌데 역사기술박물관](https://museum-peenemuende.de/zeitreise/raumfahrt/), [IWM 항공 사진](https://commons.wikimedia.org/wiki/File:Peenem%C3%BCnde_aerial_reconnaissance_photo_June_23%2C_1943_%28IWM_C_4782%29.jpg), [박물관 모형](https://commons.wikimedia.org/wiki/File:Peenem%C3%BCnde_Raketenpr%C3%BCfstand_VII.jpg), [흙둑과 배출로 현장 기록](https://www.vergessener-beton.de/kriegsschauplaetze/deutschland/80-peenemuende/165-pruefstand-vii-heeresversuchsanstalt-peenemuende-2011.html)
- 오멜렉 첨부 2의 항공 컷은 발사장과 해안 녹지 관계, 첨부 3 아래 야간 컷과 웹캐스트는 로켓 옆 흰 격자와 케이블, 가는 고정탑, 박공지붕 천막을 참고했다. 야간 컷은 하부가 잘려 폭과 높이는 범위로만 적용한다. 첨부 3의 마히아·일렉트론 사진은 다른 시설이어서 배치 근거에서 제외했다. [SpaceX Flight 4 당시 자료](https://spacex.explorist.io/documents/2008-09-flight-4-launch-updates), [SpaceX 발사 사진](https://commons.wikimedia.org/wiki/File:Falcon_1_Flight_4_launch.jpg), [SpaceX 초기 설치 사진](https://spaceflightnow.com/falcon/f1/prelaunch.html)
- `bakedMissionAssets.js`의 `library/early_missions/v2_exterior.glb`와 `launchers/hangar/falcon_1.glb`를 Blender로 읽었다. V-2 원점 위 14.0m, 핀 하단 −0.190m, 1m 단면 최대 반경 1.274m. 팰컨 1 베이스 단면 반경 0.782m, 동체 약 0.85m. 두 원본 루트 위치 (0, 0, 0).

## 산출물과 연결 기준

| 신규 GLB | 삼각형 | 바이트 | 앱 지면 Y | 현장 상면 Y | 원점 기준 최대 반경 |
|---|---:|---:|---:|---:|---:|
| `ground/peenemunde_p7.glb` | 9,472 | 512,284 | −3.35m | 콘크리트 −1.30m | 88.721m |
| `ground/omelek.glb` | 8,964 | 493,484 | −1.45m | 콘크리트 −1.03m / 풀밭 −1.29m | 72.738m |

- 두 파일의 `attach_vehicle`는 (0, 0, 0)이고 우현 기준 작업탑은 +X에 있다. P7의 열린 배출로 옆면과 부지 가장자리를 앱 지면까지 연결했다. P7 받침은 원점보다 아래까지 내려오는 기존 V-2 모델의 핀에 맞췄다. 오멜렉 받침 고리는 기존 팰컨 1 GLB 베이스에서 3mm 아래다.
- P7 `service_arm_0`는 GLB 좌표 (1.91, 12.73, 0)에서 +Y축 0° 연결, 86° 철수. `mst`는 (−10, −1.141, −16.3)에서 −Z로 0→21m 이동한다. 고정 `tower`와 경사 사다리는 각자 노드다.
- 오멜렉 `strongback`은 (2.06, −0.30, 0)에서 −Z축 0° 수직, 14° 발사 이격, 88° 접힘. 자식 `service_arm_0/1`은 조립 기준 (1.37, 4.19, 0)과 (1.18, 14.61, 0)에서 각각 −Z축 0→83°로 접힌다. 고정 `tower`는 별도다. 경첩 원점·축·범위와 부모 기준 원점은 각 SOURCE에 있다.
- 각 GLB 옆 `.SOURCE.json`과 [제작 스크립트](../../../scripts/blender/chronicle/p7_omelek.py)를 저장했다. 기존 발사대를 교체하지 않아 교체 전후 노드 비교 대상이 없다.

## 검수와 추정

- Blender 5.3.1에서 GLB를 재임포트해 로켓을 원점으로 조립했다. P7과 오멜렉 각각 7개 높이의 단면을 확인했다. P7의 17개 가동 자세, 오멜렉의 33개 가동 자세와 철수 후 각 10개 상승 높이에서 로켓과 교차가 없었다. 오멜렉 기립 장치는 접히는 동안 콘크리트 상면을 침범하지 않았다.
- 사진과 각도를 맞춘 렌더를 발사장당 5장씩 확인했다. P7 팔 끝 간섭과 사다리 면을 수정했다. 오멜렉 팔은 동체를 피하도록 위로 접었고, 기립 장치 하부 경첩과 해안 윤곽을 조정했다. 비교 이미지와 단면은 `%TEMP%/solar-b3-p7-omelek/`에 있다. 지정 Vitest 2개 파일 99개 통과. 스크립트 재실행 결과 GLB와 SOURCE 총 4개가 바이트 단위로 일치했다.
- **P7 추정** — 흙둑 정상 높이와 세부 단면, 배출로 폭·수위·마감, 받침 리브와 지지면, 작업탑 도색·중간 발판, 상단 팔 경첩과 철수각, 이동탑 외장과 주차 거리, 부속 건물 외형. 확인에는 받침과 작업탑을 함께 보여 주는 1942년 근접 사진, 이동탑 대차와 선로 전경, 흙둑 안쪽 배출로 사진이 필요하다.
- **오멜렉 추정** — 받침 내부, 기립 장치 뒤쪽 격자와 하부 경첩, 팔 개수·높이·가동각, 고정탑 케이블 경로, 컨테이너 도색·배치와 천막 치수. 확인에는 Flight 4 점화 직전 기립 장치의 측면 및 뒷면, 발사 받침과 하부 경첩 근접 사진이 필요하다.

다음 단계는 별도 담당자의 앱 연결과 화면 검수다. 브라우저 런타임에서 새 GLB를 연결한 상태는 검증하지 않았다.

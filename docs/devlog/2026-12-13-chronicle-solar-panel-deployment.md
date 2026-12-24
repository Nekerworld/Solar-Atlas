# 2026-12-13 크로니클 태양전지판 전개

## 문제

제임스 웹 우주망원경의 태양전지판은 시간을 넘기면 접힌 모형에서 펼친 모형으로 즉시 교체됐다. 분리와 태양전지판 사건도 건너뛰기 구간으로 설정돼 있었다.

## 변경

- 제임스 웹 우주망원경의 전개 GLB에 이미 있던 중앙 힌지 이름을 solar_panel_C로 정리했다. 접힌 GLB의 모습은 발사 구간에서 사용한다. 분리 이후에는 펼친 패널의 힌지를 접힌 각도에서 전개 각도까지 돌린다.
- 임무 시각을 기반으로 같은 자세를 재계산하므로 타임라인을 앞뒤로 움직일 수 있다. 실제 타임라인을 참고해 발사 약 29분 뒤 시작하도록 배치했다. 회전 시간 25초는 재현용 값이다. 오리온의 기존 다단 리그는 유지했다.
- 로컬 DB에서 웹 망원경의 전개·순항 챕터를 갱신했다. 원본 카탈로그는 기존 seed_chronicle 명령으로 다시 가져올 수 있다.
- 전개 GLB는 44,312에서 44,316바이트로 늘었다. GLB의 Draco 메시 데이터는 변경하지 않았다. NASA 참고 자료는 모델 옆 SOURCE.json에 추가했다.

## 패널 노드 조사

| 모델 또는 모델군 | GLB에서 확인한 내용 |
|---|---|
| Webb launch-stowed, orbit-deployed | 별도 중앙 패널 힌지와 발전면을 확인했다. 실제 전개에 연결했다. |
| Hubble STS-31 stowed | 접힌 패널 카세트 두 노드가 있다. 궤도용 Hubble GLB의 이름만으로는 전개 가능한 태양전지판 힌지를 식별하지 못했다. |
| MSL·Mars 2020 cruise, Pioneer Venus Orbiter | 발전 셀 노드가 크루즈 스테이지 또는 본체에 붙어 있다. 접이식 힌지를 확인하지 않았다. |
| Voyager launch-stowed, Cassini–Huygens, Galileo 계열, Juno I | 태양전지판으로 명명된 힌지 노드를 찾지 못했다. |
| Dawn, Mariner 4·9, Viking Orbiter, OSIRIS-REx, Hayabusa·Hayabusa2, BepiColombo, Akatsuki, Rosetta·Philae, Danuri | 발전면 또는 배열 그룹이 별도 노드로 들어 있다. |
| Europa Clipper, Psyche, Lucy | 발전면이나 패널 조각이 별도 노드로 들어 있다. |
| Juno stowed, Orion ESM, SLS Block 1 Orion | 접힌 패널 조각 또는 배열 그룹이 별도 노드로 들어 있다. |
| Webb 구형 library GLB 및 공용 Webb GLB | 노드 이름에서 별도 태양전지판 힌지를 식별하지 못했다. |

## 확인

- GLB의 발전면 끝과 힌지 원점 사이의 거리를 확인했고, 진행률 0·0.5·1 및 되감기에서 각각 90·45·0도를 검증했다. Chrome WebGL에서도 같은 GLB의 세 자세를 렌더링했다.
- 전개 챕터에 근접 카메라를 적용했다. Vite 배포 미리보기의 크로니클 3D 재현에서 12:49:10, 12:49:26, 12:49:47 UTC를 촬영해 접힘·전개 중간·완료 상태를 확인했다.
- 웹 망원경 이외의 자산에는 전개 애니메이션을 추가하지 않았다. 전체 페어링 내부의 여유 공간은 계측하지 않았다. 노드 이름으로 확인할 수 없는 자산의 메시 병합 여부는 판정하지 않았다.

[NASA 웹 망원경 태양전지판 전개](https://science.nasa.gov/asset/webb/jwst-with-solar-panel-deployed/)

## 임무 GLB 헤더 목록

기본 재현에 매핑된 탐사선과 probes·spacecraft 및 웹 망원경 변형 모델 106개에서 GLB 노드 이름과 계층을 읽었다. 이름이 없거나 분류와 맞지 않는 노드가 있을 수 있다. 이 목록의 배열 후보에는 전개 각도와 피벗 유효성을 검증하지 않은 노드도 포함된다.

| GLB | 분류 | 확인한 노드 이름 |
|---|---|---|
| ../juno.glb | 패널·발전면 이름 있음 | solar_panels |
| library/audit_fixes/pslv_c37_manifest.glb | 배열 그룹 후보 있음 | array_-1, array_1 |
| library/cassini_huygens/cassini_huygens.glb | 태양전지판 이름 미식별 | — |
| library/china/change_4.glb | 패널·발전면 이름 있음 | Body mounted solar cells, Body mounted solar cells.001 |
| library/delta_ii/dawn.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/delta_ii/messenger.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/delta_iv_heavy/parker_solar_probe.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/early_missions/dart.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/early_missions/explorer_1.glb | 태양전지판 이름 미식별 | — |
| library/early_missions/giotto.glb | 태양전지판 이름 미식별 | — |
| library/early_missions/luna_2.glb | 태양전지판 이름 미식별 | — |
| library/early_missions/luna_3.glb | 패널·발전면 이름 있음 | Solar strip, Solar strip.001, Solar strip.002, Solar strip.003 |
| library/early_missions/luna_9.glb | 태양전지판 이름 미식별 | — |
| library/early_missions/mariner_4.glb | 배열 그룹 후보 있음 | array_0, array_1, array_2, array_3 |
| library/early_missions/osiris_rex.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/early_missions/roadster_starman.glb | 태양전지판 이름 미식별 | — |
| library/early_missions/venera_7.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/early_missions/viking_orbiter.glb | 배열 그룹 후보 있음 | array_0, array_1, array_2, array_3 |
| library/falcon/crew_dragon.glb | 패널·발전면 이름 있음 | Curved photovoltaic trunk panels |
| library/india/mangalyaan.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/japan/hayabusa.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/japan/hayabusa2.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/jwst/jwst_deployed.glb | 태양전지판 이름 미식별 | — |
| library/jwst/jwst_folded.glb | 태양전지판 이름 미식별 | — |
| library/new_missions/ariane_1_l01_payload.glb | 태양전지판 이름 미식별 | — |
| library/new_missions/astrosat.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/bepicolombo.glb | 배열 그룹 후보 있음 | array_0.001, array_0, array_1 |
| library/new_missions/cas500_1.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/chandra_orbit.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/chandrayaan_2.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/change_1.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/dragon_c2_cargo.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/herschel.glb | 태양전지판 이름 미식별 | — |
| library/new_missions/khalifasat.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/luna_16.glb | 태양전지판 이름 미식별 | — |
| library/new_missions/nilesat_101.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/nuri_1_payload.glb | 태양전지판 이름 미식별 | — |
| library/new_missions/sakigake.glb | 태양전지판 이름 미식별 | — |
| library/new_missions/shenzhou_7.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/shijian_17.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/spektr_rg.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/surveyor_1.glb | 배열 그룹 후보 있음 | array_0 |
| library/new_missions/tiangong_1.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/new_missions/venera_9_orbiter.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/aditya_l1.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/akatsuki.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/aryabhata.glb | 패널·발전면 이름 있음 | Photovoltaic wafer, Photovoltaic wafer.001, Photovoltaic wafer.002, Photovoltaic wafer.003 |
| library/payloads/asterix.glb | 태양전지판 이름 미식별 | — |
| library/payloads/beresheet.glb | 태양전지판 이름 미식별 | — |
| library/payloads/chandrayaan_1.glb | 배열 그룹 후보 있음 | solar_array |
| library/payloads/change_3.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/change_5_stack.glb | 배열 그룹 후보 있음 | lander_array_0, lander_array_1, orbiter_array_0_0, orbiter_array_0_1, orbiter_array_1_0 |
| library/payloads/change_6_stack.glb | 배열 그룹 후보 있음 | lander_array_0, lander_array_1, orbiter_array_0_0, orbiter_array_0_1, orbiter_array_1_0 |
| library/payloads/deep_impact.glb | 배열 그룹 후보 있음 | array_0 |
| library/payloads/dongfanghong_1.glb | 태양전지판 이름 미식별 | — |
| library/payloads/electron_still_testing_payload.glb | 패널·발전면 이름 있음 | Body-mounted photovoltaic strip, Body-mounted photovoltaic strip.001, Body-mounted photovoltaic strip.002, Body-mounted photovoltaic strip.003 |
| library/payloads/europa_clipper.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/gaia.glb | 배열 그룹 후보 있음 | Solar array patch, Solar array patch.001, Solar array patch.010, Solar array patch.011, Solar array patch.002 |
| library/payloads/galileo.glb | 태양전지판 이름 미식별 | — |
| library/payloads/hera.glb | 배열 그룹 후보 있음 | Solar panel 0, Solar panel 1, Solar panel 2, array_0, Solar panel 0.001 |
| library/payloads/hope.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/ikaros.glb | 패널·발전면 이름 있음 | Thin film photovoltaic cell, Thin film photovoltaic cell.001, Thin film photovoltaic cell.002, Thin film photovoltaic cell.003 |
| library/payloads/insight_cruise.glb | 배열 그룹 후보 있음 | cruise_array_0, cruise_array_1 |
| library/payloads/kaguya.glb | 배열 그룹 후보 있음 | Solar panel 0, Solar panel 1, Solar panel 2, Solar panel 3, solar_array |
| library/payloads/kepler.glb | 배열 그룹 후보 있음 | solar_panel_0, solar_panel_1, solar_panel_2, solar_panel_3, solar_array |
| library/payloads/kitsat_1.glb | 패널·발전면 이름 있음 | Rectangular solar cell, Rectangular solar cell.001, Rectangular solar cell.002, Rectangular solar cell.003 |
| library/payloads/kompsat_1.glb | 배열 그룹 후보 있음 | solar_array |
| library/payloads/kwangmyongsong_3_2.glb | 배열 그룹 후보 있음 | solar_wing_0, solar_wing_1 |
| library/payloads/lucy.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/mariner_9.glb | 배열 그룹 후보 있음 | array_0, array_1, array_2, array_3 |
| library/payloads/mars_3_cruise.glb | 배열 그룹 후보 있음 | array_0_0, array_0_1, array_1_0, array_1_1 |
| library/payloads/nuri_2_payload.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/nuri_3_payload.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/ofeq_1.glb | 배열 그룹 후보 있음 | Tapered body-mounted array.001, Tapered body-mounted array.002, Tapered body-mounted array.003, Tapered body-mounted array.004, Tapered body-mounted array.005 |
| library/payloads/ohsumi.glb | 태양전지판 이름 미식별 | — |
| library/payloads/omid.glb | 태양전지판 이름 미식별 | — |
| library/payloads/phoenix_cruise.glb | 배열 그룹 후보 있음 | cruise_array_0, cruise_array_1 |
| library/payloads/pioneer_venus_orbiter.glb | 패널·발전면 이름 있음 | Solar cell segment, Solar cell segment.001, Solar cell segment.002, Solar cell segment.003 |
| library/payloads/prospero.glb | 패널·발전면 이름 있음 | Photovoltaic wafer, Photovoltaic wafer.001, Photovoltaic wafer.002, Photovoltaic wafer.003 |
| library/payloads/psyche.glb | 배열 그룹 후보 있음 | Cross solar panel, Cross solar panel.001, Cross solar panel.002, Cross solar panel.003, Cross solar panel.004 |
| library/payloads/ratsat.glb | 태양전지판 이름 미식별 | — |
| library/payloads/rohini_rs_1.glb | 패널·발전면 이름 있음 | Photovoltaic wafer, Photovoltaic wafer.001, Photovoltaic wafer.002, Photovoltaic wafer.003 |
| library/payloads/salyut_1.glb | 배열 그룹 후보 있음 | array_0_0, array_0_1, array_1_0, array_1_1 |
| library/payloads/shenzhou_5.glb | 배열 그룹 후보 있음 | orbital_array_0, orbital_array_1, array_0, array_1 |
| library/payloads/slim.glb | 패널·발전면 이름 있음 | Solar cell side carrier, Thin film solar cell, Thin film solar cell.001, Thin film solar cell.002 |
| library/payloads/soyuz_tma_12.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/sputnik_2.glb | 태양전지판 이름 미식별 | — |
| library/payloads/stardust.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/tianwen_1_cruise.glb | 배열 그룹 후보 있음 | array_0_0, array_0_1, array_0_2, array_1_0, array_1_1 |
| library/payloads/ulysses.glb | 태양전지판 이름 미식별 | — |
| library/payloads/vega_1.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/payloads/venera_13_carrier.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/r7/sputnik_ps1.glb | 태양전지판 이름 미식별 | — |
| library/r7/voskhod_3kd.glb | 태양전지판 이름 미식별 | — |
| library/r7/vostok_3ka.glb | 태양전지판 이름 미식별 | — |
| library/rosetta/rosetta_philae.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| library/sls_orion/orion_esm.glb | 배열 그룹 후보 있음 | array_0, array_1, array_2, array_3 |
| library/south_korea/danuri.glb | 배열 그룹 후보 있음 | array_0, array_1 |
| probes/hubble-sts31-stowed.glb | 패널·발전면 이름 있음 | Stowed solar array cassette, Stowed solar array cassette.001 |
| probes/msl-mars2020-cruise.glb | 패널·발전면 이름 있음 | Cruise solar cells, Cruise solar cells.001, Cruise solar cells.002, Cruise solar cells.003 |
| probes/voyager-launch-stowed.glb | 태양전지판 이름 미식별 | — |
| probes/webb-launch-stowed.glb | 배열 그룹 후보 있음 | array_0, solar_array |
| probes/webb-orbit-deployed.glb | 배열 그룹 후보 있음 | solar_panel_C, solar_array |
| spacecraft/apollo-cm-recovery.glb | 태양전지판 이름 미식별 | — |
| spacecraft/apollo-csm.glb | 태양전지판 이름 미식별 | — |
| spacecraft/ius-19.glb | 태양전지판 이름 미식별 | — |

## 회귀 검증

Django community·api 테스트 146개와 Vitest 전체 438개가 통과했다. Vite 배포 빌드가 성공했고 500 kB 초과 청크 경고가 나왔다. 검증은 게스트 브라우저 세션에서 수행했다.

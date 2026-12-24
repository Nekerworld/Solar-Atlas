# D2 창어 5·6호 상승선·귀환체와 스타더스트 귀환 캡슐

**창어 5·6호 귀환체 비율 수정 완료.** 첫 출력의 0.77 m는 기존 GLB 경계를 의도적으로 보존한 값이다. 앱은 경계 상자에서 모델 크기를 계산한다. [모델 로드](../../../frontend/src/scene/chronicle/bakedModelViews.js#L43) · [임무별 연결](../../../frontend/src/scene/chronicle/bakedMissionAssets.js#L406)

창어 5호 실물을 전시한 상하이시 문화관광국과 창어 6호 실물 전시 보도는 모두 바닥 지름 1.26 m, 높이 1.24 m를 명시한다. 이 치수와 회수 사진의 종형 실루엣을 적용한다. [창어 5호 실물 전시](https://whlyj.sh.gov.cn/wbzx/20250721/65ff3929eab348409007bdefc4dddf1c.html) · [창어 6호 실물 전시](https://xinwen.bjd.com.cn/content/s67ebc258e4b08edd28f70217.html)

- `change_5_return.glb`, `change_6_return.glb` 및 각 SOURCE를 갱신했다. 모두 11,756삼각형, 331,524바이트다. 지름 × 높이는 1.34 × 0.77 m에서 1.26 × 1.24 m로 바뀌었다. 두 파일의 모든 직전 노드 이름과 직계 부모가 일치하며 루트는 (0, 0, 0), 바닥은 Y=0이다.
- `sample_hatch` 경첩 원점을 세계 좌표 (0, 1.18686, −0.26893) m로 옮겼다. +X축 0° 닫힘에서 −95° 열림까지 0.5° 간격 191자세를 재임포트한 GLB마다 검사했으며, 고정 외피와의 삼각형 교차는 0건이었다. 지정 Vitest 99개 통과.
- 회수 사진에 보이는 갈회색 그을림과 어두운 방열판을 택했다. 그을음의 정확한 경계와 명암, 해치와 경첩 세부는 추정이다. 수정 후 네 방향과 종전 비율을 `%TEMP%/chronicle-d2-return-revision/comparison.jpg`에서 비교했다. [창어 5호 회수 사진](https://www.xinhuanet.com/tech/2021-02/22/c_1127126338.htm) · [창어 6호 회수 사진](https://www.cnsa.gov.cn/english/n6465652/n6465653/c10573115/content.html)

<details>
<summary>창어 귀환체 두 파일 재생성</summary>

아래 Python 블록을 추출해 저장소 루트에서 Blender 백그라운드로 실행한다.

```python
from math import atan2, sin
from pathlib import Path
import runpy

from mathutils import Matrix

base = runpy.run_path("scripts/blender/chronicle/d2_return.py")
L = base["L"]
scale = (1.26 / 1.34, 1.26 / 1.34, 1.24 / .77)
transform = Matrix.Diagonal((*scale, 1))
dimensions = (
    "https://whlyj.sh.gov.cn/wbzx/20250721/65ff3929eab348409007bdefc4dddf1c.html",
    "https://xinwen.bjd.com.cn/content/s67ebc258e4b08edd28f70217.html",
)
thermal = {
    "dark_ablative_heatshield": "29282a",
    "dark_shoulder_seal": "372f2c",
    "amber_thermal_protection": "766050",
    "brown_thermal_protection": "796552",
    "cap_thermal_protection": "928775",
}

for index, mission in enumerate((5, 6)):
    if Path("docs/codex/chronicle-models/STOP").exists():
        break
    L.reset()
    meta = base["china_capsule"]()
    L.merge()
    bpy = L.bpy
    for obj in bpy.context.scene.objects:
        obj.location = transform.to_3x3() @ obj.location
        if obj.type == "MESH":
            obj.data.transform(transform)
    bpy.context.view_layer.update()
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or obj.data.materials[0].name not in thermal:
            continue
        name = obj.data.materials[0].name
        mat = L.pbr(name + "_recovered", thermal[name], .05, .81)
        base_color = mat.diffuse_color[:3]
        colors = obj.data.color_attributes.new(name="scorch", type="FLOAT_COLOR", domain="POINT")
        for vert in obj.data.vertices:
            x, y, z = obj.matrix_world @ vert.co
            angle = atan2(y, x) + index * .91
            if name == "dark_ablative_heatshield":
                shade = .82 + .16 * sin(25*x + 16*y) * sin(17*y - 11*x)
            elif name == "cap_thermal_protection":
                shade = .78 + .12 * sin(23*x + 12*y + index) * sin(19*y - 9*x)
            else:
                shade = (.72 + .24 * sin(5*angle + 8*z) * sin(3*angle - 9*z)
                         + .12 * sin(17*angle + 33*z) * sin(12*angle - 43*z))
            colors.data[vert.index].color = (*(channel * shade for channel in base_color), 1)
        attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = colors.name
        mat.node_tree.links.new(attr.outputs["Color"],
                                mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
        obj.data.materials[0] = mat
    stem = f"change_{mission}_return"
    meta["references"].insert(0, dimensions[index])
    meta["reference_dimensions_m"] = {"base_diameter": 1.26, "height": 1.24}
    meta["notes"] = ("Recovered appearance based on Xinhua/CNSA recovery photos. Brown-grey ablator "
                     "and dark heatshield; burn pattern and exact hues are approximations. "
                     "Sample hatch contour, hinge location, demonstration angle and port layout "
                     "are approximate. Shown closed without deployed recovery hardware.")
    L.export(base["PAYLOADS"] / f"{stem}.glb", asset=stem, **meta)
```

</details>

## 첫 출력 기록

지정 GLB 다섯 개를 교체하고 같은 이름의 SOURCE를 추가했다. 아래는 창어 귀환체 비율 수정 전 기록이다. 첫 출력은 `scripts/blender/chronicle/d2_return.py`에, 귀환체 최종 출력 방법은 위 재생성 블록에 있다.

### 산출물과 비교

경로는 `frontend/public/assets/models/chronicle/library/payloads/` 기준이다. 치수의 축 순서는 GLB X·Y·Z다.

| 파일 | 구분 | 삼각형 | 바이트 | 임무 | 교체 전후 크기 m (반올림) |
| --- | --- | ---: | ---: | --- | --- |
| `change_5_ascent.glb` | 교체 | 7,572 | 335,316 | 창어 5호 달 이륙 | 1.36000 × 1.0795 × 1.1600 |
| `change_6_ascent.glb` | 교체 | 7,572 | 335,316 | 창어 6호 달 이륙 | 1.36000 × 1.0795 × 1.1600 |
| `change_5_return.glb` | 교체 | 11,756 | 265,456 | 창어 5호 지구 귀환 | 1.34000 × 0.7700 × 1.3400 |
| `change_6_return.glb` | 교체 | 11,756 | 265,456 | 창어 6호 지구 귀환 | 1.34000 × 0.7700 × 1.3400 |
| `stardust_return.glb` | 교체 | 10,444 | 262,292 | 스타더스트 캡슐 분리·귀환 | 0.81000 × 0.3200 × 0.8100 |

- 원본 GLB와 전체 이름·부모·세계 원점·회전·정점 경계는 덮어쓰기 전에 `%TEMP%/chronicle-d2-return/before.json`과 같은 폴더에 저장했다. 최종 GLB를 각각 재임포트해 기존 노드 총 21개(장식 이름 포함)의 이름·부모·세계 원점이 모두 일치함을 확인했다. 좌표 허용오차는 0.00001 m다. 경계 좌표 최대 차이는 상승선 0.00002193 m, 창어 귀환체 0.00000912 m, 스타더스트 0.00001097 m다.
- 상승선의 기존 계층은 `change_5_ascent` / `change_6_ascent` → `ascender` → `thruster`다. 세계 원점은 차례로 (0, 0, 0), (0, 0, 0), (0, 0.030, 0) m다. `thruster`의 기존 반회전을 유지했으며 노즐은 고정이다. Y=0은 상승선의 조립 기준이고 노즐 하단은 Y=−0.150 m다.
- 창어 귀환체의 `return_capsule`과 스타더스트의 `stardust` → `return_capsule`은 기존과 같이 세계 원점 (0, 0, 0)이다. 닫힌 캡슐의 하단은 모두 Y=0이다. 기존 임무 장면에는 닫힌 상태를 그대로 쓰면 된다. 숨길 노드는 없다.
- 창어 귀환체의 `sample_hatch` 원점은 GLB 세계 좌표 (0, 0.737, −0.286) m, +X축 0° 닫힘에서 −95° 열림이다. 스타더스트의 `heatshield` 원점은 (0, 0.18148, −0.404) m, +X축 0° 닫힘에서 +95° 열림이다. 각각 0.5° 간격 191자세에서 움직이는 메시와 고정 메시의 삼각형 교차가 0건이었다. 두 열림 각도는 연출용 추정이다.
- 다섯 GLB의 정면·측면·상면·사선 렌더를 확인했다. 상승선 담요와 장비 덮개 겹침, 스타더스트 뒷덮개 내피와 경첩을 수정 후 재검증했다. 첨부 모음의 회수 사진, 캡슐 단면도와 각도를 맞춘 렌더는 `%TEMP%/chronicle-d2-return/final-comparison.jpg`에서 나란히 비교했다. 지정 Vitest 두 파일의 99개 테스트가 통과했다.

### 출처와 추정

- **창어 상승선.** 중앙 표본 이송 통로와 주변 연결봉 3개, 아래 주 엔진 1기를 적용했다. 5·6호는 형상을 공유한다. 차체 모서리, 금색·은색·검은 단열재 경계와 접힘, 아래쪽 배치와 노즐 곡선, 연결봉 치수, 센서·덮개 위치는 추정이다. 추가 검수에는 분리 직후 상승선의 아래쪽과 도킹 면을 각각 보여 주는 실물 사진이 필요하다. [표본 이송 기구 설계](https://doi.org/10.3390/aerospace10120992) · [제작팀 도킹 인터뷰](https://www.xinhuanet.com/politics/2020-12/06/c_1126826816.htm) · [CNSA 상승 보고](https://www.cnsa.gov.cn/n6758823/n6758844/n6760243/n6760244/c6810747/content.html) · [창어 6호 월면 조립체 사진](https://www.cnsa.gov.cn/english/n6465652/n6465653/c10546977/content.html)
- **창어 귀환체.** CAST 구조 설계와 회수 자료를 따라 종형 외피와 상단 해치를 구현했다. 재진입 전 외피 색과 구역 경계, 작은 구멍의 배열, 해치 윤곽과 경첩은 추정이다. 공개 전고 약 1.4 m와 기존 GLB 0.77 m가 달라 기존 높이를 적용했다. 추가 검수에는 재진입 전 캡슐 상면과 방열판, 옆면을 보여 주는 사진이 필요하다. [CAST 구조 설계](https://doi.org/10.1360/SST-2021-0137) · [창어 5호 회수 자료](https://www.xinhuanet.com/tech/2021-02/22/c_1127126338.htm) · [창어 6호 회수 자료](https://www.cnsa.gov.cn/english/n6465652/n6465653/c10573115/content.html) · [공개 치수](https://www-yufa.kepuchina.cn/article/articleinfo?ar_id=58774&business_type=100&classify=0)
- **스타더스트.** 첨부 회수 사진의 짙은 회색 외피와 흰 원형 표식, 단면도의 방열판·뒷덮개 경계를 반영했다. NASA 도면의 최대 지름 0.811 m, 전고 0.499 m 중 높이는 기존 GLB 0.32 m에 맞춰 압축했다. 비행 중 외피 명도, 흰 표식의 크기·정확한 방위, 경첩 부속과 채집판은 추정이다. 분리 장면에 맞춰 낙하산 줄과 회수 후 긁힘은 생략했다. [NASA Langley 단면도](https://ntrs.nasa.gov/api/citations/20080013470/downloads/20080013470.pdf#page=3) · [NASA 회수 사진](https://science.nasa.gov/photojournal/sample-return-capsule/) · [NASA PDS 캡슐 설명](https://pds.nasa.gov/ds-view/pds/viewContext.jsp?identifier=urn%3Anasa%3Apds%3Acontext%3Ainstrument%3Asdu.src&version=1.3)

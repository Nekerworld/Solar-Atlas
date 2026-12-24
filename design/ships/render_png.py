"""블렌더 배경용 PNG: <id>-views.json을 보기마다 한 장씩 그린다.

축척은 모든 그림이 같다: 100 px = 1 m. 그림 가운데 = 원점(0, 0)이 아니라 함선 경계의 가운데이므로,
블렌더에서는 각 그림 아래 적힌 offset 값만큼 배경 이미지를 옮기면 원점이 맞는다.
실행: python design/ships/render_png.py
"""
import json
import pathlib

from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).parent
PX = 100  # 1 m = 100 px
PAD = 1.0  # m


def render(path):
    data = json.loads(path.read_text(encoding="utf-8"))
    notes = []
    for key, view in data["views"].items():
        b = view["bounds"]
        w = int((b["maxX"] - b["minX"] + PAD * 2) * PX)
        h = int((b["maxY"] - b["minY"] + PAD * 2) * PX)
        image = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)

        def to_px(point):
            return ((point[0] - b["minX"] + PAD) * PX, (point[1] - b["minY"] + PAD) * PX)

        for poly in view["polys"]:
            draw.polygon([to_px(p) for p in poly["points"]], fill=poly["fill"], outline=poly["stroke"], width=2)
        name = f"{data['id']}-{key}.png"
        image.save(HERE / name)
        # 그림 가운데가 원점에서 얼마나 떨어져 있는지(m, 그림의 가로·세로 방향)
        cx = (b["minX"] + b["maxX"]) / 2
        cy = (b["minY"] + b["maxY"]) / 2
        notes.append(f"{name}: {w}x{h}px = {w / PX:.2f} x {h / PX:.2f} m, center offset ({cx:+.2f}, {cy:+.2f}) m")
    return notes


if __name__ == "__main__":
    lines = []
    for json_path in sorted(HERE.glob("*-views.json")):
        lines += render(json_path)
    (HERE / "png-scale.txt").write_text("100 px = 1 m\n" + "\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))

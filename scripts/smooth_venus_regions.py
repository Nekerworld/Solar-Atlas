"""금성 착륙지 타일의 네모 칸(저해상도 원본을 그대로 키운 흔적)을 없앤다.

칸보다 넓게 흐린 뒤 옅은 잔무늬를 더한다. 잔무늬는 관측 자료가 아니라 가까이서 볼 때를 위한 질감이다.
원본 타일에 한 번만 실행한다: python scripts/smooth_venus_regions.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

REGIONS = Path(__file__).resolve().parents[1] / "frontend/public/assets/chronicle/regions"


def grain(size, rng):
    total = np.zeros((size, size), np.float32)
    for cells, weight in ((60, 1.0), (130, .8), (280, .6), (600, .45), (1200, .3)):
        layer = Image.fromarray(rng.standard_normal((cells, cells)).astype(np.float32), "F")
        total += weight * np.asarray(layer.resize((size, size), Image.BICUBIC))
    return total / total.std()


for index, path in enumerate(sorted(REGIONS.glob("venus_*/day.jpg"))):
    tile = Image.open(path).convert("RGB")
    soft = np.asarray(tile.filter(ImageFilter.GaussianBlur(5.5)), np.float32)
    detail = grain(tile.width, np.random.default_rng(index))[..., None]
    result = np.clip(soft * (1 + .075 * detail), 0, 255).astype(np.uint8)
    Image.fromarray(result).save(path, quality=88, subsampling=0)
    print(path.parent.name, path.stat().st_size)

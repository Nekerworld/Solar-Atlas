import io

from PIL import Image, ImageFilter, ImageOps


def focus_box(image):
    """검은 하늘에 작은 천체 하나만 있는 사진이면 그 천체를 가운데 둔 정사각형, 아니면 None.

    목록의 작은 칸에서 천체가 점으로 보이지 않게 한다. 별·이름표처럼 가는 것은 지우고 남은 덩어리만 본다.
    """
    small = image.convert('L')
    small.thumbnail((240, 240))
    solid = small.filter(ImageFilter.MinFilter(5))
    # 어두운 천체(목성·토성)도 잡히도록 가장 밝은 덩어리를 기준으로 가른다
    level = max(12, solid.getextrema()[1] * .3)
    blob = solid.point(lambda value: 255 if value > level else 0)
    box = blob.getbbox()
    if not box:
        return None
    width, height = box[2] - box[0], box[3] - box[1]
    filled = blob.crop(box).histogram()[255] / (width * height)
    if width * height > small.width * small.height * .25 or min(width, height) < 6 or max(width, height) > 2.5 * min(width, height) or filled < .2:
        return None
    scale = image.width / small.width
    side = min(image.width, image.height, max(max(width, height) * scale * 1.7, 240))
    x = min(max((box[0] + box[2]) / 2 * scale - side / 2, 0), image.width - side)
    y = min(max((box[1] + box[3]) / 2 * scale - side / 2, 0), image.height - side)
    return tuple(round(value) for value in (x, y, x + side, y + side))


def jpeg_pair(source):
    with Image.open(source, formats=['JPEG', 'PNG', 'WEBP']) as image:
        if not (0 < image.width * image.height <= 16_000_000):
            raise ValueError('사진 해상도가 너무 높습니다.')
        image = ImageOps.exif_transpose(image)
        image.thumbnail((1920, 1920))
        image = image.convert('RGB')
        original = io.BytesIO()
        image.save(original, 'JPEG', quality=88)
        box = focus_box(image)
        if box:
            image = image.crop(box)
        image.thumbnail((480, 480))
        thumbnail = io.BytesIO()
        image.save(thumbnail, 'JPEG', quality=79)
        return original.getvalue(), thumbnail.getvalue()

import json
import os
import re
import sys

import numpy as np
import tifffile

raw = sys.argv[1]
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
meta = {}


def save(name, heights, source):
    # 행 0 = 북쪽, 열 0 = 서경 180° (표면 텍스처와 같은 배치), 값 = 기준 반경 대비 미터, int16 리틀엔디언
    data = np.clip(np.round(heights), -32768, 32767).astype('<i2')
    data.tofile(os.path.join(out, f'{name}.bin'))
    meta[name] = {'width': int(data.shape[1]), 'height': int(data.shape[0]), 'min': int(data.min()), 'max': int(data.max()), 'source': source}
    print(name, data.shape, data.min(), data.max(), os.path.getsize(os.path.join(out, f'{name}.bin')))


# 달: CGI Moon Kit ldem_4_uint (16비트, 0.5 m 단위, 기준 1,727,400 m) → 1,737,400 m 기준 미터. 이미 0° 경도 중심.
moon = tifffile.imread(os.path.join(raw, 'moon_ldem_4_uint.tif')).astype(np.float64)
save('moon', moon * 0.5 + 1727400 - 1737400, 'NASA SVS CGI Moon Kit (LRO LOLA), ldem_4_uint.tif')

# 화성: MGS MOLA MEGDR 4ppd (MSB int16, 미터, 기준 3,396 km), 열 0 = 0°E → 180° 굴려 -180°부터 시작
mars = np.fromfile(os.path.join(raw, 'mars_megt90n000cb.img'), dtype='>i2').reshape(720, 1440).astype(np.float64)
save('mars', np.roll(mars, 720, axis=1), 'NASA PDS MGS MOLA MEGDR meg004/megt90n000cb.img')

# 지구: ETOPO 2022 60s를 10칸마다 (ERDDAP .asc). 행은 남쪽부터, 열은 0°E부터 → 뒤집고 굴린다
text = open(os.path.join(raw, 'earth_etopo_stride10.asc'), encoding='utf-8').read()
body = text.split('z.z[1080][2160]', 1)[1].split('z.latitude', 1)[0]
rows = []
for line in body.strip().splitlines():
    if not line.startswith('['):
        continue
    values = line.split(',', 1)[1]
    rows.append(np.array(values.split(','), dtype=np.float64))
earth = np.vstack(rows)
assert earth.shape == (1080, 2160), earth.shape
earth = np.roll(np.flipud(earth), 1080, axis=1)
save('earth', earth, 'NOAA NCEI ETOPO 2022 (60 arc-second, every 10th sample via ERDDAP)')

with open(os.path.join(out, 'heightmaps.json'), 'w', encoding='utf-8') as f:
    json.dump(meta, f, ensure_ascii=False, indent=2)
print(json.dumps(meta, ensure_ascii=False))

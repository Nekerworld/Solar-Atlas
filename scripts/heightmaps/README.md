# 오디세이 지형 고도 자료

`frontend/public/assets/heightmaps/`의 저해상도 고도 자료(합계 약 8.5 MB)를 만드는 방법.
형식: int16 리틀엔디언 미터, 등장방형, 행 0 = 북극 쪽, 열 0 = 서경 180°(표면 텍스처와 같은 배치).

| 천체 | 원본 | 해상도 |
|---|---|---|
| 달 | NASA SVS CGI Moon Kit `ldem_4_uint.tif` (LRO LOLA) — https://svs.gsfc.nasa.gov/4720 | 1440×720 |
| 화성 | NASA PDS MGS MOLA MEGDR `meg004/megt90n000cb.img` — https://pds-geosciences.wustl.edu/missions/mgs/megdr.html | 1440×720 |
| 지구 | NOAA NCEI ETOPO 2022 60″, 10칸마다 (ERDDAP `ETOPO_2022_v1_60s.asc?z[0:10:10799][0:10:21599]`) | 2160×1080 |

```
python -I scripts/heightmaps/convert_heightmaps.py <원본 폴더> frontend/public/assets/heightmaps
```
원본 파일 이름은 스크립트 안의 이름(moon_ldem_4_uint.tif, mars_megt90n000cb.img, earth_etopo_stride10.asc)에 맞춘다.

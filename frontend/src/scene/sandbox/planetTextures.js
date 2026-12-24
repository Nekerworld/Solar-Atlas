import { textureImage } from "../textureBitmaps";
import { isSuperLowQuality, textureMaxWidth } from "../../data/preferences";

// 이름이 알려진 천체는 실제 지도 텍스처를 입힌다
export const TEXTURES = {
  지구: "assets/8k_earth_daymap.jpg", 화성: "assets/8k_mars.jpg", 달: "assets/8k_moon.jpg", 목성: "assets/8k_jupiter.jpg",
  토성: "assets/8k_saturn.jpg", 수성: "assets/8k_mercury.jpg", 금성: "assets/4k_venus_atmosphere.jpg",
  천왕성: "assets/2k_uranus.jpeg", 해왕성: "assets/2k_neptune.jpeg",
};
const PLANETS = Object.values(TEXTURES);
// 위성·왜소행성·혜성 핵은 쓸 때만 불러온다(출처: public/assets/planet-texture-maps/CREDITS.html)
for (const [name, file] of Object.entries({
  이오: "io_2048.webp", 유로파: "europa_2048.webp", 가니메데: "ganymede_2048.webp", 칼리스토: "callisto_2048.webp",
  타이탄: "titan_2000.webp", 트리톤: "triton_texture_map_14k.jpg", 포보스: "phobos_2048.webp", 데이모스: "deimos_2048.webp",
  미마스: "mimas_1024.webp", 엔셀라두스: "enceladus_2048.webp", 테티스: "tethys_1024.webp", 디오네: "dione_1024.webp",
  레아: "rhea_720.webp", 이아페투스: "iapetus_1024.webp", 미란다: "miranda_2048.webp", 아리엘: "ariel_1024.webp",
  움브리엘: "umbriel_1024.webp", 티타니아: "titania_1024.webp", 오베론: "oberon_1024.webp", 카론: "charon_1024.webp",
  명왕성: "pluto_2048.webp", 에리스: "eris_2048.webp", 하우메아: "haumea_2048.webp", 마케마케: "makemake_2048.webp",
  세레스: "ceres_2048.webp", "핼리 혜성": "halley_3674.webp",
})) TEXTURES[name] = `assets/planet-texture-maps/${file}`;
// 지구에만 쓰는 밤 불빛과 구름
export const EARTH_LAYERS = { night: "assets/8k_earth_nightmap.jpg", cloud: "assets/4k_earth_clouds.jpg" };

// 행성 텍스처: 원본(최대 8K)을 메인 스레드에서 디코딩·업로드하면 샌드박스에 들어갈 때마다 합계 약 1.1초 멈췄다.
// 워커에서 2K(초저사양 1K WebP)로 줄여 디코딩하고, 모드를 오가도 다시 디코딩하지 않게 모듈에 보관한다(scene/textureBitmaps.js).
const PLANET_TEXTURE_WIDTH = 2048;
export function planetBitmap(path) {
  return textureImage(path, Math.min(PLANET_TEXTURE_WIDTH, textureMaxWidth()));
}

// 초저사양에서는 9개 행성 8K 동시 프리워밍을 생략하고, 실제 사용하는 천체만 1K WebP로 필요 시 로드한다.
if (typeof window !== "undefined" && !isSuperLowQuality()) {
  const warm = () => PLANETS.forEach(planetBitmap);
  if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 3000 });
  else setTimeout(warm, 500);
}

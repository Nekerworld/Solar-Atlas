// Stock KSP reference quantities (km, degrees, seconds at epoch zero).
// https://github.com/Arrowstar/ksptot/blob/master/bodies.ini
export const KERBOL_ID = "system:kerbol";
export const KERBOL_RADIUS_KM = 261600;
export const KERBOL_RENDER_KM = 1_000_000;
// Paths are relative to frontend/public. Replace an entry to change only that body.
export const kerbolTextures = {
  Kerbol: "/assets/8k_sun.jpg",
  Moho: "/assets/8k_mercury.jpg",
  Eve: "/assets/codex/image/easteregg/kerbol/eve.png",
  Gilly: "/assets/planet-texture-maps/phobos_2048.webp",
  Kerbin: "/assets/codex/image/easteregg/kerbol/kerbin.jpg",
  Mun: "/assets/8k_moon.jpg",
  Minmus: "/assets/codex/image/easteregg/kerbol/minmus.jpg",
  Duna: "/assets/codex/image/easteregg/kerbol/duna.png",
  Ike: "/assets/planet-texture-maps/ganymede_2048.webp",
  Dres: "/assets/planet-texture-maps/ceres_2048.webp",
  Jool: "/assets/codex/image/easteregg/kerbol/jool.jpg",
  Laythe: "/assets/codex/image/easteregg/kerbol/laythe.png",
  Vall: "/assets/planet-texture-maps/enceladus_2048.webp",
  Tylo: "/assets/planet-texture-maps/callisto_2048.webp",
  Bop: "/assets/planet-texture-maps/hyperion_2048.webp",
  Pol: "/assets/planet-texture-maps/io_2048.webp",
  Eeloo: "/assets/planet-texture-maps/europa_2048.webp",
};

const rows = [
  ["Moho", "모호", "Sun", 250.0, 5263138.304, 0.200000003, 7.0, 70.0, 15.0, 179.908753682, 2215754.21968],
  ["Eve", "이브", "Sun", 700.0, 9832684.544, 0.01, 2.099999905, 15.0, 0.0, 179.908753682, 5657995.14648],
  ["Gilly", "길리", "Eve", 13.0, 31500.0, 0.55, 12.0, 80.0, 10.0, 51.566200196, 388587.37685],
  ["Kerbin", "커빈", "Sun", 600.0, 13599840.256, 0.0, 0.0, 0.0, 0.0, 179.908753682, 9203544.6175],
  ["Mun", "뮌", "Kerbin", 200.0, 12000.0, 0.0, 0.0, 0.0, 0.0, 97.402827904, 138984.37657],
  ["Minmus", "민무스", "Kerbin", 60.0, 47000.0, 0.0, 6.0, 78.0, 38.0, 51.566200196, 1077310.52102],
  ["Duna", "듀나", "Sun", 320.0, 20726155.264, 0.051, 0.06, 135.5, 0.0, 179.908753682, 17315400.14257],
  ["Ike", "아이크", "Duna", 130.0, 3200.0, 0.03, 0.2, 0.0, 0.0, 97.402827904, 65517.86213],
  ["Dres", "드레스", "Sun", 138.0, 40839348.203, 0.145, 5.0, 280.0, 90.0, 179.908753682, 47893063.13859],
  ["Jool", "줄", "Sun", 6000.0, 68773560.32, 0.05, 1.304, 52.0, 0.0, 5.729578037, 104661432.10799],
  ["Laythe", "레이테", "Jool", 500.0, 27184.0, 0.0, 0.0, 0.0, 0.0, 179.908753682, 52980.87906],
  ["Vall", "발", "Jool", 300.0, 43152.0, 0.0, 0.0, 0.0, 0.0, 51.566200196, 105962.08889],
  ["Tylo", "타일로", "Jool", 600.0, 68500.0, 0.0, 0.025, 0.0, 0.0, 179.908753682, 211926.35802],
  ["Bop", "밥", "Jool", 65.0, 128500.0, 0.235, 15.0, 10.0, 25.0, 51.566200196, 544507.42852],
  ["Pol", "폴", "Jool", 44.0, 179890.0, 0.17085, 4.25, 2.0, 15.0, 51.566200196, 901902.62353],
  ["Eeloo", "일루", "Sun", 210.0, 90118820.0, 0.26, 6.15, 50.0, 260.0, 179.908753682, 156992048.39736],
];
export const kerbolBodies = rows.map(([name, displayName, parent, radiusKm, axisKm, eccentricity,
  inclinationDeg, nodeDeg, periapsisDeg, phaseDeg, periodSeconds]) => ({
  id: `kerbol:${name}`, systemId: KERBOL_ID, name, displayName, parent, radiusKm, axisKm,
  eccentricity, inclinationDeg, nodeDeg, periapsisDeg, phaseDeg, periodSeconds,
  textureSrc: kerbolTextures[name],
  modelSrc: name === "Gilly" ? "/assets/models/natural/Phobos/scene.gltf" : undefined,
  category: parent === "Sun" ? (["Dres", "Eeloo"].includes(name) ? "dwarf" : "planet") : "moon",
}));

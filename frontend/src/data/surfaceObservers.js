import { wikiTextures } from "./wikiTextures";
import { venusSurfaceTexture } from "./surfaceTextures";

// Observer choices follow the Planetarium table in the Solar Atlas improvement notes.
const groups = [
  ["지구형 행성", [["Mercury", "수성", 199, 0x81796f, "8k_mercury.jpg"], ["Venus", "금성", 299, 0xa98b57],
    ["Earth", "지구", 399, 0x527591, "8k_earth_daymap.jpg"], ["Mars", "화성", 499, 0xa45c3e, "8k_mars.jpg"]]],
  ["지구의 위성", [["Moon", "달", 301, 0x878783, "8k_moon.jpg"]]],
  ["화성의 위성", [["Phobos", "포보스", 401, 0x736964], ["Deimos", "데이모스", 402, 0x948476]]],
  ["목성의 위성", [["Io", "이오", 501, 0xc6ac58], ["Europa", "유로파", 502, 0xbab5a8],
    ["Ganymede", "가니메데", 503, 0x807970], ["Callisto", "칼리스토", 504, 0x6e655c]]],
  ["토성의 위성", [["Mimas", "미마스", 601, 0xb0afaa], ["Enceladus", "엔셀라두스", 602, 0xc6c9cf],
    ["Tethys", "테티스", 603, 0xaaaeb2], ["Dione", "디온", 604, 0x9ca3ad],
    ["Rhea", "레아", 605, 0xadaeb5], ["Titan", "타이탄", 606, 0xac8156], ["Iapetus", "이아페투스", 608, 0x887c72]]],
  ["천왕성의 위성", [["Miranda", "미란다", 705, 0x9e9893], ["Ariel", "아리엘", 701, 0xb6b3af],
    ["Umbriel", "움브리엘", 702, 0x77747a], ["Titania", "티타니아", 703, 0x9b8f8b], ["Oberon", "오베론", 704, 0x847777]]],
  ["해왕성의 위성", [["Triton", "트리톤", 801, 0xb0a5a6]]],
  ["왜소행성계", [["Pluto", "명왕성", 999, 0xb2947f], ["Charon", "카론", 901, 0x9e9591]]],
];

export const surfaceObserverGroups = groups.map(([label, rows]) => ({
  label,
  bodies: rows.map(([name, label, jplId, color, texture]) => ({
    id: name.toLowerCase(), name, label, jplId, color,
    texture: texture ? `/assets/${texture}` : name === "Venus" ? venusSurfaceTexture : wikiTextures[name],
  })),
}));
export const surfaceObservers = new Map(surfaceObserverGroups.flatMap(({ bodies }) => bodies.map(body => [body.id, body])));
export const surfaceTargets = [
  { id: "sun", en: "Sun", ko: "태양", category: "star", aliases: [] },
  ...["Jupiter:목성", "Saturn:토성", "Uranus:천왕성", "Neptune:해왕성"].map(text => {
    const [en, ko] = text.split(":");
    return { id: en.toLowerCase(), en, ko, category: "planet", aliases: [] };
  }),
  ...surfaceObserverGroups.flatMap(({ bodies }, group) => bodies.map(({ id, name, label }) => ({
    id, en: name, ko: label, category: id === "moon" ? "moon" : group === 0 ? "planet" : id === "pluto" ? "dwarf" : "satellite",
    aliases: [],
  }))),
];

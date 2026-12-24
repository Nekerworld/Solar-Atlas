// 대기권 진입 장면(view: "entry")의 자료. 착륙 장면(touchdowns.js) 앞에 붙거나, 돌아오지 않은 임무의 마지막에 붙는다.
// 비행 기록이 남은 임무는 진입 시각(at 또는 접지까지 초 land)을 맞추고, 고도·속도 곡선은 같은 방식의 비행을 대표하는 근사값을 쓴다.
import { jdOf } from "../../utils/missionClock";
import { TOUCHDOWNS, VISIT_TOUCHDOWNS } from "./touchdowns";

// [진입(고도 약 120 km)부터 초, 고도 km, 대기 기준 속도 km/s]
export const ENTRY_PROFILES = {
  // 우주왕복선: 받음각 40도로 약 30분 활공
  shuttle: [[0, 122, 7.5], [180, 93, 7.55], [300, 78, 7.4], [600, 71, 6.8], [900, 62, 5.2], [1100, 54, 3.8], [1300, 45, 2.4], [1500, 31, 1.1], [1600, 24, 0.7]],
  // 양력을 쓰는 저궤도 캡슐(소유스·제미니·드래건)
  lifting: [[0, 121, 7.6], [120, 93, 7.65], [200, 79, 7.3], [260, 69, 6.3], [320, 58, 4.4], [370, 47, 2.5], [420, 36, 1.15], [480, 25, 0.48], [560, 14, 0.24]],
  // 양력 없이 떨어지는 탄도 진입(보스토크·머큐리·소유스 TMA-11)
  ballistic: [[0, 121, 7.65], [100, 91, 7.7], [150, 75, 7.35], [190, 61, 5.8], [220, 51, 3.6], [250, 41, 1.8], [290, 31, 0.7], [350, 20, 0.3], [440, 10, 0.2]],
  // 달에서 돌아온 사령선: 한 번 살짝 떠올랐다가 다시 내려간다
  lunar: [[0, 122, 11.0], [40, 88, 11.05], [70, 64, 10.3], [90, 57.5, 9.0], [120, 57, 7.7], [160, 60.5, 7.0], [220, 63, 6.4], [280, 57, 5.2], [340, 47, 3.4], [400, 36, 1.6], [450, 25, 0.6], [510, 10, 0.2]],
  // 스킵 재진입(아르테미스 1호): 90 km 근처까지 다시 떠오른다
  skip: [[0, 122, 11.0], [50, 85, 11.0], [80, 66, 10.2], [110, 61, 8.7], [150, 67, 8.0], [210, 82, 7.75], [290, 92, 7.7], [360, 88, 7.7], [430, 75, 7.4], [490, 64, 6.2], [550, 54, 4.2], [610, 43, 2.2], [670, 31, 0.9], [740, 19, 0.35], [820, 10, 0.2]],
  // 대기 밖으로 완전히 튀어 올랐다가 다시 들어온다(창어 5호·6호)
  bounce: [[0, 120, 11.0], [50, 80, 10.9], [80, 63, 10.0], [110, 61, 8.5], [160, 71, 8.0], [260, 104, 7.85], [400, 132, 7.8], [560, 108, 7.85], [660, 82, 7.75], [740, 66, 6.6], [800, 56, 4.5], [860, 44, 2.3], [920, 31, 0.9], [980, 20, 0.35], [1060, 11, 0.2]],
  // 표본 캡슐: 가파르고 아주 빠르다
  sample: [[0, 125, 12.6], [20, 93, 12.65], [32, 76, 12.4], [44, 61, 11.0], [54, 52, 8.2], [64, 46, 5.2], [80, 39, 2.5], [100, 34, 1.1], [125, 29, 0.45], [150, 26, 0.3]],
  // 루나 16호: 양력 없이 달 귀환 속도로 떨어져 감속이 매우 컸다
  lunarBallistic: [[0, 120, 11.0], [18, 88, 11.05], [28, 71, 10.7], [38, 56, 9.2], [46, 46, 6.4], [54, 39, 3.6], [66, 32, 1.6], [85, 26, 0.7], [120, 19, 0.35], [180, 12, 0.2]],
  // 스타십: 배를 깔고 받음각 70도로
  starship: [[0, 121, 7.3], [240, 92, 7.35], [430, 77, 7.15], [700, 69, 6.3], [900, 62, 4.9], [1050, 52, 3.3], [1150, 42, 1.8], [1240, 30, 0.75], [1300, 21, 0.4]],
  // 조종 없이 궤도가 낮아져 떨어지는 기체: 거의 수평으로 들어와 80 km 아래에서 부서진다
  // 컬럼비아 STS-107: 923초(교신 두절)까지는 사고조사위원회 보고서의 고도·마하수, 그 뒤 부서진 조각은 근사값
  columbia: [[0, 122, 7.5], [150, 96, 7.6], [323, 78, 7.57], [404, 74.1, 7.45], [557, 70.6, 7.1], [614, 69.3, 6.95], [683, 68.1, 6.74], [756, 66.8, 6.46], [851, 63.9, 6.0], [923, 61.2, 5.59],
    [969, 59.5, 5.1], [1010, 55, 4.1], [1060, 46, 2.5], [1110, 36, 1.2], [1170, 26, 0.5], [1240, 17, 0.28]],
  decay: [[0, 121, 7.75], [180, 104, 7.8], [320, 90, 7.75], [420, 80, 7.45], [490, 70, 6.6], [540, 60, 5.0], [580, 51, 3.2], [630, 40, 1.5], [700, 27, 0.6]],
};

const RHO_H = 7.2; // 대기 밀도가 e분의 1로 줄어드는 높이(km)
const EARTH_R = 6371;
const clamp01 = x => Math.min(1, Math.max(0, x));
const smooth = (x, a, b) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const flux = (h, v) => Math.exp(-h / (2 * RHO_H)) * v ** 3; // 정체점 가열률 ∝ √밀도 × 속도³

// 단조 3차 보간(Fritsch–Carlson): 키프레임 사이에서 값이 튀지 않는다
export function monotone(t, y) {
  const n = t.length;
  const d = t.slice(0, -1).map((_, i) => (y[i + 1] - y[i]) / (t[i + 1] - t[i]));
  const m = t.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const s = Math.hypot(m[i] / d[i], m[i + 1] / d[i]);
    if (s > 3) { m[i] *= 3 / s; m[i + 1] *= 3 / s; }
  }
  return x => {
    if (x <= t[0]) return y[0] + (x - t[0]) * m[0];
    if (x >= t[n - 1]) return y[n - 1];
    let i = 0;
    while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i], u = (x - t[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (-2 * u3 + 3 * u2) * y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

const cache = new Map();
/** 진입 뒤 t초의 고도·속도·남은 지상 거리·경로각·가열 정도를 돌려주는 함수 */
export function entryTrack(name) {
  if (cache.has(name)) return cache.get(name);
  const rows = ENTRY_PROFILES[name];
  const times = rows.map(row => row[0]);
  const height = monotone(times, rows.map(row => row[1]));
  const speed = monotone(times, rows.map(row => row[2]));
  const end = times.at(-1);
  const climb = t => (height(t + 0.5) - height(t - 0.5)); // km/s
  const ground = t => {
    const v = speed(t);
    return Math.sqrt(Math.max(0, v * v - Math.min(v * v, climb(t) ** 2))) * EARTH_R / (EARTH_R + height(t));
  };
  // 곡선 끝(낙하산 무렵)에서 거꾸로 적분한 지상 거리
  const range = new Float32Array(end + 1);
  for (let i = end - 1; i >= 0; i--) range[i] = range[i + 1] + ground(i + 0.5);
  let peak = 0;
  let peakAt = 0;
  for (let t = 0; t <= end; t++) {
    const q = flux(height(t), speed(t));
    if (q > peak) { peak = q; peakAt = t; }
  }
  const load = t => flux(height(t), speed(t)) / peak;
  const track = {
    end, peakAt,
    at(t) {
      const h = height(t), v = speed(t);
      const s = Math.min(end, Math.max(0, t));
      const i = Math.min(end - 1, Math.floor(s));
      const q = load(t);
      return {
        height: h, speed: v, climb: climb(t),
        range: range[i] + (range[i + 1] - range[i]) * (s - i) + (t < 0 ? -t * ground(0) : 0),
        // 눈에 보이는 불꽃: 가열률이 낮아도 일찍 붉어지고, 초속 3 km 아래에서는 사그라든다
        heat: clamp01((q ** 0.5 - 0.13) / 0.87) * smooth(v, 1.5, 3.8),
        load: q,
        // 감속(지구 중력의 배수)
        g: Math.max(0, (speed(t - 1) - speed(t + 1)) / 2 * 1000 / 9.81),
      };
    },
  };
  cache.set(name, track);
  return track;
}

/** 궤도 경사각으로 착륙지를 지날 때의 진행 방위(도, 북=0 시계방향). south: 북쪽에서 내려오는 길 */
export function trackHeading(lat, inclination, south = false) {
  const ratio = Math.cos(inclination * Math.PI / 180) / Math.cos(lat * Math.PI / 180);
  const az = Math.asin(Math.max(-1, Math.min(1, ratio))) * 180 / Math.PI;
  return south ? 180 - az : az;
}

// ── 기체 종류별 기본값. land: 진입부터 접지까지 초, from/to: 장면 구간(진입 기준 초), speed: 재생 배속, peakC: 방열판 최고 온도(℃)
const KINDS = {
  shuttle: { profile: "shuttle", land: 1890, from: -80, to: 1450, speed: 25, palette: "orbital", peakC: 1600, inclination: 57 },
  lifting: { profile: "lifting", land: 860, from: -50, to: 470, speed: 9, palette: "orbital", peakC: 1700, inclination: 51.6 },
  ballistic: { profile: "ballistic", land: 1200, from: -45, to: 330, speed: 7, palette: "orbital", peakC: 1700, inclination: 65 },
  lunar: { profile: "lunar", from: -40, to: 455, speed: 8, palette: "lunar", peakC: 2700, inclination: 40 },
  skip: { profile: "skip", from: -40, to: 700, speed: 12, palette: "lunar", peakC: 2760, inclination: 40 },
  bounce: { profile: "bounce", from: -40, to: 960, speed: 16, palette: "lunar", peakC: 2800, inclination: 43 },
  sample: { profile: "sample", from: -25, to: 122, speed: 2.5, palette: "lunar", peakC: 2900, inclination: 50 },
  starship: { profile: "starship", from: -70, to: 1230, speed: 22, palette: "starship", peakC: 1430, inclination: 26 },
  decay: { profile: "decay", from: -30, to: 640, speed: 11, palette: "burnup", inclination: 51.6 },
};

const SHUTTLE_TEXT = "기수를 40도 들고 배 쪽의 타일로 열을 받으며 내려옵니다. 좌우로 크게 기울여 S자로 비행하면서 속도를 줄입니다.";
const SOYUZ_TEXT = "세 부분으로 나뉜 우주선에서 가운데 귀환 캡슐만 방열판을 앞으로 하고 대기권을 통과합니다. 나머지 두 모듈은 타서 사라집니다.";

// 기체(vehicle)별 진입 방식과 기본 설명
const VEHICLES = {
  vostok: ["ballistic", { peakC: 1700 }], voskhod: ["ballistic", { land: 860 }], mercury: ["ballistic", { land: 720, inclination: 32.5, peakC: 1650 }],
  gemini: ["lifting", { inclination: 29, peakC: 1650 }],
  apollo: ["lunar", {}], orion: ["lunar", {}], dragon: ["lifting", { land: 720, peakC: 1900 }],
  soyuz: ["lifting", { land: 1380, title: "대기권 진입", text: SOYUZ_TEXT }], shenzhou: ["lifting", { land: 1200, inclination: 42.4, title: "대기권 진입", text: SOYUZ_TEXT }],
  starship: ["starship", { land: 1360 }],
};

// 임무별로 다른 점. title·text는 챕터 문구
const OVERRIDES = {
  "sts-1": { inclination: 40.3, south: true, title: "마하 25로 대기권 진입",
    text: "컬럼비아가 기수를 40도 들고 대기권에 들어왔습니다. 앞코와 날개 앞부분은 약 1,600℃까지 달아올랐고, 배 쪽의 타일이 열을 막았습니다. 기체를 감싼 플라스마 때문에 한동안 교신이 끊겼습니다." },
  hubble: { inclination: 28.5, title: "디스커버리 대기권 진입", text: SHUTTLE_TEXT },
  galileo: { inclination: 34.3, title: "애틀랜티스 대기권 진입", text: SHUTTLE_TEXT },
  chandra: { inclination: 28.5, title: "컬럼비아 대기권 진입", text: SHUTTLE_TEXT },
  "vostok-1": { title: "불덩이가 된 귀환 캡슐", text: "공 모양의 캡슐이 불꽃에 싸인 채 대기권을 통과합니다. 가가린은 창밖이 붉게 물들고 무언가 갈라지는 소리가 났다고 보고했습니다." },
  "voskhod-2": { title: "대기권 진입", text: "공 모양의 귀환 캡슐이 대기권에 들어왔습니다. 기계선이 바로 떨어지지 않아 우주선이 심하게 회전했습니다." },
  "gemini-8": { title: "예정보다 이른 대기권 진입", text: "추력기 고장으로 비행을 일찍 끝낸 제미니 8호가 서태평양 쪽으로 대기권에 들어왔습니다." },
  "friendship-7": { retropack: true, title: "불붙은 역추진 장치", text: "방열판이 헐거워졌다는 신호 때문에, 글렌은 방열판을 붙잡고 있는 역추진 장치를 떼지 않고 대기권에 들어왔습니다. 창밖으로 불붙은 조각이 날아갔지만 방열판은 제자리에 있었고, 신호는 센서 고장으로 밝혀졌습니다." },
  "gemini-4": { title: "대기권 진입", text: "컴퓨터가 고장 나, 제미니 4호는 계획했던 유도 비행 대신 회전하며 떨어지는 방식으로 대기권에 들어왔습니다." },
  "shenzhou-7": { title: "대기권 진입", text: SOYUZ_TEXT },
  "apollo-8-earthrise": { land: 882, replaces: "splashdown" },
  "apollo-11": { land: 930, replaces: "splashdown", retitle: true, title: "초속 11km의 재진입", text: "사령선 컬럼비아가 기계선을 떼고 방열판을 앞으로 돌린 채 대기권에 들어왔습니다. 방열판은 약 2,700℃까지 달아올랐고, 표면이 타서 깎여 나가며 열을 가져갔습니다." },
  "apollo-13": { land: 836, replaces: "splashdown" },
  "apollo-17": { land: 800, title: "초속 11km의 재진입", text: "사령선 아메리카가 달에서 돌아오는 속도로 대기권에 들어왔습니다. 방열판의 표면이 타서 깎여 나가며 열을 가져갔습니다." },
  "shenzhou-5": { title: "대기권 진입", text: "양리웨이를 태운 귀환 캡슐이 방열판을 앞으로 하고 대기권에 들어왔습니다. 앞쪽의 궤도 모듈은 분리되어 여섯 달 동안 궤도에 남았고, 뒤쪽의 추진 모듈은 타서 사라졌습니다." },
  "soyuz-tma-12": { kind: "ballistic", land: 1380, noseFirst: 95, replaces: "landing" },
  "crew-dragon-demo2": { title: "엔데버 대기권 진입", text: "트렁크를 떼어 낸 크루 드래곤이 방열판을 앞으로 하고 대기권에 들어왔습니다. 표면 온도는 약 1,900℃까지 올랐고, 약 6분 동안 교신이 끊겼습니다." },
  inspiration4: { title: "레질리언스 대기권 진입", text: "민간인 네 명을 태운 레질리언스가 방열판을 앞으로 하고 대기권에 들어왔습니다." },
  "artemis-1": { kind: "skip", land: 1230, heading: 20, replaces: "splash" },
  "artemis-2": { land: 840, heading: 60, title: "초속 11km의 재진입", text: "우주비행사 네 명을 태운 오리온이 달에서 돌아오는 속도로 대기권에 들어왔습니다." },
  "starship-ift5": { heading: 90, replaces: "splash", retitle: true, title: "플라스마 속의 스타십", text: "스타십이 배 쪽의 검은 방열 타일로 열을 받으며 내려옵니다. 스타링크 위성으로 신호를 보내, 플라스마에 싸인 동안에도 영상이 이어졌습니다." },
};
const VISIT_OVERRIDES = {
  "salyut-1:dock": { text: "승무원이 숨진 것을 아직 모르는 가운데, 소유스 11호의 귀환 캡슐이 자동으로 대기권을 통과했습니다." },
  "skylab:repair": { kind: "lifting", land: 860, inclination: 50, palette: "orbital", peakC: 1700, title: "사령선 대기권 진입", text: "저궤도에서 돌아오는 사령선은 달에서 돌아올 때보다 느려 방열판이 받는 열도 적습니다." },
};

function entryFromTouchdown(touch, extra = {}) {
  const [baseKind, base] = touch.kind === "runway" ? ["shuttle", { title: `${touch.name} 대기권 진입`, text: SHUTTLE_TEXT, inclination: 51.6 }] : VEHICLES[touch.vehicle] ?? [];
  const kind = extra.kind ?? baseKind;
  if (!kind) return null;
  const spec = { ...KINDS[kind], ...base, ...(extra.kind ? KINDS[extra.kind] : {}), ...extra, kind, vehicle: touch.vehicle, name: touch.name, site: touch.site, touch };
  return { ...spec, event: { at: touch.at, offset: -spec.land } };
}

// ── 착륙 장면이 없는 임무: 표본 캡슐과 타서 사라진 기체. model: 모형, node: 쓸 부분, axis: 방열판이 향한 쪽(모형 좌표)
const BURN = { burnup: true };
const SOLO = {
  "vostok-6": { kind: "ballistic", vehicle: "vostok", name: "보스토크 6호", at: "1963-06-19 07:54:00", site: [53.27, 80.78],
    title: "대기권 진입", text: "테레시코바를 태운 공 모양의 캡슐이 불꽃에 싸인 채 대기권을 통과합니다." },
  stardust: { kind: "sample", model: "stardust_return", name: "스타더스트 표본 캡슐", at: "2006-01-15 09:57:00", site: [40.36, -113.52], heading: 100,
    title: "가장 빠른 귀환", text: "혜성의 먼지를 담은 캡슐이 초속 12.9km로 대기권에 들어왔습니다. 지구로 돌아온 인공물 가운데 가장 빠른 속도입니다. 가볍고 열에 강한 탄소 방열판이 캡슐을 지켰습니다." },
  hayabusa: { kind: "sample", model: "hayabusa", node: "return_capsule", axis: [0, 0, 1], name: "하야부사 표본 캡슐", at: "2010-06-13 13:51:00", site: [-30.6, 135.5], heading: 120,
    companion: { model: "hayabusa", without: "return_capsule", breakAt: 38 }, replaces: "reentry" },
  hayabusa2: { kind: "sample", model: "hayabusa2", node: "return_capsule", axis: [0, 0, 1], name: "하야부사2 표본 캡슐", at: "2020-12-05 17:28:27", site: [-30.6, 135.5], heading: 120,
    gap: ["지구로 낙하", "캡슐은 12시간 동안 지구로 떨어지고, 본체는 방향을 바꿔 지구를 비켜 갑니다."],
    title: "류구의 모래가 돌아오다", text: "류구의 표본을 담은 지름 40cm의 캡슐이 초속 약 12km로 대기권에 들어왔습니다. 호주의 밤하늘에 긴 빛줄기를 남기고 우메라 사막에 내렸습니다." },
  "osiris-rex": { kind: "sample", model: "osiris_rex_stowed", node: "sample_return_capsule", name: "오시리스-렉스 표본 캡슐", at: "2023-09-24 14:42:00", site: [40.36, -113.0], heading: 100,
    title: "베누의 표본 귀환", text: "베누의 표본 약 121g을 담은 캡슐이 초속 약 12km로 대기권에 들어왔습니다. 13분 뒤 유타 사막에 내렸습니다." },
  "luna-16": { kind: "sample", profile: "lunarBallistic", model: "luna_16", node: "return_capsule", name: "루나 16호 귀환 캡슐", at: "1970-09-24 05:10:00", site: [47.4, 68.6], heading: 60, to: 120, peakC: 2700, replaces: "sample-return" },
  "change-5": { kind: "bounce", model: "change_5_return", name: "창어 5호 귀환선", at: "2020-12-16 17:33:00", site: [42.3, 111.4], replaces: "return" },
  "change-6": { kind: "bounce", model: "change_6_return", name: "창어 6호 귀환선", at: "2024-06-25 05:41:00", site: [42.3, 111.4],
    title: "물수제비 재진입", text: "귀환선이 대기권에 들어왔다가 다시 우주로 튀어 오른 뒤 두 번째로 들어왔습니다. 열과 감속을 두 번에 나누어 받는 방식입니다." },

  "sputnik-1": { ...BURN, kind: "decay", model: "sputnik_ps1", name: "스푸트니크 1호", at: "1958-01-04 11:50:00", site: [10, -150], breakAt: 400, inclination: 65.1, replaces: "reentry" },
  "sputnik-2": { ...BURN, kind: "decay", model: "sputnik_2", name: "스푸트니크 2호", at: "1958-04-14 01:50:00", site: [8, -57], heading: 155, breakAt: 390, replaces: "decay" },
  "explorer-1": { ...BURN, kind: "decay", model: "explorer_1", name: "익스플로러 1호", at: "1970-03-31 11:50:00", site: [-15, -130], breakAt: 400, inclination: 33.2, replaces: "decay" },
  "salyut-1": { ...BURN, kind: "decay", model: "salyut_1", name: "살류트 1호", at: "1971-10-11 00:46:00", site: [-20, -150], breakAt: 385, replaces: "fall" },
  skylab: { ...BURN, kind: "decay", model: "skylabDeployed", name: "스카이랩", at: "1979-07-11 16:29:00", site: [-32.5, 124.5], heading: 135, breakAt: 400, replaces: "fall" },
  mir: { ...BURN, kind: "decay", model: "mir", name: "미르", at: "2001-03-23 05:44:00", site: [-40, -160], heading: 130, breakAt: 390, replaces: "deorbit" },
  "tiangong-1": { ...BURN, kind: "decay", model: "tiangong_1", name: "톈궁 1호", at: "2018-04-02 00:07:00", site: [-13.6, -164.3], inclination: 42.8, breakAt: 390,
    title: "남태평양 상공에서", text: "2016년에 통신이 끊긴 톈궁 1호는 궤도가 점점 낮아져 2018년 대기권에 들어왔습니다. 기체 대부분은 남태평양 상공에서 타서 사라졌습니다." },
};

// 컬럼비아 STS-107(2003-02-01). 시각은 사고조사위원회 보고서와 NASA 사고조사 시각표: 진입 뒤 초, 조각의 크기(0~1)
const COLUMBIA = { kind: "shuttle", profile: "columbia", vehicle: "columbia_sts93", name: "컬럼비아", at: "2003-02-01 13:44:09", site: [30.4, -92.0], heading: 117, breakAt: 972, lostAt: 923,
  accident: { leakAt: 487, shed: [[577, 0.3], [579, 0.2], [587, 0.5], [593, 0.2], [600, 0.2], [624, 0.8], [628, 0.4], [658, 0.3], [675, 0.5], [678, 0.4], [680, 0.3], [690, 0.3], [699, 0.5], [709, 1], [723, 0.3], [795, 0.1], [851, 0.4], [955, 1], [970, 0.8]] } };
const COLUMBIA_CHAPTERS = [
  { from: -60, to: 440, speed: 10, title: "마지막 귀환",
    text: "2월 1일 아침, 컬럼비아가 플로리다로 돌아오려고 대기권에 들어왔습니다. 발사 때 깨진 왼쪽 날개 앞부분으로 뜨거운 공기가 새어 들기 시작했지만, 승무원과 관제실은 아직 알지 못했습니다." },
  { key: "wing", from: 440, to: 650, speed: 5, cutaway: true, title: "날개 속으로 들어온 플라스마",
    text: "대기권 진입 8분 뒤, 왼쪽 날개 앞부분의 깨진 구멍으로 뜨거운 공기가 들어와 알루미늄 뼈대를 녹였습니다. 대기권 진입 9분 37초 후에는 왕복선의 첫 조각이 떨어지는 모습이 지상에서 목격되었습니다." },
  { key: "shedding", from: 650, to: 905, speed: 6, title: "떨어져 나간 조각들",
    text: "캘리포니아에서 텍사스까지 여러 사람이 떨어져 나가는 조각을 보았습니다. 왼쪽 날개가 망가지며 기체가 왼쪽으로 쏠렸고, 자동조종 장치는 끝까지 자세를 바로잡으려 했습니다." },
  { key: "breakup", from: 905, to: 1085, speed: 3, title: "텍사스 상공에서",
    text: "교신이 끊긴 뒤 컬럼비아는 조종 능력을 잃고 돌기 시작했습니다. 46초 뒤 고도 약 60km에서 기체가 부서졌고, 착륙을 16분 앞둔 승무원 일곱 명이 모두 숨졌습니다." },
];

const soloEntry = spec => ({ ...KINDS[spec.kind], ...spec, event: { at: spec.at, offset: 0 } });
const entries = new Map();
const visits = new Map();
for (const [id, touch] of Object.entries(TOUCHDOWNS)) {
  // 프리덤 7은 초속 2.3 km의 탄도 비행이라 불꽃이 보일 만큼 뜨거워지지 않았다
  if (id === "freedom-7") continue;
  const entry = entryFromTouchdown(touch, OVERRIDES[id]);
  if (entry) entries.set(id, entry);
}
for (const [id, spec] of Object.entries(SOLO)) entries.set(id, soloEntry(spec));
for (const [id, list] of Object.entries(VISIT_TOUCHDOWNS)) {
  visits.set(id, new Map(Object.entries(list).map(([visit, touch]) => [visit, entryFromTouchdown(touch, {
    ...(id === "hubble" ? { inclination: 28.5 } : {}), ...VISIT_OVERRIDES[`${id}:${visit}`] })])));
}

{
  const [first, ...rest] = COLUMBIA_CHAPTERS.map(part => soloEntry({ ...COLUMBIA, ...part, scene: "columbia", arc: [-60, 905] }));
  entries.set("sts-107-columbia", first);
  visits.set("sts-107-columbia", new Map(rest.map(part => [part.key, part])));
}

export const ENTRIES = Object.fromEntries(entries);
/** 챕터가 방문선의 진입이나 이어지는 두 번째 장면(entryOf 필드)이면 그 자료, 아니면 임무 자체의 자료 */
export const entryOf = (id, chapter = null) => (chapter?.entryOf ? visits.get(id)?.get(chapter.entryOf) : entries.get(id)) ?? null;
export const visitEntries = id => [...(visits.get(id) ?? [])];
/** 진입 경과 카운터: 카드가 "진입 몇 분 뒤"로 이야기하는 사고 임무(컬럼비아)의 진입 챕터에서만 { before, text }를 돌려준다 */
export function entryCounter(id, chapter, jd) {
  const spec = chapter?.view === "entry" ? entryOf(id, chapter) : null;
  if (!spec?.accident) return null;
  // 율리우스일의 끝자리 오차(약 0.00004초)로 1초 늦게 넘어가지 않게 아주 조금 더한다
  const sec = Math.floor((jd - entryTiming(spec).event) * 86400 + 1e-3);
  const left = Math.abs(sec);
  return { before: sec < 0, text: `${Math.floor(left / 60)}분 ${String(left % 60).padStart(2, "0")}초` };
}
/** 진행 방위(도) */
export const entryHeading = spec => spec.heading ?? trackHeading(spec.site[0], Math.max(spec.inclination, Math.abs(spec.site[0]) + 0.5), spec.south);
/** 챕터가 열리는 시각(기준: 접지까지 초를 뺀 진입 시각)과 앞뒤 길이 */
export function entryTiming(spec) {
  const event = jdOf(spec.event.at) + spec.event.offset / 86400;
  return { event, start: event + spec.from / 86400, end: event + spec.to / 86400 };
}

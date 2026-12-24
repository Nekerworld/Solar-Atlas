// 별 내부 구조의 교육용 도식 모형.
// 진화 단계·질량·단계 진행도로 층 구성(중심→바깥), 중심핵 조성, 진행 중인 핵반응, 중력을 버티는 압력을 고른다.
// 반경은 실제 축척이 아니라 읽기 쉬운 도식 비율이다(거성의 핵은 실제로 별 반경의 수천분의 1).

export const ELEMENTS = {
  H: { name: "수소", color: "#6fb6ff" },
  He: { name: "헬륨", color: "#ffd36b" },
  CO: { name: "탄소·산소", color: "#b58cff" },
  ONe: { name: "산소·네온", color: "#ff8fb1" },
  Si: { name: "규소·황", color: "#8fe08a" },
  Fe: { name: "철", color: "#d08a5a" },
  n: { name: "중성자", color: "#9fb3c8" },
};

export const REACTIONS = {
  pp: { name: "양성자–양성자 연쇄", formula: "4 ¹H → ⁴He + 2e⁺ + 2ν", note: "태양 질량 정도 별의 주 에너지원" },
  cno: { name: "CNO 순환", formula: "4 ¹H →(C·N·O 촉매)→ ⁴He", note: "온도에 민감 · 무거운 별의 주 에너지원" },
  deuterium: { name: "중수소 연소", formula: "²H + ¹H → ³He + γ", note: "원시별이 잠깐 태우는 첫 연료" },
  tripleAlpha: { name: "삼중 알파 과정", formula: "3 ⁴He → ¹²C (+ ⁴He → ¹⁶O)", note: "약 1억 K에서 시작" },
  carbon: { name: "탄소 연소", formula: "¹²C + ¹²C → ²⁰Ne + ⁴He", note: "약 6억 K · 수백 년" },
  oxygen: { name: "네온·산소 연소", formula: "¹⁶O + ¹⁶O → ²⁸Si + ⁴He", note: "약 15억 K · 1년 남짓" },
  silicon: { name: "규소 연소", formula: "²⁸Si + 7 ⁴He → ⁵⁶Ni → ⁵⁶Fe", note: "약 30억 K · 단 며칠" },
  none: { name: "핵융합 없음", formula: "", note: "" },
};

export const SUPPORT = {
  thermal: { name: "기체 열압력", note: "뜨거운 기체 입자의 운동이 바깥으로 민다. 핵융합이 열을 계속 채운다." },
  radiation: { name: "기체 + 복사압", note: "무거운 별에서는 빛 자체의 압력이 큰 몫을 차지한다." },
  contraction: { name: "기체 열압력 (수축 가열)", note: "핵융합 없이 수축하며 생긴 열이 버틴다. 그래서 별은 계속 줄어든다." },
  electron: { name: "전자 축퇴압", note: "파울리 배타 원리. 온도와 무관해 식어도 줄어들지 않는다. 한계 약 1.4 M☉." },
  neutron: { name: "중성자 축퇴압 + 핵력", note: "전자 축퇴압이 무너진 뒤 중성자들이 버틴다. 한계 약 2~3 M☉." },
  none: { name: "버팀 없음", note: "어떤 압력도 중력을 이기지 못한다." },
};

const layer = (id, label, el, kind, r, extra = {}) => ({ id, label, el, kind, r, ...extra });
// kind: burn(핵융합 중) · inert(타지 않는 재) · conv(대류) · rad(복사) · degenerate(축퇴) · atmosphere

export function interiorOf(track, state) {
  const key = state.stage.key;
  const f = state.fraction ?? 0;
  const m = track.mass;
  const base = { layers: [], core: {}, reactions: [], support: "thermal", scaleNote: "도식 · 실제 축척 아님", cloud: false, collapse: false, horizon: false };

  if (key === "cloud") return { ...base, cloud: true, support: "contraction", core: { H: 0.74, He: 0.25, CO: 0.01 } };
  if (key === "supernova") return { ...base, collapse: true, support: "none", core: { Fe: 1 - 0.9 * Math.min(1, f * 20), n: 0.9 * Math.min(1, f * 20) }, reactions: [] };
  if (key === "blackHole") return { ...base, horizon: true, support: "none", core: {} };

  if (key === "protostar" || key === "preMain") {
    const radCore = key === "preMain" && m > 1.2 ? 0.2 + 0.4 * f : 0;
    return {
      ...base,
      support: "contraction",
      core: { H: 0.74, He: 0.25, CO: 0.01 },
      reactions: key === "protostar" ? ["deuterium"] : [],
      layers: radCore
        ? [layer("core", "복사 중심부", "H", "rad", radCore), layer("env", "대류 외층", "H", "conv", 1)]
        : [layer("env", "완전 대류", "H", "conv", 1)],
    };
  }

  if (key === "main") {
    const xc = Math.max(0.01, 0.72 * (1 - f));
    const core = { H: xc, He: 0.98 - xc, CO: 0.02 };
    const support = m > 15 ? "radiation" : "thermal";
    if (m < 0.35) return { ...base, support, core, reactions: ["pp"], layers: [layer("all", "완전 대류 (수소를 고루 섞으며 태움)", "H", "conv", 1, { burnCore: 0.25 })] };
    if (m < 1.2) return { ...base, support, core, reactions: ["pp"], layers: [
      layer("core", "수소 연소 중심핵", f > 0.6 ? "He" : "H", "burn", 0.25),
      layer("rad", "복사층", "H", "rad", m < 0.8 ? 0.6 : 0.71),
      layer("conv", "대류층", "H", "conv", 1),
    ] };
    return { ...base, support, core, reactions: ["cno"], layers: [
      layer("core", "대류 중심핵 · 수소 연소", f > 0.6 ? "He" : "H", "burn", 0.22, { convective: true }),
      layer("rad", "복사 외층", "H", "rad", 1),
    ] };
  }

  // 청색왜성: 주계열 끝(수소 1%)에서 이어 남은 수소를 마저 태운다
  if (key === "blueDwarf") return { ...base, core: { H: 0.01 * (1 - f), He: 0.97 + 0.01 * f, CO: 0.02 }, reactions: ["pp"], layers: [layer("all", "고루 섞인 헬륨 많은 별 (복사)", "He", "rad", 1, { burnCore: 0.2 })] };

  const degenerateLow = m < 2;
  if (key === "subgiant" || key === "redGiant" || key === "blueSupergiant") {
    const growth = key === "subgiant" ? 0.08 + 0.04 * f : key === "redGiant" ? 0.12 + 0.06 * f : 0.12;
    return {
      ...base,
      support: degenerateLow && key === "redGiant" ? "electron" : m > 15 ? "radiation" : "thermal",
      core: { H: 0, He: 0.98, CO: 0.02 },
      reactions: [m > 1.3 ? "cno" : "pp"],
      supportWhere: degenerateLow && key === "redGiant" ? "중심핵" : null,
      layers: [
        layer("core", degenerateLow && key === "redGiant" ? "헬륨 핵 (축퇴 · 타지 않음)" : "헬륨 핵 (타지 않음)", "He", degenerateLow && key === "redGiant" ? "degenerate" : "inert", growth),
        layer("hshell", "수소 껍질 연소", "H", "burn", growth + 0.04),
        layer("env", key === "subgiant" ? "부푸는 외층" : "깊은 대류 외층", "H", key === "blueSupergiant" ? "rad" : "conv", 1),
      ],
    };
  }

  if (key === "heliumFlash") return {
    ...base, support: "electron", supportWhere: "중심핵 (섬광으로 풀림)", core: { H: 0, He: 0.97, CO: 0.03 }, reactions: ["tripleAlpha", "pp"],
    layers: [
      layer("core", "헬륨 핵 · 섬광 점화!", "He", "burn", 0.18, { flash: true }),
      layer("hshell", "수소 껍질 연소", "H", "burn", 0.22),
      layer("env", "대류 외층", "H", "conv", 1),
    ],
  };

  if (key === "horizontalBranch" || key === "blueLoop") {
    const co = Math.min(0.95, 0.05 + 0.9 * f);
    return {
      ...base, core: { He: 0.98 - co, CO: co, H: 0 }, reactions: ["tripleAlpha", m > 1.3 ? "cno" : "pp"],
      layers: [
        layer("core", "헬륨 연소 중심핵", co > 0.5 ? "CO" : "He", "burn", 0.16),
        layer("he", "헬륨 층", "He", "inert", 0.24),
        layer("hshell", "수소 껍질 연소", "H", "burn", 0.28),
        layer("env", key === "blueLoop" ? "외층" : "대류 외층", "H", key === "blueLoop" ? "rad" : "conv", 1),
      ],
    };
  }

  if (key === "agb") return {
    ...base, support: "electron", supportWhere: "탄소·산소 핵", core: { CO: 0.98, He: 0.02 }, reactions: ["tripleAlpha", "pp"],
    layers: [
      layer("core", "탄소·산소 핵 (축퇴)", "CO", "degenerate", 0.12),
      layer("heshell", "헬륨 껍질 연소 (열 섬광)", "He", "burn", 0.16, { pulse: true }),
      layer("hshell", "수소 껍질 연소", "H", "burn", 0.19),
      layer("env", "크게 맥동하는 대류 외층 · 질량 방출", "H", "conv", 1),
    ],
  };

  if (key === "planetaryNebula" || key === "whiteDwarf" || key === "heliumWhiteDwarf") {
    const he = key === "heliumWhiteDwarf";
    return {
      ...base, support: "electron", core: he ? { He: 1 } : { CO: 0.99, He: 0.01 }, reactions: [],
      scaleNote: "지구만 한 크기",
      layers: he
        ? [layer("core", "헬륨 (축퇴 · 식어가는 중)", "He", "degenerate", 0.94), layer("atm", "얇은 수소 대기", "H", "atmosphere", 1)]
        : [
            layer("core", "탄소·산소 (축퇴 · 식어가는 중)", "CO", "degenerate", 0.9),
            layer("he", "헬륨 층", "He", "inert", 0.96),
            layer("atm", key === "planetaryNebula" ? "드러난 뜨거운 표면" : "얇은 수소 대기", "H", "atmosphere", 1),
          ],
    };
  }

  if (key === "redSupergiant" || key === "lbv" || key === "wolfRayet") {
    // 무거운 별 후반: 시간의 대부분은 헬륨 연소이고, 끝에 탄소→네온·산소→규소→철이 몰아친다.
    const p = key === "redSupergiant" ? f : key === "lbv" ? 0.3 * f : 0.3 + 0.7 * f;
    const stagesOnion = [
      { at: 0, el: "CO", reaction: "tripleAlpha", label: "헬륨 연소 → 탄소·산소" },
      { at: 0.86, el: "ONe", reaction: "carbon", label: "탄소 연소 → 네온" },
      { at: 0.95, el: "Si", reaction: "oxygen", label: "산소 연소 → 규소" },
      { at: 0.985, el: "Fe", reaction: "silicon", label: "규소 연소 → 철" },
    ].filter(s => p >= s.at);
    const n = stagesOnion.length;
    const stripped = key === "wolfRayet";
    const layers = [];
    // 가장 안쪽: 지금 타는 층(또는 철 핵)
    const shells = [...stagesOnion].reverse();
    // 새 연소가 시작되면 중심에서 새 핵이 부풀어 오르고, 이전 핵은 껍질로 얇아지며 밀려난다(끊김 없이).
    const grow = s => {
      if (s.at === 0) return 1;
      const t = Math.min(1, Math.max(0, (p - s.at) / Math.min(0.05, (1 - s.at) * 0.7)));
      return t * t * (3 - 2 * t);
    };
    let r = 0;
    shells.forEach((s, i) => {
      const g = grow(s);
      const w = i === 0 ? 0.1 * g : 0.1 + (0.07 - 0.1) * grow(shells[i - 1]);
      r += i === 0 && n === 1 ? 0.1 : w;
      const ironDone = s.el === "Fe";
      layers.push(layer(`s${i}`, i === 0 ? (ironDone ? "철 핵 (더는 타지 않음)" : s.label) : `${ELEMENTS[s.el].name} 층 · 껍질 연소`, s.el, i === 0 && ironDone ? "inert" : "burn", r));
    });
    const top = r + 0.07;
    layers.push(layer("heshell", "헬륨 껍질", "He", n > 1 ? "burn" : "inert", top + 0.05));
    if (!stripped) layers.push(layer("hshell", "수소 껍질 연소", "H", "burn", top + 0.09));
    layers.push(layer("env", stripped ? "벗겨진 표면 · 강한 항성풍" : key === "lbv" ? "불안정한 외층 · 분출" : "거대한 대류 외층", stripped ? "He" : "H", stripped ? "rad" : "conv", 1));
    const last = stagesOnion.at(-1);
    const core = last.el === "Fe" ? { Fe: 0.9, Si: 0.1 } : last.el === "Si" ? { Si: 0.7, ONe: 0.3 } : last.el === "ONe" ? { ONe: 0.6, CO: 0.4 } : { He: 0.9 - 0.8 * Math.min(1, p / 0.86), CO: 0.1 + 0.8 * Math.min(1, p / 0.86) };
    return { ...base, support: "radiation", core, reactions: [last.el === "Fe" ? "none" : last.reaction, ...(stripped ? [] : ["cno"])].filter(r => r !== "none"), layers, onion: n > 1, ironCore: last.el === "Fe" };
  }

  if (key === "neutronStar") return {
    ...base, support: "neutron", core: { n: 0.95, Fe: 0.05 }, scaleNote: "지름 약 24 km",
    layers: [layer("core", "중성자 초유체 핵", "n", "degenerate", 0.85), layer("crust", "철 원자핵 지각", "Fe", "inert", 1)],
  };

  return base;
}

// 중심핵 조성을 막대용 [{el, frac}]로(작은 값은 버림, 합 1)
export function compositionBar(core) {
  const entries = Object.entries(core).filter(([, v]) => v > 0.004);
  const sum = entries.reduce((a, [, v]) => a + v, 0) || 1;
  return entries.map(([el, v]) => ({ el, frac: v / sum, ...ELEMENTS[el] }));
}

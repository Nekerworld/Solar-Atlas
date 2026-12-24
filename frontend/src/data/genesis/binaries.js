// 쌍성 진화 시나리오. 단계마다 두 별의 상태(질량·반경·온도·광도·진화 단계)와 물질 흐름·원반·폭발을 정해 두고,
// 단계 사이를 부드럽게 보간해 보여준다. 수치는 문헌의 대표값을 단순화한 교육용 근사다.

const star = (key, m, r, t, l, extra = {}) => ({ key, m, r, t, l, ...extra });

// 쌍성계 넷. 하나의 시나리오로 이어 붙여(BINARY_SCENARIOS) 한 쌍성계가 끝나면 다음 쌍성계의 첫 단계로 넘어간다
export const BINARY_SYSTEMS = [
  {
    id: "sirius",
    name: "시리우스 — 무거운 별이 먼저 죽는다",
    labels: ["시리우스 A", "시리우스 B"],
    steps: [
      { title: "함께 태어남", when: "약 2억 4천만 년 전", viz: "lifetime", sep: 3.4,
        a: star("main", 2.1, 1.7, 9900, 25), b: star("main", 5, 2.9, 17000, 600),
        text: "시리우스는 지구에서 약 8.6광년 떨어진, 밤하늘에서 가장 밝은 별입니다. 실제로는 두 별이 서로를 공전하고 있으며, 이를 쌍성이라 합니다. 지금은 희미한 백색왜성인 시리우스 B도 처음에는 태양 질량의 약 5배로, 시리우스 A보다 두 배 이상 무거웠습니다." },
      // 단면: 다 탄 탄소·산소 핵 둘레에서 헬륨·수소 껍질이 타며 외층을 부풀린다
      { title: "B가 먼저 늙는다", when: "약 1억 2천만 년 전", viz: "giant", sep: 5.2, cut: "b", interior: [{ id: "core", label: "탄소·산소 핵 (축퇴)", el: "CO", kind: "degenerate", r: 0.12 }, { id: "heshell", label: "헬륨 껍질 연소", el: "He", kind: "burn", r: 0.16 }, { id: "hshell", label: "수소 껍질 연소", el: "H", kind: "burn", r: 0.19 }, { id: "env", label: "크게 부푼 대류 외층", el: "H", kind: "conv", r: 1 }],
        a: star("main", 2.1, 1.7, 9900, 25), b: star("agb", 4.6, 150, 3400, 3000),
        text: "무거운 별은 중심이 더 뜨거워 연료를 훨씬 빠르게 소모합니다. 시리우스 B는 A보다 먼저 중심의 수소와 헬륨을 모두 태웠습니다. 이후 탄소·산소 핵을 둘러싼 껍질에서 수소와 헬륨이 타면서, 별은 태양의 약 150배 크기로 부풀었습니다." },
      { title: "외층을 벗다", when: "그 뒤 수십만 년", viz: "massLoss", sep: 3.6, nebula: "b", stream: "ba", wind: true, // 바람 강착: B의 별바람 일부를 A가 붙잡는다
        a: star("main", 2.12, 1.7, 9900, 25), b: star("planetaryNebula", 1.02, 0.03, 100000, 800),
        text: "부풀어 오른 시리우스 B의 바깥층은 중력을 벗어나 우주로 흩어졌고, 드러난 뜨거운 핵의 빛을 받아 빛났습니다. 이를 행성상 성운이라 합니다. 흩어진 물질의 일부는 시리우스 A에 떨어졌으며, A의 대기에 금속이 많은 이유 중 하나로 추정됩니다." },
      { title: "시리우스 A와 B", when: "지금", viz: "wd", sep: 3,
        a: star("main", 2.06, 1.71, 9940, 25), b: star("whiteDwarf", 1.02, 0.0084, 25000, 0.056),
        text: "시리우스 B의 남은 핵은 지구만 한 크기의 백색왜성이 되어, 약 50년 주기로 시리우스 A와 서로를 공전합니다. 1862년에 처음 관측되었고, 1915년에는 작지만 매우 뜨거운 별이라는 사실이 밝혀졌습니다. 이는 백색왜성의 존재를 알린 초기 사례입니다." },
    ],
  },
  {
    id: "algol",
    name: "알골 — 가벼운 별이 더 늙어 보인다",
    labels: ["알골 A", "알골 B"],
    steps: [
      { title: "B가 더 무겁게 태어남", when: "처음", viz: "mass", sep: 2.6,
        a: star("main", 1.1, 1.1, 6000, 1.5), b: star("main", 2.8, 2.3, 11000, 60),
        text: "알골은 지구에서 약 90광년 떨어진 쌍성입니다. 지금은 알골 A가 더 무겁지만, 처음에는 알골 B가 더 무거웠습니다. 무거운 별일수록 연료를 빨리 소모하기 때문에, 알골 B가 먼저 중심의 수소를 다 쓰고 부풀기 시작했습니다." },
      { title: "B가 부풀어 로슈 엽을 채움", when: "B가 늙기 시작할 때", viz: "roche", sep: 3.4, l1: "b", stream: "ba", // L1 표시(넘치는 별 쪽에서 잰다)
        a: star("main", 1.9, 1.6, 8500, 12), b: star("subgiant", 2.0, 4, 6000, 20),
        text: "두 별의 주위에는 각자의 중력으로 물질을 붙잡아 둘 수 있는 영역이 있습니다. 이 영역을 로슈 엽이라 합니다. 부풀어 오른 알골 B가 로슈 엽을 가득 채우자, 넘친 바깥층이 두 영역이 맞닿는 L1 지점을 지나 알골 A로 흘러갔습니다." },
      { title: "질량이 뒤집혔다", when: "지금", viz: "mass", sep: 3.6, stream: "ba",
        a: star("main", 3.2, 2.7, 12000, 120), b: star("subgiant", 0.7, 3.5, 4500, 5),
        text: "물질을 계속 넘겨준 알골 B는 태양의 0.7배로 가벼워졌고, 넘겨받은 알골 A는 태양의 3.2배로 무거워졌습니다. 그래서 지금은 가벼운 별이 무거운 별보다 먼저 늙은 것처럼 보입니다. 이를 알골 역설이라 하며, 질량 이동이 밝혀지면서 풀렸습니다." },
    ],
  },
  {
    id: "ia",
    name: "북쪽왕관자리 T — 철의 공장(Ia형 초신성)",
    labels: ["백색왜성", "적색거성 짝별"],
    steps: [
      { title: "백색왜성과 거성 짝별", when: "지금", viz: "orbit", sep: 3.8,
        a: star("whiteDwarf", 1.35, 0.0045, 30000, 0.05), b: star("redGiant", 1.0, 20, 4300, 120),
        text: "북쪽왕관자리 T는 지구에서 약 3,000광년 떨어진 쌍성입니다. 먼저 수명을 다한 별이 남긴 백색왜성과 부풀어 오른 적색거성이 약 228일마다 서로를 공전합니다. 백색왜성의 질량은 태양의 약 1.35배로, 백색왜성이 버틸 수 있는 한계에 가깝습니다." },
      { title: "질량 이동과 강착 원반", when: "약 80년마다", viz: "nova", cards: [{ viz: "roche" }, { viz: "nova" }], sep: 3.6, stream: "ba", disk: "a",
        a: star("whiteDwarf", 1.36, 0.0042, 30000, 0.1), b: star("redGiant", 0.95, 24, 4200, 150),
        text: "적색거성의 바깥층은 백색왜성으로 흘러가 그 주위를 도는 원반을 이루는데, 이를 강착 원반이라 합니다. 백색왜성의 표면에 쌓인 수소는 약 80년마다 한꺼번에 폭발하며, 이를 신성이라 합니다. 1866년과 1946년에는 맨눈으로 보일 만큼 밝아졌습니다." },
      // 단면: 축퇴된 탄소·산소 덩어리 한가운데에서 탄소 융합이 불붙는다
      { title: "찬드라세카르 한계에 다가가다", when: "만약 한계에 닿는다면", viz: "chandra", sep: 3.6, stream: "ba", disk: "a", cut: "a", interior: [{ id: "ign", label: "중심: 탄소 융합 점화", el: "CO", kind: "burn", r: 0.14, flash: true }, { id: "core", label: "탄소·산소 (전자 축퇴)", el: "CO", kind: "degenerate", r: 0.92 }, { id: "acc", label: "쌓인 수소·헬륨", el: "He", kind: "atmosphere", r: 1 }],
        a: star("whiteDwarf", 1.38, 0.004, 60000, 1), b: star("redGiant", 0.85, 26, 4100, 160),
        text: "신성 폭발 때 많은 물질이 날아가기 때문에, 백색왜성이 실제로 무거워지는지는 아직 알 수 없습니다. 만약 태양 질량의 약 1.4배에 다가가면 중심의 탄소가 융합하기 시작하고, 온도가 폭발적으로 상승합니다. 이 한계 질량을 찬드라세카르 한계라 합니다." },
      { title: "별 전체가 날아가다", when: "폭발의 순간", viz: "candle", cards: [{ viz: "decay" }, { viz: "candle" }], sep: 3.6, blast: { at: "a", color: "#fff1d0" }, hideA: true,
        a: star("whiteDwarf", 1.38, 0.004, 60000, 1), b: star("redGiant", 0.85, 26, 4100, 160),
        text: "한계에 다다른 백색왜성은 1~2초 만에 별 전체가 폭발합니다. 이를 Ia형 초신성이라 합니다. 이때 만들어진 니켈은 붕괴해 철이 되며, 우주에 있는 철의 절반가량이 이렇게 만들어졌습니다. 최대 밝기가 거의 일정해 우주의 거리를 재는 기준으로도 쓰입니다." },
    ],
  },
  {
    id: "kilonova",
    name: "GW170817 — 금이 태어나는 곳",
    labels: ["중성자별 1", "중성자별 2"],
    steps: [
      // 단면: 원자핵 밀도의 중성자 물질
      { title: "두 중성자별", when: "처음", viz: "chirp", cards: [{ viz: "nsSize" }, { viz: "chirp" }], sep: 2.2, omega: 0.4, cut: "a", interior: [{ id: "inner", label: "안쪽 핵 (상태 미확정)", el: "n", kind: "degenerate", r: 0.45 }, { id: "outer", label: "중성자 초유체", el: "n", kind: "degenerate", r: 0.9 }, { id: "crust", label: "철 원자핵 격자 껍질", el: "Fe", kind: "inert", r: 1 }],
        a: star("neutronStar", 1.46, 1.7e-5, 1e6, 0.01), b: star("neutronStar", 1.27, 1.7e-5, 1e6, 0.01),
        text: "지구에서 약 1억 3천만 광년 떨어진 은하에서, 두 번의 초신성 폭발이 남긴 중성자별 한 쌍이 서로를 공전하고 있었습니다. 각각 지름 약 20 km의 크기에 태양보다 무거운 질량을 가집니다. 두 별은 시공간의 떨림인 중력파로 에너지를 잃으며 아주 천천히 가까워집니다." },
      { title: "중력파로 다가가다", when: "약 1억 년 뒤", viz: "chirp", sep: 0.7, omega: 2, gw: true, inspiral: true,
        a: star("neutronStar", 1.46, 1.7e-5, 1e6, 0.01), b: star("neutronStar", 1.27, 1.7e-5, 1e6, 0.01),
        text: "두 별이 가까워질수록 공전은 빨라지고, 중력파도 강해집니다. 강해진 중력파는 에너지를 더 빠르게 빼앗아 두 별을 더욱 가깝게 만듭니다. 이 과정이 반복되면서, 충돌 직전에는 1초에 수백 바퀴를 공전합니다." },
      { title: "병합 · 킬로노바", when: "마지막 순간", viz: "rprocess", cards: [{ viz: "capture" }, { viz: "rprocess" }], sep: 0.05, omega: 8, merge: true, gw: true, transition: 6, blast: { at: "a", color: "#ffb4d6" }, hideB: true,
        a: star("blackHole", 2.7, 1.2e-5, 0, 0), b: star("neutronStar", 1.27, 1.7e-5, 1e6, 0.01),
        text: "두 별이 충돌하면서 중성자가 가득한 물질이 뿜어져 나와 밝게 빛나는데, 이를 킬로노바라 합니다. 이 물질 속의 원자핵은 중성자를 빠르게 붙잡아 금과 백금 같은 무거운 원소가 됩니다. 2017년에는 이 충돌의 중력파 GW170817이 빛과 함께 관측되었습니다. 충돌 뒤에는 블랙홀이 남은 것으로 추정됩니다." },
    ],
  },
];

export const BINARY_TITLE = "쌍성 — 시리우스 · 알골 · 북쪽왕관자리 T · GW170817";
export const BINARY_SCENARIOS = [{
  id: "binary",
  name: BINARY_TITLE,
  systems: BINARY_SYSTEMS.map((sys, i, all) => ({ id: sys.id, name: sys.name, start: all.slice(0, i).reduce((n, x) => n + x.steps.length, 0) })),
  steps: BINARY_SYSTEMS.flatMap(sys => sys.steps.map(st => ({ ...st, sys: sys.id, sysName: sys.name, labels: sys.labels, first: sys.steps[0] }))),
}];

const lerp = (a, b, t) => a + (b - a) * t;
const CHIRP_SPLIT = 0.6; // 중력파 나선 단계가 차지하는 처프 시간 비율(나머지 40%는 병합 단계의 전환 시간)
const logLerp = (a, b, t) => 10 ** lerp(Math.log10(Math.max(a, 1e-9)), Math.log10(Math.max(b, 1e-9)), t);
const ease = t => t * t * (3 - 2 * t);

function blendStar(p, q, k) {
  const e = ease(k);
  const key = e < 0.5 ? p.key : q.key;
  const t = key === "blackHole" ? 0 : logLerp(p.t || 3000, q.t || 3000, e);
  return {
    stage: { key, fraction: 0.5 }, fraction: 0.5, age: 0,
    mass: lerp(p.m, q.m, e), m: lerp(p.m, q.m, e),
    radius: logLerp(p.r, q.r, e), r: logLerp(p.r, q.r, e),
    temperature: t, t, luminosity: logLerp(p.l || 1e-6, q.l || 1e-6, e), l: logLerp(p.l || 1e-6, q.l || 1e-6, e),
  };
}

// Ia형 초신성: 한계에 닿은 백색왜성이 점점 달아오르다 섬광과 함께 통째로 날아간다.
// 섬광이 화면을 덮는 순간 백색왜성을 지우고, 구름은 흰빛(니켈) → 주황빛(코발트·철)으로 식으며 퍼진다.
// 짝별은 붙잡아 주던 중력이 사라져 공전을 멈추고, 폭풍을 맞은 쪽이 잠깐 달아오른다.
function iaFrame(p, q, k, blastAge) {
  const done = k >= 1;
  const e = ease(k);
  const blast = done ? Math.min(1, blastAge / 6) : 0;
  const a = blendStar(p.a, q.a, k);
  const b = blendStar(p.b, q.b, k);
  const heat = done ? 1 : Math.max(0, (k - 0.55) / 0.45) ** 2;
  a.temperature *= 1 + 1.5 * heat;
  a.luminosity *= 1 + 40 * heat;
  a.hidden = done && blastAge > 0.25;
  a.dim = 1;
  const hit = done ? Math.sin(Math.min(1, blastAge / 3) * Math.PI) : 0;
  b.temperature *= 1 + 0.5 * hit;
  b.dim = 1;
  const omega = (p.omega ?? 0.25) * (done ? Math.max(0, 1 - blastAge / 2) : 1);
  const c = Math.min(1, blastAge / 4);
  const mixC = (x, y) => Math.round(x + (y - x) * c).toString(16).padStart(2, "0");
  return {
    a, b, sep: lerp(p.sep, q.sep, e) + (done ? 0.12 * blastAge : 0), omega, blastFloor: 0.18, // 붙잡던 중력이 사라진 짝별은 궤도 속도 그대로 멀어진다
    stream: p.stream ?? null, wind: !!p.wind, streamAmount: (p.stream ? 1 : 0) * (1 - e),
    disk: p.disk ?? null, diskAmount: (p.disk ? 1 : 0) * (done ? Math.max(0, 1 - blastAge / 0.3) : 1 - 0.3 * e),
    blast, blastAt: "a", blastColor: `#${mixC(0xff, 0xff)}${mixC(0xf4, 0xa8)}${mixC(0xe0, 0x60)}`,
    title: (done ? q : p).title,
  };
}

// 중성자별 병합: 두 별이 점점 빨리 돌며 나선을 그리고 다가가(처프), 맞닿는 순간 섬광 → 킬로노바 구름이 퍼지고
// 섬광이 가장 밝을 때 가운데 남은 것이 블랙홀로 바뀐다. 겉모습은 섬광 뒤에서만 바뀐다(툭 바뀌는 것이 보이지 않게)
function mergeFrame(p, q, k, blastAge) {
  const done = k >= 1;
  // 남은 시간에 따라 거리가 줄어드는 중력파 나선: sep ∝ (1-t)^(1/4)
  const sep = done ? 0.002 : Math.max(0.004, p.sep * (1 - k) ** 0.25);
  const omega = done ? 0.4 : Math.min(24, (p.omega ?? 0.25) * (p.sep / Math.max(sep, 0.02)) ** 1.5);
  const blast = done ? Math.min(1, blastAge / 6) : 0;
  const after = done && blastAge > 0.35; // 섬광이 화면을 덮은 뒤
  const a = blendStar(after ? q.a : p.a, after ? q.a : p.a, 1);
  const b = blendStar(p.b, p.b, 1);
  b.hidden = done;
  a.hidden = false;
  a.dim = 1; b.dim = 1;
  // 맞닿기 직전 두 별이 달아오른다
  const heat = Math.max(0, (k - 0.85) / 0.15);
  a.temperature *= 1 + heat; b.temperature *= 1 + heat;
  // 중력파 세기: 다가갈수록 커지고(처프) 병합 뒤 링다운으로 잦아든다
  const gwAmp = done ? Math.max(0, 1 - blastAge / 1.2) : Math.min(1, 0.25 + 0.75 * k ** 2);
  // 블랙홀은 섬광 속에서 점으로 생겨나 빠르게 커진다(0.35초부터 약 1.4초 동안, 살짝 넘쳤다 자리 잡음)
  if (after) {
    const g = Math.min(1, (blastAge - 0.35) / 1.4);
    a.grow = Math.max(0.02, 1 + 0.08 * Math.sin(Math.PI * g) - (1 - g) ** 3);
  }
  return { a, b, sep, omega, gw: true, gwAmp, mergeAge: done ? blastAge : -1, stream: null, streamAmount: 0, disk: null, diskAmount: 0, blast, blastAt: "a", blastColor: q.blast?.color, blastFloor: 0, /* 킬로노바 구름은 끝까지 옅어져 사라진다 */ title: (done ? q : p).title };
}

// from 단계에서 to 단계로 k(0..1)만큼 옮겨간 장면. blastAge: 폭발 단계에 들어선 뒤 흐른 초
export function binaryFrame(scenario, from, to, k, time, blastAge = 0, prog = 1) {
  const q = scenario.steps[to];
  // 다른 쌍성계로 넘어갈 때는 별을 섞지 않고 새 쌍성계 첫 모습에서 시작한다
  // 뒤로 옮겨 갈 때(슬라이더·이전 단계)는 섞지 않는다: 나중 단계의 모습(병합 뒤 블랙홀 등)이 앞 단계에 남지 않게
  const p = scenario.steps[from].sys === q.sys && from <= to ? scenario.steps[from] : q;
  const e = ease(k);
  const done = k >= 1;
  const cur = done ? q : p;
  if (q.merge && from !== to) {
    // 카메라 거리는 앞 나선 단계와 같은 기준을 이어 써서, 단계가 바뀌어도 화면이 갑자기 당겨지지 않게
    const pp = scenario.steps[from - 1];
    const f = mergeFrame(p, q, k, blastAge);
    f.frameSep = p.inspiral && pp && pp.sys === q.sys ? pp.sep : undefined;
    if (f.frameSep && k < 1) {
      // 앞 나선 단계가 끝난 거리·속도에서 그대로 이어 같은 법칙(a⁴이 시간에 비례해 줄어듦)으로 접촉까지
      f.sep = Math.max(0.004, pp.sep * ((1 - CHIRP_SPLIT) * (1 - k)) ** 0.25);
      f.omega = Math.min(24, (pp.omega ?? 0.25) * (pp.sep / Math.max(f.sep, 0.02)) ** 1.5);
    }
    return f;
  }
  if (q.blast && !q.merge) return iaFrame(p, q, k, blastAge);
  // 단면을 보는 동안은 공전을 멈춰 카메라가 그 별에 머물게 한다
  const omega = done && q.cut ? 0 : lerp(p.omega ?? 0.25, q.omega ?? 0.25, e);
  const blast = q.blast && done ? Math.min(1, blastAge / 5) : 0;
  // 중력파 나선(inspiral): 단계 전체에 걸쳐 앞 단계 거리에서 이 단계 거리로 다가간다.
  // 중력파로 잃는 에너지 → a⁴이 시간에 비례해 줄어든다: a = a₀(1 − x(1 − (a₁/a₀)⁴))^¼, 공전 속도 ω ∝ a^−1.5(케플러)
  let sepNow = lerp(p.sep, q.sep, e), omegaNow = omega;
  const prev = scenario.steps[to - 1];
  const src = p !== q ? p : prev && prev.sys === q.sys ? prev : null; // 바로 들어오거나 뒤로 와도 앞 단계 거리부터
  if (q.inspiral && src) {
    const x = Math.min(1, Math.max(0, prog));
    // 나선 단계와 병합 단계를 하나의 처프로 잇는다: 접촉까지 전체 시간 중 이 단계가 앞 60%(CHIRP_SPLIT)
    sepNow = src.sep * (1 - CHIRP_SPLIT * x) ** 0.25;
    omegaNow = (src.omega ?? 0.25) * (src.sep / sepNow) ** 1.5;
  }
  const a = blendStar(p.a, q.a, k);
  const b = blendStar(p.b, q.b, k);
  a.hidden = q.hideA && blast > 0.06;
  b.hidden = q.hideB && blast > 0.06;
  // 단계(겉모습 종류)가 바뀌는 별은 전환 가운데에서 잠깐 어두워졌다 밝아진다(모습이 툭 바뀌지 않게)
  const dip = Math.sin(Math.PI * e);
  a.dim = p.a.key !== q.a.key ? 1 - 0.85 * dip : 1;
  b.dim = p.b.key !== q.b.key ? 1 - 0.85 * dip : 1;
  return {
    a, b,
    sep: sepNow,
    omega: omegaNow,
    frameSep: q.inspiral && src ? src.sep : undefined, // 카메라는 시작 거리로 고정해 다가가는 것이 보이게
    // 물질 흐름·원반은 켜고 끌 때 서서히(amount 0~1)
    stream: q.stream ?? p.stream ?? null,
    wind: !!(q.stream ? q.wind : p.wind),
    streamAmount: lerp(p.stream ? 1 : 0, q.stream ? 1 : 0, e),
    disk: q.disk ?? p.disk ?? null,
    diskAmount: lerp(p.disk ? 1 : 0, q.disk ? 1 : 0, e),
    blast, blastAt: q.blast?.at, blastColor: q.blast?.color,
    // 단면은 전환이 끝난 단계에서만, 행성상 성운은 전환과 함께 피어나 계속 퍼진다
    l1: q.l1 ?? null, l1Amount: q.l1 ? e : 0,
    gw: !!q.gw && !q.cut, gwAmp: q.gw ? 0.25 * e : 0,
    cut: done ? q.cut ?? null : null, interior: done ? q.interior ?? null : null,
    nebula: q.nebula ?? null, nebulaAmount: q.nebula ? Math.min(1, 0.35 * e + (done ? blastAge / 14 : 0)) : 0,
    title: cur.title,
  };
}

// 원소의 기원(핵합성). 원소별 주된 기원은 J. A. Johnson(2019, Science 363, 474)의
// 「원소의 우주적 기원」 주기율표를 단순화해 1~3개로 정리한 것이다.

export const ORIGINS = {
  bb: { name: "빅뱅", color: "#7fb8ff", note: "우주 탄생 후 3분 동안 수소·헬륨과 소량의 리튬이 만들어졌습니다." },
  cr: { name: "우주선 충돌", color: "#c9a0ff", note: "빠른 우주선 입자가 탄소·산소 핵을 깨뜨려 만든 가벼운 원소입니다." },
  agb: { name: "죽어가는 가벼운 별", color: "#ffd166", note: "AGB 별 내부의 느린 중성자 포획(s-과정)과 외층 방출로 우주에 퍼집니다." },
  ccsn: { name: "폭발하는 무거운 별", color: "#ff8a5c", note: "무거운 별이 일생 동안 태운 재와 초신성 폭발 순간 만든 원소입니다." },
  ia: { name: "폭발하는 백색왜성", color: "#6fe0c8", note: "쌍성의 백색왜성이 한계를 넘어 터지는 Ia형 초신성. 철 무리 원소의 주 공급원입니다." },
  ns: { name: "중성자별 충돌", color: "#ff7eb6", note: "빠른 중성자 포획(r-과정). 2017년 GW170817에서 직접 확인됐습니다." },
  none: { name: "자연에 안정하게 남지 않음", color: "#5b6270", note: "안정 동위원소가 없어 다른 원소의 붕괴 사슬로만 잠깐 존재합니다." },
};

// [기호, 이름, 기원(주된 것 먼저)]
const RAW = [
  ["H", "수소", "bb"], ["He", "헬륨", "bb"], ["Li", "리튬", "bb cr agb"], ["Be", "베릴륨", "cr"], ["B", "붕소", "cr"],
  ["C", "탄소", "agb ccsn"], ["N", "질소", "agb ccsn"], ["O", "산소", "ccsn"], ["F", "플루오린", "ccsn agb"], ["Ne", "네온", "ccsn"],
  ["Na", "나트륨", "ccsn"], ["Mg", "마그네슘", "ccsn"], ["Al", "알루미늄", "ccsn"], ["Si", "규소", "ccsn ia"], ["P", "인", "ccsn"],
  ["S", "황", "ccsn ia"], ["Cl", "염소", "ccsn"], ["Ar", "아르곤", "ccsn ia"], ["K", "칼륨", "ccsn"], ["Ca", "칼슘", "ccsn ia"],
  ["Sc", "스칸듐", "ccsn"], ["Ti", "타이타늄", "ccsn ia"], ["V", "바나듐", "ia ccsn"], ["Cr", "크로뮴", "ia ccsn"], ["Mn", "망가니즈", "ia"],
  ["Fe", "철", "ia ccsn"], ["Co", "코발트", "ccsn ia"], ["Ni", "니켈", "ia ccsn"], ["Cu", "구리", "ccsn"], ["Zn", "아연", "ccsn"],
  ["Ga", "갈륨", "ccsn agb"], ["Ge", "저마늄", "ccsn agb"], ["As", "비소", "ccsn agb"], ["Se", "셀레늄", "ccsn agb"], ["Br", "브로민", "ccsn"],
  ["Kr", "크립톤", "agb ccsn"], ["Rb", "루비듐", "agb ccsn"], ["Sr", "스트론튬", "agb"], ["Y", "이트륨", "agb"], ["Zr", "지르코늄", "agb"],
  ["Nb", "나이오븀", "agb"], ["Mo", "몰리브데넘", "agb ns"], ["Tc", "테크네튬", "none"], ["Ru", "루테늄", "ns agb"], ["Rh", "로듐", "ns"],
  ["Pd", "팔라듐", "ns agb"], ["Ag", "은", "ns agb"], ["Cd", "카드뮴", "agb ns"], ["In", "인듐", "agb ns"], ["Sn", "주석", "agb ns"],
  ["Sb", "안티모니", "ns agb"], ["Te", "텔루륨", "ns"], ["I", "아이오딘", "ns"], ["Xe", "제논", "ns agb"], ["Cs", "세슘", "ns agb"],
  ["Ba", "바륨", "agb"], ["La", "란타넘", "agb"], ["Ce", "세륨", "agb"], ["Pr", "프라세오디뮴", "agb ns"], ["Nd", "네오디뮴", "agb ns"],
  ["Pm", "프로메튬", "none"], ["Sm", "사마륨", "ns agb"], ["Eu", "유로퓸", "ns"], ["Gd", "가돌리늄", "ns"], ["Tb", "터븀", "ns"],
  ["Dy", "디스프로슘", "ns"], ["Ho", "홀뮴", "ns"], ["Er", "어븀", "ns"], ["Tm", "툴륨", "ns"], ["Yb", "이터븀", "ns agb"],
  ["Lu", "루테튬", "ns agb"], ["Hf", "하프늄", "agb ns"], ["Ta", "탄탈럼", "ns agb"], ["W", "텅스텐", "agb ns"], ["Re", "레늄", "ns"],
  ["Os", "오스뮴", "ns"], ["Ir", "이리듐", "ns"], ["Pt", "백금", "ns"], ["Au", "금", "ns"], ["Hg", "수은", "agb ns"],
  ["Tl", "탈륨", "agb ns"], ["Pb", "납", "agb"], ["Bi", "비스무트", "agb ns"], ["Po", "폴로늄", "none"], ["At", "아스타틴", "none"],
  ["Rn", "라돈", "none"], ["Fr", "프랑슘", "none"], ["Ra", "라듐", "none"], ["Ac", "악티늄", "none"], ["Th", "토륨", "ns"],
  ["Pa", "프로트악티늄", "none"], ["U", "우라늄", "ns"],
];

// 주기율표 칸(행, 열). 란타넘족·악티늄족은 아래 두 줄(8, 9행)에 둔다.
function cellOf(z) {
  if (z === 1) return [1, 1];
  if (z === 2) return [1, 18];
  const blocks = [[3, 2], [11, 3], [19, 4], [37, 5], [55, 6], [87, 7]];
  if (z >= 57 && z <= 71) return [8, z - 57 + 3];
  if (z >= 89) return [9, z - 89 + 3];
  for (let i = blocks.length - 1; i >= 0; i--) {
    const [start, row] = blocks[i];
    if (z < start) continue;
    const k = z - start;
    if (row <= 3) return k < 2 ? [row, k + 1] : [row, k + 11];
    if (row <= 5) return [row, k + 1];
    // 6·7주기: s 두 칸 뒤 f 블록을 건너뛴다
    if (k < 2) return [row, k + 1];
    return [row, z - (row === 6 ? 72 : 104) + 4];
  }
  return [0, 0];
}

export const ELEMENT_TABLE = RAW.map(([symbol, name, origins], i) => {
  const z = i + 1;
  const [row, col] = cellOf(z);
  return { z, symbol, name, origins: origins.split(" "), row, col };
});
export const bySymbol = Object.fromEntries(ELEMENT_TABLE.map(e => [e.symbol, e]));

// 사람 몸의 질량 비율(%). 미량 원소는 0.01 미만.
export const BODY = {
  O: 65, C: 18.5, H: 9.5, N: 3.2, Ca: 1.5, P: 1, K: 0.4, S: 0.3, Na: 0.2, Cl: 0.2, Mg: 0.1,
  Fe: 0.006, F: 0.004, Zn: 0.003, Si: 0.002, Cu: 1e-4, Mn: 2e-5, I: 2e-5, Se: 2e-5, Co: 2e-6, Mo: 1e-5, Cr: 2e-6, B: 7e-5, Ni: 1e-5,
};
export const BODY_FACTS = {
  O: "몸무게의 3분의 2. 대부분 물 속에 있습니다. 무거운 별의 중심에서 만들어져 초신성으로 뿌려졌습니다.",
  C: "모든 생체 분자의 뼈대. 절반 이상은 죽어가는 가벼운 별(AGB)이 내뿜은 것입니다.",
  H: "물과 유기물 속 수소는 138억 년 전 빅뱅에서 그대로 온 가장 오래된 원자입니다.",
  N: "단백질과 DNA의 질소는 주로 AGB 별과 행성상 성운에서 왔습니다.",
  Ca: "뼈와 이의 칼슘은 무거운 별의 산소 연소와 초신성 폭발에서 만들어졌습니다.",
  Fe: "혈액 속 헤모글로빈의 철은 절반 넘게 백색왜성이 터진 Ia형 초신성에서 왔습니다.",
  I: "갑상선 호르몬의 아이오딘은 중성자별 충돌 같은 r-과정 사건에서 만들어졌습니다.",
  P: "DNA와 ATP의 인은 무거운 별의 네온·탄소 연소에서 만들어집니다.",
};

const range = (a, b) => ELEMENT_TABLE.filter(e => e.z >= a && e.z <= b).map(e => e.symbol);
const sProcess = ELEMENT_TABLE.filter(e => e.origins[0] === "agb" && e.z > 30).map(e => e.symbol);
const ccsnAll = ELEMENT_TABLE.filter(e => e.origins.includes("ccsn")).map(e => e.symbol);

// 진화 단계별로 지금 별이 '만드는' 원소와 '우주로 내보내는' 원소
export function stageNucleosynthesis(stageKey, fraction = 0, mass = 1) {
  const res = { make: [], eject: [], note: "" };
  switch (stageKey) {
    case "cloud":
    case "protostar":
    case "preMain":
      res.note = "이 별의 재료입니다. 수소·헬륨은 빅뱅에서, 나머지 약 1.4%의 무거운 원소는 앞서 살다 간 여러 세대의 별이 남긴 것입니다.";
      res.inherit = true;
      return res;
    case "main":
    case "blueDwarf":
      res.make = ["He"];
      res.note = mass > 1.2 ? "중심에서 CNO 순환으로 수소를 헬륨으로 바꿉니다. 그 과정에서 탄소가 질소로 바뀌어 쌓입니다." : "중심에서 수소를 헬륨으로 바꿉니다. 아직 아무것도 우주로 돌려보내지 않습니다.";
      if (mass > 1.2) res.make.push("N");
      return res;
    case "subgiant":
    case "redGiant":
    case "blueSupergiant":
      res.make = ["He", "N"];
      res.note = "수소 껍질에서 헬륨을 만듭니다. 대류가 깊이 파고들어 핵융합 산물(질소 등)을 처음으로 표면에 퍼 올립니다.";
      return res;
    case "heliumFlash":
    case "horizontalBranch":
    case "blueLoop":
      res.make = ["C", "O"];
      res.note = "삼중 알파 과정으로 탄소를, 탄소에 헬륨을 더해 산소를 만듭니다. 우리 몸 탄소의 원료가 이렇게 생깁니다.";
      return res;
    case "agb":
      res.make = ["C", "O", ...sProcess];
      res.eject = ["H", "He", "C", "N", ...sProcess];
      res.note = "헬륨 껍질 섬광 사이에 느린 중성자 포획(s-과정)으로 스트론튬·바륨·납 같은 무거운 원소를 만들고, 강한 항성풍으로 탄소·질소와 함께 우주에 흩뿌립니다.";
      return res;
    case "planetaryNebula":
      res.eject = ["H", "He", "C", "N", "O", ...sProcess];
      res.note = "벗겨진 외층이 성운이 되어 탄소·질소·s-과정 원소를 성간 공간에 돌려줍니다. 다음 세대 별과 행성의 재료가 됩니다.";
      return res;
    case "whiteDwarf":
    case "heliumWhiteDwarf":
      res.note = stageKey === "whiteDwarf"
        ? "탄소·산소는 백색왜성 안에 갇혔습니다. 다만 쌍성의 짝별에서 물질을 받아 한계를 넘으면 Ia형 초신성으로 터지며 철을 대량으로 내보냅니다."
        : "헬륨이 백색왜성 안에 갇혀 식어갑니다.";
      res.potential = stageKey === "whiteDwarf" ? ELEMENT_TABLE.filter(e => e.origins[0] === "ia").map(e => e.symbol) : [];
      return res;
    case "redSupergiant":
    case "lbv":
    case "wolfRayet": {
      const p = stageKey === "redSupergiant" ? fraction : stageKey === "lbv" ? 0.3 * fraction : 0.3 + 0.7 * fraction;
      res.make = ["C", "O"];
      if (p > 0.86) res.make.push("Ne", "Na", "Mg");
      if (p > 0.95) res.make.push("Si", "P", "S", "Cl", "Ar", "K", "Ca");
      if (p > 0.985) res.make.push(...range(21, 28));
      res.make.push(...["Sr", "Y", "Zr"]); // 약한 s-과정
      res.eject = stageKey === "redSupergiant" ? ["H", "He", "N"] : ["He", "C", "N", "O"];
      res.note = "무거운 원소를 차례로 쌓아 올립니다. 아직은 대부분 별 안에 있고, 항성풍으로는 바깥층만 조금씩 내보냅니다.";
      return res;
    }
    case "supernova":
      res.make = [...range(21, 30), "Ga", "Ge", "Se", "Br"];
      res.eject = [...new Set([...ccsnAll, "He", "C", "N"])];
      res.note = "일생 동안 만든 산소·마그네슘·규소·칼슘과, 폭발 충격파가 순간적으로 만든 철 무리 원소가 한꺼번에 우주로 흩어집니다. 우리 몸 산소의 대부분이 이렇게 왔습니다.";
      return res;
    case "neutronStar":
      res.note = "중성자별 자체는 원소를 내보내지 않습니다. 하지만 쌍성 중성자별이 충돌하면 빠른 중성자 포획(r-과정)으로 금·백금·우라늄을 만들어냅니다.";
      res.potential = ELEMENT_TABLE.filter(e => e.origins[0] === "ns").map(e => e.symbol);
      return res;
    case "blackHole":
      res.note = "핵은 블랙홀에 삼켜졌습니다. 폭발 전에 항성풍과 분출로 내보낸 바깥층(헬륨·탄소·질소·산소)만 우주에 남았습니다.";
      return res;
    default:
      return res;
  }
}

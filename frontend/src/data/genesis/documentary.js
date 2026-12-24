// 제네시스 다큐멘터리: 별의 진화 단계를 장(章)으로 묶고, 장마다 몇 개의 비트(자막 한 단락 + 보기 + 시각화)로 이야기한다.
// 원칙: 당연한 말은 하지 않는다. '왜'와 '어떻게'만 짧게. 화면(보기·시각화)이 말을 대신할 수 있으면 말은 줄인다.
import { STAGE_INFO, formatQuantity, formatYears, mainSequenceGyr } from "../../utils/stellarTrack";

// 별 소개: 첫머리가 아니라 그 별이 켜지는 순간(주계열 장 처음)에 한다
const INTRO = {
  proxima: "이렇게 탄생한 별이 프록시마 센타우리입니다. 질량은 태양의 8분의 1밖에 되지 않습니다. 태양으로부터 4.2광년 떨어진 가장 가까운 이웃 별이지만 맨눈으로는 보이지 않을 만큼 어둡습니다.",
  sun: "46억 년 전 이렇게 탄생한 별이 태양입니다. 태양은 우리은하의 평범한 별 중 하나지만, 지구에 닿는 빛과 열은 모두 이 별에서부터 옵니다.",
  betelgeuse: "이렇게 탄생한 별이 베텔게우스입니다. 지금은 오리온자리 어깨에서 붉게 빛나지만, 처음엔 태양보다 열 배 넘게 무거운 뜨거운 청백색 별로 태어났습니다.",
  "eta-carinae": "이렇게 탄생한 별이 에타 카리나 A입니다. 태양으로부터 약 7,500광년 떨어진, 우리은하에서 가장 무겁고 밝은 별 중 하나로 태양보다 약 수백만 배 더 밝습니다. 태어날 때 태양의 약 150배였던 질량은 그동안 많이 줄어 지금은 100배 남짓으로 추정됩니다.",
};

// 보기: star | interior | system
// 시각화: viz(+vizMode)로 카드 하나, 또는 cards로 여러 장을 시간 순서대로 하나씩(data/genesis/cards.js). 카드 종류는 GenesisDocViz·GenesisStarCards
const GROUPS = [
  { id: "cloud", keys: ["cloud"], title: "분자운", beats: () => [
    { view: "star", viz: "balance", vizMode: "cloud", text: "별의 재료는 수소 구름입니다. 기체가 밀어내는 압력보다 자체 중력이 커지는 순간, 구름은 스스로 붕괴하기 시작합니다." },
  ] },
  { id: "birth", keys: ["protostar", "preMain"], title: "원시별", beats: () => [
    { view: "star", viz: "thermo", text: "붕괴하는 기체는 중력 에너지를 열로 바꿉니다. 아직 핵융합을 하지 않는데도 기체의 수축만으로 중심이 수백만 도까지 달아오릅니다." },
    { view: "interior", viz: "thermo", text: "중심이 약 1,000만 K(켈빈)에 이르면 수소 원자핵이 서로 밀어내는 힘을 뚫고 융합합니다. 이 열에너지가 원시 별의 수축을 멈춰 세웁니다." },
  ] },
  { id: "main", keys: ["main"], title: "주계열", beats: c => [
    ...(INTRO[c.id] ? [{ view: "star", viz: "size", text: INTRO[c.id] }] : []),
    { view: "interior", viz: "massDefect", text: "수소 원자핵 4개가 헬륨 1개가 될 때 질량의 0.7%가 사라집니다. 사라진 질량이 아인슈타인의 E = mc² 에 따라 에너지가 됩니다. 이것이 바로 별이 빛나는 원리입니다." },
    { view: "interior", viz: "balance", vizMode: "fusion", text: "중력은 별을 안쪽으로 짓누르고, 핵융합의 열에너지는 별을 바깥으로 팽창시킵니다. 두 힘이 평형을 이루는 동안 별은 거의 변하지 않습니다." },
    { view: "star", viz: c.mass > 2 ? "life" : c.mass < 0.35 ? "convect" : "fuel", text: c.mass > 2
      ? `무거운 별은 연료가 많지만 훨씬 뜨겁게, 빨리 태웁니다. 태양 질량의 ${c.massRatio}배에 달하는 ${c.name}의 주계열성 기간은 ${c.msText}으로, 태양의 약 ${c.sunRatio}분의 1입니다.`
      : c.mass < 0.35 ? `이렇게 작은 별은 속 전체가 끓는 물처럼 위아래로 뒤섞입니다. 태양은 중심의 수소만 쓰지만 ${c.name}${c.josa} 별 전체의 수소를 연료로 씁니다. 게다가 아주 천천히 태워서 이렇게 ${c.msText}을 보냅니다.`
      : `시간이 흐름에 따라 별 중심의 수소가 줄고 헬륨이 쌓입니다. ${c.name}${c.josa} 이렇게 ${c.msText}을 보내는데, 일생의 대부분이 이 단계입니다.` },
  ] },
  { id: "blueDwarf", keys: ["blueDwarf"], title: "청색왜성", beats: () => [
    { view: "star", viz: "lifeUniverse", text: "작은 별은 수소를 거의 다 태운 뒤에야 서서히 뜨거워집니다. 우리 우주는 아직 젊어 이 단계에 이른 별은 하나도 없습니다." },
    { view: "interior", viz: "thermo", vizMode: "reach", text: "마지막 수소까지 타고 나면 핵융합이 멈춥니다. 이 작은 별은 헬륨을 연소할 수 있는 온도인 1억 K까지 달아오르지 못해, 그대로 식으며 쪼그라들어 헬륨으로 된 백색왜성이 됩니다." },
  ] },
  { id: "giant", keys: ["subgiant", "redGiant"], title: "적색거성", beats: c => [
    { view: "interior", viz: "shell", text: "중심의 수소가 바닥나면 헬륨 핵은 스스로를 지탱하지 못하고 수축하며 달아오릅니다. 그 바깥 껍질에서 수소가 다시 타기 시작합니다." },
    { view: c.planets ? "system" : "star", viz: "size", text: "껍질에서 늘어난 에너지가 바깥층을 밀어내 별은 수백 배로 부풉니다. 표면은 넓어진 만큼 식어 붉어집니다. 화면의 초록 구역은 생명이 가능한 영역이며, 이를 골디락스 존이라 합니다." },
  ] },
  { id: "flash", keys: ["heliumFlash"], title: "헬륨 섬광", beats: () => [
    { view: "interior", viz: "runaway", text: "핵이 1억 K에 이르면 헬륨이 탄소로 융합합니다. 보통 기체는 뜨거워지면 부풀어 식지만, 이 핵은 열이 아니라 빽빽한 전자의 압력이 버티고 있어 뜨거워져도 부풀지 못합니다. 식지 못한 핵에서 융합이 점점 빨라져, 몇 분 만에 온도가 폭발적으로 상승합니다." },
  ] },
  { id: "helium", keys: ["horizontalBranch", "blueLoop"], title: "헬륨 연소", beats: c => [
    { view: "interior", viz: "fuel", text: `중심에서 헬륨이 탄소와 산소로 바뀝니다. 헬륨은 수소보다 에너지를 적게 내서, 이 시기는 주계열성으로 지낸 기간의 ${c.heliumRatio}분의 1 남짓입니다.` },
    ...(c.pulsates ? [{ view: "star", viz: "pulse", text: "이 시기 별은 규칙적으로 부풀었다 줄어듭니다. 맥동 주기를 재면 진짜 밝기를 알 수 있어, 이런 별은 우주의 거리를 재는 자가 됩니다." }] : []),
  ] },
  { id: "agb", keys: ["agb"], title: "점근거성가지", beats: () => [
    { view: "star", viz: "shellDouble", text: "별의 핵은 탄소·산소로 가득 차 더는 타지 않습니다. 그 바깥 두 껍질에서 수소와 헬륨이 번갈아 타며 별은 크게 맥동합니다." },
    { view: "star", viz: "elements", text: "이 껍질에서 원자핵이 중성자를 천천히 붙잡아 바륨(56번), 납(82번) 같은 무거운 원소가 생깁니다." },
  ] },
  { id: "nebula", keys: ["planetaryNebula"], title: "행성상 성운", beats: () => [
    { view: "star", viz: "elements", text: "시간이 흘러 더 이상의 힘을 버티지 못한 바깥층이 우주로 흩어집니다. 별이 만든 탄소와 질소는 다음 세대 별과 행성, 생명의 재료가 됩니다." },
  ] },
  { id: "wd", keys: ["whiteDwarf", "heliumWhiteDwarf"], title: "백색왜성", beats: c => [
    { view: "star", viz: "size", text: c.keys.includes("heliumWhiteDwarf")
      ? "이후 별은 거의 헬륨으로만 구성된 백색왜성이 됩니다. 별 전체가 거의 지구만 한 크기로 압축되어, 한 숟가락 정도의 부피가 무려 수 톤에 달합니다."
      : "남은 핵은 지구만 한 크기에 태양 질량의 절반 이상이 압축된 덩어리입니다. 한 숟가락 정도의 부피가 무려 수 톤에 달합니다." },
    { view: "interior", viz: "balance", vizMode: "electron", text: "별의 핵융합은 끝났습니다. 전자는 한 자리에 하나씩만 들어갈 수 있어서 좁게 압축될수록 더 빠르게 움직이며 서로를 밀어냅니다. 열이 없어도 이 압력으로 별 스스로의 중력을 버틸 수 있고, 별은 수천억 년에 걸쳐 천천히 식어 갑니다." },
  ] },
  { id: "supergiant", keys: ["blueSupergiant"], title: "초거성", beats: () => [
    { view: "interior", viz: "thermo", vizMode: "reach", text: "시간이 흐름에 따라 별의 수소가 바닥나면 무거운 별은 헬륨을, 이어서 탄소를 연료로 사용합니다. 핵이 그만큼 뜨거워질 수 있을 정도로 무겁기 때문입니다." },
  ] },
  // 아주 무거운 별(에타 카리나 등): 베텔게우스처럼 붉게 부푸는 대신, 빛의 압력에 바깥층을 날려 보내며 속살을 드러낸다
  { id: "lbv", keys: ["lbv"], title: "고광도 청색 변광성", beats: c => [
    { view: "star", viz: "radPress", text: "이 별은 베텔게우스처럼 붉게 부풀지 못합니다. 별이 너무 밝아서 빛이 바깥층을 밀어내는 힘이 중력과 거의 맞먹기 때문입니다. 빛의 입자는 광자라 하는데, 광자는 질량은 없지만 운동량이 있어 물질을 밀어낼 수 있는데, 이를 복사압이라 합니다." },
    { view: "star", viz: "eddington", text: "이 별은 한계를 초과할 정도로 너무 밝아 복사압과 중력이 서로 경합을 이룹니다. 이 한계를 에딩턴 한계라 하며, 별은 불안정하게 부풀었다 줄었다 하며 밝기가 크게 출렁이는 고광도 청색 변광성이 됩니다." },
    { view: "star", viz: "eruption", text: c.id === "eta-carinae"
      ? "1843년 에타 카리나는 대분출을 일으켜 몇 년 동안 하늘에서 시리우스 다음으로 밝은 별이 되었습니다. 이때 태양 질량의 10배가 넘는 가스를 뿜어냈고, 지금 별을 감싼 아령 모양의 호문쿨루스 성운이 그 흔적입니다."
      : "이런 별은 이따금 대분출을 일으켜 한 번에 태양 질량 여러 배의 가스를 뿜어냅니다. 에타 카리나의 1843년 대분출이 대표적입니다." },
    { view: "star", viz: "balance", vizMode: "wind", cards: [{ viz: "balance", mode: "wind" }, { viz: "massLost" }], text: "이와 같은 분출이 없을 때도 빛의 압력(복사압)이 바깥층을 꾸준히 날려 보냅니다. 별은 수십만 년 만에 질량의 절반 이상을 잃습니다." },
  ] },
  { id: "wr", keys: ["wolfRayet"], title: "볼프-레이에 별", beats: () => [
    { view: "star", viz: "size", text: "오랜 시간에 걸쳐 수소 바깥층을 모두 잃은 별은 헬륨으로 된 뜨거운 속살이 드러나 볼프-레이에 별이 됩니다. 표면은 수만 K를 넘고, 초속 수천 km의 항성풍이 계속 별의 질량을 깎아 냅니다." },
    { view: "interior", viz: "onion", text: "속에서는 다른 별들과 같은 일이 벌어집니다. 별의 핵은 양파처럼 층을 이루고, 안쪽으로 갈수록 더 무거운 원소가 더 높은 온도에서 연소합니다." },
    { view: "interior", viz: "burnLadder", text: "무거운 원소일수록 내는 에너지가 적어 금방 바닥납니다. 원자번호 1번인 수소는 수백만 년 동안 연소가 가능하지만, 원자번호 14번인 규소는 한 달도 연소되지 못합니다." },
    { view: "interior", cards: [{ viz: "far", mode: "binding" }, { viz: "ironCore" }], text: "마침내 핵이 철로 가득 차면 더는 에너지를 낼 수 없습니다. 철 핵의 무게가 한계를 넘는 순간, 핵을 중력으로부터 지탱하던 힘이 무너지기 시작합니다. 이 한계를 찬드라세카르 한계라고 합니다." },
  ] },
  { id: "rsg", keys: ["redSupergiant"], title: "적색 초거성", beats: () => [
    { view: "star", viz: "size", text: "수소가 바닥난 핵은 중력을 이길 만큼의 에너지를 만들 만큼 핵융합을 할 수 없습니다. 반면 바깥층의 수소는 별의 핵보다 맹렬히 불타오르면서 거침없이 부풀어 오릅니다. 같은 에너지가 훨씬 넓어진 표면으로 나뉘어 나가니 표면은 식고, 색이 점차 붉은 색으로 변하게 됩니다." },
    { view: "interior", viz: "onion", text: "이 과정에서 별의 핵은 양파처럼 층을 이루게 됩니다. 핵 안쪽으로 갈수록 더 무거운 원소가, 더 높은 온도에서 연소하게 됩니다." },
    { view: "interior", viz: "burnLadder", text: "무거운 원소일수록 내는 에너지가 적어 금방 바닥납니다. 원자번호 1번인 수소는 천만 년 넘게 연소가 가능하지만, 원자번호 14번인 규소는 한 달도 채 못 갑니다." },
    { view: "interior", cards: [{ viz: "far", mode: "binding" }, { viz: "ironCore" }], text: "원자번호 26번인 철은 가장 안정적인 원소라서 융합해도 에너지가 나오지 않습니다. 뜨거운 철 핵의 무게가 태양의 약 1.4배를 넘는 순간, 핵을 떠받치던 압력이 무너집니다. 이 한계를 찬드라세카르 한계라고 합니다." },
  ] },
  // 남은 핵이 블랙홀이 되는 별(bh)과 수소층이 이미 벗겨진 별(stripped)은 장면과 자막이 조금 다르다
  { id: "sn", keys: ["supernova"], title: "초신성", beats: c => {
    const bh = c.remnant === "blackHole";
    const v = [bh ? "bh" : "", c.stripped ? "stripped" : ""].join(" ").trim() || undefined;
    const sn = (sceneMode, viz, text, extra = {}) => ({ view: "star", scene: "supernova", sceneMode, sceneVariant: v, viz, text, ...extra });
    return [
      sn("collapse", "collapse", "찬드라세카르 한계를 돌파한 철 핵이 스스로의 중력에 붕괴합니다. 지구만 한 핵이 0.1초도 안 되어 지름 20~30 km로 압축되고, 무너지는 속도는 빛의 4분의 1에 이릅니다."),
      sn("bounce", "shock", "원자핵들이 서로 맞닿을 만큼 압축되면 더는 줄어들지 못하게 됩니다. 뒤따라 떨어지던 바깥층이 이 단단한 핵에 부딪혀 튕겨 나가며 충격파가 발생합니다."),
      sn("neutrino", "neutrino", "이때 풀려난 에너지의 99%는 빛이 아니라 중성미자의 형태로 빠져나갑니다. 중성미자는 양성자가 전자를 삼켜 중성자가 될 때도 생기지만, 대부분은 갓 태어난 뜨거운 중성자별이 식으면서 쏟아 낸 것입니다. 물질과 거의 부딪히지 않아 별을 그대로 뚫고 나갑니다."),
      sn("revive", "revive", bh
        ? "핵은 잠시 뜨거운 중성자별이 됩니다. 핵에서 쏟아지는 중성미자 중 약 1%가 바깥층의 물질과 충돌해 에너지를 전달하고, 속도가 감소하던 충격파에 다시 에너지를 제공합니다. 별의 겉부분은 이 힘을 이기지 못해 날아갑니다."
        : "핵은 붕괴 끝에 중성자별로 남지만, 바깥층은 다릅니다. 핵에서 쏟아지는 중성미자 중 약 1%가 바깥층의 물질과 충돌해 에너지를 전달하고, 속도가 감소하던 충격파에 다시 에너지를 제공합니다. 별의 겉부분은 이 힘을 이기지 못해 날아갑니다."),
      sn("explode", "elements", c.stripped
        ? "튕겨 나간 충격파가 별을 날려 보내며 산소, 규소, 철 등을 온 우주에 뿌립니다. 이 별의 수소층은 이미 벗겨진 뒤라 이 폭발의 빛에는 수소의 흔적이 없습니다. 이러한 초신성을 Ib·Ic형 초신성이라 합니다."
        : "튕겨 나간 충격파가 별을 날려 보내며 산소, 규소, 철 등을 온 우주에 뿌립니다. 우리 몸의 산소와 칼슘도 이런 별의 폭발에서 기원했습니다."),
      sn("glow", "snLight", "이 폭발에서 빛의 형태로 나오는 에너지는 단 1%에 불과하지만, 그것만으로도 몇 주 동안 은하 하나만큼 밝게 빛납니다."),
      // 블랙홀이 되는 별: 잔광을 그대로 둔 채(sceneHold) 가운데 핵만 어두워진다
      ...(bh ? [sn("glow", "fallback", "하지만 이 별은 너무 무거워 별을 이루던 물질이 모두 날아가지 못합니다. 빠져나가지 못한 물질이 핵 위로 다시 떨어지고, 중성자별이 버틸 수 있는 한계(태양 질량의 약 2~3배)를 넘은 핵은 다시 스스로의 중력에 무너져 블랙홀이 됩니다.", { sceneVariant: `${v} fall`, sceneHold: true })] : []),
    ];
  } },
  // 초신성 → 중성자별: 폭발 뒤 남은 핵이 무엇이 됐는지 → 크기 → 버팀 → 왜 펄서로 보이는지
  { id: "ns", keys: ["neutronStar"], title: "중성자별", beats: () => [
    { view: "star", viz: "far", vizMode: "capture", text: "초신성 폭발이 걷히고 나면 한가운데에 무너진 별의 핵이 남습니다. 붕괴하는 동안 전자가 양성자 속으로 밀려 들어가 거의 모든 물질이 중성자로 바뀌었습니다. 중성자로만 이루어진 이 별을 중성자별이라 부릅니다." },
    { view: "star", viz: "size", text: "중성자별의 밀도는 엄청나서 도시 하나 크기에 무려 태양보다 무거운 질량을 가집니다. 중성자별의 각설탕 하나 부피가 수억 톤에 달하는 밀도를 가집니다." },
    { view: "star", viz: "balance", vizMode: "neutron", text: "양자역학의 파울리 배타 원리에 의하면 중성자는 한 자리에 하나의 입자만이 존재할 수 있습니다. 이는 극도로 밀집된 중성자별에서 중성자들이 더 높은 에너지를 가지게 하고, 스스로의 중력을 이겨낼 수 있게 합니다." },
    { view: "star", cards: [{ viz: "spinup" }, { viz: "lighthouse" }], text: "지구만 하던 핵이 지름 20 ~ 30 km로 줄면서, 피겨 선수가 팔을 접었을 때처럼 회전이 엄청나게 빨라지고 자기장도 수십억 배 강해집니다. 자기 극에서 뿜는 빛줄기가 회전을 따라 지구 근처를 스치는 것을 펄서라고 합니다." },
  ] },
  // 블랙홀: 중성자의 버팀이 무너짐(미시 세계) → 크기·지평선 → 빛의 휘어짐 → 찾는 법
  { id: "bh", keys: ["blackHole"], title: "블랙홀", beats: c => [
    { view: "star", scene: "neutronMicro", sceneMode: "crush", viz: "balance", vizMode: "none", text: "중성자끼리 겹칠 수 없다는 파울리 배타 원리에 기반한 압력도 버틸 수 있는 무게에 한계가 있습니다. 핵이 태양 질량의 약 3배를 넘으면 그 버팀마저 무너지고, 어떤 힘도 중력을 막지 못해 물질은 한 점을 향해 끝없이 무너져 내립니다." },
    { view: "star", viz: "size", text: `남은 핵은 태양 질량의 약 ${c.remnantMass}배. 이 질량이 지름 ${c.horizonKm} km 남짓한 공간 안으로 사라집니다. 그 경계를 사건의 지평선이라 부르며, 사건의 지평선 안쪽에서는 빛조차 빠져나올 수 없습니다.` },
    { view: "star", cards: [{ viz: "horizon" }, { viz: "clocks" }], text: "지평선에 가까울수록 빛은 크게 휘고 시간은 느리게 흐릅니다. 둘 다 아인슈타인의 일반상대성이론이 예측한 현상입니다. 빛이 휘어 뒤편의 모습이 일그러져 보이는 것을 중력렌즈 효과라 하며, 빛의 휘어짐은 1919년 일식 때 처음 확인되었습니다. 멀리서 보면 지평선으로 떨어지는 물체는 점점 느려지고 붉어지다가 끝내 보이지 않게 됩니다." },
    { view: "star", cards: [{ viz: "bhX" }, { viz: "bhGw" }], text: "블랙홀은 빛을 내지 않기 때문에 관측하기가 매우 힘듭니다. 크게 두 가지 방법이 있는데 하나는 주변 별의 가스를 삼키면서 블랙홀 주변의 원반이 수백만 도로 달아올라 X선을 내는 것을 찾거나(백조자리 X-1), 다른 블랙홀과 합쳐질 때 시공간의 떨림인 중력파를 관측하는 방법이 있습니다." },
  ] },
];


// 한 비트를 읽는 데 주는 시간(초): 짧게는 6초, 글자 수에 비례
export const beatSeconds = text => Math.max(12, 5 + text.length / 5.5);

// 이름 끝 글자의 받침에 따라 은/는 (영문·숫자로 끝나면 '는')
const topicJosa = name => {
  const c = name.trim().at(-1)?.charCodeAt(0) ?? 0;
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? "은" : "는";
};

export function buildChapters(track, preset = {}) {
  const ctx = {
    id: preset.id, mass: track.mass, name: preset.name ?? "이 별",
    josa: topicJosa(preset.name ?? "이 별"),
    massText: `${formatQuantity(track.mass)} M☉`, massRatio: formatQuantity(track.mass), msText: formatYears(track.msYears),
    sunRatio: formatQuantity(Number(Math.max(2, mainSequenceGyr(1) * 1e9 / track.msYears).toPrecision(2))), planets: !!preset.planets,
    pulsates: track.stages.some(s => s.key === "blueLoop"),
    heliumRatio: track.stages.some(s => s.key === "blueLoop") ? 10 : 100, // 태양형 별은 헬륨 연소가 주계열의 1% 남짓(약 1억 년)
    remnant: track.remnant?.stage, remnantMass: formatQuantity(track.remnant?.mass ?? 0), horizonKm: Math.round(2 * 2.95 * (track.remnant?.mass ?? 0)), stripped: track.stages.some(s => s.key === "wolfRayet"),
  };
  const life = track.deathAge || track.total;
  const chapters = [];
  for (const g of GROUPS) {
    const stages = track.stages.filter(s => g.keys.includes(s.key));
    if (!stages.length) continue;
    const start = stages[0].start;
    const last = stages.at(-1);
    let end = last.start + last.duration;
    if (last.start >= life - 1) end = last.start + Math.min(last.duration, Math.max(1e5, (life) * 0.3)); // 잔해는 앞부분만
    const beats = g.beats({ ...ctx, keys: stages.map(s => s.key) });
    chapters.push({ id: g.id, title: g.title, stageKeys: stages.map(s => s.key), start, end, beats });
  }
  return chapters.map((c, i) => ({ ...c, index: i, seconds: c.beats.reduce((a, b) => a + beatSeconds(b.text), 0) }));
}

// 나이가 속한 장(마지막 장은 직접 고를 때만)
export function chapterAt(chapters, age) {
  for (let i = chapters.length - 1; i >= 0; i--) if (!chapters[i].finale && age >= chapters[i].start) return i;
  return 0;
}
export const remnantName = track => STAGE_INFO[track.remnant.stage].name;

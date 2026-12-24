// 조각 '은하와 거대 블랙홀': 첫 은하 → 우리은하의 성장 → 우리은하 → 중심의 블랙홀 → 퀘이사 →
// 다가오는 안드로메다 → 충돌과 밀크드로메다.
// 별 트랙과 무관한 장(offTrack)이라 start = end = 0, 장면은 은하 장면(galaxy)이 맡는다.
// when(나레이션 위 문구)은 언제나 시간을 말한다. 충돌 시점처럼 측정이 아직 흔들리는 부분은 그렇다고 쓴다.
const CHAPTERS = [
  { id: "firstGalaxies", title: "첫 은하", beats: [
    { viz: "galaxy", vizMode: "halo", sceneMode: "halo", when: "빅뱅 후 약 1억~2억 년",
      text: "보이지 않는 암흑물질이 먼저 중력으로 뭉쳐 그물 구조와 둥근 덩어리를 이루었습니다. 이 덩어리를 헤일로라 합니다. 헤일로의 중력에 이끌려 모여든 기체에서 첫 별들과 작은 원시 은하가 태어났습니다." },
    { viz: "galaxy", vizMode: "assemble", sceneMode: "assemble", when: "빅뱅 후 수억 년",
      text: "작은 은하들은 서로의 중력에 이끌려 충돌하고 합쳐졌습니다. 이 과정이 수없이 반복되면서 은하는 점점 커졌고, 오늘날의 거대한 은하들이 되었습니다." },
    { viz: "galaxy", vizMode: "far", cards: [{ viz: "galaxy", mode: "settle" }, { viz: "galaxy", mode: "far" }], sceneMode: "settle", when: "빅뱅 후 수억~수십억 년",
      text: "은하로 모여든 기체는 서로 부딪히며 위아래 방향의 움직임을 잃고, 회전하는 납작한 원반이 됩니다. 이 원반의 나선팔에서 새로운 별들이 태어납니다. 제임스 웹 우주망원경은 빅뱅 후 3억 년이 채 되지 않은 시기의 은하까지 관측했습니다." },
  ] },
  { id: "mwBirth", title: "우리은하의 성장", beats: [
    { viz: "galaxy", vizMode: "gse", sceneMode: "gse", when: "약 100억 년 전",
      text: "젊은 시절의 우리은하는 가이아-엔켈라두스라 불리는 작은 은하와 충돌했습니다. 이때 찢겨 나간 가이아-엔켈라두스의 별들은 지금도 우리은하를 둘러싼 헤일로에 흩어져 있으며, 2018년 가이아 위성의 관측 자료에서 발견되었습니다." },
    { viz: "galaxy", vizMode: "thin", sceneMode: "thinDisk", when: "약 80억 년 전부터 지금까지",
      text: "충돌이 끝난 뒤 기체는 시간이 흐름에 따라 다시 가라앉아 얇은 원반을 이루었고, 태양도 이 원반에서 태어났습니다. 우리은하는 지금도 궁수자리 왜소은하와 같은 작은 이웃 은하를 조금씩 흡수하며 성장하고 있습니다." },
  ] },
  { id: "milkyWay", title: "우리은하", beats: [
    { viz: "galaxy", vizMode: "size", sceneMode: "spiral", when: "지금",
      text: "이렇게 성장한 은하가 지금의 우리은하입니다. 지름은 약 10만 광년에 달하며, 수천억 개의 별을 가지고 있습니다. 중심의 별들이 막대 모양으로 모여 있고 그 끝에서 나선팔이 뻗어 나가는데, 이러한 은하를 막대나선은하라 합니다." },
    { viz: "galaxy", vizMode: "sunOrbit", sceneMode: "sunOrbit", when: "2억 3천만 년에 한 바퀴",
      text: "태양은 은하 중심에서 약 2만 6천 광년 떨어진 나선팔인 오리온 팔에 있으며, 초속 약 230 km로 은하 중심을 공전합니다. 태양이 한 바퀴 전 이 자리를 지날 때, 지구에는 막 공룡이 나타나고 있었습니다." },
    { viz: "galaxy", vizMode: "rotation", sceneMode: "rotation", when: "1970년대의 발견",
      text: "은하의 중력이 눈에 보이는 물질에서만 나온다면, 바깥쪽 별일수록 느리게 돌아야 합니다. 하지만 베라 루빈은 바깥쪽 별도 안쪽만큼 빠르게 돈다는 것을 관측했습니다. 이는 보이지 않는 암흑물질이 별들을 붙잡고 있다는 강력한 증거입니다." },
  ] },
  { id: "sgrA", title: "중심의 블랙홀", beats: [
    { viz: "galaxy", vizMode: "sgrA", sceneMode: "core", when: "1990년대부터 30년의 관측",
      text: "은하 중심의 별들은 보이지 않는 한 천체를 빠르게 공전합니다. 별들의 궤도로 계산한 이 천체의 질량은 무려 태양의 약 400만 배입니다. 이것이 초대질량 블랙홀인 궁수자리 A*이며, 이를 밝혀낸 과학자들은 2020년 노벨 물리학상을 받았습니다." },
    { viz: "galaxy", vizMode: "eht", sceneMode: "shadow", when: "2022년",
      text: "사건의 지평선 망원경은 지구 곳곳의 전파망원경을 하나로 연결해 궁수자리 A*를 촬영했습니다. 가운데의 어두운 부분은 블랙홀의 그림자이고, 이를 둘러싼 고리는 블랙홀 주변의 빛이 강한 중력에 휘어져 만들어진 것입니다." },
    { viz: "galaxy", vizMode: "bubbles", sceneMode: "bubbles", when: "약 수백만 년 전",
      text: "은하 중심의 위아래에는 페르미 거품이라 불리는 거대한 거품 두 개가 있으며, 높이는 각각 약 2만 5천 광년에 달합니다. 지금은 활동이 약한 궁수자리 A*가 과거에 많은 물질을 삼키며 내뿜은 에너지의 흔적으로 추정됩니다." },
  ] },
  { id: "quasar", title: "퀘이사", beats: [
    { viz: "galaxy", vizMode: "quasar", sceneMode: "quasar", when: "약 100억~120억 년 전, 퀘이사의 전성기",
      text: "은하 중심의 블랙홀로 많은 기체가 떨어지면, 기체는 블랙홀 주위를 돌며 뜨거운 원반을 이룹니다. 이를 강착 원반이라 합니다. 강착 원반이 은하 전체보다 수백 배 밝게 빛나는 천체를 퀘이사라 하며, 일부는 빛에 가까운 속도의 제트를 뿜어냅니다." },
    { viz: "galaxy", vizMode: "feedback", cards: [{ viz: "galaxy", mode: "cycle" }, { viz: "galaxy", mode: "feedback" }], sceneMode: "quiet", when: "그 뒤 수천만~수억 년",
      text: "퀘이사의 강한 빛과 바람은 은하의 기체를 바깥으로 밀어냅니다. 별의 재료인 기체가 줄어들면 새로운 별이 태어나기 어려워집니다. 블랙홀과 은하는 이와 같이 서로의 성장을 조절하며 함께 자라 온 것으로 추정됩니다." },
  ] },
  { id: "collision", title: "다가오는 안드로메다", beats: [
    { viz: "galaxy", vizMode: "merge", cards: [{ viz: "galaxy", mode: "merge" }, { viz: "galaxy", mode: "odds" }], sceneMode: "approach", when: "지금",
      text: "약 250만 광년 떨어진 안드로메다은하는 초속 약 110 km로 우리은하에 다가오고 있습니다. 하지만 반드시 충돌하는 것은 아닙니다. 주변 은하들의 중력까지 고려한 2025년의 계산에 따르면, 100억 년 안에 충돌할 확률은 약 50%입니다." },
  ] },
  { id: "milkdromeda", title: "충돌과 밀크드로메다", beats: [
    { viz: "galaxy", vizMode: "stage1", cards: [{ viz: "galaxy", mode: "stage1" }, { viz: "galaxy", mode: "starGap" }], sceneMode: "firstPass", when: "수십억 년 뒤, 부딪힌다면",
      text: "두 은하가 충돌한다면 먼저 서로를 스쳐 지나가게 됩니다. 이때 서로의 중력이 바깥쪽 별들을 길게 끌어내 꼬리를 만듭니다. 별과 별 사이의 거리가 매우 멀기 때문에, 별끼리 직접 부딪히는 일은 거의 없습니다." },
    { viz: "galaxy", vizMode: "stage2", sceneMode: "secondPass", when: "첫 스침 뒤 십억 년 안팎",
      text: "서로의 중력에서 벗어나지 못한 두 은하는 다시 가까워져 충돌하고, 이 과정에서 압축된 기체에서 수많은 별이 한꺼번에 태어납니다. 이 무렵 태양은 이미 백색왜성이 되어 있을 가능성이 큽니다." },
    { viz: "galaxy", vizMode: "bhPair", sceneMode: "bhPair", when: "합쳐지는 동안 수억 년",
      text: "두 은하의 중심 블랙홀도 가운데로 가라앉아 서로를 공전하게 됩니다. 두 블랙홀은 시공간의 떨림인 중력파를 내보내며 에너지를 잃고, 점점 가까워지다가 마침내 하나의 더 큰 블랙홀로 합쳐집니다." },
    { viz: "galaxy", vizMode: "milkdromeda", sceneMode: "milkdromeda", when: "첫 스침에서 수십억 년 뒤",
      text: "충돌이 끝나면 나선팔은 모두 사라지고, 별들이 둥글게 모인 거대한 은하가 남습니다. 이러한 은하를 타원은하라 합니다. 우리은하(Milky Way)와 안드로메다(Andromeda)의 이름을 합쳐, 이 은하를 밀크드로메다라고 부릅니다." },
  ] },
];

export function buildGalaxies() {
  return CHAPTERS.map(c => ({
    id: c.id, title: c.title, stageKeys: ["main"], start: 0, end: 0, offTrack: true,
    beats: c.beats.map(b => ({ view: "star", ...b })),
  }));
}

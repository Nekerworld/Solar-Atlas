// 조각 '별의 잔해': 별이 다 타고 남기는 것들. 백색왜성 → 중성자별·펄서 → 마그네타 → 블랙홀 → 잔해끼리의 충돌.
// 별 트랙과 무관한 장(offTrack)이라 start = end = 0, 장면은 잔해 장면(remnant)이 맡는다.
// 수치는 대표값이다(백색왜성·중성자별의 질량·크기는 개체마다 다르다).
const CHAPTERS = [
  { id: "whiteDwarf", title: "백색왜성", beats: [
    { viz: "remnant", vizMode: "size", sceneMode: "whiteDwarf", when: "태양 같은 별의 끝",
      text: "태양 같은 별은 바깥층을 부드럽게 벗어 던지고 뜨거운 핵만 남깁니다.\n태양만큼의 질량이 지구만 한 크기에 눌려 담긴 백색왜성입니다." },
    { viz: "remnant", vizMode: "limit", sceneMode: "whiteDwarf", when: "수조 년에 걸쳐",
      text: "더 이상 타지 않으니 남은 열로만 빛나며 아주 천천히 식어 갑니다.\n다만 태양의 1.4배(찬드라세카르 한계)를 넘으면 전자의 힘으로는 버티지 못합니다." },
  ] },
  { id: "neutron", title: "중성자별", beats: [
    { viz: "remnant", vizMode: "density", sceneMode: "neutron", when: "초신성 직후",
      text: "무거운 별의 핵이 무너지면 전자와 양성자가 짓눌려 중성자가 됩니다.\n태양보다 무거운 것이 지름 20 km 남짓한 공에 담긴 중성자별입니다." },
    { viz: "remnant", vizMode: "spin", sceneMode: "pulsar", when: "태어난 뒤 수백만 년",
      text: "줄어들면서 회전은 엄청나게 빨라집니다. 자기 축을 따라 뿜는 빛줄기가 등대처럼 지구를 스치면,\n우리는 규칙적으로 깜빡이는 펄서를 봅니다." },
  ] },
  { id: "magnetar", title: "마그네타", beats: [
    { viz: "remnant", vizMode: "field", sceneMode: "magnetar", when: "태어난 뒤 수천~수만 년",
      text: "어떤 중성자별은 자기장이 지구의 천조 배에 이릅니다.\n그 힘에 표면이 갈라지면, 순간 감마선 폭발이 은하를 가로질러 지구까지 닿기도 합니다." },
  ] },
  { id: "blackhole", title: "블랙홀", beats: [
    { viz: "remnant", vizMode: "horizon", sceneMode: "blackhole", when: "아주 무거운 별의 끝",
      text: "중성자조차 버티지 못하면 핵은 끝없이 무너져 블랙홀이 됩니다.\n사건의 지평선 안쪽에서는 빛도 빠져나오지 못합니다." },
    { viz: "remnant", vizMode: "horizon", sceneMode: "accretion", when: "짝별이 있다면",
      text: "블랙홀 자체는 보이지 않지만, 끌려 들어가는 기체가 원반을 이루며 수백만 도로 달아올라 엑스선으로 빛납니다.\n우리는 그 빛으로 블랙홀을 찾습니다." },
  ] },
  { id: "merger", title: "잔해의 충돌", beats: [
    { viz: "remnant", vizMode: "waves", sceneMode: "inspiral", when: "수억 년의 나선 끝에",
      text: "짝을 이룬 두 잔해는 중력파로 에너지를 잃으며 점점 가까워집니다.\n2015년, 인류는 두 블랙홀이 합쳐질 때의 시공간 떨림을 처음 잡았습니다." },
    { viz: "remnant", vizMode: "gold", sceneMode: "kilonova", when: "충돌의 순간",
      text: "두 중성자별이 부딪치면 킬로노바가 터지며 금·백금 같은 무거운 원소가 쏟아져 나옵니다.\n반지 속의 금도 이런 충돌에서 왔을 것입니다." },
  ] },
];

export function buildRemnants() {
  return CHAPTERS.map(c => ({
    id: c.id, title: c.title, stageKeys: ["remnant"], start: 0, end: 0, offTrack: true,
    beats: c.beats.map(b => ({ view: "star", ...b })),
  }));
}

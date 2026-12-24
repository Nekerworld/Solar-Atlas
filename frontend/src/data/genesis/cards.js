// 시각화 카드 고르기: 자막 하나(비트·쌍성 단계)에 카드가 여럿이면 시간 순서대로 하나씩만 보여 준다.
//   cards: [{ viz, mode, at }]  at = 그 카드가 시작하는 지점(자막 진행 0–1). 적지 않으면 똑같이 나눈다.
export const beatCards = beat => beat?.cards ?? (beat?.viz ? [{ viz: beat.viz, mode: beat.vizMode ?? "" }] : []);

// t(0–1)에 보일 카드 하나. p는 그 카드 안에서의 진행(0–1)이라, 카드 그림은 재생·일시정지·되감기를 그대로 따른다
export function cardAt(cards, t) {
  if (!cards.length) return null;
  const at = i => (i <= 0 ? 0 : i >= cards.length ? 1 : cards[i].at ?? i / cards.length);
  let i = 0;
  while (i + 1 < cards.length && t >= at(i + 1)) i++;
  const p = Math.min(1, Math.max(0, (t - at(i)) / (at(i + 1) - at(i))));
  return { viz: cards[i].viz, mode: cards[i].mode ?? "", index: i, p };
}

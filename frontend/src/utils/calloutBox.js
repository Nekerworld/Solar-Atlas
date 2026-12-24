const INSET = 12;
const GAP = 32;
const CARD = 286;

export const clampToViewport = (value, available) => Math.max(INSET, Math.min(available - INSET, value));

// 카드가 천체를 가리지 않게 원반 바깥에 놓는다. 어느 쪽에도 자리가 없으면 가운데 점 곁에 놓는다.
export function calloutBox({ x, y, width, height, radius = 0 }, pinned = null) {
  const cardWidth = Math.min(CARD, width - 2 * INSET);
  const place = gap => {
    if (x + gap + cardWidth < width - INSET) return x + gap;
    return x - cardWidth - gap >= INSET ? x - cardWidth - gap : null;
  };
  const beside = place(Math.max(GAP, radius + 24)) ?? place(GAP) ?? x - cardWidth - GAP;
  const left = clampToViewport(pinned?.left ?? beside, width - cardWidth);
  const top = pinned ? clampToViewport(pinned.top, height - pinned.height)
    : Math.max(INSET, Math.min(y + 20, height - 192));
  const lineX = x < left + cardWidth / 2 ? left : left + cardWidth, lineY = top + 23;
  // 선은 원반 가장자리에서 시작한다. 카드가 원반 안에 있으면 가운데에서 시작한다
  const reach = Math.hypot(lineX - x, lineY - y);
  const edge = radius < reach - 8 ? radius / reach : 0;
  return { left, top, width: cardWidth, lineX, lineY, dotX: x + (lineX - x) * edge, dotY: y + (lineY - y) * edge };
}

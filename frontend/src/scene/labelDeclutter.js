// 유니버스 이름표가 서로 겹치면 중요한 것만 남긴다. 숨긴 이름표는 가까이 가서 자리가 나면 다시 서서히 나타난다.
const GAP = 4;
const RANK = { star: 5, planet: 4, dwarf: 3, region: 2 };

/** 겹칠 때 남길 순서: 선택한 천체, 별, 행성, 왜소행성, 주요 위성, 그 밖. 지금 보이는 쪽을 조금 우대해 깜박임을 막는다. */
export function labelRank(body, selected, blocked) {
  if (selected) return 100;
  const category = body.isMajorMoon ? 2.5 : RANK[body.category] ?? 1;
  return category + (blocked ? 0 : .4);
}

/**
 * 순위가 높은 것부터 자리를 잡고, 이미 잡은 자리와 겹치는 이름표의 id를 돌려준다.
 * @param {{id: *, x: number, y: number, halfWidth: number, halfHeight: number, rank: number, distance: number}[]} items
 */
export function overlappingLabels(items) {
  const placed = [];
  const blocked = new Set();
  for (const item of [...items].sort((a, b) => b.rank - a.rank || a.distance - b.distance)) {
    const hit = placed.some(other =>
      Math.abs(item.x - other.x) < item.halfWidth + other.halfWidth + GAP &&
      Math.abs(item.y - other.y) < item.halfHeight + other.halfHeight + GAP);
    if (hit) blocked.add(item.id);
    else placed.push(item);
  }
  return blocked;
}

function collect(node, items, camera, width, height, focused) {
  if (node.root && !node.root.visible) return;
  if (node.labelWanted) {
    const point = node.labelPoint.project(camera); // 다음 프레임에 새 좌표로 덮이므로 그대로 투영한다
    if (Math.abs(point.x) <= 1.15 && Math.abs(point.y) <= 1.15 && point.z <= 1) {
      // 크기는 처음 보일 때 한 번만 잰다(이름은 바뀌지 않는다)
      if (!node.labelSize && node.labelText.offsetWidth) {
        node.labelSize = { halfWidth: node.labelText.offsetWidth / 2, halfHeight: node.labelText.offsetHeight / 2 };
      }
      const size = node.labelSize ?? { halfWidth: node.labelText.textContent.length * 7 + 8, halfHeight: 14 };
      items.push({
        id: node, x: point.x * width / 2, y: point.y * height / 2, ...size, distance: point.z,
        rank: labelRank(node.data, node.data.name === focused, node.labelBlocked),
      });
    } else node.labelBlocked = false;
  }
  if (node.children) for (const child of node.children) collect(child, items, camera, width, height, focused);
}

/** 천체 트리를 훑어 겹치는 이름표에 labelBlocked를 표시한다. 매 프레임이 아니라 0.12초마다 부른다. */
export function declutterLabels(root, camera, width, height, focused) {
  const items = [];
  collect(root, items, camera, width, height, focused);
  const blocked = overlappingLabels(items);
  for (const { id } of items) id.labelBlocked = blocked.has(id);
}

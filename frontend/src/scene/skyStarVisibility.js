// 지상 천구의 별 표시 토글: '별' 분류 전체 숨김과 별 하나 숨김.
// 엔진은 별을 'Stars' 묶음 아래에 그린다.
//   Catalogue(Hipparcos 타일 Points) · Gaia DR3(어두운 별 타일) · LabelsLOD(별 이름표 Points) · Asterisms(별자리선) · SunStarPoint
// 분류 전체: 별 점·이름표의 재질을 숨긴다(별자리선과 태양은 그대로). 엔진은 object.visible을 설정에 쓰므로 재질 쪽을 쓴다.
// 별 하나: 그 방향(적경·적위)에 가장 가까운 밝은 별의 밝기(lumens)와 그 이름표의 밝기·크기를 0으로 둔다.

/** 같은 별로 보는 최대 각(도). 카탈로그 좌표와 목록 좌표의 반올림 차이만 받는다 */
export const STAR_MATCH_DEGREES = 0.2;
const MATCH_COSINE = Math.cos((STAR_MATCH_DEGREES * Math.PI) / 180);

const STAR_POINT_GROUPS = ["Catalogue", "Gaia DR3"];
const STAR_LABEL_GROUP = "LabelsLOD";

/**
 * 방향 목록 각각에 대해 점 목록에서 가장 밝은 짝을 찾는다.
 *
 * @param {number[][]} directions 단위 벡터 [x, y, z]
 * @param {(visit: (x: number, y: number, z: number, weight: number, index: number) => void) => void} each 점을 하나씩 넘긴다
 * @returns {(number|null)[]} 방향마다 고른 점의 index(없으면 null)
 */
export function matchDirections(directions, each) {
  const best = directions.map(() => ({ index: null, weight: -Infinity }));
  if (!directions.length) return [];
  each((x, y, z, weight, index) => {
    const length = Math.hypot(x, y, z);
    if (!(length > 0)) return;
    for (let k = 0; k < directions.length; k++) {
      const d = directions[k];
      if ((d[0] * x + d[1] * y + d[2] * z) / length < MATCH_COSINE) continue;
      if (weight > best[k].weight) best[k] = { index, weight };
    }
  });
  return best.map((entry) => entry.index);
}

export function createStarVisibility() {
  /** 바꾼 값: attribute → (index → 원래 값) */
  let changed = new Map();
  let key = "";
  /** '별' 분류를 끄며 숨긴 재질(다시 켤 때 이것만 되살린다) */
  const hiddenMaterials = new Set();

  function restore() {
    for (const [attribute, values] of changed) {
      for (const [index, value] of values) attribute.array[index] = value;
      attribute.needsUpdate = true;
    }
    changed = new Map();
  }
  function zero(attribute, index) {
    if (!attribute) return;
    if (!changed.has(attribute)) changed.set(attribute, new Map());
    const values = changed.get(attribute);
    if (!values.has(index)) values.set(index, attribute.array[index]);
    attribute.array[index] = 0;
    attribute.needsUpdate = true;
  }

  function pointsUnder(stars, names) {
    const list = [];
    for (const name of names) {
      stars.getObjectByName?.(name)?.traverse?.((child) => { if (child.isPoints && child.geometry) list.push(child); });
    }
    return list;
  }

  function hideOne(points, labels, directions) {
    // 별 점: 위치(position + positionLow) 방향, 밝기 lumens
    const pointRefs = [];
    const pointMatches = matchDirections(directions, (visit) => {
      for (const object of points) {
        const { position, positionLow, lumens } = object.geometry.attributes;
        if (!position || !lumens) continue;
        const ref = pointRefs.push(object) - 1;
        const high = position.array, low = positionLow?.array;
        for (let i = 0; i < position.count; i++) {
          visit(high[3 * i] + (low ? low[3 * i] : 0), high[3 * i + 1] + (low ? low[3 * i + 1] : 0),
            high[3 * i + 2] + (low ? low[3 * i + 2] : 0), lumens.array[i], [ref, i]);
        }
      }
    });
    for (const match of pointMatches) {
      if (match) zero(pointRefs[match[0]].geometry.attributes.lumens, match[1]);
    }
    // 이름표: labelTargets[i].star의 위치 방향
    const labelMatches = matchDirections(directions, (visit) => {
      labels.forEach((object, ref) => {
        (object.userData?.labelTargets ?? []).forEach((target, i) => {
          const star = target?.star;
          if (star) visit(star.x ?? 0, star.y ?? 0, star.z ?? 0, star.lumens ?? 0, [ref, i]);
        });
      });
    });
    for (const match of labelMatches) {
      if (!match) continue;
      const attributes = labels[match[0]].geometry.attributes;
      zero(attributes.brightness, match[1]);
      zero(attributes.scale, match[1]);
    }
  }

  return {
    /**
     * @param {{root: object|null, hideAll: boolean, stars: {id: string, direction: number[]}[]}} options
     *   stars: 하나씩 숨길 별(장면 좌표 방향)
     */
    update({ root, hideAll, stars }) {
      const group = root?.getObjectByName?.("Stars");
      if (!group) return;
      const points = pointsUnder(group, STAR_POINT_GROUPS);
      const labels = pointsUnder(group, [STAR_LABEL_GROUP]);
      if (hideAll) {
        for (const object of [...points, ...labels]) {
          if (object.material?.visible) { object.material.visible = false; hiddenMaterials.add(object.material); }
        }
      } else if (hiddenMaterials.size) {
        for (const material of hiddenMaterials) material.visible = true;
        hiddenMaterials.clear();
      }
      // 타일이 더 내려오거나 숨길 별이 바뀌면 다시 찾는다
      const next = `${stars.map((star) => star.id).sort().join("|")}#${points.map((object) => object.geometry.uuid).join(",")}`
        + `#${labels.map((object) => object.geometry.uuid).join(",")}`;
      if (next === key) return;
      key = next;
      restore();
      if (stars.length) hideOne(points, labels, stars.map((star) => star.direction));
    },
    dispose() {
      for (const material of hiddenMaterials) material.visible = true;
      hiddenMaterials.clear();
      restore();
      key = "";
    },
  };
}

import { Vector3 } from "three";

// glTF UV 규약(flipY = false): (0,0)=좌상단(TL), (1,0)=우상단(TR), (1,1)=우하단(BR), (0,1)=좌하단(BL).
const UV_TARGETS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

/**
 * 스크린 메시 지오메트리의 UV 네 모서리에 가장 가까운 로컬 3D 좌표를 추출하고,
 * 베젤 테두리 안쪽으로 inset만큼 들인 [TL, TR, BR, BL] 좌표를 반환한다.
 */
export function extractUvCorners(geometry, inset = 0.015) {
  const pos = geometry?.attributes?.position;
  const uv = geometry?.attributes?.uv;
  if (!pos || !uv || pos.count < 4 || uv.count < 4) return null;

  const picked = [null, null, null, null];
  const bestDist = [Infinity, Infinity, Infinity, Infinity];
  const count = Math.min(pos.count, uv.count);

  for (let i = 0; i < count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    for (let c = 0; c < 4; c++) {
      const du = u - UV_TARGETS[c][0];
      const dv = v - UV_TARGETS[c][1];
      const dist = du * du + dv * dv;
      if (dist < bestDist[c]) {
        bestDist[c] = dist;
        picked[c] = new Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      }
    }
  }

  if (picked.some((pt) => !pt)) return null;
  if (inset <= 0) return picked;

  const [tl, tr, br, bl] = picked;
  const bilerp = (u, v) => new Vector3()
    .addScaledVector(tl, (1 - u) * (1 - v))
    .addScaledVector(tr, u * (1 - v))
    .addScaledVector(br, u * v)
    .addScaledVector(bl, (1 - u) * v);

  return [
    bilerp(inset, inset),
    bilerp(1 - inset, inset),
    bilerp(1 - inset, 1 - inset),
    bilerp(inset, 1 - inset),
  ];
}

/**
 * 논리 패널 크기 (w, h)의 네 모서리 (0,0),(w,0),(w,h),(0,h)를
 * 화면 픽셀 좌표 [TL, TR, BR, BL] 사각형으로 투영하는 CSS matrix3d() 문자열을 계산한다.
 * 뒷면이거나 퇴화된 사각형이면 null을 반환한다.
 */
export function computeQuadMatrix3d(w, h, corners) {
  if (!w || !h || !corners || corners.length !== 4) return null;
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corners;
  if (![x0, y0, x1, y1, x2, y2, x3, y3].every(Number.isFinite)) return null;

  // 앞면(화면 기준 시계방향, y 아래 방향 양수) 판정: 외적 <= 1이면 뒷면/너무 작음
  if ((x1 - x0) * (y3 - y0) - (y1 - y0) * (x3 - x0) <= 1) return null;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-6) return null;

  const g = (sx * dy2 - dx2 * sy) / det;
  const hh = (dx1 * sy - sx * dy1) / det;
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + hh * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + hh * y3;
  const f = y0;
  const invW = 1 / w;
  const invH = 1 / h;

  return `matrix3d(${(a * invW).toFixed(10)},${(d * invW).toFixed(10)},0,${(g * invW).toFixed(10)},${(b * invH).toFixed(10)},${(e * invH).toFixed(10)},0,${(hh * invH).toFixed(10)},0,0,1,0,${c.toFixed(4)},${f.toFixed(4)},0,1)`;
}

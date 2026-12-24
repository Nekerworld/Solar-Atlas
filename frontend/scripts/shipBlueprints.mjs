// 아틀라스 5호 삼면도(위·옆·앞·뒤) 생성기: shipDesigns.js의 부품을 정투영해 SVG와 다각형 JSON을 만든다.
// 실행: node scripts/shipBlueprints.mjs  → ../design/ships/
// PNG(블렌더 배경용)는 같은 폴더의 render_png.py가 JSON으로 그린다.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NAV_COLORS, SHIPS, expandParts } from "../src/scene/odyssey/shipDesigns.js";

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "../../design/ships");
mkdirSync(out, { recursive: true });

const D = Math.PI / 180;
// three.js Euler "XYZ"와 같은 순서: v' = Rx · Ry · Rz · v
function rotate([x, y, z], [rx = 0, ry = 0, rz = 0] = []) {
  let c = Math.cos(rz * D), s = Math.sin(rz * D);
  [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(ry * D); s = Math.sin(ry * D);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(rx * D); s = Math.sin(rx * D);
  [y, z] = [y * c - z * s, y * s + z * c];
  return [x, y, z];
}

// 부품 → 표면 위 점들(로컬) → 회전·이동
function partPoints(part) {
  const pts = [];
  if (part.type === "box") {
    const [w, h, l] = part.s;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) pts.push([sx * w / 2, sy * h / 2, sz * l / 2]);
  } else if (part.type === "sphere") {
    const [a, b, c] = part.s;
    for (let i = 0; i <= 12; i++) for (let j = 0; j < 24; j++) {
      const t = (i / 12) * Math.PI, f = (j / 24) * 2 * Math.PI;
      pts.push([a * Math.sin(t) * Math.cos(f), b * Math.cos(t), c * Math.sin(t) * Math.sin(f)]);
    }
  } else {
    const r1 = part.r, r2 = part.r2 ?? part.r, half = part.l / 2;
    for (let j = 0; j < 32; j++) {
      const f = (j / 32) * 2 * Math.PI, ca = Math.cos(f), sa = Math.sin(f);
      // 축 방향 +쪽은 r, -쪽은 r2
      for (const [t, rad] of [[half, r1], [-half, r2]]) {
        if (part.axis === "z") pts.push([rad * ca, rad * sa, t]);
        else if (part.axis === "y") pts.push([rad * ca, t, rad * sa]);
        else pts.push([t, rad * ca, rad * sa]);
      }
    }
  }
  return pts.map((point) => rotate(point, part.rot)).map(([x, y, z]) => [x + part.p[0], y + part.p[1], z + part.p[2]]);
}

function hull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop(); lower.push(p); }
  for (const p of pts.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop(); upper.push(p); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// 화면 좌표(오른쪽 +, 아래 +)와 깊이(클수록 앞) — 위 보기는 기수가 위, 옆 보기는 기수가 왼쪽
const VIEWS = {
  top: { label: "TOP", map: ([x, y, z]) => [x, z, y] },
  side: { label: "SIDE (right)", map: ([x, y, z]) => [z, -y, x] },
  front: { label: "FRONT", map: ([x, y, z]) => [-x, -y, -z] },
  rear: { label: "REAR", map: ([x, y, z]) => [x, -y, z] },
};

const hex = (value) => `#${value.toString(16).padStart(6, "0")}`;
const shade = (value, k) => hex([16, 8, 0].reduce((acc, shift) => acc | (Math.min(255, Math.round(((value >> shift) & 255) * k)) << shift), 0));

const PX = 40; // SVG: 1 m = 40 px
for (const ship of SHIPS) {
  const parts = expandParts(ship);
  const colorOf = (m) => ship.palette[m] ?? NAV_COLORS[m] ?? 0xffffff;
  const views = {};
  for (const [key, view] of Object.entries(VIEWS)) {
    const polys = parts.map((part) => {
      const projected = partPoints(part).map(view.map);
      const depth = projected.reduce((sum, p) => sum + p[2], 0) / projected.length;
      const color = colorOf(part.m);
      return { depth, fill: hex(color), stroke: shade(color, part.m === "glow" ? 1.2 : 0.55), points: hull(projected.map(([sx, sy]) => [sx, sy])) };
    }).sort((a, b) => a.depth - b.depth);
    const all = polys.flatMap((poly) => poly.points);
    const bounds = { minX: Math.min(...all.map((p) => p[0])), maxX: Math.max(...all.map((p) => p[0])), minY: Math.min(...all.map((p) => p[1])), maxY: Math.max(...all.map((p) => p[1])) };
    views[key] = { label: view.label, polys, bounds };
  }

  // 전체 치수
  const dims = {
    length: views.top.bounds.maxY - views.top.bounds.minY,
    width: views.top.bounds.maxX - views.top.bounds.minX,
    height: views.side.bounds.maxY - views.side.bounds.minY,
  };

  // 한 장짜리 SVG 시트: 위(왼쪽 위), 옆(오른쪽 위), 앞·뒤(아래)
  const pad = 1.5;
  const panel = (key) => {
    const { bounds } = views[key];
    return { w: bounds.maxX - bounds.minX + pad * 2, h: bounds.maxY - bounds.minY + pad * 2 };
  };
  const top = panel("top"), side = panel("side"), front = panel("front"), rear = panel("rear");
  const sheetW = Math.max(top.w + side.w, front.w + rear.w) * PX;
  const row1 = Math.max(top.h, side.h) * PX, row2 = Math.max(front.h, rear.h) * PX;
  const head = 70;
  const placement = { top: [0, head], side: [top.w * PX, head], front: [0, head + row1], rear: [front.w * PX, head + row1] };
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(sheetW)}" height="${Math.ceil(head + row1 + row2)}" font-family="sans-serif">`;
  svg += `<rect width="100%" height="100%" fill="#14181d"/>`;
  svg += `<text x="20" y="34" fill="#e8ecef" font-size="22">ATLAS V · ${ship.id.toUpperCase()} (${ship.name} · ${ship.role})</text>`;
  svg += `<text x="20" y="58" fill="#8b96a1" font-size="14">L ${dims.length.toFixed(1)} m · W ${dims.width.toFixed(1)} m · H ${dims.height.toFixed(1)} m · grid 1 m · +X right, +Y up, -Z forward</text>`;
  for (const [key, [ox, oy]] of Object.entries(placement)) {
    const { bounds, polys, label } = views[key];
    const size = panel(key);
    const toPx = ([sx, sy]) => [ox + (sx - bounds.minX + pad) * PX, oy + (sy - bounds.minY + pad) * PX];
    svg += `<g>`;
    svg += `<rect x="${ox + 4}" y="${oy + 4}" width="${size.w * PX - 8}" height="${size.h * PX - 8}" fill="#1b2026" stroke="#2c343c"/>`;
    // 1 m 격자: 원점(0)이 격자선 위에 오도록
    for (let g = Math.ceil(bounds.minX - pad); g <= bounds.maxX + pad; g++) {
      const [x] = toPx([g, 0]);
      svg += `<line x1="${x}" y1="${oy + 4}" x2="${x}" y2="${oy + size.h * PX - 4}" stroke="${g === 0 ? "#3e4a56" : "#232a31"}" stroke-width="1"/>`;
    }
    for (let g = Math.ceil(bounds.minY - pad); g <= bounds.maxY + pad; g++) {
      const [, y] = toPx([0, g]);
      svg += `<line x1="${ox + 4}" y1="${y}" x2="${ox + size.w * PX - 4}" y2="${y}" stroke="${g === 0 ? "#3e4a56" : "#232a31"}" stroke-width="1"/>`;
    }
    for (const poly of polys) {
      svg += `<polygon points="${poly.points.map(toPx).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="${poly.fill}" stroke="${poly.stroke}" stroke-width="1.2" stroke-linejoin="round"/>`;
    }
    svg += `<text x="${ox + 14}" y="${oy + 26}" fill="#c9d1d9" font-size="14">${label}</text></g>`;
  }
  svg += `</svg>`;
  writeFileSync(resolve(out, `${ship.id}-blueprint.svg`), svg);
  writeFileSync(resolve(out, `${ship.id}-views.json`), JSON.stringify({ id: ship.id, name: ship.name, dims, views }));
  console.log(`${ship.id}: L ${dims.length.toFixed(1)} W ${dims.width.toFixed(1)} H ${dims.height.toFixed(1)} m`);
}

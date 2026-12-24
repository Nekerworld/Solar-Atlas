import art from "../../sky/constellationArt.json";
import data from "./constellationStars.json";
import { starColor } from "./codexFigure";

const rows = new Map(data.stars.map(row => [row[0], row]));
const RAD = Math.PI / 180;

/** 별자리 삽화 위에 놓을 별(0~1 좌표). 삽화에 표시된 기준별 세 개로 하늘 좌표를 그림 좌표에 맞춘다. 못 맞추면 빈 목록 */
export function constellationStarsOnArt(name) {
  const { size, anchors } = art[name] ?? {};
  const fixed = (anchors ?? []).map(([x, y, hip]) => ({ x: x / size, y: y / size, row: rows.get(hip) }));
  if (fixed.length !== 3 || fixed.some(({ row }) => !row)) return [];
  const members = data.stars.filter(row => row[6]?.includes(name));
  const vector = ([, ra, dec]) => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
  const mean = fixed.map(({ row }) => vector(row)).reduce((sum, v) => sum.map((value, i) => value + v[i]));
  const ra0 = Math.atan2(mean[1], mean[0]), dec0 = Math.atan2(mean[2], Math.hypot(mean[0], mean[1]));
  // 기준별 가운데에서 하늘을 평면에 편다(그노몬 도법)
  const project = ([, ra, dec]) => {
    const d = dec * RAD, a = ra * RAD - ra0;
    const c = Math.sin(dec0) * Math.sin(d) + Math.cos(dec0) * Math.cos(d) * Math.cos(a);
    return c > .2 ? [Math.cos(d) * Math.sin(a) / c, (Math.cos(dec0) * Math.sin(d) - Math.sin(dec0) * Math.cos(d) * Math.cos(a)) / c] : null;
  };
  const [p, q, r] = fixed.map(({ row }) => project(row));
  const det = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
  if (Math.abs(det) < 1e-9) return [];
  return members.flatMap(row => {
    const point = project(row);
    if (!point) return [];
    const u = ((point[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (point[1] - p[1])) / det;
    const v = ((q[0] - p[0]) * (point[1] - p[1]) - (point[0] - p[0]) * (q[1] - p[1])) / det;
    const x = fixed[0].x + u * (fixed[1].x - fixed[0].x) + v * (fixed[2].x - fixed[0].x);
    const y = fixed[0].y + u * (fixed[1].y - fixed[0].y) + v * (fixed[2].y - fixed[0].y);
    return x > 0 && x < 1 && y > 0 && y < 1 ? [{ hip: row[0], x, y, color: starColor({ spectralType: row[4] }) }] : [];
  });
}

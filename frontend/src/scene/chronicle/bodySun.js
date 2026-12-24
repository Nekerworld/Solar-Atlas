// 착륙지의 낮밤: 천체 고정 좌표(경도·위도)에서 본 태양 방향. 자전축과 자전각은 IAU 값이다
const D = Math.PI / 180;
const OBLIQUITY = 23.4393 * D;
const SPIN = {
  Mars: { ra: 317.68143, dec: 52.8865, w0: 176.63, rate: 350.89198226 },
  Venus: { ra: 272.76, dec: 67.16, w0: 160.2, rate: -1.4813688 },
};

/** @param toSun 천체에서 태양으로 향하는 황도 좌표 벡터 @returns 천체 고정 좌표의 단위 벡터(x = 경도 0°, z = 북극). 모르는 천체면 null */
export function bodyFixedSun(body, toSun, jd) {
  const spin = SPIN[body];
  if (!spin) return null;
  const length = Math.hypot(...toSun);
  const [x, ye, ze] = toSun.map(value => value / length);
  const y = ye * Math.cos(OBLIQUITY) - ze * Math.sin(OBLIQUITY);
  const z = ye * Math.sin(OBLIQUITY) + ze * Math.cos(OBLIQUITY);
  const node = (spin.ra + 90) * D;
  const tilt = (90 - spin.dec) * D;
  const w = ((spin.w0 + spin.rate * (jd - 2451545)) % 360) * D;
  const a = x * Math.cos(node) + y * Math.sin(node);
  const b = -x * Math.sin(node) + y * Math.cos(node);
  const c = b * Math.cos(tilt) + z * Math.sin(tilt);
  return [a * Math.cos(w) + c * Math.sin(w), -a * Math.sin(w) + c * Math.cos(w), -b * Math.sin(tilt) + z * Math.cos(tilt)];
}

/** 태양 고도(°) */
export function sunElevation(body, site, toSun, jd) {
  const [x, y, z] = bodyFixedSun(body, toSun, jd);
  const [lat, lon] = site.map(value => value * D);
  return Math.asin(x * Math.cos(lat) * Math.cos(lon) + y * Math.cos(lat) * Math.sin(lon) + z * Math.sin(lat)) / D;
}

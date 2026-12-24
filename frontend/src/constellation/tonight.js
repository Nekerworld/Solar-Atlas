// 오늘 밤 하늘: 사용자의 위치(없으면 서울)와 지금 시각으로 행성·달이 언제 어디에 보이는지 계산한다.
// 추천 피드(visible)와 피드 맨 위 '오늘 밤 하늘' 카드가 쓴다.
const SEOUL = { latitude: 37.5665, longitude: 126.978, label: "서울" };
const TARGETS = [
  ["Moon", "sol:Moon", "달"], ["Mercury", "sol:Mercury", "수성"], ["Venus", "sol:Venus", "금성"], ["Mars", "sol:Mars", "화성"],
  ["Jupiter", "sol:Jupiter", "목성"], ["Saturn", "sol:Saturn", "토성"], ["Uranus", "sol:Uranus", "천왕성"], ["Neptune", "sol:Neptune", "해왕성"],
];
const COMPASS = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];
export const compass = azimuth => COMPASS[Math.round(azimuth / 45) % 8];

export function position() {
  return new Promise(resolve => {
    if (!navigator.geolocation) { resolve(SEOUL); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude, label: "내 위치" }),
      () => resolve(SEOUL), { timeout: 5000, maximumAge: 3600_000 });
  });
}

let cached;
/** { place, moonPhase, bodies: [{ id, name, time, azimuth, altitude, magnitude }] } — 밝은 순 */
export function tonightSky({ askLocation = false } = {}) {
  cached ??= (async () => {
    const A = await import("astronomy-engine");
    const place = askLocation ? await position() : SEOUL;
    const observer = new A.Observer(place.latitude, place.longitude, 0);
    const now = new Date();
    // 지금부터 12시간 동안 30분 간격으로, 해가 진(고도 -12° 아래) 때 가장 높이 뜬 순간을 고른다
    const times = Array.from({ length: 25 }, (_, i) => new Date(now.getTime() + i * 1800_000));
    const dark = times.filter(time => {
      const sun = A.Equator("Sun", time, observer, true, true);
      return A.Horizon(time, observer, sun.ra, sun.dec, "normal").altitude < -12;
    });
    const bodies = [];
    for (const [body, id, name] of TARGETS) {
      let best = null;
      for (const time of dark) {
        const eq = A.Equator(body, time, observer, true, true);
        const horizon = A.Horizon(time, observer, eq.ra, eq.dec, "normal");
        if (horizon.altitude > 10 && (!best || horizon.altitude > best.altitude)) best = { time, azimuth: horizon.azimuth, altitude: horizon.altitude };
      }
      if (!best) continue;
      const magnitude = A.Illumination(body, best.time).mag;
      if (magnitude > 6.5) continue;
      bodies.push({ id, name, ...best, magnitude });
    }
    bodies.sort((a, b) => a.magnitude - b.magnitude);
    const phase = A.MoonPhase(now);
    return { place, bodies, moonPhase: phase, moonLit: A.Illumination("Moon", now).phase_fraction };
  })().catch(() => ({ place: SEOUL, bodies: [], moonPhase: null, moonLit: null }));
  return cached;
}

export function moonPhaseName(phase) {
  if (phase == null) return "";
  const names = ["삭", "초승달", "상현달", "차가는 달", "보름달", "기우는 달", "하현달", "그믐달"];
  return names[Math.round(phase / 45) % 8];
}

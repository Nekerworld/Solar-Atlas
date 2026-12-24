// 아폴로 11호의 경로 전체(지구 출발 → 달 궤도 → 착륙과 이륙 → 귀환)를 표본으로 만든다. bake-apollo11.mjs가 부른다.
import { EARTH_R, MOON_R } from "../../frontend/src/scene/chronicle/paths.js";
import { bakeLunar } from "./apollo11-lunar.js";
import { MU_E, MU_M, TIMES, dot, len, lunarElements, moonR, moonV, norm, outbound, sub } from "./apollo11-trajectory.js";

const DEG = Math.PI / 180;
// 표본: 위치와 속도를 함께 저장해 재생할 때 에르미트 보간한다
const round = (value, digits) => Number(value.toFixed(digits));
export function bakeTrack() {
  const o = outbound();
  const segments = [];
  const gather = (center, minGap, run) => {
    const t = [], s = [];
    let last = -Infinity;
    const push = (time, r, v) => {
      const p = center === "moon" ? sub(r, moonR(time)) : r, u = center === "moon" ? sub(v, moonV(time)) : v;
      t.push(round(time, 3)); s.push([...p.map(x => round(x, 7)), ...u.map(x => round(x, 11))]);
      last = time;
    };
    let held = null;
    run((time, r, v) => {
      held = [time, r, v];
      if (time - last >= minGap(time, r)) { push(time, r, v); held = null; }
    });
    if (held) push(...held);
    segments.push({ center, t, s });
  };
  const [pr, pv] = o.parking(TIMES.tli);
  const parking = { center: "earth", from: round(TIMES.tli - 5400, 3), to: round(TIMES.tli, 3), epoch: round(TIMES.tli, 3), r: pr, v: pv };
  // 표본 간격: 자유 낙하 시간의 1/25. 더 넓으면 보간한 속도가 초속 0.2 m쯤 어긋나 달 최근접 예측이 수십 km 흔들린다
  const gap = (time, r) => 0.04 * Math.min(Math.sqrt(len(r) ** 3 / MU_E), Math.sqrt(len(sub(r, moonR(time))) ** 3 / MU_M));
  gather("earth", () => 6, record => { let done = false; o.leg1(TIMES.tliEnd, { record: (t, r, v) => { if (!done) record(t, r, v); if (t >= TIMES.tliEnd - 1e-6) done = true; } }); });
  let first = true;
  gather("earth", gap, record => o.leg1(TIMES.mcc, { record: (t, r, v) => { if (t < TIMES.tliEnd - 1e-6) return; if (first || t > TIMES.tliEnd) record(t, r, v); first = false; } }));
  gather("earth", () => 1, record => o.mccFly(record));
  // 달 중력권 안은 달 기준으로 저장한다
  let border = null;
  o.leg2(TIMES.loi, { record: (t, r) => { if (border === null && len(sub(r, moonR(t))) < 66) border = t; } });
  gather("earth", gap, record => o.leg2(TIMES.loi, { record: (t, r, v) => { if (t <= border) record(t, r, v); } }));
  gather("moon", gap, record => o.leg2(TIMES.loi, { record: (t, r, v) => { if (t >= border) record(t, r, v); } }));
  gather("moon", () => 6, record => o.loiFly(record));
  const [lr, lv] = o.loiFly();
  // 달 궤도에 머무는 동안과 귀환(apollo11-lunar.js)
  const stay = bakeLunar(o), { home } = stay;
  gather("moon", () => 5, record => home.burn(record));
  let leave = null;
  home.coast(TIMES.homeMcc, { record: (t, r) => { if (leave === null && len(sub(r, moonR(t))) > 66) leave = t; } });
  gather("moon", gap, record => home.coast(TIMES.homeMcc, { record: (t, r, v) => { if (t <= leave) record(t, r, v); } }));
  gather("earth", gap, record => home.coast(TIMES.homeMcc, { record: (t, r, v) => { if (t >= leave) record(t, r, v); } }));
  gather("earth", () => 2, record => home.after(TIMES.homeMccEnd, { burn: record }));
  gather("earth", gap, record => home.after(TIMES.entry, { record: (t, r, v) => { if (t >= TIMES.homeMccEnd - 1e-6) record(t, r, v); } }));
  const track = {
    source: "NASA SP-4029 Apollo by the Numbers 시각표에 맞춰 scripts/chronicle/bake-apollo11.mjs로 계산",
    epoch: "1969-07-16 13:32:00", unit: "1000 km, 초",
    burns: [["tli", TIMES.tli, TIMES.tliEnd], ["mcc2", TIMES.mcc, TIMES.mccEnd], ["loi", TIMES.loi, TIMES.loiEnd], ...stay.burns].map(([id, from, to]) => ({ id, from: round(from, 3), to: round(to, 3) })),
    conics: [parking, ...stay.conics], segments, eagle: stay.eagle,
  };
  const km = x => (x * 1000).toFixed(1);
  const [r, v] = o.leg1(TIMES.tliEnd), after = lunarElements(o.near, ...o.leg1(o.near)), start = lunarElements(TIMES.loi, ...o.loiStart), end = lunarElements(TIMES.loiEnd, lr, lv);
  return { track, report: [
    `TLI 종료: 고도 ${km(len(r) - EARTH_R)} km(실제 334.4), 속도 ${(len(v) * 1e6).toFixed(0)} m/s(실제 10834), 비행각 ${(Math.asin(dot(norm(r), norm(v))) / DEG).toFixed(2)}도(실제 7.37)`,
    `TLI 뒤 달 최근접 고도 ${km(after.rp - MOON_R)} km, 궤도 수정 ${(len(o.mcc.x) * (TIMES.mccEnd - TIMES.mcc) * 1e6).toFixed(2)} m/s(실제 6.37)`,
    `LOI 점화: 고도 ${km(start.alt)} km(실제 160.6), 달 기준 속도 ${(start.speed * 1e6).toFixed(0)} m/s(실제 2515)`,
    `LOI 뒤 궤도: ${km(end.rp - MOON_R)} x ${km(end.ra - MOON_R)} km(실제 111 x 314), 속도 ${(end.speed * 1e6).toFixed(0)} m/s(실제 1670)`,
    ...stay.report,
    `표본 ${segments.reduce((n, item) => n + item.t.length, 0)}개`,
  ] };
}

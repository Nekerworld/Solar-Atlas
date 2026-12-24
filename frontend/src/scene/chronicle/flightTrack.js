// 구워 둔 비행 경로(data/chronicle/apollo11Track.json)를 시각으로 읽는다. 표본 사이는 위치와 속도로 에르미트 보간한다.
import { jdOf } from "../../utils/missionClock";

const MU = { earth: 398600.4418e-9, moon: 4902.8e-9 };

// 케플러 궤도: 상태(r, v)에서 dt초 뒤의 상태(닫힌 궤도만)
export function keplerState(r, v, mu, dt) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const rn = Math.sqrt(dot(r, r)), a = 1 / (2 / rn - dot(v, v) / mu), n = Math.sqrt(mu / a ** 3);
  const c0 = 1 - rn / a, s0 = dot(r, v) / Math.sqrt(mu * a); // e·cos E0, e·sin E0
  const M = n * dt;
  let x = M;
  for (let i = 0; i < 30; i++) {
    const f = x - c0 * Math.sin(x) + s0 * (1 - Math.cos(x)) - M;
    x -= f / (1 - c0 * Math.cos(x) + s0 * Math.sin(x));
    if (Math.abs(f) < 1e-13) break;
  }
  const now = a * (1 - c0 * Math.cos(x) + s0 * Math.sin(x));
  const f = 1 - a / rn * (1 - Math.cos(x)), g = dt - (x - Math.sin(x)) / n;
  const fd = -Math.sqrt(mu * a) / (now * rn) * Math.sin(x), gd = 1 - a / now * (1 - Math.cos(x));
  return { r: r.map((p, i) => f * p + g * v[i]), v: r.map((p, i) => fd * p + gd * v[i]) };
}

// 케플러 구간과 표본 구간을 시각 순서로 묶는다. at(t) → { r, v, up? }(그 구간의 중심 천체 기준)
function partsOf(data) {
  return [
    ...data.conics.map(c => ({ from: c.from, to: c.to, center: c.center, at: t => keplerState(c.r, c.v, MU[c.center], t - c.epoch) })),
    ...data.segments.map(({ center, t: times, s }) => ({ from: times[0], to: times.at(-1), center, at: t => {
      let lo = 0, hi = times.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (times[mid] <= t) lo = mid; else hi = mid; }
      const h = times[hi] - times[lo], x = Math.min(1, Math.max(0, (t - times[lo]) / h)), p = s[lo], q = s[hi];
      const x2 = x * x, x3 = x2 * x;
      const a = 2 * x3 - 3 * x2 + 1, b = (x3 - 2 * x2 + x) * h, c = -2 * x3 + 3 * x2, d = (x3 - x2) * h;
      const da = (6 * x2 - 6 * x) / h, db = 3 * x2 - 4 * x + 1, dd = 3 * x2 - 2 * x;
      return { r: [0, 1, 2].map(i => a * p[i] + b * p[i + 3] + c * q[i] + d * q[i + 3]),
        v: [0, 1, 2].map(i => da * p[i] + db * p[i + 3] - da * q[i] + dd * q[i + 3]),
        ...(p.length > 6 ? { up: [6, 7, 8].map(i => p[i] + (q[i] - p[i]) * x) } : {}) };
    } })),
  ].sort((a, b) => a.from - b.from);
}

// moonAt(jd): 지구 중심 달 위치(1000 km). surfaceAt(위도, 경도, jd): 달 표면의 점(지구 중심)
export function createFlightTrack(data, moonAt, surfaceAt = null) {
  const epoch = jdOf(data.epoch);
  const jd = t => epoch + t / 86400;
  const parts = partsOf(data);
  const moonVelocity = at => { const a = moonAt(at - 60 / 86400), b = moonAt(at + 60 / 86400); return b.map((x, i) => (x - a[i]) / 120); };
  const fromMoon = (at, { r, v, up }) => { const m = moonAt(at), u = moonVelocity(at); return { r: r.map((x, i) => x + m[i]), v: v.map((x, i) => x + u[i]), up, center: "moon" }; };
  const from = jd(parts[0].from), to = jd(parts.at(-1).to);
  return {
    from, to, epoch,
    burns: data.burns.map(b => ({ id: b.id, from: jd(b.from), to: jd(b.to) })),
    covers: at => at >= from && at <= to,
    // 지구 중심 상태 { r(1000 km), v(1000 km/s), center }
    state(at) {
      const t = (at - epoch) * 86400;
      const part = parts.find(p => t <= p.to) ?? parts.at(-1);
      const { r, v } = part.at(t);
      if (part.center === "earth") return { r, v, center: "earth" };
      return fromMoon(at, { r, v });
    },
    moonVelocity,
    eagle: data.eagle && surfaceAt ? eagleTrack(data.eagle) : null,
  };

  // 착륙선 이글: 하강 궤도부터 착륙까지, 이륙부터 랑데부까지. 그 앞뒤로는 컬럼비아와 함께 있다
  function eagleTrack(own) {
    const legs = partsOf(own), at = name => jd(own[name]);
    const surface = when => surfaceAt(own.site[0], own.site[1], when);
    return {
      site: own.site, from: at("from"), landing: at("landing"), liftoff: at("liftoff"), dock: at("dock"), pdi: jd(own.segments[0].t[0]), insert: jd(own.segments[1].t.at(-1)),
      // { r, v(지구 중심), up(기체 위쪽, 없으면 null), phase: orbit | descent | ground | ascent }
      state(when) {
        if (when < at("from") || when >= at("dock")) return null;
        if (when >= at("landing") && when < at("liftoff")) {
          const a = surface(when - 5 / 86400), b = surface(when + 5 / 86400);
          return { r: surface(when), v: b.map((x, i) => (x - a[i]) / 10), up: null, phase: "ground" };
        }
        const t = (when - epoch) * 86400;
        const part = legs.find(p => t >= p.from - 1e-3 && t <= p.to + 1e-3);
        const own_ = part && part.at(t);
        return part ? { ...fromMoon(when, own_), up: own_.up ?? null, phase: own_.up ? (when < at("landing") ? "descent" : "ascent") : "orbit" } : null;
      },
    };
  }
}

// 달 비행 계획에 구운 경로를 끼운다. 경로가 있는 시각만 바꾸고 나머지는 계획 그대로다.
export function withTrack(plan, track) {
  const craft = jd => (track.covers(jd) ? track.state(jd).r : plan.craft(jd));
  const burn = id => track.burns.find(b => b.id === id);
  const tli = burn("tli"), loi = burn("loi"), tei = burn("tei");
  // 궤적선 표본: 지구와 달 가까이에서는 촘촘하게
  const cuts = [tli.from, tli.to, tli.to + 1 / 24, tli.to + 6 / 24, loi.from - 1, loi.from - 4 / 24, loi.to];
  const phases = plan.phases.flatMap(phase => {
    if (phase.kind === "transfer") return cuts.slice(1).map((to, i) => ({ from: cuts[i], to, kind: "transfer" }));
    if (phase.kind === "earth-orbit") return [{ ...phase, to: tli.from }];
    if (phase.kind === "lunar-orbit") return [{ ...phase, from: loi.to, to: tei.from }];
    if (phase.kind === "return") {
      const back = [tei.from, tei.to, tei.to + 3 / 24, tei.to + 1, track.to - 6 / 24, track.to - 1 / 24, track.to];
      return back.slice(1).map((to, i) => ({ from: back[i], to, kind: "return" }));
    }
    if (phase.kind === "entry") return [{ ...phase, from: track.to }];
    return [phase];
  });
  const { eagle } = track;
  // 컬럼비아와 붙어 있는 동안의 착륙선은 근접 기동 장면이 따로 놓는다
  const lander = eagle ? jd => eagle.state(jd)?.r ?? null : plan.lander;
  return { ...plan, craft, lander, landingJd: eagle?.landing ?? plan.landingJd, phases, track };
}

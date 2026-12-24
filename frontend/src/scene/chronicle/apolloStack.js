// 아폴로 사령·기계선(CSM)과 착륙선(LM)이 가까이 있을 때의 자리: 추출, 결합 비행, 분리, 다시 도킹.
// 자세와 간격은 임무 시각으로만 정한다(배속이 바뀌거나 건너뛰어도 같은 시각이면 같은 모습이다)
import { MathUtils, Quaternion, Vector3 } from "three";
import { jdOf } from "../../utils/missionClock";

// 모형 좌표(m). CSM은 +Y가 기수, LM은 +Y가 위쪽 도킹 해치
export const CSM = { nose: 7.26, tail: -2.85 }; // 도킹 탐침이 있는 앞 끝, 엔진 노즐 끝
export const LM_PORT = 3.28; // 위쪽 해치의 결합면. 레이더와 안테나는 이보다 높이 솟아 있다
export const SLA_SEAT = 4.75; // 3단 어댑터 바닥에서 착륙선 원점까지: 다리를 접은 착륙선이 어댑터 안에 들어가는 높이
export const csmMiddle = (CSM.nose + CSM.tail) / 2, csmHalf = (CSM.nose - CSM.tail) / 2;

const LEG_FOLD = 0.72; // rad. 다리를 안쪽으로 접는 각
const Y = new Vector3(0, 1, 0);
// 다리는 leg_0(+Z)부터 90도 간격이다. stowed: 접었는지
export function foldLegs(lander, stowed) {
  if (lander.userData.legsStowed === stowed) return;
  lander.userData.legsStowed = stowed;
  for (const [i, x, z] of [[0, 0, 1], [1, 1, 0], [2, 0, -1], [3, -1, 0]]) {
    const leg = lander.getObjectByName(`leg_${i}`);
    if (!leg) continue;
    leg.userData.rest ??= leg.quaternion.clone();
    leg.quaternion.copy(leg.userData.rest);
    if (stowed) leg.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3().crossVectors(Y, new Vector3(x, 0, z)), LEG_FOLD));
  }
}

const ramp = (s, a, b) => MathUtils.smootherstep(s, a, b);

// 임무마다 실제로 결합하거나 떨어진 시각. 없는 임무는 챕터 길이에 맞춘 비율로 움직인다
const MOMENTS = {
  "apollo-11": {
    // NASA SP-4029: 도킹 16:56:03, 추출 17:49:03, 분리 17:44:00, 도킹 21:35:00
    extract: { docked: "1969-07-16 16:56:03", ejected: "1969-07-16 17:49:03", apart: 423 },
    undock: { released: "1969-07-20 17:44:00" },
    dock: { docked: "1969-07-21 21:35:00", from: 600 },
  },
};

// 반환: gap 결합면 사이의 거리(m), turn CSM이 돌아선 정도(0~1), out 3단에서 빠져나온 거리(m), spin LM이 제 축으로 돈 각,
//       open 어댑터 문이 열린 뒤의 초, ascentOnly 상승단만 남았는가, stowed 다리를 접었는가
export function dockingPose(missionId, chapter, jd) {
  const own = MOMENTS[missionId]?.[chapter.id];
  const p = MathUtils.clamp((jd - chapter.startJd) / Math.max(1e-9, chapter.endJd - chapter.startJd), 0, 1);
  const since = at => (jd - jdOf(at)) * 86400;
  if (chapter.id === "extract") {
    if (own) {
      const s = since(own.docked), t = s + own.apart;
      return { turn: ramp(t, 55, 165), gap: s < -250 ? 0.62 + 29.38 * ramp(t, 4, 70) : 30 * approach(-s / 250), out: 34 * ramp(since(own.ejected), 0, 150), spin: 0, open: t / 3, ascentOnly: false, stowed: true };
    }
    return { turn: ramp(p, 0.25, 0.45), gap: p < 0.45 ? 1.5 + 28.5 * ramp(p, 0, 0.25) : 30 * (1 - ramp(p, 0.45, 0.8)), out: 34 * ramp(p, 0.8, 1), spin: 0, open: 2 * ramp(p, 0, 0.28), ascentOnly: false, stowed: true };
  }
  if (chapter.id === "undock") {
    if (own) {
      const s = since(own.released);
      return { turn: 1, gap: 40 * ramp(s, 3, 230), out: 0, spin: Math.PI * 2 * ramp(s, 210, 410), ascentOnly: false, stowed: false };
    }
    return { turn: 1, gap: 40 * ramp(p, 0.15, 0.6), out: 0, spin: Math.PI * 2 * ramp(p, 0.6, 1), ascentOnly: false, stowed: false };
  }
  const gap = own ? 150 * approach(-since(own.docked) / own.from) : 150 * (1 - ramp(p, 0, 0.85));
  return { turn: 1, gap, out: 0, spin: 0, ascentOnly: true, stowed: false };
}
// 남은 시간의 비율(1 → 0)에 따른 남은 거리: 다가갈수록 느려져 살며시 닿는다
const approach = x => MathUtils.clamp(x, 0, 1) ** 1.8;

// 결합한 채로 나는 챕터. 돌아오는 길(tei, mcc5)에는 착륙선이 없다
export const STACKED = new Set(["mcc2", "loi"]);
export const isEngineShot = (chapter, shot) => shot?.view === "craft" && ["mcc2", "loi", "tei", "mcc5"].includes(chapter?.id);

// 우주왕복선 두 사고의 시각표(발사 뒤 초). 사고조사위원회 보고서를 따른다.
//  챌린저: 로저스 위원회 보고서 1권 3장, 컬럼비아: 사고조사위원회(CAIB) 보고서 1권 2~3장
import { jdOf } from "../../utils/missionClock";

export const CHALLENGER = {
  liftoff: "1986-01-28 16:38:00",
  smoke: [0.678, 0.836, 1.08, 1.33, 1.58, 1.83, 2.08, 2.33, 2.5], // 오른쪽 부스터 뒤쪽 이음매의 검은 연기
  flame: 58.788,   // 첫 불꽃
  plume: 59.262,   // 끊이지 않는 불기둥
  leak: 64.66,     // 외부 연료탱크의 수소가 새기 시작
  strut: 72.2,     // 아래쪽 지지대가 풀려 부스터가 돌기 시작
  breakup: 73.162, // 기체 분해
  destruct: 110.25, // 지상 명령으로 부스터 폭파
};
export const COLUMBIA_FOAM = {
  liftoff: "2003-01-16 15:39:00",
  shed: 81.7, // 외부 연료탱크 왼쪽 앞 지지대의 단열재가 떨어짐
  hit: 81.9,  // 왼쪽 날개 앞전에 부딪힘
};

// 눈으로 좇기 어려운 순간만 느리게 튼다: [시작 초, 끝 초, 배속]
const SLOW = {
  "sts-51l-challenger": [CHALLENGER.liftoff, 72.6, 74.4, 0.3],
  "sts-107-columbia": [COLUMBIA_FOAM.liftoff, 81.55, 82.45, 0.1],
};
// 사고 순간에 한 번 울리는 소리: public/audio/chronicle/<임무 id>/<file>.mp3
// far: 멀리서 일어난 폭발(두 부스터의 폭파)이라 작고 먹먹하게, 긴 울림을 더한다
const BLASTS = {
  "sts-51l-challenger": [
    { jd: jdOf(CHALLENGER.liftoff) + CHALLENGER.breakup / 86400, file: "explosion" },
    { jd: jdOf(CHALLENGER.liftoff) + CHALLENGER.destruct / 86400, file: "explosion", far: true },
  ],
};
export const accidentBlasts = missionId => BLASTS[missionId] ?? [];

/** 사고 순간을 느리게 보여 줄 구간. encounterSpeedCap에 넘기는 { slow: [시작 JD, 끝 JD, 배속] } */
export function accidentSlow(missionId, chapter) {
  const spec = SLOW[missionId];
  if (!spec || chapter?.engine !== "launch" || chapter.view !== "ascent") return null;
  const t0 = jdOf(spec[0]);
  return { slow: [t0 + spec[1] / 86400, t0 + spec[2] / 86400, spec[3]] };
}

// 사고 순간의 고도를 보고서와 맞추는 상승 고도 [초, km]. 챌린저는 73초에 14.0 km(46,000 ft), 컬럼비아는 81.9초에 20.1 km(65,860 ft).
// 그 밖의 값은 우주왕복선의 일반적인 상승을 따른 근사값
export const CLIMBS = {
  "sts-51l-challenger": [[0, 0], [10, 0.24], [20, 1.05], [30, 2.5], [40, 4.5], [50, 7], [58.8, 9.6], [73.2, 14.02], [90, 21], [123, 40], [180, 70], [250, 97], [350, 110], [430, 130], [510, 280]],
  "sts-107-columbia": [[0, 0], [10, 0.23], [20, 1.05], [30, 2.6], [40, 4.8], [50, 7.5], [60, 10.6], [70, 14.4], [81.9, 20.07], [100, 31], [123, 46], [180, 72], [250, 97], [350, 110], [430, 130], [510, 270]],
};

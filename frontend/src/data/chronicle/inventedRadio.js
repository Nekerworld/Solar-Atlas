// 실제 녹음이 없는 챕터와 발사에 쓰는 교신음. 어느 나라 말도 아닌 말을 합성했다(자막을 달지 않는다).
// 만드는 법: scripts/chronicle/make_invented_radio.py, 파일: public/audio/chronicle/invented/

// 묶음 = 시대-말씨-장면, 값은 파일 수. crew 관제와 승무원, room 관제실 안 대화
export const INVENTED_SETS = {
  "60-west-crew": 5, "60-west-room": 3, "60-sov-crew": 4, "60-sov-room": 4,
  "90-west-crew": 3, "90-west-room": 4, "90-sov-crew": 4, "90-sov-room": 2, "90-asia-room": 3,
  "20-west-crew": 4, "20-west-room": 7, "20-sov-room": 2, "20-asia-crew": 3, "20-asia-room": 6,
};
// 쓰는 챕터가 몇 개뿐이라 따로 만들지 않은 묶음은 가까운 시대의 것을 쓴다
const NEAREST = { "60-asia-room": "90-asia-room", "20-sov-crew": "90-sov-crew" };

// 사람이 탄 임무: 관제와 승무원이 주고받는다. 탐사선은 말을 하지 않으므로 관제실 대화를 쓴다
const CREWED = new Set([
  "vostok-1", "vostok-6", "voskhod-2", "freedom-7", "friendship-7", "gemini-4", "gemini-8",
  "apollo-8-earthrise", "apollo-11", "apollo-13", "apollo-17", "salyut-1", "skylab", "mir", "iss",
  "sts-1", "sts-51l-challenger", "sts-107-columbia", "chandra", "soyuz-tma-12", "shenzhou-5", "shenzhou-7", "tiangong",
  "crew-dragon-demo2", "unity-22", "new-shepard-ns16", "inspiration4", "artemis-2",
]);

// 정비하러 승무원이 다녀간 챕터(허블)
const isCrewed = (mission, chapter) => CREWED.has(mission.id) || mission.id === "hubble" && /^sm\d/.test(chapter.id);

const eraOf = year => (year < 1976 ? "60" : year < 2000 ? "90" : "20");
function familyOf(mission) {
  if (mission.id === "soyuz-tma-12") return "sov";
  const country = mission.countries?.[0];
  return ["su", "ru"].includes(country) ? "sov" : ["cn", "jp", "kr", "kp"].includes(country) ? "asia" : "west";
}

export function inventedSet(mission, chapter) {
  const name = `${eraOf(Number(chapter.start.slice(0, 4)))}-${familyOf(mission)}-${isCrewed(mission, chapter) ? "crew" : "room"}`;
  return NEAREST[name] ?? name;
}

// 임무마다 순서를 섞어 차례로 쓴다: 같은 챕터는 늘 같은 소리, 이웃한 챕터는 늘 다른 소리
export function inventedPlan(mission) {
  let seed = [...mission.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const random = n => { seed = (seed * 1664525 + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * n); };
  const order = {};
  const used = {};
  const plan = new Map();
  for (const chapter of mission.stage?.chapters ?? []) {
    if (chapter.skip && !chapter.sweep) continue;
    const set = inventedSet(mission, chapter);
    if (!order[set]) {
      order[set] = Array.from({ length: INVENTED_SETS[set] }, (_, i) => i + 1);
      for (let i = order[set].length - 1; i > 0; i--) { const j = random(i + 1); [order[set][i], order[set][j]] = [order[set][j], order[set][i]]; }
      used[set] = 0;
    }
    plan.set(chapter.id, `${set}-${order[set][used[set]++ % order[set].length]}`);
  }
  return plan;
}

// 퀸다 톤은 NASA의 유인 교신에만 붙인다
export const inventedQuindar = (mission, file) => file.includes("-west-crew-") && /NASA/.test(mission.sourceLabel ?? "");

// 발사 카운트다운: 한 파일에 이륙 12초 전부터 10초 뒤까지 들어 있다. lead는 녹음 시작부터 이륙까지(초)
export const COUNTDOWN_LEAD = 12.35;
export const COUNTDOWN_LENGTH = 21.5;
export function inventedCountdown(lang, year) {
  return `count-${eraOf(year)}-${lang === "ru" ? "sov" : ["zh", "ja", "ko"].includes(lang) ? "asia" : "west"}`;
}

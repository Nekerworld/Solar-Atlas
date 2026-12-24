// 최근 관심 천체 기록(브라우저에만 저장): 코덱스에서 연 항목, 유니버스에서 초점을 맞춘 천체.
// Constellation 추천 피드가 이 목록을 관심 신호로 보낸다(로그인 없이도 취향이 반영된다).
const KEY = "solarAtlas.interestTrail";
const LIMIT = 30;

export function readInterests() {
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(rows) ? rows.filter(id => typeof id === "string") : [];
  } catch { return []; }
}

export function noteInterest(id) {
  if (!id || typeof id !== "string") return;
  try {
    const rows = [id, ...readInterests().filter(item => item !== id)].slice(0, LIMIT);
    localStorage.setItem(KEY, JSON.stringify(rows));
  } catch { /* 저장소를 못 쓰면 기록하지 않는다 */ }
}

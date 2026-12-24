// 크로니클 → 오디세이 "이 임무 직접 날아보기": 임무가 실제로 지난 경유지를 차례로 고정해 따라가는 경로.
// target은 오디세이 lockBody가 받는 id(천체 sol:X 또는 착륙 지점 land:X)
const ROUTES = {
  "voyager-1": {
    title: "보이저 1호의 길",
    legs: [
      { target: "sol:Jupiter", label: "목성 근접 통과", note: "1979년 3월 · 이오의 화산을 처음 보았습니다" },
      { target: "sol:Saturn", label: "토성과 타이탄", note: "1980년 11월 · 타이탄을 보려 남극 아래로" },
    ],
    outro: "보이저 1호는 여기서 황도면을 벗어나 성간 공간으로 떠났습니다.",
  },
};
export const missionRoute = id => (id && ROUTES[id] ? { missionId: id, ...ROUTES[id] } : null);

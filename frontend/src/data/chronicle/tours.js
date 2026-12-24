// 이야기 투어: 낱개 임무를 하나의 흐름으로 엮는다.
//  missions: 재생 순서. bridges[임무 id]: 그 임무가 끝난 뒤 다음 임무로 넘어가며 보여 줄 한 줄.
export const TOURS = [
  {
    id: "moon-race",
    title: "달 경쟁",
    summary: "경쟁으로 시작해 협력과 복귀로 이어진 달 탐사",
    missions: ["luna-2", "luna-9", "apollo-8-earthrise", "apollo-11", "apollo-13", "apollo-17", "change-4", "change-5", "danuri", "artemis-1", "chandrayaan-3", "artemis-2"],
    bridges: {
      "luna-2": "달에 처음 닿은 소련은 7년 뒤 달에 부드럽게 내리는 데 성공합니다.",
      "luna-9": "착륙이 가능하다는 것이 확인되자, 미국은 사람을 태워 달을 돌기로 합니다.",
      "apollo-8-earthrise": "일곱 달 뒤, 사람이 달에 내립니다.",
      "apollo-11": "세 번째 착륙을 향하던 아폴로 13호에 사고가 납니다.",
      "apollo-13": "2년 반 뒤, 마지막 아폴로가 달을 떠납니다.",
      "apollo-17": "46년 동안 아무도 가지 않은 달 뒷면에 중국이 착륙선을 내립니다.",
      "change-4": "중국은 이어서 44년 만에 달 표본을 가져옵니다.",
      "change-5": "한국의 첫 달 탐사선 다누리가 먼 길을 돌아 달로 향합니다.",
      danuri: "같은 해, 사람을 다시 달로 보내기 위한 시험 비행이 시작됩니다.",
      "artemis-1": "인도는 달 남극 가까이에 처음 착륙합니다.",
      "chandrayaan-3": "53년 만에 사람이 다시 달로 갑니다.",
    },
  },
  {
    id: "mars-landing",
    title: "화성 착륙의 역사",
    summary: "실패와 '공포의 7분'을 넘어선 화성 착륙",
    missions: ["mars-3", "viking-1", "mars-pathfinder", "spirit", "opportunity", "phoenix", "curiosity", "insight", "tianwen-1", "perseverance"],
    bridges: {
      "mars-3": "첫 착륙은 20초 만에 신호가 끊겼습니다. 5년 뒤 바이킹이 표면 사진을 보냅니다.",
      "viking-1": "20년 뒤, 에어백에 싸인 작은 착륙선이 돌아옵니다.",
      "mars-pathfinder": "에어백 방식으로 쌍둥이 탐사차를 보냅니다.",
      spirit: "3주 뒤 쌍둥이 오퍼튜니티가 반대편에 내립니다.",
      opportunity: "역추진으로 북극에 내려 얼음을 찾습니다.",
      phoenix: "자동차만 한 탐사차를 내리려면 새 착륙법이 필요했습니다.",
      curiosity: "이번에는 화성의 속을 들여다봅니다.",
      insight: "중국이 첫 시도에 궤도선·착륙선·탐사차를 한 번에 보냅니다.",
      "tianwen-1": "같은 달, 헬리콥터를 실은 퍼서비어런스가 내립니다.",
    },
  },
  {
    id: "grand-tour",
    title: "그랜드 투어",
    summary: "목성에서 명왕성까지, 외행성 탐사",
    missions: ["pioneer-10", "voyager-2", "voyager-1", "galileo", "cassini-huygens", "new-horizons-pluto", "juno"],
    bridges: {
      "pioneer-10": "소행성대와 목성을 지날 수 있다는 것이 확인되자, 행성 정렬을 이용한 대여행이 시작됩니다.",
      "voyager-2": "보름 뒤 출발한 쌍둥이는 더 빠른 길로 먼저 목성에 닿습니다.",
      "voyager-1": "스쳐 지나는 대신, 목성을 도는 탐사선이 떠납니다.",
      galileo: "토성에도 궤도선과 착륙선을 함께 보냅니다.",
      "cassini-huygens": "가장 빠른 탐사선이 명왕성으로 향합니다.",
      "new-horizons-pluto": "다시 목성으로, 이번에는 극궤도로 속을 재는 탐사선입니다.",
    },
  },
  {
    id: "korea",
    title: "한국의 우주",
    summary: "첫 위성에서 발사체와 달 궤도선까지",
    missions: ["uribyol-1", "arirang-1", "soyuz-tma-12", "naro-3", "nuri-1", "nuri-2", "danuri", "nuri-3"],
    bridges: {
      "uribyol-1": "연구용 위성에서 실용 관측 위성으로 넘어갑니다.",
      "arirang-1": "한국 사람이 직접 우주에 갑니다.",
      "soyuz-tma-12": "이제 우리 땅에서 쏘는 발사체에 도전합니다.",
      "naro-3": "1단까지 우리 기술로 만든 누리호가 처음 날아오릅니다.",
      "nuri-1": "8개월 뒤 두 번째 도전입니다.",
      "nuri-2": "발사체를 넘어, 달로 탐사선을 보냅니다.",
      danuri: "누리호가 실용 위성을 싣고 다시 날아오릅니다.",
    },
  },
  {
    id: "small-bodies",
    title: "작은 천체",
    summary: "혜성과 소행성을 만나고, 가져오고, 부딪히다",
    missions: ["giotto", "stardust", "hayabusa", "rosetta-philae", "deep-impact", "dawn", "hayabusa2", "osiris-rex", "dart"],
    bridges: {
      giotto: "혜성 먼지를 직접 지구로 가져오는 임무가 떠납니다.",
      stardust: "일본은 소행성 표본에 도전합니다.",
      hayabusa: "유럽은 10년을 날아 혜성 곁에 머무는 탐사선을 보냅니다.",
      "rosetta-philae": "이듬해, 혜성에 일부러 충돌체를 쏘는 임무가 떠납니다.",
      "deep-impact": "소행성대의 큰 두 천체를 차례로 도는 탐사선입니다.",
      dawn: "소행성 류구의 표본을 가져올 하야부사2가 출발합니다. 하야부사에서 고장 난 부분을 보완해 만들었습니다.",
      hayabusa2: "미국도 소행성 표본을 가지러 갑니다.",
      "osiris-rex": "마지막으로, 소행성의 궤도를 실제로 바꿔 봅니다.",
    },
  },
];

export const tourById = id => TOURS.find(tour => tour.id === id) ?? null;

// 임무가 끝났을 때 이어 볼 다음 임무. tourId가 없으면 그 임무를 담은 첫 투어를 쓴다
export function tourNext(missionId, tourId = null) {
  const tour = tourId ? tourById(tourId) : TOURS.find(item => item.missions.includes(missionId));
  if (!tour) return null;
  const index = tour.missions.indexOf(missionId);
  if (index < 0 || index === tour.missions.length - 1) return null;
  return { tour, index, missionId: tour.missions[index + 1], bridge: tour.bridges[missionId] ?? "" };
}

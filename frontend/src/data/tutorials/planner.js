export const mode = "planner";
export const label = "플래너";

export const avoidSelectors = [
  ".planner .modes", ".asteria-dock", ".planner .tonight .list", ".planner .events article", ".planner .planner-result",
];

export const scenarios = {
  "planner:main": {
    mode,
    label: "플래너 안내",
    steps: [
      {
        id: "planner-tonight",
        title: "오늘 밤 볼 만한 천체예요",
        body: "천체를 고르면 하늘 어디에 뜨는지 보여요. 위의 시간표를 끌면 하늘이 그 시각으로 바뀌고, ‘계획 세우기’를 누르면 바로 계산해요.",
        selectors: [".planner .tonight .list"],
        placement: "right",
      },
    ],
  },

  "planner:events": {
    mode,
    label: "달력 안내",
    steps: [
      {
        id: "planner-events",
        title: "놓치기 아까운 날을 모았어요",
        body: "지금 위치에서 볼 수 있는 유성우, 행성 근접, 월식이에요. ‘계획 세우기’를 누르면 그날 밤의 날씨와 시간대를 바로 확인해요.",
        selectors: [".planner .events article", ".planner .events header"],
        firstMatchOnly: true,
        placement: "bottom",
      },
    ],
  },

  "planner:chat": {
    mode,
    label: "대화 안내",
    steps: [
      {
        id: "planner-asteria",
        action: "planner-asteria",
        title: "관측 계획을 세우는 곳이에요",
        body: "관측 도우미 아스테리아에게 ‘이번 토요일 수원에서 목성을 보고 싶어’처럼 적어 보내세요. 보기 좋은 시간과 장소를 찾아 줘요.",
        selectors: ["#planner-asteria-chat", ".asteria-dock"],
        firstMatchOnly: true,
        placement: "right",
      },
      {
        id: "planner-conditions",
        action: "planner-conditions",
        title: "조건을 미리 골라 둘 수도 있어요",
        body: "천체와 관측지, 날짜를 고르면 질문하지 않아도 결과가 바로 나와요. 고른 조건은 아스테리아에게 질문할 때도 함께 전달돼요.",
        selectors: [".conditions-stack"],
        placement: "right",
      },
      {
        id: "planner-tabs",
        title: "나눈 대화는 왼쪽 목록에 모여요",
        body: "대화마다 고른 조건도 함께 기억해요. 저장한 계획은 위의 ‘계획’ 탭에서 볼 수 있어요.",
        selectors: ["#asteria-chat-list", ".asteria-dock .rail"],
        firstMatchOnly: true,
        placement: "right",
      },
    ],
  },

  "planner:plans": {
    mode,
    label: "계획 안내",
    steps: [
      {
        id: "planner-plan-cards",
        title: "떠나기 전에 여기서 확인하세요",
        body: "저장한 계획마다 그때의 하늘과 최신 예보가 보여요. 예보가 나빠지면 다른 날을 권해 드려요. 관측지에 도착하면 ‘현장 모드’로 지금 볼 천체의 방향을 확인해 보세요.",
        selectors: [".planner .plans article", ".planner .plans .empty", ".planner .modes"],
        firstMatchOnly: true,
        placement: "bottom",
      },
    ],
  },

  "planner:results": {
    mode,
    label: "관측 결과 안내",
    steps: [
      {
        id: "planner-result",
        title: "관측 결과가 나왔어요",
        body: "가장 보기 좋은 시각과 그때의 하늘을 확인해 보세요. 시간표를 끌면 다른 시각도 볼 수 있어요. 마음에 들면 ‘이 계획 저장’을 누르고, 그날의 하늘은 ‘플라네타리움에서 보기’로 미리 볼 수 있어요.",
        selectors: [".planner .planner-result"],
        placement: "left",
      },
    ],
  },
};

export function resolve({ plannerTab, plannerResultOpen }, { mainFirst }) {
  if (plannerTab === "tonight") return "planner:main";
  if (plannerTab === "events") return "planner:events";
  if (plannerTab === "plans") return "planner:plans";
  return plannerResultOpen && !mainFirst("planner:chat") ? "planner:results" : "planner:chat";
}

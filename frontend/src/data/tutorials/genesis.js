export const mode = "genesis";
export const label = "제네시스";

export const avoidSelectors = [
  ".genesis-view .ga-nodes > *", ".genesis-view .gx-back", ".genesis-view .gx-title", ".genesis-view .gx-dockside-left .gx-panel",
  ".genesis-view .gx-dockside-right .gx-panel", ".genesis-view .gx-bottom", ".genesis-view .gx-docbar", ".genesis-view .gx-next",
];

export const scenarios = {
  "genesis:main": {
    mode,
    label: "제네시스 안내",
    steps: [
      {
        id: "genesis-open-story",
        action: "genesis-open-story",
        finishOnAction: true,
        title: "보고 싶은 이야기를 골라 보세요",
        body: "우주의 시작부터 태양계의 탄생, 별의 일생, 우주의 끝까지 다큐멘터리처럼 볼 수 있어요. 무엇부터 볼지 고민된다면 ‘우주의 시작’을 눌러 보세요.",
        placement: "top-right",
      },
    ],
  },

  "genesis:stage": {
    mode,
    label: "이야기 재생 안내",
    steps: [
      {
        id: "genesis-timeline",
        action: "genesis-timeline",
        title: "이야기는 저절로 이어져요",
        body: "아래 막대를 누르면 다른 장면으로 건너뛰고, 스페이스바를 누르면 멈춰요. 보는 동안 화면을 끌어 장면을 돌려 볼 수도 있어요.",
        selectors: [".genesis-view .gx-docbar"],
        placement: "top",
      },
      {
        id: "genesis-panels",
        action: "genesis-panel",
        title: "양옆 손잡이를 눌러 보세요",
        body: "지금 보는 장면의 해설과 자료가 펼쳐져요. 다시 누르면 접혀요.",
        selectors: [".genesis-view .gx-handle"],
        placement: "center",
      },
    ],
  },
};

export function resolve({ genesisStageOpen }) {
  return genesisStageOpen ? "genesis:stage" : "genesis:main";
}

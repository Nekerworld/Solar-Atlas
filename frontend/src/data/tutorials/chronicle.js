export const mode = "chronicle";
export const label = "크로니클";

export const avoidSelectors = [
  ".chronicle-home .home-head", ".chronicle-view .tours",
  ".mission-stage .stage-head .back", ".mission-stage .stage-head .title", ".mission-stage .stage-tools", ".mission-stage .stage-foot",
];

export const scenarios = {
  "chronicle:main": {
    mode,
    label: "크로니클 안내",
    steps: [
      {
        id: "chronicle-graph",
        title: "인류의 우주 탐사가 이어져 있어요",
        body: "한 줄이 한 나라나 회사의 역사예요. 동그라미는 임무이고, 마름모는 우주사에 남은 사건이에요. 휠을 굴리면 다음 시대로 넘어가요.",
        placement: "bottom-center",
      },
      {
        id: "chronicle-open-mission",
        action: "chronicle-open-mission",
        finishOnAction: true,
        title: "동그라미를 눌러 임무를 재현해 보세요",
        body: "발사부터 도착까지를 다시 볼 수 있어요. 무엇부터 볼지 고민된다면 ‘이야기 투어’가 순서대로 안내해 줘요.",
        selectors: [".chronicle-view .tours"],
        placement: "bottom-center",
      },
    ],
  },

  "chronicle:stage": {
    mode,
    label: "임무 재현 안내",
    steps: [
      {
        id: "chronicle-chapters",
        action: "chronicle-chapter",
        title: "보고 싶은 순간으로 건너뛸 수 있어요",
        body: "맨 아래 줄에서 발사나 분리, 착륙 같은 순간을 눌러 보세요. 오래 걸리는 구간은 바로 위의 배속 버튼으로 빨리 넘길 수 있어요.",
        selectors: [".mission-stage .chapters"],
        placement: "top",
      },
      {
        id: "chronicle-camera",
        action: "chronicle-camera",
        requires: ".mission-stage .stage-tools .seg",
        title: "시점을 직접 움직일 수도 있어요",
        body: "‘자유 시점’을 누르고 화면을 끌면 원하는 방향에서 볼 수 있어요.",
        selectors: [".mission-stage .stage-tools .seg"],
        placement: "bottom",
      },
    ],
  },
};

export function resolve({ chronicleStageOpen }) {
  return chronicleStageOpen ? "chronicle:stage" : "chronicle:main";
}

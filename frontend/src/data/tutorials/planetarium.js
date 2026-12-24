export const mode = "ground";
export const label = "플라네타리움";

export const avoidSelectors = [
  ".ground-view .body-navigation", ".ground-view .body-dropdown", ".ground-view .simulation-controls",
  ".ground-panel", "#ground-observer-panel", ".observation-timeline", ".callout-card", ".constellation-members",
];

export const scenarios = {
  "ground:main": {
    mode,
    label: "플라네타리움 안내",
    steps: [
      {
        id: "ground-look",
        action: "drag-view",
        title: "땅에서 올려다본 하늘이에요",
        body: "화면을 끌어 하늘을 둘러보세요. 휠을 굴리면 더 가까이 볼 수 있어요.",
        placement: "bottom-center",
      },
      {
        id: "ground-timeline",
        action: "ground-timeline",
        title: "막대를 끌어 시간을 옮겨 보세요",
        body: "해가 지고 별이 떠오르는 모습을 볼 수 있어요. 막대의 파란 부분이 낮이에요. ‘지금’을 누르면 현재 시각으로 돌아와요.",
        selectors: [".observation-timeline"],
        placement: "top",
      },
      {
        id: "ground-pick",
        action: "ground-pick",
        title: "하늘에서 천체를 골라 보세요",
        body: "이름표를 누르거나, 위쪽 메뉴에서 행성과 별, 별자리를 찾아보세요.",
        doneTitle: "자세한 정보가 열렸어요",
        done: "천체가 어느 방향에 얼마나 높이 떠 있는지 볼 수 있어요. 별자리를 골랐다면 그 별자리를 이루는 별이 나와요.",
        selectors: [".ground-view .body-dropdown", ".ground-view .body-navigation"],
        firstMatchOnly: true,
        panelSelector: ".callout-card, .constellation-members",
        placement: "middle-right",
      },
      {
        id: "ground-place",
        title: "다른 곳의 하늘도 볼 수 있어요",
        body: "‘관측 조건 수정’에서 장소와 날짜를 바꿀 수 있어요. 그 위에 적힌 천체 이름을 누르면 달이나 화성 같은 다른 천체에서 본 하늘로 옮겨 가요.",
        selectors: [".ground-panel"],
        placement: "bottom",
      },
    ],
  },

  "ground:exoSurface": {
    mode,
    label: "다른 천체의 하늘 안내",
    steps: [
      {
        id: "exo-surface",
        title: "지구가 아닌 곳에서 본 하늘이에요",
        body: "아래 막대는 이 천체의 하루에 맞춰 움직여요. 지구로 돌아가려면 왼쪽 위에서 천체 이름을 누르세요.",
        selectors: [".ground-panel .observer-toggle"],
        placement: "bottom",
      },
    ],
  },
};

export function resolve({ observerBody }, { mainFirst }) {
  return !observerBody || observerBody === "earth" || mainFirst("ground:main") ? "ground:main" : "ground:exoSurface";
}

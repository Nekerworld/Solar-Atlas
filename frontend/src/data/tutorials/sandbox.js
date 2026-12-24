export const mode = "sandbox";
export const label = "샌드박스";

export const avoidSelectors = [
  ".sandbox-view .sx-dockside-left .sx-panel", ".sandbox-view .sx-dockside-right .sx-panel", ".sandbox-view .sx-dock",
];

export const scenarios = {
  "sandbox:main": {
    mode,
    label: "샌드박스 안내",
    steps: [
      {
        id: "sandbox-time",
        action: "sandbox-time",
        title: "직접 우주를 만들어 보는 곳이에요",
        body: "아래 재생 버튼을 누르면 천체가 서로의 중력에 끌려 움직여요. −와 + 버튼은 시간의 빠르기를 바꿔요.",
        selectors: [".sandbox-view .sx-dock"],
        placement: "top",
      },
      {
        id: "sandbox-pick-card",
        action: "sandbox-pick-card",
        title: "놓고 싶은 천체를 골라 보세요",
        body: "왼쪽 카드에서 행성이나 별, 블랙홀을 고를 수 있어요.",
        selectors: [".sandbox-view .sx-shelf-cards"],
        placement: "right",
      },
      {
        id: "sandbox-place",
        action: "sandbox-place-body",
        requires: ".sandbox-view .sx-place",
        title: "장면을 눌러 천체를 놓아 보세요",
        body: "놓기 전에 천체가 움직일 길이 미리 그려져요.",
        doneTitle: "천체를 놓았어요",
        done: "계속 놓을 수 있고, 배치를 끝내려면 마우스 오른쪽 버튼을 누르세요. 놓인 천체를 누르면 오른쪽에서 질량과 온도를 바꿀 수 있어요.",
        placement: "bottom-center",
      },
      {
        id: "sandbox-scenario",
        title: "준비된 실험도 있어요",
        body: "‘시나리오’에서 은하 충돌이나 무거운 별의 죽음 같은 실험을 골라 볼 수 있어요. 만든 우주는 ‘파일’에서 저장해요.",
        selectors: [".sandbox-view .sx-panel-head"],
        placement: "right",
      },
    ],
  },
};

export const resolve = () => "sandbox:main";

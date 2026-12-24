import { NEARBY_SPACE_ID } from "../universeCatalog";

export const mode = "solar";
export const label = "유니버스";

export const avoidSelectors = [
  ".body-navigation", ".body-dropdown", ".simulation-controls", ".zoom-control", ".solar-callout-card",
];

export const scenarios = {
  "solar:main": {
    mode,
    label: "유니버스 안내",
    steps: [
      {
        id: "welcome",
        title: "안녕하세요, 저는 아틀라스예요",
        body: "Solar Atlas는 태양계부터 관측 가능한 우주의 끝까지 직접 둘러보는 곳이에요. 기본 조작부터 하나씩 같이 해 볼게요.",
        next: "시작하기",
        dim: true,
        placement: "center",
      },
      {
        id: "rotate",
        action: "drag-view",
        title: "화면을 끌어 돌려 보세요",
        body: "마우스 왼쪽 버튼을 누른 채 끌면 지금 보는 천체를 중심으로 시점이 돌아가요.",
        placement: "bottom-center",
      },
      {
        id: "zoom",
        action: "universe-zoom",
        title: "휠을 굴려 가까이 가 보세요",
        body: "반대로 굴리면 멀어지고, 계속 멀어지면 태양계 밖까지 나가요. 왼쪽 막대는 지금 얼마나 넓게 보고 있는지 알려 줘요.",
        selectors: [".zoom-control"],
        placement: "bottom-center",
      },
      {
        id: "select-body",
        action: "universe-select-body",
        title: "다른 천체로 가 볼까요",
        body: "위쪽 메뉴에서 ‘행성’을 누르고 가 보고 싶은 곳을 골라 보세요. 화면에 보이는 천체의 이름표를 눌러도 돼요.",
        doneTitle: "천체를 고르면 카드가 열려요",
        done: "‘도감에서 보기’를 누르면 설명을 읽을 수 있고, ‘여기서 비행’을 누르면 우주선을 타고 둘러볼 수 있어요.",
        selectors: [".body-dropdown", ".body-navigation"],
        firstMatchOnly: true,
        panelSelector: ".solar-callout-card",
        placement: "bottom-left",
      },
      {
        id: "time",
        action: "universe-speed",
        title: "시간의 빠르기를 바꿔 보세요",
        body: "막대를 오른쪽으로 끌면 천체가 더 빠르게 움직여요. 스페이스바를 누르면 멈추고, 다시 누르면 움직여요.",
        selectors: [".simulation-speed-row"],
        placement: "bottom",
      },
      {
        id: "atlas-chat",
        action: "atlas-open-chat",
        handoff: "atlas",
        requires: ".chat-dock-handle",
        title: "저는 여기에 있어요",
        body: "아래 사다리꼴 버튼을 누르면 저를 볼 수 있어요. 천체를 보다가 궁금한 것이 생기면 언제든 물어보세요.",
        selectors: [".chat-dock-handle"],
        dim: true,
        placement: "top",
      },
      {
        id: "utilities",
        title: "자주 쓰는 버튼은 여기에 모여 있어요",
        body: "Codex는 천체 도감이고, Constellation은 다른 사람이 찍은 장면을 보는 곳이에요. 이 안내는 ‘설정’에서 언제든 다시 볼 수 있어요.",
        selectors: [".music-trigger", ".codex-trigger", ".community-trigger", ".settings-trigger", ".atlas-control-label"],
        joined: true,
        showLabels: true,
        dim: true,
        placement: "top",
      },
      {
        id: "mode-switch",
        action: "universe-mode-switch",
        finishOnAction: true,
        title: "이제 가고 싶은 곳을 골라 보세요",
        body: "밤하늘을 보거나, 우주선을 몰거나, 우주의 역사를 따라갈 수 있어요. 아이콘에 마우스를 올리면 이름이 나오고, 처음 가는 곳에서는 제가 다시 안내해 드릴게요.",
        next: "마치기",
        selectors: [".mode-switch"],
        placement: "right",
      },
    ],
  },

  "solar:interstellar": {
    mode,
    label: "성간우주 안내",
    steps: [
      {
        id: "interstellar",
        title: "성간우주로 나왔어요",
        body: "위쪽 메뉴에서 다른 항성계와 성단, 성운을 고를 수 있어요. 행성이 있는 항성계는 고른 뒤 끝까지 확대하면 안으로 들어가요.\n돌아가려면 ‘태양계로 복귀’를 누르세요.",
        selectors: [".body-navigation"],
        placement: "bottom-center",
      },
    ],
  },

  "solar:stellar": {
    mode,
    label: "항성계 안내",
    steps: [
      {
        id: "stellar",
        title: "다른 항성계에 들어왔어요",
        body: "이 별을 도는 행성을 위쪽 메뉴에서 고를 수 있어요. 끝까지 축소하면 성간우주로 돌아가요.",
        selectors: [".body-navigation"],
        placement: "bottom-center",
      },
    ],
  },

  "solar:cosmic": {
    mode,
    label: "관측 가능한 우주 안내",
    steps: [
      {
        id: "cosmic",
        title: "은하들의 세계까지 나왔어요",
        body: "수많은 은하가 모여 거대한 구조를 이루고 있어요. 왼쪽 막대의 아이콘을 누르면 보는 범위가 바뀌어요.\n돌아가려면 위쪽의 ‘우리은하로 돌아가기’를 누르세요.",
        selectors: [".zoom-control"],
        placement: "right",
      },
    ],
  },
};

export function resolve({ universe }, { paused }) {
  // 도중에 멈춘 기본 안내가 있으면 축소해 둔 채 창을 닫았어도 그 안내부터 잇는다
  if (universe?.spaceId !== NEARBY_SPACE_ID || paused("solar:main")) return "solar:main";
  if (universe.interstellarLevel === "universe") return "solar:cosmic";
  return universe.stellarSystemId ? "solar:stellar" : "solar:interstellar";
}

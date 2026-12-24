export const mode = "community";
export const label = "Constellation";

export const avoidSelectors = [".c-side", ".c-rail", ".community-trigger"];

export const scenarios = {
  "community:main": {
    mode,
    label: "Constellation 안내",
    steps: [
      {
        id: "community-feed",
        title: "다른 사람이 찍은 우주를 만나는 곳이에요",
        body: "마음에 드는 장면을 누르면 자세히 볼 수 있어요. 3D 화면으로 돌아가려면 ‘Solar Atlas’를 누르세요.",
        selectors: [".c-side li:last-child > .c-nav-item", ".community-trigger"],
        firstMatchOnly: true,
        placement: "right",
      },
      {
        id: "community-create",
        title: "내가 찍은 장면도 올릴 수 있어요",
        body: "‘만들기’를 누르면 찍는 방법이 나와요. 구경은 누구나 할 수 있고, 올리거나 댓글을 남기려면 로그인이 필요해요.",
        selectors: [".c-side a[href$='/constellation/new']"],
        placement: "right",
      },
    ],
  },

  "community:post": {
    mode,
    label: "게시물 안내",
    steps: [
      {
        id: "community-post",
        requires: ".c-shell article.detail .scene-actions .open-sky",
        title: "이 장면 속으로 들어갈 수 있어요",
        body: "파란 버튼을 누르면 찍은 순간의 화면이 그대로 열려요. ‘이 장면에서 출발’을 누르면 내 장면으로 이어서 찍을 수 있어요.",
        selectors: [".c-shell article.detail .scene-actions .open-sky"],
        placement: "bottom-center",
      },
    ],
  },
};

export function resolve({ communityPostOpen }) {
  return communityPostOpen ? "community:post" : "community:main";
}

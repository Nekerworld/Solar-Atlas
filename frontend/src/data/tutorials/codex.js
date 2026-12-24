// 도감은 최상위 층 <dialog>라서 안내 카드도 그 안에 띄운다(ModeTutorialOverlay)
export const mode = "codex";
export const label = "Codex";

export const avoidSelectors = [".atlas-codex .atlas-modal-nav"];

export const scenarios = {
  "codex:main": {
    mode,
    label: "Codex 안내",
    steps: [
      {
        id: "codex-open-entry",
        action: "codex-open-entry",
        title: "궁금한 천체를 눌러 보세요",
        body: "왼쪽에서 분류를 고르거나, 위쪽 검색 칸에 이름을 적어 찾을 수 있어요.",
        doneTitle: "자세한 자료가 열렸어요",
        done: "사진과 설명을 읽을 수 있어요. ‘유니버스 모드에서 보기’가 있으면 그 천체가 있는 곳으로 바로 갈 수 있어요.",
        selectors: [".atlas-codex .atlas-modal-nav"],
        panelSelector: ".atlas-codex .codex-entry-identity .codex-back, .atlas-codex .article-focus",
        placement: "bottom-right",
      },
    ],
  },
};

export const resolve = () => "codex:main";

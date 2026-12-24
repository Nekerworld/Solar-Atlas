// 대화창을 처음 펼쳤을 때 나온다. 유니버스 안내의 ‘저는 여기에 있어요’ 단계에서 열었다면 창을 접은 뒤 유니버스 안내가 이어진다.
export const mode = "atlas";
export const label = "아틀라스";

export const avoidSelectors = ["#atlas-chat-stack"];

export const scenarios = {
  "atlas:main": {
    mode,
    label: "아틀라스 안내",
    steps: [
      {
        id: "atlas-ask",
        action: "atlas-ask",
        title: "여기에 궁금한 것을 적어 보세요",
        body: "지금 보고 있는 천체를 제가 알고 있어서 ‘여기는 얼마나 추워?’처럼 물어보셔도 돼요. 새 대화에는 예시 질문도 있어요.",
        doneTitle: "질문을 보냈어요",
        done: "답변에는 참고한 자료를 함께 보여 드려요. 답변 속 주황색 이름을 누르면 그곳으로 바로 이동해요.",
        selectors: ["#atlas-chat-stack .chat-composer"],
        placement: "top-right",
      },
      {
        id: "atlas-fold",
        action: "atlas-fold-chat",
        finishOnAction: true,
        title: "다 보셨으면 저를 접어 두세요",
        body: "사다리꼴 버튼을 다시 누르면 창이 접혀요. 접어 둔 동안 답변을 준비하거나 새 답변이 오면 버튼이 주황색으로 바뀌어요.",
        selectors: [".chat-dock-handle"],
        placement: "top-right",
      },
    ],
  },
};

export const resolve = () => "atlas:main";

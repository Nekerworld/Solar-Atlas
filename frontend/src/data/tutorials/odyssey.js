import { boundKey as key } from "../keyNames";
import { preferences } from "../preferences";

export const mode = "odyssey";
export const label = "오디세이";

export const avoidSelectors = [
  ".odyssey-view .aim", ".odyssey-view .css-cockpit-hud", ".odyssey-view .flight-hud .hud-box", ".odyssey-view .takeoff-cue",
  ".odyssey-view .land-prompt", ".odyssey-view .photo-hud", ".odyssey-view .map-panel", ".odyssey-view .flight-catalog",
];

const moveKeys = () => ["forward", "left", "reverse", "right"].map(key).join(" ");

// 키 이름이 들어가는 문구는 getter로 둔다: 설정에서 키를 바꾸면 안내도 바뀐다
export const scenarios = {
  "odyssey:main": {
    mode,
    label: "오디세이 안내",
    steps: [
      {
        id: "odyssey-thrust",
        action: "odyssey-thrust",
        get title() { return `화면을 누른 뒤 ${key("forward")} 키로 달려 보세요`; },
        get body() { return `화면을 눌러야 조종이 시작돼요. ${key("forward")} 키를 누르고 있으면 점점 빨라지고, ${key("brake")} 키를 누르면 멈춰요.`; },
        placement: "top-right",
      },
      {
        id: "odyssey-boost",
        action: "odyssey-boost",
        title: "부스터로 속도를 내 보세요",
        get body() {
          return preferences.boostToggle
            ? `${key("boost")} 키를 한 번 누르면 켜지고, 다시 누르면 꺼져요.`
            : `${key("boost")} 키를 누르고 있는 동안 켜져요.`;
        },
        placement: "top-right",
      },
      {
        id: "odyssey-takeoff",
        action: "odyssey-takeoff",
        title: "이제 날아올라 보세요",
        get body() { return `계속 달려서 ‘이륙 가능’이 뜨면 마우스를 위로 움직이거나 ${key("pitchUp")} 키를 누르세요. 공중에서도 마우스로 방향을 바꿔요.`; },
        placement: "top-right",
      },
      {
        id: "odyssey-keys",
        title: "나머지 조작은 비행 메뉴에 있어요",
        get body() { return `Esc 키를 누르면 전체 조작표가 나와요. 자주 쓰는 키는 시점을 바꾸는 ${key("view")}, 지도를 여는 ${key("map")}, 천체 카탈로그를 여는 ${key("catalog")}예요.\n대기권을 벗어나면 워프하는 방법을 알려 드릴게요.`; },
        placement: "top-right",
      },
    ],
  },

  "odyssey:spaceWarp": {
    mode,
    label: "워프 안내",
    steps: [
      {
        id: "odyssey-warp",
        action: "odyssey-warp",
        title: "이제 다른 천체로 워프할 수 있어요",
        get body() { return `천체의 이름표를 화면 가운데에 맞추면 ‘${key("warp")} 워프’ 표시가 떠요. 그때 ${key("warp")} 키를 1.5초 동안 누르면 그 천체까지 날아가요. 도중에 멈추려면 ${key("brake")} 키를 누르세요.`; },
        placement: "top-right",
      },
    ],
  },

  "odyssey:approach": {
    mode,
    label: "착륙 안내",
    steps: [
      {
        id: "odyssey-landing",
        title: "땅에 가까워지고 있어요",
        get body() { return `${key("land")} 키를 길게 누르면 저절로 수직 착륙해요. 활주하며 내리려면 화면에 나오는 수직 속도를 7 m/s 아래로 유지하세요.`; },
        placement: "top-right",
      },
    ],
  },

  "odyssey:photoMode": {
    mode,
    label: "사진 모드 안내",
    steps: [
      {
        id: "odyssey-photo",
        title: "카메라를 자유롭게 옮길 수 있어요",
        get body() { return `${moveKeys()} 키로 움직이고 숫자 1부터 5까지로 필터를 바꿔요. ${key("brake")} 키로 찍고, ${key("photo")} 키로 비행에 돌아가요.`; },
        placement: "top-right",
      },
    ],
  },
};

export function resolve({ odysseyPhase, odyssey }, { mainFirst }) {
  if (odysseyPhase) return `odyssey:${odysseyPhase}`;
  if (mainFirst("odyssey:main")) return "odyssey:main";
  if (odyssey.photoMode) return "odyssey:photoMode";
  // 이륙해서 올라갈 때는 착륙을 안내하지 않는다
  if (odyssey.approachActive && odyssey.descending) return "odyssey:approach";
  return odyssey.inSpaceWarpReady ? "odyssey:spaceWarp" : "odyssey:main";
}

import { preferences } from "./preferences";

// 키 코드(event.code) → 화면에 보여 줄 이름. 비행 메뉴와 튜토리얼이 함께 쓴다
const KEY_NAMES = { Space: "Space", ShiftLeft: "Shift", ShiftRight: "Shift", CapsLock: "Caps Lock", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", ControlLeft: "Ctrl", AltLeft: "Alt", Tab: "Tab", Enter: "Enter" };
const keyName = (code) => KEY_NAMES[code] || code?.replace(/^Key|^Digit/, "") || "—";
// 지금 설정된 키의 이름(설정에서 바꾸면 따라 바뀐다)
export const boundKey = (action) => keyName(preferences.bindings[action]);

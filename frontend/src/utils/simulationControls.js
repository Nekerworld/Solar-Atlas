import { preferences } from "../data/preferences";
// Display bands describe the existing slider, not physical time multipliers.
export function clampSpeed(value) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.25;
}
export function speedLabel(value) {
  const speed = clampSpeed(value);
  if (speed === 0) return "⏸";
  if (speed <= 0.2) return "x1";
  if (speed <= 0.4) return "x2";
  if (speed <= 0.6) return "x3";
  if (speed <= 0.8) return "x4";
  return "x5";
}
export function adjustSpeed(value, direction) {
  return clampSpeed(Math.round((clampSpeed(value) + direction * 0.05) * 1000) / 1000);
}
export function timeShortcutForCode(code, key) {
  if (code === "Space" || key === " " || code === preferences.bindings.pause) return "pause";
  const digit = /^(?:Digit|Numpad)([1-5])$/.exec(code);
  return digit ? Number(digit[1]) : undefined;
}

export function timeShortcutForEvent(event) {
  if (event.repeat || event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
      event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return undefined;
  const shortcut = timeShortcutForCode(event.code, event.key);
  if (shortcut === undefined) return undefined;
  const path = event.composedPath?.() || [event.target];
  // Space·1~5는 시간 조작 전용. 버튼 포커스에는 막지 않고, 글 입력·대화상자만 제외한다.
  const typing = path.some((element) => {
    if (element?.isContentEditable || element?.closest?.("[inert],dialog[open]")) return true;
    const field = element?.closest?.("input,textarea,select,[role='textbox'],[role='combobox']");
    if (!field) return false;
    if (field.matches?.("input[type='range'],input[type='checkbox'],input[type='radio'],input[type='button'],input[type='submit']")) {
      return false;
    }
    return true;
  });
  return typing ? undefined : shortcut;
}

export function acceptsPauseShortcut(event) {
  return timeShortcutForEvent(event) === "pause";
}

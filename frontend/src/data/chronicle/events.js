// 사건 중심 챕터 도우미.
//  ev(...)   : 사건. window(사건 뒤 재생 길이), lead(사건 앞 재생 길이)를 "30m"·"2h"·"3d"로 준다.
//  skip(...) : 재생하지 않는 구간. 전환 카드에 note가 표시된다. sweep: true면 궤적선만 짧게 훑는다.
// 사건 중심으로 옮긴 임무는 stage에 events: true를 둔다(데이터 검사 테스트의 대상).
import { jdOf, parseDuration } from "../../utils/missionClock";

export const ev = (id, title, start, engine, view, text, extra = {}) =>
  ({ id, title, start, engine, view, text, window: "30m", ...extra });

export const skip = (id, title, start, extra = {}) =>
  ({ id, title, start, engine: extra.engine ?? "deep", view: extra.view ?? "system", text: extra.note ?? "", skip: true, ...extra });

// 기본 사건 창 길이(일): 엔진·화면별. 데이터 검사에서 이 값의 2배를 넘으면 실패한다.
export const DEFAULT_WINDOWS = {
  pad: parseDuration("15m"), ascent: parseDuration("15m"), orbit: parseDuration("50m"), globe: parseDuration("40m"),
  craft: parseDuration("40m"), moon: parseDuration("2h"), earthrise: parseDuration("20m"), lookback: parseDuration("2h"),
  system: parseDuration("12h"), window: parseDuration("12h"),
};
export const windowLimit = chapter => DEFAULT_WINDOWS[chapter.view.startsWith("window:") ? "window" : chapter.view] ?? parseDuration("12h");

// 아직 사건 중심으로 옮기지 않은 임무의 임시 규칙:
// 지구 궤도(발사 무대)에서 3시간보다 긴 챕터는 사건 순간부터 40분만, 끝이 정해진 긴 챕터는 마지막 40분만.
const LEGACY_WINDOW = "40m";
export function legacyEventChapters(stage, endJd) {
  if (stage.events) return stage.chapters;
  const list = stage.chapters;
  return list.map((chapter, i) => {
    if (chapter.engine !== "launch" || chapter.window) return chapter;
    const start = jdOf(chapter.start);
    if (chapter.until) {
      const end = chapter.until === "end" ? endJd : jdOf(chapter.until);
      return end - start > 0.125 ? { ...chapter, start: end - parseDuration(LEGACY_WINDOW), window: LEGACY_WINDOW, until: undefined } : chapter;
    }
    const next = list[i + 1] ? jdOf(list[i + 1].start) : endJd;
    return next - start > 0.125 ? { ...chapter, window: LEGACY_WINDOW } : chapter;
  });
}

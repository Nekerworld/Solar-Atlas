import { describe, expect, it } from "vitest";
import { isHandheld } from "../../src/utils/handheld";

const media = (...on) => query => on.includes(query);
const COARSE = "(pointer: coarse)", FINE = "(any-pointer: fine)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";

describe("휴대폰·태블릿 구분", () => {
  it("휴대폰과 태블릿을 알아본다", () => {
    expect(isHandheld({ userAgent: "Mozilla/5.0 (Linux; Android 15; SM-S921N) Chrome/140.0 Mobile Safari/537.36", maxTouchPoints: 5 }, media(COARSE))).toBe(true);
    expect(isHandheld({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", maxTouchPoints: 5 }, media(COARSE))).toBe(true);
    expect(isHandheld({ userAgent: MAC, maxTouchPoints: 5 }, media(COARSE))).toBe(true); // 아이패드
    expect(isHandheld({ userAgent: "Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0 Safari/537.36", maxTouchPoints: 5 }, media(COARSE))).toBe(true); // 데스크톱 사이트로 연 갤럭시 탭
  });

  it("PC와 터치 노트북에는 알리지 않는다", () => {
    expect(isHandheld({ userAgent: WINDOWS, maxTouchPoints: 0 }, media(FINE))).toBe(false);
    expect(isHandheld({ userAgent: WINDOWS, maxTouchPoints: 10 }, media(COARSE, FINE))).toBe(false);
    expect(isHandheld({ userAgent: MAC, maxTouchPoints: 0 }, media(FINE))).toBe(false);
  });
});

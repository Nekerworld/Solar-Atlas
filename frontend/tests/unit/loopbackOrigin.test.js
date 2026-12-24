import { describe, expect, it } from "vitest";
import { sameSiteApiOrigin } from "../../src/api/loopbackOrigin";

describe("sameSiteApiOrigin", () => {
  it("API의 루프백 이름을 페이지와 같게 맞춘다", () => {
    expect(sameSiteApiOrigin("http://127.0.0.1:8000", "localhost")).toBe("http://localhost:8000");
    expect(sameSiteApiOrigin("http://localhost:8000", "127.0.0.1")).toBe("http://127.0.0.1:8000");
  });
  it("이미 같거나 루프백이 아니면 그대로 둔다", () => {
    expect(sameSiteApiOrigin("http://127.0.0.1:8000", "127.0.0.1")).toBe("http://127.0.0.1:8000");
    expect(sameSiteApiOrigin("https://api.example.com", "localhost")).toBe("https://api.example.com");
    expect(sameSiteApiOrigin("http://127.0.0.1:8000", "atlas.example.com")).toBe("http://127.0.0.1:8000");
    expect(sameSiteApiOrigin("not a url", "localhost")).toBe("not a url");
  });
});

import { describe, expect, it } from "vitest";
import { COMMUNITY_PREFIX, PRODUCTION_API, communityProxy, communityTarget, localCookie } from "../../communityProxy";

describe("개발 서버의 Constellation 프록시", () => {
  it("설정이 없으면 배포 서버, local이면 로컬 백엔드를 쓴다", () => {
    expect(communityTarget(undefined)).toBe(PRODUCTION_API);
    expect(communityTarget("http://127.0.0.1:8011/")).toBe("http://127.0.0.1:8011");
    expect(communityTarget("local")).toBeNull();
    expect(communityProxy(null)).toEqual({});
  });
  it("커뮤니티 API만 배포 서버로 넘긴다", () => {
    const proxy = communityProxy(PRODUCTION_API);
    expect(Object.keys(proxy)).toEqual([`${COMMUNITY_PREFIX}/api/v1/`]);
    expect(proxy[`${COMMUNITY_PREFIX}/api/v1/`].rewrite(`${COMMUNITY_PREFIX}/api/v1/feed/?page=2`)).toBe("/api/v1/feed/?page=2");
  });
  it("배포 서버의 로그인 쿠키를 http 개발 주소에 맞춘다", () => {
    expect(localCookie("atlas_refresh=abc; expires=Wed, 30 Dec 2026 00:00:00 GMT; HttpOnly; Max-Age=604800; Path=/api/v1/accounts/; SameSite=None; Secure"))
      .toBe("atlas_refresh=abc; expires=Wed, 30 Dec 2026 00:00:00 GMT; HttpOnly; Max-Age=604800; Path=/__constellation/api/v1/accounts/; SameSite=Lax");
  });
});

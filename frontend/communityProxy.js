// 개발 서버에서 Constellation(글·댓글·계정)을 배포 서버의 것으로 쓰게 하는 Vite 프록시 설정.
// 브라우저는 개발 서버 자신에게 요청하고 Vite가 배포 서버로 넘기므로, 배포 서버의 CORS 허용 목록에
// localhost를 넣지 않아도 되고 갱신 토큰 쿠키도 같은 사이트 쿠키로 오간다.
export const COMMUNITY_PREFIX = "/__constellation";
export const PRODUCTION_API = "https://backend-production-2b7b8047.up.railway.app";

/** 개발 서버가 쓸 Constellation 서버 주소. "local"이면 null(로컬 백엔드의 DB를 쓴다). */
export function communityTarget(setting) {
  const value = (setting || PRODUCTION_API).trim().replace(/\/$/, "");
  return value === "local" ? null : value;
}

/** 배포 서버의 쿠키(Secure, SameSite=None, /api/v1/accounts/)를 http 개발 주소에서 저장되는 꼴로 바꾼다. */
export function localCookie(cookie) {
  return cookie
    .replace(/;\s*Secure/gi, "")
    .replace(/;\s*Domain=[^;]*/gi, "")
    .replace(/;\s*SameSite=[^;]*/gi, "; SameSite=Lax")
    .replace(/;\s*Path=(\/[^;]*)/gi, (_, path) => `; Path=${COMMUNITY_PREFIX}${path}`);
}

export function communityProxy(target) {
  if (!target) return {};
  return {
    [`${COMMUNITY_PREFIX}/api/v1/`]: {
      target,
      changeOrigin: true,
      rewrite: path => path.slice(COMMUNITY_PREFIX.length),
      configure(proxy) {
        proxy.on("proxyRes", response => {
          const cookies = response.headers["set-cookie"];
          if (cookies) response.headers["set-cookie"] = cookies.map(localCookie);
        });
      },
    },
  };
}

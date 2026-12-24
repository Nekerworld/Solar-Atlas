// 개발 환경에서 페이지와 API 서버의 루프백 이름을 맞춘다.
// localhost와 127.0.0.1은 브라우저에게 서로 다른 사이트라, 페이지가 localhost:5173이고 API가 127.0.0.1:8000이면
// SameSite=Lax 갱신 토큰 쿠키가 저장되지도 보내지지도 않는다(새로고침·5분 뒤 갱신에서 로그아웃된다).
// 둘 다 루프백 주소일 때만 API 쪽 이름을 페이지 이름으로 바꾼다. 운영 도메인은 건드리지 않는다.
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function sameSiteApiOrigin(apiUrl, pageHostname) {
  try {
    const api = new URL(apiUrl);
    if (!LOOPBACK.has(api.hostname) || !LOOPBACK.has(pageHostname) || api.hostname === pageHostname) return apiUrl;
    api.hostname = pageHostname;
    return api.origin;
  } catch {
    return apiUrl;
  }
}

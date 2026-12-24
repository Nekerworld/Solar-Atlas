"""로그인 토큰 전달 방식.

갱신(refresh) 토큰은 HttpOnly 쿠키로만 주고받는다. 자바스크립트가 읽을 수 없으니 XSS가 생겨도 토큰을 훔쳐
다른 곳에서 로그인 상태를 이어 갈 수 없다. 접근(access) 토큰은 5분짜리라 응답 본문으로 주고 프런트는 메모리에만 둔다.

쿠키로 인증하는 엔드포인트는 CSRF 대상이 되므로, 토큰을 다루는 요청에는 사용자 정의 헤더(X-Atlas-Client)를
요구한다. 다른 사이트의 폼이나 단순 요청은 이 헤더를 붙일 수 없고, 붙이려면 CORS 사전 요청을 거쳐야 하는데
허용 목록(DJANGO_CORS_ORIGINS)에 없는 출처는 거기서 막힌다.
"""
from django.conf import settings
from rest_framework import permissions
from rest_framework.exceptions import AuthenticationFailed, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle, SimpleRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

COOKIE = 'atlas_refresh'
COOKIE_PATH = '/api/v1/accounts/'
CLIENT_HEADER = 'HTTP_X_ATLAS_CLIENT'


def require_client_header(request):
    if request.META.get(CLIENT_HEADER) != '1':
        raise PermissionDenied('Solar Atlas 앱에서 보낸 요청이 아닙니다.')


def set_refresh_cookie(response, token):
    response.set_cookie(
        COOKIE, token,
        max_age=int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds()),
        path=COOKIE_PATH, httponly=True,
        secure=settings.COMMUNITY_COOKIE_SECURE, samesite=settings.COMMUNITY_COOKIE_SAMESITE,
    )


def clear_refresh_cookie(response):
    response.delete_cookie(COOKIE, path=COOKIE_PATH, samesite=settings.COMMUNITY_COOKIE_SAMESITE)


def refresh_from(request):
    # 쿠키가 기본이다. 본문의 refresh는 이전 버전(localStorage 보관)에서 넘어오는 한 번만 받아 쿠키로 옮긴다.
    return request.COOKIES.get(COOKIE) or request.data.get('refresh') or ''


class LoginAttemptThrottle(SimpleRateThrottle):
    """같은 아이디로 들어오는 로그인 시도 제한. IP 제한(community_login)만으로는 여러 IP에서 한 계정을 노리는
    대입 공격을 막지 못한다. 아이디는 소문자로 묶어 대소문자를 바꿔 피해 가지 못하게 한다."""
    scope = 'community_login_user'

    def get_cache_key(self, request, view):
        username = str(request.data.get('username', '')).strip().lower()[:150]
        return self.cache_format % {'scope': self.scope, 'ident': username} if username else None

    def throttle_success(self):
        # 성공한 로그인은 세지 않는다. 실패만 record_failure로 쌓는다.
        return True

    def record_failure(self, request):
        key = self.get_cache_key(request, None)
        if key:
            history = [t for t in self.cache.get(key, []) if t > self.timer() - self.duration]
            self.cache.set(key, [self.timer(), *history], self.duration)


class Login(TokenObtainPairView):
    throttle_classes = [ScopedRateThrottle, LoginAttemptThrottle]
    throttle_scope = 'community_login'

    def post(self, request, *args, **kwargs):
        require_client_header(request)
        try:
            response = super().post(request, *args, **kwargs)
        except AuthenticationFailed:
            LoginAttemptThrottle().record_failure(request)
            raise
        set_refresh_cookie(response, response.data.pop('refresh'))
        return response


class Refresh(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'community_refresh'

    def post(self, request):
        require_client_header(request)
        serializer = TokenRefreshSerializer(data={'refresh': refresh_from(request)})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, InvalidToken, ValidationError):
            response = Response({'detail': '로그인이 만료되었어요. 다시 로그인해 주세요.'}, status=401)
            clear_refresh_cookie(response)
            return response
        data = dict(serializer.validated_data)
        response = Response({'access': data['access']})
        set_refresh_cookie(response, data.get('refresh') or refresh_from(request))
        return response


class Logout(APIView):
    """접근 토큰이 이미 만료됐어도 로그아웃은 되어야 하므로 쿠키의 갱신 토큰만으로 처리한다."""
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        require_client_header(request)
        try:
            RefreshToken(refresh_from(request)).blacklist()
        except (TokenError, TypeError):
            pass  # 이미 만료되었거나 없는 토큰이어도 쿠키는 지운다
        response = Response(status=204)
        clear_refresh_cookie(response)
        return response

"""대화 기록의 주인(로그인한 계정)을 요청에서 알아낸다.

로그인하지 않은 요청은 주인이 없다(None). Authorization 헤더가 있는데 토큰이 틀리거나
만료됐으면 InvalidOwner를 던져 401로 돌려준다. 그러면 브라우저가 토큰을 갱신해 다시 보낸다.
"""
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken


class InvalidOwner(Exception):
    pass


INVALID_TOKEN = {"error": {"code": "token_not_valid", "message": "로그인이 만료됐어요. 다시 시도해 주세요."}}


def owner_id(request):
    if hasattr(request, "_solar_owner"):
        return request._solar_owner
    header = request.META.get("HTTP_AUTHORIZATION", "")
    if not header:
        request._solar_owner = None
        return None
    scheme, _, raw = header.partition(" ")
    try:
        if scheme != "Bearer" or not raw.strip():
            raise TokenError("bad header")
        user_id = AccessToken(raw.strip()).get("user_id")
        request._solar_owner = int(user_id)
    except (TokenError, TypeError, ValueError):
        raise InvalidOwner from None
    return request._solar_owner

"""외부 서비스 키. 브라우저 설정창에서 넣은 키(요청 헤더)를 먼저 쓰고, 없으면 서버 .env 값을 쓴다.

헤더 키는 그 요청 처리 중에만 쓰고 저장하거나 로그에 남기지 않는다.
- gms: 아틀라스·아스테리아 답변(GMS), 헤더 X-Solar-LLM-Key
- maps: 장소 검색·경로(Google Maps Platform, 서버 호출), 헤더 X-Solar-Maps-Key
- jev: 질문 경로·되묻기 순서 판단(선택), 헤더 X-Solar-JEV-Key
"""
import os
import re
from contextvars import ContextVar

KEYS = {
    "gms": ("HTTP_X_SOLAR_LLM_KEY", ("GMS_KEY", "GMS_API_KEY")),
    "maps": ("HTTP_X_SOLAR_MAPS_KEY", ("GOOGLE_MAPS_API_KEY", "GOOGLE_PLACES_API_KEY")),
    "jev": ("HTTP_X_SOLAR_JEV_KEY", ("JEV_KEY",)),
}
HEADERS = ("x-solar-llm-key", "x-solar-maps-key", "x-solar-jev-key")
_VALID = re.compile(r"[!-~]{1,512}")
_request = {name: ContextVar(f"solar_{name}_request_key", default=None) for name in KEYS}


def server_key(name):
    return next((os.getenv(env, "").strip() for env in KEYS[name][1] if os.getenv(env, "").strip()), "")


def request_key(name):
    return _request[name].get() or ""


def key(name):
    """이 요청에 쓸 키. 설정창 입력값이 서버 값보다 앞선다."""
    return request_key(name) or server_key(name)


def status():
    """키 값은 돌려주지 않고 서버에 있는지만 알려준다."""
    return {name: {"server": bool(server_key(name))} for name in KEYS}


class RequestKeysMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        tokens = []
        for name, (header, _) in KEYS.items():
            value = (request.META.get(header) or "").strip()
            tokens.append((name, _request[name].set(value if _VALID.fullmatch(value) else None)))
        try:
            return self.get_response(request)
        finally:
            for name, token in tokens:
                _request[name].reset(token)

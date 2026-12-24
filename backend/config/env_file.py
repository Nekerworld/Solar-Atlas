"""로컬 개발용: 설정창에서 입력한 키를 저장소 루트 .env에 기록한다.

DEBUG이고 요청이 이 컴퓨터(127.0.0.1, ::1)에서 왔을 때만 쓴다. 배포 서버에서는 404로 숨긴다.
127.0.0.1 제한만으로는 같은 컴퓨터 브라우저에 열린 다른 웹사이트가 보내는 요청을 막지 못한다.
그래서 쓰기 요청은 로컬 프런트(Origin이 localhost/127.0.0.1)에서 보낸 JSON만 받는다.
JSON 본문은 CORS 사전 요청을 거치므로, 허용하지 않은 사이트는 본 요청을 보낼 수 없다.
키 값은 응답이나 로그에 남기지 않는다.
"""
import os
import re
import threading
from pathlib import Path

from django.conf import settings
from django.http import Http404
from rest_framework.decorators import api_view
from rest_framework.response import Response

ENV_FILE = Path(settings.BASE_DIR).parent / ".env"
ENV_NAMES = {
    "gms": "GMS_KEY",
    "jev": "JEV_KEY",
    "maps": "GOOGLE_MAPS_API_KEY",
    "embedding": "OPENAI_EMBEDDING_KEY",
}
_VALID = re.compile(r"[!-~]{0,512}")
_LOCAL = {"127.0.0.1", "::1"}
_LOCAL_ORIGIN = re.compile(r"http://(localhost|127\.0\.0\.1|\[::1\]):\d+")
_lock = threading.Lock()


def writable(request):
    return bool(settings.DEBUG) and request.META.get("REMOTE_ADDR") in _LOCAL


def trusted_origin(request):
    origin = request.META.get("HTTP_ORIGIN", "")
    return bool(_LOCAL_ORIGIN.fullmatch(origin)) and request.content_type == "application/json"


def write_key(name, value, path=ENV_FILE):
    """name=value 줄을 바꾸거나 끝에 붙인다. 다른 줄은 그대로 둔다."""
    line = f"{name}={value}"
    pattern = re.compile(rf"^\s*(export\s+)?{re.escape(name)}\s*=")
    with _lock:
        lines = path.read_text(encoding="utf-8").splitlines() if path.exists() else []
        for index, current in enumerate(lines):
            if pattern.match(current):
                lines[index] = line
                break
        else:
            lines.append(line)
        tmp = path.with_suffix(".env.tmp")
        tmp.write_text("\n".join(lines) + "\n", encoding="utf-8")
        os.replace(tmp, path)
    # 서버를 다시 켜지 않아도 바로 쓰이게 한다.
    if value:
        os.environ[name] = value
    else:
        os.environ.pop(name, None)


@api_view(["POST"])
def save_env_key(request):
    if not writable(request):
        raise Http404
    if not trusted_origin(request):
        return Response({"error": "forbidden_origin"}, status=403)
    key_id = request.data.get("key")
    value = request.data.get("value", "")
    if key_id not in ENV_NAMES or not isinstance(value, str) or not _VALID.fullmatch(value.strip()):
        return Response({"error": "invalid_key"}, status=400)
    write_key(ENV_NAMES[key_id], value.strip())
    return Response({"saved": True, "key": key_id, "env": ENV_NAMES[key_id]})

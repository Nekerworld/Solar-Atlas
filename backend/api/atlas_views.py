import gzip
import hashlib
import json
import math
from uuid import UUID

from django.db import connection, transaction
from django.db.models import Q
from django.http import HttpResponse, HttpResponseNotModified, JsonResponse
from django.utils import timezone
from django.utils.cache import patch_vary_headers
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods

from .models import AtlasCatalogRow, AtlasObjectRecord, AtlasSeedVersion, SandboxSlot

# 카탈로그 JSON(+gzip) 프로세스 메모리 캐시: 매 요청 ORM 역직렬화/직렬화를 피하기 위해 최대 8개 섹션 조합만 보관
_CATALOG_CACHE = {}
_CATALOG_CACHE_MAX = 8
_CATALOG_CACHE_CONTROL = "public, max-age=300, stale-while-revalidate=3600"


def _build_catalog_payload(kinds):
    # ORM JSONField(json.loads→json.dumps) 왕복 비용(~4초)을 없애기 위해 DB의 payload JSON 문자열을 직접 조립하고
    # gzip 바이트까지 한 번에 사전 압축해 둔다.
    table = connection.ops.quote_name(AtlasCatalogRow._meta.db_table)
    group_col = connection.ops.quote_name("group")
    placeholders = ", ".join(["%s"] * len(kinds))
    buckets = {kind: [] for kind in kinds}
    with connection.cursor() as cursor:
        cursor.execute(
            f"SELECT kind, {group_col}, payload FROM {table} "
            f"WHERE kind IN ({placeholders}) ORDER BY kind, position",
            list(kinds),
        )
        for kind, group, payload in cursor:
            if isinstance(payload, memoryview):
                payload = payload.tobytes().decode("utf-8")
            elif isinstance(payload, bytes):
                payload = payload.decode("utf-8")
            payload_json = (
                payload
                if isinstance(payload, str)
                else json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
            )
            buckets[kind].append(
                f"[{json.dumps(group, ensure_ascii=False, separators=(',', ':'))},{payload_json}]"
            )
    body = "{" + ",".join(
        f"{json.dumps(k)}:[{','.join(buckets[k])}]" for k in kinds
    ) + "}"
    raw_bytes = body.encode("utf-8")
    gz_bytes = gzip.compress(raw_bytes, compresslevel=6)
    return raw_bytes, gz_bytes


def _etag_matches(header_value, etag):
    # 쉼표로 구분된 If-None-Match 목록에서 와일드카드(*) 및 약한 ETag(W/ 접두어)까지 허용해 비교한다.
    if not header_value:
        return False
    for candidate in header_value.split(","):
        token = candidate.strip()
        if token == "*":
            return True
        if token.startswith("W/"):
            token = token[2:].strip()
        if token == etag:
            return True
    return False


@require_GET
def catalog(request, section=None):
    sections = {"clusters": ("clusters",), "extended": ("exoplanets", "compact")}
    if section is not None and section not in sections:
        return JsonResponse({"error": "Unknown Atlas catalog section."}, status=404)
    kinds = sections[section] if section is not None else ("clusters", "exoplanets", "compact")
    versions = dict(
        AtlasSeedVersion.objects.filter(kind__in=kinds).values_list("kind", "digest")
    )
    if len(versions) != len(kinds):
        return JsonResponse({"error": "Atlas catalog has not been seeded."}, status=503)
    # 시드 버전(digest)과 행 개수를 함께 캐시 키로 써서 시드 재적재/행 추가 시 즉시 새 ETag·페이로드를 생성한다.
    row_count = AtlasCatalogRow.objects.filter(kind__in=kinds).count()
    cache_key = (section or "all", tuple(sorted(versions.items())), row_count)
    entry = _CATALOG_CACHE.get(cache_key)
    if entry is None:
        digest = hashlib.sha256(repr(cache_key).encode("utf-8")).hexdigest()[:16]
        etag = f'"{digest}"'
        raw_bytes, gz_bytes = _build_catalog_payload(kinds)
        if len(_CATALOG_CACHE) >= _CATALOG_CACHE_MAX:
            _CATALOG_CACHE.pop(next(iter(_CATALOG_CACHE)))
        entry = (etag, raw_bytes, gz_bytes)
        _CATALOG_CACHE[cache_key] = entry
    etag, raw_bytes, gz_bytes = entry
    # 클라이언트가 같은 ETag를 갖고 있으면 본문 전송 없이 304로 ~5ms 만에 응답한다.
    if _etag_matches(request.headers.get("If-None-Match", ""), etag):
        response = HttpResponseNotModified()
        response["ETag"] = etag
        response["Cache-Control"] = _CATALOG_CACHE_CONTROL
        patch_vary_headers(response, ("Accept-Encoding",))
        return response
    # 브라우저가 gzip을 지원하면 미리 압축된 바이트를 그대로 내려 매 요청 재압축 CPU를 아낀다.
    accept_encoding = request.headers.get("Accept-Encoding", "").lower()
    if "gzip" in accept_encoding:
        response = HttpResponse(gz_bytes, content_type="application/json")
        response["Content-Encoding"] = "gzip"
    else:
        response = HttpResponse(raw_bytes, content_type="application/json")
    response["ETag"] = etag
    response["Cache-Control"] = _CATALOG_CACHE_CONTROL
    patch_vary_headers(response, ("Accept-Encoding",))
    return response


@require_GET
def surface(request, body):
    if not AtlasSeedVersion.objects.filter(kind="surface").exists():
        return JsonResponse({"error": "Surface catalog has not been seeded."}, status=503)
    rows = AtlasCatalogRow.objects.filter(kind="surface", group=body).order_by("position")
    return JsonResponse({"places": list(rows.values_list("payload", flat=True))})


def profile_for(request):
    try:
        return UUID(request.headers.get("X-Atlas-Profile", ""), version=None)
    except ValueError:
        return None


def payload_for(request, max_bytes=65536):
    if len(request.body) > max_bytes:
        return {}
    try:
        data = json.loads(request.body)
        return data if isinstance(data, dict) else {}
    except (ValueError, UnicodeError):
        return {}


@csrf_exempt
@require_http_methods(["GET", "PUT", "DELETE"])
def records(request):
    profile = profile_for(request)
    if profile is None:
        return JsonResponse({"error": "Browser profile required."}, status=400)
    rows = AtlasObjectRecord.objects.filter(profile=profile)
    if request.method == "DELETE":
        ids = payload_for(request).get("discoveryIds")
        if not isinstance(ids, list) or not 1 <= len(ids) <= 500 or any(
            not isinstance(item, str) or not 0 < len(item) <= 255 for item in ids
        ):
            return JsonResponse({"error": "Invalid discovery IDs."}, status=400)
        rows.filter(object_id__in=ids).update(discovered_at=None)
    if request.method == "PUT":
        data = payload_for(request)
        object_id = data.get("objectId")
        favorite = data.get("favorite")
        visit = data.get("visit") is True
        if not isinstance(object_id, str) or not 0 < len(object_id) <= 255 or (
            not visit and not isinstance(favorite, bool)
        ):
            return JsonResponse({"error": "Invalid object record."}, status=400)
        with transaction.atomic():
            row, _ = rows.get_or_create(profile=profile, object_id=object_id)
            updates = {}
            if isinstance(favorite, bool):
                updates["favorite"] = favorite
            if visit:
                now = timezone.now()
                rows.filter(pk=row.pk, discovered_at__isnull=True).update(discovered_at=now)
                updates["last_visited_at"] = now
            rows.filter(pk=row.pk).update(**updates)
    return JsonResponse({"records": list(rows.filter(
        Q(favorite=True) | Q(discovered_at__isnull=False)
    ).order_by("-last_visited_at", "object_id").values(
        "object_id", "favorite", "discovered_at", "last_visited_at"
    ))})


def finite(value):
    return type(value) in (int, float) and abs(value) <= 1e100 and math.isfinite(value)


def valid_body(body):
    return (
        isinstance(body, dict) and type(body.get("id")) is int
        and body.get("kind") in ("star", "planet", "moon", "blackHole", "pulsar", "comet")
        and isinstance(body.get("name"), str) and len(body["name"]) <= 200
        and isinstance(body.get("color"), str) and len(body["color"]) <= 32
        and all(finite(body.get(key)) and body[key] > 0 for key in ("mass", "radius"))
        and all(isinstance(body.get(key), list) and len(body[key]) == 3
                and all(finite(value) for value in body[key]) for key in ("position", "velocity"))
    )


def valid_snapshot(snapshot, nested=False):
    if not isinstance(snapshot, dict) or type(snapshot.get("version")) is not int:
        return False
    bodies = snapshot.get("bodies")
    if not isinstance(bodies, list) or len(bodies) > (32 if snapshot["version"] == 1 else 256) or not all(map(valid_body, bodies)):
        return False
    ids = {body["id"] for body in bodies}
    if len(ids) != len(bodies) or any(not 0 < value < 2**53 - 1 for value in ids):
        return False
    if snapshot["version"] == 1:
        return (
            snapshot.get("preset") in ("system", "binary", "collision", "empty")
            and snapshot.get("collision") in ("merge", "pass")
            and finite(snapshot.get("elapsed")) and 0 <= snapshot["elapsed"] <= 1e12
            and isinstance(snapshot.get("changed"), bool)
        )
    settings = snapshot.get("physicsSettings")
    next_id = snapshot.get("nextBodyId")
    seed = snapshot.get("randomSeed")
    return (
        snapshot["version"] == 2
        and snapshot.get("scenarioId", "empty") in (
            "system", "binary", "collision", "empty", "earthMoon", "solarMass", "threeBody", "gravityAssist",
            "marsClimate", "stellarEvolution", "blackHole", "pulsar", "ring", "galaxy"
        )
        and isinstance(settings, dict) and settings.get("collision") in ("merge", "pass", "bounce", "fragment")
        and settings.get("gravity", "direct") in ("direct", "tree")
        and isinstance(settings.get("tidalBreakup", False), bool)
        and finite(snapshot.get("elapsedYears")) and 0 <= snapshot["elapsedYears"] <= 1e12
        and type(next_id) is int and max(ids, default=0) < next_id < 2**53
        and type(seed) is int and 0 <= seed <= 0xffffffff
        and ("initialState" not in snapshot or (
            not nested and valid_snapshot(snapshot["initialState"], nested=True)
        ))
    )


@csrf_exempt
@require_http_methods(["GET", "PUT", "DELETE"])
def slots(request):
    profile = profile_for(request)
    if profile is None:
        return JsonResponse({"error": "Browser profile required."}, status=400)
    rows = SandboxSlot.objects.filter(profile=profile)
    if request.method != "GET":
        data = payload_for(request, max_bytes=1_000_000)
        name = data.get("name")
        if not isinstance(name, str) or not 0 < len(name.strip()) <= 80:
            return JsonResponse({"error": "Invalid slot name."}, status=400)
        if request.method == "DELETE":
            rows.filter(name=name.strip()).delete()
        else:
            snapshot = data.get("snapshot")
            if not valid_snapshot(snapshot):
                return JsonResponse({"error": "Invalid Sandbox snapshot."}, status=400)
            rows.update_or_create(profile=profile, name=name.strip(), defaults={"snapshot": snapshot})
    return JsonResponse({"slots": list(rows.order_by("-updated_at", "name").values(
        "name", "snapshot", "updated_at"
    ))})


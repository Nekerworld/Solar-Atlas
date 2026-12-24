from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.gzip import gzip_page
from django.views.decorators.http import require_GET

from .models import ChronicleCatalogVersion, ChronicleMission


@gzip_page
@require_GET
@transaction.atomic
def missions(request):
    version = ChronicleCatalogVersion.objects.filter(key="missions").first()
    if version is None:
        return JsonResponse({"error": "Chronicle catalog has not been seeded."}, status=503)
    rows = ChronicleMission.objects.values_list("metadata", flat=True)
    return JsonResponse({"countries": version.countries, "missions": list(rows)})


@gzip_page
@require_GET
@transaction.atomic
def mission(request, mission_id):
    row = ChronicleMission.objects.filter(pk=mission_id).first()
    if row is None:
        return JsonResponse({"error": "Chronicle mission not found."}, status=404)
    stage = None if row.stage is None else {**row.stage, "chapters": list(row.chapters.values_list("data", flat=True))}
    return JsonResponse({**row.metadata, "stage": stage})

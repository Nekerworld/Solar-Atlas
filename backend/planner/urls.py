"""/api/planner/ 아래 경로. 예전 8001 서버의 경로에서 앞의 /api만 뺀 모양이다(/api/plans → /api/planner/plans)."""
from django.urls import path

from . import views

# 다른 /api/ 경로와 맞춰 끝 슬래시가 붙은 모양을 정식 경로로 쓴다.
# 이미 배포된 프론트가 부르는 슬래시 없는 모양도 같은 뷰로 계속 받는다(리다이렉트하면 POST 본문이 사라진다).
_routes = [
    ("health", views.health),
    ("targets", views.targets),
    ("sky", views.sky),
    ("sky/bodies", views.sky_bodies),
    ("sky/orbit", views.sky_orbit),
    ("conversations", views.create_conversation),
    ("conversations/<str:conversation_id>/messages", views.post_message),
    ("conversations/<str:conversation_id>/events", views.list_events),
    ("conversations/<str:conversation_id>/events/stream", views.stream_events),
    ("plans", views.plans),
    ("plans/<str:plan_id>", views.plan_detail),
    ("logs/sessions", views.log_sessions),
    ("logs/sessions/<str:session_id>", views.log_detail),
    ("v2/asteria/turns", views.asteria_turns),
    ("v2/asteria/chats", views.asteria_chats),
    ("v2/asteria/chats/<uuid:chat_id>", views.asteria_chat_detail),
    ("v2/asteria/batches", views.asteria_batches),
    ("v2/asteria/batches/<uuid:job_id>", views.asteria_batch_detail),
    ("v2/places", views.places),
    ("v2/weather", views.weather),
    ("v2/runs", views.runs),
    ("v2/runs/<uuid:run_id>", views.run_detail),
    ("v2/site-route", views.site_route),
    ("v2/recommendation", views.recommendation),
    ("v2/courses", views.courses),
    ("v2/site-comparisons", views.site_comparisons),
    ("v2/schedules", views.schedules),
    ("v2/schedules/<uuid:schedule_id>", views.schedule_detail),
    ("v2/schedules/<uuid:schedule_id>/recheck", views.schedule_recheck),
    ("v2/schedules/<uuid:schedule_id>/ics", views.schedule_calendar),

]

urlpatterns = [entry for route, view in _routes for entry in (path(f"{route}/", view), path(route, view))]

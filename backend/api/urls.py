from django.urls import path

from config.env_file import save_env_key

from . import atlas_views, chronicle_views, views


urlpatterns = [
    path("atlas/catalog/", atlas_views.catalog),
    path("atlas/catalog/<str:section>/", atlas_views.catalog),
    path("atlas/chronicle/", chronicle_views.missions),
    path("atlas/chronicle/<slug:mission_id>/", chronicle_views.mission),
    path("atlas/surface/<str:body>/", atlas_views.surface),
    path("atlas/records/", atlas_views.records),
    path("atlas/sandbox/", atlas_views.slots),
    path("health/", views.health_check, name="health-check"),
    path("dev/env-key/", save_env_key, name="dev-env-key"),
    path("celestial-objects/", views.celestial_objects, name="celestial-objects"),
    path("chat/", views.chat, name="chat"),
    path("chat/stream/", views.chat_stream, name="chat-stream"),
    path("knowledge/search/", views.knowledge_search, name="knowledge-search"),
    path("conversations/", views.conversations, name="conversations"),
    path("conversations/<uuid:conversation_id>/", views.conversation_detail, name="conversation-detail"),
    path("conversations/<uuid:conversation_id>/turns/", views.conversation_turns, name="conversation-turns"),
]

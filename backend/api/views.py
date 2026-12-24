from django.shortcuts import get_object_or_404
from django.db.models import Q
from rest_framework.decorators import api_view
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.negotiation import DefaultContentNegotiation
from rest_framework.renderers import JSONRenderer
from rest_framework.views import APIView

from rag.gms import use_gms_key
from .chat_service import ChatError, submit_chat
from config.request_owner import INVALID_TOKEN, InvalidOwner, owner_id
from .models import Conversation
from .serializers import (ChatRequestSerializer, ChatTurnSerializer,
                          ConversationFilterSerializer, ConversationSerializer, KnowledgeSearchSerializer)


class ChatPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


@api_view(["GET"])
def health_check(request):
    import os
    from config.env_file import writable
    from config.request_keys import status
    keys = {**status(), "embedding": {"server": bool(os.getenv("OPENAI_EMBEDDING_KEY", "").strip())}}
    return Response({"status": "ok", "message": "Django API가 정상 작동합니다.", "keys": keys,
                     "env_writable": writable(request)})


@api_view(["POST"])
def chat(request):
    serializer = ChatRequestSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    try:
        data = {**serializer.validated_data, "owner_id": owner_id(request)}
    except InvalidOwner:
        return Response(INVALID_TOKEN, status=401)
    try:
        with use_gms_key(request.headers.get("X-Solar-LLM-Key")):
            payload, status = submit_chat(data)
    except ChatError as error:
        return Response(error.payload, status=error.status)
    return Response(payload, status=status)


class StreamContentNegotiation(DefaultContentNegotiation):
    def select_renderer(self, request, renderers, format_suffix=None):
        # Successful streams supply their own text/event-stream response. DRF
        # still needs a renderer for validation errors before the stream opens.
        # Accept SSE without rejecting it against the JSON error renderer.
        return renderers[0], renderers[0].media_type


class ChatStreamView(APIView):
    content_negotiation_class = StreamContentNegotiation
    renderer_classes = [JSONRenderer]

    def post(self, request):
        from .chat_stream import stream_response
        serializer = ChatRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            data = {**serializer.validated_data, "owner_id": owner_id(request)}
        except InvalidOwner:
            return Response(INVALID_TOKEN, status=401)
        with use_gms_key(request.headers.get("X-Solar-LLM-Key")):
            return stream_response(data)


chat_stream = ChatStreamView.as_view()


@api_view(["GET"])
def celestial_objects(request):
    from rag.config import IndexConfig
    from rag.dataset import read_json
    from rag.store import ChromaStore

    try:
        config = IndexConfig.from_django()
        items = read_json(config.data_dir / "celestial_objects.json")
        try:
            store = ChromaStore(config, create=False)
            indexed = set(store.profiles.get(include=[])["ids"])
        except (ValueError, OSError, RuntimeError):
            indexed = set()
        return Response({"items": [{"item_id": item["id"], "name_ko": item["name_ko"],
                                    "name_en": item.get("name_en"), "type": item["type"],
                                    "parent_id": item.get("parent_id"), "indexed": item["id"] in indexed}
                                   for item in items]})
    except (ValueError, OSError, ImportError):
        return Response({"error": {"code": "items_unavailable", "message": "천체 목록을 불러올 수 없습니다."}}, status=503)


@api_view(["POST"])
def knowledge_search(request):
    """근거 문서 조각만 찾는다. 답변은 만들지 않는다."""
    from .knowledge import search
    serializer = KnowledgeSearchSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    payload, status = search(**serializer.validated_data)
    return Response(payload, status=status)


@api_view(["GET"])
def conversations(request):
    filters = ConversationFilterSerializer(data=request.query_params)
    filters.is_valid(raise_exception=True)
    try:
        owner = owner_id(request)
    except InvalidOwner:
        return Response(INVALID_TOKEN, status=401)
    # 로그인한 계정의 대화만 보여 준다. 로그인하지 않으면 목록을 주지 않는다(대화 id를 아는 브라우저만 이어 본다).
    queryset = Conversation.objects.filter(owner_id=owner) if owner else Conversation.objects.none()
    if filters.validated_data.get("mode"):
        queryset = queryset.filter(mode=filters.validated_data["mode"])
    if filters.validated_data.get("item_id"):
        key = filters.validated_data["item_id"]
        queryset = queryset.filter(Q(item_id=key) | Q(turns__observed_item_id=key)).distinct()
    pagination = ChatPagination()
    page = pagination.paginate_queryset(queryset, request)
    return pagination.get_paginated_response(ConversationSerializer(page, many=True).data)


def owned_conversation(request, conversation_id):
    """다른 계정의 대화는 없는 대화처럼 404로 숨긴다."""
    return get_object_or_404(Conversation, id=conversation_id, owner_id=owner_id(request))


@api_view(["GET"])
def conversation_detail(request, conversation_id):
    try:
        conversation = owned_conversation(request, conversation_id)
    except InvalidOwner:
        return Response(INVALID_TOKEN, status=401)
    return Response(ConversationSerializer(conversation).data)


@api_view(["GET"])
def conversation_turns(request, conversation_id):
    try:
        conversation = owned_conversation(request, conversation_id)
    except InvalidOwner:
        return Response(INVALID_TOKEN, status=401)
    pagination = ChatPagination()
    page = pagination.paginate_queryset(conversation.turns.all(), request)
    return pagination.get_paginated_response(ChatTurnSerializer(page, many=True).data)

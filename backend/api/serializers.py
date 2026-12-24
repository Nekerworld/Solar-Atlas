import uuid

from rest_framework import serializers
from rag.identifiers import ANSWER_LANGUAGES, ITEM_ID_LIMIT, ITEM_ID_PATTERN
from rag.skills import SKILLS

from .models import ChatTurn, Conversation


class ChatRequestSerializer(serializers.Serializer):
    answer_language = serializers.ChoiceField(choices=ANSWER_LANGUAGES, default="ko")
    item_id = serializers.RegexField(ITEM_ID_PATTERN, max_length=ITEM_ID_LIMIT, required=False, allow_blank=True, default="")
    question = serializers.CharField(max_length=2000, trim_whitespace=True)
    conversation_id = serializers.UUIDField(required=False, allow_null=True)
    request_id = serializers.UUIDField(default=uuid.uuid4)
    allow_external = serializers.BooleanField(default=True)
    mode = serializers.ChoiceField(choices=Conversation.Mode.choices, default=Conversation.Mode.GLOBAL)
    # 사용자가 지금 보고 있는 화면(viewMode). 사용법 질문에서 그 화면의 안내를 먼저 고르는 데만 쓴다.
    ui_mode = serializers.RegexField(r"^[a-z]{0,20}$", required=False, allow_blank=True, default="")
    # 사용자가 + 메뉴로 고정한 스킬. 비어 있으면 아틀라스가 알아서 고른다.
    skills = serializers.ListField(child=serializers.ChoiceField(choices=list(SKILLS)), required=False, default=list, max_length=4)

    def validate(self, data):
        if data["mode"] == Conversation.Mode.ITEM and not data["item_id"]:
            raise serializers.ValidationError({"item_id": "천체 전용 대화에는 천체 ID가 필요합니다."})
        return data


class KnowledgeSearchSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=500, trim_whitespace=True)
    item_id = serializers.RegexField(ITEM_ID_PATTERN, max_length=ITEM_ID_LIMIT, required=False, allow_blank=True, default="")
    top_k = serializers.IntegerField(min_value=1, max_value=10, default=5)


class ConversationFilterSerializer(serializers.Serializer):
    item_id = serializers.RegexField(ITEM_ID_PATTERN, required=False, max_length=ITEM_ID_LIMIT)
    mode = serializers.ChoiceField(choices=Conversation.Mode.choices, required=False)


class ConversationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Conversation
        fields = ["id", "item_id", "mode", "created_at", "updated_at"]


class ChatTurnSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatTurn
        fields = ["id", "conversation_id", "request_id", "observed_item_id", "question", "allow_external",
                  "status", "result", "error_code", "created_at", "finished_at"]

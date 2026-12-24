import tempfile
import uuid
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from planner.models import PlannerBatch
from .models import Conversation


class HistoryOwnerTests(TestCase):
    """대화 기록은 계정별로 나뉜다. 다른 계정이나 비로그인 요청에는 보이지 않는다."""

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        runtime = override_settings(RAG_RUNTIME_DIR=temp.name)
        runtime.enable()
        self.addCleanup(runtime.disable)
        patcher = patch("api.chat_service.RAGService")
        patcher.start().return_value.answer.return_value = {"answer": "답이에요.", "sources": []}
        self.addCleanup(patcher.stop)
        users = get_user_model().objects
        self.alice = users.create_user("alice", password="pw-not-real-123")
        self.bob = users.create_user("bob", password="pw-not-real-123")

    def client_for(self, user=None, token=None):
        client = APIClient()
        if user or token:
            client.credentials(HTTP_AUTHORIZATION=f"Bearer {token or AccessToken.for_user(user)}")
        return client

    def ask(self, client, conversation=None):
        data = {"item_id": "Q2", "question": "질문", "request_id": str(uuid.uuid4())}
        if conversation:
            data["conversation_id"] = conversation
        return client.post("/api/chat/", data, format="json")

    def test_atlas_conversation_belongs_to_signed_in_account(self):
        alice = self.client_for(self.alice)
        cid = self.ask(alice).data["conversation_id"]
        self.assertEqual(Conversation.objects.get(id=cid).owner, self.alice)
        self.assertEqual([row["id"] for row in alice.get("/api/conversations/").data["results"]], [cid])
        bob = self.client_for(self.bob)
        self.assertEqual(bob.get("/api/conversations/").data["results"], [])
        self.assertEqual(bob.get(f"/api/conversations/{cid}/turns/").status_code, 404)
        self.assertEqual(self.ask(bob, cid).status_code, 404)
        guest = self.client_for()
        self.assertEqual(guest.get(f"/api/conversations/{cid}/").status_code, 404)
        self.assertEqual(guest.get("/api/conversations/").data["results"], [])

    def test_guest_conversation_stays_reachable_by_id_only(self):
        guest = self.client_for()
        cid = self.ask(guest).data["conversation_id"]
        self.assertIsNone(Conversation.objects.get(id=cid).owner)
        self.assertEqual(guest.get(f"/api/conversations/{cid}/").status_code, 200)
        self.assertEqual(self.client_for(self.alice).get(f"/api/conversations/{cid}/").status_code, 404)

    def test_expired_or_broken_token_asks_browser_to_refresh(self):
        response = self.ask(self.client_for(token="not-a-token"))
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.data["error"]["code"], "token_not_valid")

    def test_asteria_batches_are_listed_per_account(self):
        PlannerBatch.objects.create(id=str(uuid.uuid4()), state="completed", created_at="2026-12-20T00:00:00+00:00", owner=self.alice, result={})
        mine = PlannerBatch.objects.create(id=str(uuid.uuid4()), state="completed", created_at="2026-12-20T00:00:01+00:00", owner=self.bob, result={})
        bob = self.client_for(self.bob)
        self.assertEqual([row["id"] for row in bob.get("/api/planner/v2/asteria/batches").json()["items"]], [mine.id])
        self.assertEqual(self.client_for().get("/api/planner/v2/asteria/batches").json()["items"], [])
        other = PlannerBatch.objects.exclude(id=mine.id).get()
        self.assertEqual(bob.get(f"/api/planner/v2/asteria/batches/{other.id}").status_code, 404)
        self.assertEqual(bob.delete(f"/api/planner/v2/asteria/batches/{other.id}").status_code, 404)
        self.assertTrue(PlannerBatch.objects.filter(id=other.id).exists())

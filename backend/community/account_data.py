import json
import re

from rest_framework import generics, permissions
from rest_framework.response import Response

from .models import UserData
from .views import CommunityAPI

# 계정으로 옮기는 브라우저 기록의 키(그 밖의 키는 받지 않는다)
KEYS = re.compile(r'\A(profile|odyssey|sandboxBodies|observationSites|codexEggs|musicFavorites|interestTrail)\Z')
MAX_BYTES = 512 * 1024


class AccountData(CommunityAPI, generics.GenericAPIView):
    """GET: 내 기록 전체 {key: value}. PUT {key, value}: 한 키를 저장(value가 null이면 삭제)."""
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get(self, request):
        return Response({row.key: row.value for row in UserData.objects.filter(user=request.user)})

    def put(self, request):
        key = request.data.get('key')
        if not isinstance(key, str) or not KEYS.match(key):
            return Response({'key': '저장할 수 없는 항목입니다.'}, status=400)
        value = request.data.get('value')
        if value is None:
            UserData.objects.filter(user=request.user, key=key).delete()
            return Response(status=204)
        if len(json.dumps(value, ensure_ascii=False).encode()) > MAX_BYTES:
            return Response({'value': '기록이 너무 큽니다.'}, status=400)
        UserData.objects.update_or_create(user=request.user, key=key, defaults={'value': value})
        return Response(status=204)

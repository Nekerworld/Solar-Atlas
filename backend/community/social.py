"""Constellation 사회 기능: 저장·팔로우·알림·이벤트 관측 인증·주간 챌린지."""
from collections import Counter
from datetime import date, datetime, timedelta, timezone

from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, serializers
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from .constellation import event_catalog
from .models import EventCheckIn, Follow, Notification, ShotSave, SkyShot
from .views import CommunityAPI, ShotSerializer, shot_rows

User = get_user_model()


# ── 저장(북마크) ─────────────────────────────────────────────────────
class Save(CommunityAPI, generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, pk):
        shot = get_object_or_404(SkyShot.objects.only('id'), pk=pk)
        ShotSave.objects.get_or_create(shot=shot, user=request.user)
        return Response({'saved': True})

    def delete(self, request, pk):
        ShotSave.objects.filter(shot_id=pk, user=request.user).delete()
        return Response({'saved': False})


class MySaved(CommunityAPI, generics.ListAPIView):
    """내가 저장한 장면(저장한 순서대로). 저장은 나만 본다."""
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ShotSerializer

    def get_queryset(self):
        return shot_rows(self.request.user).filter(saves__user=self.request.user).order_by('-saves__created_at')


# ── 팔로우·사용자 요약 ────────────────────────────────────────────────
def user_summary(target, viewer):
    return {
        'username': target.username,
        'followers': target.followers.count(),
        'following': target.following.count(),
        'is_following': viewer.is_authenticated and target.followers.filter(follower=viewer).exists(),
        'is_me': viewer.is_authenticated and viewer.pk == target.pk,
    }


class UserSummary(CommunityAPI, generics.GenericAPIView):
    def get(self, request, username):
        return Response(user_summary(get_object_or_404(User, username=username), request.user))


class FollowUser(CommunityAPI, generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, username):
        target = get_object_or_404(User, username=username)
        if target.pk == request.user.pk:
            raise ValidationError({'detail': '나 자신은 팔로우할 수 없어요.'})
        Follow.objects.get_or_create(follower=request.user, followee=target)
        return Response(user_summary(target, request.user))

    def delete(self, request, username):
        target = get_object_or_404(User, username=username)
        Follow.objects.filter(follower=request.user, followee=target).delete()
        return Response(user_summary(target, request.user))


class FollowList(CommunityAPI, generics.GenericAPIView):
    """팔로워(followers) 또는 팔로잉(following) 목록. 이름만 돌려준다."""
    def get(self, request, username, relation):
        if relation not in ('followers', 'following'):
            from django.http import Http404
            raise Http404
        target = get_object_or_404(User, username=username)
        if relation == 'followers':
            names = target.followers.select_related('follower').values_list('follower__username', flat=True)
        else:
            names = target.following.select_related('followee').values_list('followee__username', flat=True)
        return Response(list(names[:200]))


# ── 알림 ──────────────────────────────────────────────────────────────
class NotificationSerializer(serializers.ModelSerializer):
    actor = serializers.CharField(source='actor.username', read_only=True)
    shot_title = serializers.CharField(source='shot.title', read_only=True, default=None)
    shot_thumbnail = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ['id', 'kind', 'actor', 'shot', 'shot_title', 'shot_thumbnail', 'excerpt', 'read', 'created_at']

    def get_shot_thumbnail(self, row):
        return ShotSerializer().get_thumbnail_url(row.shot) if row.shot_id else None


class Notifications(CommunityAPI, generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = NotificationSerializer

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).select_related('actor', 'shot')

    def post(self, request):
        """모두 읽음으로 표시"""
        Notification.objects.filter(recipient=request.user, read=False).update(read=True)
        return Response({'unread': 0})


class UnreadCount(CommunityAPI, generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        response = Response({'unread': Notification.objects.filter(recipient=request.user, read=False).count()})
        response['Cache-Control'] = 'private, no-store'
        return response


# ── 같은 하늘 아래: '나도 봤어요' ─────────────────────────────────────
GRID = 0.5  # 위치는 0.5° 격자(약 50km)로만 남긴다


def snap(value):
    return None if value is None else round(round(value / GRID) * GRID, 2)


def event_row(key):
    today = date.today()
    return next((row for row in event_catalog([today.year - 1, today.year, today.year + 1]) if row['key'] == key), None)


def checkin_open(row, now=None):
    """이벤트 밤 전날 정오부터 다음 날 정오(유성우는 앞뒤 하루 더)까지만 인증할 수 있다."""
    now = now or datetime.now(timezone.utc)
    center = datetime.fromisoformat(row['date']).replace(tzinfo=timezone.utc) + timedelta(hours=12)
    return abs((now - center).total_seconds()) <= (row['window_days'] + 1) * 86400


class CheckInBody(serializers.Serializer):
    lat = serializers.FloatField(required=False, allow_null=True, min_value=-90, max_value=90)
    lon = serializers.FloatField(required=False, allow_null=True, min_value=-180, max_value=180)


class CheckIns(CommunityAPI, generics.GenericAPIView):
    def summary(self, request, key, row):
        rows = EventCheckIn.objects.filter(event=key)
        points = Counter((item.lat, item.lon) for item in rows if item.lat is not None)
        return {
            'event': key, 'open': checkin_open(row), 'count': rows.count(),
            'mine': request.user.is_authenticated and rows.filter(user=request.user).exists(),
            'points': [{'lat': lat, 'lon': lon, 'count': count} for (lat, lon), count in points.most_common(300)],
        }

    def get(self, request, key):
        row = event_row(key)
        if not row:
            raise ValidationError({'detail': '알 수 없는 이벤트예요.'})
        return Response(self.summary(request, key, row))

    def put(self, request, key):
        if not request.user.is_authenticated:
            self.permission_denied(request)
        row = event_row(key)
        if not row:
            raise ValidationError({'detail': '알 수 없는 이벤트예요.'})
        if not checkin_open(row):
            raise ValidationError({'detail': '관측 인증은 이벤트 밤 앞뒤로만 남길 수 있어요.'})
        body = CheckInBody(data=request.data)
        body.is_valid(raise_exception=True)
        EventCheckIn.objects.update_or_create(user=request.user, event=key, defaults={
            'lat': snap(body.validated_data.get('lat')), 'lon': snap(body.validated_data.get('lon'))})
        return Response(self.summary(request, key, row))

    def delete(self, request, key):
        if not request.user.is_authenticated:
            self.permission_denied(request)
        row = event_row(key)
        EventCheckIn.objects.filter(user=request.user, event=key).delete()
        return Response(self.summary(request, key, row) if row else {})


# ── 주간 챌린지 ───────────────────────────────────────────────────────
# 주마다 돌아가며 바뀌는 주제. 3D 앱에서 장면을 찍고 '이번 주 챌린지 참여'를 고르면 모인다.
TOPICS = [
    ('토성 고리가 가장 멋진 각도', '유니버스나 오디세이에서 토성 고리가 가장 잘 보이는 순간을 찾아보세요.', 'sol:Saturn'),
    ('지구에서 본 달의 얼굴', '플라네타리움에서 오늘의 달, 혹은 특별한 날의 달을 찍어 보세요.', 'sol:Moon'),
    ('나만의 항성계', '샌드박스에서 오래 살아남는 행성계를 만들어 공유해 보세요.', ''),
    ('목성과 갈릴레이 위성', '네 위성이 한 화면에 들어오는 장면을 찾아보세요.', 'sol:Jupiter'),
    ('붉은 행성 위에서', '화성 표면이나 궤도에서 본 풍경을 남겨 보세요.', 'sol:Mars'),
    ('별의 일생', '제네시스에서 별이 태어나거나 죽는 순간을 담아 보세요.', ''),
    ('역사 속 그 순간', '크로니클에서 인상 깊은 탐사 임무의 한 장면을 골라 보세요.', ''),
    ('새벽의 금성', '해 뜨기 전 동쪽 하늘에 빛나는 금성을 찾아보세요.', 'sol:Venus'),
]


def challenge_for(day):
    year, week, _ = day.isocalendar()
    title, description, subject = TOPICS[(year * 53 + week) % len(TOPICS)]
    start = day - timedelta(days=day.weekday())
    return {'key': f'{year}-w{week:02d}', 'title': title, 'description': description, 'subject': subject,
            'start': start.isoformat(), 'end': (start + timedelta(days=6)).isoformat()}


def current_challenge():
    return challenge_for(date.today())


def challenge_by_key(key):
    try:
        year, week = key.split('-w')
        return challenge_for(date.fromisocalendar(int(year), int(week), 1))
    except (ValueError, TypeError):
        return None


class Challenges(CommunityAPI, generics.GenericAPIView):
    """이번 주 챌린지와 지난 3주. 참여 장면 수를 함께 준다."""
    def get(self, request):
        today = date.today()
        rows = [challenge_for(today - timedelta(weeks=offset)) for offset in range(4)]
        counts = Counter(SkyShot.objects.filter(challenge__in=[row['key'] for row in rows]).values_list('challenge', flat=True))
        for index, row in enumerate(rows):
            row['count'] = counts[row['key']]
            row['current'] = index == 0
        return Response(rows)

from collections import Counter

from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, serializers
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from api.models import ChronicleMission
from .catalog import codex_entry, query_codex
from .models import Report, Review, ShotComment, ShotLike, SkyShot
from .views import CommunityAPI, OwnerOrStaff


class CommentSerializer(serializers.ModelSerializer):
    author = serializers.CharField(source='author.username', read_only=True)
    author_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = ShotComment
        fields = ['id', 'author', 'author_id', 'body', 'created_at']


class Comments(CommunityAPI, generics.ListCreateAPIView):
    serializer_class = CommentSerializer

    def get_queryset(self):
        return ShotComment.objects.select_related('author').filter(shot=self.get_shot())

    def get_shot(self):
        return get_object_or_404(SkyShot.objects.only('id'), pk=self.kwargs['pk'])

    def perform_create(self, serializer):
        serializer.save(shot=self.get_shot(), author=self.request.user)


class CommentDetail(CommunityAPI, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, OwnerOrStaff]
    serializer_class = CommentSerializer
    queryset = ShotComment.objects.select_related('author')


class Like(CommunityAPI, generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, pk):
        shot = get_object_or_404(SkyShot.objects.only('id'), pk=pk)
        ShotLike.objects.get_or_create(shot=shot, author=request.user)
        return Response({'liked': True, 'likes_count': shot.likes.count()})

    def delete(self, request, pk):
        shot = get_object_or_404(SkyShot.objects.only('id'), pk=pk)
        ShotLike.objects.filter(shot=shot, author=request.user).delete()
        return Response({'liked': False, 'likes_count': shot.likes.count()})


class ReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ['id', 'kind', 'target_id', 'reason']

    def create(self, data):
        kind = data['kind']
        queryset = {
            Report.Kind.REVIEW: Review.objects.filter(archived=False),
            Report.Kind.SHOT: SkyShot.objects.all(),
            Report.Kind.COMMENT: ShotComment.objects.all(),
        }[kind]
        target = get_object_or_404(queryset, pk=data['target_id'])
        if target.author_id == self.context['request'].user.pk:
            raise serializers.ValidationError({'target_id': '내 콘텐츠는 신고할 수 없습니다.'})
        report, _ = Report.objects.get_or_create(
            reporter=self.context['request'].user, kind=kind, target_id=target.pk,
            defaults={'reason': data['reason'], 'target_excerpt': (getattr(target, 'title', '') or target.body)[:500]},
        )
        return report


class Reports(CommunityAPI, generics.CreateAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ReportSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'community_report'


class MyRecommendations(CommunityAPI, generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        reviews = Review.objects.filter(author=request.user, archived=False)
        rated_missions = set(reviews.filter(kind='mission').values_list('target', flat=True))
        rated_objects = set(reviews.filter(kind='object').values_list('target', flat=True))
        liked_missions = dict(reviews.filter(kind='mission', rating__gte=4).values_list('target', 'rating'))
        liked_objects = dict(reviews.filter(kind='object', rating__gte=4).values_list('target', 'rating'))

        keys = {'category': '관심 임무 분류', 'agency': '관심 기관', 'country': '관심 국가'}
        mission_weights = Counter()
        missions = list(ChronicleMission.objects.defer('stage'))
        for mission in missions:
            if mission.pk in liked_missions:
                for key in keys:
                    if value := mission.metadata.get(key):
                        mission_weights[(key, str(value))] += liked_missions[mission.pk] - 3

        def mission_entry(mission):
            weights = {key: mission_weights[key, str(mission.metadata.get(key))] for key in keys}
            return sum(weights.values()), {
                'id': mission.pk, 'title': mission.metadata.get('title', mission.pk),
                'reason': ' · '.join(keys[key] for key, weight in weights.items() if weight),
            }

        ranked = [mission_entry(mission) for mission in missions if mission.pk not in rated_missions]
        ranked.sort(key=lambda row: -row[0])

        categories = Counter()
        for target, rating in liked_objects.items():
            entry = codex_entry(target)
            if entry:
                categories[entry[3]] += rating - 3
        objects = []
        seen = set(rated_objects)
        for category, _ in categories.most_common():
            rows = query_codex('SELECT object_id, MIN(title) FROM entry WHERE category_code = ? '
                               'GROUP BY object_id ORDER BY MIN(title) LIMIT ?', (category, len(rated_objects) + 5))
            for target, title in rows:
                if target not in seen:
                    objects.append({'id': target, 'title': title, 'reason': '높게 평가한 천체와 같은 분류'})
                    seen.add(target)
                    if len(objects) == 5:
                        break
            if len(objects) == 5:
                break

        response = Response({'missions': [item for score, item in ranked if score][:5], 'objects': objects})
        response['Cache-Control'] = 'private, no-store'
        return response

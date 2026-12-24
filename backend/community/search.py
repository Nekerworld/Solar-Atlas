"""Constellation 검색: 사용자·천체·태그를 한 번에 찾는다. 게시물 본문 검색은 sky-shots/?q= 가 맡는다."""
from collections import Counter

from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from .catalog import query_codex
from .models import SkyShot
from .tags import normalize_tag
from .views import CommunityAPI

User = get_user_model()
LIMIT = 6


class SearchQuery(serializers.Serializer):
    q = serializers.CharField(max_length=40, trim_whitespace=True)


def like_pattern(text):
    # LIKE의 %·_를 글자 그대로 찾도록 이스케이프한다
    return '%' + text.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'


def search_users(q):
    rows = (User.objects.filter(is_active=True, username__icontains=q)
            .annotate(posts=Count('skyshot', distinct=True), follower_count=Count('followers', distinct=True))
            .order_by('-posts', 'username')[:40])
    lowered = q.lower()
    # 정확히 같은 아이디 → 앞부분이 같은 아이디 → 게시물이 많은 순
    ranked = sorted(rows, key=lambda u: (u.username.lower() != lowered, not u.username.lower().startswith(lowered), -u.posts))
    return [{'username': u.username, 'posts': u.posts, 'followers': u.follower_count} for u in ranked[:LIMIT]]


def search_objects(q):
    rows = query_codex(
        "SELECT object_id, title, type_label FROM entry WHERE category_code != 'eggs' "
        "AND (title LIKE ? ESCAPE '\\' OR object_id LIKE ? ESCAPE '\\') "
        "ORDER BY (title = ?) DESC, (title LIKE ? ESCAPE '\\') DESC, length(title), title LIMIT 60",
        (like_pattern(q), like_pattern(q), q, like_pattern(q)[1:]),
    )
    seen, objects = set(), []
    for object_id, title, type_label in rows:
        if object_id not in seen:
            seen.add(object_id)
            objects.append({'id': object_id, 'title': title, 'type': type_label})
    counts = dict(SkyShot.objects.filter(subject__in=[row['id'] for row in objects]).order_by()
                  .values_list('subject').annotate(total=Count('pk')))
    for row in objects:
        row['posts'] = counts.get(row['id'], 0)
    # 찾은 순서(정확도)를 지키되, 게시물이 있는 천체를 먼저 보여 준다
    objects.sort(key=lambda row: row['posts'] == 0)
    return objects[:LIMIT]


def tag_counts(rows):
    counter = Counter()
    for tags in rows:
        counter.update(tag for tag in tags.split('|') if tag)
    return counter


def search_tags(q):
    needle = normalize_tag(q)
    if not needle:
        return []
    rows = SkyShot.objects.filter(tags__icontains=needle).values_list('tags', flat=True)[:1000]
    counter = tag_counts(rows)
    matches = [(tag, count) for tag, count in counter.items() if needle in tag]
    matches.sort(key=lambda item: (item[0] != needle, not item[0].startswith(needle), -item[1], item[0]))
    return [{'tag': tag, 'posts': count} for tag, count in matches[:LIMIT]]


class Search(CommunityAPI, generics.GenericAPIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'community_search'

    def get(self, request):
        query = SearchQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        q = query.validated_data['q']
        posts = SkyShot.objects.filter(Q(title__icontains=q) | Q(body__icontains=q)
                                       | Q(tags__contains=f'|{normalize_tag(q)}|')).count()
        return Response({'q': q, 'users': search_users(q), 'objects': search_objects(q),
                         'tags': search_tags(q), 'posts': posts})


class PopularTags(CommunityAPI, generics.GenericAPIView):
    """최근 게시물에서 많이 쓴 태그(검색 화면의 첫 제안)."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'community_search'

    def get(self, request):
        rows = SkyShot.objects.exclude(tags='').values_list('tags', flat=True)[:500]
        return Response([{'tag': tag, 'posts': count} for tag, count in tag_counts(rows).most_common(12)])

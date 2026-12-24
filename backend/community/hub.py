"""천체 허브: 도감 항목 하나를 중심으로 그 천체의 문서·감상·장면·관측가·다음에 볼 천체를 한 번에 돌려준다.

커뮤니티의 단위를 게시물이 아니라 천체로 둔다. 감상(Review)과 장면(SkyShot)은 모두 도감의 object_id로 이어진다.
"""
from collections import Counter, defaultdict

from django.db.models import Avg, Count
from django.contrib.auth import get_user_model
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.response import Response
from rest_framework_simplejwt.authentication import JWTAuthentication

from .catalog import query_codex
from .models import Review, SkyShot

CHILD_LIMIT = 24
RELATED_LIMIT = 6


def hub_entry(object_id):
    """object_id의 대표 항목(key = object_id인 것을 먼저). 이스터에그·표면 지명 묶음은 대표가 될 수 없다."""
    rows = query_codex(
        'SELECT e.key, e.object_id, e.title, e.type_label, e.description, e.category_code, c.label, e.parent_key '
        "FROM entry e JOIN category c ON c.code = e.category_code WHERE e.object_id = ? AND e.category_code != 'eggs' "
        "ORDER BY (e.key = e.object_id) DESC, (e.key LIKE 'places:%') LIMIT 1",
        (object_id,),
    )
    return rows[0] if rows else None


def brief(key):
    rows = query_codex('SELECT object_id, title, type_label FROM entry WHERE key = ?', (key,))
    return {'id': rows[0][0], 'title': rows[0][1], 'type': rows[0][2]} if rows else None


def article_of(object_id):
    """도감 문서(한국어 우선): 절·사실. 사진은 3D 앱의 코덱스와 같은 표(프론트엔드)에서 고른다. 문서가 없는 항목은 None."""
    rows = query_codex("SELECT id, title FROM article WHERE object_id = ? ORDER BY (language = 'ko') DESC LIMIT 1", (object_id,))
    if not rows:
        return None
    article_id = rows[0][0]
    sections = [{'heading': heading, 'body': body} for heading, body in query_codex(
        'SELECT heading, body FROM section WHERE article_id = ? ORDER BY position', (article_id,))]
    facts = [{'label': label, 'value': value} for label, value in query_codex(
        'SELECT label, display_value FROM fact WHERE article_id = ? ORDER BY position', (article_id,))]
    return {'sections': sections, 'facts': facts}


def children_of(key, object_id):
    """이 천체를 도는 천체(위성 등)와 표면 지명. 지명은 많을 수 있어 앞부분과 전체 수만 준다."""
    moons = [{'id': oid, 'title': title, 'type': kind} for oid, title, kind in query_codex(
        'SELECT object_id, title, type_label FROM entry WHERE parent_key = ? ORDER BY title LIMIT ?', (key, CHILD_LIMIT))]
    place_rows = query_codex("SELECT key FROM entry WHERE object_id = ? AND key LIKE 'places:%' LIMIT 1", (object_id,))
    places, place_count = [], 0
    if place_rows:
        group = place_rows[0][0]
        place_count = query_codex('SELECT count(*) FROM entry WHERE parent_key = ?', (group,))[0][0]
        places = [{'id': oid, 'title': title} for oid, title in query_codex(
            'SELECT object_id, title FROM entry WHERE parent_key = ? ORDER BY title LIMIT 12', (group,))]
    return moons, places, place_count


def recorders(object_id):
    """이 천체를 기록한(장면을 올렸거나 감상을 남긴) 사람별 장면·감상 수."""
    people = defaultdict(lambda: {'scenes': 0, 'reviews': 0})
    for name, total in SkyShot.objects.filter(subject=object_id).order_by().values_list('author__username').annotate(total=Count('pk')):
        people[name]['scenes'] = total
    for name, total in Review.objects.filter(kind='object', target=object_id, archived=False).order_by() \
            .values_list('author__username').annotate(total=Count('pk')):
        people[name]['reviews'] = total
    return people


def next_objects(key, object_id, type_label, parent_key, people):
    """다음에 볼 천체. 두 신호를 합친다.

    1) 함께 기록됨(아이템 기반 협업 필터링): 이 천체를 기록한 사람들이 기록한 다른 천체. 사람 수로 센다.
    2) 도감 관계: 이 천체를 도는 천체 > 같은 모천체를 도는 같은 종류 > 모천체.
    점수 = 함께 기록한 사람 수 × 2 + 관계 가중치. 이유는 더 강한 쪽 하나만 보여 준다.
    """
    scores, reasons, strength = Counter(), {}, Counter()

    def add(oid, score, reason):
        if not oid or oid == object_id:
            return
        scores[oid] += score
        if score > strength[oid]:
            strength[oid], reasons[oid] = score, reason

    names = list(people)
    if names:
        together = defaultdict(set)
        for name, subject in SkyShot.objects.filter(author__username__in=names).exclude(subject='') \
                .exclude(subject=object_id).values_list('author__username', 'subject'):
            together[subject].add(name)
        for name, target in Review.objects.filter(author__username__in=names, kind='object', archived=False) \
                .exclude(target=object_id).values_list('author__username', 'target'):
            together[target].add(name)
        for oid, who in together.items():
            add(oid, 2 * len(who), f'이 천체를 기록한 {len(who)}명이 함께 기록')
    for oid, _ in query_codex('SELECT object_id, title FROM entry WHERE parent_key = ? LIMIT 8', (key,)):
        add(oid, 1.5, '이 천체를 도는 천체')
    if parent_key:
        for oid, _ in query_codex('SELECT object_id, title FROM entry WHERE parent_key = ? AND type_label = ? AND key != ? LIMIT 8',
                                  (parent_key, type_label, key)):
            add(oid, 1.0, f'같은 {type_label}')
        if parent_key != 'sol:Sun':
            parent = brief(parent_key)
            if parent:
                add(parent['id'], 1.2, '이 천체가 도는 천체')
    rows = []
    scenes = dict(SkyShot.objects.filter(subject__in=list(scores)).order_by().values_list('subject').annotate(total=Count('pk')))
    for oid, _ in sorted(scores.items(), key=lambda item: (-item[1], item[0])):
        entry = hub_entry(oid)
        if not entry:
            continue
        rows.append({'id': oid, 'title': entry[2], 'type': entry[3], 'reason': reasons[oid], 'scenes': scenes.get(oid, 0)})
        if len(rows) == RELATED_LIMIT:
            break
    return rows


class ObjectHub(generics.GenericAPIView):
    """GET objects/<object_id>/: 천체 하나의 허브. 감상 목록·장면 목록은 reviews/, sky-shots/?subject= 로 따로 넘겨 본다."""
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request, object_id):
        entry = hub_entry(object_id)
        if not entry:
            raise Http404('도감에 없는 천체입니다.')
        key, oid, title, type_label, description, category, category_label, parent_key = entry
        moons, places, place_count = children_of(key, oid)
        people = recorders(oid)
        reviews = Review.objects.filter(kind='object', target=oid, archived=False)
        shots = SkyShot.objects.filter(subject=oid)
        modes = dict(shots.order_by().values_list('mode').annotate(total=Count('pk')))
        events = sorted(set(shots.exclude(event='').values_list('event', flat=True)))
        observers = sorted(({'username': name, **counts} for name, counts in people.items()),
                           key=lambda row: (-(row['scenes'] * 2 + row['reviews']), row['username']))[:6]
        response = Response({
            'id': oid, 'title': title, 'type': type_label, 'description': description,
            'category': {'code': category, 'label': category_label},
            'parent': brief(parent_key) if parent_key else None,
            'article': article_of(oid),
            'moons': moons, 'places': places, 'place_count': place_count,
            'stats': {
                'scenes': sum(modes.values()), 'modes': modes, 'reviews': reviews.count(),
                'rating': reviews.aggregate(avg=Avg('rating'))['avg'], 'recorders': len(people), 'events': events,
            },
            'observers': observers,
            'next': next_objects(key, oid, type_label, parent_key, people),
        })
        response['Cache-Control'] = 'private, no-store'
        return response

class ObjectRecords(generics.GenericAPIView):
    """3D 화면의 기록 표시 레이어용: 기록이 하나라도 있는 천체마다 장면·감상 수, 평균 별점, 기록한 사람 수.

    로그인했으면 `mine`(내가 장면이나 감상을 남겼는지)도 붙는다. 천체 이름표 옆 배지를 한 번의 요청으로 채운다.
    """
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request):
        rows = defaultdict(lambda: {'scenes': 0, 'reviews': 0, 'rating': None, 'people': set(), 'mine': False})
        me = request.user.pk if request.user.is_authenticated else None
        for subject, author in SkyShot.objects.exclude(subject='').order_by().values_list('subject', 'author_id'):
            row = rows[subject]
            row['scenes'] += 1
            row['people'].add(author)
            row['mine'] |= author == me
        reviews = Review.objects.filter(kind='object', archived=False).order_by()
        for target, author in reviews.values_list('target', 'author_id'):
            row = rows[target]
            row['reviews'] += 1
            row['people'].add(author)
            row['mine'] |= author == me
        for target, avg in reviews.values_list('target').annotate(avg=Avg('rating')):
            rows[target]['rating'] = round(avg, 1)
        records = [{'id': oid, 'scenes': row['scenes'], 'reviews': row['reviews'], 'rating': row['rating'],
                    'recorders': len(row['people']), **({'mine': row['mine']} if me else {})}
                   for oid, row in sorted(rows.items())]
        response = Response({'records': records})
        response['Cache-Control'] = 'private, no-store'
        return response

CONSTELLATION_LIMIT = 80


class UserConstellation(generics.GenericAPIView):
    """별자리 프로필: 한 사용자가 장면이나 감상을 남긴 천체들을 처음 기록한 순서대로 돌려준다.

    프론트는 이 순서대로 별을 이어 그 사람만의 별자리(탐사 경로)를 그린다.
    장면과 천체 감상은 이미 공개 정보(게시물·천체별 감상 목록)라 누구나 볼 수 있다.
    """
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request, username):
        owner = get_object_or_404(get_user_model(), username=username)
        rows = defaultdict(lambda: {'first_at': None, 'scenes': 0, 'reviews': 0, 'rating': None})

        def touch(oid, when):
            row = rows[oid]
            if row['first_at'] is None or when < row['first_at']:
                row['first_at'] = when
            return row

        for subject, when in SkyShot.objects.filter(author=owner).exclude(subject='').order_by().values_list('subject', 'created_at'):
            touch(subject, when)['scenes'] += 1
        for target, rating, when in Review.objects.filter(author=owner, kind='object', archived=False).order_by() \
                .values_list('target', 'rating', 'created_at'):
            row = touch(target, when)
            row['reviews'] += 1
            row['rating'] = rating
        stars = []
        for oid, row in sorted(rows.items(), key=lambda item: (item[1]['first_at'], item[0])):
            entry = hub_entry(oid)
            if not entry:  # 도감에서 사라졌거나 묶음 id인 기록은 별로 그리지 않는다
                continue
            _, _, title, type_label, _, category, category_label, _ = entry
            stars.append({'id': oid, 'title': title, 'type': type_label,
                          'category': {'code': category, 'label': category_label},
                          'first_at': row['first_at'], 'scenes': row['scenes'], 'reviews': row['reviews'], 'rating': row['rating']})
        categories = Counter(star['category']['label'] for star in stars)
        response = Response({
            'username': owner.username, 'total': len(stars), 'stars': stars[:CONSTELLATION_LIMIT],
            'categories': [{'label': label, 'count': count} for label, count in categories.most_common()],
        })
        response['Cache-Control'] = 'private, no-store'
        return response

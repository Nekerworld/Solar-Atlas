"""Constellation 고유 기능: 장면을 잇는 선, 추천 피드, 관측 컬렉션, 같은 하늘 아래(천문 이벤트)."""
import math
from collections import Counter
from datetime import date, datetime, timedelta, timezone

from django.contrib.auth import get_user_model
from django.db.models import BigIntegerField
from django.db.models.functions import Cast
from django.shortcuts import get_object_or_404
from django.utils import timezone as dj_timezone
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework_simplejwt.authentication import JWTAuthentication

from .catalog import codex_entry
from .models import ShotComment, ShotLike, SkyShot

User = get_user_model()

# ── 같은 하늘 아래: 천문 이벤트 ──────────────────────────────────────────
# 해마다 돌아오는 유성우(극대일 ±1일)와 날짜가 정해진 식(eclipse). 플라네타리움 사진은 촬영 시각으로 자동 분류된다.
METEOR_SHOWERS = [
    ('quadrantids', '사분의자리 유성우', 1, 3), ('lyrids', '거문고자리 유성우', 4, 22),
    ('eta-aquariids', '물병자리 에타 유성우', 5, 6), ('perseids', '페르세우스자리 유성우', 8, 12),
    ('orionids', '오리온자리 유성우', 10, 21), ('leonids', '사자자리 유성우', 11, 17),
    ('geminids', '쌍둥이자리 유성우', 12, 14),
]
ECLIPSES = [
    ('2026-03-03', 'total-lunar-eclipse', '개기월식'), ('2026-08-12', 'total-solar-eclipse', '개기일식'),
    ('2026-08-28', 'partial-lunar-eclipse', '부분월식'), ('2027-02-06', 'annular-solar-eclipse', '금환일식'),
    ('2027-08-02', 'total-solar-eclipse', '개기일식'), ('2028-01-12', 'partial-lunar-eclipse', '부분월식'),
]


def event_catalog(years):
    rows = []
    for year in years:
        for slug, title, month, day in METEOR_SHOWERS:
            rows.append({'key': f'{year}-{slug}', 'title': f'{year} {title}', 'kind': 'meteor',
                         'date': date(year, month, day).isoformat(), 'window_days': 1})
    for day, slug, title in ECLIPSES:
        if int(day[:4]) in years:
            rows.append({'key': f'{day}-{slug}', 'title': f'{day[:4]}.{day[5:7]}.{day[8:]} {title}', 'kind': 'eclipse',
                         'date': day, 'window_days': 0})
    return sorted(rows, key=lambda row: row['date'])


def match_event(time_ms):
    """하늘 시각(UTC ms)이 이벤트 밤에 들면 그 키. 관측은 밤새 이어지므로 날짜 앞뒤 하루까지 본다."""
    try:
        moment = datetime.fromtimestamp(time_ms / 1000, tz=timezone.utc)
    except (OverflowError, OSError, ValueError, TypeError):
        return ''
    for row in event_catalog([moment.year - 1, moment.year, moment.year + 1]):
        center = datetime.fromisoformat(row['date']).replace(tzinfo=timezone.utc) + timedelta(hours=12)
        if abs((moment - center).total_seconds()) <= (row['window_days'] + 1) * 86400:
            return row['key']
    return ''


def compact(shot, relation=None):
    from .views import ShotSerializer
    data = {'id': shot.pk, 'title': shot.title, 'author': shot.author.username, 'mode': shot.mode,
            'subject': shot.subject, 'thumbnail_url': ShotSerializer().get_thumbnail_url(shot)}
    if relation:
        data['relation'] = relation
    return data


class ShotLinks(generics.GenericAPIView):
    """이 장면과 이어진 장면들: 원본·리믹스·같은 천체·같은 이벤트·같은 밤."""
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request, pk):
        shot = get_object_or_404(SkyShot.objects.select_related('author', 'parent__author'), pk=pk)
        rows = SkyShot.objects.select_related('author').exclude(pk=shot.pk)
        links, seen = [], {shot.pk}

        def add(items, relation, limit):
            for item in items:
                if item.pk in seen or limit <= 0:
                    continue
                seen.add(item.pk)
                links.append(compact(item, relation))
                limit -= 1

        if shot.parent:
            add([shot.parent], 'origin', 1)
        add(rows.filter(parent=shot)[:8], 'remix', 8)
        if shot.subject:
            add(rows.filter(subject=shot.subject).order_by('-created_at')[:12], 'subject', 6)
        if shot.event:
            add(rows.filter(event=shot.event).order_by('-created_at')[:12], 'event', 6)
        # 같은 밤: 플라네타리움 장면과, EXIF로 하늘을 연결한 실제 사진을 함께 잇는다
        if shot.mode in (SkyShot.Mode.GROUND, SkyShot.Mode.PHOTO) and shot.sky:
            time_ms = shot.sky['timeMs']
            night = rows.filter(mode__in=[SkyShot.Mode.GROUND, SkyShot.Mode.PHOTO], sky__isnull=False).annotate(t=Cast('sky__timeMs', BigIntegerField())) \
                .filter(t__gte=time_ms - 12 * 3600_000, t__lte=time_ms + 12 * 3600_000)
            add(night[:12], 'night', 6)
        return Response({'center': compact(shot), 'links': links})


# ── 추천 피드 ─────────────────────────────────────────────────────────
class FeedQuery(serializers.Serializer):
    visible = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    interests = serializers.CharField(required=False, allow_blank=True, max_length=4000)
    page = serializers.IntegerField(required=False, min_value=1, default=1)


def taste(user):
    """사용자의 천체·모드 선호: 내가 올린 장면(3) = 저장(3) > 좋아요(2) > 댓글(1). 저장은 '다시 볼 장면'이라 좋아요보다 강하다."""
    subjects, modes = Counter(), Counter()
    if not user.is_authenticated:
        return subjects, modes
    for weight, rows in ((3, SkyShot.objects.filter(author=user)),
                         (3, SkyShot.objects.filter(saves__user=user)),
                         (2, SkyShot.objects.filter(likes__author=user)),
                         (1, SkyShot.objects.filter(comments__author=user))):
        for subject, mode in rows.values_list('subject', 'mode')[:300]:
            if subject:
                subjects[subject] += weight
            modes[mode] += weight
    return subjects, modes


class Feed(generics.GenericAPIView):
    """홈 피드 추천. 점수 = 관심도 × (오늘 밤 보이면 가산) + 인기 + 최신, 같은 천체가 연달아 나오지 않게 섞는다.

    visible: 브라우저가 사용자의 위치·시각으로 계산한 '오늘 밤 보이는 천체' 목록
    interests: 브라우저에 남은 최근 관심(코덱스 열람·포커스 천체 등)
    """
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request):
        from .views import ShotSerializer, shot_rows
        query = FeedQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        visible = {item for item in query.validated_data.get('visible', '').split(',') if item}
        hinted = [item for item in query.validated_data.get('interests', '').split(',') if item][:30]
        subjects, modes = taste(request.user)
        for index, item in enumerate(hinted):
            subjects[item] += max(0.5, 2 - index * 0.1)
        top_subject = max(subjects.values(), default=0) or 1
        top_mode = max(modes.values(), default=0) or 1
        now = dj_timezone.now()
        scored = []
        # 팔로우한 관측가의 장면은 가산해 앞쪽에 보이게 한다
        followed = set(request.user.following.values_list('followee_id', flat=True)) if request.user.is_authenticated else set()
        for shot in shot_rows(request.user).exclude(author_id=request.user.pk or 0)[:600]:
            reasons = []
            score = math.log1p(shot.likes_count + 2 * shot.comments_count + 2 * shot.remixes_count)
            age_days = max(0.0, (now - shot.created_at).total_seconds() / 86400)
            score += 2.5 * math.exp(-age_days / 5)
            interest = subjects.get(shot.subject, 0) / top_subject
            if interest:
                score += 3 * interest
                reasons.append('interest')
            score += modes.get(shot.mode, 0) / top_mode
            if shot.subject and shot.subject in visible:
                score += 3 + 2 * interest
                reasons.append('tonight')
            if shot.author_id in followed:
                score += 2.5
                reasons.append('following')
            if shot.likes_count >= 5:
                reasons.append('popular')
            scored.append((score, shot, reasons))
        scored.sort(key=lambda row: -row[0])
        # 다양성: 같은 천체·같은 작성자가 이미 나왔으면 점수를 깎아 다시 정렬한다
        ranked, used = [], Counter()
        pool = scored
        while pool:
            best = max(range(len(pool)), key=lambda i: pool[i][0] * 0.75 ** (used[pool[i][1].subject or pool[i][1].pk] + used[f'@{pool[i][1].author_id}']))
            score, shot, reasons = pool.pop(best)
            used[shot.subject or shot.pk] += 1
            used[f'@{shot.author_id}'] += 1
            ranked.append((shot, reasons))
            if len(ranked) >= 200:
                break
        page = query.validated_data['page']
        chunk = ranked[(page - 1) * 20: page * 20]
        rows = ShotSerializer([shot for shot, _ in chunk], many=True, context={'request': request}).data
        for row, (_, reasons) in zip(rows, chunk):
            row['reasons'] = reasons
        return Response({'count': len(ranked), 'next': page + 1 if page * 20 < len(ranked) else None, 'results': rows})


# ── 관측 컬렉션(도감 채우기) ───────────────────────────────────────────
PLANETS = ['sol:Mercury', 'sol:Venus', 'sol:Mars', 'sol:Jupiter', 'sol:Saturn', 'sol:Uranus', 'sol:Neptune']
MOONS = ['sol:Moon', 'sol:Io', 'sol:Europa', 'sol:Ganymede', 'sol:Callisto', 'sol:Titan']
MODES = [choice for choice, _ in SkyShot.Mode.choices]


def title_of(object_id):
    entry = codex_entry(object_id)
    return entry[2] if entry else object_id


def collections_for(user):
    shots = SkyShot.objects.filter(author=user)
    subjects = set(shots.exclude(subject='').values_list('subject', flat=True))
    modes = set(shots.values_list('mode', flat=True))
    remixes = shots.exclude(parent=None).count()
    planned = shots.exclude(plan=None).count()
    events = set(shots.exclude(event='').values_list('event', flat=True))

    def items(keys, have, label):
        return [{'key': key, 'label': label(key), 'done': key in have} for key in keys]

    rows = [
        {'id': 'planets', 'title': '행성 일곱', 'description': '수성부터 해왕성까지, 행성을 주인공으로 한 장면을 모으세요.',
         'items': items(PLANETS, subjects, title_of)},
        {'id': 'moons', 'title': '위성 수집가', 'description': '달과 거대 행성의 위성 여섯을 담아 보세요.',
         'items': items(MOONS, subjects, title_of)},
        {'id': 'modes', 'title': '모든 모드의 여행자', 'description': 'Solar Atlas의 여섯 모드에서 장면을 하나씩 공유하세요.',
         'items': items(MODES, modes, lambda key: SkyShot.Mode(key).label)},
        {'id': 'remix', 'title': '하늘 잇기', 'description': '다른 사람의 장면에서 출발해 리믹스 3개를 올리세요.',
         'items': [{'key': f'remix-{i}', 'label': f'리믹스 {i + 1}', 'done': remixes > i} for i in range(3)]},
        {'id': 'planner', 'title': '계획한 대로', 'description': '플래너 관측 계획으로 연 하늘을 찍어 인증하세요.',
         'items': [{'key': 'plan', 'label': '관측 인증', 'done': planned > 0}]},
        {'id': 'events', 'title': '같은 하늘 아래', 'description': '유성우·식 같은 천문 이벤트 밤의 하늘을 2번 올리세요.',
         'items': [{'key': f'event-{i}', 'label': f'이벤트 {i + 1}', 'done': len(events) > i} for i in range(2)]},
    ]
    for row in rows:
        row['done'] = sum(item['done'] for item in row['items'])
        row['goal'] = len(row['items'])
    return rows


class Collections(generics.GenericAPIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request):
        username = request.query_params.get('user')
        user = get_object_or_404(User, username=username) if username else request.user
        if not user.is_authenticated:
            return Response([])
        return Response(collections_for(user))


class Events(generics.GenericAPIView):
    """다가오는·지난 천문 이벤트와 그 밤의 장면 수."""
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request):
        today = dj_timezone.now().date()
        counts = Counter(SkyShot.objects.exclude(event='').values_list('event', flat=True))
        rows = event_catalog([today.year - 1, today.year, today.year + 1])
        for row in rows:
            row['count'] = counts.get(row['key'], 0)
            row['upcoming'] = row['date'] >= today.isoformat()
        # 사진이 있는 지난 이벤트 + 앞으로 1년 안의 이벤트
        horizon = (today + timedelta(days=365)).isoformat()
        return Response([row for row in rows if row['count'] or (row['upcoming'] and row['date'] <= horizon)])


class RecommendedObjects(generics.GenericAPIView):
    """이 사람이 좋아할 만한 천체(아직 깊이 보지 않은 것). 신호: 최근 관심(브라우저)·좋아요/올린 장면(계정).
    후보: 관심 천체의 모행성·위성·형제 천체, 같은 분류의 장면이 있는 천체, 오늘 밤 보이는 천체.
    점수 = 관심 천체와의 관계(가족 > 같은 분류) + 오늘 밤 보임 + 장면 수(약하게)."""
    authentication_classes = [JWTAuthentication]
    permission_classes = []

    def get(self, request):
        from .catalog import query_codex
        query = FeedQuery(data=request.query_params)
        query.is_valid(raise_exception=True)
        visible = [item for item in query.validated_data.get('visible', '').split(',') if item]
        hinted = [item for item in query.validated_data.get('interests', '').split(',') if item][:30]
        signals = Counter()
        for index, item in enumerate(hinted):
            signals[item] += 1 / (1 + index * 0.3)
        account, _ = taste(request.user)
        for item, weight in account.items():
            signals[item] += weight
        scenes = Counter(SkyShot.objects.exclude(subject='').values_list('subject', flat=True))

        def entry(object_id):
            rows = query_codex('SELECT key, object_id, title, category_code, parent_key FROM entry '
                               'WHERE object_id = ? ORDER BY (key = object_id) DESC LIMIT 1', (object_id,))
            return rows[0] if rows else None

        scores, reasons, titles, best = Counter(), {}, {}, Counter()

        def add(object_id, score, reason):
            if object_id in signals or score <= 0:
                return
            # 관계는 합치지 않고 가장 강한 하나만 센다(형제 천체가 여러 관심사로 겹쳐 목록을 다 차지하지 않게)
            if score > best[object_id]:
                scores[object_id] += score - best[object_id]
                best[object_id], reasons[object_id] = score, reason

        def josa(word, pair):  # 받침에 맞는 조사(와/과, 가/이)
            code = ord(word[-1]) - 0xAC00 if word else -1
            return pair[1] if 0 <= code < 11172 and code % 28 else pair[0]

        for source, weight in signals.most_common(8):
            rows = query_codex('SELECT key, title, type_label, parent_key FROM entry WHERE object_id = ? '
                               'ORDER BY (key = object_id) DESC LIMIT 1', (source,))
            if not rows:
                continue
            key, title, kind, parent = rows[0]
            # 위성(이 천체를 도는 것) > 같은 종류의 형제 천체 > 모천체(태양 제외)
            for object_id, other in query_codex('SELECT object_id, title FROM entry WHERE parent_key = ? LIMIT 12', (key,)):
                titles[object_id] = other
                add(object_id, 2 * weight, f'{title}의 위성')
            if parent:
                for object_id, other in query_codex('SELECT object_id, title FROM entry WHERE parent_key = ? AND type_label = ? '
                                                    'AND key != ? LIMIT 12', (parent, kind, key)):
                    titles[object_id] = other
                    add(object_id, 1.2 * weight, f'{title}{josa(title, "와과")} 같은 {kind}')
                if parent != 'sol:Sun':
                    for object_id, other in query_codex('SELECT object_id, title FROM entry WHERE key = ?', (parent,)):
                        titles[object_id] = other
                        add(object_id, 1.0 * weight, f'{title}{josa(title, "가이")} 도는 천체')
        for object_id in visible:
            row = entry(object_id)
            if row:
                titles[object_id] = row[2]
                add(object_id, 1.5, '오늘 밤 보여요')
        for object_id, count in scenes.items():
            if object_id in scores:
                scores[object_id] += math.log1p(count) * 0.3
        if not scores:  # 신호가 없으면 장면이 많은 천체부터
            for object_id, count in scenes.most_common(5):
                row = entry(object_id)
                if row:
                    titles[object_id], scores[object_id], reasons[object_id] = row[2], count, '많이 찍힌 천체'
        # 같은 이유는 두 개까지만: 한 관심사에서 나온 추천이 목록을 다 차지하지 않게 섞는다
        rows, per_reason = [], Counter()
        for object_id, _ in scores.most_common():
            if per_reason[reasons[object_id]] >= 2:
                continue
            per_reason[reasons[object_id]] += 1
            rows.append({'id': object_id, 'title': titles[object_id], 'reason': reasons[object_id], 'scenes': scenes[object_id]})
            if len(rows) == 5:
                break
        response = Response(rows)
        response['Cache-Control'] = 'private, no-store'
        return response

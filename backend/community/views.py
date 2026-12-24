import io
import json
import math
import uuid
from hashlib import sha256

from django.conf import settings
from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Exists, FloatField, OuterRef, Q, Subquery, Value
from django.db.models.functions import Cast, Coalesce, Cos, Radians, Sin
from django.http import FileResponse, Http404, HttpResponseNotModified
from django.shortcuts import get_object_or_404
from PIL import Image, UnidentifiedImageError
from django.utils.http import parse_etags
from rest_framework import generics, permissions, serializers
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError
from rest_framework.throttling import ScopedRateThrottle, UserRateThrottle
from rest_framework_simplejwt.authentication import JWTAuthentication

from api.models import ChronicleMission
from .catalog import codex_entry, object_id
from .images import jpeg_pair
from .tags import extract_tags, normalize_tag
from .models import Review, ShotComment, ShotLike, SkyShot

User = get_user_model()
BODY_IDS = set('mercury venus earth mars moon phobos deimos io europa ganymede callisto mimas enceladus tethys dione rhea titan iapetus miranda ariel umbriel titania oberon triton pluto charon'.split())


class Pages(PageNumberPagination):
    page_size = 20


class CommunityAPI:
    authentication_classes = [JWTAuthentication]
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    pagination_class = Pages


class SignupSerializer(serializers.Serializer):
    username = serializers.RegexField(r'\A[\w.@+-]+\Z', max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)

    def create(self, data):
        try:
            password_validation.validate_password(data['password'], User(username=data['username']))
            with transaction.atomic():
                return User.objects.create_user(**data)
        except DjangoValidationError as error:
            raise serializers.ValidationError({'password': error.messages}) from error
        except IntegrityError as error:
            raise serializers.ValidationError({'username': '이미 사용 중인 아이디입니다.'}) from error


class UploadThrottle(UserRateThrottle):
    scope = 'community_upload'

    def allow_request(self, request, view):
        return request.method != 'POST' or super().allow_request(request, view)


class Signup(CommunityAPI, generics.CreateAPIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'community_signup'
    serializer_class = SignupSerializer
    permission_classes = [permissions.AllowAny]
    authentication_classes = []


class Me(CommunityAPI, generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({'id': request.user.pk, 'username': request.user.username, 'is_staff': request.user.is_staff})


class ReviewSerializer(serializers.ModelSerializer):
    author = serializers.CharField(source='author.username', read_only=True)
    author_id = serializers.IntegerField(read_only=True)
    kind = serializers.ChoiceField(['object', 'mission'])
    target = serializers.CharField(max_length=255)
    rating = serializers.IntegerField(min_value=1, max_value=5)

    class Meta:
        model = Review
        fields = ['id', 'author', 'author_id', 'kind', 'target', 'rating', 'body', 'created_at']

    def validate(self, attrs):
        if self.instance and {'kind', 'target'} & attrs.keys():
            raise serializers.ValidationError('리뷰 대상은 변경할 수 없습니다.')
        if not self.instance:
            attrs['target'] = review_target(attrs['kind'], attrs['target'])
            if Review.objects.filter(archived=False, author=self.context['request'].user,
                                     kind=attrs['kind'], target=attrs['target']).exists():
                raise serializers.ValidationError({'target': '이미 작성한 리뷰가 있습니다. 내 리뷰를 수정해 주세요.'})
        return attrs


def review_target(kind, target):
    if kind == 'mission':
        if ChronicleMission.objects.filter(pk=target).exists():
            return target
    else:
        canonical = object_id(target)
        if canonical:
            return canonical
    raise ValidationError({'target': '도감이나 크로니클에 등록된 대상을 선택해 주세요.'})


class ReviewQuery(serializers.Serializer):
    kind = serializers.ChoiceField(['object', 'mission'])
    target = serializers.CharField(max_length=255)


class Reviews(CommunityAPI, generics.ListCreateAPIView):
    serializer_class = ReviewSerializer

    def get_queryset(self):
        filters = ReviewQuery(data=self.request.query_params)
        filters.is_valid(raise_exception=True)
        kind = filters.validated_data['kind']
        target = review_target(kind, filters.validated_data['target'])
        return Review.objects.select_related('author').filter(archived=False, kind=kind, target=target)

    def list(self, request, *args, **kwargs):
        reviews = self.get_queryset()
        page = self.paginate_queryset(reviews)
        response = self.get_paginated_response(self.get_serializer(page, many=True).data)
        response.data['avg_rating'] = reviews.aggregate(avg=Avg('rating'))['avg']
        own = reviews.filter(author=request.user).first() if request.user.is_authenticated else None
        response.data['my_review'] = self.get_serializer(own).data if own else None
        response['Cache-Control'] = 'private, no-store'
        return response

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                serializer.save(author=self.request.user)
        except IntegrityError as error:
            raise ValidationError({'target': '이미 작성한 리뷰가 있습니다. 내 리뷰를 수정해 주세요.'}) from error


class MyReviews(CommunityAPI, generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ReviewSerializer

    def get_queryset(self):
        reviews = Review.objects.select_related('author').filter(author=self.request.user, archived=False)
        kind = self.request.query_params.get('kind')
        if kind is not None:
            kind = serializers.ChoiceField(['object', 'mission']).run_validation(kind)
            reviews = reviews.filter(kind=kind)
        return reviews

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        missions = ChronicleMission.objects.filter(
            pk__in=[review.target for review in page if review.kind == 'mission']
        ).values_list('pk', 'metadata')
        titles = {pk: metadata.get('title', pk) for pk, metadata in missions}
        data = self.get_serializer(page, many=True).data
        for review in data:
            if review['kind'] == 'mission':
                review['target_title'] = titles.get(review['target'], review['target'])
            else:
                entry = codex_entry(review['target'])
                if entry:
                    review['target_title'] = entry[2]
        return self.get_paginated_response(data)


class OwnerOrStaff(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        return (request.method in permissions.SAFE_METHODS or request.user.pk == obj.author_id
                or (request.method == 'DELETE' and request.user.is_staff))


class ReviewDetail(CommunityAPI, generics.RetrieveUpdateDestroyAPIView):
    queryset = Review.objects.select_related('author').filter(archived=False)
    serializer_class = ReviewSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, OwnerOrStaff]


class SkyVisibility(serializers.Serializer):
    ids = serializers.ListField(child=serializers.CharField(max_length=255), max_length=5000)
    categories = serializers.ListField(child=serializers.CharField(max_length=80), max_length=100)


class SkyDisplay(serializers.Serializer):
    labels = serializers.BooleanField()
    orbits = serializers.BooleanField()
    asterisms = serializers.BooleanField()
    clouds = serializers.BooleanField()
    gridMode = serializers.ChoiceField(['off', 'horizontal', 'equatorial'])
    hidden = SkyVisibility()


class SkyState(serializers.Serializer):
    display = SkyDisplay(required=False)
    subject = serializers.CharField(max_length=255, required=False)
    body = serializers.ChoiceField(sorted(BODY_IDS))
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    alt = serializers.FloatField(min_value=-500, max_value=9000)
    azimuth = serializers.FloatField(min_value=0, max_value=360)
    altitude = serializers.FloatField(min_value=-90, max_value=90)
    fov = serializers.FloatField(min_value=1 / 3600, max_value=100)
    timeMs = serializers.IntegerField(min_value=-62135596800000, max_value=253402300799999)

    def validate(self, attrs):
        if any(isinstance(v, float) and not math.isfinite(v) for v in attrs.values()):
            raise serializers.ValidationError('촬영 좌표는 유한한 숫자여야 합니다.')
        return attrs


class PlanRef(serializers.Serializer):
    target = serializers.CharField(max_length=120)
    start = serializers.DateTimeField(required=False)
    place = serializers.CharField(max_length=120, required=False, allow_blank=True)


class ShotSerializer(serializers.ModelSerializer):
    author = serializers.CharField(source='author.username', read_only=True)
    author_id = serializers.IntegerField(read_only=True)
    image_url = serializers.SerializerMethodField()
    thumbnail_url = serializers.SerializerMethodField()
    likes_count = serializers.IntegerField(read_only=True, default=0)
    comments_count = serializers.IntegerField(read_only=True, default=0)
    liked = serializers.BooleanField(read_only=True, default=False)
    image = serializers.FileField(write_only=True, required=True)
    mode = serializers.ChoiceField(SkyShot.Mode.choices, default=SkyShot.Mode.GROUND)
    sky = serializers.JSONField(required=False, allow_null=True)
    scene = serializers.JSONField(required=False, allow_null=True)
    subject = serializers.CharField(max_length=255, required=False, allow_blank=True)
    subject_title = serializers.SerializerMethodField()
    parent = serializers.PrimaryKeyRelatedField(queryset=SkyShot.objects.all(), required=False, allow_null=True)
    parent_title = serializers.CharField(source='parent.title', read_only=True, default=None)
    remixes_count = serializers.IntegerField(read_only=True, default=0)
    plan = serializers.JSONField(required=False, allow_null=True)
    event = serializers.RegexField(r'\A[a-z0-9-]{0,60}\Z', required=False, allow_blank=True)
    challenge = serializers.CharField(max_length=40, required=False, allow_blank=True)
    challenge_title = serializers.SerializerMethodField()
    achievement = serializers.JSONField(required=False, allow_null=True)
    saved = serializers.BooleanField(read_only=True, default=False)
    tags = serializers.SerializerMethodField()

    class Meta:
        model = SkyShot
        fields = ['id', 'author', 'author_id', 'title', 'body', 'image', 'image_url',
                  'thumbnail_url', 'likes_count', 'comments_count', 'liked', 'mode', 'sky', 'scene',
                  'subject', 'subject_title', 'parent', 'parent_title', 'remixes_count', 'plan', 'event',
                  'challenge', 'challenge_title', 'achievement', 'saved', 'tags', 'created_at']

    def get_tags(self, shot):
        return [tag for tag in (shot.tags or '').split('|') if tag]

    def get_subject_title(self, shot):
        entry = codex_entry(shot.subject) if shot.subject else None
        return entry[2] if entry else None

    def get_challenge_title(self, shot):
        from .social import challenge_by_key
        row = challenge_by_key(shot.challenge) if shot.challenge else None
        return row['title'] if row else None

    def validate_challenge(self, value):
        # 진행 중인 챌린지에만 참여할 수 있다(지난 주제에 뒤늦게 끼워 넣지 않게)
        from .social import current_challenge
        if value and value != current_challenge()['key']:
            raise serializers.ValidationError('이번 주 챌린지에만 참여할 수 있어요.')
        return value

    def validate_achievement(self, value):
        if value is None:
            return None
        if (not isinstance(value, dict) or value.get('kind') not in ('odyssey', 'sandbox')
                or not isinstance(value.get('title'), str) or len(json.dumps(value)) > 4000):
            raise serializers.ValidationError('탐사 기록 형식이 올바르지 않아요.')
        return value

    def validate_scene(self, value):
        if value is None:
            return None
        if not isinstance(value, dict) or len(json.dumps(value)) > 300_000:
            raise serializers.ValidationError('장면 상태는 300KB 이하의 객체여야 합니다.')
        return value

    def validate_plan(self, value):
        if value is None:
            return None
        plan = PlanRef(data=value)
        plan.is_valid(raise_exception=True)
        # validated_data의 start는 datetime이라 JSON 칸에 저장할 수 없다. 글자로 바꾼 값을 저장한다.
        return plan.data

    def validate_subject(self, value):
        return (object_id(value) or '') if value else ''

    def validate(self, attrs):
        # 제목·설명의 #해시태그를 검색용 태그로 모은다(수정 때도 다시 모은다)
        if {'title', 'body'} & attrs.keys():
            title = attrs.get('title', self.instance.title if self.instance else '')
            body = attrs.get('body', self.instance.body if self.instance else '')
            attrs['tags'] = extract_tags(title, body)
        if self.instance:
            return attrs
        mode = attrs.get('mode', SkyShot.Mode.GROUND)
        if mode == SkyShot.Mode.PHOTO:
            # 직접 찍은 사진. 하늘은 선택이다(EXIF 촬영 시각·위치를 사용자가 연결하기로 했을 때만 온다).
            # 위치는 집 주소가 드러나지 않게 0.1°(약 10km) 격자로 뭉개서 저장한다. 하늘을 다시 여는 데는 충분하다.
            attrs['scene'] = None
            sky = attrs.get('sky')
            if sky:
                if sky['body'] != 'earth':
                    raise serializers.ValidationError({'sky': '직접 찍은 사진은 지구의 하늘만 연결할 수 있어요.'})
                sky['lat'], sky['lon'] = round(sky['lat'], 1), round(sky['lon'], 1)
                sky.pop('display', None)
                if not attrs.get('event'):
                    from .constellation import match_event
                    attrs['event'] = match_event(sky['timeMs'])
            return attrs
        if mode == SkyShot.Mode.GROUND:
            if not attrs.get('sky'):
                raise serializers.ValidationError({'sky': '플라네타리움 사진에는 하늘 상태가 필요합니다.'})
            attrs['scene'] = None
            attrs.setdefault('subject', attrs['sky'].get('subject', ''))
            if not attrs.get('event'):
                from .constellation import match_event
                attrs['event'] = match_event(attrs['sky']['timeMs'])
        else:
            if not attrs.get('scene'):
                raise serializers.ValidationError({'scene': '장면을 다시 열 상태가 필요합니다.'})
            attrs['sky'] = None
        return attrs

    def get_image_url(self, shot):
        return f'/api/v1/sky-shots/{shot.pk}/image/{file_version(shot.image)}/'

    def get_thumbnail_url(self, shot):
        return f'/api/v1/sky-shots/{shot.pk}/thumbnail/{file_version(shot.thumbnail)}/'

    def validate_sky(self, value):
        if value is None:
            return None
        serializer = SkyState(data=value)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if 'subject' in data:
            subject = object_id(data['subject'])
            if subject:
                data['subject'] = subject
            else:
                data.pop('subject')
        return data

    def validate_image(self, upload):
        if upload.size > 5 * 1024 * 1024:
            raise serializers.ValidationError('사진은 5MB 이하여야 합니다.')
        try:
            return jpeg_pair(upload)
        except (ValueError, UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
            raise ValidationError('유효한 JPEG, PNG 또는 WebP 사진을 업로드해 주세요. 사진은 최대 1,600만 픽셀입니다.') from error

    def create(self, data):
        image, thumbnail = data.pop('image')
        name = f'{uuid.uuid4().hex}.jpg'
        shot = SkyShot(**data)
        try:
            with transaction.atomic():
                shot.image.save(name, ContentFile(image), save=False)
                shot.thumbnail.save(name, ContentFile(thumbnail), save=False)
                shot.save()
        except Exception:
            for file in (shot.image, shot.thumbnail):
                if file.name:
                    file.storage.delete(file.name)
            raise
        return shot

    def update(self, instance, data):
        if {'sky', 'image', 'scene', 'mode', 'parent', 'achievement', 'challenge'} & data.keys():
            raise serializers.ValidationError('게시한 사진과 촬영 상태는 변경할 수 없습니다.')
        return super().update(instance, data)


def shot_count(model):
    counter = model.objects.filter(shot_id=OuterRef('pk')).order_by().values('shot_id').annotate(total=Count('pk'))
    return Coalesce(Subquery(counter.values('total')), 0)


def shot_rows(user):
    from .models import ShotSave
    liked = Exists(ShotLike.objects.filter(shot_id=OuterRef('pk'), author=user)) if user.is_authenticated else Value(False)
    saved = Exists(ShotSave.objects.filter(shot_id=OuterRef('pk'), user=user)) if user.is_authenticated else Value(False)
    remixes = SkyShot.objects.filter(parent_id=OuterRef('pk')).order_by().values('parent_id').annotate(total=Count('pk'))
    return SkyShot.objects.select_related('author', 'parent').annotate(
        likes_count=shot_count(ShotLike), comments_count=shot_count(ShotComment), liked=liked, saved=saved,
        remixes_count=Coalesce(Subquery(remixes.values('total')), 0),
    ).order_by('-created_at', '-pk')


class ShotQuery(serializers.Serializer):
    body = serializers.ChoiceField(sorted(BODY_IDS), required=False)
    subject = serializers.CharField(max_length=255, required=False)
    mode = serializers.ChoiceField(SkyShot.Mode.choices, required=False)
    event = serializers.CharField(max_length=60, required=False)
    parent = serializers.IntegerField(required=False, min_value=1)
    author = serializers.CharField(max_length=150, required=False)
    challenge = serializers.CharField(max_length=40, required=False)
    following = serializers.BooleanField(required=False, default=False)
    tag = serializers.CharField(max_length=40, required=False)
    q = serializers.CharField(max_length=60, required=False)
    sort = serializers.ChoiceField(['recent', 'popular', 'nearby'], default='recent')
    lat = serializers.FloatField(required=False, min_value=-90, max_value=90)
    lon = serializers.FloatField(required=False, min_value=-180, max_value=180)

    def validate(self, data):
        if data['sort'] == 'nearby' and not all(math.isfinite(data.get(key, math.nan)) for key in ('lat', 'lon')):
            raise ValidationError('가까운 관측지를 보려면 위도와 경도가 필요합니다.')
        return data


class Shots(CommunityAPI, generics.ListCreateAPIView):
    serializer_class = ShotSerializer
    throttle_classes = [UploadThrottle]

    def get_queryset(self):
        query = ShotQuery(data=self.request.query_params)
        query.is_valid(raise_exception=True)
        filters = query.validated_data
        rows = shot_rows(self.request.user)
        if 'body' in filters:
            rows = rows.filter(sky__body=filters['body'])
        if 'subject' in filters:
            rows = rows.filter(subject=review_target('object', filters['subject']))
        for key in ('mode', 'event', 'parent', 'challenge'):
            if key in filters:
                rows = rows.filter(**{key: filters[key]})
        if 'author' in filters:
            rows = rows.filter(author__username=filters['author'])
        if 'tag' in filters:
            tag = normalize_tag(filters['tag'])
            rows = rows.filter(tags__contains=f'|{tag}|') if tag else rows.none()
        if filters.get('q', '').strip():
            words = filters['q'].split()[:5]
            for word in words:
                rows = rows.filter(Q(title__icontains=word) | Q(body__icontains=word) | Q(tags__contains=f'|{normalize_tag(word)}|'))
        if filters['sort'] == 'popular':
            return rows.order_by('-likes_count', '-created_at', '-pk')
        if filters['sort'] == 'nearby':
            lat, lon = map(math.radians, (filters['lat'], filters['lon']))
            shot_lat = Radians(Cast('sky__lat', FloatField()))
            shot_lon = Radians(Cast('sky__lon', FloatField()))
            # Cosine of the central angle preserves great-circle distance ordering.
            proximity = math.sin(lat) * Sin(shot_lat) + math.cos(lat) * Cos(shot_lat) * Cos(shot_lon - lon)
            return rows.filter(sky__body='earth').order_by(proximity.desc(), '-created_at', '-pk')
        if filters.get('following'):
            rows = rows.filter(author__followers__follower=self.request.user) if self.request.user.is_authenticated else rows.none()
        return rows

    def create(self, request, *args, **kwargs):
        # 본문을 읽기(임시 파일로 받기) 전에 크기부터 본다. 큰 요청으로 디스크·메모리를 채우지 못하게 한다.
        try:
            length = int(request.META.get('CONTENT_LENGTH') or 0)
        except ValueError:
            length = 0
        if length > settings.COMMUNITY_MAX_UPLOAD_BYTES:
            return Response({'detail': '사진이 너무 커요. 5MB 이하로 줄여 주세요.'}, status=413)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class MyShots(CommunityAPI, generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ShotSerializer

    def get_queryset(self):
        return shot_rows(self.request.user).filter(author=self.request.user)


class ShotDetail(CommunityAPI, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ShotSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly, OwnerOrStaff]

    def get_queryset(self):
        return shot_rows(self.request.user)


def file_version(file):
    return sha256(file.name.encode('utf-8')).hexdigest()[:32]


def serve_shot_file(request, pk, field, version):
    shot = get_object_or_404(SkyShot.objects.only(field), pk=pk)
    file = getattr(shot, field)
    current_version = file_version(file)
    if version is not None and version != current_version:
        raise Http404
    etag = f'"{current_version}"'
    cache = 'public, max-age=31536000, immutable' if version else 'public, max-age=300, must-revalidate'
    headers = {'ETag': etag, 'Cache-Control': cache,
               'X-Content-Type-Options': 'nosniff'}
    if any(tag == '*' or tag.removeprefix('W/') == etag for tag in parse_etags(request.headers.get('If-None-Match', ''))):
        return HttpResponseNotModified(headers=headers)
    try:
        return FileResponse(file.open('rb'), content_type='image/jpeg', headers=headers)
    except FileNotFoundError as error:
        raise Http404 from error


def shot_image(request, pk, version=None):
    return serve_shot_file(request, pk, 'image', version)


def shot_thumbnail(request, pk, version=None):
    return serve_shot_file(request, pk, 'thumbnail', version)


class ShotSubjects(CommunityAPI, generics.GenericAPIView):
    def get(self, request):
        targets = SkyShot.objects.order_by().exclude(subject='').values_list('subject', flat=True).distinct()
        entries = [codex_entry(target) for target in targets]
        return Response(sorted([{'id': entry[1], 'title': entry[2]} for entry in entries if entry],
                               key=lambda entry: entry['title']))


class Recommendations(CommunityAPI, generics.GenericAPIView):
    def get(self, request):
        mission_id = request.query_params.get('mission')
        if not mission_id:
            return Response([])
        mission = get_object_or_404(ChronicleMission, pk=mission_id)
        meta = mission.metadata
        reasons = {'category': '같은 임무 분류', 'country': '같은 국가', 'agency': '같은 기관'}

        def matches(candidate):
            return [label for key, label in reasons.items()
                    if meta.get(key) and meta[key] == candidate.metadata.get(key)]

        def score(candidate):
            return (-len(matches(candidate)), abs((candidate.timeline_date - mission.timeline_date).days), candidate.pk)

        ordered = sorted(ChronicleMission.objects.exclude(pk=mission_id).defer('stage'), key=score)[:5]
        return Response([{'id': item.pk, 'title': item.metadata.get('title', item.pk),
                          'reason': ' · '.join(matches(item)) or '가까운 시기의 임무'} for item in ordered])

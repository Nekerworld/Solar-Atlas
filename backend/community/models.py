from django.conf import settings
from django.db import models, transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver


class Review(models.Model):
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(max_length=8)
    target = models.CharField(max_length=255)
    rating = models.PositiveSmallIntegerField()
    body = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)
    archived = models.BooleanField(default=False, editable=False)

    class Meta:
        ordering = ['-created_at', '-pk']
        indexes = [models.Index(fields=['kind', 'target', '-created_at'])]
        constraints = [
            models.CheckConstraint(condition=models.Q(rating__range=(1, 5)), name='community_review_rating'),
            models.UniqueConstraint(fields=['author', 'kind', 'target'], condition=models.Q(archived=False),
                                    name='community_one_active_review'),
        ]


class SkyShot(models.Model):
    """Constellation 게시물: Solar Atlas 어느 모드에서든 찍은 한 장면.

    sky는 플라네타리움(ground) 장면의 하늘 상태, scene은 그 밖의 모드가 장면을 다시 여는 데 쓰는 상태다.
    """
    class Mode(models.TextChoices):
        GROUND = 'ground', 'Planetarium'
        SOLAR = 'solar', 'Universe'
        ODYSSEY = 'odyssey', 'Odyssey'
        GENESIS = 'genesis', 'Genesis'
        SANDBOX = 'sandbox', 'Sandbox'
        CHRONICLE = 'chronicle', 'Chronicle'
        # 망원경·카메라로 직접 찍은 사진. 하늘(sky)은 EXIF에서 연결했을 때만 있다.
        PHOTO = 'photo', 'Photo'

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    title = models.CharField(max_length=80)
    body = models.TextField(max_length=2000, blank=True)
    image = models.ImageField(upload_to='community/photos', max_length=200)
    thumbnail = models.ImageField(upload_to='community/thumbs', max_length=200)
    mode = models.CharField(max_length=10, choices=Mode.choices, default=Mode.GROUND, db_index=True)
    sky = models.JSONField(null=True, blank=True)
    scene = models.JSONField(null=True, blank=True)
    # 장면의 주인공 천체(코덱스 object_id). 모드를 넘어 같은 천체 장면을 묶고 추천에 쓴다.
    subject = models.CharField(max_length=255, blank=True, db_index=True)
    # "이 장면에서 출발": 다른 게시물의 장면을 열어 바꿔 찍은 리믹스의 원본
    parent = models.ForeignKey('self', null=True, blank=True, related_name='remixes', on_delete=models.SET_NULL)
    # 플래너 관측 계획에서 출발한 관측 인증({target, start, place})
    plan = models.JSONField(null=True, blank=True)
    # 같은 천문 이벤트(유성우·월식 등)를 함께 본 장면 묶음 키
    event = models.CharField(max_length=60, blank=True, db_index=True)
    # 이번 주 챌린지(주제) 참여 키, 예: 2026-w50
    challenge = models.CharField(max_length=40, blank=True, db_index=True)
    # 오디세이·샌드박스 탐사 기록 카드({kind, title, detail, stats}). 사진 대신 기록을 공유하는 게시물
    achievement = models.JSONField(null=True, blank=True)
    # 제목·설명의 #해시태그. 검색용으로 `|태그1|태그2|` 꼴로 저장한다(community/tags.py)
    tags = models.CharField(max_length=340, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']
        constraints = [
            models.CheckConstraint(condition=models.Q(mode='ground', sky__isnull=False) | models.Q(mode='photo')
                                   | (~models.Q(mode__in=['ground', 'photo']) & models.Q(scene__isnull=False)),
                                   name='community_shot_has_state'),
        ]


@receiver(post_delete, sender=SkyShot)
def remove_photo_files(sender, instance, using, **kwargs):
    for file in (instance.image, instance.thumbnail):
        if file.name:
            transaction.on_commit(lambda file=file: file.storage.delete(file.name), using=using, robust=True)


class ShotComment(models.Model):
    shot = models.ForeignKey(SkyShot, related_name='comments', on_delete=models.CASCADE)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    body = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']


class ShotLike(models.Model):
    shot = models.ForeignKey(SkyShot, related_name='likes', on_delete=models.CASCADE)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['shot', 'author'], name='community_unique_shot_like')]


class Report(models.Model):
    class Kind(models.TextChoices):
        REVIEW = 'review', '리뷰'
        SHOT = 'shot', '사진'
        COMMENT = 'comment', '댓글'

    reporter = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)
    kind = models.CharField(max_length=8, choices=Kind.choices)
    target_id = models.PositiveBigIntegerField()
    reason = models.TextField(max_length=500)
    target_excerpt = models.TextField(max_length=500, blank=True)
    resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']
        constraints = [models.UniqueConstraint(fields=['reporter', 'kind', 'target_id'], name='community_unique_report')]


class UserData(models.Model):
    """Solar Atlas 계정에 묶인 개인 기록(탐사 진행·즐겨찾기 등). 키마다 JSON 한 덩어리."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='atlas_data', on_delete=models.CASCADE)
    key = models.CharField(max_length=80)
    value = models.JSONField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'key'], name='community_userdata_unique_key')]


class ShotSave(models.Model):
    """저장(북마크): 나중에 Solar Atlas에서 다시 열어 볼 장면. 좋아요보다 강한 관심 신호로 추천에도 쓴다."""
    shot = models.ForeignKey(SkyShot, related_name='saves', on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='saved_shots', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']
        constraints = [models.UniqueConstraint(fields=['shot', 'user'], name='community_unique_shot_save')]


class Follow(models.Model):
    follower = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='following', on_delete=models.CASCADE)
    followee = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='followers', on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['follower', 'followee'], name='community_unique_follow'),
            models.CheckConstraint(condition=~models.Q(follower=models.F('followee')), name='community_no_self_follow'),
        ]


class Notification(models.Model):
    """내 장면·계정에 일어난 일(좋아요·댓글·리믹스·팔로우). 다시 들어올 이유를 만든다."""
    class Kind(models.TextChoices):
        LIKE = 'like', '좋아요'
        COMMENT = 'comment', '댓글'
        REMIX = 'remix', '리믹스'
        FOLLOW = 'follow', '팔로우'

    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='notifications', on_delete=models.CASCADE)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='+', on_delete=models.CASCADE)
    kind = models.CharField(max_length=8, choices=Kind.choices)
    shot = models.ForeignKey(SkyShot, null=True, blank=True, related_name='+', on_delete=models.CASCADE)
    excerpt = models.CharField(max_length=120, blank=True)
    read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-pk']
        indexes = [models.Index(fields=['recipient', 'read', '-created_at'])]


class EventCheckIn(models.Model):
    """천문 이벤트 밤의 '나도 봤어요'. 위치는 개인정보라 0.5° 격자(약 50km)로 뭉개서만 저장한다."""
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name='event_checkins', on_delete=models.CASCADE)
    event = models.CharField(max_length=60, db_index=True)
    lat = models.FloatField(null=True, blank=True)
    lon = models.FloatField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'event'], name='community_unique_checkin')]


# ── 알림: 좋아요·댓글·리믹스·팔로우가 생기면 상대에게 알린다(내가 나에게 한 일은 빼고) ──
from django.db.models.signals import post_save  # noqa: E402


def notify(recipient_id, actor_id, kind, shot=None, excerpt=''):
    if recipient_id == actor_id:
        return
    Notification.objects.create(recipient_id=recipient_id, actor_id=actor_id, kind=kind, shot=shot, excerpt=excerpt[:120])


@receiver(post_save, sender=ShotLike)
def notify_like(sender, instance, created, **kwargs):
    if created:
        notify(instance.shot.author_id, instance.author_id, Notification.Kind.LIKE, instance.shot, instance.shot.title)


@receiver(post_save, sender=ShotComment)
def notify_comment(sender, instance, created, **kwargs):
    if created:
        notify(instance.shot.author_id, instance.author_id, Notification.Kind.COMMENT, instance.shot, instance.body)


@receiver(post_save, sender=SkyShot)
def notify_remix(sender, instance, created, **kwargs):
    if created and instance.parent_id:
        parent = instance.parent
        notify(parent.author_id, instance.author_id, Notification.Kind.REMIX, instance, parent.title)


@receiver(post_save, sender=Follow)
def notify_follow(sender, instance, created, **kwargs):
    if created:
        notify(instance.followee_id, instance.follower_id, Notification.Kind.FOLLOW)

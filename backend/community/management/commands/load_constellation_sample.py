"""Constellation 샘플 데이터(관측가 20명, 장면 41개, 좋아요·댓글·팔로우)를 두 묶음으로 나눠 넣는다.

사진 파일은 fixture가 담지 못해 MEDIA_ROOT로 먼저 복사한다. 게시물 번호는 DB가 새로 매기므로
이미 다른 글이 있는 DB에도 넣을 수 있고, 샘플과 같은 아이디나 사진이 이미 있으면 아무것도 바꾸지 않는다.
샘플 계정 비밀번호는 개발(DEBUG)에서만 constellation-demo 이고, 운영에서는 로그인할 수 없게 막는다.

2차 묶음(constellation_sample_2.json)은 1차 샘플이 들어 있는 DB에만, 한 번만 더한다. 1차 글에 다는 댓글·좋아요도 담겨 있다.

--if-empty: 1차 묶음은 게시물이 하나도 없을 때만 넣는다(배포 시작 스크립트용).
"""
import json
import shutil
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils.dateparse import parse_datetime

from community.models import Follow, ShotComment, ShotLike, SkyShot

FIXTURES = Path(__file__).resolve().parents[2] / 'fixtures'
User = get_user_model()


class Command(BaseCommand):
    help = 'Constellation 샘플 사진과 글(constellation_sample.json)을 넣는다.'

    def add_arguments(self, parser):
        parser.add_argument('--if-empty', action='store_true', help='게시물이 하나도 없을 때만 넣는다')

    def handle(self, *args, **options):
        first = self.read('constellation_sample.json')
        self.add_first(first, options['if_empty'])
        self.add_second(first, self.read('constellation_sample_2.json'))

    @staticmethod
    def read(name):
        rows = {}
        for row in json.loads((FIXTURES / name).read_text(encoding='utf-8')):
            rows.setdefault(row['model'], []).append(row)
        return rows

    @staticmethod
    def taken(rows):
        """실제 사용자가 같은 아이디를 쓰고 있을 수 있으므로 덮어쓰지 않는다"""
        names = [row['fields']['username'] for row in rows['auth.user']]
        images = [row['fields']['image'] for row in rows['community.skyshot']]
        return User.objects.filter(username__in=names).exists() or SkyShot.objects.filter(image__in=images).exists()

    def add_first(self, rows, if_empty):
        if if_empty and SkyShot.objects.exists():
            self.stdout.write('Constellation 샘플: 이미 게시물이 있어 건너뜁니다.')
        elif self.taken(rows):
            self.stdout.write('Constellation 샘플: 같은 아이디나 사진이 이미 있어 건너뜁니다.')
        else:
            self.store(rows, {}, {})

    def add_second(self, first, rows):
        # 가입 시각까지 같아야 1차 샘플 계정으로 본다. 같은 아이디의 실제 사용자 이름으로 글을 쓰지 않기 위해서다
        joined = {row['fields']['username']: parse_datetime(row['fields']['date_joined']) for row in first['auth.user']}
        people = {user.username: user for user in User.objects.filter(username__in=joined)
                  if user.date_joined == joined[user.username]}
        images = {row['fields']['image']: row['pk'] for row in first['community.skyshot']}
        posts = {images[shot.image.name]: shot for shot in SkyShot.objects.filter(image__in=images)}
        if len(people) < len(joined) or self.taken(rows):
            self.stdout.write('Constellation 샘플 2차: 이미 넣었거나 1차 샘플이 없어 건너뜁니다.')
            return
        self.store(rows, people, posts)
        # 천체를 가운데 두고 다시 자른 1차 썸네일로 바꾼다
        for row in first['community.skyshot']:
            shot, name = posts.get(row['pk']), row['fields']['thumbnail']
            if shot and shot.thumbnail.name != name:
                self.copy_media(name)
                old, shot.thumbnail.name = shot.thumbnail.name, name
                shot.save(update_fields=['thumbnail'])
                shot.thumbnail.storage.delete(old)

    @staticmethod
    def copy_media(name):
        target = Path(settings.MEDIA_ROOT) / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(FIXTURES / 'sample_media' / name, target)

    def store(self, rows, people, posts):
        users, shots = rows['auth.user'], rows['community.skyshot']
        for row in shots:
            for name in (row['fields']['image'], row['fields']['thumbnail']):
                self.copy_media(name)
        with transaction.atomic():
            self.load(rows, people, posts)
        self.stdout.write(f'Constellation 샘플: 관측가 {len(users)}명, 장면 {len(shots)}개를 넣었습니다.')

    def load(self, rows, people, posts):
        for row in rows['auth.user']:
            fields = row['fields']
            people[fields['username']] = User.objects.create(
                username=fields['username'], date_joined=parse_datetime(fields['date_joined']),
                password=fields['password'] if settings.DEBUG else make_password(None),
            )
        # created_at은 auto_now_add라 만든 뒤에 샘플 시각으로 고친다. bulk_create는 알림 신호를 부르지 않는다.
        for row in sorted(rows['community.skyshot'], key=lambda row: row['fields']['created_at']):
            fields = dict(row['fields'])
            created, parent = parse_datetime(fields.pop('created_at')), fields.pop('parent')
            [author] = fields.pop('author')
            [shot] = SkyShot.objects.bulk_create([SkyShot(
                **fields, author=people[author], parent=posts.get(parent),
            )])
            SkyShot.objects.filter(pk=shot.pk).update(created_at=created)
            posts[row['pk']] = shot
        ShotLike.objects.bulk_create([
            ShotLike(shot=posts[row['fields']['shot']], author=people[row['fields']['author'][0]]) for row in rows['community.shotlike']
            if row['fields']['shot'] in posts
        ])
        for row in sorted(rows['community.shotcomment'], key=lambda row: row['fields']['created_at']):
            fields = row['fields']
            if fields['shot'] not in posts:  # 그사이 지워진 1차 글
                continue
            [comment] = ShotComment.objects.bulk_create([ShotComment(
                shot=posts[fields['shot']], author=people[fields['author'][0]], body=fields['body'],
            )])
            ShotComment.objects.filter(pk=comment.pk).update(created_at=parse_datetime(fields['created_at']))
        Follow.objects.bulk_create([
            Follow(follower=people[row['fields']['follower'][0]], followee=people[row['fields']['followee'][0]])
            for row in rows.get('community.follow', [])
        ], ignore_conflicts=True)

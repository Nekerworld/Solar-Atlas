import io
import json
import tempfile
from pathlib import Path
from datetime import date, datetime, timezone
from urllib.parse import urlsplit

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from api.models import ChronicleMission
from .models import Notification, Report, Review, ShotComment, SkyShot
from django.db import IntegrityError, transaction


class CommunityTests(TestCase):
    base = '/api/v1/'
    password = 'Atlas-test!63-moons'

    def setUp(self):
        cache.clear()

    def account(self, username):
        client = APIClient()
        data = {'username': username, 'password': self.password}
        self.assertEqual(client.post(self.base + 'accounts/signup/', data).status_code, 201)
        response = client.post(self.base + 'accounts/login/', data, HTTP_X_ATLAS_CLIENT='1')
        self.assertEqual(response.status_code, 200)
        # 갱신 토큰은 본문이 아니라 HttpOnly 쿠키로만 온다
        self.assertNotIn('refresh', response.data)
        cookie = response.cookies['atlas_refresh']
        self.assertTrue(cookie['httponly'])
        client.credentials(HTTP_AUTHORIZATION='Bearer ' + response.data['access'], HTTP_X_ATLAS_CLIENT='1')
        return client, cookie.value

    def test_review_permissions_and_refresh_revocation(self):
        writer, refresh = self.account('writer')
        reader, _ = self.account('reader')
        path = self.base + 'reviews/'
        review = {'kind': 'object', 'target': 'sol:Earth', 'rating': 5, 'body': 'Observation'}
        self.assertEqual(APIClient().post(path, review).status_code, 401)
        response = writer.post(path, review)
        self.assertEqual(response.status_code, 201)
        detail = f"{path}{response.data['id']}/"
        self.assertEqual(reader.get(path, {'kind':'object', 'target':'sol:Earth'}).data['count'], 1)
        self.assertEqual(reader.delete(detail).status_code, 403)
        self.assertEqual(writer.patch(detail, {'rating': 6}).status_code, 400)
        self.assertEqual(writer.patch(detail, {'rating': 4}).status_code, 200)
        self.assertEqual(writer.delete(detail).status_code, 204)
        logout = writer.post(self.base + 'accounts/logout/')
        self.assertEqual(logout.status_code, 204)
        self.assertEqual(logout.cookies['atlas_refresh'].value, '')
        other = APIClient(HTTP_X_ATLAS_CLIENT='1')
        other.cookies['atlas_refresh'] = refresh
        self.assertEqual(other.post(self.base + 'accounts/refresh/').status_code, 401)

    def test_public_sky_shot_preserves_camera_state(self):
        writer, _ = self.account('photographer')
        reader, _ = self.account('observer')
        state = {'body': 'moon', 'lat': 23.5, 'lon': 10.6, 'alt': 0, 'fov': 43.25,
                 'azimuth': 173.1, 'altitude': 46.5, 'timeMs': 1765212345678,
                 'display': {'labels': False, 'orbits': True, 'asterisms': True, 'clouds': False,
                             'gridMode': 'horizontal', 'hidden': {'ids': ['moon'], 'categories': ['craft']}}}
        image = io.BytesIO()
        Image.new('RGB', (20, 10), (8, 32, 98)).save(image, 'PNG')
        response = writer.post(self.base + 'sky-shots/', {
            'image': SimpleUploadedFile('sky.png', image.getvalue(), 'image/png'),
            'title': 'Night sky', 'sky': json.dumps(state),
        }, format='multipart')
        self.assertEqual(response.status_code, 201, response.data)
        detail = f"{self.base}sky-shots/{response.data['id']}/"
        self.assertEqual(reader.get(detail).data['sky'], state)
        self.assertEqual(reader.get(response.data['image_url'])['Content-Type'], 'image/jpeg')
        self.assertEqual(reader.delete(detail).status_code, 403)
        mine = self.base + 'accounts/me/sky-shots/'
        self.assertEqual(APIClient().get(mine).status_code, 401)
        self.assertEqual(writer.get(mine).data['count'], 1)
        self.assertEqual(reader.get(mine).data['count'], 0)
        self.assertEqual(reader.patch(detail, {'title': 'Forbidden'}).status_code, 403)
        updated = writer.patch(detail, {'title': 'Updated', 'body': 'Cloudless tonight'})
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(reader.get(detail).data['title'], 'Updated')
        self.assertEqual(reader.get(detail).data['sky'], state)
        self.assertEqual(writer.patch(detail, {'sky': {**state, 'lat': 1}}, format='json').status_code, 400)
        self.assertEqual(writer.delete(detail).status_code, 204)
        self.assertEqual(writer.get(mine).data['count'], 0)
        self.assertEqual(reader.get(detail).status_code, 404)
        self.assertEqual(reader.get(response.data['image_url']).status_code, 404)


    def test_private_reviews_partition_by_kind_and_author(self):
        writer, _ = self.account('reviewer')
        reader, _ = self.account('other-reviewer')
        mission = ChronicleMission.objects.create(
            id='observatory-demo', timeline_date=date(2026, 1, 1), position=0,
            metadata={'title': 'Observatory Demo'},
        )
        reviews = self.base + 'reviews/'
        for client, target, kind in [(writer, 'sol:Earth', 'object'),
                                     (writer, mission.pk, 'mission'),
                                     (reader, 'sol:Mars', 'object')]:
            self.assertEqual(client.post(reviews, {
                'kind': kind, 'target': target, 'rating': 4, 'body': 'Observation',
            }).status_code, 201)
        mine = self.base + 'accounts/me/reviews/'
        self.assertEqual(APIClient().get(mine).status_code, 401)
        self.assertEqual(writer.get(mine).data['count'], 2)
        self.assertEqual(writer.get(mine, {'kind': 'object'}).data['results'][0]['target'], 'sol:Earth')
        self.assertEqual(writer.get(mine, {'kind': 'mission'}).data['results'][0]['target_title'], 'Observatory Demo')
        self.assertEqual(reader.get(mine).data['count'], 1)


    def test_public_review_validation_single_rating_and_pagination(self):
        writer, _ = self.account('pagination-reviewer')
        path = self.base + 'reviews/'
        for query in ({}, {'kind': 'object'}, {'target': 'sol:Earth'}, {'kind': 'bad', 'target': 'sol:Earth'}):
            self.assertEqual(writer.get(path, query).status_code, 400)
        payload = {'kind': 'object', 'target': 'sol:Earth', 'rating': 5, 'body': 'Observation'}
        self.assertEqual(writer.post(path, {**payload, 'target': 'sol:MadeUpPlanet'}).status_code, 400)
        first = writer.post(path, payload)
        self.assertEqual(first.status_code, 201, first.data)
        self.assertEqual(writer.post(path, payload).status_code, 400)
        author_id = first.data['author_id']
        with self.assertRaises(IntegrityError), transaction.atomic():
            Review.objects.create(author_id=author_id, **payload)
        self.assertEqual(writer.get(path, dict(kind='object', target='sol:Earth')).data['my_review']['id'], first.data['id'])

        people = get_user_model().objects.bulk_create([get_user_model()(username=f'page-{i}') for i in range(21)])
        Review.objects.bulk_create([Review(author=person, **{**payload, 'rating': 4}) for person in people])
        data = writer.get(path, dict(kind='object', target='sol:Earth', page=2)).data
        self.assertEqual(data['count'], 22)
        self.assertAlmostEqual(data['avg_rating'], 89 / 22)
        self.assertEqual(len(data['results']), 2)
        self.assertEqual(data['my_review']['id'], first.data['id'])

    def test_thumbnail_etag_and_photo_community_actions(self):
        writer, _ = self.account('photo-owner')
        reader, _ = self.account('photo-reader')
        state = {'body': 'earth', 'lat': 37.5, 'lon': 127, 'alt': 0, 'fov': 45,
                 'azimuth': 180, 'altitude': 30, 'timeMs': 1765212345678, 'subject': 'sol:Moon'}
        image = io.BytesIO()
        Image.new('RGB', (1200, 700), (8, 32, 98)).save(image, 'PNG')
        shot = writer.post(self.base + 'sky-shots/', {
            'image': SimpleUploadedFile('sky.png', image.getvalue(), 'image/png'),
            'title': 'Night sky', 'sky': json.dumps(state),
        }, format='multipart')
        self.assertEqual(shot.status_code, 201, shot.data)
        thumbnail = reader.get(shot.data['thumbnail_url'])
        self.assertEqual(thumbnail.status_code, 200)
        self.assertEqual(thumbnail['Cache-Control'], 'public, max-age=31536000, immutable')
        self.assertEqual(reader.get(shot.data['image_url'])['Cache-Control'], thumbnail['Cache-Control'])
        old_url = f"{self.base}sky-shots/{shot.data['id']}/thumbnail/"
        self.assertEqual(reader.get(old_url)['Cache-Control'], 'public, max-age=300, must-revalidate')
        self.assertEqual(reader.get(old_url + 'wrong-version/').status_code, 404)
        self.assertEqual(reader.get(shot.data['thumbnail_url'], HTTP_IF_NONE_MATCH=thumbnail['ETag']).status_code, 304)
        with Image.open(io.BytesIO(b''.join(thumbnail.streaming_content))) as preview:
            self.assertEqual(max(preview.size), 480)
        photo = f"{self.base}sky-shots/{shot.data['id']}/"
        for _ in range(2):
            self.assertEqual(reader.put(photo + 'like/').data['likes_count'], 1)
        response = reader.post(photo + 'comments/', {'body': 'Clear night'})
        self.assertEqual(response.status_code, 201)
        comment = self.base + f"comments/{response.data['id']}/"
        self.assertEqual(writer.delete(comment).status_code, 403)
        feed = reader.get(self.base + 'sky-shots/', {'sort': 'nearby', 'lat': 37.5, 'lon': 127}).data
        self.assertEqual((feed['results'][0]['likes_count'], feed['results'][0]['comments_count']), (1, 1))
        self.assertEqual(reader.get(self.base + 'sky-shots/', {'body': 'mars'}).data['count'], 0)
        self.assertEqual(reader.get(self.base + 'sky-shots/', {'subject': 'sol:Moon'}).data['count'], 1)
        self.assertEqual(reader.get(self.base + 'sky-shots/', {'sort': 'nearby'}).status_code, 400)
        reports = self.base + 'reports/'
        report = {'kind': 'shot', 'target_id': shot.data['id'], 'reason': 'Check the claim'}
        self.assertEqual(writer.post(reports, report).status_code, 400)
        for _ in range(2):
            self.assertEqual(reader.post(reports, report).status_code, 201)
        self.assertEqual(Report.objects.count(), 1)
        get_user_model().objects.filter(username='photo-reader').update(is_staff=True)
        self.assertEqual(reader.patch(photo, {'title': 'Forbidden'}).status_code, 403)
        self.assertEqual(reader.delete(photo).status_code, 204)
        self.assertEqual(reader.get(shot.data['thumbnail_url']).status_code, 404)
        self.assertEqual(Report.objects.count(), 1)

    def test_refresh_rotation_and_login_throttle(self):
        _, refresh = self.account('rotation-reviewer')
        endpoint = self.base + 'accounts/refresh/'
        client = APIClient(HTTP_X_ATLAS_CLIENT='1')
        # 사용자 정의 헤더가 없는 요청(다른 사이트의 폼 등)은 쿠키가 있어도 거절한다(CSRF)
        bare = APIClient()
        bare.cookies['atlas_refresh'] = refresh
        self.assertEqual(bare.post(endpoint).status_code, 403)
        client.cookies['atlas_refresh'] = refresh
        rotated = client.post(endpoint)
        self.assertEqual(rotated.status_code, 200)
        self.assertEqual(set(rotated.data), {'access'})
        self.assertNotEqual(client.cookies['atlas_refresh'].value, refresh)
        # 이전 버전이 localStorage에 남긴 토큰은 본문으로 한 번 받아 쿠키로 옮기지만, 회전된 토큰은 다시 못 쓴다
        legacy = APIClient(HTTP_X_ATLAS_CLIENT='1')
        self.assertEqual(legacy.post(endpoint, {'refresh': refresh}).status_code, 401)
        cache.clear()
        login = self.base + 'accounts/login/'
        for _ in range(10):
            self.assertEqual(client.post(login, {'username': 'invalid', 'password': 'wrong'}).status_code, 401)
        self.assertEqual(client.post(login, {'username': 'invalid', 'password': 'wrong'}).status_code, 429)

    def test_login_attempts_limited_per_username_across_addresses(self):
        self.account('target-user')
        login = self.base + 'accounts/login/'
        for index in range(20):
            client = APIClient(HTTP_X_ATLAS_CLIENT='1', REMOTE_ADDR=f'10.0.{index}.1')
            self.assertEqual(client.post(login, {'username': 'Target-User', 'password': 'wrong'}).status_code, 401)
        client = APIClient(HTTP_X_ATLAS_CLIENT='1', REMOTE_ADDR='10.9.9.9')
        self.assertEqual(client.post(login, {'username': 'target-user', 'password': 'wrong'}).status_code, 429)
        self.assertEqual(APIClient().post(login, {'username': 'x', 'password': 'y'}).status_code, 403)


    def test_album_second_page_keeps_active_filter(self):
        owner = get_user_model().objects.create_user(username='album-owner')
        SkyShot.objects.bulk_create([
            SkyShot(author=owner, title=f'Shot {i}', sky={'body': body},
                    image='community/photos/fixture.jpg', thumbnail='community/thumbs/fixture.jpg')
            for i, body in enumerate(['mars'] + ['earth'] * 21)
        ])
        client = APIClient()
        first = client.get(self.base + 'sky-shots/', {'body': 'earth', 'sort': 'recent'}).data
        self.assertEqual(first['count'], 21)
        self.assertEqual(len(first['results']), 20)
        url = urlsplit(first['next'])
        second = client.get(f'{url.path}?{url.query}').data
        self.assertEqual([shot['title'] for shot in second['results']], ['Shot 1'])
        self.assertIsNone(second['next'])

    def test_personal_recommendations_depend_on_the_signed_in_users_reviews(self):
        reader, _ = self.account('has-preferences')
        other, _ = self.account('without-preferences')
        for mission_id, agency in [('reviewed-probe', 'Probe agency'), ('related-probe', 'Probe agency'),
                                   ('unrelated-probe', 'Another agency')]:
            ChronicleMission.objects.create(
                id=mission_id, timeline_date=date(2026, 1, 1), position=0,
                metadata={'title': mission_id, 'agency': agency},
            )
        for kind, target in [('mission', 'reviewed-probe'), ('object', 'sol:Earth')]:
            response = reader.post(self.base + 'reviews/', {
                'kind': kind, 'target': target, 'rating': 5, 'body': 'Observation',
            })
            self.assertEqual(response.status_code, 201, response.data)
        path = self.base + 'recommendations/mine/'
        self.assertEqual(APIClient().get(path).status_code, 401)
        data = reader.get(path).data
        self.assertEqual([mission['id'] for mission in data['missions']], ['related-probe'])
        self.assertTrue(data['objects'])
        self.assertNotIn('sol:Earth', [entry['id'] for entry in data['objects']])
        self.assertEqual(other.get(path).data, {'missions': [], 'objects': []})


class ConstellationTests(TestCase):
    """모든 모드 장면·리믹스·이어진 장면·추천 피드·컬렉션·천문 이벤트"""
    base, password = CommunityTests.base, CommunityTests.password
    setUp, account = CommunityTests.setUp, CommunityTests.account

    def upload(self, client, **fields):
        image = io.BytesIO()
        Image.new('RGB', (16, 16), (20, 20, 60)).save(image, 'PNG')
        data = {'image': SimpleUploadedFile('scene.png', image.getvalue(), 'image/png'), 'title': fields.pop('title', 'Scene')}
        for key, value in fields.items():
            data[key] = json.dumps(value) if isinstance(value, (dict, list)) else value
        return client.post(self.base + 'sky-shots/', data, format='multipart')

    def sky(self, **extra):
        return {'body': 'earth', 'lat': 37.5, 'lon': 127.0, 'alt': 30, 'fov': 0.03, 'azimuth': 120, 'altitude': 30,
                'timeMs': 1786536000000, **extra}  # 2026-08-12 13:20 UTC: 페르세우스 유성우 밤

    def test_scenes_of_every_mode_and_remix_links(self):
        alice, _ = self.account('alice')
        bob, _ = self.account('bob')
        self.assertEqual(self.upload(alice, mode='genesis').status_code, 400)  # 장면 상태 없음
        self.assertEqual(self.upload(alice, mode='ground').status_code, 400)  # 하늘 상태 없음
        ground = self.upload(alice, mode='ground', sky=self.sky(subject='sol:Saturn'), title='Saturn')
        self.assertEqual(ground.status_code, 201, ground.data)
        self.assertEqual((ground.data['subject'], ground.data['event']), ('sol:Saturn', '2026-perseids'))
        universe = self.upload(bob, mode='solar', scene={'spaceId': 'system:sol', 'focusedBody': 'Saturn'},
                               subject='sol:Saturn', parent=ground.data['id'], title='Close Saturn')
        self.assertEqual(universe.status_code, 201, universe.data)
        self.assertEqual((universe.data['mode'], universe.data['sky'], universe.data['parent']), ('solar', None, ground.data['id']))
        sandbox = self.upload(bob, mode='sandbox', scene={'version': 2, 'bodies': []}, title='Recipe')
        self.assertEqual(sandbox.status_code, 201)
        self.assertEqual(self.upload(bob, mode='sandbox', scene={'blob': 'x' * 300_001}).status_code, 400)
        detail = self.client.get(f"{self.base}sky-shots/{ground.data['id']}/").data
        self.assertEqual((detail['remixes_count'], detail['subject_title'] is not None), (1, True))
        self.assertEqual(bob.patch(f"{self.base}sky-shots/{universe.data['id']}/", {'mode': 'ground'}).status_code, 400)
        links = self.client.get(f"{self.base}sky-shots/{ground.data['id']}/links/").data['links']
        self.assertEqual([(row['id'], row['relation']) for row in links], [(universe.data['id'], 'remix')])
        origin = self.client.get(f"{self.base}sky-shots/{universe.data['id']}/links/").data['links']
        self.assertEqual(origin[0]['relation'], 'origin')
        self.assertEqual(self.client.get(self.base + 'sky-shots/?mode=sandbox').data['count'], 1)
        self.assertEqual(self.client.get(self.base + 'sky-shots/?subject=sol:Saturn').data['count'], 2)
        self.assertEqual(self.client.get(self.base + 'sky-shots/?author=bob').data['count'], 2)
        events = {row['key']: row['count'] for row in self.client.get(self.base + 'events/').data}
        self.assertEqual(events.get('2026-perseids'), 1)

    def test_feed_ranks_tonight_and_interest_and_collections_track_progress(self):
        alice, _ = self.account('alice')
        bob, _ = self.account('bob')
        mars = self.upload(bob, mode='ground', sky=self.sky(subject='sol:Mars', timeMs=1765212345678), title='Mars').data
        moon = self.upload(bob, mode='ground', sky=self.sky(subject='sol:Moon', timeMs=1765212345678), title='Moon').data
        feed = alice.get(self.base + 'feed/?visible=sol:Mars').data['results']
        self.assertEqual(feed[0]['id'], mars['id'])
        self.assertIn('tonight', feed[0]['reasons'])
        feed = alice.get(self.base + 'feed/?interests=sol:Moon').data['results']
        self.assertEqual((feed[0]['id'], feed[0]['reasons']), (moon['id'], ['interest']))
        self.assertEqual(bob.get(self.base + 'feed/').data['count'], 0)  # 내 장면은 내 피드에서 뺀다
        rows = {row['id']: row for row in self.client.get(self.base + 'collections/?user=bob').data}
        self.assertEqual((rows['planets']['done'], rows['moons']['done'], rows['modes']['done']), (1, 1, 1))
        self.assertEqual(self.client.get(self.base + 'collections/?user=nobody').status_code, 404)

    def test_object_hub_gathers_article_records_and_next_objects(self):
        alice, _ = self.account('alice')
        bob, _ = self.account('bob')
        self.upload(alice, mode='ground', sky=self.sky(subject='sol:Mars'), title='Mars')
        self.upload(alice, mode='solar', scene={'spaceId': 'system:sol', 'focusedBody': 'Mars'}, subject='sol:Mars', title='Mars 2')
        self.upload(alice, mode='ground', sky=self.sky(subject='sol:Saturn'), title='Saturn')
        self.assertEqual(bob.post(self.base + 'reviews/', {'kind': 'object', 'target': 'sol:Mars', 'rating': 4, 'body': '붉다'}).status_code, 201)
        bob.post(self.base + 'reviews/', {'kind': 'object', 'target': 'sol:Jupiter', 'rating': 5, 'body': '크다'})
        hub = self.client.get(self.base + 'objects/sol:Mars/').data
        self.assertEqual((hub['title'], hub['category']['code'], hub['parent']['id']), ('화성', 'solar', 'sol:Sun'))
        self.assertTrue(hub['article']['sections'] and hub['article']['facts'])
        self.assertEqual({moon['id'] for moon in hub['moons']}, {'sol:Phobos', 'sol:Deimos'})
        self.assertGreater(hub['place_count'], 0)
        stats = hub['stats']
        self.assertEqual((stats['scenes'], stats['modes'], stats['reviews'], stats['rating'], stats['recorders']),
                         (2, {'ground': 1, 'solar': 1}, 1, 4.0, 2))
        self.assertEqual(stats['events'], ['2026-perseids'])
        self.assertEqual([row['username'] for row in hub['observers']], ['alice', 'bob'])
        # 화성을 기록한 사람들이 함께 기록한 천체(토성·목성)가 도감 관계(위성)보다 앞선다
        reasons = {row['id']: row['reason'] for row in hub['next']}
        self.assertIn('함께 기록', reasons['sol:Saturn'])
        self.assertIn('함께 기록', reasons['sol:Jupiter'])
        self.assertEqual(reasons.get('sol:Phobos'), '이 천체를 도는 천체')
        place = self.client.get(self.base + 'objects/places:Mars/')
        self.assertEqual(place.status_code, 404)  # 표면 지명 묶음은 대표 항목이 아니다
        self.assertEqual(self.client.get(self.base + 'objects/sol:Nowhere/').status_code, 404)
        self.assertEqual(self.client.get(self.base + 'objects/sol:Moon/').data['parent']['id'], 'sol:Earth')

    def test_object_records_count_scenes_reviews_and_mine(self):
        alice, _ = self.account('alice')
        bob, _ = self.account('bob')
        self.upload(alice, mode='ground', sky=self.sky(subject='sol:Mars'), title='Mars')
        self.upload(alice, mode='solar', scene={'spaceId': 'system:sol', 'focusedBody': 'Mars'}, subject='sol:Mars', title='Mars 2')
        bob.post(self.base + 'reviews/', {'kind': 'object', 'target': 'sol:Mars', 'rating': 4, 'body': '붉다'})
        bob.post(self.base + 'reviews/', {'kind': 'object', 'target': 'sol:Jupiter', 'rating': 5, 'body': '크다'})
        path = self.base + 'objects/records/'
        guest = {row['id']: row for row in self.client.get(path).data['records']}
        self.assertEqual(guest['sol:Mars'], {'id': 'sol:Mars', 'scenes': 2, 'reviews': 1, 'rating': 4.0, 'recorders': 2})
        self.assertEqual(guest['sol:Jupiter'], {'id': 'sol:Jupiter', 'scenes': 0, 'reviews': 1, 'rating': 5.0, 'recorders': 1})
        mine = {row['id']: row['mine'] for row in alice.get(path).data['records']}
        self.assertEqual(mine, {'sol:Jupiter': False, 'sol:Mars': True})
        self.assertEqual(alice.get(path)['Cache-Control'], 'private, no-store')

    def test_user_constellation_orders_stars_by_first_record(self):
        alice, _ = self.account('alice')
        bob, _ = self.account('bob')
        self.upload(alice, mode='ground', sky=self.sky(subject='sol:Saturn'), title='Saturn')
        alice.post(self.base + 'reviews/', {'kind': 'object', 'target': 'sol:Mars', 'rating': 5, 'body': '붉다'})
        self.upload(alice, mode='solar', scene={'spaceId': 'system:sol', 'focusedBody': 'Mars'}, subject='sol:Mars', title='Mars')
        self.upload(alice, mode='ground', sky=self.sky(subject='sol:Saturn'), title='Saturn 2')
        bob.post(self.base + 'reviews/', {'kind': 'object', 'target': 'sol:Jupiter', 'rating': 4, 'body': '크다'})
        data = self.client.get(self.base + 'users/alice/constellation/').data
        self.assertEqual([star['id'] for star in data['stars']], ['sol:Saturn', 'sol:Mars'])  # 처음 기록한 순서
        saturn, mars = data['stars']
        self.assertEqual((saturn['title'], saturn['scenes'], saturn['reviews']), ('토성', 2, 0))
        self.assertEqual((mars['scenes'], mars['reviews'], mars['rating'], mars['category']['code']), (1, 1, 5, 'solar'))
        self.assertEqual((data['total'], data['categories'][0]['count']), (2, 2))
        self.assertEqual(self.client.get(self.base + 'users/bob/constellation/').data['total'], 1)
        self.assertEqual(self.client.get(self.base + 'users/nobody/constellation/').status_code, 404)


class AccountDataTests(TestCase):
    base, password = CommunityTests.base, CommunityTests.password
    setUp, account = CommunityTests.setUp, CommunityTests.account

    def test_account_data_is_private_whitelisted_and_upserted(self):
        alice, _ = self.account('alice')
        bob, _ = self.account('bob')
        path = self.base + 'accounts/me/data/'
        self.assertEqual(APIClient().get(path).status_code, 401)
        self.assertEqual(alice.put(path, {'key': 'odyssey', 'value': {'photos': 1}}, format='json').status_code, 204)
        self.assertEqual(alice.put(path, {'key': 'odyssey', 'value': {'photos': 2}}, format='json').status_code, 204)
        self.assertEqual(alice.put(path, {'key': 'secrets', 'value': 1}, format='json').status_code, 400)
        self.assertEqual(alice.put(path, {'key': 'profile', 'value': 'x' * 600_000}, format='json').status_code, 400)
        self.assertEqual(alice.get(path).data, {'odyssey': {'photos': 2}})
        self.assertEqual(bob.get(path).data, {})
        self.assertEqual(alice.put(path, {'key': 'odyssey', 'value': None}, format='json').status_code, 204)
        self.assertEqual(alice.get(path).data, {})


class SocialTests(TestCase):
    """저장·팔로우·알림·이벤트 관측 인증·주간 챌린지·탐사 기록 공유"""
    base, password = CommunityTests.base, CommunityTests.password
    setUp, account = CommunityTests.setUp, CommunityTests.account
    upload = ConstellationTests.upload

    def test_save_follow_and_notifications(self):
        alice, _ = self.account('alice')
        bob, _ = self.account('bob')
        shot = self.upload(alice, mode='sandbox', scene={'version': 2, 'bodies': []}, title='Recipe').data
        # 저장은 로그인해야 하고, 나만 본다
        self.assertEqual(APIClient().put(f"{self.base}sky-shots/{shot['id']}/save/").status_code, 401)
        self.assertEqual(bob.put(f"{self.base}sky-shots/{shot['id']}/save/").data, {'saved': True})
        self.assertTrue(bob.get(f"{self.base}sky-shots/{shot['id']}/").data['saved'])
        self.assertEqual(bob.get(self.base + 'accounts/me/saved/').data['count'], 1)
        self.assertEqual(alice.get(self.base + 'accounts/me/saved/').data['count'], 0)
        # 좋아요·댓글·팔로우·리믹스는 알림이 되고, 내가 나에게 한 일은 알리지 않는다
        bob.put(f"{self.base}sky-shots/{shot['id']}/like/")
        alice.put(f"{self.base}sky-shots/{shot['id']}/like/")
        bob.post(f"{self.base}sky-shots/{shot['id']}/comments/", {'body': '멋져요'})
        self.assertEqual(alice.put(self.base + 'users/alice/follow/').status_code, 400)
        followed = bob.put(self.base + 'users/alice/follow/').data
        self.assertEqual((followed['followers'], followed['is_following']), (1, True))
        self.upload(bob, mode='sandbox', scene={'version': 2, 'bodies': []}, parent=shot['id'], title='Remix')
        self.assertEqual(alice.get(self.base + 'notifications/unread/').data['unread'], 4)
        kinds = [row['kind'] for row in alice.get(self.base + 'notifications/').data['results']]
        self.assertEqual(sorted(kinds), ['comment', 'follow', 'like', 'remix'])
        alice.post(self.base + 'notifications/')
        self.assertEqual(alice.get(self.base + 'notifications/unread/').data['unread'], 0)
        self.assertEqual(bob.get(self.base + 'notifications/unread/').data['unread'], 0)
        # 팔로잉 피드와 목록
        mine = self.upload(alice, mode='sandbox', scene={'version': 2, 'bodies': []}, title='Next').data
        following = bob.get(self.base + 'sky-shots/', {'following': 'true'}).data['results']
        self.assertEqual({row['author'] for row in following}, {'alice'})
        self.assertIn('following', next(row for row in bob.get(self.base + 'feed/').data['results'] if row['id'] == mine['id'])['reasons'])
        self.assertEqual(APIClient().get(self.base + 'users/alice/followers/').data, ['bob'])
        self.assertEqual(APIClient().get(self.base + 'users/alice/nope/').status_code, 404)
        bob.delete(self.base + 'users/alice/follow/')
        self.assertEqual(bob.get(self.base + 'sky-shots/', {'following': 'true'}).data['count'], 0)

    def test_event_checkin_only_on_event_nights_and_coarse_location(self):
        from unittest import mock
        from datetime import datetime, timezone
        from . import social
        alice, _ = self.account('alice')
        path = self.base + 'events/2026-geminids/checkins/'
        night = datetime(2026, 12, 14, 15, tzinfo=timezone.utc)
        with mock.patch.object(social, 'datetime', wraps=datetime) as clock:
            clock.now.return_value = datetime(2026, 11, 1, tzinfo=timezone.utc)
            self.assertEqual(alice.put(path, {'lat': 37.57, 'lon': 126.98}, format='json').status_code, 400)
            clock.now.return_value = night
            self.assertEqual(APIClient().put(path, {}, format='json').status_code, 401)
            data = alice.put(path, {'lat': 37.57, 'lon': 126.98}, format='json').data
        self.assertEqual((data['count'], data['mine']), (1, True))
        self.assertEqual(data['points'], [{'lat': 37.5, 'lon': 127.0, 'count': 1}])  # 0.5° 격자로만 남는다
        self.assertEqual(APIClient().get(self.base + 'events/no-such/checkins/').status_code, 400)

    def test_weekly_challenge_and_achievement_posts(self):
        alice, _ = self.account('alice')
        rows = APIClient().get(self.base + 'challenges/').data
        current = rows[0]
        self.assertTrue(current['current'])
        self.assertEqual(self.upload(alice, mode='sandbox', scene={'v': 1}, challenge=rows[1]['key']).status_code, 400)
        joined = self.upload(alice, mode='sandbox', scene={'v': 1}, challenge=current['key'])
        self.assertEqual((joined.status_code, joined.data['challenge_title']), (201, current['title']))
        self.assertEqual(APIClient().get(self.base + 'challenges/').data[0]['count'], 1)
        self.assertEqual(APIClient().get(self.base + 'sky-shots/', {'challenge': current['key']}).data['count'], 1)
        record = {'kind': 'odyssey', 'title': '목성 도착', 'detail': '지구에서 6.2년', 'stats': [['방문 천체', '4']]}
        shared = self.upload(alice, mode='odyssey', scene={'achievement': True}, achievement=record)
        self.assertEqual((shared.status_code, shared.data['achievement']), (201, record))
        self.assertEqual(self.upload(alice, mode='odyssey', scene={'v': 1}, achievement={'kind': 'x'}).status_code, 400)


class PhotoAndSearchTests(TestCase):
    """직접 찍은 사진 업로드(EXIF 하늘 연결·위치 뭉개기·메타데이터 제거)와 사용자·천체·태그 검색"""
    base, password = CommunityTests.base, CommunityTests.password
    setUp, account = CommunityTests.setUp, CommunityTests.account
    upload, sky = ConstellationTests.upload, ConstellationTests.sky

    def test_photo_upload_links_sky_coarsely_and_strips_metadata(self):
        alice, _ = self.account('alice')
        plain = self.upload(alice, mode='photo', title='베란다에서 본 달 #달 #Moon', body='삼각대 없이 #달')
        self.assertEqual(plain.status_code, 201, plain.data)
        self.assertEqual((plain.data['sky'], plain.data['scene'], plain.data['tags']), (None, None, ['달', 'moon']))
        linked = self.upload(alice, mode='photo', title='페르세우스', sky=self.sky(lat=37.56789, lon=126.97812))
        self.assertEqual(linked.status_code, 201, linked.data)
        self.assertEqual((linked.data['sky']['lat'], linked.data['sky']['lon']), (37.6, 127.0))
        self.assertEqual(linked.data['event'], '2026-perseids')
        self.assertEqual(self.upload(alice, mode='photo', title='화성', sky=self.sky(body='mars')).status_code, 400)
        # 원본의 EXIF(GPS 포함)는 다시 인코딩하면서 버린다
        exif = Image.Exif()
        exif[0x8825] = {2: (37.0, 33.0, 4.0), 1: 'N'}
        source = io.BytesIO()
        Image.new('RGB', (32, 32), (10, 10, 40)).save(source, 'JPEG', exif=exif)
        self.assertTrue(Image.open(io.BytesIO(source.getvalue())).getexif())
        response = alice.post(self.base + 'sky-shots/', {
            'image': SimpleUploadedFile('gps.jpg', source.getvalue(), 'image/jpeg'), 'title': 'GPS', 'mode': 'photo'},
            format='multipart')
        self.assertEqual(response.status_code, 201, response.data)
        stored = SkyShot.objects.get(pk=response.data['id'])
        with stored.image.open('rb') as file:
            self.assertFalse(Image.open(file).getexif())
        # 제목을 고치면 태그도 다시 모은다
        detail = f"{self.base}sky-shots/{plain.data['id']}/"
        self.assertEqual(alice.patch(detail, {'title': '#보름달'}).data['tags'], ['보름달', '달'])

    def test_plan_start_time_is_stored_with_the_post(self):
        alice, _ = self.account('alice')
        plan = {'target': '토성', 'start': '2026-12-24T11:30:00Z', 'place': '서울숲'}
        for fields in ({'mode': 'photo'}, {'mode': 'ground', 'sky': self.sky()}):
            shot = self.upload(alice, title='토성 관측', plan=plan, **fields)
            self.assertEqual(shot.status_code, 201, shot.data)
            saved = alice.get(f"{self.base}sky-shots/{shot.data['id']}/").data['plan']
            self.assertEqual((saved['target'], saved['place']), ('토성', '서울숲'))
            self.assertEqual(datetime.fromisoformat(saved['start']), datetime(2026, 12, 24, 11, 30, tzinfo=timezone.utc))
        # 시작 시각은 없어도 되고, 날짜가 아니면 거절한다
        self.assertEqual(self.upload(alice, mode='photo', title='달', plan={'target': '달'}).data['plan'], {'target': '달'})
        self.assertEqual(self.upload(alice, mode='photo', title='달', plan={**plan, 'start': '내일'}).status_code, 400)

    def test_oversized_upload_rejected_before_parsing(self):
        alice, _ = self.account('alice')
        response = alice.generic('POST', self.base + 'sky-shots/', b'x', content_type='application/octet-stream',
                                 CONTENT_LENGTH=str(7 * 1024 * 1024))
        self.assertEqual(response.status_code, 413)

    def test_search_users_objects_tags_and_posts(self):
        alice, _ = self.account('alice')
        self.account('alina')
        self.upload(alice, mode='photo', title='화성 접근 #화성 #행성', subject='sol:Mars')
        self.upload(alice, mode='photo', title='쌍둥이 #유성우')
        reader = APIClient()
        self.assertEqual(reader.get(self.base + 'search/').status_code, 400)
        found = reader.get(self.base + 'search/', {'q': 'ali'}).data
        self.assertEqual([row['username'] for row in found['users']], ['alice', 'alina'])
        self.assertEqual(found['users'][0]['posts'], 2)
        mars = reader.get(self.base + 'search/', {'q': '화성'}).data
        self.assertEqual(mars['objects'][0]['id'], 'sol:Mars')
        self.assertEqual(mars['objects'][0]['posts'], 1)
        self.assertEqual(mars['tags'], [{'tag': '화성', 'posts': 1}])
        self.assertEqual(mars['posts'], 1)
        # 태그는 정확히 일치하는 것만 고른다(‘유성’이 ‘유성우’ 게시물로 걸리지 않게)
        self.assertEqual(reader.get(self.base + 'sky-shots/', {'tag': '유성'}).data['count'], 0)
        self.assertEqual(reader.get(self.base + 'sky-shots/', {'tag': '#유성우'}).data['count'], 1)
        self.assertEqual(reader.get(self.base + 'sky-shots/', {'q': '쌍둥이'}).data['count'], 1)
        self.assertEqual(reader.get(self.base + 'search/', {'q': '%'}).data['users'], [])
        popular = reader.get(self.base + 'tags/').data
        self.assertEqual({row['tag'] for row in popular}, {'화성', '행성', '유성우'})


class SampleDataTests(TestCase):
    """load_constellation_sample: 운영에 넣어도 안전한지(로그인 차단, 실제 사용자 보호, 한 번만)"""
    def load(self, *args):
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            call_command('load_constellation_sample', *args, stdout=io.StringIO())
            return [shot.image.storage.exists(shot.image.name) for shot in SkyShot.objects.all()]

    def test_loads_once_with_original_times_and_locked_accounts(self):
        files = self.load('--if-empty')
        self.assertEqual((len(files), all(files)), (41, True))
        self.assertFalse(any(user.has_usable_password() for user in get_user_model().objects.all()))
        newest = SkyShot.objects.first()
        self.assertEqual(newest.title, '11년 전 오늘 로켓이 돌아왔습니다')
        self.assertEqual(newest.tags, '|팰컨9|')
        self.assertTrue(all(c.created_at > c.shot.created_at for c in ShotComment.objects.select_related('shot')))
        self.assertEqual(Notification.objects.count(), 0)
        self.load('--if-empty')
        self.load()
        self.assertEqual(SkyShot.objects.count(), 41)

    def test_second_batch_joins_a_database_that_already_has_the_first(self):
        # 배포 서버의 상태: 1차 샘플과 실제 사용자의 글이 있고 2차는 없다
        self.load()
        SkyShot.objects.filter(image__in=[row['fields']['image'] for row in json.loads(
            (Path(__file__).parent / 'fixtures/constellation_sample_2.json').read_text(encoding='utf-8'))
            if row['model'] == 'community.skyshot']).delete()
        get_user_model().objects.filter(username__in=['성운수집가', '퇴근후우주', 'orbit_kim', '별똥별줍는중', 'apollo덕질',
                                                      '시골망원경', 'hoshi_90', '우주는처음이라', '은하수라떼', 'kepler452c', '밤하늘지기', '멀미나는조종사']).delete()
        self.assertEqual(SkyShot.objects.count(), 14)
        self.load('--if-empty')
        self.assertEqual((SkyShot.objects.count(), get_user_model().objects.count()), (41, 20))

    def test_never_touches_a_real_user_with_the_same_name(self):
        real = get_user_model().objects.create_user('moonwalker', password=CommunityTests.password)
        self.load()
        real.refresh_from_db()
        self.assertTrue(real.check_password(CommunityTests.password))
        self.assertEqual(SkyShot.objects.count(), 0)

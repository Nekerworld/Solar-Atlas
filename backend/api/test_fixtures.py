from django.test import TestCase

from .models import ChronicleChapter, ChronicleMission


class ChronicleFixtureTests(TestCase):
    """핵심 데이터 fixture(loaddata chronicle_missions)만으로 크로니클 API가 동작하는지 확인한다."""
    fixtures = ['chronicle_missions']

    def test_fixture_loads_missions_and_chapters(self):
        self.assertGreaterEqual(ChronicleMission.objects.count() + ChronicleChapter.objects.count(), 500)
        listing = self.client.get('/api/atlas/chronicle/')
        self.assertEqual(listing.status_code, 200)
        missions = listing.json()['missions']
        self.assertEqual(len(missions), ChronicleMission.objects.count())
        detail = self.client.get(f"/api/atlas/chronicle/{missions[0]['id']}/")
        self.assertEqual(detail.status_code, 200)

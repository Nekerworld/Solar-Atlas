import gzip
import json

from django.test import TestCase

from api import atlas_views
from api.models import AtlasCatalogRow, AtlasSeedVersion


# Atlas 카탈로그 캐시·사전 gzip 압축·ETag(304)·시드/행 변경 시 자동 무효화 검증
class AtlasCatalogCacheTests(TestCase):
    def setUp(self):
        atlas_views._CATALOG_CACHE.clear()
        AtlasSeedVersion.objects.create(kind="clusters", digest="d-clusters-1")
        AtlasSeedVersion.objects.create(kind="exoplanets", digest="d-exo-1")
        AtlasSeedVersion.objects.create(kind="compact", digest="d-compact-1")
        AtlasCatalogRow.objects.create(
            kind="clusters", group="open", position=0, payload={"id": "m45", "name": "Pleiades"}
        )
        AtlasCatalogRow.objects.create(
            kind="exoplanets", group="confirmed", position=0, payload={"id": "exo1", "mass": 1.2}
        )
        AtlasCatalogRow.objects.create(
            kind="compact", group="pulsar", position=0, payload={"id": "psr1", "period": 0.03}
        )

    def test_clusters_and_extended_payload_match_rows(self):
        # raw SQL 조립 응답이 기존 ORM 직렬화 포맷 및 캐시 헤더와 일치하는지 확인한다.
        res_clusters = self.client.get("/api/atlas/catalog/clusters/")
        self.assertEqual(res_clusters.status_code, 200)
        self.assertEqual(
            json.loads(res_clusters.content),
            {"clusters": [["open", {"id": "m45", "name": "Pleiades"}]]},
        )
        self.assertTrue(res_clusters["ETag"])
        self.assertIn("max-age=300", res_clusters["Cache-Control"])
        self.assertIn("Accept-Encoding", res_clusters["Vary"])

        res_extended = self.client.get("/api/atlas/catalog/extended/")
        self.assertEqual(res_extended.status_code, 200)
        self.assertEqual(
            json.loads(res_extended.content),
            {
                "exoplanets": [["confirmed", {"id": "exo1", "mass": 1.2}]],
                "compact": [["pulsar", {"id": "psr1", "period": 0.03}]],
            },
        )

    def test_gzip_response_and_etag_not_modified(self):
        # Accept-Encoding: gzip 시 사전 압축 응답을 주고, 같은 ETag 재요청에는 304를 반환한다.
        res_gz = self.client.get("/api/atlas/catalog/clusters/", HTTP_ACCEPT_ENCODING="gzip, deflate")
        self.assertEqual(res_gz.status_code, 200)
        self.assertEqual(res_gz["Content-Encoding"], "gzip")
        self.assertIn("Accept-Encoding", res_gz["Vary"])
        etag = res_gz["ETag"]
        self.assertTrue(etag)
        payload = json.loads(gzip.decompress(res_gz.content).decode("utf-8"))
        self.assertEqual(payload, {"clusters": [["open", {"id": "m45", "name": "Pleiades"}]]})

        res_304 = self.client.get(
            "/api/atlas/catalog/clusters/",
            HTTP_ACCEPT_ENCODING="gzip",
            HTTP_IF_NONE_MATCH=etag,
        )
        self.assertEqual(res_304.status_code, 304)
        self.assertEqual(res_304["ETag"], etag)

    def test_seed_digest_or_row_change_invalidates_cache(self):
        # AtlasSeedVersion.digest 또는 AtlasCatalogRow 행 수가 바뀌면 ETag와 본문이 즉시 갱신된다.
        res1 = self.client.get("/api/atlas/catalog/clusters/")
        etag1 = res1["ETag"]

        AtlasSeedVersion.objects.filter(kind="clusters").update(digest="d-clusters-2")
        res2 = self.client.get("/api/atlas/catalog/clusters/", HTTP_IF_NONE_MATCH=etag1)
        self.assertEqual(res2.status_code, 200)
        etag2 = res2["ETag"]
        self.assertNotEqual(etag1, etag2)

        AtlasCatalogRow.objects.create(
            kind="clusters", group="globular", position=1, payload={"id": "m13", "name": "Hercules"}
        )
        res3 = self.client.get("/api/atlas/catalog/clusters/", HTTP_IF_NONE_MATCH=etag2)
        self.assertEqual(res3.status_code, 200)
        self.assertNotEqual(etag2, res3["ETag"])
        self.assertEqual(
            json.loads(res3.content),
            {
                "clusters": [
                    ["open", {"id": "m45", "name": "Pleiades"}],
                    ["globular", {"id": "m13", "name": "Hercules"}],
                ]
            },
        )

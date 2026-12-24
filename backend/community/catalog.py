import sqlite3
from contextlib import closing

from django.conf import settings
from rest_framework.exceptions import APIException


def query_codex(sql, params):
    try:
        uri = settings.CODEX_DB_PATH.resolve().as_uri()
        with closing(sqlite3.connect(f'{uri}?mode=ro', uri=True)) as db:
            return db.execute(sql, params).fetchall()
    except sqlite3.Error as error:
        raise CatalogUnavailable() from error


class CatalogUnavailable(APIException):
    status_code = 503
    default_detail = '도감 카탈로그를 열 수 없습니다.'


def codex_entry(key):
    row = query_codex(
        'SELECT key, object_id, title, category_code FROM entry WHERE key = ? OR object_id = ? '
        'ORDER BY (key = ?) DESC, (key = object_id) DESC, key LIMIT 1',
        (key, key, key),
    )
    return row[0] if row else None


def object_id(key):
    row = codex_entry(key)
    if not row or row[3] == 'eggs':
        return None
    return row[1]

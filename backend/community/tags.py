"""게시물 해시태그. 제목과 설명에 쓴 #태그를 모아 `|태그1|태그2|` 꼴의 문자열 한 칸에 저장한다.

SQLite에서는 JSONField 포함 검색(contains)을 쓸 수 없어서, 구분자로 감싼 문자열에 `|태그|`를 찾는 방식으로
정확히 일치하는 태그만 고른다(‘유성’ 검색이 ‘유성우’ 태그에 걸리지 않게).
"""
import re
import unicodedata

MAX_TAGS = 10
MAX_TAG_LENGTH = 30
# \w는 한글·영문·숫자·밑줄을 모두 포함한다
HASHTAG = re.compile(r'#(\w{1,%d})' % MAX_TAG_LENGTH)


def normalize_tag(value):
    """앞의 #과 공백을 떼고 소문자·NFC로 맞춘다. 태그로 쓸 수 없는 글자가 있으면 빈 문자열."""
    tag = unicodedata.normalize('NFC', str(value)).strip().lstrip('#').lower()
    return tag if re.fullmatch(r'\w{1,%d}' % MAX_TAG_LENGTH, tag) else ''


def extract_tags(*texts):
    tags = []
    for text in texts:
        for match in HASHTAG.finditer(unicodedata.normalize('NFC', text or '')):
            tag = match.group(1).lower()
            if tag not in tags:
                tags.append(tag)
    tags = tags[:MAX_TAGS]
    return f"|{'|'.join(tags)}|" if tags else ''

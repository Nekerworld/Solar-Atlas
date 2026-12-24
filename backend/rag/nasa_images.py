"""NASA 이미지 스킬: NASA Image and Video Library(키 필요 없음)에서 사진을 찾아 답변 아래 카드로 보인다.

이미지는 근거(문장 검증)가 아니라 함께 보는 자료다. 제목·촬영일·NASA 상세 페이지 링크를 같이 저장해
출처와 이용 조건을 사용자가 바로 확인할 수 있게 한다(NASA 이미지는 대체로 저작권 제한이 없지만
일부는 제3자 저작물이라 상세 페이지 표기를 따른다).
"""
import logging
from urllib.parse import quote

import requests

API = "https://images-api.nasa.gov/search"


def nasa_images(query, limit=6, timeout=10):
    if not query or not query.strip():
        return []
    try:
        response = requests.get(API, params={"q": query.strip()[:100], "media_type": "image", "page_size": 20}, timeout=timeout)
        response.raise_for_status()
        items = response.json()["collection"]["items"]
    except (requests.RequestException, ValueError, KeyError, TypeError):
        logging.getLogger(__name__).info("NASA image search unavailable")
        return []
    images = []
    for item in items:
        data = (item.get("data") or [{}])[0]
        thumb = next((link.get("href") for link in item.get("links") or [] if link.get("render") == "image"), None)
        nasa_id = data.get("nasa_id")
        if not (thumb and nasa_id and thumb.startswith("https://")):
            continue
        images.append({"title": str(data.get("title", ""))[:120], "thumb": thumb,
                       "url": f"https://images.nasa.gov/details/{quote(nasa_id)}",
                       "date": str(data.get("date_created", ""))[:10], "credit": str(data.get("center") or "NASA")[:40]})
        if len(images) >= limit:
            break
    return images

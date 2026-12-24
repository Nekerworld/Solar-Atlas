# Solar Atlas 백엔드(Django) 운영 이미지. Railway가 저장소 루트의 이 파일로 빌드한다.
# 큰 데이터(Chroma 색인, 도감 DB)는 이미지에 넣지 않고 시작할 때 Volume으로 받는다(deploy/start.sh).
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# seed_chronicle이 프런트의 크로니클 원본(JS 모듈)을 node로 읽는다.
RUN apt-get update \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt requirements-deploy.txt ./
RUN pip install -r requirements.txt -r requirements-deploy.txt

COPY . .

WORKDIR /app/backend
# 관리자 화면 정적 파일. 빌드에는 실제 키가 없으므로 빌드 전용 값으로 돌린다.
RUN DJANGO_SECRET_KEY=collectstatic-only DJANGO_DEBUG=0 python manage.py collectstatic --noinput

EXPOSE 8000
CMD ["sh", "/app/deploy/start.sh"]

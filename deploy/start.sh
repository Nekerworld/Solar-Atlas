#!/bin/sh
# Railway 컨테이너 시작 순서: 큰 데이터 받기 -> DB 마이그레이션 -> 카탈로그·예시 글 시드 -> gunicorn.
# 시드 명령은 이미 같은 버전이면 아무것도 바꾸지 않는다.
set -e
cd /app/backend

if [ -n "$SOLAR_DATA_DIR" ]; then
  python manage.py deploy_data fetch
  # 질문 중 모은 위키 문서 캐시. 처음 한 번만 저장소에 든 것을 Volume으로 복사하고, 이후에는 Volume 것을 쓴다.
  if [ ! -d "$SOLAR_DATA_DIR/rag_runtime" ]; then
    cp -r /app/backend/rag_runtime "$SOLAR_DATA_DIR/rag_runtime"
  fi
fi
python manage.py migrate --noinput
python manage.py seed_atlas
python manage.py seed_chronicle
# Constellation 예시 글: 1차 묶음은 게시물이 하나도 없을 때만, 2차 묶음은 1차가 있는 DB에 한 번만 들어간다. 실패해도 서버는 띄운다.
python manage.py load_constellation_sample --if-empty || echo "Constellation 샘플을 넣지 못했습니다."

# 채팅 SSE 응답이 요청 하나를 오래 잡으므로 스레드 워커를 쓰고 타임아웃을 넉넉히 둔다.
# 워커(프로세스)는 기본 1개다: Chroma 색인은 여러 프로세스가 함께 쓰기에 안전하지 않고,
# 요청 제한 카운터(LocMem 캐시)도 프로세스마다 따로라 워커 수만큼 느슨해진다. 동시성은 스레드로 얻는다.
exec gunicorn config.wsgi:application \
  --bind "0.0.0.0:${PORT:-8000}" \
  --workers "${WEB_CONCURRENCY:-1}" \
  --worker-class gthread \
  --threads "${GUNICORN_THREADS:-16}" \
  --timeout "${GUNICORN_TIMEOUT:-180}" \
  --graceful-timeout 30 \
  --access-logfile -

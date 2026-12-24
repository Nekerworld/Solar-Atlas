# 음악 플레이어 음원 교체 (64곡 → 57곡)

배포 전에 권리 문제가 있는 기존 64곡을 지웠다. 기존 곡은 영화·게임 OST와 대중음악 m4a, 241MB였다. 그 자리에 재배포 조건을 확인한 57곡을 넣었다: Scott Buckley, 홀스트 《행성》과 클래식, 우주 앰비언트.

## NCS 조사 결과

ncs.io의 이용 정책, 약관(2026-12-04 갱신), 라이선스 안내, FAQ를 읽었다.
- 무료 허가는 개인 크리에이터가 사용자 콘텐츠 플랫폼(YouTube, Twitch 등)에 올리는 영상과 방송에만 해당한다.
- 약관은 플랫폼 밖 매체에서 쓰는 것과 음악만 따로 재생하는 것(음악 플레이어, 비주얼라이저)을 금지한다.
- 게임과 앱은 라이선스 문의 대상이다.

그래서 NCS 후보는 모두 뺐다.

## 출처와 라이선스 확인 방법

- **Scott Buckley**
  - 라이브러리 14쪽(281곡)을 모두 읽어 후보 20곡이 실제로 있는지 확인했다. 20곡 모두 있었다.
  - 각 곡 페이지에 CC BY 4.0 문구가 있고, 페이지의 MP3 링크에서 받았다.
  - 이용 안내 페이지: 웹사이트 배경음악과 앱·게임은 CC BY로 쓸 수 있다. 음원만 따로 팔거나 유통·스트리밍 서비스에 올리는 것, Content ID 등록은 금지다.
  - Phoenix는 2018년 원곡을 받았다(2026 리마스터 아님).
- **Wikimedia Commons**: API로 파일별 라이선스 메타데이터(LicenseShortName, Artist, Credit)를 확인했다. 원본이 ogg, opus, flac인 파일은 Commons가 제공하는 MP3 변환본을 받았다.
  - 홀스트 7곡은 모두 퍼블릭 도메인이다. 미 공군 군악대 5곡, 미 해병대 군악대 2곡이고, 취주악 편곡 연주다.
  - 그 밖의 클래식 16곡: 퍼블릭 도메인 11, CC0 2, CC BY 4.0 1, CC BY 3.0 1, CC BY-SA 4.0 1.
- **Kevin MacLeod**: incompetech의 `pieces.json`에서 파일 이름과 ISRC를 확인하고 6곡을 받았다. CC BY 4.0이다.
- **OpenGameArt**: 각 페이지의 라이선스 칸이 CC0인지 확인하고 8곡을 받았다.
- 모든 파일이 실제 오디오인지 `file`로 확인했다. 브라우저 Audio 요소로 모두 디코딩되는 것도 확인했고, 곡 길이는 그때 잰 값이다.

## 뺀 후보

- 베토벤 교향곡 7번 2악장, 포레 〈파반〉: Commons에 자유 라이선스 관현악 녹음이 없다. 7번은 첼로 편곡만 있었다.
- 아르보 패르트, 본 윌리엄스: 후보 자료에서도 권리 확인이 필요하다고 표시한 곡이다.
- DavidKBD 《Cosmic Journey》 2곡: itch.io의 금액 입력 화면을 거쳐야만 받을 수 있다.
- OpenGameArt "Space Music" 1·2: 22초, 26초짜리 반복 구간이다. 받았다가 지웠다.
- 베토벤 9번 피날레는 관현악 녹음 대신 미 공군 군악대의 〈Ode to Joy〉 편곡(퍼블릭 도메인)으로 넣었다.

## 바꾼 파일

- `frontend/public/assets/music/`
  - 기존 m4a 64개를 지웠다.
  - 처음에는 받은 그대로 넣었다: MP3 55개, OGG 1개, WAV 1개, 514MB. 아래 재인코딩 절 참고.
  - 파일 이름 접두어는 출처별로 붙였다: `sb-`, `c-`, `km-`, `oga-`.
- `frontend/public/assets/music/CREDITS.txt`(새 파일): 곡별 저작자, 출처 URL, 라이선스. Scott Buckley와 Kevin MacLeod 곡은 작가가 요구하는 표기 형식 그대로다.
- `frontend/src/data/musicTracks.js`(새 파일): 곡 목록. 필드는 id, file, title, details, duration, license, source다.
- `frontend/src/components/MusicPlayer.vue`
  - 하드코딩 목록과 쓰이지 않던 `ambienceDetails`를 지우고 `musicTracks`를 쓴다.
  - 음원 주소를 `${id}.m4a`에서 `${file}`로 바꿨다.
  - "전체 곡" 창에서 곡마다 라이선스를 보여 주고, 맨 아래에 CREDITS.txt 링크를 붙였다.
- `frontend/tests/unit/musicTracks.test.js`(새 파일)가 확인하는 것:
  - 폴더의 오디오 파일과 목록이 정확히 일치한다.
  - 곡마다 허용 라이선스와 https 출처가 있다.
  - CREDITS.txt에 모든 곡의 출처가 있다.
- `docs/SOURCES_AND_LICENSES.md`에 "음악 플레이어 음원" 절을 추가했다.
- 다운로드 확인용 스크립트와 메타데이터는 스크래치패드에만 두었다. 저장소에는 넣지 않았다.

## 확인

- `npx vitest run`: 기존 477개 통과. 새 테스트 3개 통과.
- `node scripts/dev.mjs --api-port=8010 --front-port=5174`로 띄워 확인했다.
  - 플레이어가 `sb-the-spaces-between.mp3`를 재생했고, 2초 동안 재생 위치가 2초 늘었다.
  - "전체 곡" 창에 "Scott Buckley · CC BY 4.0" 식으로 표시됐다.
  - CREDITS.txt 링크가 200, `text/plain`으로 열렸다.
  - 확인 후 dev.mjs 프로세스 트리를 껐다.
- 사용자의 5173 화면은 백엔드 8000(예전 uvicorn)이 응답하지 않아 카탈로그 로딩에서 멈춰 있었다. 이번 변경 때문이 아니다.

## 재인코딩 (같은 날 후속 작업)

- `winget install Gyan.FFmpeg`로 ffmpeg 9.1을 설치했다. 사용자 PATH에 추가됐고, 셸을 새로 열어야 바로 쓸 수 있다.
- 처음 받은 원본(스크래치패드) 57개를 각각 한 번만 인코딩했다. 이미 인코딩한 파일을 다시 인코딩하지 않았다.
  - 설정: `-ac 2 -ar 44100 -c:a libmp3lame -b:a 128k -map_metadata 0`.
  - OGG(Galactic Temple)와 WAV(Floating in Space)도 MP3로 바꿨다. 이제 57곡이 모두 MP3다.
- 디코더가 원본 MP3 세 곡에서 "Header missing" 경고를 냈다. 손상된 프레임을 건너뛴 것이다.
  - ffprobe로 57곡 모두 원본과 결과를 비교했다. 길이 차이 1초 이내, 비트레이트 120~136kbps 범위였다.
- 용량: 514MB → 259MB. 전체 재생 시간이 약 4시간 30분이라 128kbps로는 이 정도가 하한이다.
- 함께 바꾼 파일
  - `musicTracks.js`: 두 곡의 `file` 확장자.
  - `CREDITS.txt`: 형식 변환만 했다는 안내. UTF-8 BOM도 추가했다. charset 없이 `text/plain`으로 서빙되면 "—"와 악센트 문자가 깨졌기 때문이다.
  - `docs/SOURCES_AND_LICENSES.md`: "형식만 바꿨고 곡은 편집하지 않았다"로 고쳤다.
  - 테스트에서 m4a·flac 파일도 감지하게 했고, 모든 곡이 MP3인지 확인하게 했다.
- 확인
  - vitest 480개 통과.
  - 브라우저에서 57곡의 메타데이터를 모두 읽었다. 목록의 길이와 2초 넘게 다른 곡은 없었다.
  - CREDITS.txt가 깨지지 않고 표시됐다.

## 남은 것

- 259MB도 정적 배포에는 크다. 배포 계획대로 미디어를 CDN이나 Release asset으로 분리할지 정해야 한다.
- `docs/performance-report.md`의 "음악 64곡(m4a, 241MB)" 기록은 작성 당시 수치라 고치지 않았다.

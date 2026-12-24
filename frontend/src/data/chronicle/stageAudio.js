// 크로니클 임무 무대 소리: 로켓 엔진(NASA 발사 녹음)과 아폴로 교신(퀸다 톤 + 실제 교신 녹음 파일이 있으면 재생).
// 녹음 파일 자리: public/audio/chronicle/<임무 id>/<챕터 id>.mp3 (NASA 공개 녹음, 퍼블릭 도메인)
import { assetUrl } from "../../assetUrl";
import { archiveRadio } from "./radioArchive";
import { ARCHIVE_LAUNCH_CLIPS } from "./launchClipsArchive";
import { RADIO_CLIPS, RADIO_LAUNCHES } from "./radioClips";
import { COUNTDOWN_LEAD, COUNTDOWN_LENGTH, inventedCountdown, inventedPlan, inventedQuindar } from "./inventedRadio";
import { duckMusic } from "../musicDuck";
// 무선 관제가 없던 시대의 임무(1926 고다드): 카운트다운·교신 연출을 하지 않는다
const NO_RADIO = new Set(["goddard"]);
import { bus, ctx, soundReady, tone, unlockSound } from "../sound";

// 내려받아 둔 녹음만 재생한다(없는 파일을 요청하지 않도록). 키: 챕터 id, 값: 자막 큐 [{t(초), who, en, ko}]
// 출처: NASA Historical Sounds · Artemis II Audio (https://www.nasa.gov/artemisaudio). NASA 미디어 사용 지침에 따름.
//  who: G = 지상(관제), S = 우주선(승무원), X = 신호
export const RECORDINGS = {
  "apollo-11": {
    landing: [
      { t: 0, who: "S", en: "Houston, uh, Tranquility Base here. The Eagle has landed.", ko: "휴스턴, 어, 여기는 고요의 기지. 이글호가 착륙했다." },
      { t: 6, who: "G", en: "Roger, Tranquility. We copy you on the ground.", ko: "알았다, 고요의 기지. 착륙 확인했다." },
      { t: 8.8, who: "G", en: "You got a bunch of guys about to turn blue.", ko: "여기 다들 숨넘어가서 파랗게 질릴 뻔했다." },
      { t: 12, who: "G", en: "We're breathing again. Thanks a lot.", ko: "이제야 숨 쉰다. 정말 고맙다." },
    ],
    eva: [
      { t: 0, who: "S", en: "I'm going to step off the LM now.", ko: "이제 착륙선에서 내려서겠다." },
      { t: 4, who: "S", en: "That's one small step for man…", ko: "이것은 한 인간에게는 작은 한 걸음이지만…" },
      { t: 9, who: "S", en: "…one giant leap for mankind.", ko: "…인류에게는 위대한 도약이다." },
    ],
  },
  "apollo-13": {
    explosion: [
      { t: 0, who: "S", en: "Okay, Houston, we've had a problem here.", ko: "휴스턴, 여기 문제가 생겼다." },
      { t: 3, who: "G", en: "This is Houston. Say again, please.", ko: "여기는 휴스턴. 다시 말해 달라." },
      { t: 5, who: "S", en: "Houston, we've had a problem.", ko: "휴스턴, 문제가 생겼다." },
      { t: 8, who: "S", en: "We've had a Main B Bus undervolt.", ko: "주 B 버스에 전압 저하가 생겼다." },
      { t: 11, who: "G", en: "Roger, Main B undervolt.", ko: "알았다, 주 B 버스 전압 저하." },
      { t: 14, who: "G", en: "Okay, stand by, 13. We're looking at it.", ko: "알았다, 13호 대기하라. 확인 중이다." },
    ],
  },
  "apollo-8-earthrise": {
    broadcast: [
      { t: 0, who: "S", en: "And from the crew of Apollo 8, we close with good night, good luck,", ko: "아폴로 8호 승무원들이 인사드립니다. 좋은 밤 되시고, 행운을 빕니다." },
      { t: 6, who: "S", en: "a Merry Christmas, and God bless all of you — all of you on the good Earth.", ko: "메리 크리스마스. 아름다운 지구에 계신 여러분 모두에게 신의 축복이 있기를.", d: 7.5 },
    ],
  },
  "friendship-7": {
    ascent: [{ t: 0, who: "G", en: "Godspeed, John Glenn.", ko: "행운을 빈다, 존 글렌.", d: 2.2 }],
    orbit: [
      { t: 0, who: "S", en: "Roger, zero G, and I feel fine.", ko: "알았다, 무중력, 몸 상태 좋다." },
      { t: 3, who: "S", en: "Capsule is turning around.", ko: "캡슐이 돌아서고 있다.", d: 2.2 },
    ],
  },
  "sputnik-1": { orbit: [{ t: 0, who: "X", en: "beep… beep… (20.005 MHz)", ko: "삐… 삐… 스푸트니크 1호의 신호" }] },
  // 유인 임무 교신(NASA 기록 음성, 유튜브 아카이브 채널에서 발췌)
  "freedom-7": {
    ascent: [
      { t: 2.2, who: "G", en: "Liftoff.", ko: "발사." },
      { t: 3.8, who: "S", en: "Roger. Liftoff, and the clock is started.", ko: "알았다. 발사, 시계 작동 시작." },
      { t: 9.5, who: "G", en: "Also, we have a line clear.", ko: "케이블 분리도 확인했다." },
      { t: 27.2, who: "S", en: "This is Freedom 7. The fuel is go. 1.2 G's.", ko: "여기는 프리덤 7. 연료 이상 없음. 1.2G." },
    ],
    space: [
      { t: 1.6, who: "S", en: "Roll is okay.", ko: "롤 이상 없음." },
      { t: 4.8, who: "S", en: "I'm on the periscope. What a beautiful view!", ko: "잠망경으로 보고 있다. 정말 아름다운 경치다!" },
      { t: 9.6, who: "S", en: "Cloud cover over Florida. Three to four tenths near the eastern coast.", ko: "플로리다 상공 구름. 동부 해안 근처는 10분의 3~4 정도." },
      { t: 15.6, who: "S", en: "Obscured up through Hatteras.", ko: "해터러스곶까지는 구름에 가려 있다." },
      { t: 24.4, who: "S", en: "I can see Okeechobee. I identify Andros Island.", ko: "오키초비 호수가 보인다. 앤드로스섬도 확인된다." },
    ],
  },
  "gemini-8": {
    spin: [
      { t: 23, who: "G", en: "Gemini 8, CSQ. Comm check, how do you read?", ko: "제미니 8호, 여기는 CSQ(추적선). 교신 점검, 들리나?" },
      { t: 27, who: "S", en: "We have serious problems here…", ko: "여기 심각한 문제가 생겼다…" },
      { t: 47, who: "S", en: "…we can't turn anything off.", ko: "…아무것도 끌 수가 없다.", d: 3 },
    ],
  },
  "apollo-17": {
    "last-step": [
      { t: 0, who: "S", en: "Bob, this is Gene, and I'm on the surface; and, as I take man's last step from the surface,", ko: "밥, 진이다. 지금 달 표면에 있다. 인류의 마지막 발걸음을 떼며…" },
      { t: 12, who: "S", en: "back home for some time to come — but we believe not too long into the future —", ko: "한동안 고향으로 돌아가겠지만, 그리 먼 미래는 아닐 거라 믿는다." },
      { t: 18, who: "S", en: "I'd like to just say what I believe history will record: that America's challenge of today", ko: "역사가 이렇게 기록하리라 믿는다. 오늘의 미국의 도전이" },
      { t: 28, who: "S", en: "has forged man's destiny of tomorrow.", ko: "내일의 인류의 운명을 빚어냈다고." },
      { t: 33, who: "S", en: "And, as we leave the Moon at Taurus–Littrow,", ko: "그리고 타우루스–리트로를 떠나며," },
      { t: 38, who: "S", en: "we leave as we came and, God willing, as we shall return,", ko: "우리는 왔던 것처럼 떠나고, 신의 뜻이라면 다시 돌아올 것이다." },
      { t: 44, who: "S", en: "with peace and hope for all mankind.", ko: "모든 인류를 위한 평화와 희망을 안고." },
      { t: 51, who: "S", en: "Godspeed the crew of Apollo 17.", ko: "아폴로 17호 승무원들에게 행운을.", d: 5 },
    ],
  },
  // 무인 임무 관제실 음성(NASA 중계 영상에서 발췌: NASA·NASA JPL 유튜브, DART는 NASA TV 중계)
  curiosity: {
    edl: [
      { t: 3.2, who: "G", en: "…stable.", ko: "…안정적." },
      { t: 7.0, who: "G", en: "UHF is good.", ko: "UHF 신호 양호." },
      { t: 9.8, who: "G", en: "Touchdown confirmed. We're safe on Mars!", ko: "착지 확인. 화성에 무사히 내렸다!", d: 5 },
      { t: 14.6, who: "A", en: "[Applause]", ko: "(관제실 환호)", d: 7 },
    ],
  },
  perseverance: {
    edl: [
      { t: 3.2, who: "G", en: "Getting signals from MRO.", ko: "MRO에서 신호 수신 중." },
      { t: 6.4, who: "G", en: "Tango Delta. Touchdown confirmed.", ko: "탱고 델타. 착지 확인." },
      { t: 9.4, who: "G", en: "Perseverance safely on the surface of Mars, ready to begin seeking the signs of past life.", ko: "퍼서비어런스, 화성 표면에 무사히 착륙. 과거 생명의 흔적을 찾을 준비 완료." },
    ],
  },
  dart: {
    impact: [
      { t: 0.2, who: "G", en: "Oh my gosh… oh wow.", ko: "세상에… 와." },
      { t: 3.3, who: "G", en: "Seven… six…", ko: "7… 6…" },
      { t: 8.0, who: "G", en: "Four… three, two…", ko: "4… 3, 2…" },
      { t: 12.9, who: "G", en: "One…", ko: "1…" },
      { t: 15.4, who: "G", en: "Oh my gosh! Oh wow. Awaiting visual confirmation…", ko: "세상에! 와. 영상 확인 대기 중…" },
      { t: 21.1, who: "A", en: "[Applause]", ko: "(관제실 환호)", d: 8 },
    ],
  },
  // 2차 추가: 고유 교신이 없던 임무(NOTICE.md 출처)
  "vostok-1": {
    ascent: [
      { t: 0, who: "G", en: "Kedr, this is Zarya-1. Ignition.", ko: "케드르(가가린), 여기는 자랴-1. 점화." },
      { t: 3.4, who: "S", en: "Understood. Ignition is on.", ko: "알았다. 점화 들어간다." },
      { t: 5, who: "G", en: "Preliminary…", ko: "예비 단계…" },
      { t: 8, who: "X", en: "[Engines]", ko: "(엔진 굉음 · 이륙)", d: 7 },
      { t: 16.6, who: "G", en: "We wish you a good flight!", ko: "즐거운 비행이 되길 바란다!" },
      { t: 19, who: "G", en: "This is Zarya-1. We all wish you a good flight!", ko: "여기는 자랴-1. 모두가 좋은 비행을 빈다!", d: 4 },
    ],
  },
  juno: {
    joi: [
      { t: 0.1, who: "G", en: "All stations, we see the tone for minimum burn timer.", ko: "전 스테이션, 최소 연소 시간 도달 신호 확인." },
      { t: 3.9, who: "G", en: "Almost there.", ko: "거의 다 왔다." },
      { t: 12, who: "G", en: "All stations, we have the tone for burn cutoff on delta-V.", ko: "전 스테이션, 목표 속도 변화 도달로 연소 종료 신호 확인." },
      { t: 16.8, who: "G", en: "Roger.", ko: "알았다." },
      { t: 18.8, who: "G", en: "Welcome to Jupiter.", ko: "목성에 온 것을 환영한다.", d: 4 },
      { t: 23.9, who: "G", en: "The burn time was 2,102 seconds.", ko: "연소 시간은 2,102초였다." },
    ],
  },
  insight: {
    edl: [
      { t: 0, who: "G", en: "Touchdown confirmed.", ko: "착지 확인." },
      { t: 3, who: "A", en: "[Applause]", ko: "(관제실 환호)", d: 6 },
    ],
  },
  "crew-dragon-demo2": {
    splash: [
      { t: 0.6, who: "G", en: "As you can see on your screen, we have visual confirmation of splashdown.", ko: "화면에서 보시듯 착수가 눈으로 확인됐습니다." },
      { t: 6, who: "A", en: "[Applause]", ko: "(관제실 환호)", d: 7 },
      { t: 14.7, who: "G", en: "Dragon Endeavour has returned home, NASA astronauts Bob and Doug.", ko: "드래곤 엔데버가 집에 돌아왔습니다. NASA 우주비행사 밥과 더그." },
      { t: 19.4, who: "G", en: "On behalf of the SpaceX and NASA teams, welcome back to planet Earth, and thanks for flying SpaceX.", ko: "SpaceX와 NASA 팀을 대신해, 지구에 돌아온 것을 환영합니다. SpaceX를 이용해 주셔서 감사합니다.", d: 6 },
    ],
  },
  "cassini-huygens": {
    plunge: [
      { t: 0, who: "G", en: "Radio signal is still holding. 30 seconds.", ko: "무선 신호 아직 유지 중. 30초." },
      { t: 15, who: "G", en: "Okay, we call loss of signal at 11:55:46.", ko: "좋다, 11시 55분 46초 신호 상실로 판정한다." },
      { t: 22, who: "G", en: "You've just heard the signal from the spacecraft. It's gone, and within the next 45 seconds, so will be the spacecraft.", ko: "방금 들은 것이 탐사선의 신호였습니다. 신호는 사라졌고, 45초 안에 탐사선도 사라질 것입니다." },
      { t: 30, who: "G", en: "I hope you're all as deeply proud of this amazing accomplishment. Congratulations to you all.", ko: "이 놀라운 성과를 모두 깊이 자랑스러워하길 바랍니다. 모두 축하합니다." },
      { t: 39, who: "G", en: "This has been an incredible mission, an incredible spacecraft, and you're all an incredible team.", ko: "놀라운 임무, 놀라운 탐사선, 그리고 여러분은 놀라운 팀이었습니다." },
      { t: 46, who: "G", en: "I'm going to call this the end of mission. Project manager, off the net.", ko: "이것으로 임무 종료를 선언합니다. 프로젝트 매니저, 교신 종료.", d: 6 },
    ],
  },
  phoenix: {
    edl: [
      { t: 0.5, who: "G", en: "150 meters.", ko: "150미터." },
      { t: 2.2, who: "G", en: "100 meters.", ko: "100미터." },
      { t: 3.9, who: "G", en: "80 meters.", ko: "80미터." },
      { t: 5.7, who: "G", en: "50 meters.", ko: "50미터." },
      { t: 7.5, who: "A", en: "Come on… come on…", ko: "제발… 제발…", d: 4 },
      { t: 11.4, who: "G", en: "30 meters.", ko: "30미터." },
      { t: 14.6, who: "G", en: "20 meters.", ko: "20미터." },
      { t: 16.6, who: "G", en: "Standing by for touchdown.", ko: "착지 대기." },
      { t: 19.2, who: "G", en: "Touchdown signal detected.", ko: "착지 신호 감지." },
      { t: 21, who: "A", en: "[Applause]", ko: "(관제실 환호)", d: 7 },
    ],
  },
  "mars-pathfinder": {
    edl: [
      { t: 0.2, who: "G", en: "Rockets should be firing and the bridle should be cutting.", ko: "역추진 로켓이 점화되고 연결줄이 끊어질 시점입니다." },
      { t: 9, who: "G", en: "DSN reports that a signal is barely visible.", ko: "심우주 통신망에서 신호가 희미하게 보인다고 보고합니다." },
      { t: 15.5, who: "G", en: "It's a very good sign, everybody.", ko: "아주 좋은 징조입니다, 여러분.", d: 5 },
    ],
  },
  spirit: {
    edl: [
      { t: 0, who: "G", en: "Now six minutes 37 seconds from atmospheric entry, still awaiting signal that we are on the ground.", ko: "대기권 진입 후 6분 37초. 지상 도착 신호를 아직 기다리고 있다." },
      { t: 12.4, who: "G", en: "We got signs of bouncing on the surface!", ko: "표면에서 튀어 오르는 신호가 잡혔다!" },
      { t: 15, who: "A", en: "[Applause]", ko: "(관제실 환호)", d: 15 },
      { t: 33, who: "G", en: "This is a very good sign.", ko: "아주 좋은 징조다." },
    ],
  },
  "osiris-rex": {
    tag: [
      { t: 0, who: "G", en: "Hazard probability is zero percent.", ko: "위험 확률 0퍼센트." },
      { t: 3, who: "G", en: "ORX has descended below the five-meter mark.", ko: "탐사선이 5미터 아래로 내려갔다." },
      { t: 6.6, who: "G", en: "The hazard map is go for TAG.", ko: "위험 지도 판정, 터치앤고 진행." },
      { t: 13.7, who: "A", en: "And we have touchdown!", ko: "닿았다!", d: 4 },
      { t: 26.1, who: "G", en: "Touchdown declared.", ko: "접촉 선언." },
      { t: 30.2, who: "G", en: "Sampling is in progress.", ko: "표본 채취 진행 중.", d: 3 },
    ],
  },
  jwst: {
    ascent: [
      { t: 0.2, who: "G", en: "Liftoff — from a tropical rainforest to the edge of time itself,", ko: "이륙. 열대 우림에서 시간의 끝자락으로." },
      { t: 4.8, who: "G", en: "James Webb begins a voyage back to the birth of the universe.", ko: "제임스 웹이 우주의 탄생을 향한 여정을 시작합니다.", d: 6 },
    ],
  },
  "new-horizons-pluto": {
    pluto: [
      { t: 1.6, who: "G", en: "…on the Deep Space Network, and lock on symbols. So that's the first step: getting data.", ko: "…심우주 통신망에서 심볼 동기 확보. 데이터 수신 첫 단계다." },
      { t: 8.4, who: "G", en: "Okay, copy that. We are in lock with telemetry with the spacecraft.", ko: "확인. 탐사선 원격 측정 신호 수신 중." },
      { t: 14.3, who: "A", en: "[Applause]", ko: "(관제실 환호)", d: 9 },
      { t: 27.5, who: "G", en: "Woo! See a lot of green numbers in there. Green is good.", ko: "우와! 초록색 숫자가 가득하다. 초록색이면 정상이다." },
    ],
  },
  "artemis-2": {
    checkout: [
      { t: 0, who: "S", en: "Outstanding, Stan. We see the same,", ko: "훌륭하다, 스탠. 여기서도 똑같이 보인다." },
      { t: 4, who: "S", en: "and we have a beautiful moonrise — we're headed right at it.", ko: "아름다운 월출이다. 우리가 바로 저기로 간다.", d: 6 },
    ],
    tli: [
      { t: 0, who: "G", en: "Integrity, Houston has completed the poll for TLI.", ko: "인테그리티, 휴스턴이 TLI 가부 확인을 마쳤다." },
      { t: 4, who: "G", en: "When the engine ignites, you embark on humanity's lunar homecoming arc", ko: "엔진이 점화되면, 인류가 달로 돌아가는 궤도에 오르게 된다." },
      { t: 9, who: "G", en: "and set the course to return Integrity and her crew safely home.", ko: "그리고 인테그리티와 승무원을 무사히 집으로 데려올 항로를 잡는다." },
      { t: 13, who: "G", en: "Houston is go for TLI.", ko: "휴스턴, TLI 진행 승인." },
      { t: 19, who: "S", en: "Integrity copies, and your Integrity crew is go for TLI.", ko: "인테그리티 수신. 인테그리티 승무원도 TLI 진행 준비 완료." },
      { t: 24, who: "S", en: "With this burn to the Moon, we do not leave Earth. We choose it.", ko: "달로 향하는 이 점화로, 우리는 지구를 떠나는 것이 아니다. 지구를 선택하는 것이다.", d: 6 },
    ],
    flyby: [
      { t: 0, who: "S", en: "We just realized we have Earth out window 4 and Moon out window 3.", ko: "방금 알았는데, 4번 창에 지구, 3번 창에 달이 보인다." },
      { t: 11, who: "S", en: "It gives you the best idea of scale we have had yet.", ko: "지금까지 본 것 중 크기가 가장 실감 난다." },
      { t: 14.5, who: "S", en: "The Moon is about three to four times the size of the Earth, and it is almost full.", ko: "달이 지구보다 서너 배 커 보이고, 거의 보름달이다." },
      { t: 19, who: "S", en: "And the Earth is just a small crescent out there. It's magnificent.", ko: "지구는 저 멀리 작은 초승달 같다. 장엄하다." },
      { t: 24, who: "S", en: "I got a picture of it with the wide lens. Such a majestic view out here.", ko: "광각 렌즈로 사진을 찍었다. 정말 장엄한 광경이다." },
      { t: 30, who: "G", en: "Amaze, amaze, amaze. Thank you, Reid.", ko: "놀랍다, 놀랍다, 정말 놀랍다. 고맙다, 리드.", d: 5 },
    ],
    home: [
      { t: 0, who: "S", en: "Houston, Integrity. Splashdown. Sending post-landing command now.", ko: "휴스턴, 인테그리티. 착수. 착수 후 명령 지금 전송." },
      { t: 5, who: "G", en: "Splashdown confirmed.", ko: "착수 확인." },
      { t: 7, who: "G", en: "Copy splashdown.", ko: "착수 수신." },
      { t: 9, who: "G", en: "Splashdown confirmed at 7:07 p.m. Central time, 5:07 p.m. Pacific time.", ko: "중부 시간 오후 7시 7분, 태평양 시간 오후 5시 7분 착수 확인." },
      { t: 16, who: "G", en: "From the pages of Jules Verne to a modern-day mission to the Moon,", ko: "쥘 베른의 소설에서 오늘날의 달 탐사까지," },
      { t: 20, who: "G", en: "a new chapter of the exploration of our celestial neighbor is complete.", ko: "가장 가까운 이웃 천체를 탐사하는 새 장이 완성됐습니다." },
      { t: 25, who: "G", en: "Integrity's astronauts, back on Earth.", ko: "인테그리티의 우주비행사들, 지구로 돌아왔습니다." },
      { t: 30, who: "G", en: "The landing and recovery officer reports the vehicle is stable one.", ko: "착륙·회수 담당관 보고: 기체 자세 '스테이블 원'(정자세)." },
      { t: 41, who: "G", en: "We still will be deploying the crew module uprighting system to maintain that orientation.", ko: "그 자세를 유지하도록 승무원 모듈 직립 장치는 그대로 펼칩니다." },
      { t: 46, who: "G", en: "A perfect bullseye splashdown for Integrity and its four astronauts.", ko: "인테그리티와 우주비행사 네 명, 과녁 한가운데 완벽한 착수입니다.", d: 5.5 },
    ],
  },
};
// 엔진 굉음: NASA 발사 현장 녹음(퍼블릭 도메인)에서 굉음만 이어지는 구간을 조각내어 이어 붙인다.
//  sts131: STS-131 디스커버리 발사(고체 부스터 + 주엔진), sdo: SDO 발사(아틀라스 V, 케로신)
const ENGINE_CLIPS = {
  sts131: { file: "sts131_launch.mp3", from: 1.0, to: 17.0 },
  sdo: { file: "sdo_atlas5_launch.mp3", from: 1.0, to: 19.0, gain: 2.2 }, // 원본이 약 10 dB 작다
};
const decoded = new Map();
function loadClip(key) {
  if (!decoded.has(key)) {
    decoded.set(key, fetch(assetUrl(`/audio/chronicle/engine/${ENGINE_CLIPS[key].file}`))
      .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => ctx.decodeAudioData(b))
      .catch(error => { decoded.delete(key); throw error; }));
  }
  return decoded.get(key);
}
// 고체 부스터가 있는 발사는 셔틀 소리, 나머지는 아틀라스 V 소리
function clipFor(mission) {
  const launch = mission.stage?.launch;
  const solid = /셔틀|shuttle|sts|solid|고체|ariane|titan|delta ii|sls|h-ii/i.test(`${mission.lineage?.launcher ?? ""} ${mission.id}`)
    || (launch?.stages?.[0]?.boosters ?? 0) > 0 && !/falcon|soyuz|소유즈|proton|프로톤|long march|창정/i.test(mission.lineage?.launcher ?? "");
  return solid ? "sts131" : "sdo";
}

// 겹침 페이드 루프: 녹음 구간 안에서 임의 위치·길이(4~7초)의 조각을 골라,
// 앞 조각 끝 1.6초와 뒤 조각 시작 1.6초를 등전력(sin/cos) 곡선으로 겹친다.
// 조각마다 시작점과 재생 속도(±3%)가 달라 같은 무늬가 되풀이되어 들리지 않는다.
const FADE = 1.6;
const fadeIn = new Float32Array(64).map((_, i) => Math.sin(i / 63 * Math.PI / 2));
const fadeOut = new Float32Array(64).map((_, i) => Math.cos(i / 63 * Math.PI / 2));
function createGrainLoop(buffer, clip, out) {
  let next = ctx.currentTime + 0.05;
  let alive = true;
  const live = new Set();
  function schedule() {
    while (alive && next < ctx.currentTime + 2.5) {
      const rate = 0.97 + Math.random() * 0.06;
      const length = 4 + Math.random() * 3; // 출력 시간(초)
      const span = (length + FADE) * rate;
      const offset = clip.from + Math.random() * Math.max(0, clip.to - clip.from - span);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = 0;
      g.gain.setValueCurveAtTime(fadeIn, next, FADE);
      g.gain.setValueCurveAtTime(fadeOut, next + length, FADE);
      src.connect(g).connect(out);
      src.start(next, offset, span + 0.05);
      live.add(src);
      src.onended = () => { live.delete(src); g.disconnect(); };
      next += length; // 다음 조각은 이 조각의 페이드아웃과 겹쳐 시작
    }
  }
  schedule();
  const timer = setInterval(schedule, 500);
  return { stop() { alive = false; clearInterval(timer); live.forEach(n => { try { n.stop(); } catch { /* 이미 멈춤 */ } }); } };
}

// 카운트다운 자막 시각(이륙 기준 초). 교신음 파일도 이 시각에 맞춰 만들었다(scripts/chronicle/make_invented_radio.py COUNT_CUES)
const COUNTDOWN_TIMING = [
  { t: -12, talk: 2.6 }, { t: -8.5, talk: 3.2 }, { t: -4.5, talk: 4.2 },
  { t: 0, talk: 1.2, d: 3 }, { t: 4, talk: 2.2 }, { t: 8, talk: 1.6, d: 3.5 },
];
const KO = ["발사 15초 전.", "10, 9, 8, 7…", "…6, 5, 4. 점화. 3, 2, 1…", "이륙!", "로켓이 상승하고 있다.", "비행 정상."];
const COUNTDOWN_TEXT = {
  en: [["T-minus 15 seconds. Guidance is internal.", "발사 15초 전. 유도 장치 내부 전환."], ["T-minus 10, 9, 8, 7…"], ["…6, 5, 4. Ignition sequence start. 3, 2, 1…", "…6, 5, 4. 점화 시퀀스 시작. 3, 2, 1…"], ["Liftoff!"], ["The clock is running.", "시계 작동 중."], ["Tower cleared.", "발사탑 통과."]],
  ru: [["Ключ на старт!", "점화 키, 시작 위치로!"], ["Протяжка один. Продувка.", "1단계 점검. 퍼지 시작."], ["Ключ на дренаж… Пуск!", "배출 밸브 잠금… 점화!"], ["Подъём!"], ["Есть контакт подъёма.", "이륙 신호 확인."], ["Полёт нормальный."]],
  zh: [["十五秒准备。", "15초 전 준비."], ["十、九、八、七……"], ["六、五、四、三、二、一，点火！", "6, 5, 4, 3, 2, 1, 점화!"], ["起飞！"], ["程序转弯。", "프로그램 선회 시작."], ["飞行正常。"]],
  ja: [["15秒前。", "15초 전."], ["10、9、8、7……"], ["6、5、4、メインエンジン点火、3、2、1……", "6, 5, 4, 주 엔진 점화, 3, 2, 1…"], ["リフトオフ！"], ["ロケットは上昇中です。"], ["飛行は順調です。", "비행 순조."]],
  ko: [["발사 15초 전."], ["10, 9, 8, 7…"], ["6, 5, 4, 점화, 3, 2, 1…"], ["이륙!"], ["로켓이 상승하고 있습니다."], ["비행 정상."]],
  fr: [["H moins quinze secondes.", "발사 15초 전."], ["Dix, neuf, huit, sept…"], ["…six, cinq, quatre, trois, deux, un… Top !", "…6, 5, 4, 3, 2, 1… 점화!"], ["Décollage !"], ["Le lanceur prend de l'altitude."], ["Trajectoire nominale.", "궤적 정상."]],
  fa: [["پانزده ثانیه.", "15초 전."], ["ده، نه، هشت، هفت…"], ["شش، پنج، چهار، سه، دو، یک… احتراق!", "6, 5, 4, 3, 2, 1… 점화!"], ["پرتاب!", "발사!"], ["موشک در حال اوج‌گیری است."], ["پرواز عادی است."]],
  he: [["חמש עשרה שניות.", "15초 전."], ["עשר, תשע, שמונה, שבע…"], ["שש, חמש, ארבע, שלוש, שתיים, אחת… הצתה!", "6, 5, 4, 3, 2, 1… 점화!"], ["שיגור!", "발사!"], ["הטיל ממריא."], ["הטיסה תקינה."]],
  de: [["X minus fünfzehn Sekunden.", "발사 15초 전."], ["Zehn, neun, acht, sieben…"], ["…sechs, fünf, vier, drei, zwei, eins… Zündung!", "…6, 5, 4, 3, 2, 1… 점화!"], ["Start!", "발사!"], ["Die Rakete steigt."], ["Flug normal."]],
};
// 발사를 지휘한 쪽의 언어: 발사체 이름으로 판단(임무 국적이 아니라 발사장·관제 기준)
export function launchLanguage(mission) {
  const l = mission.lineage?.launcher ?? "";
  if (/스푸트니크|루나 8K|보스토크|보스호트|몰니야|프로톤|소유|코스모스|Soyuz|Proton/i.test(l)) return "ru";
  if (/창정|Long March/i.test(l)) return "zh";
  if (/람다|M-V|M-3|H-II|H3|엡실론|Epsilon/i.test(l)) return "ja";
  if (/나로|누리|KSLV|은하/i.test(l)) return "ko";
  if (/아리안|디아망|베가|Ariane|Vega/i.test(l)) return "fr";
  // 인도(ISRO)는 실제 카운트다운을 영어로 한다 → 기본값 en
  if (/사피르|시모르그/i.test(l)) return "fa";
  if (/샤비트/i.test(l)) return "he";
  if (/A4|V-2/i.test(l)) return "de";
  return "en";
}
function countdownScript(lang) {
  const text = COUNTDOWN_TEXT[lang] ?? COUNTDOWN_TEXT.en;
  return COUNTDOWN_TIMING.map((c, i) => ({ ...c, who: "G", // 한국 발사는 원문이 곧 한국어라 큰 흰 글씨 한 줄로만
    en: lang === "ko" ? "" : text[i][0], ko: lang === "ko" ? text[i][0] : (text[i][1] ?? KO[i]) }));
}

// 발사 순간을 담은 실제 녹음이 있으면 합성한 카운트다운 대신 그 녹음을 쓴다
// 발사 순간 녹음(발사 시각에 맞춰 재생): lead = 녹음 시작부터 이륙까지 초. 파일: <임무 id>/liftoff.mp3
// 출처: NOTICE.md (NASA·JPL·ULA 중계 및 아카이브 영상 발췌). t는 녹음 시작 기준 초.
export const LAUNCH_CLIPS = {
  "apollo-8-earthrise": { lead: 11.7, cues: [
    { t: 1.1, who: "G", en: "We have the mission sequence started. The engines are on.", ko: "발사 시퀀스 시작. 엔진 점화." },
    { t: 6.4, who: "G", en: "Four, three, two, one…", ko: "4, 3, 2, 1…" },
    { t: 10.9, who: "G", en: "We have commit. We have liftoff.", ko: "발사 확정. 이륙했습니다." },
    { t: 14.6, who: "G", en: "Liftoff at 7:51 a.m. Eastern Standard Time.", ko: "동부 표준시 오전 7시 51분 이륙." },
    { t: 20.6, who: "G", en: "We've cleared the tower.", ko: "발사탑을 벗어났습니다." },
  ] },
  "voyager-1": { lead: 12.7, cues: [
    { t: 0, who: "G", en: "Ten, nine, eight, seven, six, five, four, three, two, one.", ko: "10, 9, 8, 7, 6, 5, 4, 3, 2, 1." },
    { t: 10.7, who: "G", en: "MDS, we have ignition, we have a liftoff.", ko: "MDS, 점화 확인, 이륙했다." },
    { t: 16.6, who: "G", en: "The roll program is in on time, vehicle response is normal.", ko: "롤 프로그램 정시 진입, 기체 반응 정상." },
    { t: 21.3, who: "G", en: "The TVC bus voltage looks good, tank pressures look good.", ko: "추력 방향 제어 전압 양호, 탱크 압력 양호." },
  ] },
  "voyager-2": { lead: 8.6, cues: [
    { t: 1.6, who: "G", en: "Four, three, two, one.", ko: "4, 3, 2, 1." },
    { t: 6.5, who: "G", en: "We have ignition, and we have liftoff.", ko: "점화, 그리고 이륙했습니다." },
    { t: 10.9, who: "G", en: "We have liftoff of the Titan-Centaur carrying the first of two Voyager spacecraft", ko: "보이저 탐사선 두 대 중 첫 번째를 실은 타이탄-센타우르 이륙." },
    { t: 16, who: "G", en: "to extend man's senses farther into the solar system than ever before.", ko: "인류의 감각을 그 어느 때보다 태양계 멀리까지 넓혀 줄 것입니다." },
  ] },
  hubble: { lead: 12, cues: [
    { t: 2.1, who: "G", en: "T-minus 10. Go for main engine start.", ko: "발사 10초 전. 주 엔진 점화 진행." },
    { t: 4.6, who: "G", en: "We are go for main engine start. T-minus 6.", ko: "주 엔진 점화 승인. 6초 전." },
    { t: 7.8, who: "G", en: "Five, four, three, two, one…", ko: "5, 4, 3, 2, 1…" },
    { t: 12.1, who: "G", en: "…and liftoff of the Space Shuttle Discovery with the Hubble Space Telescope, our window on the universe.", ko: "…허블 우주 망원경을 실은 우주왕복선 디스커버리 이륙. 우주를 보는 우리의 창입니다." },
    { t: 23.6, who: "G", en: "Houston, Discovery. Roll program.", ko: "휴스턴, 디스커버리. 롤 프로그램 시작." },
    { t: 29.5, who: "G", en: "The roll maneuver puts the vehicle in the Hubble launch plane.", ko: "롤 기동으로 기체가 허블 발사 궤도면에 들어섭니다." },
  ] },
  "cassini-huygens": { lead: 13.9, cues: [
    { t: 1.5, who: "G", en: "T-minus 10, 9, 8, 7, 6…", ko: "발사 10초 전, 9, 8, 7, 6…" },
    { t: 8.7, who: "G", en: "5, 4, 3, 2, 1…", ko: "5, 4, 3, 2, 1…" },
    { t: 13.6, who: "G", en: "…and liftoff of the Cassini spacecraft on a billion-mile trek to Saturn.", ko: "…카시니 탐사선 이륙. 토성까지 16억 km의 여정입니다." },
    { t: 21.8, who: "G", en: "Pitch program is in, roll program is in.", ko: "피치 프로그램, 롤 프로그램 진입." },
    { t: 29.3, who: "G", en: "We have cleared the tower, and the Cassini spacecraft is on its way to Saturn.", ko: "발사탑 통과. 카시니가 토성으로 향합니다." },
  ] },
  "new-horizons-pluto": { lead: 15.8, cues: [
    { t: 2, who: "G", en: "Eleven, ten, nine, eight, seven…", ko: "11, 10, 9, 8, 7…" },
    { t: 9, who: "G", en: "Six, five, four, three, two, one.", ko: "6, 5, 4, 3, 2, 1." },
    { t: 14.7, who: "G", en: "We have ignition and liftoff of NASA's New Horizons spacecraft on a decade-long voyage", ko: "점화, 그리고 NASA 뉴호라이즌스 이륙. 10년에 걸친 여정입니다." },
    { t: 19.5, who: "G", en: "to visit the planet Pluto, and then beyond.", ko: "명왕성을 찾아가고, 그 너머로." },
  ] },
  juno: { lead: 12.7, cues: [
    { t: 0.9, who: "G", en: "T-minus 10, 9, 8, 7, 6…", ko: "발사 10초 전, 9, 8, 7, 6…" },
    { t: 6.4, who: "G", en: "5, 4, 3, 2, 1…", ko: "5, 4, 3, 2, 1…" },
    { t: 11.5, who: "G", en: "Ignition, and liftoff of the Atlas V with Juno, on a trek to Jupiter,", ko: "점화, 그리고 주노를 실은 아틀라스 V 이륙. 목성으로 향합니다." },
    { t: 17.4, who: "G", en: "a planetary piece of the puzzle on the beginning of our solar system.", ko: "태양계 탄생의 수수께끼를 풀 한 조각입니다." },
    { t: 22.6, who: "G", en: "The roll program is in progress. Vehicle parameters look good.", ko: "롤 프로그램 진행 중. 기체 수치 양호." },
  ] },
  curiosity: { lead: 14.2, cues: [
    { t: 2.2, who: "G", en: "T-minus 10.", ko: "발사 10초 전." },
    { t: 3.8, who: "G", en: "Nine, eight, seven, six, five, four, three, two, one.", ko: "9, 8, 7, 6, 5, 4, 3, 2, 1." },
    { t: 12.6, who: "G", en: "Main engine start. Zero, and liftoff of the Atlas V with Curiosity,", ko: "주 엔진 점화. 0, 큐리오시티를 실은 아틀라스 V 이륙." },
    { t: 18.4, who: "G", en: "seeking clues to the planetary puzzle about life on Mars.", ko: "화성 생명의 수수께끼를 풀 단서를 찾아 떠납니다." },
  ] },
  perseverance: { lead: 12.5, cues: [
    { t: 7, who: "G", en: "Engine ignition. Two, one, zero.", ko: "엔진 점화. 2, 1, 0." },
    { t: 12.3, who: "G", en: "And liftoff, as the countdown to Mars continues,", ko: "이륙. 화성을 향한 카운트다운은 계속됩니다." },
    { t: 16.6, who: "G", en: "with the perseverance of humanity, launching the next generation of robotic explorers to the Red Planet.", ko: "인류의 인내와 함께, 붉은 행성으로 차세대 로봇 탐사선을 보냅니다." },
  ] },
  // 잭 킹(케네디 발사 관제 해설), NBC 중계 음성. T−60초부터는 끊김 없음. "Tower cleared" 앞에 7.4초를 넣어 애니메이션(T+16.5초)에 맞췄다
  // lead는 "zero"라고 세는 순간이다. "Liftoff"는 해설자가 그 2~3초 뒤에 말한다. 이렇게 맞춰야 "20초 전" 같은 말이 화면의 T− 시각과 같다
  "apollo-11": { lead: 60.2, cues: [
    { t: 0.4, who: "G", en: "T minus 60 seconds and counting. We passed T minus 60.", ko: "발사 60초 전. 60초를 지났습니다." },
    { t: 4.8, who: "G", en: "55 seconds and counting.", ko: "55초 전." },
    { t: 8.3, who: "G", en: "Neil Armstrong just reported back: it's been a real smooth countdown.", ko: "닐 암스트롱이 방금 보고했습니다. 아주 순조로운 카운트다운이었다고요." },
    { t: 11.3, who: "G", en: "We passed the 50-second mark. Power transfer is complete. We're on internal power with the launch vehicle.", ko: "50초를 지났습니다. 전원 전환 완료. 발사체가 내부 전원으로 움직입니다." },
    { t: 19.5, who: "G", en: "40 seconds away from the Apollo 11 liftoff. All the second stage tanks now pressurized.", ko: "아폴로 11호 이륙 40초 전. 2단 탱크 모두 가압 완료." },
    { t: 25.9, who: "G", en: "35 seconds and counting. We are still go with Apollo 11.", ko: "35초 전. 아폴로 11호 계속 진행." },
    { t: 30, who: "G", en: "30 seconds and counting. Astronauts report it feels good.", ko: "30초 전. 우주비행사들은 느낌이 좋다고 보고합니다." },
    { t: 36, who: "G", en: "T minus 25 seconds.", ko: "25초 전." },
    { t: 39.9, who: "G", en: "20 seconds and counting.", ko: "20초 전." },
    { t: 44.5, who: "G", en: "T minus 15 seconds. Guidance is internal.", ko: "15초 전. 유도 장치 내부 전환." },
    { t: 48, who: "G", en: "12, 11, 10, 9… Ignition sequence start.", ko: "12, 11, 10, 9… 점화 시퀀스 시작." },
    { t: 54.2, who: "G", en: "6, 5, 4, 3, 2, 1, zero. All engines running.", ko: "6, 5, 4, 3, 2, 1, 0. 모든 엔진 가동." },
    { t: 62.9, who: "G", en: "Liftoff. We have a liftoff, 32 minutes past the hour.", ko: "발사. 발사했습니다, 정시 32분." },
    { t: 67.3, who: "G", en: "Liftoff on Apollo 11.", ko: "아폴로 11호 발사." },
    { t: 79.4, who: "G", en: "Tower cleared.", ko: "발사탑 통과." },
    { t: 81.4, who: "G", en: "We got a roll program. Neil Armstrong reporting roll and pitch program, which puts Apollo 11 on a proper heading.", ko: "롤 기동 시작. 암스트롱이 롤·피치 기동을 보고합니다. 아폴로 11호가 제 방향을 잡았습니다." },
  ] },
  "apollo-17": { lead: 12, cues: [
      { t: 2.2, who: "G", en: "…7, ignition. 6, 5, 4, 3, 2, 1…", ko: "…7, 점화. 6, 5, 4, 3, 2, 1…" },
      { t: 23.7, who: "S", en: "Roger, tower clear. We're in the roll.", ko: "알았다, 발사탑 통과. 롤 기동 중." },
      { t: 26.9, who: "S", en: "Bob, looking great. So let's go to all five.", ko: "밥, 아주 좋다. 다섯 개 모두로 전환하자." },
      { t: 30.7, who: "S", en: "Okay babe, it's looking good here. Roll is complete. We are pitching.", ko: "좋아, 여기 상태 좋다. 롤 완료. 피치 기동 중." },
    ] },
  "artemis-2": { lead: 6.1, cues: [
      { t: 0, who: "G", en: "Four, three, two, one. Booster ignition. And liftoff!", ko: "4, 3, 2, 1. 부스터 점화. 발사!" },
      { t: 6, who: "G", en: "The crew of Artemis II, now bound for the Moon.", ko: "아르테미스 2호 승무원들, 이제 달로 향합니다." },
      { t: 10.2, who: "G", en: "Humanity's next great voyage begins.", ko: "인류의 다음 위대한 항해가 시작됩니다.", d: 4 },
    ] },
  "artemis-1": { lead: 12, cues: [
    { t: 0.6, who: "G", en: "Hydrogen burn-off igniters initiate.", ko: "수소 연소 점화기 작동." },
    { t: 3, who: "G", en: "Seven, six, five, four — core stage engine start.", ko: "7, 6, 5, 4. 코어 단 엔진 점화." },
    { t: 8.1, who: "G", en: "Three, two, one.", ko: "3, 2, 1." },
    { t: 10.6, who: "G", en: "Booster ignition. And liftoff of Artemis I!", ko: "부스터 점화. 아르테미스 1호 이륙!" },
    { t: 14.5, who: "G", en: "We rise together, back to the Moon and beyond.", ko: "우리는 함께 날아오릅니다. 다시 달로, 그리고 그 너머로." },
    { t: 27.1, who: "G", en: "Five engines on the core stage and two solid rocket boosters now propelling the vehicle.", ko: "코어 단 엔진 다섯 개와 고체 부스터 두 개가 기체를 밀어 올립니다." },
  ] },
};

// 발사 전 교신(카운트다운 해설·관제 교신): 녹음 앞쪽에 add초를 더 붙여 잘랐다. 기존 큐는 add만큼 뒤로 민다.
const PRE_LAUNCH = {
  "apollo-8-earthrise": { add: 188.3, cues: [
    { t: 0, who: "G", en: "We will be in the automatic sequence, a completely automatic checkout of the launch vehicle from three minutes and six seconds down.", ko: "곧 자동 시퀀스에 들어갑니다. 3분 6초 전부터는 발사체를 완전히 자동으로 점검합니다." },
    { t: 14.2, who: "G", en: "We have firing command. We are now on the automatic sequence, T minus three minutes and counting.", ko: "점화 명령이 들어갔습니다. 이제 자동 시퀀스, 발사 3분 전입니다." },
    { t: 21.1, who: "G", en: "The tanks within the three stages of the Saturn V begin to pressurize. They all must be under pressure before we're ready to launch.", ko: "새턴 V 세 단의 탱크가 가압을 시작합니다. 발사 전에 모두 압력이 올라 있어야 합니다." },
    { t: 45, who: "G", en: "Two minutes, 32 seconds and counting.", ko: "발사 2분 32초 전." },
    { t: 49.5, who: "G", en: "Instrument unit ready, spacecraft ready, emergency detection system ready.", ko: "계기 장치 준비, 우주선 준비, 비상 감지 장치 준비 완료." },
    { t: 60.4, who: "G", en: "First stage preparations are completed. Two minutes, 15 seconds and counting.", ko: "1단 준비 완료. 발사 2분 15초 전." },
    { t: 75.7, who: "G", en: "T minus two minutes and counting, we are still proceeding.", ko: "발사 2분 전, 계속 진행 중입니다." },
    { t: 83.7, who: "G", en: "The first stage liquid oxygen tank has been pressurized.", ko: "1단 액체산소 탱크 가압 완료." },
    { t: 93.3, who: "G", en: "One minute, 45 seconds and counting. A vehicle weighing 6.2 million pounds on the pad.", ko: "발사 1분 45초 전. 무게 2,800톤의 기체가 발사대에 서 있습니다." },
    { t: 99.9, who: "G", en: "Some 1,200 pounds of that weight is just frost on the side of the vehicle.", ko: "그중 약 540kg은 기체 옆면에 낀 서리입니다." },
    { t: 108, who: "G", en: "T minus 90 seconds and counting.", ko: "발사 90초 전." },
    { t: 112.2, who: "G", en: "The Apollo 8 crew standing by: Frank Borman, Jim Lovell, Bill Anders.", ko: "아폴로 8호 승무원 대기 중: 프랭크 보먼, 짐 러벨, 빌 앤더스." },
    { t: 119, who: "G", en: "The liquid hydrogen tank on the third stage is pressurized.", ko: "3단 액체수소 탱크 가압 완료." },
    { t: 124, who: "G", en: "One minute, 15 seconds. All third stage propellants pressurized.", ko: "1분 15초 전. 3단 추진제 모두 가압 완료." },
    { t: 138, who: "G", en: "T minus 60 seconds and counting. The vehicle now is completely pressurized.", ko: "발사 60초 전. 기체 가압이 모두 끝났습니다." },
    { t: 148, who: "G", en: "We are now on the power transfer.", ko: "이제 내부 전원으로 전환합니다." },
    { t: 153.9, who: "G", en: "45 seconds. Final report coming from Frank Borman.", ko: "45초 전. 프랭크 보먼의 마지막 보고." },
    { t: 162.7, who: "G", en: "35 seconds and counting. We're leading to an ignition sequence of 8.9 seconds.", ko: "35초 전. 이륙 8.9초 전에 점화 시퀀스가 시작됩니다." },
  ] },
  "apollo-17": { add: 171, cues: [
    { t: 0.5, who: "G", en: "They're monitoring the various rates, pressures, temperatures. They can override the terminal sequencer if they sight a problem.", ko: "각종 유량·압력·온도를 지켜보고 있습니다. 문제가 보이면 최종 시퀀서를 멈출 수 있습니다." },
    { t: 11.2, who: "G", en: "We are on that terminal sequencer now. T minus 2 minutes, 47 seconds, and counting.", ko: "지금은 최종 시퀀서로 진행 중입니다. 발사 2분 47초 전." },
    { t: 22.4, who: "G", en: "At T minus 50 seconds we'll be looking for that critical power transfer, from external power to the flight batteries.", ko: "50초 전에 중요한 전원 전환이 있습니다. 외부 전원에서 비행용 배터리로 바뀝니다." },
    { t: 41.6, who: "G", en: "Given proper weather, people will be observing this flight from as much as 500 miles away.", ko: "날씨만 좋다면 800km 떨어진 곳에서도 이 발사를 볼 수 있습니다." },
    { t: 48.8, who: "G", en: "That includes much of the southeastern United States, the northern tip of Cuba, and the Bahamas.", ko: "미국 남동부 대부분과 쿠바 북쪽 끝, 바하마 제도까지 포함됩니다." },
    { t: 58.7, who: "G", en: "T minus 2 minutes and counting. The countdown continues to move along smoothly.", ko: "발사 2분 전. 카운트다운은 순조롭게 진행 중입니다." },
    { t: 71, who: "G", en: "The automatic sequencer has stopped the replenishing of liquid oxygen and liquid hydrogen.", ko: "자동 시퀀서가 액체산소·액체수소 보충을 멈췄습니다." },
    { t: 82.5, who: "G", en: "Second-stage fuel tank pressurized, third-stage fuel tank pressurized.", ko: "2단 연료 탱크 가압, 3단 연료 탱크 가압 완료." },
    { t: 92.7, who: "G", en: "T minus 90 seconds. S-IVB propellants pressurized.", ko: "발사 90초 전. S-IVB 추진제 가압 완료." },
    { t: 111.4, who: "G", en: "Liquid hydrogen aboard the second stage pressurized.", ko: "2단 액체수소 가압 완료." },
    { t: 123.7, who: "G", en: "Mark, T minus 1 minute, and counting. Now in the final minute of the countdown.", ko: "발사 1분 전. 이제 마지막 1분입니다." },
    { t: 130.1, who: "G", en: "At T minus 45 seconds, Gene Cernan will make the final guidance alignment.", ko: "45초 전에 진 서넌이 마지막 유도 장치 정렬을 합니다." },
    { t: 135.5, who: "G", en: "Gene Cernan made that final guidance alignment, the last action taken by the crew.", ko: "진 서넌이 마지막 유도 정렬을 마쳤습니다. 승무원의 마지막 조작입니다." },
    { t: 152.8, who: "G", en: "T minus 30 seconds and continuing.", ko: "발사 30초 전, 계속 진행합니다." },
    { t: 165.7, who: "G", en: "T minus 17, final guidance release.", ko: "17초 전, 유도 장치 최종 해제." },
  ] },
  "artemis-1": { add: 140, cues: [
    { t: 0.3, who: "G", en: "The four core stage RS-25 engines gimbaling, testing the ability to steer the rocket into space.", ko: "코어 스테이지 RS-25 엔진 네 개가 방향을 바꾸며 조향 기능을 점검합니다." },
    { t: 9.3, who: "G", en: "Each RS-25 throwing down half a million pounds of thrust. With the boosters, 8.8 million pounds.", ko: "RS-25 하나가 약 230톤의 추력을 냅니다. 부스터까지 합치면 약 4,000톤입니다." },
    { t: 28.4, who: "G", en: "GLS is go for upper stage to internal power. The ICPS has been switched to battery power.", ko: "GLS, 상단 내부 전원 전환 진행. ICPS가 배터리 전원으로 바뀌었습니다." },
    { t: 37.9, who: "G", en: "The same milestone is coming up for the core stage at T minus 1 minute and 30 seconds.", ko: "코어 스테이지도 발사 1분 30초 전에 같은 전환을 합니다." },
    { t: 56, who: "G", en: "GLS go for core stage to internal power.", ko: "GLS, 코어 스테이지 내부 전원 전환 진행." },
    { t: 63.2, who: "G", en: "The core stage, which houses the three flight computers, is now on battery power.", ko: "비행 컴퓨터 세 대가 든 코어 스테이지도 이제 배터리 전원입니다." },
    { t: 72.6, who: "G", en: "No more hold time available. A hold now means recycling back to T minus 10 minutes.", ko: "이제 대기할 여유가 없습니다. 멈추면 10분 전으로 되돌아가야 합니다." },
    { t: 84.5, who: "G", en: "The count continues. Shortly after liftoff, Mission Control Houston will take control of the rocket.", ko: "카운트는 계속됩니다. 이륙 직후 휴스턴 관제센터가 로켓을 넘겨받습니다." },
    { t: 97, who: "G", en: "T minus 50 seconds and counting.", ko: "발사 50초 전." },
    { t: 101, who: "G", en: "At T minus 33 seconds, the GLS will hand off control to the ALS, the autonomous launch sequencer on board.", ko: "33초 전에 지상 시퀀서(GLS)가 기체의 자동 발사 시퀀서(ALS)에 제어를 넘깁니다." },
    { t: 116.2, who: "G", en: "We are go for ALS. SLS is now counting down to liftoff of Orion on its maiden voyage to the Moon.", ko: "ALS 진행. SLS가 오리온의 첫 달 여정을 향해 스스로 카운트다운합니다." },
    { t: 126.2, who: "G", en: "Launch team can no longer recycle the count. Sound suppression water now flowing.", ko: "이제 카운트를 되돌릴 수 없습니다. 소음 억제용 물이 흐릅니다." },
    { t: 135, who: "G", en: "And here we go. Hydrogen burn-off igniters initiated.", ko: "시작합니다. 수소 연소 점화기 작동." },
  ] },
  "artemis-2": { add: 55.99, cues: [
    { t: 0.1, who: "G", en: "One minute.", ko: "1분 전." },
    { t: 2.2, who: "G", en: "At T minus 33 seconds, control shifts from the ground launch sequencer to the rocket's onboard autonomous launch sequencer.", ko: "33초 전에 제어가 지상 시퀀서에서 기체의 자동 발사 시퀀서로 넘어갑니다." },
    { t: 11.3, who: "G", en: "The rocket will count itself down, but honor any holds that could come from the ground.", ko: "로켓이 스스로 카운트다운하지만, 지상에서 보내는 중단 명령은 따릅니다." },
    { t: 19.3, who: "G", en: "Shortly after liftoff, Houston will take control of the rocket.", ko: "이륙 직후 휴스턴이 로켓을 넘겨받습니다." },
    { t: 27.8, who: "G", en: "GLS, go for ALS.", ko: "GLS, ALS 전환 진행." },
    { t: 29.9, who: "G", en: "The rocket is on its own. Four brave explorers ready to ride the most powerful rocket NASA has ever launched.", ko: "이제 로켓 스스로 셉니다. 네 명의 탐험가가 NASA 역사상 가장 강력한 로켓에 오릅니다." },
    { t: 44, who: "G", en: "Sound suppression water is flowing.", ko: "소음 억제용 물이 흐릅니다." },
    { t: 47.5, who: "G", en: "And here we go. Ten, nine, eight, seven… RS-25…", ko: "시작합니다. 10, 9, 8, 7… RS-25 점화…" },
  ] },
  hubble: { add: 108, cues: [
    { t: 0.1, who: "G", en: "T minus five minutes and counting.", ko: "발사 5분 전." },
    { t: 3.1, who: "G", en: "And we have a go for APU start.", ko: "보조 동력 장치(APU) 시동 진행." },
    { t: 16.5, who: "G", en: "Final purge sequence of the main engines is in work.", ko: "주 엔진 마지막 퍼지 진행 중." },
    { t: 19.8, who: "G", en: "Transferring to internal power, switching off the orbiter's ground power supply.", ko: "내부 전원으로 전환, 궤도선 지상 전원을 끊습니다." },
    { t: 36.1, who: "G", en: "Discovery is now being powered by the onboard fuel cells.", ko: "디스커버리는 이제 기체 연료전지로 전력을 얻습니다." },
    { t: 42.8, who: "G", en: "Standing by for retraction of the gaseous oxygen vent hood.", ko: "기체 산소 배출 후드 철수를 기다립니다." },
    { t: 51.7, who: "G", en: "Gimbaling of the main engines is complete. The aero surfaces are positioned for launch.", ko: "주 엔진 짐벌 점검 완료. 조종면도 발사 위치에 맞췄습니다." },
    { t: 62.7, who: "G", en: "External tank now reported at flight pressure.", ko: "외부 연료 탱크 비행 압력 도달." },
    { t: 77.6, who: "G", en: "Standing by for a go for auto sequence start.", ko: "자동 시퀀스 시작 승인을 기다립니다." },
    { t: 91.6, who: "G", en: "We are go for auto sequence start.", ko: "자동 시퀀스 시작." },
    { t: 97, who: "G", en: "Booster hydraulic power units have started.", ko: "부스터 유압 동력 장치 작동." },
    { t: 102.7, who: "G", en: "Sound suppression water system has started.", ko: "소음 억제 살수 장치 작동." },
  ] },
  "new-horizons-pluto": { add: 47, cues: [
    { t: 0.2, who: "G", en: "T minus one minute and counting. T minus 55 seconds.", ko: "발사 1분 전. 55초 전." },
    { t: 7.7, who: "G", en: "Third stage is go. T minus 45 seconds… 40 seconds.", ko: "3단 준비 완료. 45초 전… 40초 전." },
    { t: 22.5, who: "G", en: "T minus 29 seconds.", ko: "29초 전." },
    { t: 33.7, who: "G", en: "25 seconds. Status check: go, Atlas.", ko: "25초 전. 상태 점검: 아틀라스 진행." },
    { t: 40.7, who: "G", en: "T minus 18.", ko: "18초 전." },
  ] },
  perseverance: { add: 52, cues: [
    { t: 0.4, who: "G", en: "L minus seven minutes. Status check to proceed with terminal count.", ko: "발사 7분 전. 최종 카운트 진행 여부를 점검합니다." },
    { t: 4.4, who: "G", en: "Atlas propulsion: go. Hydraulics: go. Pneumatics: go.", ko: "아틀라스 추진계 진행. 유압계 진행. 공압계 진행." },
    { t: 12.4, who: "G", en: "Water: go.", ko: "급수계 진행." },
  ] },
};
for (const [id, chapters] of Object.entries(RADIO_CLIPS)) {
  RECORDINGS[id] = { ...RECORDINGS[id], ...Object.fromEntries(Object.entries(chapters).map(([chapter, clip]) => [chapter, clip.cues])) };
}
// 새로 받은 발사 녹음은 예전 녹음보다 먼저 쓴다
Object.assign(LAUNCH_CLIPS, RADIO_LAUNCHES);
for (const [id, clip] of Object.entries(ARCHIVE_LAUNCH_CLIPS)) if (!LAUNCH_CLIPS[id]) LAUNCH_CLIPS[id] = clip;
for (const [id, extra] of Object.entries(PRE_LAUNCH)) {
  const clip = LAUNCH_CLIPS[id];
  if (!clip) continue;
  clip.lead += extra.add;
  clip.cues = [...extra.cues, ...clip.cues.map(c => ({ ...c, t: c.t + extra.add }))];
}
// 첫 챕터가 발사인 임무의 발사 녹음(챕터 녹음을 이륙 시각에 맞춰 재생): [챕터 id, 녹음 안의 이륙 시점(초)]
const CHAPTER_LIFTOFF = {};
function launchClip(missionId) {
  if (LAUNCH_CLIPS[missionId]) return { ...LAUNCH_CLIPS[missionId], file: "liftoff" };
  const c = CHAPTER_LIFTOFF[missionId];
  const cues = c && RECORDINGS[missionId]?.[c[0]];
  return cues ? { lead: c[1], cues, file: c[0] } : null;
}
export function hasLaunchRecording(missionId) {
  const r = RECORDINGS[missionId];
  return !!(LAUNCH_CLIPS[missionId] || (r && (r.launch || r.ascent)));
}
// 이 챕터에서 합성한 교신음이 나오는지(화면에 "연출된 교신음"이라고 알린다). 발사 챕터에서는 카운트다운이 나올 때만
export function hasInventedRadio(mission, chapter, liftoffJd) {
  if (!chapter || NO_RADIO.has(mission.id) || RECORDINGS[mission.id]?.[chapter.id] || archiveRadio[mission.id]?.chapter === chapter.id) return false;
  if (chapter.engine !== "launch" || !["pad", "ascent"].includes(chapter.view)) return true;
  return !hasLaunchRecording(mission.id) && liftoffJd >= chapter.startJd - 10 / 86400 && liftoffJd <= chapter.endJd + 12 / 86400;
}
export function launchLead(missionId) {
  return launchClip(missionId)?.lead ?? null;
}

// 하늘 멀리서 되울리는 소리: 점점 잦아들고 뒤로 갈수록 먹먹해지는 잡음(4.5초)
let echoBuffer = null;
function echoTail() {
  if (echoBuffer) return echoBuffer;
  const length = Math.ceil(ctx.sampleRate * 4.5);
  echoBuffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = echoBuffer.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      smooth += (Math.random() * 2 - 1 - smooth) * (0.5 - 0.42 * t);
      data[i] = smooth * Math.min(1, t * 60) * (1 - t) ** 3;
    }
  }
  return echoBuffer;
}

export function createStageAudio(mission) {
  unlockSound();
  let engine = null;
  function ensureEngine() {
    if (engine || !soundReady()) return engine;
    // 녹음 → 저역 통과 필터(멀거나 약할수록 먹먹하게) → 음량
    const tone_ = ctx.createBiquadFilter();
    tone_.type = "lowpass"; tone_.frequency.value = 2000; tone_.Q.value = 0.5;
    const gain = ctx.createGain(); gain.gain.value = 0;
    tone_.connect(gain).connect(bus.ambience);
    const key = clipFor(mission);
    const clip = ENGINE_CLIPS[key];
    let loop = null;
    let stopped = false;
    loadClip(key).then(buffer => { if (!stopped) loop = createGrainLoop(buffer, clip, tone_); }).catch(() => {});
    engine = { gain, filter: tone_, boost: clip.gain ?? 1, stop() { stopped = true; loop?.stop(); gain.disconnect(); } };
    return engine;
  }

  const archive = archiveRadio[mission.id];
  const recorded = archive ? { ...RECORDINGS[mission.id], [archive.chapter]: archive.cues } : RECORDINGS[mission.id] ?? {};
  // 퀸다 톤은 NASA 교신에만 붙인다. 출처를 따로 단 녹음은 원음만 들려준다
  const plain = chapterId => archive?.chapter === chapterId || !!RADIO_CLIPS[mission.id]?.[chapterId];
  let countdownTimers = [];
  let launchVoice = null;
  let blastSound = null;
  let activeCountdownCue = null;
  let syntheticVoice = null;
  let syntheticIsChapter = false;
  const invented = inventedPlan(mission);
  const cancelCountdown = () => {
    countdownTimers.forEach(clearTimeout);
    countdownTimers = [];
    if (!syntheticIsChapter) stopSynthetic();
  };
  let voiceTimer = 0;
  let voice = null;
  // 퀸다 톤: NASA가 공개한 실제 녹음(578628main_hskquindar)에서 잘라 낸 시작·끝 톤
  function quindar(start) {
    if (dead || !soundReady()) return;
    const q = track(new Audio(assetUrl(`/audio/chronicle/quindar_${start ? "in" : "out"}.mp3`)));
    q.volume = 0.55;
    q.play().catch(() => tone(start ? 2525 : 2475, 0.25, { type: "sine", gain: 0.06, out: bus.effects }));
  }
  // 이 무대가 만든 모든 녹음 재생기. 나갈 때 한꺼번에 페이드아웃한다
  const media = new Set();
  let dead = false;
  // 관제 음성이 나오는 동안은 배경음악을 35%로 낮춰 음성이 묻히지 않게 한다
  const speaking = new Set();
  const syncDuck = () => duckMusic(speaking.size ? 0.35 : 1, speaking.size ? 0.4 : 1.2);
  function track(audio) {
    media.add(audio);
    audio.addEventListener("playing", () => { speaking.add(audio); syncDuck(); });
    for (const type of ["pause", "ended", "error"]) audio.addEventListener(type, () => { if (speaking.delete(audio)) syncDuck(); });
    audio.addEventListener("ended", () => media.delete(audio));
    if (dead) { audio.muted = true; queueMicrotask(() => audio.pause()); }
    return audio;
  }
  function stopSynthetic() {
    if (!syntheticVoice) return;
    syntheticVoice.pause();
    media.delete(syntheticVoice);
    syntheticVoice = null;
  }

  function playSynthetic(file, volume, offset = 0, chapter = false) {
    stopSynthetic();
    const withQuindar = chapter && inventedQuindar(mission, file);
    if (withQuindar) quindar(true);
    const audio = track(new Audio(assetUrl(`/audio/chronicle/invented/${file}.mp3`)));
    audio.volume = volume;
    if (offset > 0) audio.currentTime = offset;
    syntheticVoice = audio;
    syntheticIsChapter = chapter;
    const finished = () => {
      media.delete(audio);
      if (syntheticVoice === audio) syntheticVoice = null;
    };
    audio.addEventListener("ended", () => { finished(); if (withQuindar) quindar(false); });
    audio.play().catch(finished);
  }
  let voiceSrc = null; // 지금 챕터의 녹음 정보(끝난 뒤에도 되감기용으로 남긴다)
  function startVoice(offset, withTone) {
    const { chapterId, cues, onCue } = voiceSrc;
    const src = voiceSrc;
    const withQuindar = !plain(chapterId);
    if (withTone && withQuindar) quindar(true);
    const audio = track(new Audio(assetUrl(`/audio/chronicle/${mission.id}/${chapterId}.mp3`)));
    audio.volume = 1;
    if (offset > 0) audio.currentTime = offset;
    audio.addEventListener("loadedmetadata", () => { src.length = audio.duration; if (offset >= audio.duration) end(); });
    let shown = -1;
    const end = () => { if (voice !== audio) return; clearInterval(voiceTimer); voice = null; onCue(null); if (withQuindar) quindar(false); };
    audio.addEventListener("ended", end);
    voice = audio;
    // 자막 큐의 표시 구간: 다음 큐까지, 다만 글자 수에 맞춘 시간(3~8초, d로 지정 가능)이 지나면 지운다
    const ends = cues.map((c, k) => Math.min(cues[k + 1]?.t ?? Infinity, c.t + (c.d ?? Math.min(8, Math.max(3, (c.en || c.ko || "").length * 0.09)))));
    clearInterval(voiceTimer);
    voiceTimer = setInterval(() => {
      const now = audio.currentTime;
      const i = cues.findIndex((c, k) => now >= c.t && now < ends[k]);
      if (i !== shown) { shown = i; onCue(cues[i] ?? null); }
    }, 100);
    audio.play().catch(() => { if (voice !== audio) return; voice = null; clearInterval(voiceTimer); if (withTone && withQuindar) setTimeout(() => quindar(false), 900); });
  }
  function stopVoice() {
    if (!voice) return;
    voice.pause();
    voice = null;
    clearInterval(voiceTimer);
  }

  return {
    // level 0~1: 엔진이 켜져 있고 카메라가 가까울수록 크게
    // air 0~1: 기체 주변 공기 비율. 진공에서는 공기로 퍼지는 굉음 대신
    // 기체 구조를 타고 전해지는 낮은 진동음(약 30% 음량, 200Hz 아래)만 남긴다
    setEngine(level, air = 1) {
      if (dead) return;
      const e = ensureEngine();
      if (!e) return;
      const now = ctx.currentTime;
      const l = Math.min(1, Math.max(0, level));
      const a = Math.min(1, Math.max(0, air));
      e.gain.gain.setTargetAtTime(l * 0.9 * e.boost * (0.3 + 0.7 * a), now, 0.15);
      // 가까이서 세게 탈 때는 크래클까지 또렷하게, 약해지거나 공기가 옅어지면 낮은 울림만 남는다
      e.filter.frequency.setTargetAtTime(180 + a * (170 + l * l * 5000), now, 0.25);
    },
    // 챕터가 바뀔 때: 그 챕터의 교신 녹음이 있으면 퀸다 톤과 함께 재생하고, 자막 큐를 onCue로 알린다(null = 지움)
    // 발사 순간 녹음: secondsToLiftoff초 뒤가 이륙. 녹음 안의 이륙 시점(lead)과 맞춘다. 챕터가 바뀌어도 끊지 않는다
    liftoff(secondsToLiftoff, onCue = () => {}) {
      if (dead) return;
      const clip = launchClip(mission.id);
      if (!clip || !soundReady()) return;
      launchVoice?.pause();
      // 녹음이 끝난 뒤의 시각으로 건너뛰었으면 틀지 않는다
      if (clip.length && clip.lead - secondsToLiftoff >= clip.length) { launchVoice = null; if (!voice) onCue(null); return; }
      const audio = track(new Audio(assetUrl(`/audio/chronicle/${mission.id}/${clip.file}.mp3`)));
      audio.volume = 1;
      audio.currentTime = Math.max(0, clip.lead - secondsToLiftoff);
      launchVoice = audio;
      const cues = clip.cues;
      // o: 다른 목소리와 겹치는 자막. 다음 자막이 나와도 지우지 않고 위로 쌓는다
      const ends = cues.map((c, k) => {
        const own = c.t + (c.d ?? Math.min(8, Math.max(3, (c.en || c.ko || "").length * 0.09)));
        return c.o || cues[k + 1]?.o ? own : Math.min(cues[k + 1]?.t ?? Infinity, own);
      });
      let shown = "";
      const timer = setInterval(() => {
        if (launchVoice !== audio) { clearInterval(timer); return; }
        const now = audio.currentTime;
        const active = cues.filter((c, k) => now >= c.t && now < ends[k]);
        const key = active.map(c => c.t).join();
        if (key === shown) return;
        shown = key;
        onCue(active.length ? { ...active.at(-1), stack: active.slice(0, -1) } : null);
      }, 100);
      audio.addEventListener("ended", () => { if (launchVoice === audio) { launchVoice = null; onCue(null); } });
      audio.play().catch(() => { if (launchVoice === audio) launchVoice = null; });
    },
    // 지금 흐르는 실제 녹음의 자리: 발사 녹음은 이륙 뒤의 초, 챕터 녹음은 챕터 시작 뒤의 초. 멈췄거나 아직 소리가 나지 않으면 null
    launchSeconds() {
      const a = launchVoice;
      return a && !a.paused && !a.ended && a.readyState > 2 && a.currentTime > 0 ? a.currentTime - launchClip(mission.id).lead : null;
    },
    voiceSeconds(chapterId) {
      return voice && voiceSrc?.chapterId === chapterId && !voice.paused && !voice.ended && voice.readyState > 2 && voice.currentTime > 0 ? voice.currentTime : null;
    },
    // offset: 챕터 녹음을 몇 초 지점부터 틀지(건너뛰기로 챕터 중간에 들어왔을 때)
    chapter(chapterId, playing, onCue = () => {}, offset = 0) {
      if (dead) return;
      // 이륙 시각에 맞춰 이미 재생 중인 발사 녹음은 챕터가 바뀌어도 그대로 둔다
      if (launchVoice && CHAPTER_LIFTOFF[mission.id]?.[0] === chapterId) return;
      stopVoice();
      const cues = recorded[chapterId];
      // 새 챕터에 제 녹음이 있으면 짧은 발사 녹음은 멈춘다(두 목소리가 겹치지 않게)
      if (cues && playing && launchVoice && launchClip(mission.id)?.length) { launchVoice.pause(); launchVoice = null; }
      // 발사 녹음이 이어지는 동안에는 챕터가 바뀌어도 그 자막을 지우지 않는다(챕터 고유 녹음이 있을 때만 바꾼다)
      if (!launchVoice || cues) onCue(null);
      voiceSrc = null;
      if (!playing || !chapterId || NO_RADIO.has(mission.id)) { stopSynthetic(); return; }
      if (!cues) {
        // Launch scenes have their own countdown tied to mission time.
        const chapter = mission.stage?.chapters?.find(item => item.id === chapterId);
        if (chapter?.engine === "launch" && (chapter.view === "pad" || chapter.view === "ascent")) { if (syntheticIsChapter) stopSynthetic(); return; }
        stopSynthetic();
        if (launchVoice || offset > 0.5) return;
        // 녹음이 없는 챕터: 합성한 가상 언어 교신(자막 없음)
        const file = invented.get(chapterId);
        if (file) playSynthetic(file, 0.9, 0, true);
        return;
      }
      stopSynthetic();
      voiceSrc = { chapterId, cues, onCue, length: Infinity };
      startVoice(Math.max(0, offset), offset <= 0.5);
    },
    // 유튜브식 건너뛰기: 재생 중(또는 방금 끝난) 챕터 교신을 delta초 앞뒤로 옮긴다. 자막도 그 지점 것으로 바뀐다
    seekVoice(delta) {
      if (dead) return;
      if (!voiceSrc) return;
      const base = voice ? voice.currentTime : voiceSrc.length;
      if (!Number.isFinite(base)) return;
      const t = Math.max(0, base + delta);
      if (t >= voiceSrc.length - 0.05) { if (voice) { stopVoice(); voiceSrc.onCue(null); if (!plain(voiceSrc.chapterId)) quindar(false); } return; }
      if (voice) { voice.currentTime = t; return; }
      startVoice(t, false);
    },
    // 분리 소리(KSP 디커플러 스타일): 음정 있는 울림 없이 짧고 단단한 "퍽–텅" 한 번.
    //  ① 날카로운 폭발 클릭(수 ms) ② 펀치감 있는 저역 쿵(피치가 빠르게 떨어짐, 0.2~0.35초)
    //  ③ 둔탁한 구조물 충격(중역 잡음 덩어리, 음정 없음) ④ 짧은 "푸슉" 가스 꼬리
    //  kind: stage(가장 묵직) · booster(조금 가볍고 꼬리가 김) · fairing(높고 가벼움) · payload(작은 "착")
    separation(level = 1, kind = "stage") {
      if (!soundReady()) return;
      const P = {
        stage:   { gain: 1.0,  click: 1.0, kick: [150, 45, 0.32, 1.0],  body: [700, 0.75, 0.09],  puff: [0.45, 0.22, 2600] },
        booster: { gain: 0.9,  click: 0.9, kick: [170, 55, 0.26, 0.85], body: [850, 0.6, 0.08],   puff: [0.7, 0.28, 3200] },
        fairing: { gain: 0.8,  click: 1.0, kick: [220, 80, 0.18, 0.5],  body: [1400, 0.55, 0.06], puff: [0.55, 0.2, 4200] },
        payload: { gain: 0.55, click: 0.7, kick: [260, 120, 0.12, 0.3], body: [1800, 0.4, 0.04],  puff: [0.25, 0.06, 3000] },
      }[kind];
      if (!P) return;
      const t = ctx.currentTime + 0.01;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 5;
      comp.attack.value = 0.001; comp.release.value = 0.15;
      const out = ctx.createGain();
      out.gain.value = 1.5 * P.gain * Math.min(1, Math.max(0, level));
      out.connect(comp).connect(bus.effects);
      const noise = seconds => {
        const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        return src;
      };
      const env = (node, peak, attack, decay, at = t) => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(peak, at + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
        node.connect(g).connect(out);
      };
      // ① 폭발 클릭
      const click = noise(0.03);
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 2000;
      click.connect(hp); env(hp, P.click, 0.0005, 0.02);
      click.start(t);
      // ② 저역 쿵: 높게 시작해 순식간에 떨어지는 킥
      {
        const [f0, f1, decay, peak] = P.kick;
        const o = ctx.createOscillator(); o.type = "sine";
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + decay * 0.4);
        env(o, peak, 0.002, decay);
        o.start(t); o.stop(t + decay + 0.05);
      }
      // ③ 구조물 충격: 대역 잡음 덩어리(음정이 없어 종소리처럼 들리지 않는다)
      {
        const [hz, peak, decay] = P.body;
        const thud = noise(decay + 0.05);
        const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = hz; bp.Q.value = 1.2;
        thud.connect(bp); env(bp, peak, 0.001, decay, t + 0.004);
        thud.start(t + 0.004);
      }
      // ④ 가스 꼬리: 짧게 "푸슉"
      {
        const [len, peak, hz] = P.puff;
        const at = t + 0.03;
        const puff = noise(len + 0.05);
        const lp = ctx.createBiquadFilter(); lp.type = "lowpass";
        lp.frequency.setValueAtTime(hz, at);
        lp.frequency.exponentialRampToValueAtTime(400, at + len);
        puff.connect(lp); env(lp, peak, 0.015, len, at);
        puff.start(at);
      }
      setTimeout(() => { out.disconnect(); comp.disconnect(); }, 1500);
    },
    // 사고 순간의 폭발음. 배속과 상관없이 제 속도로 울리고, 효과음 음량을 따른다
    // far: 멀리서 들리는 폭발. 고음을 깎고 음량을 낮춘 뒤 긴 울림(리버브)을 섞는다
    blast(file, far = false) {
      if (dead || !soundReady()) return;
      this.hushBlast();
      const audio = track(new Audio(assetUrl(`/audio/chronicle/${mission.id}/${file}.mp3`)));
      const source = ctx.createMediaElementSource(audio);
      if (far) {
        const dull = ctx.createBiquadFilter(); dull.type = "lowpass"; dull.frequency.value = 700; dull.Q.value = 0.4;
        const dry = ctx.createGain(); dry.gain.value = 0.16;
        const wet = ctx.createGain(); wet.gain.value = 0.5;
        const echo = ctx.createConvolver(); echo.buffer = echoTail();
        source.connect(dull);
        dull.connect(dry).connect(bus.effects);
        dull.connect(echo).connect(wet).connect(bus.effects);
        audio.addEventListener("ended", () => setTimeout(() => { dry.disconnect(); wet.disconnect(); }, 5000));
      } else source.connect(bus.effects);
      blastSound = audio;
      audio.addEventListener("ended", () => { if (blastSound === audio) blastSound = null; });
      audio.play().catch(() => { if (blastSound === audio) blastSound = null; });
    },
    // 다른 시각으로 건너뛰면 울리던 폭발음을 끊는다
    hushBlast() {
      if (!blastSound) return;
      blastSound.pause();
      media.delete(blastSound);
      blastSound = null;
    },
    // 카운트다운 교신(실제 녹음이 없는 발사): 발사 secondsToLiftoff초 전에 부른다. 1배속 재생 기준.
    // force: 방문선 발사처럼 임무 녹음과 상관없는 발사는 합성 카운트다운을 쓴다
    // year: 발사한 해(무전 음질을 고른다)
    countdown(secondsToLiftoff, onCue = () => {}, lang = "en", force = false, year = 2000) {
      if (dead) return;
      if (!soundReady() || voice) return;
      cancelCountdown();
      if ((!force && (hasLaunchRecording(mission.id) || NO_RADIO.has(mission.id))) || launchVoice) return;
      // 교신음은 한 파일로 이어 틀고, 자막만 시각에 맞춰 바꾼다
      const position = COUNTDOWN_LEAD - secondsToLiftoff;
      if (position < COUNTDOWN_LENGTH) countdownTimers.push(setTimeout(() => {
        if (!voice && !launchVoice) playSynthetic(inventedCountdown(lang, year), 1, Math.max(0, position));
      }, Math.max(0, -position) * 1000));
      countdownScript(lang).forEach(cue => {
        const at = secondsToLiftoff + cue.t;
        const offset = Math.max(0, -at);
        const duration = (cue.d ?? cue.talk + 0.8) - offset;
        if (cue.talk - offset < 0.4) return;
        countdownTimers.push(setTimeout(() => {
          if (voice || launchVoice) return;
          activeCountdownCue = cue;
          onCue(cue);
          countdownTimers.push(setTimeout(() => {
            if (activeCountdownCue === cue) onCue(null);
          }, Math.max(1, duration) * 1000));
        }, Math.max(0, at) * 1000));
      });
    },
    cancelCountdown() { cancelCountdown(); launchVoice?.pause(); launchVoice = null; },
    pause(paused) {
      if (paused) { cancelCountdown(); stopSynthetic(); launchVoice?.pause(); launchVoice = null; }
      if (voice) paused ? voice.pause() : voice.play().catch(() => {});
      if (blastSound) paused ? blastSound.pause() : blastSound.play().catch(() => {});
      if (paused) this.setEngine(0);
    },
    // 3D 재현을 나가는 순간: 교신·엔진·효과음을 fade초 동안 줄이고 멈춘다. 이후 새 소리는 내지 않는다
    fadeOut(fade = 0.6) {
      if (dead) return;
      dead = true;
      speaking.clear();
      duckMusic(1, 1.2);
      cancelCountdown();
      clearInterval(voiceTimer);
      voice = null; launchVoice = null; voiceSrc = null; blastSound = null;
      const items = [...media].map(a => ({ a, v: a.volume }));
      const t0 = performance.now();
      const step = () => {
        const k = Math.max(0, 1 - (performance.now() - t0) / (fade * 1000));
        for (const { a, v } of items) a.volume = v * k;
        if (k > 0) requestAnimationFrame(step);
        else { for (const { a } of items) a.pause(); media.clear(); }
      };
      step();
      // requestAnimationFrame이 멈춘 탭에서도 끝나도록
      setTimeout(() => { for (const { a } of items) a.pause(); }, fade * 1000 + 100);
      const e = engine;
      engine = null;
      if (e) {
        e.gain.gain.cancelScheduledValues(ctx.currentTime);
        e.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
        setTimeout(() => e.stop(), fade * 1000 + 200);
      }
    },
    dispose() { this.fadeOut(); },
  };
}

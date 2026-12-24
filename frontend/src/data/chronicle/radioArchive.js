// Official mission recordings. Their distribution terms are recorded in
// public/audio/chronicle/LICENSE.md.
import { RADIO_CLIPS, RADIO_LAUNCHES } from "./radioClips";

export const archiveRadio = {
  "chandrayaan-3": {
    chapter: "landing",
    credit: "ISRO Official",
    source: "https://commons.wikimedia.org/wiki/File:Chandrayaan-3_Mission_Soft-landing_LIVE_Telecast.webm",
    cues: [
      { t: 0.5, d: 4.6, who: "A", en: "Currently only two engines are now being fired.", ko: "현재 엔진 두 기만 점화 중입니다." },
      { t: 5.6, d: 4.8, who: "A", en: "We are nearly at zero velocity, vertical and horizontal.", ko: "수직 속도와 수평 속도가 모두 거의 0입니다." },
      { t: 10.8, d: 3.9, who: "A", en: "We were hovering and now we are approaching the Moon's surface.", ko: "잠시 제자리에서 떠 있었고, 이제 달 표면으로 접근하고 있습니다." },
    ],
  },
  "rosetta-philae": {
    chapter: "philae-link",
    credit: "ESA",
    source: "https://www.esa.int/esatv/Videos/2014/11/Philae_landing_Acquisition_of_signal_from_spacecraft_and_lander",
    cues: [
      { t: 0.15, d: 3, who: "G", en: "We can see the telemetry from the lander on our displays.", ko: "화면에 착륙선의 원격 측정 데이터가 들어오고 있습니다." },
      { t: 3.15, d: 2.1, who: "G", en: "We have an end-to-end link established.", ko: "착륙선에서 지상까지 통신 연결이 확립됐습니다." },
      { t: 5.2, d: 1.7, who: "G", en: "That's exactly what we wanted.", ko: "바로 우리가 기다리던 결과입니다." },
    ],
  },
};

// 이 챕터에서 들리는 녹음의 출처(화면 위 출처 단추). 발사대·상승 챕터에서는 발사 녹음의 출처를 알린다
export function radioSource(id, chapter) {
  if (!chapter) return null;
  if (archiveRadio[id]?.chapter === chapter.id) return archiveRadio[id];
  const launching = chapter.engine === "launch" && !chapter.launchOf && ["pad", "ascent"].includes(chapter.view);
  return RADIO_CLIPS[id]?.[chapter.id] ?? (launching ? RADIO_LAUNCHES[id] : null) ?? null;
}

export function archiveChapters(id, chapters) {
  if (id === "chandrayaan-3") {
    if (chapters.some(c => c.id === "landing-descent")) return chapters;
    return chapters.flatMap(c => c.id === "landing" ? [
      { ...c, id: "landing-descent", title: "비크람 최종 하강", until: "2023-08-23 12:32:08",
        text: "비크람이 최종 하강을 시작합니다. ISRO 관제실이 고도와 속도를 확인합니다." },
      { ...c, start: "2023-08-23 12:32:08" },
    ] : [c]);
  }
  if (id === "rosetta-philae") {
    if (chapters.some(c => c.id === "philae-link")) return chapters;
    return chapters.flatMap(c => c.id === "philae" ? [
      { id: "philae-link", title: "필레 신호 포착", start: "2014-11-12 11:07", window: "35s",
        engine: "deep", view: "window:comet", text: "필레가 혜성으로 내려가는 동안 로제타를 거쳐 원격 측정 데이터가 도착합니다. ESA 관제실이 연결을 확인합니다." },
      { ...c, start: "2014-11-12 15:34" },
    ] : [c]);
  }
  return chapters;
}

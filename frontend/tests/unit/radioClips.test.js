import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { radioSource } from "../../src/data/chronicle/radioArchive";
import { RADIO_CLIPS, RADIO_LAUNCHES } from "../../src/data/chronicle/radioClips";
import { hasLaunchRecording, launchLead } from "../../src/data/chronicle/stageAudio";
import { createChapterClock } from "../../src/utils/missionClock";

const ROOT = resolve(import.meta.dirname, "../../public/audio/chronicle");
const notice = readFileSync(resolve(ROOT, "NOTICE.md"), "utf8");
const byId = new Map(missions.map(m => [m.id, m]));
const clips = [
  ...Object.entries(RADIO_CLIPS).flatMap(([id, chapters]) => Object.entries(chapters).map(([file, clip]) => ({ id, file, clip }))),
  ...Object.entries(RADIO_LAUNCHES).map(([id, clip]) => ({ id, file: "liftoff", clip })),
];
// 모노 96kbps 고정 mp3: 파일 크기에서 길이를 얻는다
const seconds = path => statSync(path).size * 8 / 96000;

describe("허락받은 관제·교신 녹음", () => {
  it.each(clips)("$id/$file: 파일, 자막 시각, 출처가 갖춰져 있다", ({ id, file, clip }) => {
    const path = resolve(ROOT, id, `${file}.mp3`);
    expect(existsSync(path)).toBe(true);
    const length = seconds(path);
    expect(clip.cues.length).toBeGreaterThan(0);
    clip.cues.forEach((cue, i) => {
      expect(cue.t).toBeGreaterThanOrEqual(i ? clip.cues[i - 1].t : 0);
      expect(cue.t).toBeLessThan(length);
      expect(cue.ko.trim()).not.toBe("");
      expect(["G", "S", "A", "X"]).toContain(cue.who);
    });
    expect(clip.credit).toBeTruthy();
    expect(clip.source).toMatch(/^https:\/\//);
    expect(notice).toContain(`- ${id}/${file}: `);
    expect(notice).toContain(clip.source);
    if (file === "liftoff") {
      expect(clip.lead).toBeGreaterThan(0);
      expect(clip.lead).toBeLessThan(length);
    }
  });

  it("챕터 녹음은 실제로 있는 챕터에 붙어 있고 화면에 출처가 나온다", () => {
    for (const [id, chapters] of Object.entries(RADIO_CLIPS)) {
      const list = createChapterClock(byId.get(id).stage.chapters).chapters;
      for (const key of Object.keys(chapters)) {
        const chapter = list.find(c => c.id === key);
        expect(chapter, `${id}/${key}`).toBeTruthy();
        expect(radioSource(id, chapter)).toBe(chapters[key]);
      }
    }
  });

  it("발사 녹음은 이륙 시각에 맞춰 재생된다", () => {
    for (const [id, clip] of Object.entries(RADIO_LAUNCHES)) {
      expect(byId.has(id), id).toBe(true);
      expect(hasLaunchRecording(id)).toBe(true);
      expect(launchLead(id)).toBe(clip.lead);
    }
  });

  it("제미니 8호 발사음은 영화가 아니라 임무 녹음이다", () => {
    expect(RADIO_LAUNCHES["gemini-8"].source).toContain("qhWqmP6e4U4");
    expect(notice).not.toContain("First Man");
  });
});

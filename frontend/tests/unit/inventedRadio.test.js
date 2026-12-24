import { existsSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/history";
import { COUNTDOWN_LEAD, COUNTDOWN_LENGTH, INVENTED_SETS, inventedCountdown, inventedPlan, inventedQuindar, inventedSet } from "../../src/data/chronicle/inventedRadio";
import { hasInventedRadio } from "../../src/data/chronicle/stageAudio";

const dir = resolve(import.meta.dirname, "../../public/audio/chronicle/invented");
const seconds = file => statSync(resolve(dir, `${file}.mp3`)).size / 8000; // 64kbps
const mission = id => missions.find(m => m.id === id);
const countdowns = ["ru", "en", "zh"].flatMap(lang => [1961, 1985, 2020].map(year => inventedCountdown(lang, year)));

describe("가상 언어 교신음", () => {
  it("목록과 파일이 꼭 맞는다", () => {
    const wanted = [...Object.entries(INVENTED_SETS).flatMap(([set, n]) => Array.from({ length: n }, (_, i) => `${set}-${i + 1}`)), ...countdowns];
    expect(readdirSync(dir).map(f => f.replace(".mp3", "")).sort()).toEqual([...wanted].sort());
  });

  it("모든 임무의 챕터에 파일이 있고, 이웃한 챕터는 다른 소리를 쓴다", () => {
    for (const m of missions) {
      const files = [...inventedPlan(m).values()];
      expect(files.length, m.id).toBe(m.stage.chapters.filter(c => !c.skip || c.sweep).length);
      files.forEach((file, i) => {
        expect(existsSync(resolve(dir, `${file}.mp3`)), `${m.id}: ${file}`).toBe(true);
        if (i) expect(file, `${m.id} ${i}`).not.toBe(files[i - 1]);
      });
      expect([...inventedPlan(m).values()]).toEqual(files);
    }
  });

  it("탐사선에는 승무원이 나오지 않고, 시대는 챕터의 연도를 따른다", () => {
    const sets = m => new Set(m.stage.chapters.map(c => inventedSet(m, c)));
    expect([...sets(mission("voyager-1"))].sort()).toEqual(["20-west-room", "90-west-room"]);
    expect([...sets(mission("vostok-1"))]).toEqual(["60-sov-crew"]);
    const hubble = mission("hubble");
    expect(inventedSet(hubble, hubble.stage.chapters.find(c => c.id === "sm1"))).toBe("90-west-crew");
    expect(inventedSet(hubble, hubble.stage.chapters.find(c => c.id === "deep"))).toBe("90-west-room");
  });

  it("퀸다 톤은 NASA의 유인 교신에만 붙는다", () => {
    expect(inventedQuindar(mission("apollo-13"), "60-west-crew-1")).toBe(true);
    expect(inventedQuindar(mission("voyager-1"), "90-west-room-1")).toBe(false);
    expect(inventedQuindar(mission("vostok-1"), "60-sov-crew-1")).toBe(false);
  });

  it("카운트다운 녹음은 이륙 뒤 마지막 자막까지 이어진다", () => {
    for (const file of countdowns) {
      expect(seconds(file), file).toBeGreaterThan(COUNTDOWN_LEAD + 8 + 1);
      expect(Math.abs(seconds(file) - COUNTDOWN_LENGTH), file).toBeLessThan(1.2);
    }
  });

  it("실제 녹음이 있는 챕터에는 연출 표시를 하지 않는다", () => {
    const shown = (id, chapter, liftoff = 0) => hasInventedRadio(mission(id), { startJd: 0, endJd: 1, ...mission(id).stage.chapters.find(c => c.id === chapter) }, liftoff);
    expect(shown("vostok-1", "orbit")).toBe(false);
    expect(shown("apollo-11", "landing")).toBe(false);
    expect(shown("gemini-8", "ascent")).toBe(false);
    expect(shown("voyager-1", mission("voyager-1").stage.chapters.at(-1).id)).toBe(true);
  });
});

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CREDIT_GROUPS, licenseName, parseNotice, photoItems, slideItems } from "../../src/data/credits";
import { musicTracks } from "../../src/data/musicTracks";
import { RADIO_CLIPS } from "../../src/data/chronicle/radioClips";

const publicDir = resolve(import.meta.dirname, "../../public");
const read = path => readFileSync(publicDir + path, "utf8");
const videoId = url => /(?:v=|youtu\.be\/)([\w-]{11})/.exec(url)?.[1];

describe("설정의 크레딧", () => {
  it("묶음과 항목의 이름이 겹치지 않고, 앱에 든 출처 파일은 실제로 있다", () => {
    expect(new Set(CREDIT_GROUPS.map(group => group.id)).size).toBe(CREDIT_GROUPS.length);
    for (const group of CREDIT_GROUPS) {
      expect(new Set(group.items.map(item => item.name)).size, group.title).toBe(group.items.length);
      for (const item of group.items) {
        expect(item.by && item.use, item.name).toBeTruthy();
        if (item.url?.startsWith("/")) expect(existsSync(publicDir + item.url), item.url).toBe(true);
        else if (item.url) expect(item.url).toMatch(/^https:\/\//);
      }
    }
  });

  it("앱에 든 목록은 모두 불러와지고 항목마다 제목이 있다", async () => {
    const find = (group, title) => CREDIT_GROUPS.find(item => item.id === group).lists.find(list => list.title === title).load();
    const loaded = await Promise.all([find("stars", "성운별 좌표·거리·크기 출처"), find("docs", "도감 사진"), find("docs", "도감 글"),
      find("audio", "배경음악"), find("chronicle", "실제 영상")]);
    for (const items of loaded) {
      expect(items.length).toBeGreaterThan(50);
      expect(items.every(item => item.title)).toBe(true);
    }
    expect(loaded[3]).toHaveLength(musicTracks.length);
  });

  it("사진 목록은 빠지는 사진 없이 펼쳐진다", () => {
    const slides = read("/data/chronicle/slides.json");
    expect(slideItems(JSON.parse(slides))).toHaveLength(slides.match(/"src":/g).length);
    const photos = read("/data/chronicle/photos/SOURCE.json");
    expect(photoItems(JSON.parse(photos))).toHaveLength(photos.match(/"file":/g).length);
  });

  it("교신 녹음의 원본이 모두 목록에 있다", () => {
    const listed = new Set(parseNotice(read("/audio/chronicle/NOTICE.md")).map(item => videoId(item.url)));
    const used = Object.values(RADIO_CLIPS).flatMap(clips => Object.values(clips)).map(clip => clip.source);
    expect(used.length).toBeGreaterThan(20);
    for (const source of used) if (videoId(source)) expect(listed.has(videoId(source)), source).toBe(true);
  });

  it("라이선스 주소를 짧은 이름으로 바꾼다", () => {
    expect(licenseName("https://creativecommons.org/licenses/by-sa/3.0/igo/deed.en")).toBe("CC BY-SA 3.0 IGO");
    expect(licenseName("https://creativecommons.org/licenses/by/4.0/")).toBe("CC BY 4.0");
    expect(licenseName("http://creativecommons.org/publicdomain/zero/1.0/deed.en")).toBe("CC0");
    expect(licenseName("Public domain")).toBe("Public domain");
    expect(licenseName(undefined)).toBe("");
  });
});

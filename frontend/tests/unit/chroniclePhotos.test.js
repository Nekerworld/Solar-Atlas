import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { missions } from "../../src/data/chronicle/catalog";
import { MILESTONES } from "../../src/data/chronicle/milestones";

// 타임라인 사진 자료(public/data/chronicle/photos/SOURCE.json) 검사
const DIR = fileURLToPath(new URL("../../public/data/chronicle/photos", import.meta.url));
const entries = Object.entries(JSON.parse(readFileSync(resolve(DIR, "SOURCE.json"), "utf8"))).filter(([key]) => !key.startsWith("_"));
const photos = entries.flatMap(([key, first]) => [first, ...(first.more ?? [])].map((photo, index) => ({ at: `${key}#${index}`, ...photo })));
const repeated = keyOf => {
  const seen = new Map();
  for (const photo of photos) seen.set(keyOf(photo), [...(seen.get(keyOf(photo)) ?? []), photo.at]);
  return [...seen.values()].filter(list => list.length > 1);
};

describe("타임라인 사진", () => {
  it("모든 사진 묶음이 실제 임무나 사건에 이어진다", () => {
    const known = new Set([...missions.map(mission => mission.id), ...MILESTONES.map(item => `ms-${item.date}`)]);
    expect(entries.map(([key]) => key).filter(key => !known.has(key))).toEqual([]);
  });

  it("한 임무에 사진은 10장까지다", () => {
    expect(entries.filter(([, first]) => 1 + (first.more?.length ?? 0) > 10).map(([key]) => key)).toEqual([]);
  });

  it("파일이 모두 있다", () => {
    expect(photos.filter(photo => !existsSync(resolve(DIR, photo.file))).map(photo => photo.at)).toEqual([]);
  });

  it("사진마다 설명, 원본 링크, 크기가 있다", () => {
    expect(photos.filter(photo => !photo.caption || !(photo.commons || photo.source) || !photo.w || !photo.h).map(photo => photo.at)).toEqual([]);
  });

  it("같은 사진을 두 번 쓰지 않는다", () => {
    expect(repeated(photo => createHash("md5").update(readFileSync(resolve(DIR, photo.file))).digest("hex"))).toEqual([]);
    expect(repeated(photo => decodeURIComponent(photo.commons ?? photo.source).replaceAll("_", " "))).toEqual([]);
  });
});

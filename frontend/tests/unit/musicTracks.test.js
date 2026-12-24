import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { musicTracks } from "../../src/data/musicTracks";

const musicDir = fileURLToPath(new URL("../../public/assets/music/", import.meta.url));
const audioFiles = readdirSync(musicDir).filter(name => /\.(mp3|ogg|wav|m4a|flac)$/.test(name));
const allowed = new Set(["Public domain", "CC0 1.0", "CC BY 4.0", "CC BY 3.0", "CC BY-SA 4.0"]);

it("lists every audio file exactly once and nothing else", () => {
  expect(musicTracks.map(track => track.file).sort()).toEqual([...audioFiles].sort());
  expect(new Set(musicTracks.map(track => track.id)).size).toBe(musicTracks.length);
});

it("keeps a redistributable license and a source page for each track", () => {
  for (const track of musicTracks) {
    expect(allowed.has(track.license), track.id).toBe(true);
    expect(track.source, track.id).toMatch(/^https:\/\//);
    expect(track.duration, track.id).toBeGreaterThan(30);
    expect(track.file, track.id).toMatch(/\.mp3$/);
  }
});

it("credits every attribution-licensed track in CREDITS.txt", () => {
  const credits = readFileSync(musicDir + "CREDITS.txt", "utf8");
  for (const track of musicTracks) expect(credits, track.id).toContain(track.source);
});

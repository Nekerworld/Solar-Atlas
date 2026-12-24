import { describe, expect, it } from "vitest";
import { readExif } from "../../src/constellation/exif.js";

// 테스트용 최소 JPEG: SOI + APP1(Exif, 리틀 엔디언 TIFF) + SOS
function jpegWithExif({ time, offset, lat, lon, latRef = "N", lonRef = "E" }) {
  const bytes = [];
  const u16 = v => bytes.push(v & 255, (v >> 8) & 255);
  const u32 = v => bytes.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255);
  const ascii = text => [...text].map(c => c.charCodeAt(0)).concat(0);
  // TIFF 헤더
  bytes.push(0x49, 0x49); u16(42); u32(8);
  const ifd0At = 8, ifd0Count = 2;
  const exifAt = ifd0At + 2 + ifd0Count * 12 + 4;
  const exifTags = [[0x9003, 2, ascii(time)], ...(offset ? [[0x9011, 2, ascii(offset)]] : [])];
  const exifSize = 2 + exifTags.length * 12 + 4;
  const gpsAt = exifAt + exifSize + exifTags.reduce((sum, [, , data]) => sum + (data.length > 4 ? data.length : 0), 0);
  const rational = deg => [Math.floor(deg), 1, Math.floor((deg % 1) * 60), 1, Math.round(((deg * 60) % 1) * 60 * 100), 100];
  const gpsTags = [[1, 2, ascii(latRef)], [2, 5, rational(lat)], [3, 2, ascii(lonRef)], [4, 5, rational(lon)]];
  // IFD0: Exif·GPS 포인터
  u16(ifd0Count);
  u16(0x8769); u16(4); u32(1); u32(exifAt);
  u16(0x8825); u16(4); u32(1); u32(gpsAt);
  u32(0);
  const writeIfd = (tags, base) => {
    let data = base + 2 + tags.length * 12 + 4;
    const tail = [];
    u16(tags.length);
    for (const [tag, type, values] of tags) {
      const n = type === 5 ? values.length / 2 : values.length;
      const size = type === 5 ? n * 8 : n;
      u16(tag); u16(type); u32(n);
      if (size <= 4) { const padded = [...values, 0, 0, 0, 0].slice(0, 4); bytes.push(...padded); }
      else { u32(data); data += size; tail.push([type, values]); }
    }
    u32(0);
    for (const [type, values] of tail) {
      if (type === 5) values.forEach(v => u32(v)); else bytes.push(...values);
    }
  };
  writeIfd(exifTags, exifAt);
  writeIfd(gpsTags, gpsAt);
  const tiff = bytes;
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const out = [0xff, 0xd8, 0xff, 0xe1, ((app1.length + 2) >> 8) & 255, (app1.length + 2) & 255, ...app1, 0xff, 0xda, 0, 2];
  return new Uint8Array(out).buffer;
}

describe("readExif", () => {
  it("촬영 시각(시간대 포함)과 GPS 위치를 읽는다", () => {
    const exif = readExif(jpegWithExif({ time: "2026:08:12 22:30:00", offset: "+09:00", lat: 37.5, lon: 127.25 }));
    expect(exif.takenAt.toISOString()).toBe("2026-08-12T13:30:00.000Z");
    expect(exif.zoneKnown).toBe(true);
    expect(exif.lat).toBeCloseTo(37.5, 3);
    expect(exif.lon).toBeCloseTo(127.25, 3);
  });

  it("남반구·서반구는 음수, 시간대가 없으면 브라우저 시간대로 본다", () => {
    const exif = readExif(jpegWithExif({ time: "2025:01:02 03:04:05", lat: 33.75, lon: 70.5, latRef: "S", lonRef: "W" }));
    expect(exif.zoneKnown).toBe(false);
    expect(exif.takenAt.getHours()).toBe(3);
    expect(exif.lat).toBeCloseTo(-33.75, 3);
    expect(exif.lon).toBeCloseTo(-70.5, 3);
  });

  it("JPEG가 아니거나 EXIF가 없으면 null", () => {
    expect(readExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeNull();
    expect(readExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2]).buffer)).toBeNull();
    expect(readExif(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 4, 1]).buffer)).toBeNull();
  });
});

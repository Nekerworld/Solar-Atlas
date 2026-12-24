// 사진 EXIF에서 촬영 시각과 GPS 위치만 읽는다(JPEG). 업로드 전에 브라우저에서 읽어
// "그날 밤 하늘"을 자동으로 이어 줄지 사용자에게 묻는 데 쓴다. 원본 EXIF는 서버로 가지 않는다:
// 크롭한 사진을 canvas로 다시 그려 보내므로 메타데이터가 모두 빠진다.

const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

function tiffReader(view, start) {
  const order = view.getUint16(start);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const little = order === 0x4949;
  const u16 = at => view.getUint16(start + at, little);
  const u32 = at => view.getUint32(start + at, little);
  const inRange = (at, size) => at >= 0 && start + at + size <= view.byteLength;

  function entries(offset) {
    const tags = new Map();
    if (!inRange(offset, 2)) return tags;
    const count = u16(offset);
    for (let i = 0; i < count && i < 512; i++) {
      const entry = offset + 2 + i * 12;
      if (!inRange(entry, 12)) break;
      const type = u16(entry + 2);
      const n = u32(entry + 4);
      const size = (TYPE_SIZE[type] ?? 0) * n;
      if (!size) continue;
      const at = size <= 4 ? entry + 8 : u32(entry + 8);
      if (!inRange(at, size)) continue;
      tags.set(u16(entry), { type, n, at });
    }
    return tags;
  }
  function value(tag) {
    if (!tag) return null;
    const { type, n, at } = tag;
    if (type === 2) {
      let text = "";
      for (let i = 0; i < n; i++) {
        const code = view.getUint8(start + at + i);
        if (!code) break;
        text += String.fromCharCode(code);
      }
      return text.trim();
    }
    if (type === 5) {
      return Array.from({ length: n }, (_, i) => {
        const den = u32(at + i * 8 + 4);
        return den ? u32(at + i * 8) / den : NaN;
      });
    }
    if (type === 4) return u32(at);
    if (type === 3) return u16(at);
    return null;
  }
  if (u16(2) !== 42) return null;
  return { entries, value, first: u32(4) };
}

function parseTime(text, offset) {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(text ?? "");
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
  if (y < 1900 || mo < 1 || mo > 12) return null;
  const zone = /^([+-])(\d{2}):(\d{2})$/.exec(offset ?? "");
  if (zone) {
    const minutes = (zone[1] === "-" ? -1 : 1) * (Number(zone[2]) * 60 + Number(zone[3]));
    return { date: new Date(Date.UTC(y, mo - 1, d, h, mi, s) - minutes * 60_000), zoneKnown: true };
  }
  // 시간대가 기록되지 않은 카메라가 많다. 이때는 이 브라우저의 시간대로 찍었다고 보고, 사용자가 고칠 수 있게 한다.
  return { date: new Date(y, mo - 1, d, h, mi, s), zoneKnown: false };
}

function degrees(parts, ref) {
  if (!Array.isArray(parts) || parts.length < 3 || parts.some(v => !Number.isFinite(v))) return null;
  const value = parts[0] + parts[1] / 60 + parts[2] / 3600;
  return /[SW]/i.test(ref ?? "") ? -value : value;
}

/** JPEG 바이트(ArrayBuffer)에서 { takenAt, zoneKnown, lat, lon }. EXIF가 없으면 null. */
export function readExif(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let pos = 2;
  while (pos + 4 <= view.byteLength) {
    const marker = view.getUint16(pos);
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break; // 이미지 데이터가 시작되면 더 볼 메타데이터가 없다
    const length = view.getUint16(pos + 2);
    if (marker === 0xffe1 && pos + 10 <= view.byteLength && view.getUint32(pos + 4) === 0x45786966 && view.getUint16(pos + 8) === 0) {
      return fromTiff(view, pos + 10);
    }
    pos += 2 + length;
  }
  return null;
}

function fromTiff(view, start) {
  const tiff = tiffReader(view, start);
  if (!tiff) return null;
  const ifd0 = tiff.entries(tiff.first);
  const exifIfd = ifd0.has(0x8769) ? tiff.entries(tiff.value(ifd0.get(0x8769))) : new Map();
  const gps = ifd0.has(0x8825) ? tiff.entries(tiff.value(ifd0.get(0x8825))) : new Map();
  const time = parseTime(tiff.value(exifIfd.get(0x9003)) ?? tiff.value(ifd0.get(0x0132)), tiff.value(exifIfd.get(0x9011)));
  const lat = degrees(tiff.value(gps.get(2)), tiff.value(gps.get(1)));
  const lon = degrees(tiff.value(gps.get(4)), tiff.value(gps.get(3)));
  const hasPlace = lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
  if (!time && !hasPlace) return null;
  return {
    takenAt: time?.date ?? null,
    zoneKnown: time?.zoneKnown ?? false,
    lat: hasPlace ? lat : null,
    lon: hasPlace ? lon : null,
  };
}

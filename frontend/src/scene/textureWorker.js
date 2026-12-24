// 텍스처 디코딩 워커(textureBitmaps.js): 받아서 줄이고 위아래를 뒤집은 ImageBitmap을 돌려준다.
// 메인 스레드에서 createImageBitmap(뒤집기+축소)을 부르면 8K 한 장에 약 570ms 화면이 멈췄다(Chrome).
// JPEG·PNG 헤더에서 크기를 읽는다(못 읽으면 null). ImageBitmap을 다시 줄이면 메인 스레드에서 동기로 돌아
// (8K 기준 400~700ms) 축소는 반드시 Blob 디코딩 한 번에 끝낸다.
async function imageSize(blob) {
  const bytes = new Uint8Array(await blob.slice(0, 256 * 1024).arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes.length >= 24) return { width: view.getUint32(16), height: view.getUint32(20) };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) { offset++; continue; }
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xff) { offset += marker === 0xff ? 1 : 2; continue; }
    // SOF0~SOF15(DHT·JPG·DAC 제외)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
    }
    offset += 2 + view.getUint16(offset + 2);
  }
  return null;
}

async function decode(url, maxWidth) {
  const blob = await fetch(url).then((response) => {
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    return response.blob();
  });
  const size = await imageSize(blob).catch(() => null);
  const options = { imageOrientation: "flipY" };
  if (size && size.width > maxWidth) {
    Object.assign(options, {
      resizeWidth: maxWidth, resizeHeight: Math.max(1, Math.round(size.height * maxWidth / size.width)), resizeQuality: "high",
    });
  }
  return createImageBitmap(blob, options);
}

self.onmessage = async ({ data: { id, url, maxWidth } }) => {
  try {
    const bitmap = await decode(url, maxWidth);
    self.postMessage({ id, bitmap }, [bitmap]);
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};

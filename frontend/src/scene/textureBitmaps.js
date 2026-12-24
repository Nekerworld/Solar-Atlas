import { ImageLoader } from "three";
import { assetUrl } from "../assetUrl";
import lowTextures from "../data/lowTextures.json";
import { isSuperLowQuality, textureMaxWidth } from "../data/preferences";

// 큰 천체·배경 텍스처(8K)를 워커(textureWorker.js)에서 디코딩하며 maxWidth 이하로 줄이고, 모드를 오가도 다시 디코딩하지 않게 모듈에 보관한다.
// - 원본을 그대로 올리면 첫 프레임이 수백 ms 멈췄다(오디세이: 8k_earth_daymap 약 530ms, stars 약 285ms).
// - 메인 스레드 createImageBitmap(뒤집기+축소)도 Chrome에서는 동기로 막는다(8K 한 장에 2K로 130~210ms, 4K로 약 570ms).
// - 1K 이하 품질(초저사양)은 사전 압축된 1K WebP를 바로 받아 원본 디코딩 피크 RAM을 없애고, LRU 상한을 넘기면 캐시 참조만 해제해 GC가 회수하게 둔다(사용 중인 텍스처 보호를 위해 close() 미호출).
const bitmaps = new Map();

let worker = null;
let nextId = 0;
const requests = new Map();

function decodeInWorker(url, maxWidth) {
  if (!worker) {
    worker = new Worker(new URL("./textureWorker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const request = requests.get(data.id);
      requests.delete(data.id);
      if (data.bitmap) request?.resolve(data.bitmap);
      else request?.reject(new Error(data.error));
    };
    // 워커를 띄우지 못하면 기다리던 요청을 모두 실패로 돌려 ImageLoader로 넘어가게 한다
    worker.onerror = () => {
      for (const request of requests.values()) request.reject(new Error("texture worker failed"));
      requests.clear();
      worker = null;
    };
  }
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    requests.set(id, { resolve, reject });
    worker.postMessage({ id, url: new URL(url, location.href).href, maxWidth });
  });
}

// LRU 캐시에서 밀려난 항목은 참조만 놓는다. ImageBitmap.close()를 호출하면 이미 다른 모드(유니버스 행성·위성 등)의 Texture.image로
// 쓰이는 비트맵이 비워져 다시 업로드할 때 검은 텍스처로 보이므로 닫지 않는다. 텍스처가 해제되면 GC가 회수한다.
function evictBitmapEntry() {}

// 캐시 개수가 상한(super-low 8장 · 기본 40장)을 넘기면 가장 오래 안 쓴 항목부터 내린다.
function enforceBitmapLimit(limit) {
  while (bitmaps.size > limit) {
    const oldestKey = bitmaps.keys().next().value;
    const oldest = bitmaps.get(oldestKey);
    bitmaps.delete(oldestKey);
    evictBitmapEntry(oldest);
  }
}

// 오디세이 등 대용량 모드 종료 시 보관 중이던 텍스처 비트맵을 한꺼번에 비운다.
export function clearTextureBitmapCache() {
  for (const promise of bitmaps.values()) evictBitmapEntry(promise);
  bitmaps.clear();
}

// maxWidth <= 1024일 때 lowTextures.json 매핑을 통해 8K JPG 대신 사전 압축된 1K WebP 경로로 전환한다.
export function resolveTexturePath(path, maxWidth = textureMaxWidth()) {
  if (!path) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (maxWidth <= 1024 && Object.hasOwn(lowTextures, normalized)) {
    return lowTextures[normalized];
  }
  return path;
}

/** 텍스처에 쓸 이미지(가능하면 위아래를 뒤집어 둔 ImageBitmap). 실패하면 null. */
export function textureImage(path, maxWidth = 4096) {
  const sourcePath = resolveTexturePath(path, maxWidth);
  const key = `${sourcePath}|${maxWidth}`;
  if (bitmaps.has(key)) {
    // LRU 순서 갱신: 지웠다가 다시 넣어 Map 끝(가장 최근 사용)으로 옮긴다.
    const existing = bitmaps.get(key);
    bitmaps.delete(key);
    bitmaps.set(key, existing);
    return existing;
  }
  const url = assetUrl(sourcePath);
  const decoded = typeof Worker === "function" && typeof createImageBitmap === "function"
    ? decodeInWorker(url, maxWidth)
    : Promise.reject(new Error("createImageBitmap unavailable"));
  const promise = decoded.catch(() => new ImageLoader().loadAsync(url)).catch(() => {
    bitmaps.delete(key);
    return null;
  });
  bitmaps.set(key, promise);
  enforceBitmapLimit(isSuperLowQuality() ? 8 : 40);
  return promise;
}

/** 빈 텍스처에 이미지가 준비되는 대로 채운다. onReady(texture)는 처음 채운 뒤 한 번 부른다. */
export function fillTexture(texture, path, onReady, maxWidth) {
  return textureImage(path, maxWidth).then((image) => {
    if (!image) return null;
    texture.image = image;
    // ImageBitmap은 디코딩할 때 이미 위아래를 뒤집었다
    texture.flipY = typeof ImageBitmap === "undefined" || !(image instanceof ImageBitmap);
    texture.needsUpdate = true;
    onReady?.(texture);
    return texture;
  });
}

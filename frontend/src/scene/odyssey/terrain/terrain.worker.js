// 지형 패치 생성 워커: 천체마다 높이 함수를 한 번 만들고, 요청받은 패치의 메시 자료를 돌려준다.
import { createHeightField } from "./planetNoise.js";
import { buildPatch } from "./cubeSphere.js";

const fields = new Map();

self.onmessage = ({ data }) => {
  // 오디세이 종료 시 워커가 붙잡고 있는 천체별 높이장(heightmap) 메모리를 즉시 해제한다.
  if (data.type === "dispose") {
    fields.delete(data.key);
    return;
  }
  if (data.type === "body") {
    fields.set(data.key, {
      field: createHeightField(data.body, data.heightmap),
      version: data.version,
      textured: data.textured,
      // 품질별 패치 격자 크기(16/32)와 바위 생성 여부를 천체 단위로 함께 보관한다.
      grid: data.grid,
      rocks: data.rocks,
    });
    return;
  }
  if (data.type === "patch") {
    const entry = fields.get(data.key);
    if (!entry || entry.version !== data.version) return;
    const start = performance.now();
    const patch = buildPatch(entry.field, data.patch, entry.textured, { grid: entry.grid, rocks: entry.rocks });
    patch.buildMs = performance.now() - start;
    const transfer = [patch.position.buffer, patch.normal.buffer, patch.uv.buffer, patch.surface.buffer, patch.color.buffer, patch.index.buffer];
    if (patch.rocks) transfer.push(patch.rocks.buffer);
    self.postMessage({ key: data.key, version: data.version, id: data.id, patch }, transfer);
  }
};

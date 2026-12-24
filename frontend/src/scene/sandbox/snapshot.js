import { kinds, LIMIT, presets } from "../../data/sandbox/presets";
import { normalizedComposition, validThermal } from "./thermal";
import { validStellar } from "./stellar";
import { validCloud } from "./clouds";

export const collisionModes = ["merge", "pass", "bounce", "fragment"];
const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

export function readSnapshot(raw, nested = false) {
  if (![1, 2].includes(raw?.version) || !Array.isArray(raw.bodies) || raw.bodies.length > (raw.version === 1 ? 32 : LIMIT)) {
    throw new Error("지원하는 Sandbox 저장 형식과 천체 수를 확인하세요.");
  }
  const legacy = raw.version === 1;
  const elapsedYears = legacy ? raw.elapsed : raw.elapsedYears;
  const physicsSettings = legacy ? { collision: raw.collision } : raw.physicsSettings;
  const preset = legacy ? raw.preset : raw.scenarioId ?? "empty";
  const ids = new Set();
  for (const body of raw.bodies) {
    if (!Number.isSafeInteger(body?.id) || body.id < 1 || ids.has(body.id) ||
      typeof body.name !== "string" || !body.name.trim() || body.name.length > 40 ||
      !Object.hasOwn(kinds, body.kind) || !/^#[0-9a-f]{6}$/i.test(body.color) ||
      !(Number.isFinite(body.mass) && body.mass > 0) || !(Number.isFinite(body.radius) && body.radius > 0) ||
      !vector(body.position) || !vector(body.velocity) || (body.thermal !== undefined && !validThermal(body.thermal)) ||
      (body.composition !== undefined && !normalizedComposition(body.composition)) ||
      (body.stellar !== undefined && !validStellar(body.stellar)) || (body.cloud !== undefined && !validCloud(body.cloud)) ||
      (body.halo !== undefined && !(Number.isFinite(body.halo) && body.halo > 0 && body.halo <= 50))) {
      throw new Error("저장 파일의 천체 데이터가 올바르지 않습니다.");
    }
    ids.add(body.id);
  }
  const minimumId = Math.max(0, ...ids) + 1;
  const nextBodyId = legacy ? minimumId : raw.nextBodyId;
  const randomSeed = legacy ? 626 : raw.randomSeed;
  if (!Object.hasOwn(presets, preset) || !collisionModes.includes(physicsSettings?.collision) ||
    !["direct", "tree"].includes(physicsSettings.gravity ?? "direct") ||
    (physicsSettings.tidalBreakup !== undefined && typeof physicsSettings.tidalBreakup !== "boolean") ||
    !Number.isFinite(elapsedYears) || elapsedYears < 0 || elapsedYears > 1e12 ||
    !Number.isSafeInteger(nextBodyId) || nextBodyId < minimumId ||
    !Number.isInteger(randomSeed) || randomSeed < 0 || randomSeed > 0xffffffff ||
    (nested && raw.initialState)) throw new Error("저장 파일의 시뮬레이션 설정이 올바르지 않습니다.");
  const { bodies } = structuredClone(raw);
  return { version: 2, bodies, elapsedYears, physicsSettings: structuredClone(physicsSettings), nextBodyId, randomSeed,
    scenarioId: preset, changed: legacy ? raw.changed : raw.changed ?? true,
    ...(raw.initialState ? { initialState: readSnapshot(raw.initialState, true) } : {}) };
}

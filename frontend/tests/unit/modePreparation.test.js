import { expect, it, vi } from "vitest";
import { preloadAtlas } from "../../src/scene/atlasSky";
import { backgroundModes, modeIsReady, modeStatus, prepareMode, prepareStartupModes } from "../../src/data/modePreparation";

vi.mock("../../src/scene/atlasSky", () => ({ preloadAtlas: vi.fn(), onAtlasRelease: vi.fn() }));
vi.mock("../../src/scene/skyBodies", () => ({ ensureSkyBodies: vi.fn() }));
// 단계 사이에 화면을 한 번 그리게 기다린다(requestAnimationFrame) → Node에는 없으니 타이머로 대신한다
vi.stubGlobal("requestAnimationFrame", callback => setTimeout(callback, 0));
vi.mock("../../src/views/SandboxView.vue", () => ({ default: { name: "Sandbox" } }));
vi.mock("../../src/views/GroundView.vue", () => ({ default: { name: "Ground" } }));
vi.mock("../../src/views/GenesisView.vue", () => ({ default: { name: "Genesis" } }));
vi.mock("../../src/views/PlannerView.vue", () => ({ default: { name: "Planner" } }));
vi.mock("../../src/views/OdysseyView.vue", () => ({ default: { name: "Odyssey" } }));
vi.mock("../../src/views/ChronicleView.vue", () => ({ default: { name: "Chronicle" } }));

it("prepares only the requested mode and skips unrequested predecessors", async () => {
  await expect(prepareMode("sandbox")).resolves.toBe(true);
  expect(modeStatus.planner).toBe("idle");
  expect(modeStatus.ground).toBe("idle");
  expect(preloadAtlas).not.toHaveBeenCalled();
  await expect(prepareMode("missing")).resolves.toBe(false);
});

it("allows another mode to finish while the first planetarium initialization is pending", async () => {
  let finishSky;
  vi.mocked(preloadAtlas).mockImplementationOnce(() => new Promise(resolve => { finishSky = resolve; }));
  const pending = prepareMode("ground");
  expect(prepareMode("ground")).toBe(pending);
  expect(modeStatus.ground).toBe("loading");
  await expect(prepareMode("genesis")).resolves.toBe(true);
  expect(modeIsReady("ground")).toBe(false);
  expect(preloadAtlas).toHaveBeenCalledTimes(1);
  finishSky(true);
  await expect(pending).resolves.toBe(true);
  expect(modeIsReady("ground")).toBe(true);
});

it("automatically prepares the remaining modes as one startup batch", async () => {
  await prepareStartupModes();
  expect(backgroundModes.every(modeIsReady)).toBe(true);
});

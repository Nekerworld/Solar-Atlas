import { beforeEach, describe, expect, it, vi } from "vitest";
import { preferences } from "../../src/data/preferences";
import { WARP_HOLD_SECONDS } from "../../src/scene/odyssey/arcadeFlight";
import { NEARBY_SPACE_ID, SOLAR_SYSTEM_ID } from "../../src/data/universeCatalog";
import {
  TUTORIAL_MODE_LABELS,
  TUTORIAL_SCENARIOS,
  TUTORIAL_STORAGE_KEY,
  activeStep,
  completeTutorialAction,
  finishTutorial,
  isTutorialActive,
  isTutorialDone,
  nextTutorialStep,
  odysseyBridge,
  pauseTutorial,
  prevTutorialStep,
  replayModeTutorial,
  resetOdysseyBridge,
  resetTutorials,
  resolveModeTutorialId,
  setTutorialsDisabled,
  startTutorial,
  tutorialState,
  tryStartTutorial,
} from "../../src/data/tutorials";

const auto = { preferMainIfUndone: true };
const space = (interstellarLevel, stellarSystemId = null) => ({ universe: { spaceId: NEARBY_SPACE_ID, interstellarLevel, stellarSystemId } });
const stepsOf = id => TUTORIAL_SCENARIOS[id].steps;
const goTo = (id, stepId) => {
  startTutorial(id, { force: true });
  tutorialState.stepIndex = stepsOf(id).findIndex(step => step.id === stepId);
  expect(activeStep.value.id).toBe(stepId);
};

describe("mode tutorials", () => {
  const backing = new Map();

  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      getItem: key => backing.get(key) ?? null,
      setItem: (key, value) => backing.set(key, String(value)),
    });
    backing.clear();
    resetTutorials();
    resetOdysseyBridge();
  });

  it("registers a guide for every mode and shared panel", () => {
    expect(Object.keys(TUTORIAL_MODE_LABELS).sort()).toEqual([
      "atlas", "chronicle", "codex", "community", "genesis", "ground", "odyssey", "planner", "sandbox", "solar",
    ]);
    const ids = new Set();
    for (const { mode, steps } of Object.values(TUTORIAL_SCENARIOS)) {
      expect(TUTORIAL_MODE_LABELS[mode]).toBeTruthy();
      for (const step of steps) {
        expect(ids.has(step.id), step.id).toBe(false);
        ids.add(step.id);
        expect(step.title && step.body, step.id).toBeTruthy();
        if (step.handoff) expect(TUTORIAL_MODE_LABELS[step.handoff]).toBeTruthy();
      }
    }
  });

  it("resolves the Universe guide by cosmic scale", () => {
    expect(resolveModeTutorialId("solar", { universe: { spaceId: SOLAR_SYSTEM_ID } })).toBe("solar:main");
    expect(resolveModeTutorialId("solar", space("nearby"))).toBe("solar:interstellar");
    expect(resolveModeTutorialId("solar", space("galaxy"))).toBe("solar:interstellar");
    expect(resolveModeTutorialId("solar", space("nearby", "system:trappist-1"))).toBe("solar:stellar");
    expect(resolveModeTutorialId("solar", space("universe"))).toBe("solar:cosmic");
  });

  it("starts each mode with its main guide, then with the one for the current state", () => {
    expect(resolveModeTutorialId("ground", { observerBody: "mars" }, auto)).toBe("ground:main");
    expect(resolveModeTutorialId("ground", { observerBody: "mars" })).toBe("ground:exoSurface");

    expect(resolveModeTutorialId("planner", { plannerTab: "tonight" }, auto)).toBe("planner:main");
    expect(resolveModeTutorialId("planner", { plannerTab: "chat", plannerResultOpen: true }, auto)).toBe("planner:chat");
    expect(resolveModeTutorialId("planner", { plannerTab: "events" }, auto)).toBe("planner:events");
    expect(resolveModeTutorialId("planner", { plannerTab: "plans" }, auto)).toBe("planner:plans");
    expect(resolveModeTutorialId("planner", { plannerTab: "chat", plannerResultOpen: true })).toBe("planner:results");

    odysseyBridge.inSpaceWarpReady = true;
    expect(resolveModeTutorialId("odyssey", {}, auto)).toBe("odyssey:main");
    expect(resolveModeTutorialId("odyssey")).toBe("odyssey:spaceWarp");
    odysseyBridge.approachActive = true;
    expect(resolveModeTutorialId("odyssey")).toBe("odyssey:spaceWarp");
    odysseyBridge.descending = true;
    expect(resolveModeTutorialId("odyssey")).toBe("odyssey:approach");
    odysseyBridge.photoMode = true;
    expect(resolveModeTutorialId("odyssey")).toBe("odyssey:photoMode");
    expect(resolveModeTutorialId("odyssey", { odysseyPhase: "main" })).toBe("odyssey:main");

    expect(resolveModeTutorialId("genesis", { genesisStageOpen: true })).toBe("genesis:stage");
    expect(resolveModeTutorialId("chronicle", { chronicleStageOpen: true })).toBe("chronicle:stage");
    expect(resolveModeTutorialId("community", { communityPostOpen: true })).toBe("community:post");
    expect(resolveModeTutorialId("unknown")).toBe(null);
  });

  it("shows one guide at a time and each only once", () => {
    expect(tryStartTutorial("solar:main")).toBe(true);
    expect(tryStartTutorial("solar:interstellar")).toBe(false);
    finishTutorial();
    expect(tryStartTutorial("solar:main")).toBe(false);
    expect(tryStartTutorial("solar:interstellar")).toBe(true);
  });

  it("marks only the current step's action and leaves moving on to the card", () => {
    goTo("solar:main", "zoom");
    expect(completeTutorialAction("drag-view")).toBe(false);
    expect(completeTutorialAction("universe-zoom")).toBe(true);
    expect(completeTutorialAction("universe-zoom")).toBe(false);
    expect(activeStep.value.id).toBe("zoom");
    expect(tutorialState.actionDone).toBe(true);

    nextTutorialStep();
    expect(activeStep.value.id).toBe("select-body");
    expect(tutorialState.actionDone).toBe(false);
    prevTutorialStep();
    expect(activeStep.value.id).toBe("zoom");
  });

  it("teaches Odyssey from the runway to the sky", () => {
    expect(stepsOf("odyssey:main").map(step => step.id)).toEqual(["odyssey-thrust", "odyssey-boost", "odyssey-takeoff", "odyssey-keys"]);
  });

  it("gives every done title a done body", () => {
    for (const { steps } of Object.values(TUTORIAL_SCENARIOS)) {
      for (const step of steps) if (step.doneTitle) expect(step.done && step.action, step.id).toBeTruthy();
    }
  });

  it("finishes Universe when a mode is chosen on the last step", () => {
    goTo("solar:main", stepsOf("solar:main").at(-1).id);
    expect(completeTutorialAction("universe-mode-switch")).toBe(true);
    expect(isTutorialActive.value).toBe(false);
    expect(JSON.parse(localStorage.getItem(TUTORIAL_STORAGE_KEY)).done["solar:main"]).toBe(true);
  });

  it("replays while automatic guides stay off, and starts over after a reset", () => {
    tryStartTutorial("solar:main");
    setTutorialsDisabled(true);
    expect(isTutorialActive.value).toBe(false);
    expect(tryStartTutorial("solar:main")).toBe(false);

    expect(replayModeTutorial("solar", space("nearby"))).toBe(true);
    expect(tutorialState.activeId).toBe("solar:interstellar");
    expect(tutorialState.disabled).toBe(true);
    finishTutorial();

    resetTutorials();
    expect(tutorialState.disabled).toBe(false);
    expect(isTutorialDone("solar:interstellar")).toBe(false);
  });

  it("resumes a paused guide from its step, and from the first step on replay", () => {
    startTutorial("solar:main");
    nextTutorialStep();
    nextTutorialStep();
    pauseTutorial();
    expect(JSON.parse(localStorage.getItem(TUTORIAL_STORAGE_KEY)).progress["solar:main"]).toBe("zoom");

    // 멈춘 안내가 있으면 성간우주로 축소해 둔 상태에서도 그 안내부터 잇는다
    expect(resolveModeTutorialId("solar", space("nearby"), auto)).toBe("solar:main");
    expect(tryStartTutorial("solar:main")).toBe(true);
    expect(activeStep.value.id).toBe("zoom");

    startTutorial("solar:main", { force: true });
    expect(tutorialState.stepIndex).toBe(0);
    finishTutorial();
    expect(tutorialState.progress["solar:main"]).toBeUndefined();
    expect(resolveModeTutorialId("solar", space("nearby"), auto)).toBe("solar:interstellar");
  });

  it("resumes after a step that was already done, and finishes when it was the last", () => {
    goTo("solar:main", "zoom");
    completeTutorialAction("universe-zoom");
    pauseTutorial();
    expect(tutorialState.progress["solar:main"]).toBe("select-body");

    startTutorial("odyssey:spaceWarp");
    completeTutorialAction("odyssey-warp");
    pauseTutorial();
    expect(isTutorialDone("odyssey:spaceWarp")).toBe(true);
  });

  it("starts from the first step when the saved step no longer exists", () => {
    tutorialState.progress["solar:main"] = "removed-step";
    expect(tryStartTutorial("solar:main")).toBe(true);
    expect(tutorialState.stepIndex).toBe(0);
  });

  it("hands over to the Atlas guide and resumes Universe from the following step", () => {
    goTo("solar:main", "atlas-chat");
    expect(activeStep.value.handoff).toBe("atlas");
    pauseTutorial({ advance: true });
    expect(tryStartTutorial("atlas:main")).toBe(true);
    finishTutorial();
    expect(tryStartTutorial("solar:main")).toBe(true);
    expect(activeStep.value.id).toBe("utilities");
  });

  it("shows the current Odyssey key bindings and warp hold time", () => {
    const boost = stepsOf("odyssey:main").find(step => step.id === "odyssey-boost");
    const [landing] = stepsOf("odyssey:approach");
    expect(stepsOf("odyssey:spaceWarp")[0].body).toContain(`Q 키를 ${WARP_HOLD_SECONDS}초`);
    expect(landing.body).toContain("G 키를 길게");

    const { land } = preferences.bindings;
    const { boostToggle } = preferences;
    try {
      preferences.bindings.land = "KeyJ";
      expect(landing.body).toContain("J 키를 길게");
      preferences.boostToggle = false;
      expect(boost.body).toContain("누르고 있는 동안");
      preferences.boostToggle = true;
      expect(boost.body).toContain("한 번 누르면");
    } finally {
      preferences.bindings.land = land;
      preferences.boostToggle = boostToggle;
    }
  });
});

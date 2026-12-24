import { createPhysics } from "./physics";
import { predictPlacement } from "./prediction";
import { STEP } from "../../data/sandbox/presets";

let physics;
let step;
let revision;
let mode;
let physicsSettings;

self.onmessage = ({ data: message }) => {
  if (message.type === "load") {
    revision = message.revision;
    physics = createPhysics(message.bodies, message);
    step = message.step;
    mode = message.mode;
    physicsSettings = message.physicsSettings;
  }
  if (message.revision !== revision) return;
  const events = [];
  let physicsMs = null;
  let error;
  let prediction;
  const samples = [];
  switch (message.type) {
    case "edit":
      error = physics.edit(message.candidate);
      break;
    case "remove":
      physics.remove(message.id);
      break;
    case "predict":
      prediction = predictPlacement(physics.bodies, message.candidate, message.referenceId, mode, 256, 6,
        { step, physicsSettings, randomSeed: physics.randomSeed, nextBodyId: physics.nextBodyId });
      break;
    case "play":
    case "step":
      const start = performance.now();
      const target = step + message.count;
      while (step < target) {
        const result = message.leap ? physics.leap(mode, target - step) : { events: physics.step(mode), count: 1 };
        if (!result?.events) {
          error = "계산 범위를 벗어나 직전 상태에서 멈췄습니다.";
          break;
        }
        step += result.count;
        for (const event of result.events) events.push({ ...event, step });
        if (step % 32 === 0) {
          samples.push(physics.bodies.map(body => [body.id, body.position.slice()]));
          if (samples.length > 1024) samples.splice(0, 512); // 궤적은 512점까지만 그린다
        }
        // 화면이 끊기지 않게 한 묶음은 정해진 시간까지만 계산하고 돌려준다. 큰 사건은 바로 알려 연출이 늦지 않게 한다
        if ((!message.leap || step % 32 === 0) && message.budget && performance.now() - start > message.budget) break;
        if (message.leap && events.length) break;
      }
      physicsMs = performance.now() - start;
      break;
  }
  if (message.type === "predict") {
    self.postMessage({ revision, request: message.request, type: "predict", prediction });
    return;
  }
  self.postMessage({ revision, request: message.request, type: message.type, step, physicsSettings, elapsedYears: step * STEP,
    bodies: physics.bodies, nextBodyId: physics.nextBodyId, randomSeed: physics.randomSeed, events, samples, physicsMs,
    error, prediction });
};

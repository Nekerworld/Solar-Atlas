import { createPhysics } from "./physics";

export function predictPlacement(bodies, candidate, referenceId, mode, steps = 256, budgetMs = 6, state) {
  const simulation = createPhysics(bodies, state);
  const preview = { ...candidate, position: [...candidate.position], velocity: [...candidate.velocity] };
  const error = simulation.edit(preview);
  if (error) return { error };
  const paths = [[preview.position.slice()], []];
  const reference = simulation.bodies.find(body => body.id === referenceId);
  if (reference) paths[1].push(reference.position.slice());
  const started = performance.now();
  let collision;
  let lastStep = 0;
  for (let step = 1; step <= Math.min(256, steps); step++) {
    const events = simulation.step(mode);
    if (!events) break;
    lastStep = step;
    const event = events.find(item => item.oldIds.includes(preview.id) || item.oldIds.includes(referenceId));
    for (const [index, id] of [preview.id, referenceId].entries()) {
      const body = simulation.bodies.find(item => item.id === id);
      if (body) paths[index].push(body.position.slice());
    }
    if (event) {
      collision = (event.position ?? event.body.position).slice();
      break;
    }
    if (performance.now() - started >= budgetMs) break;
  }
  return { paths, collision, steps: lastStep };
}

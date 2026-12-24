import solarFuture from "../data/genesis/solarFuture.json";

export const { events, visuals, orbits, source, sourceUrl } = solarFuture;
export const duration = events.at(-1).second;

export function sampleTimeline(second) {
  const time = Math.min(duration, Math.max(0, second));
  const next = events.findIndex(event => event.second > time);
  const index = next < 0 ? events.length - 1 : next - 1;
  const event = events[index];
  const endpoint = events[index + 1];
  const fraction = endpoint ? (time - event.second) / (endpoint.second - event.second) : 0;
  return {
    event,
    index,
    gyr: event.gyr + (endpoint ? (endpoint.gyr - event.gyr) * fraction : 0),
    model: Math.abs(time - event.second) < 1e-6 ? event : null,
  };
}

export function sampleVisual(second) {
  const end = visuals.findIndex(frame => frame.second > second);
  const from = end < 0 ? visuals.at(-1) : visuals[Math.max(0, end - 1)];
  const to = visuals[end] ?? from;
  const linear = from === to ? 0 : (second - from.second) / (to.second - from.second);
  const blend = linear * linear * (3 - 2 * linear);
  return { from, to, blend, radius: from.radius + (to.radius - from.radius) * blend };
}

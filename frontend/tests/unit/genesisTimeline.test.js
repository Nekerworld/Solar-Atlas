import { describe, expect, it } from "vitest";
import { duration, events, sampleTimeline, sampleVisual } from "../../src/utils/genesisTimeline";

describe("Genesis timeline", () => {
  it("maps all event timestamps and preserves model values at the original anchors", () => {
    for (const [index, event] of events.entries()) {
      expect(sampleTimeline(event.second)).toEqual({ event, index, gyr: event.gyr, model: event });
    }
    expect(sampleTimeline(-10).gyr).toBe(0);
    expect(sampleTimeline(duration + 10).gyr).toBe(events.at(-1).gyr);
  });

  it("interpolates time without fabricating intermediate physical values", () => {
    expect(sampleTimeline(32.5).gyr).toBeCloseTo(7.382, 6);
    expect(sampleTimeline(32.5).model).toBeNull();
    expect(sampleTimeline(38).model.radius).toBe(202);
  });

  it("samples the same visual state after scrubbing backwards", () => {
    const before = sampleVisual(33);
    expect(sampleVisual(duration).radius).toBeLessThan(before.radius);
    expect(sampleVisual(33)).toEqual(before);
  });
});

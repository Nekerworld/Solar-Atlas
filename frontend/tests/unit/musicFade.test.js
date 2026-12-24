import { expect, it, vi } from "vitest";
import { musicFadeLevel, scheduleMusicFade } from "../../src/utils/musicFade";

function audioParam() {
  return { cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
}

it("schedules the entire fade from the audio clock without per-frame volume updates", () => {
  const gain = audioParam();
  scheduleMusicFade(gain, 12, 1, 60, 1, 0.5, true);
  expect(gain.cancelScheduledValues).toHaveBeenCalledWith(12);
  expect(gain.setValueAtTime).toHaveBeenCalledWith(0.1, 12);
  expect(gain.linearRampToValueAtTime.mock.calls).toEqual([[0.5, 16], [0.5, 66], [0, 71]]);
});

it("holds the level while paused and resumes at the current position and playback rate", () => {
  const gain = audioParam();
  scheduleMusicFade(gain, 20, 57, 60, 2, 1, false);
  expect(gain.setValueAtTime).toHaveBeenLastCalledWith(0.6, 20);
  expect(gain.linearRampToValueAtTime).not.toHaveBeenCalled();
  scheduleMusicFade(gain, 25, 57, 60, 2, 1, true);
  expect(gain.cancelScheduledValues).toHaveBeenLastCalledWith(25);
  expect(gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 26.5);
});

it("joins overlapping fades for a short track at its midpoint", () => {
  const gain = audioParam();
  scheduleMusicFade(gain, 0, 0, 4, 1, 1, true);
  expect(gain.linearRampToValueAtTime.mock.calls).toEqual([[0.4, 2], [0, 4]]);
  expect(musicFadeLevel(4.1, 4)).toBe(0);
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gpuContext, gpuSafeMode, resetGpuContext, watchGpuContext } from "../../src/data/gpuContext";
import { preferences, setQualityPreset, textureMaxWidth } from "../../src/data/preferences";

function fakeRenderer() {
  return { domElement: new EventTarget() };
}
const lose = (r) => r.domElement.dispatchEvent(new Event("webglcontextlost"));
const restore = (r) => r.domElement.dispatchEvent(new Event("webglcontextrestored"));

describe("gpu context loss recovery", () => {
  beforeEach(() => { vi.useFakeTimers(); resetGpuContext(); setQualityPreset("balanced"); });
  afterEach(() => { vi.useRealTimers(); resetGpuContext(); });

  it("lowers quality on loss and clears the overlay once restored", () => {
    const r = fakeRenderer();
    watchGpuContext(r, "유니버스");
    lose(r);
    expect(gpuContext.status).toBe("lost");
    expect(preferences.quality).toBe("low");
    restore(r);
    expect(gpuContext.status).toBe("ok");
    expect(gpuContext.notice).toMatch(/낮음/);
  });

  it("uses session safe mode when already on low", () => {
    setQualityPreset("low");
    const r = fakeRenderer();
    watchGpuContext(r, "오디세이");
    lose(r);
    expect(gpuSafeMode.value).toBe(true);
    expect(textureMaxWidth()).toBe(1024);
    expect(preferences.quality).toBe("low");
  });

  it("asks for a reload when the context never comes back", () => {
    const r = fakeRenderer();
    watchGpuContext(r, "유니버스");
    lose(r);
    vi.advanceTimersByTime(7000);
    expect(gpuContext.status).toBe("failed");
  });

  it("asks for a reload after repeated losses", () => {
    const r = fakeRenderer();
    watchGpuContext(r, "유니버스");
    for (let i = 0; i < 3; i++) { lose(r); restore(r); }
    expect(gpuContext.status).toBe("failed");
  });

  it("stops waiting for a renderer disposed while lost", () => {
    const r = fakeRenderer();
    const unwatch = watchGpuContext(r, "제네시스");
    lose(r);
    unwatch();
    expect(gpuContext.status).toBe("ok");
  });
});

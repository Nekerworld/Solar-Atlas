import { beforeEach, describe, expect, it, vi } from "vitest";
import { reactive, shallowRef } from "vue";

vi.mock("../../src/api/communityApi", () => ({ communityRequest: vi.fn(), communitySession: shallowRef(null) }));
vi.mock("../../src/data/store", () => ({ store: reactive({ userSettings: { showRecords: false } }) }));

import { communityRequest } from "../../src/api/communityApi";
import { store } from "../../src/data/store";
import { recordLayer, recordSummary, refreshRecords, renderRecordBadge } from "../../src/data/communityRecords";

function fakeBadge() {
  const classes = new Set();
  return {
    hidden: false, textContent: "", title: "", attributes: {},
    classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)), contains: name => classes.has(name) },
    setAttribute(name, value) { this.attributes[name] = value; },
  };
}

beforeEach(() => { vi.resetAllMocks(); store.userSettings.showRecords = false; });

describe("기록 표시 레이어", () => {
  it("배지는 장면+감상 수를 보이고, 내 기록이면 표시를 바꾸며, 기록이 없으면 숨는다", () => {
    const badge = fakeBadge();
    renderRecordBadge(badge, "화성", { id: "sol:Mars", scenes: 2, reviews: 1, rating: 4, recorders: 2, mine: true });
    expect([badge.hidden, badge.textContent, badge.classList.contains("mine")]).toEqual([false, "3", true]);
    expect(badge.attributes["aria-label"]).toBe("화성 · 장면 2 · 감상 1 (★4.0) · 2명이 기록 · 내 기록 있음, 천체 허브 열기");
    renderRecordBadge(badge, "화성", undefined);
    expect(badge.hidden).toBe(true);
    expect(recordSummary("목성", { scenes: 0, reviews: 1, rating: null, recorders: 1 })).toBe("목성 · 감상 1 · 1명이 기록");
  });

  it("레이어가 켜져 있을 때만 불러오고, 불러오면 version이 오른다", async () => {
    await refreshRecords();
    expect(communityRequest).not.toHaveBeenCalled();
    communityRequest.mockResolvedValue({ records: [{ id: "sol:Mars", scenes: 1, reviews: 0, rating: null, recorders: 1 }] });
    store.userSettings.showRecords = true;
    const before = recordLayer.version;
    await refreshRecords();
    expect(communityRequest).toHaveBeenCalledWith("objects/records/");
    expect(recordLayer.version).toBeGreaterThan(before);
    expect(recordLayer.byId.get("sol:Mars").scenes).toBe(1);
    communityRequest.mockRejectedValue(new Error("offline"));
    await expect(refreshRecords()).resolves.toBeUndefined(); // 서버가 꺼져 있어도 3D 화면은 멈추지 않는다
  });
});

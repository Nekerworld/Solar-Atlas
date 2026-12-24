import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { communitySubject, keepRecord, keptRecords, planTargets, recordBody, sendRecord, shareDraft } from "../../src/planner/record";
import { clearShare, readShare, stashShare } from "../../src/planner/share";

const storage = () => {
  const rows = new Map();
  return { getItem: key => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value), removeItem: key => rows.delete(key) };
};
beforeEach(() => { vi.stubGlobal("localStorage", storage()); vi.stubGlobal("sessionStorage", storage()); });
afterEach(() => vi.unstubAllGlobals());

const site = { name: "양평 중미산천문대", latitude: 37.5812, longitude: 127.4571 };
const item = (target_id, target_name) => ({ target_id, target_name, site, observation_start: "2026-12-24T11:30:00Z", observation_end: "2026-12-24T12:15:00Z" });
const plan = { id: "p1", record: { results: { saturn: "seen", "con:Orion": "missed" }, note: "고리", recorded_at: "2026-12-24T13:00:00Z" },
  items: [item("saturn", "토성"), item("con:Orion", "오리온자리"), item("saturn", "토성")] };

describe("관측 기록", () => {
  it("서버가 받는 칸만 보낸다", () => {
    expect(recordBody(plan.record)).toEqual({ results: plan.record.results, note: "고리", shot_id: null });
    expect(recordBody(null)).toEqual({ results: {}, note: "", shot_id: null });
  });
  it("같은 대상은 한 번만 묻는다", () => {
    expect(planTargets(plan).map(row => row.target_id)).toEqual(["saturn", "con:Orion"]);
  });
  it("Constellation의 천체 id로 바꾼다", () => {
    expect(["jupiter", "moon", "con:Orion", "met:ursids"].map(communitySubject)).toEqual(["sol:Jupiter", "sol:Moon", "con:Orion", ""]);
  });
});

describe("사진 올리기로 넘기는 정보", () => {
  it("위치를 약 10km로 뭉개고, 못 본 대상은 뺀다", () => {
    const draft = shareDraft(plan);
    expect([draft.lat, draft.lon]).toEqual([37.6, 127.5]);
    expect(JSON.stringify(draft)).not.toContain("37.58");
    expect(draft.targets.map(target => target.name)).toEqual(["토성"]);
  });
  it("결과를 고르지 않았으면 모든 대상에서 고르게 한다", () => {
    expect(shareDraft({ ...plan, record: null }).targets).toHaveLength(2);
  });
  it("넘긴 정보를 읽고 지운다", () => {
    expect(readShare()).toBeNull();
    stashShare(shareDraft(plan));
    expect(readShare().planId).toBe("p1");
    clearShare();
    expect(readShare()).toBeNull();
  });
});

describe("통신이 끊긴 곳에서 남긴 기록", () => {
  it("서버에 저장되면 지우고, 실패하면 남긴다", async () => {
    keepRecord("p1", plan.record, "guest");
    await expect(sendRecord("p1", async () => { throw new Error("연결 끊김"); }, "guest")).rejects.toThrow();
    expect(keptRecords("guest").p1.note).toBe("고리");
    const send = vi.fn(async (id, record) => ({ id, record }));
    await sendRecord("p1", send, "guest");
    expect(send).toHaveBeenCalledWith("p1", recordBody(plan.record), { guest: true });
    expect(keptRecords("guest")).toEqual({});
  });
  it("보내는 사이에 고친 내용은 이어서 보낸다", async () => {
    keepRecord("p1", { note: "처음" }, "user-1");
    const sent = [];
    await sendRecord("p1", async (id, record, { guest }) => {
      sent.push([record.note, guest]);
      if (sent.length === 1) keepRecord("p1", { note: "고침" }, "user-1");
      return { id, record };
    }, "user-1");
    expect(sent).toEqual([["처음", false], ["고침", false]]);
    expect(keptRecords("user-1")).toEqual({});
  });
  it("계정마다 따로 보관한다", () => {
    keepRecord("p1", { note: "비로그인" }, "guest");
    expect(keptRecords("user-1")).toEqual({});
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createChats, groupChats } from "../../src/planner/chats";

const chat = (id, updated_at, extra = {}) => ({ id, title: id, pinned: false, created_at: updated_at, updated_at, ...extra });
const memory = () => {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), data };
};
const turn = (id, at) => ({ id, created_at: at, state: "completed", result: { summary: "답 " + id } });

describe("대화 묶음", () => {
  it("고정한 대화와 날짜별 묶음으로 나누고 빈 묶음은 뺀다", () => {
    const now = new Date(2026, 11, 23, 9).getTime();
    const at = (day, hour = 8) => new Date(2026, 11, day, hour).toISOString();
    const groups = groupChats([chat("오늘것", at(23)), chat("자정", at(23, 0)), chat("어제것", at(22, 23)), chat("지난주", at(17)), chat("오래됨", at(1)), chat("핀", at(1), { pinned: true })], now);
    expect(groups.map(group => [group.label, group.items.map(item => item.id)])).toEqual([
      ["고정됨", ["핀"]], ["오늘", ["오늘것", "자정"]], ["어제", ["어제것"]], ["지난 7일", ["지난주"]], ["이전", ["오래됨"]],
    ]);
  });
});

describe("비로그인 대화", () => {
  let api, storage, chats;
  beforeEach(async () => {
    const saved = new Map();
    api = { batch: vi.fn(async id => { if (!saved.has(id)) throw new Error("없음"); return saved.get(id); }), deleteBatch: vi.fn(async () => null), saved, chats: vi.fn() };
    storage = memory();
    chats = createChats({ api, account: () => "guest", storage });
    await chats.start();
  });
  const say = (id, question, turnId, at) => {
    const job = turn(turnId, at);
    api.saved.set(turnId, job);
    chats.record(id, { question, job, answer: job.result.summary });
  };

  it("두 대화를 번갈아 써도 질문과 조건이 섞이지 않는다", async () => {
    say("가", "목성  보고 싶어", "1", "2026-12-23T09:00:00Z");
    say("나", "토성은 어때", "2", "2026-12-23T09:01:00Z");
    say("가", "내일", "3", "2026-12-23T09:02:00Z");
    await chats.saveConditions("가", { target_id: "jupiter" });
    await chats.saveConditions("나", { target_id: "saturn" });
    expect(chats.state.items.map(item => [item.id, item.title])).toEqual([["가", "목성 보고 싶어"], ["나", "토성은 어때"]]);
    const first = await chats.open("가");
    expect(first.turns.map(row => row.id)).toEqual(["1", "3"]);
    expect(first.questions).toEqual({ 1: "목성  보고 싶어", 3: "내일" });
    expect(first.conditions).toEqual({ target_id: "jupiter" });
    expect((await chats.open("나")).conditions).toEqual({ target_id: "saturn" });
    expect(api.chats).not.toHaveBeenCalled();
  });

  it("새로 고쳐도 이어지고, 질문과 답에서 찾는다", async () => {
    say("가", "목성 보고 싶어", "1", "2026-12-23T09:00:00Z");
    say("나", "토성은 어때", "2", "2026-12-23T09:01:00Z");
    chats.setActive("가");
    const again = createChats({ api, account: () => "guest", storage });
    await again.start();
    expect(again.state.activeId).toBe("가");
    await again.load("답 2");
    expect(again.state.items.map(item => item.id)).toEqual(["나"]);
  });

  it("이름을 바꾸고 고정하고 지운다", async () => {
    say("가", "목성", "1", "2026-12-23T09:00:00Z");
    say("나", "토성", "2", "2026-12-23T09:01:00Z");
    await chats.pin("가", true);
    await chats.rename("가", " 목성  계획 ");
    expect(chats.state.items[0]).toMatchObject({ id: "가", title: "목성 계획", pinned: true });
    await chats.remove("가");
    expect(api.deleteBatch).toHaveBeenCalledWith("1");
    await chats.load("");
    expect(chats.state.items.map(item => item.id)).toEqual(["나"]);
  });

  it("답을 하나도 불러오지 못하면 알리고, 망가진 저장값은 버린다", async () => {
    say("가", "목성", "1", "2026-12-23T09:00:00Z");
    api.saved.clear();
    await expect(chats.open("가")).rejects.toThrow("불러오지 못했어요");
    storage.setItem("atlas.planner.chats:guest", "{깨짐");
    storage.setItem("atlas.planner.active-chat:guest", '["옛 형식"]');
    await chats.start();
    expect(chats.state).toMatchObject({ items: [], activeId: "" });
  });
});

describe("로그인한 계정의 대화", () => {
  const setup = pages => {
    const api = { chats: vi.fn(async ({ offset }) => pages[offset] ?? { items: [], has_more: false }), chat: vi.fn(async id => ({ id, conditions: null, turns: [turn("1", "2026-12-23T09:00:00Z")] })),
      updateChat: vi.fn(async () => ({})), deleteChat: vi.fn(async () => null) };
    const storage = memory();
    return { api, storage, chats: createChats({ api, account: () => "user-1", storage }) };
  };

  it("서버 목록을 이어 받고 질문은 브라우저에 남기지 않는다", async () => {
    const { api, storage, chats } = setup({ 0: { items: [chat("가", "2026-12-23T09:00:00Z")], has_more: true }, 1: { items: [chat("가", "2026-12-23T09:00:00Z"), chat("나", "2026-12-22T09:00:00Z")], has_more: false } });
    await chats.start();
    await chats.more();
    expect(chats.state.items.map(item => item.id)).toEqual(["가", "나"]);
    chats.record("다", { question: "비밀 질문", job: turn("9", "2026-12-23T10:00:00Z") });
    chats.setActive("다");
    expect(chats.state.items[0]).toMatchObject({ id: "다", title: "비밀 질문" });
    expect([...storage.data.values()].join()).not.toContain("비밀 질문");
    await chats.saveConditions("다", { target_id: "moon" });
    expect(api.updateChat).toHaveBeenCalledWith("다", { conditions: { target_id: "moon" } });
    await chats.remove("다");
    expect(api.deleteChat).toHaveBeenCalledWith("다");
  });

  it("늦게 온 검색 결과가 새 결과를 덮지 않는다", async () => {
    const { api, chats } = setup({});
    let slow;
    api.chats.mockImplementationOnce(() => new Promise(resolve => { slow = resolve; }))
      .mockImplementationOnce(async () => ({ items: [chat("새 검색", "2026-12-23T09:00:00Z")], has_more: false }));
    const first = chats.load("토");
    await chats.load("토성");
    slow({ items: [chat("옛 검색", "2026-12-23T09:00:00Z")], has_more: true });
    await first;
    expect(chats.state.items.map(item => item.id)).toEqual(["새 검색"]);
    expect(chats.state).toMatchObject({ query: "토성", hasMore: false, loading: false });
  });
});

import { describe, expect, it } from "vitest";
import { beatCards, cardAt } from "../../src/data/genesis/cards";
import { STORIES } from "../../src/data/genesis/stories";
import { BINARY_SCENARIOS } from "../../src/data/genesis/binaries";

describe("genesis 카드 나누기", () => {
  it("카드가 하나면 장면 진행이 그대로 카드 진행이 된다", () => {
    const cards = beatCards({ viz: "galaxy", vizMode: "size" });
    expect(cards).toHaveLength(1);
    expect(cardAt(cards, 0.4)).toMatchObject({ viz: "galaxy", mode: "size", index: 0 });
    expect(cardAt(cards, 0.4).p).toBeCloseTo(0.4);
  });

  it("카드가 여럿이면 어느 순간에도 하나만 고르고, 카드마다 진행이 0에서 다시 시작한다", () => {
    const cards = beatCards({ cards: [{ viz: "solar", mode: "impact" }, { viz: "solar", mode: "isotope" }] });
    expect(cardAt(cards, 0.1)).toMatchObject({ mode: "impact", index: 0 });
    expect(cardAt(cards, 0.5)).toMatchObject({ mode: "isotope", index: 1 });
    expect(cardAt(cards, 0.5).p).toBeCloseTo(0);
    expect(cardAt(cards, 1).p).toBeCloseTo(1);
  });

  it("나눈 카드의 첫 카드는 비어 있지 않고 저마다 종류가 있다", () => {
    const steps = BINARY_SCENARIOS.flatMap(s => s.steps);
    expect(steps.length).toBeGreaterThan(0);
    for (const s of steps) for (const c of beatCards(s)) expect(c.viz, s.title).toBeTruthy();
    expect(STORIES.length ?? Object.keys(STORIES).length).toBeGreaterThan(0);
  });
});

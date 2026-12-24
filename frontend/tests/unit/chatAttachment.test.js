import { describe, expect, it } from "vitest";
import { composeQuestion, josa, parseQuestion } from "../../src/api/chatAttachment";

describe("chat attachment", () => {
  it("round-trips an attachment through the question text", () => {
    const text = composeQuestion({ title: "Constellation · 목성", text: "제주에서 본 하늘입니다." }, "무엇이 보여?");
    expect(parseQuestion(text)).toEqual({ attachment: { title: "Constellation · 목성", text: "제주에서 본 하늘입니다." }, question: "무엇이 보여?" });
  });
  it("leaves plain questions alone", () => {
    expect(parseQuestion("목성은 왜 커?")).toEqual({ attachment: null, question: "목성은 왜 커?" });
    expect(composeQuestion(null, "질문")).toBe("질문");
  });
  it("picks particles by final consonant", () => {
    expect(josa("목성", "은", "는")).toBe("은");
    expect(josa("지구", "은", "는")).toBe("는");
  });
});

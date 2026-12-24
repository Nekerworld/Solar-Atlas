import { describe, it, expect } from "vitest";
import { createGseSim, SGR } from "../../src/scene/gseSim";

const spread = (s, p, n) => {
  const out = new Float32Array(n * 3);
  s.at(p, out);
  const c = s.centerAt(p);
  let far = 0;
  for (let i = 0; i < n; i++) if (Math.hypot(out[i * 3] - c[0], out[i * 3 + 1] - c[1], out[i * 3 + 2] - c[2]) > 0.5) far++;
  return { far: far / n, d: Math.hypot(...c) };
};

describe("가이아-엔켈라두스 조석 분해", () => {
  const n = 600;
  const s = createGseSim(n, 9);
  it("첫 근점 전, 다가오는 동안 이미 별이 벗겨진다", () => {
    const start = spread(s, 0.02, n);
    const before = spread(s, 0.14, n); // 근점(약 0.19)보다 앞
    expect(start.far).toBeLessThan(0.05);
    expect(before.d).toBeGreaterThan(0.6);
    expect(before.far).toBeGreaterThan(0.2);
  });
  it("결국 덩어리가 남지 않고 헤일로에 퍼진다", () => {
    expect(spread(s, 0.55, n).far).toBeGreaterThan(0.75);
  });
  it("같은 씨앗이면 같은 결과", () => {
    const a = new Float32Array(n * 3), b = new Float32Array(n * 3);
    s.at(0.4, a);
    createGseSim(n, 9).at(0.4, b);
    expect(Array.from(a.slice(0, 30))).toEqual(Array.from(b.slice(0, 30)));
  });
});

describe("궁수자리 왜소은하", () => {
  it("처음엔 덩어리, 나중엔 꼬리가 생기되 중심은 남는다", () => {
    const n = 500;
    const s = createGseSim(n, 5, SGR);
    expect(spread(s, 0, n).far).toBeLessThan(0.02);
    const end = spread(s, 1, n);
    expect(end.far).toBeGreaterThan(0.3);
    expect(end.far).toBeLessThan(0.9);
  });
});

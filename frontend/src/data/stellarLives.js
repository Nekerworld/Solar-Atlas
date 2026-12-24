// 플라네타리움의 밝은 별 → 제네시스 "이 별의 일생"에 넘길 값(질량 M☉, 나이 10억 년, 금속량 Z).
// Z는 제네시스의 세 단계(금속 부족 0.0014 / 태양 0.014 / 금속 풍부 0.03) 중 가까운 값.
// estimated: 문헌마다 값이 크게 갈리거나 진화 모형으로 추정한 별 — 제네시스에 "추정" 표시가 붙는다.
const Z = 0.014, POOR = 0.0014;
const L = (mass, ageGyr, z = Z, estimated = false) => ({ mass, ageGyr, z, estimated });
const LIVES = {
  sun: L(1, 4.6),
  Sirius: L(2.06, 0.24), Canopus: L(8, 0.025, Z, true), Arcturus: L(1.08, 7.1, POOR), Vega: L(2.14, 0.455),
  Capella: L(2.57, 0.59), Rigel: L(21, 0.008), Procyon: L(1.5, 1.87), Betelgeuse: L(18, 0.008, Z, true),
  Achernar: L(6.7, 0.037), Hadar: L(12, 0.014, Z, true), Altair: L(1.86, 0.1), Aldebaran: L(1.16, 6.4),
  Spica: L(11.4, 0.0125), Antares: L(13, 0.011, Z, true), Pollux: L(1.91, 0.72), Fomalhaut: L(1.92, 0.44),
  Deneb: L(19, 0.01, Z, true), Regulus: L(3.8, 0.1, Z, true), Bellatrix: L(7.7, 0.025), Mintaka: L(24, 0.007, Z, true),
  Alnilam: L(40, 0.0057, Z, true), Alnitak: L(33, 0.006, Z, true), Saiph: L(15.5, 0.011, Z, true), Castor: L(2.76, 0.29),
  Dubhe: L(4.25, 0.15, Z, true), Merak: L(2.7, 0.5), Phecda: L(2.94, 0.3), Megrez: L(1.63, 0.3), Alioth: L(2.91, 0.3),
  Mizar: L(2.43, 0.37), Alkaid: L(6.1, 0.01, Z, true), Polaris: L(5.4, 0.07), "Sigma Octantis": L(1.6, 0.9, Z, true),
  Acrux: L(17.8, 0.0108, Z, true),
};
export function stellarLife(id) {
  if (!id) return null;
  if (id === "sun") return LIVES.sun;
  return id.startsWith("star:") ? LIVES[id.slice(5)] ?? null : null;
}

// 이름이 알려진 천체의 실제에 가까운 기후 값. 온실 계수는 관측된 평균 표면 온도에 맞췄다(지구 288 K, 금성 약 735 K, 화성 약 213 K)
export const CLIMATES = {
  수성: { albedo: 0.09 }, 금성: { albedo: 0.76, greenhouse: 110 }, 지구: { albedo: 0.3, greenhouse: 0.64, water: 0.7 },
  화성: { albedo: 0.25, greenhouse: 0.08 }, 달: { albedo: 0.11 }, 목성: { albedo: 0.34 }, 토성: { albedo: 0.34 },
  천왕성: { albedo: 0.3 }, 해왕성: { albedo: 0.29 }, 타이탄: { albedo: 0.22, greenhouse: 0.35 },
  "고리 두른 지구형 행성": { greenhouse: 0.6, water: 0.6 }, "고리 두른 얼음 행성": { albedo: 0.6, water: 0.6 },
};

const smooth = (x, a, b) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// 물이 있는 행성에서 얼음으로 덮인 비율과 수증기로 떠오른 비율(표면 평균 온도 기준)
export const frozenShare = temperature => 1 - smooth(temperature, 236, 276);
export const steamShare = temperature => smooth(temperature, 305, 373);

// 되먹임: 얼음은 별빛을 되비춰 더 식히고, 수증기는 열을 가둬 더 데운다.
// 제자리로 돌아오면 원래 기후를 되찾을 만큼만 약하게 넣은 근사다(실제 눈덩이 지구는 얼어붙은 채 남을 수 있다)
export function feedback({ albedo, greenhouse, water }, temperature) {
  if (!water) return 1;
  const cover = Math.min(1, water / 0.3);
  const ice = Math.min(Math.max(albedo, 0.9), albedo + 0.15 * cover * frozenShare(temperature));
  const reflected = albedo < 1 ? (1 - ice) / (1 - albedo) : 1;
  const trapped = (1 + greenhouse + 1.5 * cover * steamShare(temperature)) / (1 + greenhouse);
  return (reflected * trapped) ** 0.25;
}

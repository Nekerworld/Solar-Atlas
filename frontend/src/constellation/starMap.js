// 별자리 프로필의 별 배치. 같은 입력이면 언제나 같은 그림이 나오도록 난수 대신 id 해시를 쓴다.
// x: 처음 기록한 순서(왼쪽 → 오른쪽, 조금 흔들어 자연스럽게), y: 천체 id 해시(같은 천체는 누구의 하늘에서나 같은 높이)

export const CATEGORY_COLORS = {
  solar: "#ffd27a", stars: "#fff1d6", clusters: "#9cc4ff", nebulae: "#ff9ecb", exoplanets: "#8ff0c8",
  compact: "#c9a2ff", galaxy: "#b6c8ff", constellations: "#7aa7ff", places: "#ffb38a",
};

// FNV-1a 32비트 → [0, 1)
export function hashUnit(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0x100000000;
}

export function starRadius(star) {
  return Math.min(5.5, 1.8 + Math.log2(1 + star.scenes + star.reviews) * 1.2);
}

export function layoutStars(stars, { width = 640, height = 200, pad = 26 } = {}) {
  const count = stars.length;
  const span = width - pad * 2;
  const step = count ? span / count : 0;
  return stars.map((star, index) => ({
    ...star,
    x: count === 1 ? width / 2 : pad + step * (index + .5) + (hashUnit(`${star.id}:x`) - .5) * step * .6,
    y: pad + (height - pad * 2) * hashUnit(star.id),
    r: starRadius(star),
    color: CATEGORY_COLORS[star.category?.code] ?? "#e8ecf5",
  }));
}

// 장식용 배경 별: 사용자 이름으로 정해지는 희미한 점들
export function fieldStars(seed, { width = 640, height = 200, count = 46 } = {}) {
  return Array.from({ length: count }, (_, index) => ({
    x: hashUnit(`${seed}:f${index}:x`) * width,
    y: hashUnit(`${seed}:f${index}:y`) * height,
    r: .4 + hashUnit(`${seed}:f${index}:r`) * .7,
  }));
}

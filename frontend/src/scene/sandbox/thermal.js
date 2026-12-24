import { CLIMATES, feedback } from "./climate";

export const AU_METERS = 149597870700;
export const SOLAR_MASS_KG = 1.98847e30;
export const SOLAR_RADIUS_AU = 695700000 / AU_METERS;
const solarWatts = 3.828e26;
const stefanBoltzmann = 5.670374419e-8;
const secondsPerYear = 31557600;
const densities = { rock: 3500, iron: 7800, ice: 920 };

// 별빛이 없어도 우주 배경복사(2.725 K)보다 차가워지지는 않는다
const BACKGROUND_K = 2.725;

export const defaultThermal = { albedo: 0.3, emissivity: 1, greenhouse: 0, water: 0, heatCapacity: 1e7 };
export const MAX_GREENHOUSE = 120;
export const defaultComposition = { mode: "radius", rock: 1, iron: 0, ice: 0 };

export function normalizedComposition(composition) {
  if (!composition || !["radius", "density"].includes(composition.mode)) return null;
  const keys = Object.keys(densities);
  const total = keys.reduce((sum, key) => sum + composition[key], 0);
  if (!Number.isFinite(total) || total <= 0 || !keys.every(key => Number.isFinite(composition[key]) && composition[key] >= 0)) return null;
  return { mode: composition.mode, ...Object.fromEntries(keys.map(key => [key, composition[key] / total])) };
}

export function materialRadius(mass, composition) {
  const volumePerKg = Object.entries(densities).reduce((sum, [key, density]) => sum + composition[key] / density, 0);
  return Math.cbrt(3 * mass * SOLAR_MASS_KG * volumePerKg / (4 * Math.PI)) / AU_METERS;
}

export function equilibriumTemperature(body, stars) {
  const { albedo, emissivity, greenhouse } = { ...defaultThermal, ...body.thermal };
  let flux = 0;
  for (const star of stars) {
    const distance = Math.max(star.radius, Math.hypot(...star.position.map((value, axis) => value - body.position[axis])));
    const luminosity = star.stellar ? (star.stellar.luminosity ?? 0) : star.mass ** 3.5;
    flux += luminosity * solarWatts / (4 * Math.PI * (distance * AU_METERS) ** 2);
  }
  const equilibrium = ((1 - albedo) * flux / (4 * stefanBoltzmann * emissivity) + BACKGROUND_K ** 4) ** 0.25;
  return { equilibrium, target: equilibrium * (1 + greenhouse) ** 0.25, flux };
}

export function waterPhase(water, temperature) {
  return water === 0 ? "dry" : temperature < 273.15 ? "ice" : temperature < 373.15 ? "water" : "vapor";
}

// 충돌 열: 운동에너지 일부가 표면 가까운 암석을 데운다. 깊은 마그마 층은 천천히 식으므로 열용량도 함께 키운다.
// (에너지는 M☉·AU²/년², 표면 집중과 비열 1000 J/kg/K는 화면용 근사)
const AU_PER_YEAR = AU_METERS / secondsPerYear;
const MAGMA_CAPACITY = 1e10;
const MAX_IMPACT_K = 8000;
export function impactThermal(thermal, impactEnergy, mass) {
  const settings = { ...defaultThermal, ...thermal };
  const heating = 0.9 * impactEnergy / mass * AU_PER_YEAR ** 2 / 1000;
  const before = settings.temperature ?? BACKGROUND_K;
  const temperature = Math.max(before, Math.min(MAX_IMPACT_K, before + heating));
  return { ...settings, temperature, phase: waterPhase(settings.water, temperature),
    heatCapacity: temperature > 1000 ? Math.max(settings.heatCapacity, MAGMA_CAPACITY) : settings.heatCapacity };
}

// 이름이 알려진 천체는 실제에 가까운 기후로 시작한다. 이 값이 생기기 전에 저장한 장면(전부 기본값)도 함께 바로잡는다
export function withClimate(body) {
  const known = CLIMATES[body.name];
  if (!known || body.kind === "star") return body;
  const plain = !body.thermal || Object.entries(defaultThermal).every(([key, value]) => (body.thermal[key] ?? value) === value);
  return plain ? { ...body, thermal: { ...defaultThermal, ...known } } : body;
}

// 초신성: 폭발 에너지(10⁴⁴ J) 가운데 행성이 가로막은 만큼이 표면을 데운다
const BLAST = 1e44 / SOLAR_MASS_KG / AU_PER_YEAR ** 2;
export function blastThermal(body, position) {
  const distance = Math.max(body.radius, Math.hypot(...position.map((value, axis) => value - body.position[axis])));
  return impactThermal(body.thermal, BLAST * (body.radius / (2 * distance)) ** 2, body.mass);
}

export function updateThermal(bodies, elapsedYears) {
  const stars = bodies.filter(body => body.kind === "star");
  for (const body of bodies) {
    if (!["planet", "moon", "comet"].includes(body.kind)) continue;
    const settings = { ...defaultThermal, ...body.thermal };
    const { equilibrium, target: bare, flux } = equilibriumTemperature(body, stars);
    const old = settings.temperature ?? bare;
    const target = Math.max(BACKGROUND_K, bare * feedback(settings, old));
    // 뜨거울수록 아주 빨리 식으므로(복사는 온도의 네제곱) 한 번에 넘기지 않고 짧게 나눠 식힌다.
    // 한 번에 넘기면 갓 녹은 표면이 다음 갱신에서 바로 굳어 버린다
    let temperature = old, remaining = elapsedYears * secondsPerYear;
    for (let left = 16; left > 0 && remaining > 0; left--) {
      const rate = 4 * stefanBoltzmann * settings.emissivity * Math.max(10, temperature, target) ** 3 / settings.heatCapacity;
      const span = Math.min(remaining, Math.max(remaining / left, 0.1 / rate));
      temperature += (target - temperature) * -Math.expm1(-span * rate);
      remaining -= span;
    }
    body.thermal = { ...settings, temperature, equilibrium, flux,
      phase: waterPhase(settings.water, temperature) };
  }
}

export function validThermal(value) {
  const range = (key, min, max) => Number.isFinite(value[key]) && value[key] >= min && value[key] <= max;
  return value && typeof value === "object" && range("albedo", 0, 1) && range("emissivity", 0.01, 1) &&
    range("greenhouse", 0, MAX_GREENHOUSE) && range("water", 0, 1) && range("heatCapacity", 1, 1e12) &&
    ["temperature", "equilibrium", "flux"].every(key => value[key] === undefined || range(key, 0, 1e100));
}

import solar from "../../data/genesis/solarFuture.json";
import { SOLAR_RADIUS_AU } from "./thermal";
import { MAX_MASS, MIN_MASS, buildTrack, sampleTrack, Z_SUN } from "../../utils/stellarTrack";

// 어떤 질량이든 Genesis 진화 트랙(utils/stellarTrack)을 따르는 별
export const STELLAR_TRACK = "stellar-track";
const tracks = new Map();
export function trackFor(initialMass, z = Z_SUN) {
  const key = `${initialMass}|${z}`;
  if (!tracks.has(key)) {
    if (tracks.size > 32) tracks.clear();
    tracks.set(key, buildTrack(initialMass, z));
  }
  return tracks.get(key);
}
const REMNANT_KIND = { neutronStar: "pulsar", blackHole: "blackHole" };
const REMNANT_COLOR = { pulsar: "#b0baff", blackHole: "#322650" };

// 새 별 진화 상태: 영년 주계열(또는 지정 나이)에서 시작
export function stellarState(initialMass, { z = Z_SUN, ageGyr = null, gyrPerYear = 0.01 } = {}) {
  const track = trackFor(initialMass, z);
  const age = ageGyr ?? track.zamsAge / 1e9;
  const sample = sampleTrack(track, age * 1e9);
  return { track: STELLAR_TRACK, initialMass, z, ageGyr: age, gyrPerYear, luminosity: sample.luminosity,
    temperature: sample.temperature, stageKey: sample.stage.key, stageName: sample.stage.name, remnant: null };
}

export const genesisTrack = {
  id: "genesis-solar", initialMass: 1, minGyr: 0, maxGyr: solar.events.at(-1).gyr, source: solar.source,
};

export function sampleStellar(ageGyr, initialMass = 1) {
  if (initialMass !== genesisTrack.initialMass || !Number.isFinite(ageGyr) ||
    ageGyr < genesisTrack.minGyr || ageGyr > genesisTrack.maxGyr) return null;
  const sample = key => {
    const anchors = solar.events.filter(event => Number.isFinite(event[key]));
    const next = anchors.findIndex(event => event.gyr > ageGyr);
    if (next < 0) return anchors.at(-1).gyr === ageGyr ? anchors.at(-1)[key] : null;
    const a = anchors[Math.max(0, next - 1)];
    const b = anchors[next];
    const fraction = (ageGyr - a.gyr) / (b.gyr - a.gyr);
    return a[key] + (b[key] - a[key]) * fraction;
  };
  const radius = sample("radius");
  const luminosity = sample("luminosity");
  const temperature = radius && luminosity ? 5772 * (luminosity / radius ** 2) ** 0.25 : null;
  return { mass: sample("mass"), radius: radius === null ? null : radius * SOLAR_RADIUS_AU, luminosity, temperature,
    remnant: ageGyr === genesisTrack.maxGyr ? "백색왜성" : null };
}

// 별이 잔해로 바뀌면 이름도 따라간다("청색 거성" → "청색 거성의 중성자별")
const remnantName = (name, remnant) => name.endsWith(remnant) ? name : `${name.slice(0, 40 - remnant.length - 2)}의 ${remnant}`;

function updateTracked(body, elapsedYears, events) {
  const state = body.stellar;
  const track = trackFor(state.initialMass, state.z ?? Z_SUN);
  const ageGyr = Math.min(track.total / 1e9, state.ageGyr + state.gyrPerYear * elapsedYears);
  const sample = sampleTrack(track, ageGyr * 1e9);
  const previousMass = body.mass;
  const key = sample.stage.key;
  body.mass = sample.mass;
  body.radius = Math.max(sample.radius * SOLAR_RADIUS_AU, 1e-7);
  const kind = REMNANT_KIND[key];
  if (kind && body.kind !== kind) {
    body.kind = kind;
    body.color = REMNANT_COLOR[kind];
  }
  if (key !== state.stageKey) {
    // 한 번의 갱신이 순간 단계(초신성)를 건너뛰어도 폭발 사건은 남긴다
    const from = track.stages.findIndex(stage => stage.key === state.stageKey);
    const skipped = track.stages.slice(from + 1, sample.index).find(stage => stage.explosion);
    if (skipped) {
      events.push({ type: skipped.short, stellar: true, explosion: true, oldIds: [body.id], body: { ...body },
        position: body.position.slice(), previousMass, mass: body.mass, ageGyr });
    }
    events.push({ type: sample.stage.short, stellar: true, explosion: Boolean(sample.stage.explosion), oldIds: [body.id],
      body: { ...body }, position: body.position.slice(), previousMass, mass: body.mass, ageGyr });
  }
  const remnant = ["whiteDwarf", "heliumWhiteDwarf", "neutronStar", "blackHole"].includes(key) ? sample.stage.short : null;
  if (remnant && !state.remnant) body.name = remnantName(body.name, remnant);
  body.stellar = { ...state, ageGyr, luminosity: sample.luminosity, temperature: sample.temperature || null,
    stageKey: key, stageName: sample.stage.name, remnant, radiusFromTrack: true };
}

export function updateStars(bodies, elapsedYears) {
  const events = [];
  for (const body of bodies) {
    const state = body.stellar;
    if (state?.track === STELLAR_TRACK) {
      updateTracked(body, elapsedYears, events);
      continue;
    }
    if (body.kind !== "star" || state?.track !== genesisTrack.id) continue;
    const previousMass = body.mass;
    const ageGyr = Math.min(genesisTrack.maxGyr, state.ageGyr + state.gyrPerYear * elapsedYears);
    const sample = sampleStellar(ageGyr, state.initialMass);
    if (!sample) continue;
    body.mass = sample.mass;
    if (sample.radius !== null) body.radius = sample.radius;
    else if (sample.remnant) body.radius = 0.012 * SOLAR_RADIUS_AU;
    if (sample.remnant && !state.remnant) {
      events.push({ type: sample.remnant, oldIds: [body.id], body: { ...body }, position: body.position.slice(),
        previousMass, mass: body.mass, ageGyr });
      body.name = remnantName(body.name, sample.remnant);
    }
    body.stellar = { ...state, ageGyr, luminosity: sample.luminosity, temperature: sample.temperature, remnant: sample.remnant,
      radiusFromTrack: sample.radius !== null };
  }
  return events;
}

export function validStellar(state) {
  if (state?.track === STELLAR_TRACK) {
    return Number.isFinite(state.initialMass) && state.initialMass >= MIN_MASS && state.initialMass <= MAX_MASS &&
      Number.isFinite(state.ageGyr) && state.ageGyr >= 0 && state.ageGyr <= 1e3 &&
      (state.z == null || (Number.isFinite(state.z) && state.z > 0 && state.z < 0.1)) &&
      Number.isFinite(state.gyrPerYear) && state.gyrPerYear >= 0 && state.gyrPerYear <= 500;
  }
  return state && state.track === genesisTrack.id && sampleStellar(state.ageGyr, state.initialMass) !== null &&
    Number.isFinite(state.gyrPerYear) && state.gyrPerYear >= 0 && state.gyrPerYear <= 500 &&
    ["luminosity", "temperature"].every(key => state[key] == null || (Number.isFinite(state[key]) && state[key] >= 0));
}

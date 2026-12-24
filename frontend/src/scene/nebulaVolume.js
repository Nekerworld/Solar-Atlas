import {
  AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter,
  LineBasicMaterial, LineSegments, Mesh, RGBAFormat, ShaderMaterial, TextureLoader, Vector3, Vector4,
} from "three";
import { assetUrl } from "../assetUrl.js";

// Transform normalized east-left, north-up volume coordinates into photo UVs.
const photographicDetail = {
  "ic-434": { image: "orion-belt", scale: [.96, .945], center: [.54, .16], strength: .50, depth: -.075 },
  flame: { image: "orion-belt", scale: [.20, .22], center: [.485, .454], strength: .70, depth: -.04 },
  m42: { image: "m42", scale: [1.85, 1.70], center: [.56, .444], strength: .60, depth: -.06 },
  "witch-head": { image: "witch-head", scale: [1, 1], center: [.5, .5], strength: .48, depth: 0 },
};

const SIZE = 88;
const NEBULA_DISPLAY_SCALE = 1.25;
const TILES = Math.ceil(Math.sqrt(SIZE));
const ATLAS_SIZE = SIZE * TILES;
const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
const bell = x => Math.exp(-x * x);
const clampFade = x => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};

function latticeValue(x, y, z) {
  let hash = Math.imul(x, 0x1f123bb5) ^ Math.imul(y, 0x05491333) ^ Math.imul(z, 0x1595a55b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 0) / 0xffffffff * 2 - 1;
}

function cloudNoise(x, y, z, scale) {
  const ix = Math.floor(x * scale);
  const iy = Math.floor(y * scale);
  const iz = Math.floor(z * scale);
  const fx = clampFade(x * scale - ix);
  const fy = clampFade(y * scale - iy);
  const fz = clampFade(z * scale - iz);
  const mix = (a, b, t) => a + (b - a) * t;
  const lower = mix(
    mix(latticeValue(ix, iy, iz), latticeValue(ix + 1, iy, iz), fx),
    mix(latticeValue(ix, iy + 1, iz), latticeValue(ix + 1, iy + 1, iz), fx), fy,
  );
  const upper = mix(
    mix(latticeValue(ix, iy, iz + 1), latticeValue(ix + 1, iy, iz + 1), fx),
    mix(latticeValue(ix, iy + 1, iz + 1), latticeValue(ix + 1, iy + 1, iz + 1), fx), fy,
  );
  return mix(lower, upper, fz);
}

const horseOutline = [
  [-.76,-.70], [-.58,-.37], [-.44,-.20], [-.36,.22], [-.18,.53],
  [.00,.70], [.16,.81], [.28,.74], [.37,.65], [.53,.57], [.65,.44],
  [.58,.34], [.38,.33], [.24,.16], [.26,-.10], [.16,-.37], [.26,-.68],
];

function signedOutlineDistance(x, y) {
  let inside = false;
  let closest = Infinity;
  for (let i = 0, j = horseOutline.length - 1; i < horseOutline.length; j = i++) {
    const [ax, ay] = horseOutline[j];
    const [bx, by] = horseOutline[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    closest = Math.min(closest, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2);
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * dx / dy) inside = !inside;
  }
  return Math.sqrt(closest) * (inside ? -1 : 1);
}

const palettes = {
  helix: [[.075,.52,1], [1,.62,.12], [.85,.04,.017]],
  ant: [[.70,.88,1], [1,.50,.23], [.095,.62,.47]],
  horsehead: [[.009,.005,.008], [.44,.105,.13], [.055,.068,.097]],
  "ic-434": [[.017,.009,.016], [.88,.085,.15], [.37,.10,.20]],
  crab: [[.026,.44,.62], [1,.26,.036], [.035,.67,.58]],
  "orion-complex": [[.33,.20,.23], [.72,.135,.19], [.20,.29,.46]],
  m42: [[.61,.82,1], [.96,.15,.40], [.24,.40,.69]],
  m43: [[.63,.79,.99], [.84,.19,.42], [.39,.17,.27]],
  "running-man": [[.20,.39,.97], [.51,.71,1], [.70,.14,.27]],
  "ngc-1999": [[.60,.80,.94], [.41,.55,.68], [.21,.20,.27]],
  flame: [[1,.44,.11], [.022,.011,.015], [.19,.29,.46]],
  mcneil: [[.65,.74,.96], [.84,.38,.19], [.37,.22,.24]],
  "witch-head": [[.23,.46,.95], [.48,.67,.98], [.33,.30,.51]],
};

function sampleOrion(model, x, y, z, noise, turbulence, detail) {
  const radius = Math.hypot(x, y, z);
  const clumps = clamp(.60 + .85 * noise + .45 * turbulence, .10, 1.35);
  const surface = .10 * noise + .055 * turbulence;
  switch (model) {
    case "orion-complex": {
      // One depth field in the complex's Earth-facing frame. The spine bends
      // from the receding Orion A tail through Orion B into the Lambda shell.
      const spineX = .012 + .22 * y - .23 * Math.cos(3.5 * y);
      const spineZ = .14 + .41 * y - .28 * y * y + .12 * Math.sin(4 * y);
      const spineY = bell((y + .04) / .69);
      const spine = bell((x - spineX + 1.25 * surface) / (.23 + .07 * detail)) *
        bell((z - spineZ + .10 * turbulence) / (.25 + .09 * detail)) * spineY;
      const orionA = bell(Math.hypot((x - .04 - .28 * (y + .48) + surface) / .32,
        (y + .50) / .32, (z - .09 - .86 * (y + .39) + surface) / .43));
      const dustyEnvelope = bell(Math.hypot((x - spineX * .52) / .55, (y + .04) / .76,
        (z - spineZ + .04) / .46));

      const ringX = (x - .13) / .56;
      const ringY = (y - .67) / .33;
      const ringZ = (z - .07 - .14 * ringX + .11 * ringY) / .52;
      const ringAngle = Math.atan2(ringY, ringX);
      const ringEdge = .87 + .065 * Math.sin(3 * ringAngle + .6) + .045 * Math.cos(5 * ringAngle);
      const lambda = bell((Math.hypot(ringX, ringY, ringZ) - ringEdge + 1.07 * surface) /
        (.12 + .16 * detail)) * (.44 + .56 * clampFade(.62 + .44 * Math.sin(2 * ringAngle + .7) + .22 * turbulence));

      // The loop curves in depth around the dense clouds. Give its lower
      // branch room to dissipate into the diffuse envelope.
      const loopX = (x - .16) / .83;
      const loopY = (y + .085) / .64;
      const loopZ = (z - .29 + .22 * y - .17 * x) / .62;
      const loopAngle = Math.atan2(loopY, loopX);
      const loopEdge = .91 + .075 * Math.sin(loopAngle * 3) + .039 * Math.cos(loopAngle * 7);
      const loop = bell((Math.hypot(loopX, loopY, loopZ) - loopEdge + surface) / (.095 + .12 * detail)) *
        clampFade((.23 - loopX) / .69 + .27 * loopY) * bell(loopZ / .72) *
        (.28 + .72 * clampFade(.55 + .43 * Math.sin(7 * loopAngle + 2.7) + .33 * turbulence));

      const threads = .66 + .34 * Math.sin(21 * x + 11 * y - 15 * z + 7 * noise + 4 * turbulence);
      // Keep the large-scale connections while the baked Orion B supplies its own gas and dust.
      const transition = 1 - .78 * bell(Math.hypot((x + .09) / .27, (y + .035) / .29, (z - .075) / .41));
      return [(.29 * spine + .22 * orionA + .12 * dustyEnvelope) * clumps * threads * transition,
        (.44 * lambda + .58 * loop + .09 * spine * dustyEnvelope * transition) * clumps,
        (.18 * spine + .14 * orionA + .11 * dustyEnvelope) * detail * transition];
    }
    case "m42": {
      const cavity = Math.hypot(.90 * x, (y + .16 + .25 * x - .21 * x * x) * 1.30, .65 * (z + .13));
      const wall = bell((cavity - .56 + 1.55 * surface) / (.11 + .095 * clumps));
      const front = bell((z + .23 + .27 * x - .28 * y + surface) / .30);
      const lane = clampFade(Math.abs(y - .24 - .36 * x + .19 * x * x + surface) / .21);
      const wings = bell((x + .46) / .45) * bell((y + .26) / .46) +
        .77 * bell((x - .41) / .38) * bell((y - .16) / .45);
      const core = bell(Math.hypot(x / .16, y / .13, (z - .05) / .22));
      const folds = .65 + .35 * Math.sin(18 * cavity + 6 * x + 5 * noise + 3 * turbulence);
      return [2.05 * core + .23 * wall * front * clumps * lane,
        .92 * wall * front * detail * lane * folds * (.26 + wings),
        .84 * bell((cavity - .76 + surface) / .24) * front * clumps * wings];
    }
    case "m43": {
      const comma = Math.hypot((x - .14) * 1.12, y + .04, z * .86);
      const tail = bell((x + .20 + .65 * y * y + surface) / .22) * bell((y + .39) / .32) * bell(z / .42);
      return [.89 * bell(radius / .19), .84 * bell((comma - .43 + surface) / .18) * clumps,
        .56 * tail * detail];
    }
    case "running-man": {
      const south = bell(Math.hypot((x + .09) / .72, (y + .40) / .39, (z + .17) / .45));
      const north = bell(Math.hypot((x - .34) / .39, (y - .36) / .35, (z - .19) / .40));
      const west = bell(Math.hypot((x + .44) / .29, (y - .21) / .30, z / .40));
      const lane = clampFade(Math.abs(y - .26 * x - .25 * Math.sin(2.4 * x) + surface) / .23);
      return [.87 * (south + north + west) * clumps * lane, .31 * (south + north) * detail * lane,
        .29 * bell((y - .35 * x + surface) / .16) * bell(x / .62) * bell(z / .45) * clumps];
    }
    case "ngc-1999": {
      const hole = Math.min(Math.hypot(x + .21, (y - .19) * .85) / .26,
        Math.hypot((x + .08 + .36 * y) * 1.5, y + .10) / .23);
      const opening = clampFade((hole - .78 + surface) / .42 + Math.abs(z) * .32);
      return [.80 * bell(Math.hypot((x - .17) / .40, y / .50, z / .47)) * opening * clumps,
        .43 * bell((radius - .37 + surface) / .23) * opening * detail, .16 * bell(radius / .78) * opening * clumps];
    }
    case "ic-434": {
      // Positive z faces Earth. L1630 absorbs the red sheet behind its jagged edge.
      const fold = .044 * Math.sin(x * 3.2 + y * 2.7) + .033 * Math.sin(x * 7 - y * 4) +
        .040 * x * y + .036 * surface;
      const ridge = .168 + .25 * x - .11 * x * x + .036 * Math.sin(7 * x) + .21 * surface +
        (.29 * x - .25) * z + .12 * Math.sin(z * 7 + x * 3) * Math.abs(z);
      const height = y - ridge;
      const span = clampFade((1 - Math.hypot(x * 1.05, (y - .19) * 1.18)) / .48);
      const interfaceDepth = z - fold;
      const dust = clampFade((.018 - height) / .10) * bell((interfaceDepth - .05 - .03 * noise) / .16);
      const veil = clampFade((height + .077) / .145) * bell((height - .16) / .43) *
        bell((interfaceDepth + .14 + .04 * turbulence) / .13);
      const edge = bell((height - .025) / (.045 + .045 * detail)) * bell((interfaceDepth + .10) / .13);
      // A denser branch under B33 continues from its small-scale base into the cloud.
      const root = bell((x + .18 * z + .025 * noise) / (.10 + .14 * Math.abs(z))) *
        bell((z + .14) / .32) * clampFade((.131 - y - .20 * z + .025 * noise) / .12) *
        bell((y + .09 + .20 * z) / .36);
      const wake = bell(Math.hypot((x + .19 + .30 * z + surface) / .55,
        (y - .09 + .50 * z + surface) / .52, (z + .43) / .43));
      const fibers = .70 + .30 * Math.sin(30 * height + 11 * x + 13 * z + 8 * noise + 3 * turbulence);
      return [span * (1.38 * dust + .50 * root + .33 * wake * clampFade((.10 - height) / .39)) * clumps,
        span * (.51 * veil * clumps * fibers + .38 * edge * detail + .14 * wake * detail),
        .27 * span * (bell((height - .15) / .57) * bell((interfaceDepth + .11) / .28) + .56 * wake) * detail];
    }
    case "flame": {
      const trunk = x - .06 - .33 * y - .23 * y * y + 1.33 * surface + .08 * z;
      const branch = x + .12 + .56 * y + .49 * y * y + 1.20 * surface;
      const root = x - .05 + .55 * y - .29 * y * y + surface - .11 * z;
      const dust = Math.min(Math.abs(trunk),
        Math.abs(branch) + Math.max(0, .015 - y),
        Math.abs(root) + Math.max(0, y + .17));
      const light = clampFade(dust / (.16 + .08 * clumps)) * bell(z / .56);
      const lobes = bell(Math.hypot((x + .34) / .39, (y - .18) / .67)) +
        bell(Math.hypot((x - .24) / .49, (y + .18) / .62));
      const taper = clampFade((1.02 - Math.hypot(x * 1.15, (y - .07) * 1.05, z)) / .44);
      const rim = bell((dust - .13 - surface) / .11);
      return [taper * lobes * light * (.66 * clumps + .50 * rim * detail),
        .81 * taper * bell(dust / (.073 + .035 * detail)) * bell((z - .28) / .28) * clumps,
        .20 * bell(radius / .65) * taper * detail];
    }
    case "mcneil": {
      const length = clampFade((y + .28) / .70);
      const fan = bell(Math.hypot(x - .41 + .78 * (y + .28) + surface, (z + .18 * (y + .28)) * 1.6) / (.11 + .47 * length));
      const source = bell(Math.hypot((x - .41) / .11, (y + .28) / .12, z / .12));
      return [.90 * fan * length * bell((y - .13) / .62) * clumps + source,
        .56 * fan * length * bell((y + .02) / .69) * detail, .20 * fan * length * clumps];
    }
    case "witch-head": {
      const ridgeX = .24 * Math.sin(3.3 * y) + .31 * y * y - .09 + surface;
      const ribbon = bell((x - ridgeX) / (.25 + .14 * clampFade(y + .5))) *
        bell((z + .28 * y + surface) / .44) * bell(y / .69);
      const brow = bell(Math.hypot((x + .34) / .28, (y - .37) / .32, (z - .13) / .45));
      const curl = bell((x - ridgeX + .16 + .12 * Math.sin(y * 9)) / .075) *
        bell((z + .15 + .28 * y) / .25) * bell(y / .63);
      return [.74 * ribbon * clumps, (.62 * brow + .35 * curl) * detail, .11 * bell(radius / .68) * clumps];
    }
  }
}

function sampleField(model, x, y, z, out) {
  const noise = .58 * cloudNoise(x, y, z, 11) + .29 * cloudNoise(x, y, z, 24) + .13 * cloudNoise(x, y, z, 42);
  const turbulence = cloudNoise(x + .09 * noise, y - .10 * noise, z + .08 * noise, 19);
  const grain = cloudNoise(x + .03 * turbulence, y, z, 53);
  const detail = clamp(.65 + 1.12 * noise + .69 * turbulence + .27 * grain, .06, 1.7);
  const r = Math.sqrt(x*x + y*y + z*z);
  let a, b, c;
  let rim = 0;
  if (model === "helix") {
    const yi = y * .92 + z * .39;
    const zi = z * .92 - y * .39;
    const ringAngle = Math.atan2(yi, x);
    const ringRadius = Math.sqrt(x*x + (yi * 1.20)**2);
    const inner = Math.sqrt((x * 1.06)**2 + (yi * 1.10)**2 + (zi * .48)**2);
    const ring = .49 + .035 * Math.sin(3 * ringAngle + .8) + .028 * noise;
    const filaments = Math.abs(Math.sin(ringAngle * 47 + 6 * noise + 3.5 * zi));
    const spokes = .26 + .91 * filaments**5;
    const knots = .38 * spokes * bell((ringRadius - ring + .075) / .092) * bell(zi / .24) * detail;
    a = .59 * bell((inner - .345) / .13) * bell(zi / .52) * detail + .12 * bell(r / .055);
    b = 1.08 * bell((ringRadius - ring - .025 * turbulence) / .069) * bell(zi / (.25 + .10 * detail)) * detail *
      (.60 + .38 * spokes + .22 * Math.sin(ringAngle + .3)) + knots;
    const outerY = .75*y - .66*z;
    const outerZ = .66*y + .75*z;
    const outer = Math.sqrt((x * 1.03)**2 + (outerY * 1.04)**2 + (outerZ * .48)**2);
    const outerArc = .34 * bell((outer - .82 - .07 * Math.sin(ringAngle + .7) - .04 * turbulence) / .07);
    c = (.48 * bell((outer - .69 - .13 * noise - .06*Math.sin(ringAngle * 3)) / .13) + outerArc) *
      bell(outerZ / .55) * detail * (.64 + .31 * Math.sin(ringAngle + .7));
  } else if (model === "ant") {
    const axis = x * .98 + z * .19;
    const depth = z * .98 - x * .19;
    const lobe = Math.abs(axis);
    const transverse = Math.sqrt((y * 1.05)**2 + (depth * 1.15)**2);
    const shell = Math.sqrt(((lobe - .29 - .018 * Math.sin(9 * axis))/.29)**2 + (transverse/(.36 + .14*lobe))**2);
    const rib = .5 + .5 * Math.sin(34 * Math.atan2(y, depth) + 8 * lobe + 4 * turbulence);
    const neck = clampFade(lobe / .12);
    const sheets = .58 + .26 * noise + .17 * turbulence + .20 * rib;
    a = 1.13 * bell((shell - .85 - .10 * noise) / .12) * neck * detail * sheets + .57 * bell(r / .045);
    b = .74 * bell((shell - 1.06 - .08 * noise) / .16) * neck * detail +
      .21 * bell((transverse - (.13 + lobe*.24))/.055) * clampFade((lobe - .35)/.19) * bell((lobe-.65)/.27) * sheets;
    const streak = Math.sin(26 * Math.atan2(y, depth) + 6 * noise);
    c = .61 * bell((transverse - (.023 + lobe*.55)) / .108) * clampFade((lobe - .16)/.30) *
      bell((lobe - .76)/.37) * (.19 + .81 * streak*streak) * detail;
  } else if (model === "horsehead") {
    const outline = signedOutlineDistance(-x + z * .19 + .048 * noise, y + .050 * noise + z * .12);
    const depth = Math.abs(z - (.14 - .23 * x));
    const edge = Math.max(outline + .022 * turbulence, depth - (.25 + .16 * detail));
    const base = clampFade((-.18 - y + .11 * Math.sin(x * 7 + noise)) / .33) *
      bell((z - .14) / .49) * bell(x / .63);
    a = 1.62 * clampFade((.027 - edge) / .092) * (.78 + .22 * detail) + .72 * base * detail;
    const litEdge = bell((outline + .013 + .020 * turbulence) / .031) * bell((z - .09) / .25) *
      clampFade((y + .39) / .62);
    b = .13 * litEdge * detail;
    c = .070 * litEdge * clampFade((.32 - x) / .82);
  } else if (model === "crab") {
    const radius = Math.hypot(x * 1.13, (y - .21*x) * 1.02, z * 1.12);
    const envelope = clampFade((.98 - radius + .13 * noise) / .28);
    const d1 = Math.abs(Math.sin(13*x + 9*y + 7*z + noise*4));
    const d2 = Math.abs(Math.sin(-8*x + 16*y - 10*z + noise*4.1));
    const d3 = Math.abs(Math.sin(11*x - 6*y + 17*z + noise*3.7));
    const ridges = Math.min(Math.max(d1,d2), Math.max(d2,d3), Math.max(d1,d3));
    const network = bell(ridges / (.15 + .12 * detail)) * (.18 + .82 * envelope);
    const outerCloud = bell((radius - .79 - .16 * noise - .08 * turbulence)/.12) *
      clamp(.36 + .58 * noise + .34 * turbulence);
    const innerNetwork = network * clampFade((.94 - radius) / .24);
    a = envelope * (.36 * bell(radius/.55) * (.55+.58*detail) +
      .32 * bell((Math.hypot(x, y*.69+z*.73)-.21)/.059) * bell((z*.69-y*.73)/.075)) + .25 * bell(r/.045);
    b = (1.02 * innerNetwork * bell((radius - .77)/.26) + .46 * outerCloud) * envelope * detail;
    c = .70 * innerNetwork * envelope * bell((radius - .55)/.39) *
      (.60 + .36 * noise + .20 * turbulence);
  } else [a, b, c] = sampleOrion(model, x, y, z, noise, turbulence, detail);

  const borderWidth = ["helix", "ant", "horsehead", "crab"].includes(model) ? .10 : .26;
  const border = clampFade((1 - Math.max(Math.abs(x),Math.abs(y),Math.abs(z))) / borderWidth);
  const sum = a + b + c + rim;
  const colors = palettes[model];
  if (sum < .002 || border === 0) {
    out.fill(0);
    return;
  }
  for (let i = 0; i < 3; i++) {
    const scattering = rim ? rim * colors[3][i] : 0;
    out[i] = Math.round(255 * clamp((a * colors[0][i] + b * colors[1][i] + c * colors[2][i] + scattering) / sum));
  }
  out[3] = Math.round(255 * clamp(sum * border));
}

function makeFilamentLines(positions, colors, opacity) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  const lines = new LineSegments(geometry, new LineBasicMaterial({
    vertexColors: true, blending: AdditiveBlending, transparent: true, opacity: 0,
    depthWrite: false, toneMapped: false,
  }));
  lines.renderOrder = 3;
  lines.userData.detailOpacity = opacity;
  return lines;
}

function decorativeFilaments(model) {
  const positions = [];
  const colors = [];
  let seed = 959;
  const random = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function trace(count, color, curve) {
    let previous = curve(0);
    const phase = random() * 6.28;
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      const next = curve(t);
      const light = (.35 + .65*Math.sin(Math.PI*t)) * (.76 + .24*Math.sin(t*19 + phase));
      if (light > .28) {
        positions.push(...previous.map(value => value*.5), ...next.map(value => value*.5));
        colors.push(...color.map(value => value*light), ...color.map(value => value*light));
      }
      previous = next;
    }
  }
  if (model === "helix") {
    for (let index = 0; index < 290; index++) {
      const angle = random()*Math.PI*2;
      const radius = .42+.11*random();
      const depth = (random()-.5)*.46;
      const length = .04 + random()*.16;
      const hue = random();
      const color = hue < .23 ? [.18,.66,1] : hue < .8 ? [1,.70,.27] : [1,.34,.12];
      trace(10, color, t => {
        const az = angle + t*(.028*Math.sin(index) + .023*Math.sin(8*t+index));
        const r = radius + t*length;
        const y = r*Math.sin(az) / 1.2;
        const z = depth + t*.052*Math.sin(index+1);
        return [r*Math.cos(az), .92*y-.39*z, .39*y+.92*z];
      });
    }
  } else if (model === "ant") {
    for (const side of [-1, 1]) {
      for (let index = 0; index < 114; index++) {
        const angle = random()*Math.PI*2;
        const isLobe = index < 68;
        const start = isLobe ? .09 + random()*.29 : .26 + random()*.21;
        const length = isLobe ? .07 + random()*.13 : .30 + random()*.30;
        const thickness = .71 + .38*random();
        const color = isLobe ? (random() < .6 ? [.47,.77,1] : [1,.75,.46])
          : (random() < .56 ? [.16,.66,.46] : [1,.43,.27]);
        trace(16,color,t => {
          const axis = side*(start + length*t);
          const r = isLobe ? .40*Math.sqrt(Math.max(.04,1-((Math.abs(axis)-.29)/.31)**2)) : .09+Math.abs(axis)*.5;
          const phase = angle+.09*Math.sin(t*12+index);
          const depth = r*thickness*Math.sin(phase);
          return [.98*axis-.19*depth, r*thickness*Math.cos(phase), .19*axis+.98*depth];
        });
      }
    }
  }
  return makeFilamentLines(positions, colors, .19);
}

function addCrabFilaments(texels) {
  const positions = [];
  const colors = [];
  let seed = 1952;
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const gold = [255, 161, 66];
  const copper = [255, 91, 38];
  const cyan = [65, 244, 239];
  const crest = [235, 244, 214];
  const nodes = Array.from({ length: 108 }, (_, index) => {
    const y = 1 - 2 * (index + .5) / 108;
    const radius = Math.sqrt(1 - y*y);
    const angle = index * Math.PI * (3 - Math.sqrt(5)) + (random() - .5) * .48;
    return new Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle));
  });
  const point = new Vector3();
  const branch = new Vector3();
  const voxel = (value) => (value + 1) * (SIZE - 1) / 2;
  function deposit(x, y, z, color, width, intensity) {
    const vx = voxel(x), vy = voxel(y), vz = voxel(z);
    const reach = Math.ceil(width * 2);
    for (let iz = Math.max(1, Math.round(vz) - reach); iz <= Math.min(SIZE - 2, Math.round(vz) + reach); iz++) {
      const column = iz % TILES * SIZE;
      const row = Math.floor(iz / TILES) * SIZE;
      for (let iy = Math.max(1, Math.round(vy) - reach); iy <= Math.min(SIZE - 2, Math.round(vy) + reach); iy++) {
        for (let ix = Math.max(1, Math.round(vx) - reach); ix <= Math.min(SIZE - 2, Math.round(vx) + reach); ix++) {
          const falloff = ((ix - vx)**2 + (iy - vy)**2 + (iz - vz)**2) / (width*width);
          const weight = intensity * Math.exp(-falloff) * 255;
          if (weight < 2) continue;
          const offset = 4 * ((row + iy) * ATLAS_SIZE + column + ix);
          const old = texels[offset + 3];
          const sum = old + weight;
          for (let i = 0; i < 3; i++) texels[offset + i] = (old * texels[offset + i] + weight * color[i]) / sum;
          texels[offset + 3] = Math.min(sum, 255);
        }
      }
    }
  }
  function trace(from, to, radius, color, width, strength) {
    const phase = random() * 6.28;
    const count = Math.max(10, Math.ceil(from.distanceTo(to) * SIZE));
    const kink = .032 + random() * .033;
    let previous;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      point.copy(from).lerp(to, t).normalize();
      const wave = Math.sin(10*t+phase) * Math.sin(Math.PI*t);
      const shell = radius + kink*wave + .02*Math.sin(20*t+phase);
      point.multiplyScalar(shell);
      const x = .85*point.x + .019*Math.sin(41*t+phase);
      const y = .90*point.y + .21*x;
      const z = .87*point.z;
      const intensity = .45 + .55 * Math.abs(Math.sin(17*t+phase));
      deposit(x, y, z, color, width, strength * intensity);
      const vertex = [x / 2, y / 2, z / 2];
      if (previous && intensity > .58) {
        positions.push(...previous, ...vertex);
        const light = color.map(value => value * intensity / 255);
        colors.push(...light, ...light);
      }
      previous = vertex;
    }
  }
  for (const [index, node] of nodes.entries()) {
    const neighbors = nodes.map((point, i) => ({ point, i, distance: node.distanceToSquared(point) }))
      .filter(({ i }) => i !== index).sort((a, b) => a.distance - b.distance).slice(0, 4);
    const radius = .59 + .37 * random();
    const color = radius > .79 ? (random() > .48 ? gold : copper) : (random() > .40 ? cyan : crest);
    for (const neighbor of neighbors) {
      if (neighbor.i > index && random() > .23) trace(node, neighbor.point, radius, color, .58 + .53*random(), .22 + .31*random());
    }
    branch.copy(node).lerp(neighbors[0].point, .23 + .75*random()).add(new Vector3(.10, -.06, .04)).normalize();
    trace(node, branch, Math.min(.97, radius + .08), color, .53 + .34*random(), .14 + .26*random());
  }
  return makeFilamentLines(positions, colors, .24);
}

export function bakeNebulaTexels(model) {
  const texels = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE * 4);
  const rgba = new Uint8Array(4);
  for (let z = 0; z < SIZE; z++) {
    const column = z % TILES * SIZE;
    const row = Math.floor(z / TILES) * SIZE;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        sampleField(model, 2*x/(SIZE-1)-1, 2*y/(SIZE-1)-1, 2*z/(SIZE-1)-1, rgba);
        texels.set(rgba, 4 * ((row + y)*ATLAS_SIZE + column + x));
      }
    }
  }
  return texels;
}

function volumeTexture(texels) {
  const texture = new DataTexture(texels, ATLAS_SIZE, ATLAS_SIZE, RGBAFormat);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = `
  varying vec3 vLocalPosition;
  void main() {
    vLocalPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  uniform sampler2D uVolume;
  uniform sampler2D uDetail;
  uniform vec4 uDetailUv;
  uniform vec3 uExtent;
  uniform float uDetailStrength;
  uniform float uDetailDepth;
  uniform vec3 uCamera;
  uniform float uOpacity;
  uniform float uSampleCount;
  uniform float uExposure;
  varying vec3 vLocalPosition;
  vec4 readSlice(vec2 xy, float slice) {
    vec2 tile = vec2(mod(slice, ${TILES}.0), floor(slice / ${TILES}.0));
    return texture2D(uVolume, (tile * ${SIZE}.0 + 0.5 + xy * ${SIZE - 1}.0) / ${ATLAS_SIZE}.0);
  }
  vec4 readVolume(vec3 point) {
    vec3 uv = clamp(point + 0.5, 0.0, 1.0);
    float z = uv.z * ${SIZE - 1}.0;
    return mix(readSlice(uv.xy, floor(z)), readSlice(uv.xy, min(${SIZE - 1}.0, floor(z) + 1.0)), fract(z));
  }
  void main() {
    if (uOpacity <= 0.0) discard;
    vec3 ray = normalize(vLocalPosition - uCamera);
    vec3 inverseRay = 1.0 / (max(abs(ray), vec3(0.00001)) * mix(vec3(-1.0), vec3(1.0), step(vec3(0.0),ray)));
    vec3 first = (-0.5 - uCamera) * inverseRay;
    vec3 last = (0.5 - uCamera) * inverseRay;
    vec3 nearFace = min(first,last);
    vec3 farFace = max(first,last);
    float entry = max(0.0, max(nearFace.x, max(nearFace.y, nearFace.z)));
    float exitPoint = min(farFace.x, min(farFace.y, farFace.z));
    if (exitPoint <= entry) discard;
    float stride = (exitPoint - entry) / uSampleCount;
    float jitter = 0.22 + 0.56 * fract(dot(floor(gl_FragCoord.xy), vec2(0.754877, 0.569841)));
    vec3 color = vec3(0.0);
    float transmission = 1.0;
    for (int i = 0; i < 64; i++) {
      if (float(i) >= uSampleCount) break;
      vec4 sampleValue = readVolume(uCamera + ray * (entry + (float(i) + jitter) * stride));
      float alpha = 1.0 - exp(-sampleValue.a * stride * 7.0);
      color += transmission * alpha * sampleValue.rgb;
      transmission *= 1.0 - alpha;
      if (transmission < 0.015) break;
    }
    float alpha = 1.0 - transmission;
    if (alpha < 0.012) discard;
    vec3 surfaceColor = color * uExposure / alpha;
    if (uDetailStrength > 0.0) {
      vec3 viewRay = normalize(ray * uExtent);
      float alignment = smoothstep(0.32, 0.84, abs(viewRay.z));
      if (alignment > 0.0) {
        float plane = (uDetailDepth - uCamera.z) * inverseRay.z;
        vec2 uv = (uCamera.xy + ray.xy * clamp(plane, entry, exitPoint)) * uDetailUv.xy + uDetailUv.zw;
        float detail = texture2D(uDetail, uv).r - 0.5;
        surfaceColor *= 1.0 + detail * uDetailStrength * alignment;
      }
    }
    surfaceColor /= max(1.0, max(surfaceColor.r, max(surfaceColor.g, surfaceColor.b)));
    gl_FragColor = vec4(surfaceColor, alpha * uOpacity);
    #include <encodings_fragment>
  }
`;

export function createNebulaVolume(system, texels = bakeNebulaTexels(system.model)) {
  const filaments = system.model === "crab" ? addCrabFilaments(texels)
    : ["helix", "ant"].includes(system.model) ? decorativeFilaments(system.model) : null;
  const texture = volumeTexture(texels);
  const detail = photographicDetail[system.model];
  const mesh = new Mesh(new BoxGeometry(), new ShaderMaterial({
    uniforms: {
      uDetail: { value: texture },
      uDetailUv: { value: new Vector4(...(detail ? [...detail.scale, ...detail.center] : [1, 1, .5, .5])) },
      uDetailStrength: { value: 0 },
      uDetailDepth: { value: detail?.depth ?? 0 },
      uExtent: { value: new Vector3().fromArray(system.halfExtentPc) },
      uVolume: { value: texture }, uCamera: { value: new Vector3() }, uSampleCount: { value: 48 }, uOpacity: { value: 0 }, uExposure: { value: system.model === "crab" ? 1.35 : 1.20 },
    },
    vertexShader, fragmentShader, side: BackSide, transparent: true, depthWrite: false, toneMapped: false,
  }));
  mesh.name = system.name;
  mesh.renderOrder = 2;
  const displayScale = system.parentId === "galaxy:milky-way" && system.orionLevel !== "complex" ? NEBULA_DISPLAY_SCALE : 1;
  mesh.scale.fromArray(system.halfExtentPc).multiplyScalar(2 * displayScale);
  mesh.frustumCulled = false;
  if (filaments) mesh.add(filaments);
  if (detail && typeof document !== "undefined") {
    new TextureLoader().load(assetUrl(`assets/nebula-detail/${detail.image}.png`), photo => {
      if (mesh.userData.disposed) {
        photo.dispose();
        return;
      }
      mesh.material.uniforms.uDetail.value = photo;
      mesh.material.uniforms.uDetailStrength.value = detail.strength;
    }, undefined, () => {
      // The procedural volume is usable without its supplemental texture.
    });
  }
  return mesh;
}

export function setNebulaOpacity(mesh, opacity) {
  mesh.material.uniforms.uOpacity.value = opacity;
  for (const detail of mesh.children) {
    if (detail.userData.detailOpacity !== undefined) {
      detail.material.opacity = opacity * detail.userData.detailOpacity;
    }
  }
}

export function disposeNebulaVolume(mesh) {
  mesh.userData.disposed = true;
  mesh.removeFromParent();
  for (const child of mesh.children) {
    child.geometry.dispose();
    child.material.dispose();
  }
  mesh.geometry.dispose();
  const { uDetail, uVolume } = mesh.material.uniforms;
  if (uDetail.value !== uVolume.value) uDetail.value.dispose();
  uVolume.value.dispose();
  mesh.material.dispose();
}

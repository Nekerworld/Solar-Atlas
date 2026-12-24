import * as THREE from "three";
import { G } from "../../data/sandbox/presets";
import { cloudPeriod, createCloud, createDebris } from "./clouds";

// GPU 시험 입자: 위치와 속도를 실수 텍스처에 담고 셰이더로 적분한다. 입자는 모든 무거운 천체의 중력을 받지만
// 서로 끌어당기지는 않는다(제한 다체 문제). 그래서 입자 수가 늘어도 물리 엔진은 느려지지 않는다.
//
// 좌표는 주인 천체 기준이다. 태양에서 1 AU 떨어진 행성의 고리도 float32로 떨리지 않는다.
// 적분은 시간을 거꾸로 돌려도 같은 길을 되짚으므로, 되감기는 음수 시간으로 적분해서 처리한다.
const ATTRACTORS = 16;
const PER_ORBIT = 36; // 가장 빠른 궤도 한 바퀴를 이만큼 나눈다
const MAX_PASSES = 24; // 한 프레임에 나눠 계산하는 횟수의 상한
const REWIND_PASSES = 900;
const MAX_DEBRIS = 5;

const SIDE = { "super-low": 112, low: 176, balanced: 300, high: 384 };
const DEBRIS_SIDE = { "super-low": 56, low: 96, balanced: 176, high: 224 };

const STEP_VERTEX = `
  void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const STEP_FRAGMENT = `
  layout(location = 0) out vec4 outPosition;
  layout(location = 1) out vec4 outVelocity;
  uniform highp sampler2D positions;
  uniform highp sampler2D velocities;
  uniform vec4 attractors[${ATTRACTORS}]; // 주인 기준 위치, G·질량
  uniform vec2 shapes[${ATTRACTORS}];     // 헤일로 크기², 반지름
  uniform int count;
  uniform float dt;
  uniform vec3 frameKick;  // 이 구간에 주인 천체의 속도가 바뀐 양
  uniform vec3 shiftPosition;
  uniform vec3 shiftVelocity;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy);
    vec4 p = texelFetch(positions, at, 0);
    vec4 v = texelFetch(velocities, at, 0);
    p.xyz += shiftPosition;
    v.xyz += shiftVelocity;
    if (p.w > 0.0) {
      vec3 x = p.xyz + v.xyz * dt * 0.5;
      vec3 pull = vec3(0.0);
      for (int i = 0; i < count; i++) {
        vec3 d = attractors[i].xyz - x;
        float gm = attractors[i].w;
        float r2 = dot(d, d);
        // 한 걸음에 다 담을 수 없을 만큼 가파른 곳은 무디게 해서 입자가 튕겨 나가지 않게 한다
        float s = max(r2, pow(gm * dt * dt, 0.6666667)) + shapes[i].x;
        pull += d * (gm / (s * sqrt(s)));
        if (r2 < shapes[i].y * shapes[i].y) p.w = 0.0;
      }
      v.xyz += pull * dt - frameKick;
      p.xyz = x + v.xyz * dt * 0.5;
    }
    outPosition = p;
    outVelocity = v;
  }`;

// 종류마다 색: 색 섞임(look.x)이 0이면 앞 색, 1이면 뒤 색. 2는 붉은 성운
const PALETTES = {
  galaxy: ["#ffd3a1", "#9ec3ff"], elliptical: ["#ffcb95", "#ffe3c2"], ring: ["#d8c6a6", "#8f8273"], belt: ["#b7a68f", "#7d7264"], debris: ["#d6c3ab", "#948877"],
};
// 별(은하)은 빛을 더하고, 고리·파편은 그대로 덮어 그린다
const GLOWS = { galaxy: true, elliptical: true };
// 입자 하나의 크기(구름 바깥 반지름에 대한 비율)와 밝기, 화면에서 가장 크게 보일 픽셀
const STYLE = {
  galaxy: { size: 0.0062, light: 0.5, most: 90 }, elliptical: { size: 0.006, light: 0.26, most: 40 },
  ring: { size: 0.0036, light: 0.8, most: 7, faint: 0.5 }, belt: { size: 0.0014, light: 0.55, most: 5, faint: 0.32 }, debris: { size: 0.016, light: 1, most: 7, faint: 0.7 },
};

const DRAW_VERTEX = `
  uniform highp sampler2D positions;
  uniform vec3 look0;
  uniform vec3 look1;
  uniform float side;
  uniform float size;
  uniform float light;
  uniform float pixels;
  uniform float most;
  uniform float heat;
  uniform float glow;
  uniform float faint;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    int id = gl_VertexID;
    int width = int(side);
    vec4 p = texelFetch(positions, ivec2(id % width, id / width), 0);
    if (p.w <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p.xyz, 1.0);
    // 원근·평면 카메라 모두에 맞는 화면 크기
    float px = position.y * size * projectionMatrix[1][1] * pixels * 0.5 / max(gl_Position.w, 1e-9);
    float least = glow > 0.5 ? 1.5 : 1.4;
    gl_PointSize = clamp(px, least, most);
    // 최소 크기로 키운 점은 그만큼 옅게 그려 멀리서도 전체 밝기가 같다
    float shrink = min(1.0, px / least);
    vec3 tint = position.x > 1.5 ? vec3(1.0, 0.36, 0.44) : mix(look0, look1, clamp(position.x, 0.0, 1.0));
    vColor = tint * position.z * light;
    // 달아오른 파편: 조각마다 식는 빠르기가 달라 노랑·주황·검붉은 색이 섞인다
    float warm = pow(heat, 0.35 + 2.4 * fract(position.x * 7.3));
    vColor = mix(vColor, mix(vec3(0.55, 0.09, 0.02), vec3(2.6, 1.25, 0.42), warm * warm), min(1.0, warm * 1.5));
    vAlpha = glow > 0.5 ? mix(0.35, 1.0, shrink) * min(1.0, shrink + 0.25) : max(faint, shrink);
  }`;
const DRAW_FRAGMENT = `
  uniform float opacity;
  uniform float glow;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float d = dot(c, c);
    if (d > 1.0) discard;
    float a = glow > 0.5 ? exp(-d * 3.2) * (1.0 - d) : 1.0 - smoothstep(0.55, 1.0, d);
    a *= vAlpha * opacity;
    gl_FragColor = glow > 0.5 ? vec4(vColor * a, 0.0) : vec4(vColor, a);
  }`;

const hermite = (a, b, span, s, axis) => {
  const s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * a.position[axis] + (s3 - 2 * s2 + s) * span * a.velocity[axis] +
    (3 * s2 - 2 * s3) * b.position[axis] + (s3 - s2) * span * b.velocity[axis];
};

export function createParticles(renderer, scene, quality) {
  const supported = renderer.capabilities.isWebGL2 && Boolean(renderer.extensions.get("EXT_color_buffer_float"));
  const groups = [];
  const screen = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const attractors = Array.from({ length: ATTRACTORS }, () => new THREE.Vector4());
  const shapes = Array.from({ length: ATTRACTORS }, () => new THREE.Vector2());
  const advance = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: STEP_VERTEX, fragmentShader: STEP_FRAGMENT, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
    uniforms: { positions: { value: null }, velocities: { value: null }, attractors: { value: attractors }, shapes: { value: shapes }, count: { value: 0 },
      dt: { value: 0 }, frameKick: { value: new THREE.Vector3() }, shiftPosition: { value: new THREE.Vector3() }, shiftVelocity: { value: new THREE.Vector3() } },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), advance);
  quad.frustumCulled = false;
  screen.add(quad);
  let before = new Map(); // 지난 프레임의 천체 상태
  let clock = null;
  let restored = false;

  function target(side) {
    const made = new THREE.WebGLMultipleRenderTargets(side, side, 2);
    for (const texture of made.texture) {
      Object.assign(texture, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    }
    made.depthBuffer = false;
    return made;
  }
  function dataTexture(array, side) {
    const texture = new THREE.DataTexture(array, side, side, THREE.RGBAFormat, THREE.FloatType);
    texture.needsUpdate = true;
    return texture;
  }

  function add(kind, body, side, data, extra) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(data.look, 3));
    const glow = Boolean(GLOWS[kind]);
    const [first, second] = PALETTES[kind];
    const style = STYLE[kind];
    const material = new THREE.ShaderMaterial({
      vertexShader: DRAW_VERTEX, fragmentShader: DRAW_FRAGMENT, transparent: true, depthWrite: false,
      ...(glow ? { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } : {}),
      uniforms: { positions: { value: null }, look0: { value: new THREE.Color(extra.color ?? first) }, look1: { value: new THREE.Color(second) },
        side: { value: side }, size: { value: style.size * extra.outer }, light: { value: style.light * (glow ? extra.gain : 1) }, pixels: { value: 1 }, most: { value: style.most },
        heat: { value: 0 }, glow: { value: glow ? 1 : 0 }, faint: { value: style.faint ?? 0 }, opacity: { value: 1 } },
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = glow ? 1 : 2;
    scene.add(points);
    const group = { kind, ids: [body.id], points, material, side, inner: extra.inner, halo: body.halo ?? 0,
      from: { positions: dataTexture(data.position, side), velocities: dataTexture(data.velocity, side) }, targets: null, turn: 0,
      frame: { position: body.position.slice(), velocity: body.velocity.slice() }, frameId: body.id, age: 0, life: 1, orbit: extra.orbit ?? 0,
      carry: null, ...extra.state };
    material.uniforms.positions.value = group.from.positions;
    groups.push(group);
    return group;
  }

  function remove(group) {
    groups.splice(groups.indexOf(group), 1);
    group.points.removeFromParent();
    group.points.geometry.dispose();
    group.material.dispose();
    group.targets?.forEach(item => item.dispose());
    group.from?.positions.dispose();
    group.from?.velocities.dispose();
  }

  // 지금 읽을 텍스처: 처음에는 CPU가 만든 배치, 그다음부터는 마지막으로 그린 렌더 타깃
  const current = group => group.targets && group.moved ? group.targets[group.turn].texture : [group.from.positions, group.from.velocities];

  function pass(group, dt) {
    group.targets ??= [target(group.side), target(group.side)];
    const [positions, velocities] = current(group);
    const next = group.moved ? 1 - group.turn : 0;
    advance.uniforms.positions.value = positions;
    advance.uniforms.velocities.value = velocities;
    advance.uniforms.dt.value = dt;
    renderer.setRenderTarget(group.targets[next]);
    renderer.render(screen, camera);
    group.turn = next;
    if (!group.moved && group.from) {
      group.from.positions.dispose();
      group.from.velocities.dispose();
      group.from = null;
    }
    group.moved = true;
    advance.uniforms.shiftPosition.value.set(0, 0, 0);
    advance.uniforms.shiftVelocity.value.set(0, 0, 0);
  }

  // 이 구름에 가장 크게 영향을 주는 천체들
  function pullers(bodies, frame) {
    const solid = bodies.filter(body => !body.particle);
    if (solid.length <= ATTRACTORS) return solid;
    const score = body => body.mass / (body.position.reduce((sum, value, axis) => sum + (value - frame[axis]) ** 2, 0) + 1e-9);
    return solid.map(body => ({ body, value: score(body) })).sort((a, b) => b.value - a.value).slice(0, ATTRACTORS).map(item => item.body);
  }

  function integrate(group, bodies, owner, span) {
    const from = group.frame;
    // 주인 천체가 사라졌으면 마지막 속도로 흘러간다고 본다
    const to = owner ?? { position: from.position.map((value, axis) => value + from.velocity[axis] * span), velocity: from.velocity.slice() };
    const mass = owner?.mass ?? 0;
    const period = group.period = mass ? cloudPeriod(mass, group.kind === "debris" ? 0 : group.halo, group.inner) : Infinity;
    const longest = Math.min(period / PER_ORBIT, Math.abs(span) || 1);
    const wanted = Math.max(1, Math.ceil(Math.abs(span) / longest));
    const passes = Math.min(wanted, span < 0 ? REWIND_PASSES : MAX_PASSES);
    group.strained = wanted > passes * 1.5;
    const list = pullers(bodies, to.position);
    const old = list.map(body => before.get(body.id) ?? body);
    const { shiftPosition, shiftVelocity, frameKick } = advance.uniforms;
    advance.uniforms.count.value = list.length;
    list.forEach((body, i) => shapes[i].set((body.halo ?? 0) ** 2, body.halo ? 0 : body.radius));
    shiftPosition.value.set(0, 0, 0);
    shiftVelocity.value.set(0, 0, 0);
    if (group.carry) {
      // 합체로 주인이 바뀐 순간: 새 주인 기준 좌표로 옮긴다
      shiftPosition.value.fromArray(group.carry.position);
      shiftVelocity.value.fromArray(group.carry.velocity);
      group.carry = null;
    }
    const dt = span / passes;
    frameKick.value.set(...to.velocity.map((value, axis) => (value - from.velocity[axis]) / passes));
    for (let step = 0; step < passes; step++) {
      const s = (step + 0.5) / passes;
      list.forEach((body, i) => {
        const own = axis => hermite(from, to, span, s, axis);
        const at = axis => body === owner ? 0 : hermite(old[i], body, span, s, axis) - own(axis);
        attractors[i].set(at(0), at(1), at(2), G * body.mass);
      });
      pass(group, dt);
    }
    group.frame = { position: to.position.slice(), velocity: to.velocity.slice() };
  }

  function ownerOf(group, bodies, span) {
    const owner = bodies.find(body => group.ids.includes(body.id));
    if (owner && owner.id !== group.frameId) {
      group.frameId = owner.id;
      // 합쳐진 천체의 자리와 속도는 원래 주인과 다르다. 입자는 제자리에 두고 기준만 옮긴다
      // 되감을 때는 합쳐진 자리에서 거슬러 가므로 위치 차이를 두지 않는다
      const start = span > 0 ? owner.position.map((value, axis) => value - owner.velocity[axis] * span) : group.frame.position.slice();
      group.carry = { position: start.map((value, axis) => group.frame.position[axis] - value),
        velocity: owner.velocity.map((value, axis) => group.frame.velocity[axis] - value) };
      group.frame = { position: start, velocity: owner.velocity.slice() };
    }
    return owner;
  }

  function populate(body) {
    const side = SIDE[quality] ?? SIDE.balanced;
    const count = side * side;
    const { cloud } = body;
    // 입자 수가 품질마다 달라도 은하 전체 밝기는 비슷하게
    add(cloud.type, body, side, createCloud(cloud, body, count), { inner: cloud.inner, outer: cloud.outer, color: cloud.color, gain: Math.min(2.6, 90000 / count) });
  }

  return {
    supported,
    get count() { return groups.reduce((sum, group) => sum + group.side ** 2, 0); },
    // 재생 한 프레임에 흘러도 되는 시간(년). 입자가 궤도를 제대로 그릴 수 있는 한계다
    reach() {
      let least = Infinity;
      for (const group of groups) if (group.kind !== "debris" && group.period) least = Math.min(least, group.period / PER_ORBIT * MAX_PASSES);
      return least;
    },
    // 충돌·합체로 천체 번호가 바뀌면 구름도 새 천체를 따른다
    adopt(oldIds, id) {
      for (const group of groups) if (oldIds.some(old => group.ids.includes(old))) group.ids.push(id);
    },
    debris(body, impact, seed) {
      if (!supported) return false;
      const old = groups.filter(group => group.kind === "debris");
      if (old.length >= MAX_DEBRIS) remove(old[0]);
      const side = Math.max(24, Math.round((DEBRIS_SIDE[quality] ?? 112) * Math.min(1, 0.45 + Math.cbrt(impact.ratio) * 0.6)));
      add("debris", body, side, createDebris({ mass: body.mass, radius: body.radius, direction: impact.direction, relative: impact.relative, ratio: impact.ratio, seed }, side * side),
        { inner: body.radius, outer: body.radius, gain: 1, state: { born: clock } });
      return true;
    },
    update(bodies, time, { origin, height, dt, hides, calm }) {
      if (!supported) return;
      for (const body of bodies) if (body.cloud && !groups.some(group => group.ids.includes(body.id))) populate(body);
      if (!groups.length) {
        clock = time;
        return;
      }
      const span = clock === null ? 0 : time - clock;
      const previous = renderer.getRenderTarget();
      for (const group of groups.slice()) {
        const owner = ownerOf(group, bodies, span);
        if (restored && (!owner || group.born > time)) {
          remove(group);
          continue;
        }
        if (span) integrate(group, bodies, owner, span);
        else if (owner) group.frame = { position: owner.position.slice(), velocity: owner.velocity.slice() }; // 멈춘 채 천체를 옮기면 구름도 함께 옮긴다
        const { uniforms } = group.material;
        // 주인을 지웠거나, 너무 빨라 궤도를 그릴 수 없는 파편은 서서히 사라진다
        if (!owner || group.kind === "debris" && group.strained && span) group.life -= dt / (owner ? 1.2 : 6);
        if (group.kind === "debris" && group.period) {
          group.age += Math.abs(span) / group.period;
          uniforms.heat.value = Math.exp(-group.age / 2.2);
          if (group.age > 160) group.life -= dt / 4;
        }
        if (group.life <= 0) {
          remove(group);
          continue;
        }
        const hidden = group.kind === "debris" && hides(group.frameId);
        group.show = Math.min(1, (group.show ?? (group.kind === "debris" ? 0 : 1)) + dt / 0.4);
        if (hidden) group.show = 0;
        group.points.visible = !hidden;
        uniforms.opacity.value = Math.max(0, Math.min(1, group.life)) * (calm ? 1 : group.show);
        uniforms.positions.value = current(group)[0];
        uniforms.pixels.value = height;
        group.points.position.set(group.frame.position[0] - origin.x, group.frame.position[1] - origin.y, group.frame.position[2] - origin.z);
      }
      renderer.setRenderTarget(previous);
      restored = false;
      clock = time;
      before = new Map(bodies.map(body => [body.id, { position: body.position.slice(), velocity: body.velocity.slice() }]));
    },
    // keep: 되감기·되돌리기. 입자는 남겨 두고 다음 프레임에 그 시각까지 거꾸로 적분한다
    clear(keep = false) {
      if (keep) {
        restored = true;
        return;
      }
      groups.slice().forEach(remove);
      before = new Map();
      clock = null;
    },
    dispose() {
      groups.slice().forEach(remove);
      advance.dispose();
      quad.geometry.dispose();
    },
  };
}

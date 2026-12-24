import * as THREE from "three";

// 충돌 연출: 물리는 합체·파편만 정하고, 화면에서는 섬광 → 파편 분출 → 충격파 → 녹은 표면이 식는 과정을 실시간으로 재생한다.

const NOISE = `
  float iHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float iNoise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(iHash(i), iHash(i + vec3(1, 0, 0)), f.x), mix(iHash(i + vec3(0, 1, 0)), iHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(iHash(i + vec3(0, 0, 1)), iHash(i + vec3(1, 0, 1)), f.x), mix(iHash(i + vec3(0, 1, 1)), iHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float iFbm(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * iNoise(p); p *= 2.03; a *= 0.5; } return v; }
`;

// 행성 재질에 충돌 흔적을 덧입힌다. 표면 무늬 자체는 planetSurface.js가 SURFACE 자리에 넣는다.
// scar: 식은 뒤 남는 그을린 용암 지각(질량비만큼, 충돌 방향에서 넓게) · heat: 막 합쳐진 직후 녹아 빛나는 정도
export function patchImpactSurface(material) {
  const uniforms = {
    impactHeat: { value: 0 }, impactScar: { value: 0 },
    impactDir: { value: new THREE.Vector3(0, 1, 0) }, impactTime: { value: 0 },
    // 조석 늘어남: 주천체 방향(물체 좌표)으로 양쪽이 길쭉해진다
    impactStretch: { value: 0 }, impactStretchDir: { value: new THREE.Vector3(1, 0, 0) },
    // 가스 행성: 깨질 껍질 대신 대기가 휘저어지고 달아오른다
    // impactAge: 충돌 뒤 흐른 시뮬레이션 시간(년), impactColor: 떨어진 천체 색, impactSize: 질량비, impactPuff: 부풀어 오름
    impactGas: { value: 0 }, impactAge: { value: 1e3 }, impactColor: { value: new THREE.Color(0x6fd6e0) },
    impactSize: { value: 0 }, impactPuff: { value: 0 },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vImpactObj;\nuniform float impactStretch;\nuniform vec3 impactStretchDir;\nuniform float impactPuff;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vImpactObj = position;
        float iAlong = dot(position, impactStretchDir);
        transformed += impactStretchDir * iAlong * impactStretch;
        transformed -= (position - impactStretchDir * iAlong) * impactStretch * 0.3;
        transformed *= 1.0 + impactPuff;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vImpactObj;
        uniform float impactHeat; uniform float impactScar; uniform vec3 impactDir; uniform float impactTime;
        uniform float impactGas; uniform float impactAge; uniform vec3 impactColor; uniform float impactSize;
        ${NOISE}`)
      .replace("#include <map_fragment>", `
        vec3 iP = normalize(vImpactObj);
        float iNear = dot(iP, impactDir) * 0.5 + 0.5;
        // ── 가스 행성: 충돌 지점의 위도·경도 차이(띠를 따라 동서로 늘어나는 흔적)
        float iLat = asin(clamp(iP.y, -1.0, 1.0));
        float iLon = atan(iP.z, iP.x);
        float iLat0 = asin(clamp(impactDir.y, -1.0, 1.0));
        float iLon0 = atan(impactDir.z, impactDir.x);
        float iDLon = atan(sin(iLon - iLon0), cos(iLon - iLon0));
        float iDLat = iLat - iLat0;
        float iGasScar = impactGas * impactScar;
        float iSize = 0.12 + sqrt(impactSize) * 0.9;
        // 소용돌이: 충돌 지점 둘레로 띠를 비튼다(수년에 걸쳐 띠 흐름에 흡수)
        float iSwirlFade = exp(-impactAge / 1.5);
        float iR = length(vec2(iDLon * cos(iLat0), iDLat)) / (iSize * 1.4);
        float iTwist = iGasScar * iSwirlFade * 2.4 * exp(-iR * iR) * (1.0 + impactHeat);
        vec2 iSwirlUv = vec2(-iDLat, iDLon) * iTwist * 0.08;
        /* SURFACE */
        // 흡수된 천체의 색이 띠 사이에 줄무늬로 섞였다가 희석된다
        float iStreak = smoothstep(0.55, 0.9, sin(iLat * 46.0 + iFbm(iP * 4.0) * 5.0 + iTwist * 3.0) * 0.5 + 0.5);
        float iMixFade = exp(-impactAge / 3.0) * clamp(impactSize * 4.0, 0.0, 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, impactColor, impactGas * iStreak * iMixFade * (0.35 + 0.65 * iNear));
        // 검은 반점: 동서로 점점 늘어나며 몇 달에 걸쳐 흐려진다(슈메이커-레비 9 흔적)
        float iSpread = 1.0 + impactAge * 12.0;
        float iSpotD = pow(iDLon * cos(iLat0) / (iSize * iSpread), 2.0) + pow(iDLat / (iSize * 0.55), 2.0);
        float iSpotFade = exp(-impactAge / 0.4);
        float iSpot = exp(-iSpotD * 2.2) * iSpotFade * iGasScar * (0.75 + 0.5 * iFbm(iP * 9.0));
        float iRim = exp(-pow(sqrt(iSpotD) - 1.0, 2.0) * 6.0) * iSpotFade * iGasScar;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.2, 0.12), clamp(iRim * 0.5, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.04, 0.035), clamp(iSpot, 0.0, 0.9));
        // ── 암석 행성: 깨진 껍질
        float iRock = iFbm(iP * 5.0 + 1.7);
        float iCrack = 1.0 - smoothstep(0.0, 0.07, abs(iFbm(iP * 7.0 + vec3(impactTime * 0.02)) - 0.5));
        // 상처 범위: 충돌 방향에서 시작해 scar가 클수록 행성 전체로 번진다
        float iCover = smoothstep(1.0 - impactScar * 1.35, 1.05 - impactScar * 1.1, iNear + (iRock - 0.5) * 0.35);
        vec3 iCrust = mix(vec3(0.11, 0.09, 0.085), vec3(0.36, 0.3, 0.26), iRock);
        diffuseColor.rgb = mix(diffuseColor.rgb, iCrust, clamp(iCover * 0.92 + impactHeat * 0.7, 0.0, 1.0) * (1.0 - impactGas));`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float iHot = impactHeat * (0.3 + 0.7 * iNear * iNear);
        // 가스 행성: 구름 아래에서 붉은 열이 번지고, 행성 전체가 잠깐 밝아졌다 식는다
        float iCloud = iFbm(iP * 6.0 + vec3(0.0, impactTime * 0.05, 0.0));
        vec3 iGlow = mix(vec3(0.6, 0.12, 0.03), vec3(1.0, 0.6, 0.3), iHot);
        totalEmissiveRadiance += impactGas * (iGlow * iHot * (0.4 + 0.8 * iCloud) * 1.3 + vec3(1.0, 0.75, 0.55) * impactHeat * 0.12);
        // 암석 행성: 녹은 표면. 충돌 쪽이 가장 뜨겁고, 식어 갈수록 갈라진 틈만 붉게 남는다
        float iLava = clamp(iHot * 1.4 - (1.0 - iCrack) * (1.0 - impactHeat) * 0.9, 0.0, 1.0);
        vec3 iLavaColor = mix(vec3(0.55, 0.04, 0.0), vec3(1.0, 0.78, 0.35), clamp(iHot * 1.2 + iCrack * 0.2, 0.0, 1.0));
        totalEmissiveRadiance += (1.0 - impactGas) * iLavaColor * iLava * (0.72 + iCrack * 1.0);
        // 식은 뒤에도 깊은 틈에 남는 희미한 잔열
        totalEmissiveRadiance += (1.0 - impactGas) * vec3(0.5, 0.08, 0.0) * iCrack * iCover * impactScar * 0.12;`);
  };
  material.customProgramCacheKey = () => "sandbox-impact-surface";
  return uniforms;
}

function glowTexture(stops) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function streakTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 256, 0);
  gradient.addColorStop(0, "rgba(255,255,255,0)");
  gradient.addColorStop(0.5, "rgba(255,255,255,1)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 32);
  const fade = ctx.createLinearGradient(0, 0, 0, 32);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(0.5, "rgba(0,0,0,0)");
  fade.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 32);
  return new THREE.CanvasTexture(canvas);
}

const DEBRIS_VERTEX = `
  attribute vec3 dir;
  attribute vec4 motion; // x 속력, y 감속(되떨어짐), z 크기, w 수명
  uniform float time;
  uniform float scale;
  uniform float pixel;
  varying float vLife;
  varying float vHeat;
  void main() {
    float t = time;
    float life = clamp(t / motion.w, 0.0, 1.0);
    // 위로 솟구쳤다가 감속해 일부는 되떨어지고(표면 아래로는 가지 않음), 빠른 것은 그대로 우주로 흩어진다
    float r = 1.0 + motion.x * t - 0.5 * motion.y * t * t;
    r = max(r, 1.0);
    vec3 p = dir * r * scale;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vLife = life;
    vHeat = 1.0 - smoothstep(0.0, 0.8, life);
    float fall = r <= 1.0001 && t > 0.2 ? 0.0 : 1.0;
    gl_PointSize = max(1.2, motion.z * pixel * scale / -mv.z) * (1.0 - life * 0.6) * fall;
  }`;

const DEBRIS_FRAGMENT = `
  varying float vLife;
  varying float vHeat;
  uniform float opacity;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    vec3 hot = mix(vec3(1.0, 0.95, 0.85), vec3(1.0, 0.55, 0.18), smoothstep(0.0, 0.35, 1.0 - vHeat));
    vec3 color = mix(vec3(0.45, 0.12, 0.05), hot, vHeat);
    float a = (1.0 - smoothstep(0.1, 0.25, d)) * (1.0 - vLife) * opacity;
    gl_FragColor = vec4(color * (0.6 + vHeat), a);
  }`;

export function createImpactEffects(scene) {
  const flashTexture = glowTexture([[0, "rgba(255,255,255,1)"], [0.18, "rgba(255,240,215,0.9)"], [0.45, "rgba(255,150,70,0.35)"], [1, "rgba(255,90,30,0)"]]);
  const emberTexture = glowTexture([[0, "rgba(255,190,120,0.9)"], [0.5, "rgba(255,90,30,0.3)"], [1, "rgba(120,20,0,0)"]]);
  const streak = streakTexture();
  const shellGeometry = new THREE.RingGeometry(0.82, 1, 96, 1);
  const waveGeometry = new THREE.RingGeometry(0.955, 1, 128, 1);
  const effects = [];
  const heats = new Map(); // 합쳐진 천체 id → 녹은 정도(실시간으로 식는다)
  let shake = 0;

  function additive(map, color, opacity = 1) {
    return new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
  }

  function debris(count, direction, spread) {
    const dirs = new Float32Array(count * 3);
    const motion = new Float32Array(count * 4);
    const axis = direction.clone().normalize();
    const temp = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      // 충돌 쪽으로 몰린 분출 원뿔 + 행성 전체로 흩어지는 약한 분출
      const jet = Math.random() < 0.72;
      temp.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      if (jet) temp.multiplyScalar(spread).add(axis).normalize();
      dirs.set([temp.x, temp.y, temp.z], i * 3);
      const fast = Math.random() < 0.3;
      const speed = (jet ? 2.2 : 1.1) * (0.35 + Math.random() ** 2 * 1.6) * (fast ? 1.8 : 1);
      motion.set([speed, fast ? speed * 0.15 : speed * (0.55 + Math.random() * 0.5), 0.6 + Math.random() * 1.6, 2.6 + Math.random() * 3.4], i * 4);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("dir", new THREE.BufferAttribute(dirs, 3));
    geometry.setAttribute("motion", new THREE.BufferAttribute(motion, 4));
    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, scale: { value: 1 }, pixel: { value: 600 }, opacity: { value: 1 } },
      vertexShader: DEBRIS_VERTEX, fragmentShader: DEBRIS_FRAGMENT,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    return points;
  }

  // 충돌 섬광 조명은 처음부터 2개를 장면에 두고 돌려 쓴다.
  // three.js는 조명 개수가 바뀌면 조명을 받는 모든 재질(행성 표면 셰이더 전부)을 다시 컴파일한다.
  // 예전에는 충돌마다 PointLight를 더하고 빼서, 충돌할 때마다 1~2초씩 화면이 멈췄다
  const lights = [0, 1].map(() => {
    const light = new THREE.PointLight(0xffa060, 0, 0, 2);
    scene.add(light);
    return light;
  });
  function dispose(effect) {
    effect.group.removeFromParent();
    // 재질은 dispose하지 않는다: 같은 종류의 재질이 하나도 남지 않으면 three.js가 셰이더 프로그램을 지워
    // 다음 충돌 때 다시 컴파일한다(작은 멈춤의 원인). 재질 객체 자체는 가비지 컬렉터가 거둔다
    effect.group.traverse(object => {
      if (object.geometry && object.geometry !== shellGeometry && object.geometry !== waveGeometry) object.geometry.dispose();
    });
  }

  return {
    // strength 0~1: 섬광·파편 양·충격파·흔들림 규모 / direction: 합쳐진 천체 중심에서 충돌 지점 방향(월드)
    spawn({ id, position, direction, strength, quality = "high", size, followId = null, followFrom = null, sparks = 1 }) {
      const group = new THREE.Group();
      group.position.copy(position);
      const core = new THREE.Sprite(additive(flashTexture, 0xffffff));
      const glow = new THREE.Sprite(additive(emberTexture, 0xff8a40, 0.9));
      const streakA = new THREE.Sprite(additive(streak, 0xffd9b0, 0.9));
      const streakB = new THREE.Sprite(additive(streak, 0xffb070, 0.5));
      streakB.material.rotation = Math.PI / 2;
      // 충격파: 충돌 방향에 수직인 고리가 표면을 타고 퍼지고, 화면을 향한 고리가 하나 더 번진다
      const shell = new THREE.Mesh(shellGeometry, new THREE.MeshBasicMaterial({
        color: 0xffc58f, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      }));
      shell.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
      const wave = new THREE.Mesh(waveGeometry, shell.material.clone());
      wave.material.color.set(0x9fd8ff);
      // 충돌 파편 입자 기본치를 super-low 600개로 축소한다.
      const baseCount = quality === "super-low" ? 600 : (quality === "low" ? 1500 : 6000);
      const count = Math.round(baseCount * (0.35 + strength * 0.65) * sparks);
      const spray = debris(count, direction, 0.45 + strength * 0.5);
      group.add(spray, shell, wave, glow, core, streakA, streakB);
      scene.add(group);
      const effect = { id, size, followId, offset: followFrom ? position.clone().sub(followFrom) : null, group, core, glow, streakA, streakB, shell, wave, spray, strength, start: performance.now(), direction: direction.clone().normalize() };
      effects.push(effect);
      while (effects.length > 6) dispose(effects.shift());
      if (id != null) heats.set(id, { value: Math.min(1, 0.45 + strength * 0.8), direction: effect.direction });
      shake = Math.max(shake, 0.15 + strength * 0.85);
    },
    heatOf(id) { return heats.get(id); },
    // 원점 이동(부동소수 보정) 때 함께 옮긴다
    shift(offset) { effects.forEach(effect => effect.group.position.sub(offset)); },
    // 매 프레임: locate(id)는 합쳐진 천체의 현재 위치와 화면상 반지름을 돌려준다
    update(camera, height, locate, dt) {
      const now = performance.now();
      for (const [id, heat] of heats) {
        heat.value *= Math.exp(-dt / 7);
        if (heat.value < 0.004) heats.delete(id);
      }
      for (let i = effects.length - 1; i >= 0; i--) {
        const effect = effects[i];
        const t = (now - effect.start) / 1000;
        if (t > 7) {
          dispose(effect);
          effects.splice(i, 1);
          continue;
        }
        const target = effect.id != null ? locate(effect.id) : null;
        if (target) effect.group.position.copy(target.position);
        else if (effect.followId != null) {
          // 로슈 붕괴처럼 사라진 천체 자리의 연출은 주천체를 따라 움직인다
          const anchor = locate(effect.followId);
          if (anchor) effect.group.position.copy(anchor.position).add(effect.offset);
        }
        const size = target?.radius ?? effect.size ?? 1;
        effect.size = size;
        const s = effect.strength;
        const distance = camera.position.distanceTo(effect.group.position);
        // 멀리서 봐도 보이도록 화면 크기 하한
        const floor = distance * (camera.isOrthographicCamera ? 0 : 0.012);
        const base = Math.max(size, floor);
        const flash = Math.exp(-t * 3.2);
        effect.core.scale.setScalar(base * (2.5 + 9 * s) * (0.4 + 0.6 * flash) * Math.min(1, t * 20 + 0.3));
        effect.core.material.opacity = flash;
        effect.glow.scale.setScalar(base * (5 + 10 * s) * (1 + t * 0.4));
        effect.glow.material.opacity = 0.85 * Math.exp(-t * 0.9);
        const streakLength = base * (14 + 30 * s) * (0.5 + 0.5 * flash);
        effect.streakA.scale.set(streakLength, base * 0.9, 1);
        effect.streakB.scale.set(streakLength * 0.55, base * 0.6, 1);
        effect.streakA.material.opacity = 0.9 * flash;
        effect.streakB.material.opacity = 0.5 * flash;
        const wave = 1 - Math.exp(-t * 1.6);
        effect.shell.scale.setScalar(size * (1.02 + wave * (3 + 6 * s)));
        effect.shell.material.opacity = 0.75 * (1 - wave) ** 1.5;
        effect.wave.quaternion.copy(camera.quaternion);
        effect.wave.scale.setScalar(base * (1 + (1 - Math.exp(-t * 0.9)) * (6 + 12 * s)));
        effect.wave.material.opacity = 0.35 * Math.exp(-t * 0.8);
        effect.lightLevel = (2 + 6 * s) * flash;
        const u = effect.spray.material.uniforms;
        u.time.value = t;
        u.scale.value = size;
        u.pixel.value = height * 0.04;
        u.opacity.value = Math.min(1, (7 - t) / 1.5);
      }
      // 가장 밝은 섬광 두 개에 고정 조명을 붙인다(나머지는 꺼 둔다)
      const bright = effects.filter(effect => effect.lightLevel > 0.01).sort((a, b) => b.lightLevel - a.lightLevel);
      lights.forEach((light, i) => {
        const effect = bright[i];
        light.intensity = effect ? effect.lightLevel : 0;
        if (effect) {
          light.position.copy(effect.group.position);
          light.distance = effect.size * 60;
        }
      });
      shake *= Math.exp(-dt / 0.35);
      return shake < 0.002 ? 0 : shake;
    },
    clear() {
      effects.splice(0).forEach(dispose);
      heats.clear();
      shake = 0;
    },
    dispose() {
      this.clear();
      flashTexture.dispose();
      emberTexture.dispose();
      streak.dispose();
      shellGeometry.dispose();
      waveGeometry.dispose();
      lights.forEach(light => light.removeFromParent());
    },
  };
}

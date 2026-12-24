import * as THREE from "three";

// 충돌 연출: 물리는 닿는 순간 하나로 합치지만, 화면에서는 합쳐지기 전 두 천체(옛 메시)를
// 잠시 더 붙잡아 파고들고·뒤섞이고·삼켜지는 과정을 보여 준 뒤 합쳐진 천체로 넘긴다.
// 실제 SPH가 아니라 충돌 종류별로 관측·시뮬레이션에서 알려진 모습을 따라 그리는 연출이다.
//  - 암석↔암석: 작은 쪽이 큰 쪽에 박혀 녹아들고, 맞닿은 면이 용암처럼 달아오른다(거대 충돌)
//  - 가스↔가스: 서로 파고들며 작은 쪽이 길게 늘어나 풀어지고, 큰 쪽이 부풀었다 출렁인다
//  - 가스↔암석: 작은 암석은 불덩이처럼 꽂혀 사라지고(슈메이커-레비 9), 대기가 출렁인다
//  - 항성↔행성: 행성이 달아오르며 깎여 나가 천천히 항성 속으로 삼켜진다(행성 포식)
//  - 항성↔항성: 나선으로 감겨 들며 늘어나고, 공통 외피가 부풀고, L2로 적도 고리 모양의
//    가스가 흘러나가며, 섬광 뒤 붉게 식어 가는 적색 신성(V1309 Sco)으로 남는다
const SKIP = new Set(["blackHole", "pulsar"]);
const DURATION = { rock: 2.2, gas: 3.5, gasRock: 2.5, stellar: 3.2, stars: 7.5 };
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const xAxis = new THREE.Vector3(1, 0, 0);
const tmp = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();
const axisVec = new THREE.Vector3();
const backVec = new THREE.Vector3();
const hot = new THREE.Color(0xfff2d0);
const warm = new THREE.Color(0xffa040);
const red = new THREE.Color(0xc8281a);
const ember = new THREE.Color(0xff6a28);

function classify([heavy, light]) {
  const star = (heavy.kind === "star") + (light.kind === "star");
  if (star === 2) return "stars";
  if (star === 1) return "stellar";
  if (heavy.gas && light.gas) return "gas";
  if (heavy.gas || light.gas) return heavy.gas ? "gasRock" : "gas";
  return "rock";
}

// 가스·불꽃 입자(위치는 매 프레임 계산해 넘긴다)
function makeSpray(count, texture) {
  const geometry = new THREE.BufferGeometry()
    .setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage))
    .setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    map: texture, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, size: 1,
  }));
  points.frustumCulled = false;
  const seeds = Array.from({ length: count }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
  return { points, seeds, count };
}

export function createCollisionTheater(scene, haloTexture) {
  const shows = [];
  const held = new Set();

  function release(show) {
    for (const id of show.ids) held.delete(id);
    for (const object of show.objects) {
      scene.remove(object);
      object.geometry?.dispose();
      object.material.dispose();
    }
  }

  return {
    // event.impact.parts가 있는 합체 사건만 연출한다. 반환값 true면 기본 충돌 섬광은 연출 쪽에서 낸다.
    start({ mergedId, mergedRadius, impact, quality = "high", flash }) {
      const parts = impact?.parts;
      if (!parts || impact.capture || parts.some(part => SKIP.has(part.kind))) return false;
      // 연출 중인 천체가 또 부딪히면 이전 연출은 바로 끝낸다
      for (let i = shows.length - 1; i >= 0; i--) {
        if (parts.some(part => part.id === shows[i].mergedId)) {
          release(shows[i]);
          shows.splice(i, 1);
        }
      }
      const type = classify(parts);
      const direction = new THREE.Vector3().fromArray(impact.direction ?? [1, 0, 0]).normalize();
      const relative = new THREE.Vector3().fromArray(impact.relative ?? [0, 0, 0]);
      const normal = new THREE.Vector3().crossVectors(direction, relative);
      if (normal.lengthSq() < 1e-20) normal.set(0, 1, 0).cross(direction);
      if (normal.lengthSq() < 1e-20) normal.set(0, 0, 1);
      normal.normalize();
      const show = {
        type, mergedId, mergedRadius, parts, direction, normal, flash, time: 0,
        duration: DURATION[type], ids: parts.map(part => part.id), objects: [], flashed: false,
        separation: impact.separation ?? parts[0].radius + parts[1].radius,
        massFraction: parts[1].mass / (parts[0].mass + parts[1].mass),
      };
      if (type === "stars") {
        show.envelope = new THREE.Sprite(new THREE.SpriteMaterial({
          map: haloTexture, color: hot, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0,
        }));
        // 초저사양·낮음에서는 충돌 분출 입자 수를 단계적으로 축소한다.
        const count = quality === "super-low" ? 150 : (quality === "low" ? 300 : 900);
        show.spray = makeSpray(count, haloTexture);
        show.objects.push(show.envelope, show.spray.points);
      } else if (type === "stellar" || type === "gasRock") {
        // 항성·가스행성 스침 입자 수도 품질에 맞춰 축소한다.
        const count = quality === "super-low" ? 40 : (quality === "low" ? 80 : 220);
        show.spray = makeSpray(count, haloTexture);
        show.objects.push(show.spray.points);
      }
      for (const object of show.objects) scene.add(object);
      for (const id of show.ids) held.add(id);
      shows.push(show);
      return type === "stars" || type === "stellar";
    },
    holds(id) { return held.has(id); },
    // 충돌 효과(빛·파편)가 따라갈 위치: 연출 중에는 큰 쪽 옛 메시
    locate(id, materials) {
      const show = shows.find(item => item.mergedId === id);
      const mesh = show && materials.get(show.ids[0])?.mesh;
      return mesh?.visible ? { position: mesh.position, radius: mesh.scale.x } : null;
    },
    active(id) { return shows.some(show => show.mergedId === id); },
    // 몸체 갱신 뒤에 부른다: 옛 메시를 움직이고, 합쳐진 메시는 연출이 끝날 때까지 숨기거나 덮어쓴다
    update(dt, materials) {
      for (let i = shows.length - 1; i >= 0; i--) {
        const show = shows[i];
        const merged = materials.get(show.mergedId);
        const heavy = materials.get(show.ids[0]);
        const light = materials.get(show.ids[1]);
        show.time += dt;
        const t = Math.min(1, show.time / show.duration);
        if (!merged || !heavy || !light || t >= 1) {
          release(show);
          shows.splice(i, 1);
          continue;
        }
        stage(show, t, merged, heavy, light);
      }
    },
    dispose() {
      for (const show of shows) release(show);
      shows.length = 0;
    },
  };

  function stage(show, t, merged, heavy, light) {
    const center = merged.mesh.position;
    const displayRadius = merged.mesh.scale.x;
    // 화면 확대(최소 크기) 배율을 두 천체에도 똑같이 적용해 비율을 지킨다
    const k = displayRadius / show.mergedRadius;
    const rh = show.parts[0].radius * k;
    const rl = show.parts[1].radius * k;
    const sep0 = Math.max(show.separation * k, rh + rl);
    const fl = show.massFraction;
    const axis = axisVec.copy(show.direction);
    let sep = sep0;
    let heavyScale = rh;
    let lightScale = rl;
    let lightStretch = 1; // 축 방향 늘어남(1보다 작으면 납작)
    let heavyStretch = 1;
    let heavyHeat = 0;
    let lightHeat = 0;
    let mergedShown = false;
    let mergedScale = 1;
    const wobble = Math.sin(show.time * 9);
    switch (show.type) {
      case "rock": {
        const e = smooth(0, 0.7, t);
        sep = sep0 * (1 - e);
        lightScale = rl * (1 - smooth(0.35, 0.85, t));
        lightStretch = 1 - 0.45 * e;
        heavyScale = THREE.MathUtils.lerp(rh, displayRadius, smooth(0.2, 0.95, t));
        heavyHeat = Math.min(1, 0.35 + show.massFraction * 4) * smooth(0, 0.12, t);
        lightHeat = smooth(0, 0.3, t);
        break;
      }
      case "gas": {
        const e = smooth(0, 0.8, t);
        sep = sep0 * (1 - e);
        lightScale = rl * (1 - 0.25 * e) * (1 - smooth(0.45, 0.95, t));
        lightStretch = 1 + 0.9 * e;
        heavyScale = THREE.MathUtils.lerp(rh, displayRadius, smooth(0.1, 0.9, t))
          * (1 + 0.07 * wobble * e * (1 - t) * Math.min(1, fl * 8 + 0.3));
        heavyStretch = 1 - 0.06 * e * (1 - t);
        heavyHeat = 0.45 * e * (1 - t);
        lightHeat = 0.4 * e;
        break;
      }
      case "gasRock": {
        // 작은 암석이 가스 행성 대기로 꽂힌다: 빠르게 파고들며 불덩이가 되고, 맞은 자리에서 불기둥이 솟는다
        const e = smooth(0, 0.28, t);
        sep = sep0 * (1 - e);
        lightScale = rl * (1 - smooth(0.12, 0.3, t));
        lightStretch = 1 + 1.4 * e;
        lightHeat = 1;
        heavyScale = THREE.MathUtils.lerp(rh, displayRadius, smooth(0.25, 0.9, t))
          * (1 + 0.06 * wobble * smooth(0.2, 0.35, t) * (1 - t));
        heavyHeat = 0.6 * smooth(0.2, 0.3, t) * (1 - t);
        plume(show, t, center, axis, rh, displayRadius);
        break;
      }
      case "stellar": {
        // 별이 무거운 쪽이 아닐 수도 있다(거대 행성과 갈색왜성 등): 별을 기준으로 행성을 삼킨다
        const e = smooth(0, 0.85, t);
        sep = sep0 * (1 - e);
        lightScale = rl * (1 - smooth(0.25, 0.9, t));
        lightHeat = smooth(0, 0.25, t);
        heavyScale = THREE.MathUtils.lerp(rh, displayRadius, smooth(0.3, 1, t));
        ablate(show, t, light.mesh.position, axis, lightScale, displayRadius);
        if (light.halo) {
          light.halo.visible = lightScale > 0.01;
          light.halo.material.color.copy(ember);
          light.halo.material.opacity = 0.8 * lightHeat * (1 - smooth(0.7, 0.9, t));
          light.halo.scale.setScalar(lightScale * 3.2);
        }
        if (heavy.halo && heavy.kind === "star") heavy.halo.material.opacity = Math.min(1, heavy.halo.material.opacity * (1 + 1.2 * smooth(0.6, 0.9, t) * (1 - smooth(0.9, 1, t))));
        break;
      }
      case "stars": {
        const merge = 0.4;
        const u = Math.min(1, t / merge);
        sep = sep0 * (1 - 0.8 * u * u);
        // 나선 낙하: 끝으로 갈수록 빨라진다
        axis.applyAxisAngle(show.normal, 3.2 * Math.PI * u ** 1.6);
        heavyStretch = 1 + 0.25 * u;
        lightStretch = 1 + 0.5 * u;
        mergedShown = t > merge;
        // 합쳐진 별은 부풀어 있다가 천천히 줄어든다
        mergedScale = 1 + 1.6 * (1 - smooth(merge, 1, t));
        if (t > merge && !show.flashed) {
          show.flashed = true;
          show.flash?.(1);
        }
        redNova(show, t, merge, center, sep, displayRadius, merged);
        break;
      }
    }
    placePart(heavy, center, axis, -sep * fl, heavyScale, heavyStretch, heavyHeat, axis, !mergedShown);
    placePart(light, center, axis, sep * (1 - fl), lightScale, lightStretch, lightHeat, backVec.copy(axis).negate(), !mergedShown && lightScale > 1e-6);
    merged.mesh.visible = mergedShown;
    if (merged.halo) merged.halo.visible = mergedShown && merged.halo.visible;
    if (merged.ornament) merged.ornament.visible = mergedShown;
    if (mergedShown) {
      merged.mesh.scale.multiplyScalar(mergedScale);
      if (merged.halo) merged.halo.scale.multiplyScalar(mergedScale);
    }
  }

  function placePart(item, center, axis, offset, scale, stretch, heat, hitDirection, visible) {
    const { mesh } = item;
    mesh.visible = visible;
    if (!visible) {
      if (item.halo) item.halo.visible = false;
      return;
    }
    mesh.position.copy(center).addScaledVector(axis, offset);
    if (Math.abs(stretch - 1) > 1e-3) {
      // 늘어남은 상대 쪽을 향하게: 물체 x축을 충돌 축에 맞춘다
      mesh.quaternion.setFromUnitVectors(xAxis, axis);
      const side = 1 / Math.sqrt(Math.max(0.2, stretch));
      mesh.scale.set(scale * stretch, scale * side, scale * side);
    } else mesh.scale.setScalar(scale);
    if (item.halo && item.kind === "star") {
      item.halo.position.copy(mesh.position);
      item.halo.scale.setScalar(scale * 7.5);
    } else if (item.halo && !item.halo.material.color.equals(ember)) item.halo.visible = false;
    if (item.impact && heat > 0) {
      const u = item.impact;
      u.impactHeat.value = Math.max(u.impactHeat.value * 0.9, heat);
      u.impactDir.value.copy(hitDirection).applyQuaternion(tmpQ.copy(mesh.quaternion).invert()).normalize();
    }
  }

  // 가스 행성에 꽂힌 자리에서 솟는 불기둥(슈메이커-레비 9의 플룸처럼 대기 위로 솟았다 떨어진다)
  function plume(show, t, center, axis, rh, displayRadius) {
    const { points, seeds, count } = show.spray;
    const position = points.geometry.attributes.position;
    const color = points.geometry.attributes.color;
    const age = Math.max(0, t - 0.22);
    const side = new THREE.Vector3().crossVectors(axis, show.normal);
    const fade = 1 - smooth(0.5, 1, t);
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = seeds[i];
      const lift = displayRadius * (0.05 + 0.9 * c) * Math.sin(Math.min(Math.PI, age * 4 * (0.7 + d)));
      const spread = displayRadius * 0.35 * (a - 0.5) * age * 3;
      tmp.copy(center).addScaledVector(axis, rh + lift).addScaledVector(side, spread).addScaledVector(show.normal, displayRadius * 0.25 * (b - 0.5) * age * 3);
      position.setXYZ(i, tmp.x, tmp.y, tmp.z);
      const glow = age > 0 ? fade * (0.5 + 0.5 * d) : 0;
      const tone = hot.clone().lerp(red, Math.min(1, age * 2 + c * 0.3));
      color.setXYZ(i, tone.r * glow, tone.g * glow, tone.b * glow);
    }
    position.needsUpdate = color.needsUpdate = true;
    points.material.size = displayRadius * 0.08;
  }

  // 항성에 삼켜지는 행성: 표면이 깎여 뒤로 흩어지는 불꽃 꼬리
  function ablate(show, t, from, axis, planetRadius, displayRadius) {
    const { points, seeds, count } = show.spray;
    const position = points.geometry.attributes.position;
    const color = points.geometry.attributes.color;
    const side = new THREE.Vector3().crossVectors(axis, show.normal);
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = seeds[i];
      const phase = (show.time * (0.6 + d) + a) % 1; // 계속 새로 떨어져 나간다
      const reach = displayRadius * 0.25 * phase;
      tmp.copy(from).addScaledVector(axis, reach * (0.6 + c)).addScaledVector(side, (b - 0.5) * reach)
        .addScaledVector(show.normal, (c - 0.5) * reach * 0.6);
      position.setXYZ(i, tmp.x, tmp.y, tmp.z);
      const glow = planetRadius > 1e-6 ? (1 - phase) * smooth(0, 0.15, t) : 0;
      const tone = hot.clone().lerp(warm, phase);
      color.setXYZ(i, tone.r * glow, tone.g * glow, tone.b * glow);
    }
    position.needsUpdate = color.needsUpdate = true;
    points.material.size = Math.max(planetRadius, displayRadius * 0.02) * 0.6;
  }

  // 적색 신성: 공통 외피 + L2 적도 유출 고리 + 섬광 뒤 붉게 식음
  function redNova(show, t, merge, center, sep, displayRadius, merged) {
    const envelope = show.envelope;
    const grow = t < merge ? t / merge : 1 + (t - merge) / (1 - merge);
    envelope.position.copy(center);
    envelope.scale.setScalar(displayRadius * (2.2 + 3.2 * grow) + sep);
    const cool = smooth(merge, 0.95, t);
    const flash = smooth(merge - 0.08, merge, t) * (1 - smooth(merge, merge + 0.25, t));
    envelope.material.opacity = Math.min(0.85, 0.12 + 0.22 * Math.min(1, t / merge) + 0.5 * flash) * (1 - 0.6 * cool) * (1 - smooth(0.75, 1, t));
    envelope.material.color.copy(hot).lerp(warm, smooth(0.2, merge + 0.1, t)).lerp(red, cool);
    // 합쳐진 별은 식으면서 붉어진다(셰이더 tint를 이번 프레임만 덮어쓴다)
    const tint = merged.mesh.material.uniforms?.tint?.value;
    if (tint) tint.lerp(red, 0.75 * cool * (1 - smooth(0.85, 1, t) * 0.5));
    if (merged.halo) merged.halo.material.color.lerp(red, 0.7 * cool);
    // L2 유출: 합체 직전부터 궤도면(적도)으로 나선 고리 모양으로 흘러나간다
    const { points, seeds, count } = show.spray;
    const position = points.geometry.attributes.position;
    const color = points.geometry.attributes.color;
    const u = new THREE.Vector3().copy(show.direction);
    const w = new THREE.Vector3().crossVectors(show.normal, u);
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = seeds[i];
      const born = 0.22 + 0.55 * a; // 내보내는 시각(연출 비율)
      const age = (t - born) * show.duration;
      if (age <= 0) {
        position.setXYZ(i, center.x, center.y, center.z);
        color.setXYZ(i, 0, 0, 0);
        continue;
      }
      const speed = displayRadius * (0.5 + 0.7 * d);
      const r = displayRadius * 0.9 + sep * 0.5 + speed * age;
      // 나선: 떨어져 나온 각도(쌍성 회전) + 바깥으로 갈수록 뒤처짐
      const theta = b * Math.PI * 2 + 3.2 * Math.PI * Math.min(1, born / merge) ** 1.6 - 0.35 * Math.log1p(age);
      const height = (c - 0.5) * r * 0.18;
      tmp.copy(center).addScaledVector(u, Math.cos(theta) * r).addScaledVector(w, Math.sin(theta) * r).addScaledVector(show.normal, height);
      position.setXYZ(i, tmp.x, tmp.y, tmp.z);
      const glow = Math.min(1, age * 3) * (1 - smooth(0.8, 1, t)) * (0.4 + 0.6 * d);
      const tone = hot.clone().lerp(warm, Math.min(1, age * 0.5)).lerp(red, Math.min(1, age * 0.35));
      color.setXYZ(i, tone.r * glow, tone.g * glow, tone.b * glow);
    }
    position.needsUpdate = color.needsUpdate = true;
    points.material.size = displayRadius * 0.35;
  }
}

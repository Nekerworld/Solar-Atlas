import * as THREE from "three";

// '별의 잔해' 3D 장면.
//   whiteDwarf  하얗게 식어 가는 작은 공          neutron   더 작고 푸른 공
//   pulsar      자기 축을 따라 도는 두 빛줄기       magnetar  비틀린 자기력선 + 이따금 섬광
//   blackhole   검은 공 + 빛 고리                accretion 끌려 들어가는 기체 원반
//   inspiral    나선으로 다가가는 두 잔해 + 중력파 고리   kilonova  섬광과 금빛 파편
// 크기는 보기 좋게 과장했다(실제 비율 아님).
const TARGETS = {
  whiteDwarf: () => ({ core: 0.28, hot: 0, glow: 1.1, beam: 0, field: 0, hole: 0, disk: 0, pair: 0, waves: 0, ejecta: 0 }),
  neutron: () => ({ core: 0.16, hot: 1, glow: 1.2, beam: 0, field: 0.25, hole: 0, disk: 0, pair: 0, waves: 0, ejecta: 0 }),
  pulsar: () => ({ core: 0.16, hot: 1, glow: 1.1, beam: 1, field: 0.45, hole: 0, disk: 0, pair: 0, waves: 0, ejecta: 0 }),
  magnetar: () => ({ core: 0.16, hot: 1, glow: 1.2, beam: 0.25, field: 1, hole: 0, disk: 0, pair: 0, waves: 0, ejecta: 0 }),
  blackhole: () => ({ core: 0, hot: 1, glow: 0, beam: 0, field: 0, hole: 1, disk: 0.15, pair: 0, waves: 0, ejecta: 0 }),
  accretion: () => ({ core: 0, hot: 1, glow: 0, beam: 0, field: 0, hole: 1, disk: 1, pair: 0, waves: 0, ejecta: 0 }),
  inspiral: () => ({ core: 0, hot: 1, glow: 0, beam: 0, field: 0, hole: 0, disk: 0, pair: 1, waves: 1, ejecta: 0 }),
  kilonova: () => ({ core: 0, hot: 1, glow: 0, beam: 0, field: 0, hole: 0, disk: 0, pair: 0, waves: 0.3, ejecta: 1 }),
};

const additive = (color, opacity = 0) => ({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

// 자기 쌍극자 선: r = L sin²θ
function dipoleLine(L, phi) {
  const pts = [];
  for (let i = 0; i <= 80; i++) {
    const th = 0.12 + (Math.PI - 0.24) * i / 80;
    const r = L * Math.sin(th) ** 2;
    pts.push(new THREE.Vector3(r * Math.sin(th) * Math.cos(phi), r * Math.cos(th), r * Math.sin(th) * Math.sin(phi)));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

function ring(r, seg = 128) {
  const pts = [];
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export function createRemnant(glowTexture) {
  const group = new THREE.Group();
  let seed = 991;
  const rnd = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const disposables = [];
  const keep = (...xs) => { disposables.push(...xs); return xs[0]; };

  // 잔해 본체(백색왜성·중성자별)
  const sphereGeo = keep(new THREE.SphereGeometry(1, 48, 32));
  const coreMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const core = new THREE.Mesh(sphereGeo, coreMat);
  const glowMat = keep(new THREE.SpriteMaterial({ map: glowTexture, ...additive(0xdfe8ff, 1) }));
  const glow = new THREE.Sprite(glowMat);
  group.add(core, glow);

  // 자기 축(약간 기운) 아래의 빛줄기와 자기력선
  const axis = new THREE.Group();
  axis.rotation.z = 0.45;
  const spin = new THREE.Group();
  spin.add(axis);
  group.add(spin);
  const beamGeo = keep(new THREE.ConeGeometry(0.22, 2.6, 32, 1, true));
  beamGeo.translate(0, -1.3, 0);
  const beamMat = keep(new THREE.MeshBasicMaterial({ ...additive(0x9fd0ff), side: THREE.DoubleSide }));
  const beamUp = new THREE.Mesh(beamGeo, beamMat);
  beamUp.rotation.x = Math.PI;
  const beamDown = new THREE.Mesh(beamGeo, beamMat);
  axis.add(beamUp, beamDown);
  const fieldMat = keep(new THREE.LineBasicMaterial(additive(0xc9a4ff)));
  const fieldLines = [];
  for (const L of [0.45, 0.75, 1.1]) for (let k = 0; k < 6; k++) {
    const g = keep(dipoleLine(L, k / 6 * Math.PI * 2 + L));
    const line = new THREE.Line(g, fieldMat);
    axis.add(line);
    fieldLines.push(line);
  }
  const burstMat = keep(new THREE.SpriteMaterial({ map: glowTexture, ...additive(0xe6d2ff) }));
  const burst = new THREE.Sprite(burstMat);
  group.add(burst);

  // 블랙홀: 검은 공 + 빛 고리 + 강착 원반
  const holeMat = keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0 }));
  const hole = new THREE.Mesh(sphereGeo, holeMat);
  hole.scale.setScalar(0.3);
  hole.renderOrder = 5;
  const photonMat = keep(new THREE.SpriteMaterial({ map: glowTexture, ...additive(0xffc98a) }));
  const photon = new THREE.Sprite(photonMat);
  photon.scale.setScalar(1.05);
  group.add(photon, hole);
  const DISK = 7000;
  const diskPos = new Float32Array(DISK * 3);
  const diskCol = new Float32Array(DISK * 3);
  const diskOrbit = new Float32Array(DISK * 2);
  const c = new THREE.Color();
  for (let i = 0; i < DISK; i++) {
    const r = 0.45 + rnd() ** 1.6 * 1.7;
    diskOrbit[i * 2] = r; diskOrbit[i * 2 + 1] = rnd() * Math.PI * 2;
    c.setHSL(0.02 + 0.09 * Math.min(1, (r - 0.45) / 1.2), 1, 0.75 - 0.35 * Math.min(1, (r - 0.45) / 1.7));
    diskCol.set([c.r, c.g, c.b], i * 3);
    diskPos[i * 3 + 1] = (rnd() - 0.5) * 0.03 * r;
  }
  const diskGeo = keep(new THREE.BufferGeometry());
  diskGeo.setAttribute("position", new THREE.BufferAttribute(diskPos, 3));
  diskGeo.setAttribute("color", new THREE.BufferAttribute(diskCol, 3));
  const diskMat = keep(new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, ...additive(0xffffff) }));
  const disk = new THREE.Points(diskGeo, diskMat);
  disk.rotation.x = 0.18;
  group.add(disk);

  // 쌍: 나선으로 다가가는 두 잔해와 중력파 고리
  const pairMat = keep(new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0 }));
  const a = new THREE.Mesh(sphereGeo, pairMat);
  const b = new THREE.Mesh(sphereGeo, pairMat);
  a.scale.setScalar(0.11); b.scale.setScalar(0.11);
  const pairGlowMat = keep(new THREE.SpriteMaterial({ map: glowTexture, ...additive(0xbfd6ff) }));
  const ga = new THREE.Sprite(pairGlowMat);
  const gb = new THREE.Sprite(pairGlowMat);
  ga.scale.setScalar(0.6); gb.scale.setScalar(0.6);
  group.add(a, b, ga, gb);
  const waveGeo = keep(ring(1));
  const waves = Array.from({ length: 6 }, () => {
    const m = keep(new THREE.LineBasicMaterial(additive(0x8fb8ff)));
    const l = new THREE.Line(waveGeo, m);
    group.add(l);
    return l;
  });

  // 킬로노바: 섬광 + 퍼지는 파편(안쪽은 푸르고 바깥 무거운 원소는 붉은 금빛)
  const flashMat = keep(new THREE.SpriteMaterial({ map: glowTexture, ...additive(0xfff0d0) }));
  const flash = new THREE.Sprite(flashMat);
  group.add(flash);
  const EJ = 5000;
  const ejDir = new Float32Array(EJ * 4);
  const ejCol = new Float32Array(EJ * 3);
  for (let i = 0; i < EJ; i++) {
    const v = new THREE.Vector3(rnd() * 2 - 1, (rnd() * 2 - 1) * 0.7, rnd() * 2 - 1).normalize();
    const heavy = Math.abs(v.y) < 0.35; // 적도면 쪽 파편에 무거운 원소가 많다
    ejDir.set([v.x, v.y, v.z, 0.5 + rnd() * 0.8], i * 4);
    c.set(heavy ? (rnd() < 0.5 ? 0xffb347 : 0xff6a3a) : 0x8fb8ff);
    ejCol.set([c.r, c.g, c.b], i * 3);
  }
  const ejGeo = keep(new THREE.BufferGeometry());
  ejGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(EJ * 3), 3));
  ejGeo.setAttribute("color", new THREE.BufferAttribute(ejCol, 3));
  const ejMat = keep(new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, ...additive(0xffffff) }));
  const ejecta = new THREE.Points(ejGeo, ejMat);
  group.add(ejecta);

  const cur = { ...TARGETS.whiteDwarf() };
  let lastMode = null;
  let modeTime = 0;

  return {
    group,
    update({ mode, p = 0 }, time, dt) {
      const tgt = (TARGETS[mode] ?? TARGETS.whiteDwarf)(p);
      if (mode !== lastMode) { lastMode = mode; modeTime = 0; }
      modeTime += dt;
      const k = 1 - Math.exp(-dt * 2.2);
      for (const key in tgt) cur[key] += (tgt[key] - cur[key]) * k;

      // 본체: 백색왜성은 따뜻한 흰색, 중성자별은 푸른 흰색
      core.visible = cur.core > 0.01;
      core.scale.setScalar(Math.max(0.001, cur.core));
      coreMat.color.setRGB(1 - 0.25 * cur.hot, 1 - 0.1 * cur.hot, 1);
      glow.scale.setScalar(Math.max(0.001, cur.core * 4 * cur.glow));
      glowMat.opacity = Math.min(0.75, cur.core * 3);
      glowMat.color.setRGB(0.95 - 0.2 * cur.hot, 0.95, 1);

      // 회전: 펄서는 빠르게, 나머지는 느리게
      spin.rotation.y += dt * (0.4 + 5.5 * cur.beam);
      beamMat.opacity = 0.16 * cur.beam;
      fieldMat.opacity = 0.5 * cur.field;
      for (const l of fieldLines) l.visible = cur.field > 0.02;
      // 마그네타 섬광: 가끔 짧게
      const flare = mode === "magnetar" ? Math.max(0, Math.sin(time * 0.9) ** 60) : 0;
      burstMat.opacity = flare;
      burst.scale.setScalar(0.4 + 3 * flare);

      holeMat.opacity = cur.hole;
      hole.visible = cur.hole > 0.01;
      photonMat.opacity = 0.9 * cur.hole;
      disk.visible = cur.disk > 0.01;
      diskMat.opacity = cur.disk;
      if (disk.visible) {
        const pos = diskGeo.attributes.position.array;
        for (let i = 0; i < DISK; i++) {
          const r = diskOrbit[i * 2];
          const ang = diskOrbit[i * 2 + 1] + time * 0.9 * r ** -1.5;
          pos[i * 3] = Math.cos(ang) * r;
          pos[i * 3 + 2] = Math.sin(ang) * r;
        }
        diskGeo.attributes.position.needsUpdate = true;
      }

      // 나선: p를 따라 간격이 줄고 공전이 빨라진다
      const show = cur.pair > 0.01;
      for (const m of [a, b, ga, gb]) m.visible = show;
      pairMat.opacity = cur.pair;
      pairGlowMat.opacity = cur.pair;
      if (show) {
        const sep = 0.9 * (1 - 0.8 * p) + 0.08;
        const phase = modeTime * (1.4 + 7 * p * p);
        a.position.set(Math.cos(phase) * sep, 0, Math.sin(phase) * sep);
        b.position.copy(a.position).multiplyScalar(-1);
        ga.position.copy(a.position); gb.position.copy(b.position);
      }
      waves.forEach((w, i) => {
        const f = ((time * 0.35 + i / waves.length) % 1);
        w.scale.setScalar(0.3 + f * 3.2);
        w.material.opacity = cur.waves * 0.55 * (1 - f);
        w.visible = cur.waves > 0.01;
      });

      // 킬로노바
      const kt = mode === "kilonova" ? modeTime : 0;
      // 섬광 뒤에는 합쳐진 잔해가 가운데 남아 은은히 빛난다
      flashMat.opacity = mode === "kilonova" ? Math.max(0.35, 1 - kt / 3) : 0;
      flash.scale.setScalar(kt < 1.5 ? 0.5 + kt * 3 : Math.max(1.2, 5 - (kt - 1.5) * 1.2));
      ejecta.visible = cur.ejecta > 0.01;
      ejMat.opacity = cur.ejecta * Math.max(0.35, 1 - kt / 30);
      if (ejecta.visible) {
        const pos = ejGeo.attributes.position.array;
        const d = 0.12 + 1.0 * (1 - Math.exp(-kt / 7));
        for (let i = 0; i < EJ; i++) {
          const s = d * ejDir[i * 4 + 3];
          pos[i * 3] = ejDir[i * 4] * s; pos[i * 3 + 1] = ejDir[i * 4 + 1] * s; pos[i * 3 + 2] = ejDir[i * 4 + 2] * s;
        }
        ejGeo.attributes.position.needsUpdate = true;
      }
    },
    reset() { lastMode = null; modeTime = 0; },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}

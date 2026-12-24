import * as THREE from "three";
import { nucleonVertex, nucleonFragment, packNucleons } from "./genesisFar";

// 중성자별 속 미시 세계: 빽빽이 맞붙은 중성자 덩어리를 중력(파란 화살표)이 안쪽으로 짓누르고,
// 같은 자리에 둘이 들어설 수 없는 중성자들이 떨림이 커지며 밖으로 밀어낸다(주황 화살표 = 축퇴압).
// 크기·떨림은 보기 좋게 과장했다.
const N = 135;
const RN = 0.085;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createNeutronMicro(glowTexture) {
  const group = new THREE.Group();
  group.scale.setScalar(0.72);
  const cluster = new THREE.Group();
  group.add(cluster);
  const home = packNucleons(N, RN, 1);
  const geo = new THREE.SphereGeometry(RN, 18, 12);
  const mat = new THREE.ShaderMaterial({ uniforms: { uOp: { value: 1 } }, vertexShader: nucleonVertex, fragmentShader: nucleonFragment, transparent: true });
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  const blue = new THREE.Color(0x5a7fd0);
  for (let i = 0; i < N; i++) mesh.setColorAt(i, blue);
  mesh.frustumCulled = false;
  cluster.add(mesh);
  const phase = home.map((_, i) => [Math.sin(i * 12.9) * 10, Math.sin(i * 78.2) * 10, Math.sin(i * 37.7) * 10]);
  const extent = Math.max(...home.map(p => Math.hypot(...p))) + RN;

  // 뒤에서 은은하게: 덩어리 빛무리
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0x7fa6ff, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(extent * 4.5);
  group.add(glow);

  // 화살표: 6방향(정팔면체) + 8방향(정육면체 대각) 중 화면에서 잘 보이는 8개
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 0.4], [-1, 1, 0.4], [1, -1, 0.4], [-1, -1, 0.4]].map(d => new THREE.Vector3(...d).normalize());
  const arrows = new THREE.Group();
  group.add(arrows);
  const gravity = [], pressure = [];
  for (const d of dirs) {
    const g = new THREE.ArrowHelper(d.clone().negate(), new THREE.Vector3(), 0.3, 0x8fd2ff, 0.09, 0.07);
    const p = new THREE.ArrowHelper(d.clone(), new THREE.Vector3(), 0.3, 0xffc890, 0.09, 0.07);
    for (const a of [g, p]) { a.line.visible = false; a.traverse(o => { if (o.material) { o.material.transparent = true; o.material.depthTest = false; o.renderOrder = 10; } }); }
    g.userData.dir = d; p.userData.dir = d;
    gravity.push(g); pressure.push(p);
    arrows.add(g, p);
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1);
  let fade = 0;
  return {
    group,
    reset() { fade = 0; },
    update(spec, time, dt) {
      fade = Math.min(1, fade + dt * 0.8);
      // 중력이 천천히 조였다 풀렸다 한다(6초 주기). 조일수록 중성자들은 더 세게 떨며 밀어낸다
      // crush(블랙홀 장): 조임이 점점 세지다가 버팀이 무너져 덩어리가 한 점으로 빨려 들어간다
      const crushMode = spec?.mode === "crush";
      const p = crushMode ? Math.min(1, Math.max(0, spec.p ?? 0)) : 0;
      const fail = crushMode ? smooth(0.4, 0.9, p) : 0;
      const cyc = (time % 6) / 6;
      const squeeze = crushMode ? Math.max(smooth(0, 0.35, p), fail) : smooth(0, 0.45, cyc) * (1 - smooth(0.55, 1, cyc));
      const scale = (1 - 0.07 * squeeze) * (1 - 0.985 * fail ** 1.6);
      const jit = RN * (0.06 + 0.22 * squeeze) * (1 - fail);
      for (let i = 0; i < N; i++) {
        const h = home[i], ph = phase[i];
        const f = 9 + 7 * squeeze;
        v.set(h[0] * scale + Math.sin(time * f + ph[0]) * jit, h[1] * scale + Math.sin(time * f * 1.13 + ph[1]) * jit, h[2] * scale + Math.sin(time * f * 0.91 + ph[2]) * jit);
        m4.compose(v, q, s1.setScalar(Math.max(0.02, 1 - 0.9 * fail)));
        mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mat.uniforms.uOp.value = fade * (1 - smooth(0.8, 0.98, p));
      cluster.rotation.y = time * 0.12;
      cluster.rotation.x = 0.35;
      glow.material.opacity = (0.18 + 0.22 * squeeze) * fade * (1 - fail);
      const outer = extent * scale;
      gravity.forEach((g, i) => {
        // 화살촉만 그린다: 파란 촉(중력)이 바깥에서 조여 들어오고, 주황 촉(축퇴압)이 표면에서 맞받아 밀어낸다
        const head = 0.1 + 0.05 * squeeze;
        g.position.copy(g.userData.dir).multiplyScalar(Math.max(0.05, outer) + 0.42 - 0.16 * squeeze - 0.25 * fail + head);
        g.setLength(head, head, head * 0.75);
        const pr = pressure[i];
        const ph = (0.06 + 0.07 * squeeze) * (1 - fail); // 버팀(주황)은 무너지며 사라진다
        pr.position.copy(pr.userData.dir).multiplyScalar(outer + 0.05);
        pr.visible = ph > 0.005;
        if (pr.visible) pr.setLength(ph, ph, ph * 0.8);
        for (const a of [g, pr]) a.traverse(o => { if (o.material) o.material.opacity = fade; });
      });
    },
    dispose() {
      geo.dispose(); mat.dispose(); glow.material.dispose();
      arrows.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    },
  };
}

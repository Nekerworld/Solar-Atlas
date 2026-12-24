import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Group, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, PlaneGeometry,
} from "three";

// 대기 재진입 불꽃. 바깥 장면(천체와 같은 패스)에 그려 조종석 모델이 항상 앞을 가린다.
// heat(0~1)에 따라 캐노피 가장자리를 타고 뒤로 흐르는 플라스마 줄기와 주황 빛이 세진다.
const COUNT = 220;

function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  // 가운데는 비고 가장자리가 타오르는 고리 모양 (기수 앞쪽에 충격파가 생기는 느낌)
  const gradient = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
  gradient.addColorStop(0, "rgba(255, 120, 40, 0.0)");
  gradient.addColorStop(0.45, "rgba(255, 110, 30, 0.35)");
  gradient.addColorStop(0.8, "rgba(255, 170, 80, 0.85)");
  gradient.addColorStop(1, "rgba(255, 230, 180, 1)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return new CanvasTexture(canvas);
}

export function createReentryFlames() {
  const group = new Group();
  group.visible = false;
  group.renderOrder = 11;
  const glowMaterial = new MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: AdditiveBlending, depthTest: false, depthWrite: false, opacity: 0 });
  const glow = new Mesh(new PlaneGeometry(1, 1), glowMaterial);
  glow.position.z = -1;
  glow.frustumCulled = false;
  group.add(glow);

  const positions = new Float32Array(COUNT * 6);
  const colors = new Float32Array(COUNT * 6);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  const lines = new LineSegments(geometry, new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthTest: false, depthWrite: false }));
  lines.frustumCulled = false;
  group.add(lines);
  const seeds = Array.from({ length: COUNT }, () => ({
    angle: Math.random() * Math.PI * 2, phase: Math.random(), speed: 1.4 + Math.random() * 1.8, ring: 0.55 + Math.random() * 0.6,
  }));

  return {
    object: group,
    // camera: 바깥 장면 카메라, heat: 0~1, time: 초
    update(camera, heat, time) {
      group.visible = heat > 0.01;
      if (!group.visible) return;
      group.position.copy(camera.position);
      group.quaternion.copy(camera.quaternion);
      const halfHeight = Math.tan(camera.fov * Math.PI / 360);
      glow.scale.set(halfHeight * 2 * camera.aspect * 1.15, halfHeight * 2 * 1.15, 1);
      glowMaterial.opacity = Math.min(0.9, heat * 0.95) * (0.85 + 0.15 * Math.sin(time * 23));
      for (let index = 0; index < COUNT; index++) {
        const seed = seeds[index];
        const t = (seed.phase + time * seed.speed) % 1;
        // 기수 둘레(화면 가장자리 쪽)에서 생겨 바깥·뒤로 흘러 나간다
        const inner = halfHeight * (seed.ring + t * 0.9);
        const outer = inner + halfHeight * (0.08 + t * 0.35) * (0.5 + heat);
        const c = Math.cos(seed.angle + t * 0.15), s = Math.sin(seed.angle + t * 0.15);
        positions.set([c * inner * camera.aspect, s * inner, -1, c * outer * camera.aspect, s * outer, -1], index * 6);
        const fade = Math.sin(Math.PI * t) * heat;
        colors.set([1 * fade, 0.55 * fade, 0.2 * fade, 1 * fade, 0.85 * fade, 0.55 * fade], index * 6);
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
    dispose() {
      glowMaterial.map.dispose();
      glowMaterial.dispose();
      glow.geometry.dispose();
      geometry.dispose();
      lines.material.dispose();
    },
  };
}

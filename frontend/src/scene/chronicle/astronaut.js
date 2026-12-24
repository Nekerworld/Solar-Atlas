// 달에 선 아폴로 우주비행사: A7L 우주복, 등의 생명 유지 장치, 금색 바이저.
// 단위는 m, 발바닥이 y = 0, 앞이 +Z다. 팔다리는 손과 발의 자리를 주면 관절 각도를 계산해 맞춘다.
import { BoxGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, LatheGeometry, MathUtils, Mesh,
  MeshStandardMaterial, PlaneGeometry, SphereGeometry, sRGBEncoding, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three-stdlib";

const HIP = 0.93, THIGH = 0.42, SHIN = 0.41, ANKLE = 0.11, SHOULDER = 1.41, UPPER = 0.29, FORE = 0.27, WIDE = 0.235;
export const STANDING_HIP = HIP;

// 착륙선 그늘에 들어가면 햇빛만 꺼진다(땅에서 되비친 빛은 남는다)
function material(color, shade, options = {}) {
  const m = new MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...options });
  m.onBeforeCompile = shader => {
    shader.uniforms.sunShade = shade;
    shader.fragmentShader = "uniform float sunShade;\n" + shader.fragmentShader.replace("#include <lights_fragment_end>",
      "reflectedLight.directDiffuse *= sunShade; reflectedLight.directSpecular *= sunShade;\n#include <lights_fragment_end>");
  };
  m.customProgramCacheKey = () => "moonwalker";
  return m;
}

// 천이 겹겹이 접힌 팔다리: 원점에서 아래(-Y)로 length만큼
function sleeve(top, bottom, length, folds, m) {
  const points = [new Vector2(0.001, 0.02)];
  const steps = folds * 6;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    points.push(new Vector2(MathUtils.lerp(top, bottom, k) * (1 + 0.045 * Math.sin(k * folds * 2 * Math.PI)), -k * length));
  }
  points.push(new Vector2(0.001, -length - 0.02));
  return new Mesh(new LatheGeometry(points.reverse(), 20), m);
}
const add = (parent, geometry, m, x = 0, y = 0, z = 0) => {
  const mesh = new Mesh(geometry, m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};

export function buildAstronaut() {
  const shade = { value: 1 };
  const suit = material("#e8e6de", shade), pack = material("#dcdad2", shade), trim = material("#8b929b", shade, { roughness: 0.6 });
  const rubber = material("#7f93a3", shade, { roughness: 0.85 }), dark = material("#33383f", shade, { roughness: 0.7 });
  const red = material("#a53a30", shade, { roughness: 0.45, metalness: 0.3 }), blue = material("#33589c", shade, { roughness: 0.45, metalness: 0.3 });
  const visor = material("#c98b2e", shade, { roughness: 0.16, metalness: 0.55, emissive: "#3b2406" });

  const root = new Group();
  const pelvis = new Group();
  pelvis.position.y = HIP;
  root.add(pelvis);
  const chest = new Group();
  pelvis.add(chest);

  // 몸통
  const body = new CapsuleGeometry(0.19, 0.27, 8, 24);
  body.scale(1.08, 1, 0.8);
  add(chest, body, suit, 0, 0.27, 0);
  const waist = new CapsuleGeometry(0.17, 0.08, 6, 20);
  waist.scale(1.05, 1, 0.86);
  add(chest, waist, suit, 0, 0.02, 0);
  // 가슴의 조작 상자와 호스 연결부
  add(chest, new RoundedBoxGeometry(0.25, 0.15, 0.1, 3, 0.018), trim, 0, 0.37, 0.19);
  add(chest, new BoxGeometry(0.19, 0.035, 0.012), dark, 0, 0.41, 0.243);
  for (const [x, y, m] of [[-0.095, 0.2, red], [0.095, 0.2, blue], [-0.095, 0.11, blue], [0.095, 0.11, red]]) {
    const joint = add(chest, new CylinderGeometry(0.026, 0.026, 0.035, 14), m, x, y, 0.155);
    joint.rotation.x = Math.PI / 2;
    // 등 뒤 장치로 돌아가는 호스
    const side = Math.sign(x);
    const path = new CatmullRomCurve3([new Vector3(x, y, 0.17), new Vector3(side * 0.18, y - 0.03, 0.2), new Vector3(side * 0.265, y + 0.02, 0.05), new Vector3(side * 0.22, y + 0.05, -0.16)]);
    add(chest, new TubeGeometry(path, 18, 0.013, 8), dark);
  }
  // 등의 생명 유지 장치와 그 위의 비상 산소통
  add(chest, new RoundedBoxGeometry(0.47, 0.64, 0.24, 4, 0.045), pack, 0, 0.28, -0.29);
  add(chest, new RoundedBoxGeometry(0.44, 0.2, 0.21, 4, 0.035), pack, 0, 0.71, -0.29);
  add(chest, new CylinderGeometry(0.004, 0.004, 0.3, 6), dark, 0.16, 0.95, -0.33); // 안테나
  for (const x of [-0.13, 0.13]) add(chest, new BoxGeometry(0.04, 0.42, 0.015), trim, x, 0.33, 0.158);

  // 헬멧: 흰 덮개와 금색 바이저
  const head = new Group();
  head.position.set(0, 0.7, 0.015);
  chest.add(head);
  add(head, new TorusGeometry(0.135, 0.022, 10, 28), trim, 0, -0.13, 0).rotation.x = Math.PI / 2;
  add(head, new SphereGeometry(0.168, 32, 24), suit);
  const glass = new SphereGeometry(0.172, 32, 20, -1.08, 2.16, 0.98, 1.12);
  glass.rotateY(-Math.PI / 2);
  glass.rotateY(Math.PI);
  add(head, glass, visor, 0, 0, 0.006);

  const limbs = [];
  const joint = (parent, x, y, z) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); return g; };
  for (const side of [1, -1]) {
    // 왼쪽(+X)이 0번. 앞이 +Z이므로 +X가 왼손 쪽이다
    const hip = joint(pelvis, side * 0.105, 0, 0), knee = joint(hip, 0, -THIGH, 0), ankle = joint(knee, 0, -SHIN, 0);
    hip.add(sleeve(0.118, 0.092, THIGH, 5, suit));
    knee.add(sleeve(0.095, 0.082, SHIN, 5, suit));
    // 달 덧신: 두꺼운 고무 밑창과 발목 띠
    const upper = new CapsuleGeometry(0.076, 0.15, 6, 16);
    upper.rotateX(Math.PI / 2);
    add(ankle, upper, rubber, 0, -0.03, 0.05);
    add(ankle, new RoundedBoxGeometry(0.15, 0.045, 0.31, 3, 0.02), dark, 0, -ANKLE + 0.0225, 0.05);
    add(ankle, new CylinderGeometry(0.09, 0.094, 0.07, 18), rubber, 0, 0.04, 0);

    const shoulder = joint(chest, side * WIDE, SHOULDER - HIP, 0), elbow = joint(shoulder, 0, -UPPER, 0), wrist = joint(elbow, 0, -FORE, 0);
    add(shoulder, new SphereGeometry(0.102, 18, 14), suit);
    shoulder.add(sleeve(0.092, 0.074, UPPER, 4, suit));
    elbow.add(sleeve(0.076, 0.06, FORE, 4, suit));
    add(wrist, new CylinderGeometry(0.056, 0.056, 0.035, 18), side > 0 ? blue : red);
    const palm = new CapsuleGeometry(0.042, 0.06, 6, 14);
    palm.scale(1, 1, 0.75);
    add(wrist, palm, pack, 0, -0.07, 0.008);
    add(wrist, new CapsuleGeometry(0.034, 0.03, 5, 12), rubber, 0, -0.13, 0.018);
    limbs.push({ hip, knee, ankle, shoulder, elbow, wrist });
  }

  // 두 마디 관절: 뿌리에서 (z, y)만큼 떨어진 곳에 끝을 놓는다. bend = 1이면 앞으로(무릎), -1이면 뒤로(팔꿈치) 굽는다
  const solve = (z, y, a, b, bend) => {
    const d = Math.min(a + b - 1e-3, Math.max(Math.abs(a - b) + 0.02, Math.hypot(z, y)));
    const at = Math.atan2(z, -y);
    const root0 = Math.acos((a * a + d * d - b * b) / (2 * a * d));
    const flex = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
    return { upper: at + bend * root0, lower: -bend * flex };
  };

  return {
    group: root,
    // 햇빛이 드는 정도(0 = 그늘)
    set lit(value) { shade.value = value; },
    // hip: 골반 [앞(z), 높이(y)], lean: 앞으로 숙인 각, feet·hands: [[앞, 높이], ...] 왼쪽부터(발은 발목이 아니라 발바닥 기준).
    // hands가 없으면 팔을 자연스럽게 늘어뜨린다. swing: 걸을 때 팔을 흔드는 정도
    pose({ hip = [0, HIP], lean = 0.06, feet = [[0, 0], [0, 0]], hands = null, swing = [0, 0] }) {
      pelvis.position.set(0, hip[1], hip[0]);
      chest.rotation.x = lean;
      const shoulderY = SHOULDER - HIP;
      limbs.forEach((limb, i) => {
        const [fz, fy] = feet[i];
        const leg = solve(fz - hip[0], fy + ANKLE - hip[1], THIGH, SHIN, 1);
        limb.hip.rotation.x = -leg.upper;
        limb.knee.rotation.x = -leg.lower;
        limb.ankle.rotation.x = leg.upper + leg.lower;
        const hand = hands?.[i];
        let arm;
        if (hand) {
          // 어깨는 숙인 몸통을 따라 움직인다
          const z = hip[0] + Math.sin(lean) * shoulderY, y = hip[1] + Math.cos(lean) * shoulderY;
          arm = solve(hand[0] - z, hand[1] - y, UPPER, FORE + 0.08, -1);
        } else arm = { upper: 0.12 + swing[i], lower: 0.62 };
        limb.shoulder.rotation.x = -arm.upper - lean;
        limb.shoulder.rotation.z = (i ? -1 : 1) * (hand ? 0.02 : 0.2);
        limb.elbow.rotation.x = -arm.lower;
      });
    },
  };
}

// 덧신이 남긴 발자국: 가로줄 무늬
export function printTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64; canvas.height = 128;
  const g = canvas.getContext("2d");
  g.beginPath();
  g.ellipse(32, 40, 26, 36, 0, 0, Math.PI * 2);
  g.ellipse(32, 92, 22, 32, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(20,19,18,0.5)";
  g.fill();
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = "rgba(8,8,8,0.85)";
  for (let y = 6; y < 126; y += 11) g.fillRect(0, y, 64, 5);
  const texture = new CanvasTexture(canvas);
  texture.encoding = sRGBEncoding;
  return texture;
}

// 성조기: 위쪽 가로대에 매달고, 가로대가 다 펴지지 않아 물결친 모습
export function buildFlag() {
  const canvas = document.createElement("canvas");
  canvas.width = 494; canvas.height = 260;
  const g = canvas.getContext("2d");
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? "#f2efe8" : "#a8202f"; g.fillRect(0, i * 20, 494, 20); }
  g.fillStyle = "#28335f";
  g.fillRect(0, 0, 198, 140);
  g.fillStyle = "#f2efe8";
  for (let row = 0; row < 9; row++) for (let col = 0; col < (row % 2 ? 5 : 6); col++) {
    const x = 16.5 + (row % 2 ? 16.5 : 0) + col * 33, y = 14 + row * 14;
    g.beginPath();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 2.4 : 6, a = k * Math.PI / 5 - Math.PI / 2; g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)); }
    g.fill();
  }
  const map = new CanvasTexture(canvas);
  map.encoding = sRGBEncoding;
  map.anisotropy = 4;
  const flag = new Group();
  const metal = new MeshStandardMaterial({ color: "#c9ccd0", roughness: 0.4, metalness: 0.5 });
  add(flag, new CylinderGeometry(0.013, 0.013, 2.3, 10), metal, 0, 1.15, 0);
  add(flag, new CylinderGeometry(0.009, 0.009, 1.45, 8), metal, 0.72, 2.27, 0).rotation.z = Math.PI / 2;
  const cloth = new PlaneGeometry(1.42, 0.85, 40, 10);
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 0.71, y = 0.425 - p.getY(i);
    p.setZ(i, (0.025 + 0.035 * y) * Math.sin(x * 11 + y * 1.6) + 0.02 * Math.sin(x * 4.3));
  }
  cloth.computeVertexNormals();
  add(flag, cloth, new MeshStandardMaterial({ map, side: DoubleSide, roughness: 0.9, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.1 }), 0.72, 1.835, 0);
  return flag;
}

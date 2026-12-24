import {
  BufferGeometry,
  Float32BufferAttribute,
  Line,
  Sphere,
  LineBasicMaterial,
  Uint8BufferAttribute,
  Vector3,
} from "three";
import { isLowQuality, isSuperLowQuality } from "../data/preferences";
import { openOrbitPoint, orbitPoint } from "./orbitalMotion";

export function createOrbitPath(color, radius) {
  const positions = [];
  const colors = [];
  const r = (color >>> 16) & 0xff;
  const g = (color >>> 8) & 0xff;
  const b = color & 0xff;
  for (let i = 0; i <= 200; i++) {
    const fraction = i / 200;
    const step = fraction * Math.PI * 2;
    positions.push(radius * Math.cos(step), 0, radius * Math.sin(step));
    colors.push(r, g, b, (1 - fraction) * 255);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Uint8BufferAttribute(colors, 4, true));
  return new Line(
    geometry,
    new LineBasicMaterial({ vertexColors: true, transparent: true }),
  );
}

// 정적 타원 정점과 이심근점이각 단위벡터(aUnit)를 초기에 1회만 올리고, 궤도 꼬리 투명도는 프래그먼트 셰이더에서 계산한다.
// 매 프레임 400+개 위성의 720정점을 JS로 재계산·GPU 재업로드하던 병목(~3.5MB/프레임)을 0바이트로 없앤다.
export function createKeplerOrbitPath(elements, eccentricAnomaly = 0, options = {}) {
  const segments = options.minor
    ? (isLowQuality() ? 48 : 64)
    : options.moon
      ? (options.major ? (isSuperLowQuality() ? 64 : isLowQuality() ? 96 : 128) : (isLowQuality() ? 48 : 64))
      : options.planet
        ? (isSuperLowQuality() ? 128 : isLowQuality() ? 192 : 256)
        : (isSuperLowQuality() ? 96 : isLowQuality() ? 128 : 192);
  const positions = new Float32Array((segments + 1) * 3);
  const unitAngles = new Float32Array((segments + 1) * 2);
  // 타원 기저(중심·장축/단축 벡터)를 구해 정적 타원 좌표를 1회만 채운다.
  const periapsis = orbitPoint(elements, 0, new Vector3());
  const apoapsis = orbitPoint(elements, Math.PI, new Vector3());
  const center = periapsis.clone().add(apoapsis).multiplyScalar(0.5);
  const cosineAxis = periapsis.clone().sub(center);
  const sineAxis = orbitPoint(elements, Math.PI / 2, new Vector3()).sub(center);
  for (let index = 0; index <= segments; index++) {
    const angle = eccentricAnomaly + (index / segments) * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const offset = index * 3;
    positions[offset] = center.x + cosineAxis.x * c + sineAxis.x * s;
    positions[offset + 1] = center.y + cosineAxis.y * c + sineAxis.y * s;
    positions[offset + 2] = center.z + cosineAxis.z * c + sineAxis.z * s;
    unitAngles[index * 2] = c;
    unitAngles[index * 2 + 1] = s;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("aUnit", new Float32BufferAttribute(unitAngles, 2));
  // Full-ellipse bounds remain valid for every moving sample phase.
  geometry.boundingSphere = new Sphere(center.clone(), Math.max(cosineAxis.length(), sineAxis.length()) * 1.001);
  const headUniform = { value: eccentricAnomaly };
  const material = new LineBasicMaterial({
    color: elements.color,
    transparent: true,
    depthWrite: false,
  });
  // 모든 케플러 궤도선이 하나의 셰이더 프로그램을 공유하도록 고정 키를 지정한다.
  material.customProgramCacheKey = () => "kepler-orbit-trail";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHead = headUniform;
    shader.vertexShader = "attribute vec2 aUnit;\nvarying vec2 vUnit;\n"
      + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvUnit = aUnit;");
    shader.fragmentShader = "uniform float uHead;\nvarying vec2 vUnit;\n"
      + shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nfloat orbitAngle = atan(vUnit.y, vUnit.x);\ndiffuseColor.a *= 1.0 - fract((uHead - orbitAngle) / 6.28318530718);",
      );
  };
  const line = new Line(geometry, material);
  line.userData.updateTrail = (head) => {
    headUniform.value = head;
  };
  return line;
}


// An open conic has no artificial closing segment. The trail ends at its body.
export function createOpenOrbitPath(elements, progress) {
  const count = isLowQuality() ? 120 : 240;
  const geometry = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array((count+1)*3),3);
  const colors = [];
  for (let index=0; index<=count; index++) {
    colors.push((elements.color>>>16)&255,(elements.color>>>8)&255,elements.color&255,
      Math.round((1-index/count)*255));
  }
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',new Uint8BufferAttribute(colors,4,true));
  const line = new Line(geometry,new LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}));
  const point = new Vector3();
  geometry.boundingSphere = new Sphere(new Vector3(),elements.extent*1.01);
  let lastHead = NaN;
  line.userData.updateTrail = head => {
    if (Math.abs(head - lastHead) < 1e-4) return;
    lastHead = head;
    for (let index=0; index<=count; index++) {
      openOrbitPoint(elements,head*(1-index/count),point);
      positions.setXYZ(index,point.x,point.y,point.z);
    }
    positions.needsUpdate=true;
  };
  line.userData.updateTrail(progress);
  return line;
}

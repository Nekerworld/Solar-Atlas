import {
  BufferGeometry,
  ClampToEdgeWrapping,
  DataTexture,
  Float32BufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  NearestFilter,
  RGBAFormat,
  Sphere,
  UnsignedByteType,
  Vector3,
} from "three";
import { orbitPoint } from "./orbitalMotion";
import { isLowQuality } from "../data/preferences";

const TWO_PI = Math.PI * 2;
const _peri = new Vector3();
const _apo = new Vector3();
const _center = new Vector3();
const _cosAxis = new Vector3();
const _sinAxis = new Vector3();

/**
 * 한 행성(목성 107개·토성 277개 등)의 케플러 외곽 소위성(addedOuterMoon)을
 * InstancedMesh 1회 + 통합 LineSegments 1회(총 2 드로콜)로 묶어 그리는 배치 렌더러.
 * 수백 개의 개별 Mesh·Line 드로콜(~800회)로 인한 CPU·D3D11 ANGLE 병목을 제거한다.
 */
export class OuterMoonBatch {
  constructor(moons, sharedGeometry, sharedMaterial) {
    this.moons = moons;
    const count = moons.length;

    // 1. 위성 본체 배치 (InstancedMesh 1개로 모든 활성 소위성 렌더)
    this.mesh = new InstancedMesh(sharedGeometry, sharedMaterial, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.userData.instanceBodyNames = new Array(count);

    // 2. 궤도선 상태 DataTexture (위성당 1픽셀: R=머리 위상 0~255, G=유효 투명도 0~255)
    this.stateData = new Uint8Array(Math.max(1, count) * 4);
    this.stateTex = new DataTexture(this.stateData, Math.max(1, count), 1, RGBAFormat, UnsignedByteType);
    this.stateTex.minFilter = NearestFilter;
    this.stateTex.magFilter = NearestFilter;
    this.stateTex.wrapS = ClampToEdgeWrapping;
    this.stateTex.wrapT = ClampToEdgeWrapping;
    this.stateTex.generateMipmaps = false;
    this.stateTex.needsUpdate = true;

    // 3. 정적 타원 선분 정점 패킹 (위성당 segments * 2 정점)
    const segments = isLowQuality() ? 24 : 32;
    this._segments = segments;
    const vertsPerMoon = segments * 2;
    const totalVerts = count * vertsPerMoon;
    const positions = new Float32Array(totalVerts * 3);
    const unitAngles = new Float32Array(totalVerts * 2);
    const moonIndices = new Float32Array(totalVerts);

    const cosTable = new Float32Array(segments + 1);
    const sinTable = new Float32Array(segments + 1);
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * TWO_PI;
      cosTable[s] = Math.cos(a);
      sinTable[s] = Math.sin(a);
    }
    this._cosTable = cosTable;
    this._sinTable = sinTable;

    for (let m = 0; m < count; m++) {
      const baseV = m * vertsPerMoon;
      for (let s = 0; s < segments; s++) {
        const v0 = baseV + s * 2;
        const v1 = v0 + 1;
        unitAngles[v0 * 2] = cosTable[s];
        unitAngles[v0 * 2 + 1] = sinTable[s];
        unitAngles[v1 * 2] = cosTable[s + 1];
        unitAngles[v1 * 2 + 1] = sinTable[s + 1];
        moonIndices[v0] = m;
        moonIndices[v1] = m;
      }
    }

    const geometry = new BufferGeometry();
    this._positionAttr = new Float32BufferAttribute(positions, 3);
    geometry.setAttribute("position", this._positionAttr);
    geometry.setAttribute("aUnit", new Float32BufferAttribute(unitAngles, 2));
    geometry.setAttribute("aMoonIndex", new Float32BufferAttribute(moonIndices, 1));

    const material = new LineBasicMaterial({
      color: 0xadb5c4,
      transparent: true,
      depthWrite: false,
    });
    const stateTex = this.stateTex;
    const moonCount = Math.max(1, count);
    // 모든 배치 궤도선이 동일한 셰이더 프로그램을 공유한다.
    material.customProgramCacheKey = () => "batched-outer-moon-orbits";
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uMoonCount = { value: moonCount };
      shader.uniforms.uMoonState = { value: stateTex };
      shader.vertexShader =
        "attribute vec2 aUnit;\nattribute float aMoonIndex;\nuniform float uMoonCount;\nuniform sampler2D uMoonState;\nvarying vec2 vUnit;\nvarying float vMoonHead;\nvarying float vMoonOpacity;\n"
        + shader.vertexShader
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n"
            + "vec4 moonSt = texture2D(uMoonState, vec2((aMoonIndex + 0.5) / uMoonCount, 0.5));\n"
            + "vUnit = aUnit;\n"
            + "vMoonHead = moonSt.r * 6.28318530718;\n"
            + "vMoonOpacity = moonSt.g;",
          )
          .replace(
            "#include <project_vertex>",
            "#include <project_vertex>\n"
            + "if (moonSt.g < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);",
          );
      shader.fragmentShader =
        "varying vec2 vUnit;\nvarying float vMoonHead;\nvarying float vMoonOpacity;\n"
        + shader.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n"
          + "if (vMoonOpacity < 0.004) discard;\n"
          + "float orbitAngle = atan(vUnit.y, vUnit.x);\n"
          + "float trailAlpha = 1.0 - fract((vMoonHead - orbitAngle) / 6.28318530718);\n"
          + "diffuseColor.a *= vMoonOpacity * trailAlpha;",
        );
    };

    this.orbits = new LineSegments(geometry, material);
    this.orbits.frustumCulled = false;
    this.orbits.visible = false;
    this.activeOrbitCount = 0;
    this._hadActiveOrbits = false;

    this.rebuildOrbits();
  }

  /** 실제 크기 / 시각화 크기 전환 시 모든 배치 소위성의 정적 타원 좌표를 한 번에 갱신한다. */
  rebuildOrbits() {
    const pos = this._positionAttr.array;
    const cosTable = this._cosTable;
    const sinTable = this._sinTable;
    const segments = this._segments;
    const vertsPerMoon = segments * 2;
    let maxRadius = 1;

    for (let m = 0; m < this.moons.length; m++) {
      const elements = this.moons[m].data.orbit;
      orbitPoint(elements, 0, _peri);
      orbitPoint(elements, Math.PI, _apo);
      _center.copy(_peri).add(_apo).multiplyScalar(0.5);
      _cosAxis.copy(_peri).sub(_center);
      orbitPoint(elements, Math.PI / 2, _sinAxis).sub(_center);
      const bound = _center.length() + Math.max(_cosAxis.length(), _sinAxis.length());
      if (bound > maxRadius) maxRadius = bound;

      const baseV = m * vertsPerMoon;
      for (let s = 0; s < segments; s++) {
        const x0 = _center.x + _cosAxis.x * cosTable[s] + _sinAxis.x * sinTable[s];
        const y0 = _center.y + _cosAxis.y * cosTable[s] + _sinAxis.y * sinTable[s];
        const z0 = _center.z + _cosAxis.z * cosTable[s] + _sinAxis.z * sinTable[s];
        const x1 = _center.x + _cosAxis.x * cosTable[s + 1] + _sinAxis.x * sinTable[s + 1];
        const y1 = _center.y + _cosAxis.y * cosTable[s + 1] + _sinAxis.y * sinTable[s + 1];
        const z1 = _center.z + _cosAxis.z * cosTable[s + 1] + _sinAxis.z * sinTable[s + 1];
        const i0 = (baseV + s * 2) * 3;
        const i1 = i0 + 3;
        pos[i0] = x0; pos[i0 + 1] = y0; pos[i0 + 2] = z0;
        pos[i1] = x1; pos[i1 + 1] = y1; pos[i1 + 2] = z1;
      }
    }
    this._positionAttr.needsUpdate = true;
    this.orbits.geometry.boundingSphere = new Sphere(new Vector3(), maxRadius * 1.01);
    this.mesh.boundingSphere = new Sphere(new Vector3(), maxRadius * 1.02);
  }

  /** 매 프레임 tick 이후 가시 소위성들의 위치·크기 행렬만 InstancedMesh 버퍼에 기록한다. */
  syncMeshes() {
    const matrices = this.mesh.instanceMatrix.array;
    const names = this.mesh.userData.instanceBodyNames;
    let count = 0;
    for (let i = 0; i < this.moons.length; i++) {
      const child = this.moons[i];
      if (!child.root.visible || !child.body.visible) continue;
      const r = child.data.radius;
      const p = child.offset.position;
      const o = count * 16;
      matrices[o] = r; matrices[o + 1] = 0; matrices[o + 2] = 0; matrices[o + 3] = 0;
      matrices[o + 4] = 0; matrices[o + 5] = r; matrices[o + 6] = 0; matrices[o + 7] = 0;
      matrices[o + 8] = 0; matrices[o + 9] = 0; matrices[o + 10] = r; matrices[o + 11] = 0;
      matrices[o + 12] = p.x; matrices[o + 13] = p.y; matrices[o + 14] = p.z; matrices[o + 15] = 1;
      names[count] = child.data.name;
      count++;
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    if (count > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** 매 프레임 updateLabels 이후 소위성들의 궤도 머리 위상과 투명도를 1D DataTexture로 갱신한다. */
  syncOrbits(focusedBody, showOrbitPaths) {
    if (!showOrbitPaths) {
      this.orbits.visible = false;
      this.activeOrbitCount = 0;
      return;
    }
    const data = this.stateData;
    let activeCount = 0;
    for (let i = 0; i < this.moons.length; i++) {
      const child = this.moons[i];
      const base = i * 4;
      const visible = child.root.visible && child.body.visible && child.detailOpacity > 0.001;
      if (!visible) {
        data[base + 1] = 0;
        continue;
      }
      const opacity = child.detailOpacity * (focusedBody === child.data.name ? 0.65 : 0.10);
      if (opacity <= 0.004) {
        data[base + 1] = 0;
        continue;
      }
      const headNorm = (((child.trailHead % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI;
      data[base] = Math.round(headNorm * 255);
      data[base + 1] = Math.round(Math.min(1, opacity) * 255);
      data[base + 2] = 255;
      data[base + 3] = 255;
      activeCount++;
    }
    this.activeOrbitCount = activeCount;
    this.orbits.visible = activeCount > 0;
    if (activeCount > 0 || this._hadActiveOrbits) {
      this.stateTex.needsUpdate = true;
      this._hadActiveOrbits = activeCount > 0;
    }
  }

  dispose() {
    // mesh의 geometry/material은 공용 자원이므로 여기서 dispose하지 않는다.
    this.mesh.dispose?.();
    this.orbits.geometry.dispose();
    this.orbits.material.dispose();
    this.stateTex.dispose();
  }
}

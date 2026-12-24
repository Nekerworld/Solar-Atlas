import {
  BufferAttribute, CanvasTexture, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion,
  RepeatWrapping, Vector3,
} from "three";

// 대기가 있는 천체에 내려갈 때 지나는 구름층.
// 기체 주변에만 넓은 구름판 두 장(층 윗면·아랫면)을 지면과 나란히 깔고, 층 안에 들어가면 화면이 구름빛으로 뿌옇게 덮인다.
// 무늬는 천체의 경도·위도에 고정돼 있어 기체가 움직이면 구름이 지나간다. 단위: km (장면 좌표)
export const CLOUDS = {
  Earth: { altitude: 5, thickness: 3, color: 0xffffff, opacity: 0.9 },
  Venus: { altitude: 58, thickness: 14, color: 0xf2deaa, opacity: 1 },
  Titan: { altitude: 70, thickness: 40, color: 0xd9a75a, opacity: 0.95 },
  Mars: { altitude: 18, thickness: 6, color: 0xf0d8c0, opacity: 0.35 },
};
const SHEET_KM = 700; // 층 가까이에서의 구름판 지름
const TILE_KM = 45; // 구름 덩어리 크기
const smooth = (t) => t * t * (3 - 2 * t);

// 이음매 없이 반복되는 구름 무늬 (주기적 값 잡음)
function cloudTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(size, size);
  const lattice = (period, seed) => {
    const values = new Float32Array(period * period);
    let h = seed;
    for (let i = 0; i < values.length; i++) {
      h = (h * 1664525 + 1013904223) >>> 0;
      values[i] = h / 4294967295;
    }
    return (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const fx = x - xi, fy = y - yi;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (a, b) => values[((b % period + period) % period) * period + ((a % period + period) % period)];
      return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy;
    };
  };
  const octaves = [4, 8, 16, 32, 64].map((period, index) => ({ period, noise: lattice(period, 97 + index * 31), amp: 0.5 ** index }));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let value = 0, norm = 0;
      for (const { period, noise, amp } of octaves) {
        value += amp * noise(x / size * period, y / size * period);
        norm += amp;
      }
      value /= norm;
      // 뭉게구름: 문턱 아래는 비우고 위로 갈수록 짙게
      const alpha = Math.min(1, Math.max(0, (value - 0.42) / 0.25));
      const i = (y * size + x) * 4;
      const shade = 255;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = shade;
      image.data[i + 3] = alpha * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

// 가장자리로 갈수록 투명해지는 판 (정점 알파).
// 천체 곡면을 따라 휘도록 z에 -(x²+y²)/2를 넣어 둔다: scale.z = 지름² / 층 반지름이면
// 가운데에서 r만큼 떨어진 곳이 r²/2R(구면의 처짐)만큼 내려가, 높이 올라가도 평평한 원반으로 보이지 않는다.
function fadedPlane() {
  const geometry = new PlaneGeometry(1, 1, 48, 48);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    position.setZ(i, -(x * x + y * y) / 2);
    const r = Math.hypot(x, y) * 2;
    colors.set([1, 1, 1, Math.max(0, 1 - r) ** 1.5], i * 4);
  }
  geometry.computeBoundingSphere();
  geometry.setAttribute("color", new BufferAttribute(colors, 4));
  return geometry;
}

export function createCloudLayers() {
  const group = new Group();
  group.visible = false;
  const texture = cloudTexture();
  const geometry = fadedPlane();
  const sheets = [0, 1].map((index) => {
    const material = new MeshBasicMaterial({
      map: index ? texture : texture.clone(), vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide,
    });
    material.map.wrapS = material.map.wrapT = RepeatWrapping;
    material.map.needsUpdate = true;
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -50;
    group.add(mesh);
    return mesh;
  });
  const fogMaterial = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  const fog = new Mesh(new PlaneGeometry(1, 1), fogMaterial);
  fog.frustumCulled = false;
  fog.renderOrder = 12;
  const fogHolder = new Group();
  fogHolder.add(fog);
  fog.position.z = -1;

  const up = new Vector3();
  const east = new Vector3();
  const north = new Vector3();
  const axis = new Vector3();
  const local = new Vector3();
  const basis = new Matrix4();
  const inverse = new Quaternion();

  return {
    object: group,
    fogObject: fogHolder,
    // well: 지금 중력장(미터 단위), position: 기체 위치(m), day: 낮 정도(0~1)
    update(camera, well, position, day) {
      const clouds = well && CLOUDS[well.id?.replace(/^sol:/, "") ?? ""] ;
      if (!clouds) {
        group.visible = false;
        fogHolder.visible = false;
        return;
      }
      const distanceKm = position.distanceTo(well.center) / 1000;
      const height = distanceKm - well.radius / 1000; // 해수면(기준 반경) 위 km
      const top = clouds.altitude + clouds.thickness / 2;
      const bottom = clouds.altitude - clouds.thickness / 2;
      // 층 위로 멀리 떨어지면 서서히 사라진다(지구는 그동안 궤도 구름 껍질이 나타나 이어받는다)
      const reach = Math.max(25, clouds.thickness * 8);
      const fade = smooth(Math.min(1, Math.max(0, 1 - (height - top) / reach)));
      group.visible = fade > 0.01;
      // 층에서 멀어질수록 판을 지평선 가까이까지 넓혀, 판 가장자리가 행성 한가운데 원으로 보이지 않게 한다
      const layerRadius = well.radius / 1000 + clouds.altitude;
      const above = Math.max(0, height - clouds.altitude);
      const horizon = Math.sqrt(above * (2 * layerRadius + above));
      const sheetKm = Math.min(layerRadius * 1.2, Math.max(SHEET_KM, horizon * 2.4));
      // 밤에도 검게 보이지 않도록 흰빛을 넉넉히 남긴다
      const light = 0.8 + 0.2 * day;
      if (group.visible) {
        up.copy(position).sub(well.center).normalize();
        axis.set(0, 1, 0).applyQuaternion(well.quaternion);
        north.copy(axis).addScaledVector(up, -axis.dot(up));
        if (north.lengthSq() < 1e-8) north.set(1, 0, 0).addScaledVector(up, -up.x);
        north.normalize();
        east.crossVectors(north, up).normalize();
        // 무늬를 경도·위도에 고정: 천체 기준 방향 → (경도 km, 위도 km)
        local.copy(up).applyQuaternion(inverse.copy(well.quaternion).invert());
        const lat = Math.asin(Math.max(-1, Math.min(1, local.y)));
        const lon = Math.atan2(local.z, -local.x);
        const radiusKm = well.radius / 1000 + clouds.altitude;
        const u = lon * radiusKm * Math.cos(lat) / TILE_KM;
        const v = lat * radiusKm / TILE_KM;
        basis.makeBasis(east, north, up);
        sheets.forEach((sheet, index) => {
          const layer = index ? bottom : top;
          sheet.position.copy(up).multiplyScalar(layer - height).add(camera.position);
          sheet.quaternion.setFromRotationMatrix(basis);
          sheet.scale.set(sheetKm, sheetKm, sheetKm * sheetKm / (layerRadius + layer - clouds.altitude));
          const map = sheet.material.map;
          const repeat = sheetKm / TILE_KM * (index ? 1.3 : 1);
          map.repeat.set(repeat, repeat);
          map.offset.set(((u * (index ? 1.3 : 1)) % 1) - repeat / 2, ((v * (index ? 1.3 : 1)) % 1) - repeat / 2);
          sheet.material.color.setHex(clouds.color).multiplyScalar(index ? light * 0.92 : light);
          sheet.material.opacity = clouds.opacity * fade;
        });
      }
      // 층 안: 화면이 구름빛으로 뿌옇게
      const inside = height < top && height > bottom
        ? Math.min(1, Math.min(top - height, height - bottom) / (clouds.thickness * 0.2)) : 0;
      fogHolder.visible = inside > 0.01;
      if (fogHolder.visible) {
        fogHolder.position.copy(camera.position);
        fogHolder.quaternion.copy(camera.quaternion);
        const halfHeight = Math.tan(camera.fov * Math.PI / 360);
        fog.scale.set(halfHeight * 2.2 * camera.aspect, halfHeight * 2.2, 1);
        fogMaterial.color.setHex(clouds.color).multiplyScalar(light);
        fogMaterial.opacity = inside * 0.85 * clouds.opacity;
      }
    },
    dispose() {
      for (const sheet of sheets) {
        sheet.material.map.dispose();
        sheet.material.dispose();
      }
      geometry.dispose();
      fog.geometry.dispose();
      fogMaterial.dispose();
    },
  };
}

import { CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from "three";

// 지표 근처 기체 그림자: 해 반대편 지면에 놓는 부드러운 타원 얼룩(블롭 그림자).
// 행성 크기 장면에서 실시간 그림자 맵은 무겁고 정밀도도 모자라, 가벼운 얼룩 하나로 지면과의 거리감을 준다.
//  - 바퀴 아래 고도 SHADOW_RANGE(m) 위로 오르면 서서히 사라진다
//  - 해가 지평선 가까이 낮으면 옅어지고, 지면 아래면 보이지 않는다
//  - 기수 방향으로 길쭉하게 놓는다
const SHADOW_RANGE = 400;
const LENGTH = 15; // m: 기체 길이 방향
const WIDTH = 13; // m: 날개 방향
const LIFT = 0.35; // m: 지면과 겹쳐 깜빡이지 않게 살짝 띄운다

function blobTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d");
  const gradient = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  gradient.addColorStop(0, "rgba(0,0,0,1)");
  gradient.addColorStop(0.55, "rgba(0,0,0,0.75)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

export function createShipShadow() {
  const texture = blobTexture();
  const material = new MeshBasicMaterial({
    map: texture, color: 0x000000, transparent: true, opacity: 0, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  const up = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const point = new Vector3();
  const basis = new Matrix4();

  return {
    object: mesh,
    // state: 비행 상태(m), well: 지금 중력장(지면 반경 surface 포함), sun: 기체에서 해 쪽 단위 벡터, shipHeight: 바퀴 바닥 ~ 눈 높이(m)
    update(state, well, sun, shipHeight = 3) {
      mesh.visible = false;
      if (!well?.solid || state.warping) return;
      up.copy(state.position).sub(well.center);
      const height = up.length() - well.surface;
      up.normalize();
      const clearance = height - shipHeight;
      const sunUp = sun.dot(up);
      if (clearance > SHADOW_RANGE || sunUp < 0.03) return;
      // 해 반대쪽으로 그은 직선이 지면(높이 height 아래 평면)과 만나는 곳. 해가 낮아도 너무 멀리 늘어나지 않게 자른다
      const travel = Math.min(height / Math.max(sunUp, 0.2), height * 4);
      point.copy(sun).multiplyScalar(-travel);
      point.addScaledVector(up, -(point.dot(up) + height) + LIFT);
      // 기수 방향을 지면에 눕혀 타원의 긴 쪽으로
      forward.set(0, 0, -1).applyQuaternion(state.attitude);
      forward.addScaledVector(up, -forward.dot(up));
      if (forward.lengthSq() < 1e-6) {
        // 기수가 거의 수직이면 기체 배 방향을 지면에 눕혀 쓴다
        forward.set(0, -1, 0).applyQuaternion(state.attitude);
        forward.addScaledVector(up, -forward.dot(up));
      }
      forward.normalize();
      right.crossVectors(forward, up).normalize();
      basis.makeBasis(right, forward, up);
      mesh.quaternion.setFromRotationMatrix(basis);
      mesh.position.copy(point).multiplyScalar(1 / 1000);
      // 높을수록 크고 흐리게
      const spread = 1 + Math.max(0, clearance) / 120;
      mesh.scale.set(WIDTH * spread / 1000, LENGTH * spread / 1000, 1);
      const fade = 1 - Math.max(0, clearance) / SHADOW_RANGE;
      material.opacity = 0.55 * fade * fade * Math.min(1, (sunUp - 0.03) / 0.15) / spread;
      mesh.visible = material.opacity > 0.01;
    },
    dispose() {
      texture.dispose();
      material.dispose();
      mesh.geometry.dispose();
    },
  };
}

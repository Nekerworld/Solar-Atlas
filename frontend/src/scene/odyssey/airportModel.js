import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Vector3 } from "three";
import { earthRunway, runwayForward, runwayRight, runwayUp } from "../../data/odysseyAirports";

const UP = new Vector3(...runwayUp);
const FORWARD = new Vector3(...runwayForward);
const RIGHT = new Vector3(...runwayRight);
const BACK = FORWARD.clone().negate();
const { length, width, elevation } = earthRunway;

// y = 위, -z = 활주로 정방향. 치수는 m이며 지구 메시의 반경 스케일을 상쇄한다.
export function createAirportModel(earthMesh, radiusMetres) {
  const group = new Group();
  group.name = earthRunway.name;
  group.position.copy(UP).multiplyScalar(1 + elevation / radiusMetres);
  group.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(RIGHT, UP, BACK));
  group.scale.setScalar(1 / radiusMetres);
  earthMesh.add(group);

  const detail = new Group();
  group.add(detail);
  const box = new BoxGeometry();
  const pavement = new MeshLambertMaterial({ color: 0x30343b });
  const simpleRunway = new Mesh(box, pavement);
  simpleRunway.scale.set(width, .12, length);
  simpleRunway.position.y = .09;
  group.add(simpleRunway);

  const matrix = new Matrix4();
  function blocks(color, parts) {
    const mesh = new InstancedMesh(box, new MeshLambertMaterial({ color }), parts.length);
    parts.forEach(([x, y, z, w, h, d], i) => {
      matrix.makeScale(w, h, d).setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
    });
    detail.add(mesh);
  }

  blocks(0x41444a, [
    [75, .05, 0, 24, .10, 3200], [48, .05, 1450, 52, .10, 22],
    [48, .05, -1450, 52, .10, 22], [155, .05, 300, 188, .10, 410],
  ]);
  const paint = [];
  for (let z = -1500; z <= 1500; z += 60) paint.push([0, .16, z, .9, .018, 26]);
  for (const side of [-1, 1]) {
    paint.push([side * (width / 2 - 1), .16, 0, .75, .018, length - 35]);
    for (const end of [-1, 1]) {
      for (let i = 0; i < 4; i++) paint.push([side * (3 + i * 5), .16, end * 1765, 2.5, .018, 36]);
      paint.push([side * 11, .16, end * 1470, 6, .018, 38]);
      for (const offset of [90, 145]) paint.push([side * 12, .16, end * (1470 - offset), 3, .018, 22]);
    }
  }
  blocks(0xe9edf0, paint);
  blocks(0xddae44, [[75, .12, 0, .45, .025, 2850], [145, .12, 300, 115, .025, .45]]);
  blocks(0x9a9da0, [[169, 9, 242, 62, 18, 56], [168, 7, 350, 46, 14, 48], [237, 14, 445, 9, 28, 9]]);
  blocks(0x6c98aa, [[237, 29, 445, 15, 4, 15]]);
  blocks(0x424951, [[169, 9, 213.8, 50, 13, .6], [168, 7, 325.8, 38, 11, .6], [237, 31.5, 445, 16, 1, 16]]);

  const localShip = new Vector3();
  const inverse = earthMesh.quaternion.clone();
  return {
    update(shipOffsetKm) {
      localShip.copy(shipOffsetKm).multiplyScalar(1000)
        .applyQuaternion(inverse.copy(earthMesh.quaternion).invert())
        .addScaledVector(UP, -(radiusMetres + elevation));
      const distanceSq = localShip.lengthSq();
      group.visible = distanceSq < 90000 ** 2;
      detail.visible = distanceSq < 14000 ** 2;
    },
    dispose() {
      group.removeFromParent();
      box.dispose();
      pavement.dispose();
      for (const mesh of detail.children) { mesh.dispose?.(); mesh.material.dispose(); }
    },
  };
}

export function runwaySpawn(radius) {
  const backFromCenter = length / 2 - 32;
  const point = UP.clone().multiplyScalar(radius + elevation).addScaledVector(FORWARD, -backFromCenter);
  const up = point.clone().normalize();
  const forward = FORWARD.clone().addScaledVector(up, -FORWARD.dot(up)).normalize();
  const right = forward.clone().cross(up);
  return { point, up, basis: new Matrix4().makeBasis(right, up, forward.negate()) };
}

export function runwayAlignment(localPosition, localDirection, radius) {
  const offset = localPosition.clone().addScaledVector(UP, -(radius + elevation));
  const crossTrack = offset.dot(RIGHT);
  const along = offset.dot(FORWARD);
  if (Math.abs(along) > 16000 || Math.abs(crossTrack) > 5000 || Math.abs(offset.dot(UP)) > 3200) return null;
  const ahead = localDirection.dot(FORWARD);
  const headingError = Math.atan2(localDirection.dot(RIGHT), Math.abs(ahead)) * 180 / Math.PI;
  const direction = ahead < 0 ? -1 : 1;
  return { name: earthRunway.name, heading: (earthRunway.heading + (direction < 0 ? 180 : 0)) % 360,
    headingError: Math.round(headingError * direction) || 0, crossTrack: Math.round(crossTrack * direction) || 0 };
}

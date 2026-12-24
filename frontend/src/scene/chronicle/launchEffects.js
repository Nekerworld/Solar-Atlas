import { buildContrail, buildVaporCone } from "./launchClouds";
import { EARTH_R } from "./paths";
import { boosterPropellant, propellantOf, setPlumeAltitude, tickPlumes } from "./plumeStyles";
import { M, toV } from "./stageShared";

export function createLaunchClouds({ plan, spec, launchNear, plumeLauncher }) {
  // 발사 구름: 상승 비행운(대기 중 1단·부스터 배기)과 음속 돌파 응결 원뿔
  const firstBurnSec = ((plan.sepJd[0] ?? plan.insertJd ?? plan.endJd) - plan.t0) * 86400;
  const secondBurnSec = plan.sepJd[1] ? (plan.sepJd[1] - plan.t0) * 86400 : firstBurnSec;
  const contrail = spec.kind === "hop" ? null : buildContrail({
    craftAt: sec => toV(plan.craft(plan.t0 + sec / 86400)),
    altitudeAt: sec => (toV(plan.craft(plan.t0 + sec / 86400)).length() - EARTH_R) * 1000,
    emitters: sec => {
      if (sec < firstBurnSec) return [...new Set([propellantOf(plumeLauncher(), 0), boosterPropellant(plumeLauncher())])];
      if (sec < secondBurnSec) return [propellantOf(plumeLauncher(), 1)];
      return [];
    },
    maxSec: Math.min(240, Math.max(30, secondBurnSec)),
  });
  if (contrail) launchNear.add(contrail.points);
  const vapor = spec.kind === "hop" ? null : buildVaporCone();
  if (vapor) launchNear.add(vapor.mesh);

  return ({ age, groundSpeed, craftPos, direction, attitude, padPosition, stackHeight, stageRadius, camera, viewportHeight }) => {
    const altKm = (craftPos.length() - EARTH_R) * 1000;
    setPlumeAltitude(altKm);
    const pxScale = viewportHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
    const now = performance.now() / 1000;
    if (contrail) {
      contrail.points.visible = age > 0 && age < 900;
      if (contrail.points.visible) contrail.update(age, padPosition, M, pxScale);
    }
    if (vapor) {
      vapor.update(age > 0 ? groundSpeed : 0, altKm, now);
      if (vapor.mesh.visible) {
        const height = stackHeight ?? 40;
        const radius = Math.max(3, (stageRadius ?? 2) * 1.5);
        vapor.mesh.position.copy(craftPos).addScaledVector(direction, height * 0.68 * M);
        vapor.mesh.quaternion.copy(attitude);
        vapor.mesh.scale.set(radius * M, height * 0.4 * M, radius * M);
      }
    }
    tickPlumes(now);
  };
}

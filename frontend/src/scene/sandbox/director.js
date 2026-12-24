import * as THREE from "three";

// 연출 카메라: 사건이 난 천체로 다가갔다가(IN), 천천히 돌며 비추고(hold), 원래 보던 자리로 돌아온다(OUT).
// 원래 자리는 따라가던 천체를 기준으로 기억하므로 그사이 천체가 움직여도 어긋나지 않는다. 좌표는 모두 원점 이동 전의 절대 좌표
const IN = 1.5;
const OUT = 2;
// 한 번 비춘 뒤, 그리고 사용자가 시점을 만진 뒤에는 잠시 나서지 않는다
const REST = 5000;
const HANDS_ON = 1500;
const ORBIT_SPEED = 0.05;
const UP = new THREE.Vector3(0, 1, 0);
const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));

export function createDirector() {
  let shot = null;
  let quietUntil = 0;
  return {
    active: () => Boolean(shot),
    start({ id, at, distance, hold, target, offset, turn = 0, now }) {
      if (shot) {
        // 비추던 천체의 다음 국면(폭발 직전 → 폭발)이면 되돌아가지 않고 거리만 새로 맞춘다
        if (shot.id !== id) return false;
        shot.distance = distance;
        shot.until = Math.max(now, shot.start + IN * 1000) + hold * 1000;
        return true;
      }
      if (now < quietUntil) return false;
      shot = { id, at: at.slice(), distance, reach: distance, base: target.clone(), offset: offset.clone(), turn, start: now, last: now,
        until: now + (IN + hold) * 1000 };
      return true;
    },
    // 이번 프레임의 { target, offset }. 끝나면 null을 돌려주고 원래 시점으로 넘긴다
    update(now, locate, followed) {
      if (!shot) return null;
      const dt = Math.min(0.1, (now - shot.last) / 1000);
      shot.last = now;
      shot.at = locate(shot.id)?.slice() ?? shot.at;
      if (followed) shot.base.fromArray(followed);
      const leaving = (now - shot.until) / 1000 / OUT;
      if (leaving >= 1) {
        const last = { target: shot.base.clone(), offset: shot.offset.clone() };
        shot = null;
        quietUntil = now + REST;
        return last;
      }
      const p = Math.min((now - shot.start) / 1000 / IN, 1) * (1 - Math.max(0, leaving));
      // 먼저 천체를 화면 가운데로 데려온 뒤 거리를 로그로 줄인다. 돌아갈 때는 그 반대 순서가 된다
      const aim = ease(p / 0.6), zoom = ease((p - 0.25) / 0.75);
      shot.reach *= (shot.distance / shot.reach) ** (1 - Math.exp(-dt * 2.2));
      const length = shot.offset.length();
      const angle = zoom * (shot.turn + ORBIT_SPEED * (now - shot.start) / 1000);
      return {
        target: shot.base.clone().lerp(new THREE.Vector3().fromArray(shot.at), aim),
        offset: shot.offset.clone().multiplyScalar((shot.reach / length) ** zoom).applyAxisAngle(UP, angle),
      };
    },
    // 사용자가 시점을 잡았다: 지금 비추던 천체를 돌려주고 그 자리에서 멈춘다
    release(now) {
      quietUntil = Math.max(quietUntil, now + HANDS_ON);
      const id = shot?.id ?? null;
      if (shot) quietUntil = now + REST;
      shot = null;
      return id;
    },
    cancel() { shot = null; },
  };
}

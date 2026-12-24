// 크로니클 무대 HTML 라벨

import { V } from "./stageShared";

// 라벨(HTML) 묶음
// 카메라에서 점까지의 선분이 구(천체) 안을 지나면 가려진 것으로 본다
export function hiddenBehind(eye, point, spheres) {
  const d = V().subVectors(point, eye);
  const length = d.length();
  d.divideScalar(length || 1);
  for (const [center, radius] of spheres) {
    const t = V().subVectors(center, eye).dot(d);
    if (t <= 0 || t >= length) continue;
    const closest = V().copy(eye).addScaledVector(d, t);
    if (closest.distanceToSquared(center) < radius * radius * 0.98) return true;
  }
  return false;
}

export function createLabels(host) {
  const layer = document.createElement("div");
  layer.className = "stage-labels";
  host.append(layer);
  const items = [];
  return {
    layer,
    add(text, kind, world, getter, options = {}) {
      const el = document.createElement("span");
      el.className = `stage-label stage-label--${kind}`;
      if (options.html) el.innerHTML = options.html; else el.textContent = text;
      if (options.title) el.title = options.title;
      layer.append(el);
      const item = { el, world, getter, kind, visible: true, always: !!options.always, occluders: options.occluders ?? null };
      items.push(item);
      return item;
    },
    update(camera, world, width, height, enabled) {
      const p = V();
      for (const item of items) {
        let show = (enabled || item.always) && item.world === world && item.visible;
        if (show) {
          const pos = item.getter(p);
          if (!pos) show = false;
          else if (item.occluders && hiddenBehind(camera.position, pos, item.occluders())) show = false;
          else {
            p.project(camera);
            show = p.z < 1 && p.z > -1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
            if (show) item.el.style.transform = `translate(${((p.x + 1) / 2 * width).toFixed(1)}px, ${((1 - p.y) / 2 * height).toFixed(1)}px)`;
          }
        }
        item.el.style.display = show ? "" : "none";
      }
    },
    dispose() { layer.remove(); },
  };
}

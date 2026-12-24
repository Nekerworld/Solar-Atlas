import { Vector3 } from "three";
import { discoverSurfaceEgg, isUndiscoveredSurfaceEgg } from "../data/easterEggs";
import { loadObjectRecords } from "../data/objectRecords";
import { loadUniverseSurfacePlaces } from "../data/surfacePlaces";
import { projectedDiameterFraction, smoothVisibility } from "./detailVisibility";

const tierStarts = [0.26, 0.43, 0.66, 0.88];
const MAX_RENDER_TIER = 1;
const LABEL_GAP = 4;
// Prefer the geographic anchor, then nearby rows and columns.
const LABEL_OFFSETS = [
  [0, 0], [0, -1], [0, 1], [0, -2], [0, 2],
  [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1],
  [-2, 0], [2, 0], [-2, -2], [2, -2], [-2, 2], [2, 2], [0, -3], [0, 3],
];

export function surfaceDirection(latitude, longitude) {
  const lat = latitude * Math.PI / 180;
  const lng = longitude * Math.PI / 180;
  // The equirectangular surface texture has 0° longitude at u=.5.
  return new Vector3(Math.cos(lat) * Math.cos(lng), Math.sin(lat), -Math.cos(lat) * Math.sin(lng));
}

export class SurfaceLabels {
  localCamera = new Vector3();
  projected = new Vector3();
  places = [];
  disposed = false;

  constructor(container, body, select) {
    this.overlay = document.createElement("div");
    this.overlay.className = "surface-place-labels";
    this.overlay.hidden = true;
    container.append(this.overlay);
    loadUniverseSurfacePlaces(body).then(places => {
      if (this.disposed) return;
      if (places.some(place => place.easterEgg)) void loadObjectRecords();
      const fragment = document.createDocumentFragment();
      // 화면에는 주요 지명(등급 0~1)만: 나머지(크레이터 이름 수천 개 등)는 검색·도감에서만 찾을 수 있다
      this.places = places.filter(place => place.easterEgg || (place.tier ?? 0) <= MAX_RENDER_TIER).map(place => {
        const label = document.createElement("button");
        label.type = "button";
        if (place.easterEgg) label.classList.add("surface-egg-label");
        label.addEventListener("click", event => {
          event.stopPropagation();
          select(place, label);
          if (place.easterEgg) void discoverSurfaceEgg(place);
        });
        label.textContent = isUndiscoveredSurfaceEgg(place) ? "???" : place.displayName;
        label.hidden = true;
        fragment.append(label);
        return {
          missionLinked: false,
          start: tierStarts[place.tier] ?? tierStarts.at(-1),
          direction: surfaceDirection(place.latitude, place.longitude),
          label, place,
        };
      });
      this.overlay.append(fragment);
      void import("../data/chronicle/exploration").then(({ placeMissions }) => {
        if (this.disposed) return;
        for (const item of this.places) {
          item.missionLinked = placeMissions(item.place).length > 0;
          item.label.classList.toggle("surface-mission-label", item.missionLinked);
        }
        this.places.sort((a, b) => Number(b.missionLinked) - Number(a.missionLinked) || a.start - b.start);
      }).catch(error => console.warn(error));
    }).catch(error => console.warn(error));
  }

  update(mesh, radius, camera, cameraPosition, width, height, visible) {
    if (!visible || !this.places.length) {
      this.overlay.hidden = true;
      return;
    }
    this.localCamera.copy(cameraPosition).applyMatrix4(mesh.matrixWorld.clone().invert());
    const distance = this.localCamera.length();
    const diameter = projectedDiameterFraction(radius, distance, camera.getEffectiveFOV());
    this.overlay.hidden = diameter <= tierStarts[0];
    if (this.overlay.hidden) return;
    this.localCamera.normalize();
    const horizon = radius / distance;
    const candidates = [];
    for (const { direction, start, label, place } of this.places) {
      if (place.easterEgg) {
        const hidden = isUndiscoveredSurfaceEgg(place);
        const title = hidden ? "???" : place.displayName;
        if (label.textContent !== title) label.textContent = title;
      }
      const facing = direction.dot(this.localCamera);
      const opacity = smoothVisibility(diameter, start, start + 0.12) *
        smoothVisibility(facing, horizon, Math.min(1, horizon + 0.1));
      if (opacity <= 0.01) {
        label.hidden = true;
        continue;
      }
      const point = this.projected.copy(direction).multiplyScalar(radius)
        .applyMatrix4(mesh.matrixWorld).project(camera);
      label.hidden = Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1;
      if (label.hidden) continue;
      candidates.push({
        label, opacity,
        x: (1 + point.x) * width / 2,
        y: (1 - point.y) * height / 2,
      });
    }

    // Measure before updating transforms to keep DOM reads and writes in separate passes.
    for (const candidate of candidates) {
      candidate.halfWidth = candidate.label.offsetWidth / 2;
      candidate.halfHeight = candidate.label.offsetHeight / 2;
    }
    const placed = [];
    for (const { label, opacity, x, y, halfWidth, halfHeight } of candidates) {
      const minX = halfWidth + LABEL_GAP;
      const minY = halfHeight + LABEL_GAP;
      const centerX = Math.max(minX, Math.min(width - minX, x));
      const centerY = Math.max(minY, Math.min(height - minY, y));
      let box;
      if (width >= 2 * minX && height >= 2 * minY) {
        const step = 2 * halfHeight + LABEL_GAP + 1;
        for (const [column, row] of LABEL_OFFSETS) {
          const left = centerX + column * step;
          const top = centerY + row * step;
          if (left < minX || left > width - minX || top < minY || top > height - minY) continue;
          const overlaps = placed.some(other =>
            Math.abs(other.x - left) < other.halfWidth + halfWidth + LABEL_GAP &&
            Math.abs(other.y - top) < other.halfHeight + halfHeight + LABEL_GAP);
          if (overlaps) continue;
          box = { x: left, y: top, halfWidth, halfHeight };
          break;
        }
      }
      // Keep suppressed labels measurable so they can reappear as the view moves.
      label.style.visibility = box ? "" : "hidden";
      if (!box) continue;
      placed.push(box);
      label.style.opacity = String(opacity);
      label.style.transform = `translate3d(${box.x}px,${box.y}px,0) translate(-50%,-50%)`;
    }
  }

  dispose() {
    this.disposed = true;
    this.overlay.remove();
  }
}

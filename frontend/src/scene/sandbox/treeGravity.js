import { G, SOFTENING, pairSoftening2 } from "../../data/sandbox/presets";

const softeningSquared = SOFTENING ** 2;
const openingRatio = 0.35;

export function treeAcceleration(bodies, out) {
  out.fill(0);
  if (!bodies.length) return;
  const bounds = [0, 1, 2].map(axis => {
    const values = bodies.map(body => body.position[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
  const center = bounds.map(([low, high]) => (low + high) / 2);
  const half = Math.max(1e-10, ...bounds.map(([low, high]) => (high - low) / 2)) * 1.000001;
  const root = build(bodies, center, half, 0);
  bodies.forEach((body, i) => accumulate(root, body, out, i * 3));
}

function octant(position, center) {
  return (position[0] >= center[0] ? 1 : 0) | (position[1] >= center[1] ? 2 : 0) |
    (position[2] >= center[2] ? 4 : 0);
}

function build(bodies, center, half, depth) {
  let mass = 0;
  const position = [0, 0, 0];
  for (const body of bodies) {
    mass += body.mass;
    for (let axis = 0; axis < 3; axis++) position[axis] += body.mass * body.position[axis];
  }
  for (let axis = 0; axis < 3; axis++) position[axis] /= mass;
  if (bodies.length <= 8 || depth === 18) return { bodies, mass, position, center, half };
  const bins = Array.from({ length: 8 }, () => []);
  for (const body of bodies) bins[octant(body.position, center)].push(body);
  const children = bins.flatMap((bin, i) => bin.length ? [build(bin, center.map((value, axis) =>
    value + (i & (1 << axis) ? 0.5 : -0.5) * half), half / 2, depth + 1)] : []);
  return { children, mass, position, center, half };
}

function add(out, index, dx, dy, dz, mass, softening2) {
  const scale = G * mass / (dx * dx + dy * dy + dz * dz + softening2) ** 1.5;
  out[index] += scale * dx;
  out[index + 1] += scale * dy;
  out[index + 2] += scale * dz;
}

function accumulate(node, target, out, index) {
  if (node.bodies) {
    for (const body of node.bodies) {
      if (body === target) continue;
      add(out, index, body.position[0] - target.position[0], body.position[1] - target.position[1],
        body.position[2] - target.position[2], body.mass, pairSoftening2(target, body));
    }
    return;
  }
  const dx = node.position[0] - target.position[0];
  const dy = node.position[1] - target.position[1];
  const dz = node.position[2] - target.position[2];
  const contains = node.center.every((value, axis) => Math.abs(target.position[axis] - value) <= node.half);
  if (!contains && (node.half * 2) ** 2 < openingRatio ** 2 * (dx * dx + dy * dy + dz * dz)) {
    add(out, index, dx, dy, dz, node.mass, softeningSquared);
  } else {
    for (const child of node.children) accumulate(child, target, out, index);
  }
}

// Screen-space zoom visibility; independent of simulated orbital time.
export function smoothVisibility(size, start, end) {
  const t = Math.max(0, Math.min(1, (size-start)/(end-start)));
  return t*t*(3-2*t);
}
export function projectedDiameterFraction(radius, distance, fovDegrees) {
  return radius / (Math.max(distance, 1e-9)*Math.tan(fovDegrees*Math.PI/360));
}
export function easeOpacity(current, target, delta) {
  const next = current + (target-current)*(1-Math.exp(-Math.max(0, Math.min(delta,.1))/.12));
  return Math.abs(next-target)<.001 ? target : next;
}

export function fadeLabelOpacity(state, target, delta) {
  const opacity = state.labelOpacity ?? 0;
  const step = Math.min(delta, 0.05) / 0.18;
  const difference = target - opacity;
  state.labelOpacity = Math.abs(difference) <= step ? target : opacity + Math.sign(difference) * step;
  return state.labelOpacity;
}

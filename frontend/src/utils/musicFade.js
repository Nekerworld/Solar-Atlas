const fadeSeconds = 5;

export function musicFadeLevel(position, duration) {
  return Math.max(0, Math.min(1, position / fadeSeconds, (duration - position) / fadeSeconds));
}

export function scheduleMusicFade(gain, now, position, duration, rate, volume, advancing) {
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(volume * musicFadeLevel(position, duration), now);
  if (!advancing || !(rate > 0)) return;

  // In a short track the two fades meet below full volume at the midpoint.
  const peak = Math.min(fadeSeconds, duration / 2);
  for (const boundary of new Set([peak, duration - peak, duration])) {
    if (boundary <= position) continue;
    gain.linearRampToValueAtTime(volume * musicFadeLevel(boundary, duration), now + (boundary - position) / rate);
  }
}

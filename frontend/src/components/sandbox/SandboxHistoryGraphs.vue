<script setup>
import { computed } from "vue";
import { primaryOf } from "../../scene/sandbox/orbit";
const props = defineProps({ snapshots: Array, bodyId: Number });
const series = computed(() => {
  const snapshots = props.snapshots.slice(-32);
  const start = snapshots[0]?.elapsedYears ?? 0;
  const span = Math.max(1e-12, (snapshots.at(-1)?.elapsedYears ?? 0) - start);
  const samples = snapshots.map(snapshot => {
    const body = snapshot.bodies.find(item => item.id === props.bodyId);
    if (!body) return null;
    const primary = primaryOf(body, snapshot.bodies);
    return { x: 4 + 232 * (snapshot.elapsedYears - start) / span, primary: primary?.id, name: primary?.name,
      distance: primary ? Math.hypot(...body.position.map((v, axis) => v - primary.position[axis])) : null,
      speed: Math.hypot(...body.velocity), temperature: body.thermal?.temperature ?? body.stellar?.temperature };
  });
  return [["distance", "주천체 거리", "AU"], ["speed", "속력", "AU/년"], ["temperature", "온도", "K"]].map(([id, label, unit]) => {
    const points = samples.filter(sample => Number.isFinite(sample?.[id]));
    const values = points.map(sample => sample[id]);
    if (values.length < 2) return null;
    const min = Math.min(...values), max = Math.max(...values);
    let connected = false, previousPrimary;
    const path = samples.map(sample => {
      if (!Number.isFinite(sample?.[id])) { connected = false; return ""; }
      const join = connected && (id !== "distance" || previousPrimary === sample.primary);
      connected = true;
      previousPrimary = sample.primary;
      const y = max === min ? 20 : 36 - 32 * (sample[id] - min) / (max - min);
      return (join ? "L" : "M") + sample.x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    return { id, label, unit, path, value: values.at(-1),
      primary: id === "distance" ? [...new Set(points.map(point => point.name))].join(" → ") : null };
  }).filter(Boolean);
});
</script>

<template>
  <div v-if="series.length" class="sandbox-history" aria-label="천체 체크포인트 그래프">
    <figure v-for="item in series" :key="item.id">
      <figcaption>{{ item.label }} · {{ item.value.toLocaleString('ko-KR', { maximumSignificantDigits: 4 }) }} {{ item.unit }}
        <small v-if="item.primary"> · {{ item.primary }}</small>
      </figcaption>
      <svg viewBox="0 0 240 40" role="img" :aria-label="item.label + ' 변화'">
        <path :d="item.path" />
      </svg>
    </figure>
  </div>
</template>

<style scoped>
.sandbox-history { display: grid; gap: 6px; }
figure { margin: 0; padding: 5px 8px; border-radius: 8px; background: #10192b; }
figcaption { font-size: 11px; color: #dae2f5; }
svg { display: block; width: 100%; height: 32px; }
path { stroke: #ffab71; stroke-width: 2; fill: none; vector-effect: non-scaling-stroke; }
</style>

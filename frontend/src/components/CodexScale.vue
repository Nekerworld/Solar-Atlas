<script setup>
import { computed } from "vue";
import { distanceScale, orbitScale, sizeComparison } from "../data/codexScale";

// 크기·궤도·거리를 아는 것과 견주어 보여 주는 눈금. 값이 없는 줄은 나오지 않는다.
const props = defineProps({ entry: { type: Object, required: true }, parent: Object, siblings: { type: Array, default: () => [] } });
const size = computed(() => sizeComparison(props.entry));
const axes = computed(() => [orbitScale(props.entry, props.siblings), distanceScale(props.entry, props.parent)].filter(Boolean));
const HEIGHT = 84;
const pair = computed(() => {
  if (!size.value) return [];
  const { self, reference } = size.value;
  const unit = HEIGHT / Math.max(self.radius, reference.radius);
  return [self, reference].map(item => ({ ...item, px: Math.max(1.5, item.radius * unit) }));
});
/** 이름표가 서로 겹치지 않게, 표시점에 가까운 눈금 이름은 위아래로 나눠 놓는다. */
const rows = axis => {
  let last = -100, row = 0;
  return [...axis.ticks].sort((a, b) => a.at - b.at).map(tick => {
    row = tick.at - last < 13 ? (row + 1) % 2 : 0;
    last = tick.at;
    return { ...tick, row };
  });
};
</script>

<template>
  <section v-if="size || axes.length" class="codex-scale" aria-label="크기와 거리 비교">
    <div v-if="size" class="size">
      <h4>크기</h4>
      <div class="pair" :style="{ height: HEIGHT + 'px' }">
        <template v-for="item in pair" :key="item.label">
          <i v-if="item.bar" class="bar" :style="{ height: item.px + 'px', background: item.color }" />
          <i v-else class="ball" :style="{ width: item.px + 'px', height: item.px + 'px', '--ball': item.color }" />
        </template>
      </div>
      <p><b>{{ size.text }}</b><span>{{ size.reference.bar ? '초록 막대는 ' : '오른쪽은 ' }}{{ size.reference.label }}</span></p>
    </div>
    <div class="axes">
      <div v-for="axis in axes" :key="axis.title" class="axis" :style="{ '--mark': axis.color }">
        <h4>{{ axis.title }} <b>{{ axis.text }}</b></h4>
        <div class="line" aria-hidden="true">
          <em>{{ axis.center }}</em>
          <div class="track">
            <span v-for="tick in rows(axis)" :key="tick.label" class="tick" :class="{ low: tick.row, minor: !tick.major }" :style="{ left: tick.at + '%' }"><small>{{ tick.label }}</small></span>
            <span class="mark" :style="{ left: axis.value + '%' }" />
          </div>
        </div>
      </div>
      <p v-if="axes.length" class="note">눈금 한 칸마다 거리가 몇 배씩 늘어나는 로그 눈금</p>
    </div>
  </section>
</template>

<style scoped>
.codex-scale { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 14px 32px; margin: 0 0 24px; }
.codex-scale > :only-child { grid-column: 1 / -1; }
h4 { margin: 0 0 10px; color: #b9c2d2; font-size: 13px; font-weight: 500; }
h4 b { margin-left: 6px; color: #f6f8fd; font-size: 14px; }
p { margin: 8px 0 0; font-size: 13px; }
.size p { display: grid; gap: 2px; }
.size span, .note { color: #a3aec0; font-size: 12px; }
.pair { display: flex; align-items: flex-end; gap: 14px; }
.ball { flex: none; border-radius: 50%; background: radial-gradient(circle at 34% 32%, var(--ball), color-mix(in srgb, var(--ball) 45%, #05070c) 65%, #05070c); }
.bar { flex: none; width: 3px; border-radius: 2px; }
.axes { display: grid; align-content: start; gap: 12px; min-width: 0; }
.line { display: flex; align-items: center; gap: 10px; height: 52px; }
.line em { flex: none; color: #a3aec0; font-size: 12px; font-style: normal; }
.track { position: relative; flex: 1; height: 1px; margin-right: 34px; background: linear-gradient(90deg, #ffffff18, #ffffff50); }
.tick { position: absolute; top: -3px; width: 1px; height: 7px; background: #ffffff70; }
.tick small { position: absolute; bottom: 10px; left: 0; transform: translateX(-50%); color: #a3aec0; font-size: 11px; white-space: nowrap; }
.tick.low small { bottom: auto; top: 10px; }
.tick.minor small { color: #8fc0a0; }
.mark { position: absolute; top: -5px; width: 11px; height: 11px; margin-left: -5px; border-radius: 50%; background: var(--mark); box-shadow: 0 0 0 3px #0e1520, 0 0 14px var(--mark); }
.note { margin: 0; }
@media (max-width: 720px) { .codex-scale { grid-template-columns: minmax(0, 1fr); } }
</style>

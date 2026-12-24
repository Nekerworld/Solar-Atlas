<script setup>
import { computed } from "vue";
import { formatYears } from "../../utils/stellarTrack";

// 생애 연표: 단계마다 실제 시간 비율의 막대. 아래 타임라인(단계별 같은 폭)이 숨기는 '진짜 길이'를 보여준다.
const props = defineProps({
  track: { type: Object, required: true },
  stageKey: { type: String, required: true },
});
const emit = defineEmits(["seek"]);

const rows = computed(() => {
  const life = props.track.deathAge || props.track.total;
  return props.track.stages.map(s => {
    const remnant = s.start >= life - 1;
    const frac = remnant ? 0 : Math.min(1, s.duration / life);
    return {
      key: s.key, name: s.name, start: s.start, remnant, instant: s.instant, frac,
      len: remnant ? "이후 수십억 년 이상" : formatYears(s.duration),
      pct: frac >= 0.995 ? "99%+" : frac >= 0.01 ? `${Math.round(frac * 100)}%` : frac >= 0.0001 ? `${(frac * 100).toFixed(2)}%` : "",
    };
  });
});
</script>

<template>
  <ol class="gl" aria-label="생애 연표: 단계별 실제 기간">
    <li v-for="r in rows" :key="r.key" :class="{ now: r.key === stageKey, remnant: r.remnant }">
      <button type="button" :title="`${r.name} · ${r.len}`" @click="emit('seek', r.start + (r.instant ? 0 : 1))">
        <span class="gl-name">{{ r.name }}</span>
        <span class="gl-bar"><i v-if="!r.remnant" :style="{ width: `${Math.max(r.frac * 100, 0.8)}%` }"></i><em v-else>∞</em></span>
        <span class="gl-len">{{ r.remnant ? "잔해" : r.len }}</span>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.gl { display: grid; gap: 1px; margin: 0; padding: 0; list-style: none; }
.gl button { display: grid; grid-template-columns: 84px 1fr 62px; align-items: center; gap: 8px; width: 100%; padding: 3px 4px; border: 0; border-radius: 6px; background: none; color: #8d949f; font: inherit; font-size: 11px; text-align: left; cursor: pointer; }
.gl button:hover { background: #ffffff08; color: #e4dfd8; }
.gl-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gl-bar { position: relative; height: 6px; border-radius: 3px; background: #ffffff08; }
.gl-bar i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; background: #ffffff40; }
.gl-bar em { position: absolute; left: 2px; top: -6px; font-style: normal; color: #6f7684; }
.gl-len { color: #6f7684; font-size: 10px; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.now button { background: #fd7e1414; color: #ffc38f; }
.now .gl-bar i { background: #fd7e14; }
.now .gl-len { color: #ffc38f; }
</style>

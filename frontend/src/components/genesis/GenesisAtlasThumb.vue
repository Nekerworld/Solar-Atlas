<script setup>
// 선택기 노드의 작은 그림. 외부 사진 없이 3D 장면과 같은 결의 SVG로 그린다.
// kind: star · planet · remnant · galaxy · cosmos · end · binary
defineProps({
  kind: { type: String, required: true },
  color: { type: String, default: "#ffd27a" },
  r: { type: Number, default: 9 }, // 별의 반지름(px, 40×40 안)
});
const uid = Math.random().toString(36).slice(2, 8);
</script>

<template>
  <svg viewBox="-20 -20 40 40" class="gt" aria-hidden="true">
    <defs>
      <radialGradient :id="`gl-${uid}`">
        <stop offset="0" :stop-color="color" stop-opacity=".9" />
        <stop offset="1" :stop-color="color" stop-opacity="0" />
      </radialGradient>
    </defs>

    <template v-if="kind === 'star'">
      <circle :r="Math.min(19, r * 2)" :fill="`url(#gl-${uid})`" />
      <circle :r="r" :fill="color" />
      <circle :r="r * 0.55" fill="#fff" opacity=".35" />
    </template>

    <template v-else-if="kind === 'binary'">
      <circle cx="-7" cy="2" r="12" :fill="`url(#gl-${uid})`" />
      <circle cx="-7" cy="2" r="6" fill="#bcd4ff" />
      <circle cx="9" cy="-6" r="3" fill="#ffd8a8" />
      <ellipse rx="13" ry="5" transform="rotate(-24)" fill="none" stroke="#ffffff55" stroke-dasharray="2 2" />
    </template>

    <template v-else-if="kind === 'planet'">
      <ellipse rx="18" ry="6" fill="#f2b27a22" stroke="#f2b27a66" />
      <ellipse rx="11" ry="3.7" fill="none" stroke="#ffffff30" />
      <circle r="4.5" :fill="`url(#gl-${uid})`" />
      <circle r="2.6" fill="#ffe2a8" />
      <circle cx="10.5" cy="1.3" r="1.8" fill="#5b8fd6" />
      <circle cx="-15" cy="-2.6" r="2.6" fill="#d9b48a" />
    </template>

    <template v-else-if="kind === 'remnant'">
      <path d="M-4 -19 L4 -19 L1 0 L4 19 L-4 19 L-1 0 Z" fill="#9fc4ff" opacity=".35" transform="rotate(22)" />
      <circle r="9" :fill="`url(#gl-${uid})`" />
      <circle r="3.4" fill="#e8f0ff" />
    </template>

    <template v-else-if="kind === 'galaxy'">
      <g transform="scale(1 .62) rotate(-18)">
        <path d="M0 0 C6 -10 17 -6 16 4 M0 0 C-6 10 -17 6 -16 -4" fill="none" stroke="#c9b4ff" stroke-width="2.4" stroke-linecap="round" opacity=".8" />
        <path d="M0 0 C9 -4 13 4 9 11 M0 0 C-9 4 -13 -4 -9 -11" fill="none" stroke="#9fc4ff" stroke-width="1.4" stroke-linecap="round" opacity=".55" />
      </g>
      <circle r="5" :fill="`url(#gl-${uid})`" />
      <circle r="2.2" fill="#ffe8c4" />
    </template>

    <template v-else-if="kind === 'cosmos'">
      <circle r="17" :fill="`url(#gl-${uid})`" />
      <g stroke="#fff" stroke-linecap="round" opacity=".6">
        <line v-for="k in 12" :key="k" x1="0" y1="-7" x2="0" y2="-15" :transform="`rotate(${k * 30 + (k % 2) * 8})`" :stroke-width="k % 3 ? 0.8 : 1.4" />
      </g>
      <circle r="4" fill="#fff8e8" />
    </template>

    <template v-else-if="kind === 'end'">
      <circle v-for="(p, i) in [[-11, -6, .7], [7, -11, .5], [12, 6, .35], [-5, 10, .25], [0, -1, .15], [-15, 6, .2], [15, -3, .1]]" :key="i" :cx="p[0]" :cy="p[1]" r="1.6" fill="#ff8a6a" :opacity="p[2]" />
    </template>
  </svg>
</template>

<style scoped>
.gt { width: 100%; height: 100%; display: block; overflow: visible; }
</style>

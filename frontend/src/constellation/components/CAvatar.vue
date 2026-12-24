<script setup>
import { computed } from "vue";
import { avatarHue } from "../shared";

// 프로필 사진이 아직 없어 이름 첫 글자와 이름에서 정한 색으로 그린다. ring은 스토리처럼 테두리를 두른다.
const props = defineProps({ name: { type: String, default: "" }, size: { type: Number, default: 32 }, ring: Boolean, label: String });
const hue = computed(() => avatarHue(props.name));
</script>

<template>
  <span class="c-avatar" :class="{ ring }" :style="{ '--s': `${size}px`, '--h': hue }" aria-hidden="true">
    <span>{{ (label ?? name).slice(0, 1).toUpperCase() }}</span>
  </span>
</template>

<style scoped>
.c-avatar { display: inline-grid; place-items: center; flex: none; width: var(--s); height: var(--s); border-radius: 50%; }
.c-avatar > span {
  display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%;
  background: linear-gradient(140deg, hsl(var(--h) 55% 38%), hsl(calc(var(--h) + 50) 60% 22%));
  color: #fff; font-weight: 700; font-size: calc(var(--s) * .42);
}
.c-avatar.ring { padding: 3px; background: conic-gradient(from 200deg, #7aa7ff, #b37bff, #ff7ab3, #ffc36b, #7aa7ff); }
.c-avatar.ring > span { border: 3px solid var(--c-bg); }
</style>

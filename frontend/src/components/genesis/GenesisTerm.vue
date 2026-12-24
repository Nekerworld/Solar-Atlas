<script setup>
import { computed, ref } from "vue";
import { GLOSSARY } from "../../data/genesis/lessons";

// 용어 툴팁: 마우스를 올리거나 포커스·탭하면 설명이 뜬다.
const props = defineProps({ term: { type: String, required: true }, label: { type: String, default: "" } });
const open = ref(false);
const pos = ref({});
const el = ref(null);
const definition = computed(() => GLOSSARY[props.term]);
const id = `gx-term-${Math.random().toString(36).slice(2, 8)}`;
function show() {
  // 패널의 overflow에 잘리지 않도록 화면 좌표(fixed)로 띄운다.
  const r = el.value?.getBoundingClientRect();
  if (r) {
    const left = Math.min(window.innerWidth - 242, Math.max(8, r.left + r.width / 2 - 117));
    pos.value = r.top > 170 ? { left: `${left}px`, bottom: `${window.innerHeight - r.top + 6}px` } : { left: `${left}px`, top: `${r.bottom + 6}px` };
  }
  open.value = true;
}
function hide() { open.value = false; }
function toggle() { if (open.value) hide(); else show(); }
</script>

<template>
  <span v-if="definition" ref="el" class="gx-term" @mouseenter="show" @mouseleave="hide">
    <button type="button" class="gx-term-word" :aria-describedby="open ? id : undefined" :aria-expanded="open"
      @focus="show" @blur="hide" @click.stop="toggle" @keydown.esc="hide">{{ label || term }}</button>
    <!-- 정보 패널의 transform·backdrop-filter가 fixed 기준을 바꾸므로 body로 옮긴다 -->
    <Teleport to="body"><span v-if="open" :id="id" role="tooltip" class="gx-term-tip" :style="pos"><strong>{{ term }}</strong>{{ definition }}</span></Teleport>
  </span>
  <span v-else>{{ label || term }}</span>
</template>

<style scoped>
.gx-term { position: relative; display: inline; }
.gx-term-word { display: inline; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: help; text-decoration: underline dotted #ffc38f99; text-underline-offset: 3px; }
.gx-term-word:hover, .gx-term-word[aria-expanded="true"] { color: #ffc38f; }
.gx-term-tip { position: fixed; z-index: 400; width: 234px; box-sizing: border-box; padding: 9px 11px; border: 1px solid #ffffff40; border-radius: 10px; background: #10141ef2; color: #c9ced7; font-size: 11.5px; font-weight: 400; line-height: 1.55; text-align: left; white-space: normal; box-shadow: 0 6px 24px #000a; pointer-events: none; }
.gx-term-tip strong { display: block; margin-bottom: 3px; color: #ffc38f; font-weight: 600; }
</style>

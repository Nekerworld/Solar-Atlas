<script setup>
defineProps({ side: String, count: Number, canUndo: Boolean, canRedo: Boolean, adding: Boolean });
defineEmits(["open", "files", "undo", "redo", "add"]);
</script>

<template>
  <nav class="sx-primary" aria-label="샌드박스 도구">
    <button type="button" class="accent" :aria-expanded="adding" title="천체 추가 (A)" @click="$emit('add')">＋ 추가</button>
    <button type="button" :aria-expanded="side === 'scenarios'" @click="$emit('open', 'scenarios')">실험</button>
    <button type="button" @click="$emit('files')">파일</button>
    <button type="button" title="되돌리기" aria-label="되돌리기" :disabled="!canUndo" @click="$emit('undo')">↶</button>
    <button type="button" title="다시하기" aria-label="다시하기" :disabled="!canRedo" @click="$emit('redo')">↷</button>
    <button type="button" title="천체 목록" :aria-expanded="side === 'list'" @click="$emit('open', 'list')">목록 {{ count }}</button>
  </nav>
</template>

<style scoped>
.sx-primary { position: absolute; z-index: 4; top: 18px; left: max(16px, env(safe-area-inset-left)); display: flex; gap: 6px; align-items: center; }
button { border: 1px solid #58647a; border-radius: 9px; padding: 6px 10px; min-height: 34px; background: #172030df; color: #e8edf8; font: inherit; font-size: 12px; cursor: pointer; }
button:disabled { opacity: .42; cursor: default; }
button.accent, button[aria-expanded="true"] { border-color: #ffa864; background: #432c21; color: #ffe3c2; }
button:focus-visible { outline: 2px solid #ffe3c2; outline-offset: 2px; }
</style>

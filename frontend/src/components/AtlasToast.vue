<script setup>
import { toast } from "../data/toast";
</script>

<template>
  <div class="atlas-toast-host" aria-live="polite" role="status">
    <Transition name="atlas-toast">
      <div v-if="toast" :key="toast.id" class="atlas-toast" :class="toast.tone">{{ toast.text }}</div>
    </Transition>
  </div>
</template>

<style scoped>
.atlas-toast-host { position: fixed; z-index: 2500; left: 50%; transform: translateX(-50%); bottom: max(84px, calc(var(--atlas-chat-clearance, 0px) + 16px)); pointer-events: none; }
.atlas-toast {
  width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box;
  padding: 9px 16px; border: 1px solid #ffffff50; border-radius: var(--atlas-radius-m);
  background: var(--atlas-panel); backdrop-filter: blur(10px); color: #fff; font-size: 13px;
}
.atlas-toast.error { border-color: #ff9b9b88; color: #ffd6d6; }
.atlas-toast-enter-active, .atlas-toast-leave-active { transition: opacity 180ms ease, transform 180ms ease; }
.atlas-toast-enter-from, .atlas-toast-leave-to { opacity: 0; transform: translateY(6px); }
@media (prefers-reduced-motion: reduce) { .atlas-toast-enter-active, .atlas-toast-leave-active { transition: none; } }
</style>

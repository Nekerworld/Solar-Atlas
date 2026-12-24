<script setup>
import { dismissGpuNotice, gpuContext } from "../data/gpuContext";

function reload() {
  location.reload();
}
</script>

<template>
  <div v-if="gpuContext.status !== 'ok'" class="gpu-notice blocking" role="alertdialog" aria-live="assertive"
    aria-labelledby="gpu-notice-title">
    <div class="card">
      <template v-if="gpuContext.status === 'lost'">
        <span class="spinner" aria-hidden="true" />
        <strong id="gpu-notice-title">그래픽 연결을 다시 잇는 중이에요</strong>
        <p>그래픽 메모리가 부족해 화면 연결이 잠시 끊겼어요. 품질을 낮춰 다시 불러오고 있어요.</p>
      </template>
      <template v-else>
        <strong id="gpu-notice-title">그래픽 연결을 되살리지 못했어요</strong>
        <p>브라우저가 이 페이지의 3D 화면을 멈췄어요. 새로고침하면 낮은 품질로 다시 시작해요.</p>
        <p v-if="gpuContext.notice" class="sub">{{ gpuContext.notice }}</p>
        <button type="button" @click="reload">새로고침</button>
      </template>
    </div>
  </div>
  <div v-else-if="gpuContext.notice" class="gpu-notice toast" role="status">
    <span>{{ gpuContext.notice }}</span>
    <button type="button" aria-label="안내 닫기" @click="dismissGpuNotice">×</button>
  </div>
</template>

<style scoped>
.gpu-notice { position: fixed; z-index: 2000; color: #fff; font-size: 14px; }
.blocking { inset: 0; display: grid; place-items: center; background: #02040acc; }
.card {
  display: grid; justify-items: center; gap: 10px; max-width: min(420px, calc(100vw - 32px));
  padding: 24px 28px; border: 1px solid #ffffff2e; border-radius: 14px; background: #0b1120f2; text-align: center;
}
.card strong { font-size: 17px; }
.card p { margin: 0; color: #ffffffbf; line-height: 1.5; }
.card .sub { font-size: 12px; color: #ffffff8c; }
.card button {
  margin-top: 6px; padding: 8px 20px; border: 1px solid #ffffff59; border-radius: 999px;
  background: #ffffff1a; color: #fff; font: inherit; cursor: pointer;
}
.card button:is(:hover, :focus-visible) { background: #ffffff33; }
.spinner {
  width: 26px; height: 26px; border: 3px solid #ffffff33; border-top-color: #fff; border-radius: 50%;
  animation: spin 0.9s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.toast {
  top: 16px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px;
  max-width: calc(100vw - 32px); padding: 9px 12px 9px 16px; border: 1px solid #ffffff2e; border-radius: 999px;
  background: #0b1120e6;
}
.toast button { border: 0; background: none; color: #ffffffb3; font-size: 18px; line-height: 1; cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
</style>

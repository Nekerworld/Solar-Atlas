<script setup>
import { onMounted, ref } from "vue";

// 휴대폰·태블릿으로 들어온 사람에게 첫 화면에서 한 번 알린다. 접속은 막지 않는다.
defineEmits(["close"]);
const dialog = ref(null);
onMounted(() => dialog.value?.showModal());
</script>

<template>
  <dialog ref="dialog" @cancel="$emit('close')" class="handheld-notice" aria-labelledby="handheld-title" aria-describedby="handheld-text">
    <strong id="handheld-title">PC에서 가장 잘 보여요</strong>
    <p id="handheld-text">Solar Atlas는 PC 화면에 맞춰 만들었어요. 휴대폰이나 태블릿에서는 일부 화면과 조작이 의도대로 동작하지 않을 수 있어요.</p>
    <!-- 브라우저의 close 이벤트는 몇 초 늦게 오기도 해서 누르는 순간 바로 알린다 -->
    <button type="button" autofocus @click="$emit('close')">확인하고 계속하기</button>
  </dialog>
</template>

<style scoped>
.handheld-notice {
  width: min(360px, calc(100vw - 40px)); box-sizing: border-box; padding: 26px 24px 22px;
  border: 1px solid #ffffff2e; border-radius: 16px; background: #0b1120; color: #fff; text-align: center;
}
.handheld-notice::backdrop { background: #02040ab8; }
strong { font-size: 19px; }
p { margin: 12px 0 20px; color: #ffffffcc; font-size: 15px; line-height: 1.6; word-break: keep-all; }
button {
  width: 100%; min-height: 46px; border: 0; border-radius: 10px; background: #ffac79; color: #1b1009;
  font: inherit; font-size: 15px; font-weight: 700; cursor: pointer;
}
button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
</style>

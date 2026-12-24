<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";

// 첫 화면(로딩·로그인) 배경의 별똥별. 각자 다른 주기·지연·위치로 대각선으로 떨어진다.
// CSS의 transform·opacity 애니메이션이라 메인 스레드가 아니라 합성 단계에서 돈다(입력·로딩과 서로 붙잡지 않는다).
// 동작 줄이기 설정이면 그리지 않는다.
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const reduced = ref(motion.matches);
const sync = event => { reduced.value = event.matches; };
onMounted(() => motion.addEventListener("change", sync));
onBeforeUnmount(() => motion.removeEventListener("change", sync));

const meteorStyle = n => ({
  top: `${[8, 22, 4, 34][n - 1]}%`, left: `${[18, 64, 82, 40][n - 1]}%`,
  animationDuration: `${[7.5, 11, 9, 13][n - 1]}s`, animationDelay: `${[1.2, 4.6, 7.8, 10.5][n - 1]}s`,
});
</script>

<template>
  <div v-if="!reduced" class="loading-meteors" aria-hidden="true">
    <i v-for="n in 4" :key="n" :style="meteorStyle(n)"></i>
  </div>
</template>

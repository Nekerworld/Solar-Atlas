<script setup>
import { computed, reactive, ref } from "vue";
import { signIn } from "../api/communityApi";
import LaunchMeteors from "./LaunchMeteors.vue";

// Solar Atlas 첫 화면: 로딩 화면과 같은 배경·로고·문구 아래에 간단한 로그인 창. 로그인 없이(게스트) 시작할 수도 있다.
// 로그인 파이프라인: 이 창이 떠 있는 동안 3D 앱 초기화는 기다리고(bootstrap.js), 배경(별·별똥별)도 이 창이 직접 그린다.
const emit = defineEmits(["signed-in", "guest"]);
const signup = ref(false);
const form = reactive({ username: "", password: "", confirm: "" });
const state = reactive({ busy: false, error: "" });

// 가입할 때 바로 보이는 규칙(서버의 Django 비밀번호 검사와 같은 기준)
const USERNAME = /^[\w.@+-]+$/;
const rules = computed(() => [
  { ok: USERNAME.test(form.username), text: "아이디는 영문·숫자와 _ . @ + - 만 쓸 수 있어요" },
  { ok: form.password.length >= 8, text: "비밀번호는 8자 이상이어야 해요" },
  { ok: form.password.length > 0 && !/^\d+$/.test(form.password), text: "숫자만으로 된 비밀번호는 안 돼요" },
  { ok: form.confirm.length > 0 && form.confirm === form.password, text: "비밀번호 확인이 서로 달라요" },
]);
// 아직 입력을 시작하지 않은 칸의 조건은 숨기고, 채운 조건은 사라진다
const unmet = computed(() => rules.value.filter((rule, index) =>
  !rule.ok && (index === 0 ? form.username : index === 3 ? form.confirm : form.password)));
const ready = computed(() => !signup.value || rules.value.every(rule => rule.ok));
const BENEFITS = [
  ["◎", "어느 기기에서든 이어서", "오디세이 진행, 샌드박스 천체, 관측지, 즐겨 듣는 음악이 계정에 저장돼요."],
  ["✦", "Constellation에 장면 공유", "본 하늘을 올리고 좋아요·댓글로 다른 관측가와 이야기해요."],
  ["☄", "나에게 맞춘 하늘", "관심 천체를 바탕으로 볼 만한 천체와 장면을 추천해 드려요."],
];
const showPassword = ref(false);

async function submit() {
  if (state.busy) return;
  state.error = "";
  if (signup.value && form.password !== form.confirm) { state.error = "비밀번호가 서로 달라요."; return; }
  state.busy = true;
  try {
    await signIn({ username: form.username.trim(), password: form.password }, signup.value);
    emit("signed-in");
  } catch (error) {
    state.error = error.status === 401 ? "아이디 또는 비밀번호가 맞지 않아요."
      : error.status === 429 ? "시도가 너무 많아요. 잠시 뒤 다시 해 주세요."
      : error.message || "서버에 연결하지 못했어요. 로그인 없이 시작할 수 있어요.";
  } finally { state.busy = false; }
}
function toggleMode() {
  signup.value = !signup.value;
  state.error = "";
  form.password = form.confirm = "";
}
</script>

<template>
  <section class="loading-screen login-screen" aria-label="Solar Atlas 로그인">
    <div class="loading-stars" aria-hidden="true"></div>
    <div class="loading-stars far" aria-hidden="true"></div>
    <LaunchMeteors />
    <div class="loading-content">
      <svg class="loading-symbol" viewBox="0 0 160 160" aria-hidden="true">
        <path d="M80 26 L33 126 L53 117 L68 85 L80 60 Z" fill="#edf0f6" />
        <path d="M80 26 L127 126 L107 117 L92 85 L80 60 Z" fill="#edf0f6" />
        <path d="M25 109 C32 85 69 67 128 72" fill="none" stroke="#0c0c15" stroke-width="11" stroke-linecap="round" />
        <path d="M25 109 C32 85 69 67 128 72" fill="none" stroke="#ffa875" stroke-width="6" stroke-linecap="round" />
        <circle cx="128" cy="72" r="6" fill="#ffac79" />
      </svg>
      <h1 class="loading-brand">SOLAR ATLAS</h1>
      <p class="loading-tagline">{{ signup ? '새 계정으로 탐사를 시작해요' : '로그인하고 탐사를 이어가세요' }}</p>

      <div class="login-body" :class="{ signup }">
      <ul v-if="signup" class="benefits">
        <li v-for="[icon, title, text] in BENEFITS" :key="title"><span aria-hidden="true">{{ icon }}</span><div><b>{{ title }}</b><small>{{ text }}</small></div></li>
      </ul>

      <form class="login-form" @submit.prevent="submit">
        <input v-model="form.username" aria-label="아이디" placeholder="아이디" autocomplete="username" required maxlength="150" :disabled="state.busy">
        <div class="password">
        <input v-model="form.password" :type="showPassword ? 'text' : 'password'" aria-label="비밀번호" placeholder="비밀번호"
          :autocomplete="signup ? 'new-password' : 'current-password'" required maxlength="128" :disabled="state.busy">
          <button type="button" class="reveal" :aria-pressed="showPassword" @click="showPassword = !showPassword">{{ showPassword ? '숨기기' : '보기' }}</button>
        </div>
        <input v-if="signup" v-model="form.confirm" :type="showPassword ? 'text' : 'password'" aria-label="비밀번호 확인" placeholder="비밀번호 확인"
          autocomplete="new-password" required maxlength="128" :disabled="state.busy">
        <ul v-if="signup && unmet.length" class="rules" aria-live="polite">
          <li v-for="rule in unmet" :key="rule.text">{{ rule.text }}</li>
        </ul>
        <p v-if="state.error" class="login-error" role="alert">{{ state.error }}</p>
        <button type="submit" class="login-primary" :disabled="state.busy || !ready">{{ state.busy ? '잠시만요…' : signup ? '가입하고 시작' : '로그인' }}</button>
        <div class="login-links">
          <button type="button" @click="toggleMode">{{ signup ? '로그인으로' : '계정 만들기' }}</button>
          <button type="button" :disabled="state.busy" @click="emit('guest')">로그인 없이 사용</button>
        </div>
      </form>
      </div>
    </div>
    <span class="loading-footer" aria-hidden="true">A LITTLE CLOSER TO THE UNIVERSE</span>
  </section>
</template>

<style scoped>
.login-screen { z-index: 2000; }
.loading-tagline { margin: 0 0 28px; }
.login-form { display: grid; gap: 10px; width: min(300px, 80vw); }
.login-form input { height: 42px; padding: 0 14px; border: 1px solid #ffffff22; border-radius: var(--atlas-radius-m); background: #ffffff0a; color: #eef0f6; font: inherit; font-size: 14px; }
.login-form input::placeholder { color: #8a8d9b; }
.login-form input:focus { outline: none; border-color: #ffac79aa; background: #ffffff12; }
.login-primary { height: 42px; margin-top: 6px; border: 0; border-radius: 10px; background: #ffac79; color: #1b1009; font-weight: 700; font-size: 14px; cursor: pointer; }
.login-primary:disabled { opacity: .6; cursor: default; }
.login-links { display: flex; justify-content: space-between; margin-top: 4px; }
.login-links button { border: 0; background: none; color: #a9acb9; font-size: 13px; cursor: pointer; }
.login-links button:hover { color: #fff; }
.login-error { margin: 0; color: #ff9b9b; font-size: 13px; }
.login-body { display: flex; align-items: flex-start; justify-content: center; gap: 56px; }
.benefits { list-style: none; margin: 0; padding: 2px 0 0; display: grid; gap: 18px; width: 280px; text-align: left; }
@media (max-width: 760px) { .login-body { flex-direction: column; align-items: center; gap: 24px; } }
.benefits li { display: flex; gap: 12px; align-items: flex-start; }
.benefits span { flex: none; width: 22px; color: #ffac79; font-size: 15px; text-align: center; line-height: 1.4; }
.benefits b { display: block; color: #e7e9f0; font-size: 13.5px; font-weight: 600; }
.benefits small { color: #8f93a3; font-size: 12.5px; line-height: 1.5; }
.password { position: relative; display: grid; }
.password input { padding-right: 56px; }
.reveal { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); border: 0; background: none; color: #8a8d9b; font-size: 12px; cursor: pointer; }
.reveal:hover { color: #fff; }
.rules { list-style: none; margin: 2px 0 0; padding: 0 2px; display: grid; gap: 3px; text-align: left; }
.rules li { color: #e0a58a; font-size: 12px; }

</style>

<script setup>
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { signIn } from "../../api/communityApi";

const route = useRoute();
const router = useRouter();
const signup = ref(false);
const username = ref("");
const password = ref("");
const error = ref("");
const fields = ref({});
const busy = ref(false);

async function submit() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  fields.value = {};
  try {
    await signIn({ username: username.value.trim(), password: password.value }, signup.value);
    const next = typeof route.query.next === "string" && route.query.next.startsWith("/constellation") ? route.query.next : "/constellation";
    router.replace(next);
  } catch (err) {
    fields.value = err.fields ?? {};
    error.value = Object.keys(fields.value).length ? "" : err.message;
  } finally { busy.value = false; }
}
</script>

<template>
  <section class="login">
    <form class="card" @submit.prevent="submit">
      <h1>Constellation</h1>
      <p class="lead">{{ signup ? '가입하고 내가 본 우주를 공유하세요.' : '다시 오신 걸 환영해요.' }}</p>
      <input v-model="username" autocomplete="username" maxlength="150" required placeholder="아이디" aria-label="아이디">
      <small v-if="fields.username" class="error">{{ fields.username }}</small>
      <input v-model="password" type="password" :autocomplete="signup ? 'new-password' : 'current-password'" maxlength="128" required placeholder="비밀번호" aria-label="비밀번호">
      <small v-if="fields.password" class="error">{{ fields.password }}</small>
      <button type="submit" :disabled="busy || !username.trim() || !password">{{ busy ? '잠시만요…' : signup ? '가입하기' : '로그인' }}</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
    <p class="card switch">
      {{ signup ? '계정이 있나요?' : '계정이 없나요?' }}
      <button type="button" @click="signup = !signup; error = ''; fields = {}">{{ signup ? '로그인' : '가입하기' }}</button>
    </p>
  </section>
</template>

<style scoped>
.login { display: grid; justify-items: center; gap: 12px; padding-top: 6vh; }
.card { width: min(350px, 100%); box-sizing: border-box; padding: 28px 36px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); }
form { display: grid; gap: 8px; }
h1 { margin: 0 0 4px; text-align: center; font-size: 30px; background: linear-gradient(90deg, #e9efff, #a9c3ff 55%, #c8a6ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lead { margin: 0 0 14px; text-align: center; color: var(--c-muted); }
input { padding: 10px 12px; border: 1px solid var(--c-border); border-radius: 8px; background: #000; color: var(--c-text); font: inherit; }
input:focus { outline: 1px solid var(--c-accent); }
form button { margin-top: 8px; padding: 9px; border: 0; border-radius: 8px; background: var(--c-accent); color: #061024; font-weight: 700; cursor: pointer; }
form button:disabled { opacity: .5; cursor: default; }
.error { margin: 0; color: #ff8a8a; font-size: 12.5px; }
.switch { margin: 0; padding: 18px; text-align: center; }
.switch button { border: 0; background: none; color: var(--c-accent); font-weight: 700; cursor: pointer; }
</style>

<script setup>
// 사진은 3D 앱 안에서 찍어야 촬영 상태(위치·시각·시선)가 함께 저장된다. 여기서는 그 방법을 안내한다.
import { useRouter } from "vue-router";
import { inAtlas } from "../shared";

const router = useRouter();
const planetarium = `${import.meta.env.BASE_URL}planetarium`;
function go(event) {
  if (!inAtlas(router)) return;
  event.preventDefault();
  router.push("/planetarium");
}
const steps = [
  ["모드 고르기", "플라네타리움·유니버스·오디세이·제네시스·샌드박스·크로니클(임무 3D 재현) 어디서든 찍을 수 있어요."],
  ["스크린샷 모드", "F8을 눌러 화면 UI를 숨기고 원하는 장면을 맞춰요."],
  ["장면 촬영", "아래쪽 촬영 버튼을 누르고 미리보기를 확인해요. 다른 사람 장면에서 '이 장면에서 출발'을 눌렀다면 리믹스로 이어져요."],
  ["게시", "'게시 준비'에서 제목과 설명을 적으면 Constellation 피드에 올라가요."],
];
</script>

<template>
  <section class="create">
    <h1>새 장면</h1>
    <p class="lead">Constellation의 장면에는 찍은 순간의 상태(하늘·우주 위치·별의 나이·실험 레시피 등)가 함께 저장돼요. 다른 사람이 그 장면에 그대로 들어가 볼 수 있어요.</p>
    <ol>
      <li v-for="([title, text], index) in steps" :key="title"><span>{{ index + 1 }}</span><div><b>{{ title }}</b><p>{{ text }}</p></div></li>
    </ol>
    <a class="go" :href="planetarium" @click="go">플라네타리움 열기</a>
    <p class="alt">사진 없이 오디세이·샌드박스 기록을 카드로 올릴 수도 있어요. <RouterLink :to="{ name: 'share-record' }">탐사 기록 공유</RouterLink></p>
    <div class="own">
      <div><b>직접 찍은 사진이 있나요?</b><p>망원경·카메라로 찍은 하늘 사진을 잘라서 올려요. 촬영 정보가 있으면 그날 밤 하늘도 이어 줘요.</p></div>
      <RouterLink :to="{ name: 'upload' }" class="go">내 사진 올리기</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.create { width: min(560px, 100%); margin: 0 auto; display: grid; gap: 18px; }
h1 { margin: 0; font-size: 22px; }
.lead { margin: 0; color: var(--c-muted); }
ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
li { display: flex; gap: 14px; padding: 14px; border: 1px solid var(--c-border); border-radius: 12px; background: var(--c-surface); }
li > span { display: grid; place-items: center; flex: none; width: 28px; height: 28px; border-radius: 50%; background: var(--c-elevated); color: var(--c-accent); font-weight: 700; }
li p { margin: 4px 0 0; color: var(--c-muted); }
.alt { margin: 0; color: var(--c-muted); font-size: 13.5px; }
.alt a { color: var(--c-accent); font-weight: 600; }
.own { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 14px; border: 1px solid var(--c-border); border-radius: 12px; }
.own div { flex: 1 1 260px; }
.own p { margin: 4px 0 0; color: var(--c-muted); font-size: 13.5px; }
.go { justify-self: start; padding: 10px 18px; border-radius: 10px; background: var(--c-accent); color: #061024 !important; font-weight: 700; }
</style>

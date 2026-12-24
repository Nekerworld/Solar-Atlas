<script setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { compass, moonPhaseName, tonightSky } from "../tonight";

// 오늘 밤 하늘: 지금 위치에서 보이는 행성·달과 가장 잘 보이는 시각. 누르면 그 천체 장면만 모아 본다.
const router = useRouter();
const sky = ref(null);
const located = ref(false);
const time = new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit" });
const top = computed(() => sky.value?.bodies.slice(0, 4) ?? []);

async function load(askLocation = false) {
  sky.value = await tonightSky({ askLocation });
  located.value = askLocation;
}
onMounted(() => load());
</script>

<template>
  <section v-if="sky" class="tonight" aria-label="오늘 밤 하늘">
    <header>
      <div>
        <h2>오늘 밤 하늘</h2>
        <p>{{ sky.place.label }} 기준 · {{ moonPhaseName(sky.moonPhase) }}<template v-if="sky.moonLit != null"> {{ Math.round(sky.moonLit * 100) }}%</template></p>
      </div>
      <button v-if="!located" type="button" @click="load(true)">내 위치로</button>
    </header>
    <ul v-if="top.length">
      <li v-for="body in top" :key="body.id">
        <button type="button" @click="router.push({ name: 'object', params: { objectId: body.id } })">
          <b>{{ body.name }}</b>
          <span>{{ time.format(body.time) }}</span>
          <span class="dir">{{ compass(body.azimuth) }}쪽 {{ Math.round(body.altitude) }}° · {{ body.magnitude.toFixed(1) }}등급</span>
        </button>
      </li>
    </ul>
    <p v-else class="none">오늘 밤 12시간 안에는 잘 보이는 행성이 없어요.</p>
  </section>
</template>

<style scoped>
.tonight { padding: 0; }
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
h2 { margin: 0; color: var(--c-muted); font-size: 13.5px; font-weight: 600; }
header p, .none { margin: 2px 0 0; color: var(--c-muted); font-size: 12.5px; }
header button { padding: 0; border: 0; background: none; color: var(--c-accent); font-size: 12.5px; cursor: pointer; }
ul { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 2px; }
li button { width: 100%; display: grid; grid-template-columns: 52px auto 1fr; align-items: baseline; gap: 10px; padding: 5px 0; border: 0; background: none; text-align: left; cursor: pointer; }
li .dir { text-align: right; }
li button:hover b { color: var(--c-accent); }
li b { font-size: 14px; font-weight: 600; }
li span { font-size: 13px; color: #c3c9d4; }
li .dir { color: #a3abba; font-size: 12.5px; white-space: nowrap; }
</style>

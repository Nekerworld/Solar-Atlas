<script setup>
// 신분증 카드: 지금 화면에 보이는 것(은하·행성·잔해·우주의 상태)의 정체를 한 장에.
// card = { eyebrow, name, color?, fields: [{ k, v }], tabs?: [{ id, label, c }], tab?, bars?: { title, items?: [{ k, v, c, text }], empty? } }
defineProps({ card: { type: Object, required: true } });
const emit = defineEmits(["tab"]);
</script>

<template>
  <section class="gi" :style="{ '--c': card.color ?? '#fd7e14' }">
    <div v-if="card.tabs" class="gi-tabs" role="tablist">
      <button v-for="t in card.tabs" :key="t.id" type="button" role="tab" :aria-selected="t.id === card.tab" :style="{ '--tc': t.c }" @click="emit('tab', t.id)">
        <i />{{ t.label }}
      </button>
    </div>
    <p class="gi-eyebrow">{{ card.eyebrow }}</p>
    <h3 class="gi-name">{{ card.name }}</h3>
    <dl class="gi-fields">
      <div v-for="f in card.fields" :key="f.k"><dt>{{ f.k }}</dt><dd>{{ f.v }}</dd></div>
    </dl>
    <div v-if="card.bars" class="gi-bars">
      <p>{{ card.bars.title }}</p>
      <p v-if="card.bars.empty" class="gi-empty">{{ card.bars.empty }}</p>
      <template v-else>
        <div class="gi-stack">
          <b v-for="b in card.bars.items" :key="b.k" :style="{ flexGrow: Math.max(b.v, 0.0001), background: b.c }" :title="`${b.k} ${b.text}`" />
        </div>
        <ul>
          <li v-for="b in card.bars.items" :key="b.k"><i :style="{ background: b.c }" />{{ b.k }} <em>{{ b.text }}</em></li>
        </ul>
      </template>
    </div>
  </section>
</template>

<style scoped>
.gi { display: grid; gap: 6px; }
.gi-tabs { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 4px; }
.gi-tabs button { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px; border: 1px solid #ffffff14; border-radius: 999px; background: #ffffff05; color: #a3a9b8; font-size: 11px; cursor: pointer; }
.gi-tabs button i { width: 7px; height: 7px; border-radius: 50%; background: var(--tc); }
.gi-tabs button[aria-selected="true"] { border-color: var(--tc); color: #f0f1f4; background: #ffffff10; }
.gi-eyebrow { margin: 0; font-size: 11px; letter-spacing: .04em; color: var(--c); }
.gi-name { margin: 0; font-size: 19px; font-weight: 600; color: #f0f1f4; }
.gi-fields { display: grid; gap: 5px; margin: 4px 0 0; }
.gi-fields div { display: grid; grid-template-columns: 92px 1fr; gap: 8px; font-size: 12px; }
.gi-fields dt { color: #8d949f; }
.gi-fields dd { margin: 0; color: #e4e6ec; word-break: keep-all; }
.gi-bars { display: grid; gap: 6px; margin-top: 8px; }
.gi-bars > p { margin: 0; font-size: 11px; color: #8d949f; }
.gi-empty { color: #c1c6cf !important; }
.gi-stack { display: flex; height: 10px; overflow: hidden; border-radius: 5px; background: #ffffff10; }
.gi-stack b { flex-basis: 0; min-width: 2px; }
.gi-bars ul { display: flex; flex-wrap: wrap; gap: 4px 10px; margin: 0; padding: 0; list-style: none; font-size: 11px; color: #c1c6cf; }
.gi-bars li { display: inline-flex; align-items: center; gap: 4px; }
.gi-bars li i { width: 7px; height: 7px; border-radius: 2px; }
.gi-bars em { font-style: normal; color: #8d949f; }
</style>

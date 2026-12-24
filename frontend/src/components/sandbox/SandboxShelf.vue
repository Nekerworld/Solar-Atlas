<script setup>
import { computed, ref } from "vue";
import { EARTH_MASS, EARTH_RADIUS, SHELF_CATEGORIES } from "../../data/sandbox/cards";

const props = defineProps({
  category: String, cards: Array, activeName: String, blocked: Boolean, panel: String,
  placement: Object, massText: Function, format: Function, bodies: Array, display: Object, allCards: Array,
});
const emit = defineEmits(["category", "card", "panel", "placement", "display", "drag-end", "focus"]);

// 검색: 카드 전체와 장면에 놓인 천체를 함께 찾는다
const query = ref("");
const needle = computed(() => query.value.trim().toLowerCase());
const visibleCards = computed(() => needle.value
  ? (props.allCards ?? props.cards).filter(card => card.name.toLowerCase().includes(needle.value)) : props.cards);
const foundBodies = computed(() => needle.value
  ? props.bodies.filter(body => !body.particle && body.name.toLowerCase().includes(needle.value)).slice(0, 12) : []);

const hovered = ref(null);
// 카드 위 안내: 지구 대비 질량·반지름
const hoverInfo = computed(() => {
  const card = hovered.value?.card;
  if (!card) return null;
  const relative = (value, unit) => `${props.format(value / unit)}×`;
  return { name: card.name, mass: relative(card.mass, EARTH_MASS), radius: relative(card.radius, EARTH_RADIUS) };
});
function hover(event, card) {
  const rect = event.currentTarget.getBoundingClientRect();
  hovered.value = { card, x: rect.left + rect.width / 2, y: rect.top };
}
const modes = { rest: "고정", orbit: "공전", drag: "발사" };
</script>

<template>
  <div class="sx-shelf" aria-label="천체 카드 선반">
    <div class="sx-shelf-head">
      <div class="sx-shelf-cats" role="tablist" aria-label="천체 분류">
        <button v-for="name in SHELF_CATEGORIES" :key="name" type="button" role="tab" class="sx-chip"
          :aria-selected="category === name" @click="emit('category', name)">{{ name }}</button>
      </div>
      <input v-model="query" class="sx-shelf-search" type="search" placeholder="카드·천체 검색" aria-label="카드와 천체 검색">
    </div>
    <div v-if="foundBodies.length" class="sx-shelf-found" aria-label="장면의 천체">
      <span>장면</span>
      <button v-for="body in foundBodies" :key="body.id" type="button" class="sx-chip" title="포커스"
        @click="emit('focus', body.id)">{{ body.name }}</button>
    </div>
    <div class="sx-shelf-cards">
      <button v-for="(card, index) in visibleCards" :key="card.name + index" type="button" class="sx-shelf-card"
        :aria-pressed="activeName === card.name" :disabled="blocked" :draggable="!needle"
        @mouseenter="hover($event, card)" @mouseleave="hovered = null" @focus="hover($event, card)" @blur="hovered = null"
        @dragstart="$event.dataTransfer.setData('application/x-atlas-sandbox-card', String(index))" @dragend="emit('drag-end')"
        @click="emit('card', card)">
        <i class="sx-card-body" :class="{ 'has-ring': card.ring }" :style="{ '--body-color': card.color }"></i>
        <span>{{ card.name }}</span>
      </button>
      <p v-if="!visibleCards.length" class="sx-note">
        {{ needle ? '일치하는 카드가 없습니다.' : category === '내 개체' ? '오른쪽 패널의 "내 천체 저장"으로 천체를 모을 수 있습니다.' : '아직 준비 중인 분류입니다.' }}
      </p>
    </div>
    <div class="sx-shelf-panel" aria-label="배치 방법">
      <div class="sx-seg">
        <button v-for="(label, id) in modes" :key="id" type="button" :aria-pressed="placement.mode === id"
          @click="emit('placement', { mode: id })">{{ label }}</button>
      </div>
      <label v-if="placement.mode === 'orbit'" class="sx-check">
        <input type="checkbox" :checked="placement.retrograde" @change="emit('placement', { retrograde: $event.target.checked })"> 역행
      </label>
      <select class="sx-select" :value="placement.reference ?? ''" aria-label="기준 천체"
        @change="emit('placement', { reference: $event.target.value === '' ? null : Number($event.target.value) })">
        <option value="">기준: 자동 (커서가 있는 힐 구)</option>
        <option v-for="body in bodies.slice(0, 64)" :key="body.id" :value="body.id">기준: {{ body.name }}</option>
      </select>
    </div>
    <Teleport to="body">
      <div v-if="hoverInfo" class="sx-shelf-tip" :style="{ left: `${hovered.x}px`, top: `${hovered.y}px` }" role="tooltip">
        <strong>{{ hoverInfo.name }}</strong>
        <span>질량 {{ hoverInfo.mass }} 지구</span>
        <span>반지름 {{ hoverInfo.radius }} 지구</span>
      </div>
    </Teleport>
  </div>
</template>

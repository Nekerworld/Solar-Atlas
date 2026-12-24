<script setup>
const { addTabs, addTab, kinds, tool, icons: ICONS, featured, blocked, sandboxCatalogTarget, massText } = defineProps({
  addTabs: Object, addTab: String, kinds: Object, tool: String, icons: Object, featured: Array, blocked: Boolean, sandboxCatalogTarget: Object, massText: Function,
});
defineEmits(["tab", "choose", "card", "coordinates", "catalog", "drag-end"]);
</script>

<template>
<aside class="sx-glass sx-side" aria-label="천체 추가">
      <h2>천체 추가</h2>
      <div class="sx-row" role="group" aria-label="천체 분류">
        <button v-for="(_, tab) in addTabs" :key="tab" class="sx-btn" type="button" :aria-pressed="addTab === tab" @click="$emit('tab', tab)">{{ tab }}</button>
      </div>
      <div class="sx-add-grid">
      <button v-for="id in addTabs[addTab]" :key="id" type="button" class="sx-tool" :aria-pressed="tool === id"
        :disabled="blocked" :title="`${kinds[id].label} 배치`" @click="$emit('choose', id)">
        <svg viewBox="0 0 24 24"><path :d="ICONS[id]" /></svg><span>{{ kinds[id].label }} 지정</span>
      </button>
        <button v-for="(card, index) in featured" :key="card.name" class="sx-tool" type="button" draggable="true"
          :title="card.name + ' 배치 · 위치와 속도는 가상 초기 조건'" :disabled="blocked"
          @dragend="$emit('drag-end')" @dragstart="$event.dataTransfer.setData('application/x-atlas-sandbox-card', String(index))" @click="$emit('card', card)">
          <i class="sx-card-body" :style="{ '--body-color': card.color }"></i>
          <span>{{ card.name }}</span><small>{{ massText(card) }}</small>
        </button>
      </div>
      <div class="sx-row">
        <button type="button" class="sx-btn" :disabled="blocked" @click="$emit('coordinates')">좌표로 추가</button>
        <button v-if="sandboxCatalogTarget" type="button" class="sx-btn" :disabled="blocked" @click="$emit('catalog')">
          유니버스의 {{ sandboxCatalogTarget.name }} 가져오기
        </button>
      </div>
    </aside>
</template>

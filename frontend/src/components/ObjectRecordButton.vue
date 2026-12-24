<script setup>
import { objectRecords, toggleObjectFavorite } from "../data/objectRecords";

defineProps({
  objectId: String,
  label: String,
});
</script>

<template>
  <button v-if="objectId" type="button" class="atlas-favorite"
          :aria-label="`${label} 즐겨찾기`" :aria-pressed="!!objectRecords.get(objectId)?.favorite"
          @click="toggleObjectFavorite(objectId, label)">{{ objectRecords.get(objectId)?.favorite ? "★" : "☆" }}</button>
</template>

<style scoped>
.atlas-favorite { align-self: center; color: inherit; background: transparent; border: 0; padding: .35rem .5rem; cursor: pointer; }
.atlas-favorite[aria-pressed="true"] { color: #ffb067; }
</style>

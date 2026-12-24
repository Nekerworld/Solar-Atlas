<script setup>
import { computed, ref, watch } from "vue";
import SolarCanvas from "../components/SolarCanvas.vue";
import SettingsPanel from "../components/SettingsPanel.vue";
import BodyPicker from "../components/BodyPicker.vue";
import ZoomControl from "../components/ZoomControl.vue";
import { formatObservationDistance, NEARBY_SPACE_ID } from "../data/universeCatalog";
import { continueStartupAfterUniverse, startup } from "../data/startup";
import { store } from "../data/store";
import { universeNavigationLocked } from "../data/viewMode";
import { installUniverseSounds } from "../data/universeSounds";

installUniverseSounds();

defineProps({ renderPaused: Boolean, codexOpen: Boolean });
const shell = ref();
watch(() => startup.loading, (loading) => {
  if (loading) return;
  shell.value?.focus({ preventScroll: true });
}, { flush: "post" });
const nearby = computed(() => store.universe.spaceId === NEARBY_SPACE_ID);
const distance = computed(() => formatObservationDistance(store.appSettings.cameraDistance, nearby.value ? "pc" : "km"));
</script>

<template>
  <div ref="shell" class="application-shell" tabindex="-1" :inert="startup.loading || universeNavigationLocked" :aria-busy="startup.loading">
    <SolarCanvas :key="startup.attempt" :render-paused="renderPaused" :codex-open="codexOpen"
      @loaded="continueStartupAfterUniverse" @progress="startup.stage = $event" @failed="startup.error = true" />
    <template v-if="!startup.loading">
      <div v-if="store.userSettings.actualScale && !store.universe.stellarSystemId" class="distance-card"
        :style="{ left: store.userSettings.showDebugInfo ? '85px' : '6px' }">{{ distance }}</div>
      <SettingsPanel />
      <ZoomControl />
      <BodyPicker :nearby="nearby" />
    </template>
  </div>
</template>

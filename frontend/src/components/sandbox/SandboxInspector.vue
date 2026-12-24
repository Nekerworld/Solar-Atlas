<script setup>
const { inspectorTab, star } = defineProps({ inspectorTab: String, star: Boolean });
defineEmits(["tab"]);
</script>

<template>
<section class="sx-glass sx-inspector" aria-label="편집 및 정보">
    <slot name="heading" />
    <slot name="tabs">
        <div class="sx-tabs" role="tablist">
          <button v-for="(label, id) in { props: '개요', physics: '물리', orbit: '궤도', composition: '조성', env: star ? '별 진화' : '온도' }" :key="id" type="button" role="tab"
            :aria-selected="inspectorTab === id" @click="$emit('tab', id)">{{ label }}</button>
        </div>
    </slot>
    <slot />
  </section>
</template>

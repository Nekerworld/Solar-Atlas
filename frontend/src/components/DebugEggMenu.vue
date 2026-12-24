<script setup>
// 디버그 모드 전용: 상단 바디피커의 "이스터에그" 카테고리. 모든 이스터에그의 풀네임·발견 여부와 발견 버튼.
// 디버그 모드(코나미 코드로 여는 디버그 패널)를 끄면 바디피커에서 사라진다.
import { computed, ref } from "vue";
import { CODE_EGG_RECORDS, discoverSurfaceEgg, isUndiscoveredSurfaceEgg, lunarMonolith } from "../data/easterEggs";
import { kerbolSystem } from "../data/universeCatalog";
import { resetObjectDiscoveries } from "../data/objectRecords";

const open = ref(false);
let timer;
const show = () => { clearTimeout(timer); open.value = true; };
const hide = () => { clearTimeout(timer); timer = setTimeout(() => { open.value = false; }, 180); };

const eggs = computed(() => [lunarMonolith, kerbolSystem, ...CODE_EGG_RECORDS].map(record => ({
  record,
  // 풀네임: 표시 이름 · 영문 이름 · 원작
  fullName: [record.displayName, record.aliases?.[0] ?? record.name, record.originalWork].filter((v, i, list) => v && list.indexOf(v) === i).join(" · "),
  found: !isUndiscoveredSurfaceEgg(record),
})));
const foundCount = computed(() => eggs.value.filter(egg => egg.found).length);
// 전체 발견: 미발견만 차례로(발견 알림은 마지막 것만 남는다)
async function discoverAll() {
  for (const egg of eggs.value.filter(item => !item.found)) await discoverSurfaceEgg(egg.record);
}
// 개별 미발견으로 되돌리기
const forget = egg => resetObjectDiscoveries([egg.record.id]);
</script>

<template>
  <div class="body-nav-category" @mouseenter="show" @mouseleave="hide" @focusin="show"
       @focusout="!$event.currentTarget.contains($event.relatedTarget) && hide()">
    <button type="button" class="body-nav-button debug-egg-button" :class="{ expanded: open }" :aria-expanded="open"
      aria-controls="body-debug-eggs" @click="show">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C8 2 5 8.5 5 13.5A7 7 0 0 0 19 13.5C19 8.5 16 2 12 2Zm0 18a5 5 0 0 1-5-5h2a3 3 0 0 0 3 3Z" /></svg>
      <span>이스터에그</span>
    </button>
    <div v-show="open" class="body-dropdown-bridge" @mouseenter="show">
      <section id="body-debug-eggs" class="body-dropdown debug-eggs" aria-label="이스터에그 (디버그)">
        <header class="body-dropdown-header"><h2>이스터에그 <span>{{ foundCount }}/{{ eggs.length }} 발견 · 디버그</span></h2>
          <button type="button" class="debug-egg-discover" :disabled="foundCount === eggs.length" @click="discoverAll">전체 발견</button></header>
        <div class="body-dropdown-list">
          <div v-for="egg in eggs" :key="egg.record.id" class="body-option">
            <span class="debug-egg-name">{{ egg.fullName }}<small>{{ egg.record.id }}</small></span>
            <span class="debug-egg-state" :class="{ found: egg.found }">{{ egg.found ? "발견" : "미발견" }}</span>
            <button v-if="egg.found" type="button" class="debug-egg-discover forget" @click="forget(egg)">미발견으로</button>
            <button v-else type="button" class="debug-egg-discover" @click="discoverSurfaceEgg(egg.record)">발견</button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* BodyPicker의 스타일은 scoped라 여기서 같은 모양을 다시 준다 */
.body-nav-category { position: relative; }
.body-nav-button { width: max-content; min-width: 66px; white-space: nowrap; display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 9px 5px 7px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: #ffb45a; font-size: 11px; text-shadow: 0 1px 4px #000; cursor: pointer; }
.body-nav-button svg { width: 23px; height: 23px; fill: currentColor; filter: drop-shadow(0 1px 3px #0008); }
.body-nav-button:hover, .body-nav-button.expanded { background: #ffffff20; }
.body-dropdown-bridge { position: absolute; top: 100%; right: 0; width: max-content; max-width: calc(100vw - 24px); padding-top: 10px; z-index: 3; }
.body-dropdown { padding: 14px; border: 1px solid #ffffff24; border-radius: 12px; background: #1c1e25fa; box-shadow: 0 16px 40px #0008; }
.body-dropdown-header h2 { margin: 0; color: #e9eaf0; font-size: 13px; font-weight: 600; }
.body-dropdown-header h2 span { margin-left: 5px; color: #9199ad; font-size: 11px; }
.body-dropdown-list { margin-top: 9px; max-height: min(56vh, 440px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #555a6a transparent; }
.body-option { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 7px; color: #d1d5e0; }
.body-option:hover { background: #ffffff0d; }
.debug-egg-name { flex: 1; min-width: 0; font-size: 12.5px; white-space: nowrap; }
.debug-eggs * { white-space: nowrap; }
.body-dropdown-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.debug-egg-discover.forget { border-color: #ffffff30; background: transparent; color: #c2cede; }
.debug-egg-name small { display: block; opacity: .5; font-size: 10.5px; }
.debug-egg-state { flex-shrink: 0; padding: 1px 7px; border: 1px solid #ffffff30; border-radius: 999px; font-size: 10.5px; color: #c2cede; }
.debug-egg-state.found { border-color: #6fdc8c88; color: #8fe0a8; }
.debug-egg-discover { flex-shrink: 0; padding: 3px 10px; border: 1px solid #ffb45a66; border-radius: 6px; background: #ffb45a14; color: #ffd9a8; font: inherit; font-size: 11.5px; cursor: pointer; }
.debug-egg-discover:disabled { opacity: .35; cursor: default; }
</style>

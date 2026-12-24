<script setup>
import { reactive } from "vue";
import { CREDIT_GROUPS, licenseName } from "../data/credits";
import { assetUrl } from "../assetUrl";
import pkg from "../../package.json";

const href = url => (url?.startsWith("/") ? assetUrl(url) : url);
const meta = (...parts) => parts.filter(Boolean).join(" · ");

// 개수가 많은 목록은 처음 펼칠 때만 불러온다. 실패하면 다시 펼칠 때 또 시도한다
const lists = reactive({});
async function openList(event, key, list) {
  if (!event.target.open || lists[key]?.items || lists[key]?.loading) return;
  lists[key] = { loading: true };
  try {
    lists[key] = { items: await list.load() };
  } catch {
    lists[key] = { failed: true };
  }
}
</script>

<template>
  <div class="credits">
    <p class="credits-lead">Solar Atlas {{ pkg.version }}</p>
    <details v-for="group in CREDIT_GROUPS" :key="group.id" class="credits-group">
      <summary>{{ group.title }}<small>{{ group.items.length }}</small></summary>
      <ul>
        <li v-for="item in group.items" :key="item.name">
          <span class="credits-text">
            <a v-if="item.url" :href="href(item.url)" target="_blank" rel="noopener noreferrer">{{ item.name }}</a>
            <span v-else class="credits-name">{{ item.name }}</span>
            <small>{{ meta(item.by, item.use) }}</small>
          </span>
          <span v-if="item.license" class="credits-license">{{ item.license }}</span>
        </li>
      </ul>
      <details v-for="list in group.lists" :key="list.title" class="credits-list" @toggle="openList($event, `${group.id}:${list.title}`, list)">
        <summary>{{ list.title }} 전체 목록<small v-if="lists[`${group.id}:${list.title}`]?.items">{{ lists[`${group.id}:${list.title}`].items.length.toLocaleString() }}</small></summary>
        <p v-if="lists[`${group.id}:${list.title}`]?.loading" role="status">불러오는 중</p>
        <p v-else-if="lists[`${group.id}:${list.title}`]?.failed" role="alert">목록을 불러오지 못했습니다. 접었다가 다시 펼쳐 주세요.</p>
        <ul v-else-if="lists[`${group.id}:${list.title}`]?.items" class="credits-scroll" tabindex="0" :aria-label="`${list.title} 전체 목록`">
          <li v-for="(entry, index) in lists[`${group.id}:${list.title}`].items" :key="index">
            <span class="credits-text">
              <a v-if="entry.url" :href="href(entry.url)" target="_blank" rel="noopener noreferrer">{{ entry.title }}</a>
              <span v-else class="credits-name">{{ entry.title }}</span>
              <small v-if="entry.by">{{ entry.by }}</small>
            </span>
            <span v-if="entry.license" class="credits-license">{{ licenseName(entry.license) }}</span>
          </li>
        </ul>
      </details>
    </details>
    <p class="credits-note">라이선스를 적지 않은 자료의 이용 조건은 원본 페이지를 따릅니다. 일부 표면과 궤도는 시각화를 위한 근사 표현입니다.</p>
    <p class="credits-note">만든 사람 · <a href="https://github.com/Nekerworld" target="_blank" rel="noopener noreferrer">Nekerworld</a></p>
  </div>
</template>

<style scoped>
.credits { font-size: 14px; line-height: 1.5; }
.credits-lead { margin: 4px 0 12px; color: #b9c2d2; }
.credits details { margin: 0 0 8px; padding: 0; border: 1px solid #ffffff19; border-radius: var(--atlas-radius-m); }
.credits summary { padding: 11px 14px; cursor: pointer; font-weight: 700; }
.credits summary small { margin-left: 8px; color: #9aa4b6; font-size: 12px; font-weight: 400; }
.credits ul { margin: 0; padding: 0 14px 8px; list-style: none; }
.credits li { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 8px 0; border-top: 1px solid #ffffff12; }
.credits-text { min-width: 0; overflow-wrap: anywhere; }
.credits-text small { display: block; color: #9aa4b6; font-size: 12px; }
.credits a { color: #ffc08c; text-decoration: none; }
.credits a:hover { text-decoration: underline; }
.credits-name { color: #e7eaf2; }
.credits-license { flex: none; max-width: 42%; color: #b9c2d2; font-size: 12px; line-height: 21px; text-align: right; }
.credits .credits-list { margin: 0 14px 10px; background: #ffffff06; }
.credits .credits-list summary { padding: 8px 12px; font-size: 13px; }
.credits .credits-list p { margin: 0; padding: 0 12px 10px; color: #b9c2d2; font-size: 13px; }
.credits .credits-scroll { max-height: 320px; overflow: auto; padding: 0 12px; font-size: 13px; }
/* 사진 목록은 천 줄이 넘는다: 화면 밖의 줄은 그리지 않는다 */
.credits-scroll li { content-visibility: auto; contain-intrinsic-size: auto 54px; }
.credits-note { margin: 14px 0 0; color: #9aa4b6; font-size: 12px; line-height: 1.6; }
</style>

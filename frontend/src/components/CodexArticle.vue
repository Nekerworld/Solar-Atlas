<script setup>
import { computed } from "vue";
import CodexFamily from "./CodexFamily.vue";
import CodexHero from "./CodexHero.vue";
import CodexScale from "./CodexScale.vue";

const props = defineProps({ entry: { type: Object, required: true }, article: { type: Object, required: true }, related: { type: Array, required: true }, parent: Object, siblings: Array, canFocus: Boolean, reviewSummary: Object });
defineEmits(["open", "focus"]);
// 첫 화면에 크게 나온 값은 아래 표에서 되풀이하지 않는다
const facts = computed(() => props.article.facts.filter(([label]) => label !== "분류"));
// 거느린 천체가 많으면 이름 버튼으로 늘어놓지 않고 크기순 띠로 보여 준다
const family = computed(() => {
  const members = props.related.filter(item => item.parentKey === props.entry.key && (item.record.physicalRadiusKm ?? item.record.radius) > 0 && !["region", "artifact"].includes(item.record.category));
  return members.length > 3 ? members : [];
});
const others = computed(() => props.related.filter(item => !family.value.includes(item)));
</script>

<template>
  <article class="codex-article">
    <CodexHero :entry="entry" :image="article.image">
        <p v-if="entry.type" class="article-type">{{ entry.type }}</p>
        <h3>{{ entry.title }}</h3>
        <p v-if="reviewSummary?.count" class="community-muted">★ {{ reviewSummary.average.toFixed(1) }} · 리뷰 {{ reviewSummary.count }}개</p>
        <p v-if="entry.title !== entry.record.name" class="article-subtitle">{{ entry.record.name }}</p>
        <dl v-if="facts.length" class="article-key-facts">
          <div v-for="[label, value] in facts.slice(0, 4)" :key="label">
            <dt>{{ label }}</dt><dd>{{ value }}</dd>
          </div>
        </dl>
        <button v-if="canFocus" type="button" class="article-focus" @click="$emit('focus')">유니버스 모드에서 보기 ↗</button>
    </CodexHero>
    <CodexScale :entry="entry" :parent="parent" :siblings="siblings" />
    <section v-for="[title, text] in article.sections" :key="title" class="article-copy">
      <h4>{{ title }}</h4>
      <p>{{ text }}</p>
    </section>
    <CodexFamily v-if="family.length" :title="entry.record.name === 'Sun' ? '태양을 도는 천체' : '위성'" :entries="family" @open="$emit('open', $event)" />
    <section v-if="facts.length > 4 || article.modelNote" class="article-copy" aria-label="그 밖의 데이터">
      <h4>그 밖의 데이터</h4>
      <dl v-if="facts.length > 4" class="article-full-facts">
        <div v-for="[label, value] in facts.slice(4)" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div>
      </dl>
      <p v-if="article.modelNote" class="article-subtitle">{{ article.modelNote }}</p>
    </section>
    <section v-if="others.length" class="article-copy article-related">
      <h4>관련 천체</h4>
      <ul><li v-for="item in others" :key="item.key"><button type="button" @click="$emit('open', item)">{{ item.title }} <small v-if="item.relation">· {{ item.relation }}</small> ›</button></li></ul>
    </section>
    <ul v-if="article.sources?.length" class="article-sources">
      <li v-for="source in article.sources" :key="source.url"><a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.label }}</a></li>
    </ul>
    <ul v-if="article.references?.length" class="article-sources" aria-label="참고 문서">
      <li v-for="reference in article.references" :key="reference.url">
        <a :href="reference.url" target="_blank" rel="noopener noreferrer">나무위키 참고 문서 · {{ reference.label }} ↗</a>
        <span v-if="reference.section"> · {{ reference.section.replaceAll('\\', '') }}</span>
      </li>
    </ul>
    <footer v-if="article.wiki && article.sections.some(([heading]) => heading === '위키백과 개요')" class="article-attribution">
      {{ article.wiki.language === 'ko' ? '한국어' : '영어' }} 위키백과 기여자 · 서두 발췌 ·
      <a :href="article.wiki.revision" target="_blank" rel="noopener noreferrer">원문과 편집 이력</a> ·
      <a :href="article.wiki.license" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>
    </footer>
  </article>
</template>

<style scoped>
.codex-article { --article-border: #ffffff24; color: #eef1f8; }
h3 { margin: 0 0 5px; font-size: clamp(28px, 4vw, 44px); line-height: 1.12; }
h4 { font-size: 15px; margin: 0; color: #f6f8fd; }
.article-subtitle { margin: 5px 0 12px; color: #b6c2d5; }
.article-type { margin: 0 0 8px; font-size: 12px; color: #ffc794; }
dl { margin: 8px 0 0; }
.article-key-facts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px 10px; }
.article-key-facts > div { border-top: 1px solid var(--article-border); padding: 8px 0; }
.article-full-facts > div { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 8px; padding: 8px 0; }
.article-full-facts > div + div { border-top: 1px solid #ffffff12; }
dt { color: #b9c2d2; font-size: 12px; }
dd { margin: 3px 0 0; font-variant-numeric: tabular-nums; }
.article-attribution { margin-top: 16px; font-size: 13px; color: #b9c2d2; }
a { color: #b8d4ff; }
.article-focus { display: block; width: fit-content; margin: 10px 0 0; padding: 8px 10px; border: 1px solid #a5c8ff58; border-radius: 8px; background: #26354c; color: #e7f0ff; font: inherit; text-align: left; cursor: pointer; }
.article-focus:hover { background: #324768; }
.article-related ul { margin-top: 10px; }
.article-related h4 { margin: 8px 0; }
.article-related ul, .article-sources { display: flex; flex-wrap: wrap; gap: 6px; padding: 0; margin: 0; list-style: none; }
.article-related button { padding: 5px 8px; border: 1px solid var(--article-border); border-radius: 6px; background: transparent; color: #b8d4ff; font: inherit; cursor: pointer; }
.article-related button:hover { background: #ffffff16; }
.article-copy { margin-top: 16px; }
.article-copy h4 { padding-bottom: 7px; border-bottom: 1px solid var(--article-border); font-size: 18px; }
.article-copy p { margin: 9px 0; line-height: 1.7; }
.article-sources { margin-top: 16px; font-size: 13px; }
</style>

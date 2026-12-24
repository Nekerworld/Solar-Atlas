<script setup>
import CIcon from "./CIcon.vue";
import { imageUrl } from "../shared";

// 탐색·프로필의 3열 정사각 썸네일 격자. 마우스를 올리면 좋아요·댓글 수를 보여 준다.
// mosaic: 열 장마다 두 장을 네 칸 크기로 키워 섞는다(탐색). 한 묶음이 정확히 여섯 줄 안에 들어차 빈칸이 없다.
const props = defineProps({ posts: { type: Array, required: true }, mosaic: Boolean });
const big = index => props.mosaic && [0, 6].includes(index % 10) && index + 3 < props.posts.length;
</script>

<template>
  <ul class="grid">
    <li v-for="(post, index) in posts" :key="post.id" :class="{ big: big(index), right: index % 10 === 6 }">
      <RouterLink :to="{ name: 'post', params: { id: post.id } }" :aria-label="post.title">
        <img :src="imageUrl(big(index) ? post.image_url : post.thumbnail_url)" alt="" loading="lazy" decoding="async">
        <span class="stats" aria-hidden="true">
          <b v-if="big(index)">{{ post.title }}</b>
          <span><CIcon name="heart" filled :size="18" />{{ post.likes_count }}</span>
          <span><CIcon name="comment" filled :size="18" />{{ post.comments_count }}</span>
        </span>
      </RouterLink>
    </li>
  </ul>
</template>

<style scoped>
.grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.grid a { position: relative; display: block; aspect-ratio: 1; overflow: hidden; border-radius: 6px; background: var(--c-elevated); }
/* 검은 하늘 사진끼리 한 덩어리로 보이지 않게 하는 옅은 테두리 */
.grid a::after { content: ""; position: absolute; inset: 0; border: 1px solid #ffffff17; border-radius: inherit; pointer-events: none; }
.grid .big { grid-row: span 2; grid-column: span 2; }
.grid .big.right { grid-column: 2 / span 2; }
.grid { grid-auto-flow: dense; }
.grid li:hover img { filter: brightness(1.12); }
.grid img { width: 100%; height: 100%; object-fit: cover; display: block; }
.stats { position: absolute; inset: 0; display: none; place-items: center; grid-auto-flow: column; gap: 18px; background: #0009; font-weight: 700; }
.stats b { grid-column: 1 / -1; font-size: 16px; padding: 0 20px; text-align: center; }
.stats > span { display: inline-flex; align-items: center; gap: 6px; }
.grid a:is(:hover, :focus-visible) .stats { display: grid; }
</style>

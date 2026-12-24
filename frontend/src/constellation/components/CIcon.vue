<script setup>
// 선 아이콘 모음(24×24, stroke). filled는 좋아요처럼 채운 상태를 그린다.
defineProps({ name: { type: String, required: true }, filled: Boolean, size: { type: Number, default: 24 } });
const paths = {
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  search: "M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15zM21 21l-5.2-5.2",
  explore: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
  create: "M4 4h16v16H4zM12 8v8M8 12h8",
  heart: "M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.5 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.5 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z",
  comment: "M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.3A8.5 8.5 0 1 1 20.5 11.5z",
  share: "M21 3 10 14M21 3l-7 18-4-7-7-4z",
  sky: "M12 3l2.2 5.6L20 9.3l-4.4 3.8 1.4 5.9L12 15.8 7 19l1.4-5.9L4 9.3l5.8-.7z",
  more: "M3 6h18M3 12h18M3 18h18",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  user: "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM3.5 21c.8-4.2 4.2-6.5 8.5-6.5s7.7 2.3 8.5 6.5",
  back: "M15 5l-7 7 7 7",
  bookmark: "M6 3.5h12V21l-6-4.5L6 21z",
  bell: "M6 16.5V11a6 6 0 1 1 12 0v5.5l1.8 1.8H4.2zM10 20.5a2 2 0 0 0 4 0",
  trophy: "M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3.5 4M17 6h3a3 3 0 0 1-3.5 4M12 14v4M8 21h8M9.5 18h5",
  planet: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM3.5 15.5c-1.4 2.2 4.1 1.5 9.6-1.7s9.4-7.2 7.4-8.4c-.8-.5-2.4-.3-4.4.4",
};
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" :fill="filled ? 'currentColor' : 'none'" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>

import { computed, onMounted, ref } from "vue";
import { effectiveLocation, requestUserLocation, userLocation } from "../data/userLocation";

// "오늘 밤"과 "달력"이 함께 쓰는 관측 위치. 관측 조건에서 고른 장소가 있으면 그곳과 내 위치를 오갈 수 있다.
const preferSite = ref(true);

export function usePlannerPlace(site) {
  const useSite = computed(() => preferSite.value && Boolean(site()));
  const place = computed(() => useSite.value
    ? { ...site(), name: site().name || "고른 관측지", isDefault: false } : effectiveLocation());
  // 위치 권한을 이미 받았으면 바로 쓰고, 처음이면 버튼을 눌렀을 때만 묻는다.
  onMounted(async () => {
    try {
      if ((await navigator.permissions.query({ name: "geolocation" })).state === "granted") await requestUserLocation();
    } catch { /* 권한 상태를 알 수 없으면 버튼으로만 묻는다. */ }
  });
  return {
    place, useSite, userLocation,
    useMine: async () => { preferSite.value = false; await requestUserLocation({ force: true }); },
    usePicked: () => { preferSite.value = true; },
  };
}

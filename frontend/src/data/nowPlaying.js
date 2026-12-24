import { reactive } from "vue";

// 음악 플레이어 밖(오디세이 조종석 화면 등)에서 읽는 현재 재생 정보.
export const nowPlaying = reactive({ title: "", artist: "", progress: 0, playing: false });

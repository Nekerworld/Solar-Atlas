<script setup>
import { refreshRecords } from "../../data/communityRecords";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { fetchSandboxSlots } from "../../api/atlas";
import { odysseyProgress } from "../../data/odysseyProgress";
import { communityRequest, ensureSession, user } from "../shared";

// 탐사 기록 공유: 사진이 없어도 오디세이 탐사 기록부나 샌드박스에 저장한 항성계를 카드 한 장으로 올린다.
// 카드는 브라우저에서 그려 사진 자리에 쓰고, 기록 자체는 achievement로 함께 저장한다.
const router = useRouter();
const kind = ref("odyssey");
const slots = ref([]);
const slotName = ref("");
const note = ref("");
const busy = ref(false);
const error = ref("");
const preview = ref("");

const strip = id => String(id).replace(/^sol:/, "");
const odyssey = computed(() => {
  const bodies = Object.entries(odysseyProgress.bodies);
  const count = stage => bodies.filter(([, entry]) => entry[stage]).length;
  const landed = bodies.filter(([, entry]) => entry.landed).sort((a, b) => b[1].landed - a[1].landed).map(([id]) => strip(id));
  return {
    discovered: count("discovered"), approached: count("approached"), landed: landed.length, scanned: count("scanned"),
    missions: Object.keys(odysseyProgress.missions).length, recent: landed.slice(0, 4),
  };
});
const slot = computed(() => slots.value.find(row => row.name === slotName.value));

// 게시물에 남을 기록. stats는 [이름, 값] 쌍
const record = computed(() => {
  if (kind.value === "odyssey") {
    const data = odyssey.value;
    return {
      kind: "odyssey",
      title: data.landed ? `천체 ${data.landed}곳에 착륙했어요` : `천체 ${data.discovered}곳을 발견했어요`,
      detail: data.recent.length ? `최근 착륙: ${data.recent.join(", ")}` : "",
      stats: [["발견", String(data.discovered)], ["근접", String(data.approached)], ["착륙", String(data.landed)], ["완료한 미션", String(data.missions)]],
    };
  }
  const snapshot = slot.value?.snapshot;
  if (!snapshot) return null;
  const bodies = snapshot.bodies?.length ?? 0;
  const years = Number(snapshot.elapsedYears ?? 0);
  return {
    kind: "sandbox",
    title: `“${slot.value.name}” 항성계 ${years >= 1 ? years.toFixed(1) : years.toFixed(2)}년 생존`,
    detail: `천체 ${bodies}개`,
    stats: [["천체", String(bodies)], ["경과", `${years.toFixed(1)}년`]],
  };
});
const ready = computed(() => Boolean(record.value) && (kind.value === "sandbox" || odyssey.value.discovered > 0));

// 1080×1080 카드: 어두운 우주 배경 위에 제목과 숫자
function drawCard(data) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1080;
  const g = canvas.getContext("2d");
  const bg = g.createRadialGradient(760, 260, 40, 540, 540, 900);
  bg.addColorStop(0, data.kind === "odyssey" ? "#1d2c4f" : "#2b1f45");
  bg.addColorStop(1, "#05070d");
  g.fillStyle = bg;
  g.fillRect(0, 0, 1080, 1080);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,255,${0.15 + rand() * 0.6})`;
    g.beginPath();
    g.arc(rand() * 1080, rand() * 1080, rand() * 1.6 + 0.3, 0, Math.PI * 2);
    g.fill();
  }
  const font = '"Pretendard", "Noto Sans KR", system-ui, sans-serif';
  g.fillStyle = "#e8d3a2";
  g.font = `600 34px ${font}`;
  g.fillText(data.kind === "odyssey" ? "ODYSSEY · 탐사 기록" : "SANDBOX · 항성계 기록", 90, 150);
  g.fillStyle = "#ffffff";
  g.font = `700 68px ${font}`;
  wrap(g, data.title, 90, 260, 900, 84);
  g.fillStyle = "#aab3c5";
  g.font = `400 34px ${font}`;
  if (data.detail) wrap(g, data.detail, 90, 470, 900, 46);
  const width = 900 / data.stats.length;
  data.stats.forEach(([label, value], index) => {
    const x = 90 + index * width;
    g.fillStyle = "#ffffff";
    g.font = `700 76px ${font}`;
    g.fillText(value, x, 790);
    g.fillStyle = "#8d97ab";
    g.font = `400 30px ${font}`;
    g.fillText(label, x, 840);
  });
  g.fillStyle = "#6f7a90";
  g.font = `500 28px ${font}`;
  g.fillText(`Solar Atlas · ${user.value?.username ?? ""}`, 90, 990);
  return canvas;
}
function wrap(g, text, x, y, maxWidth, lineHeight) {
  let line = "";
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxWidth && line) { g.fillText(line, x, y); line = ""; y += lineHeight; }
    line += ch;
  }
  g.fillText(line, x, y);
}
function refreshPreview() {
  if (preview.value) URL.revokeObjectURL(preview.value);
  preview.value = "";
  if (!ready.value) return;
  drawCard(record.value).toBlob(blob => { preview.value = URL.createObjectURL(blob); }, "image/jpeg", 0.9);
}

async function publish() {
  if (!ready.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const blob = await new Promise(resolve => drawCard(record.value).toBlob(resolve, "image/jpeg", 0.9));
    const form = new FormData();
    form.set("image", blob, "record.jpg");
    form.set("title", record.value.title.slice(0, 80));
    form.set("body", note.value.trim());
    form.set("mode", kind.value);
    form.set("achievement", JSON.stringify(record.value));
    // 장면 열기: 샌드박스는 저장한 항성계를 그대로, 오디세이는 최근 착륙한 천체로 비행
    const lock = odyssey.value.recent[0];
    form.set("scene", JSON.stringify(kind.value === "sandbox" ? slot.value.snapshot : { name: "탐사 기록", ...(lock ? { lock: `sol:${lock}` } : {}) }));
    const data = await communityRequest("sky-shots/", { method: "POST", body: form });
    void refreshRecords();
    router.push({ name: "post", params: { id: String(data.id) } });
  } catch (err) { error.value = err.message; }
  finally { busy.value = false; }
}

onMounted(async () => {
  await ensureSession();
  if (!user.value) { router.replace({ name: "login", query: { next: "/constellation/share" } }); return; }
  refreshPreview();
  try {
    slots.value = (await fetchSandboxSlots()).slots ?? [];
    slotName.value = slots.value[0]?.name ?? "";
  } catch { /* 샌드박스 저장이 없으면 오디세이만 고를 수 있다 */ }
});
function choose(value) { kind.value = value; }
// 고른 기록이 바뀌면(종류·슬롯·기록 갱신) 카드를 다시 그린다
watch(() => JSON.stringify(record.value), () => { if (user.value) refreshPreview(); });
</script>

<template>
  <section class="share">
    <h1>탐사 기록 공유</h1>
    <p class="lead">사진이 없어도 괜찮아요. 오디세이 탐사 기록이나 샌드박스에 저장한 항성계를 카드 한 장으로 올려요.</p>

    <div class="kinds" role="radiogroup" aria-label="공유할 기록">
      <button type="button" role="radio" :aria-checked="kind === 'odyssey'" @click="choose('odyssey')">
        <b>오디세이 탐사 기록</b><span>발견 {{ odyssey.discovered }} · 착륙 {{ odyssey.landed }} · 미션 {{ odyssey.missions }}</span>
      </button>
      <button type="button" role="radio" :aria-checked="kind === 'sandbox'" :disabled="!slots.length" @click="choose('sandbox')">
        <b>샌드박스 항성계</b><span>{{ slots.length ? `저장한 장면 ${slots.length}개` : '저장한 장면이 없어요' }}</span>
      </button>
    </div>

    <label v-if="kind === 'sandbox' && slots.length" class="field">저장한 장면
      <select v-model="slotName">
        <option v-for="row in slots" :key="row.name" :value="row.name">{{ row.name }}</option>
      </select>
    </label>

    <p v-if="!ready" class="note">{{ kind === 'odyssey' ? '아직 오디세이에서 발견한 천체가 없어요. 비행하며 천체를 발견하면 기록이 쌓여요.' : '공유할 샌드박스 장면을 골라 주세요.' }}</p>
    <img v-else-if="preview" class="card" :src="preview" alt="공유할 기록 카드 미리보기">

    <label class="field">한마디 (선택)
      <textarea v-model="note" maxlength="2000" rows="2" placeholder="이 기록에 대해 남기고 싶은 말" />
    </label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button type="button" class="go" :disabled="!ready || busy" @click="publish">{{ busy ? '올리는 중…' : 'Constellation에 올리기' }}</button>
  </section>
</template>

<style scoped>
.share { width: min(560px, 100%); margin: 0 auto; display: grid; gap: 14px; }
h1 { margin: 0; font-size: 22px; }
.lead, .note { margin: 0; color: var(--c-muted); }
.kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.kinds button { display: grid; gap: 3px; padding: 12px 14px; border: 1px solid var(--c-border); border-radius: 12px; background: none; color: var(--c-text); font: inherit; text-align: left; cursor: pointer; }
.kinds button[aria-checked="true"] { border-color: var(--c-accent); }
.kinds button:disabled { opacity: .5; cursor: default; }
.kinds span { color: var(--c-muted); font-size: 12.5px; }
.field { display: grid; gap: 6px; color: var(--c-muted); font-size: 13px; }
.field :is(select, textarea) { padding: 8px 10px; border: 1px solid var(--c-border); border-radius: 8px; background: var(--c-surface); color: var(--c-text); font: inherit; }
.card { width: 100%; border-radius: 12px; border: 1px solid var(--c-border); }
.error { margin: 0; color: #ff8a8a; }
.go { justify-self: start; padding: 10px 18px; border: 0; border-radius: 10px; background: var(--c-accent); color: #061024; font-weight: 700; cursor: pointer; }
.go:disabled { opacity: .5; cursor: default; }
</style>

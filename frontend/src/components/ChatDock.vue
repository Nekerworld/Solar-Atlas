<script setup>
import { atlasContext, atlasLinkRequest, atlasOpenRequested, openChronicle, setView, universeNavigationLocked, viewMode } from "../data/viewMode";
import { fetchChronicleMissions } from "../api/atlas";
import { MODE_LABELS } from "../data/handoff";
import { composeQuestion, josa, parseQuestion } from "../api/chatAttachment";
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from "vue";
import { focusBody, revealBody, solarSystemData, store, universeCatalog } from "../data/store";
import { NEARBY_SPACE_ID } from "../data/universeCatalog";
import { galacticLandmarks } from "../scene/galacticLandmarks";
import { flattenBodies } from "../data/bodyCatalog";
import targetCatalog from "../../../catalog/solar_targets.json";
import { createMentionFinder } from "../api/chatNavigation";
import { useChatSession } from "../composables/useChatSession";
import ChatTurn from "./ChatTurn.vue";
import { playSound } from "../data/sound";
import RocketLoading from "./RocketLoading.vue";
import AtlasMark from "./AtlasMark.vue";
import AssistantSprite from "./AsteriaSprite.vue";

const allBodies=flattenBodies(solarSystemData.real);
const registry=new Map(allBodies.map(body=>[body.name,body]));
const targets=new Map(targetCatalog.targets.map(body=>[body.frontend_name,body]));
const targetLabels=new Map(targetCatalog.targets.map(body=>[body.id,body.name_ko]));
const landmarksById = new Map(galacticLandmarks.map(item => [item.id, item]));
const observedObject = id => universeCatalog.get(id) ?? landmarksById.get(id);
const idByName = new Map([
  ...allBodies.filter(item => item.displayName).map(item => [item.displayName, targets.get(item.name)?.id || `sol:${item.name}`]),
  ...targetCatalog.targets.map(item => [item.name_ko, item.id]),
]);
// 유니버스 밖의 화면은 그 화면이 알려 준 맥락만 쓴다(유니버스에서 고른 천체가 따라오지 않게).
const body = computed(() => {
  if (viewMode.value !== "solar") {
    const context = atlasContext[viewMode.value];
    return context?.name ? { id: context.id ?? idByName.get(context.name) ?? "", name: context.name } : { id: "", name: "" };
  }
  const object = store.universe.spaceId === NEARBY_SPACE_ID
    ? observedObject(store.universe.selectedId) : store.appSettings.surfacePlace;
  if (object) return { id: object.id, name: object.displayName ?? object.name };
  const name = store.userSettings.focusedBody;
  return { id: targets.get(name)?.id || (registry.has(name) ? `sol:${name}` : ""),
    name: registry.get(name)?.displayName || "태양계" };
});
const visualTargets=allBodies.filter(body=>body.wikidataId).map(body=>({frontend_name:body.name,name_ko:body.displayName,aliases:body.aliases || []}));
const findMentions=shallowRef(createMentionFinder(allBodies,[...targetCatalog.targets,...visualTargets]));
// 태양계 밖 링크 대상(천구의 별·별자리·성운, 크로니클의 발사체·임무)은 무거워서 나중에 불러와 찾기를 다시 만든다.
let skyObjects=[];
async function loadLinkTargets() {
  const extras=[];
  try {
    ({ SKY_OBJECTS: skyObjects } = await import("../data/skyCatalog"));
    const kinds=new Set(["bright","constellation","nebula","galaxy","cluster","compact","system"]);
    for (const object of skyObjects) if (kinds.has(object.category) && /[가-힣]/.test(object.ko || ""))
      extras.push({name:`sky:${object.id}`,label:object.ko,aliases:[],kind:"sky",ref:{id:object.id}});
  } catch {}
  try {
    const { missions=[] } = await fetchChronicleMissions();
    // 발사체를 먼저 넣는다: 임무 별칭에 발사체 이름이 들어 있는 경우가 있어, 먼저 넣은 쪽이 그 이름을 차지한다.
    const launchers=new Set(missions.map(mission=>mission.lineage?.launcher).filter(Boolean));
    for (const launcher of launchers) extras.push({name:`launcher:${launcher}`,label:launcher,aliases:[],kind:"launcher",ref:{launcher}});
    for (const mission of missions)
      extras.push({name:`mission:${mission.id}`,label:mission.title,aliases:mission.aliases || [],kind:"mission",ref:{missionId:mission.id}});
  } catch {}
  if (extras.length) findMentions.value=createMentionFinder(allBodies,[...targetCatalog.targets,...visualTargets],extras);
}
// 링크 목적지: 지금 화면에서 보여 줄 수 있으면 그 자리에서, 아니면 그 대상을 보여 주는 화면으로 간다.
const skyHas=label=>skyObjects.some(object=>object.ko===label && ["planet","moon","star"].includes(object.category));
function linkMode(item) {
  if (item.kind==="sky") return "ground";
  if (item.kind==="launcher" || item.kind==="mission") return "chronicle";
  return viewMode.value==="ground" && skyHas(item.label) ? "ground" : "solar";
}
const linkInfo=item=>{
  const mode=linkMode(item),label=MODE_LABELS[mode];
  return {cross:mode!==viewMode.value,title:mode===viewMode.value ? `${item.label} 보기` : `${label}에서 ${item.label} 보기 ↗`};
};
const searchInput=ref();
// 입력창 맥락: 보고 있는 천체 칩(×로 뺄 수 있다)과 + 메뉴의 첨부 카드
const contextOn=ref(true),attachment=ref(null),menuOpen=ref(false);
// 스킬: 평소에는 아틀라스가 알아서 고르고, + 메뉴에서 켜 두면 질문마다 반드시 쓴다(끌 때까지 유지).
const SKILL_OPTIONS=[
  {id:"web_search",label:"웹 검색",hint:"최신 자료를 웹에서 찾아 답합니다"},
  {id:"app_guide",label:"사용법 안내",hint:"솔라 아틀라스 사용법 문서로 답합니다"},
  {id:"tonight_sky",label:"오늘 밤 하늘",hint:"서울 밤 9시 기준 행성·달 위치를 계산합니다"},
  {id:"space_events",label:"우주 일정",hint:"다가오는 발사·유성우·식을 찾습니다"},
  {id:"nasa_images",label:"NASA 이미지",hint:"관련 NASA 사진을 함께 보여 줍니다"},
];
const pinnedSkills=ref([]);
const pinnedSkillOptions=computed(()=>SKILL_OPTIONS.filter(skill=>pinnedSkills.value.includes(skill.id)));
function toggleSkill(id){
  pinnedSkills.value=pinnedSkills.value.includes(id)?pinnedSkills.value.filter(value=>value!==id):[...pinnedSkills.value,id];
  menuOpen.value=false; nextTick(()=>input.value?.focus());
}
const sessionBody=computed(()=>contextOn.value ? body.value : { id:"", name:body.value.name });
const input=ref(),answerScroll=ref(),composing=ref(false),followBottom=ref(true),unread=ref(false);
function scrollBottom(force=false) {
  nextTick(()=>{
    if(force || followBottom.value) {
      const el=answerScroll.value;if(el)el.scrollTop=el.scrollHeight;
      followBottom.value=true;unread.value=false;
    } else unread.value=true;
  });
}
const {state,active,blocked,currentPending,unresolved,canSend,submit,restore,loadOlder,newConversation,markRead,rewind,pinEntry,renameEntry,deleteEntry}=useChatSession(sessionBody,scrollBottom,{unified:true});
// 질문을 보내면 슉, 답변이 오면 차임
watch(()=>state.pending,(pending,was)=>{ if(pending) playSound("send"); else if(was) playSound("arrive"); });
const arrived=computed(()=>active.value?.unread===true);
const flightTurn=computed(()=>state.turns.at(-1));
watch(()=>[state.expanded,state.activeKey],()=>{if(state.expanded)markRead();});
const entries=computed(()=>[...state.entries].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)));
const entryBody=entry=>entry.mode==="item" ? (targetLabels.get(entry.itemId) || observedObject(entry.itemId)?.displayName || "") : "";
// 목록 검색과 날짜 묶음(오늘·어제·지난 7일·이전)
const search=ref("");
const entryGroups=computed(()=>{
  const query=search.value.trim().toLowerCase();
  const day=24*3600*1000,today=new Date();today.setHours(0,0,0,0);
  const buckets=[["오늘",today.getTime()],["어제",today.getTime()-day],["지난 7일",today.getTime()-7*day],["이전",-Infinity]];
  const groups=buckets.map(([label])=>({label,entries:[]}));
  const pinned={label:"고정됨",entries:[]};
  for(const entry of entries.value){
    if(query && !`${entryTitle(entry)} ${entryBody(entry)}`.toLowerCase().includes(query))continue;
    if(entry.pinned){pinned.entries.push(entry);continue;}
    const time=new Date(entry.updatedAt).getTime() || 0;
    groups[buckets.findIndex(([,start])=>time>=start)].entries.push(entry);
  }
  return [pinned,...groups].filter(group=>group.entries.length);
});
// 대화 항목 메뉴(미트볼): 고정 · 이름 변경 · 삭제
const entryMenu=ref(null); // { key, x, y, confirm }
const renaming=ref(null),renameText=ref(""),renameInput=ref();
function openEntryMenu(entry,event){
  if(entryMenu.value?.key===entry.key){entryMenu.value=null;return;}
  const rect=event.currentTarget.getBoundingClientRect();
  entryMenu.value={key:entry.key,x:rect.left,y:rect.bottom+4,confirm:false};
  nextTick(()=>{ // 화면 아래로 넘치면 버튼 위로 띄운다
    const el=document.querySelector(".chat-entry-menu");
    if(el && entryMenu.value && rect.bottom+4+el.offsetHeight>window.innerHeight-8)entryMenu.value.y=Math.max(8,rect.top-4-el.offsetHeight);
  });
}
const closeEntryMenu=()=>{entryMenu.value=null;};
const menuEntry=computed(()=>entryMenu.value && state.entries.find(entry=>entry.key===entryMenu.value.key));
function menuPin(){pinEntry(entryMenu.value.key);closeEntryMenu();playSound("click");}
function menuRename(){
  const entry=menuEntry.value;closeEntryMenu();if(!entry)return;
  renaming.value=entry.key;renameText.value=entryTitle(entry);
  nextTick(()=>{renameInput.value?.[0]?.focus();renameInput.value?.[0]?.select();});
}
function finishRename(save=true){
  if(!renaming.value)return;
  if(save)renameEntry(renaming.value,renameText.value);
  renaming.value=null;
}
function menuDelete(){
  if(!entryMenu.value.confirm){entryMenu.value.confirm=true;return;}
  deleteEntry(entryMenu.value.key);closeEntryMenu();playSound("click");
}
const onDocPointer=event=>{if(entryMenu.value && !event.target.closest?.(".chat-entry-menu, .chat-entry-more"))closeEntryMenu();};
const onDocKey=event=>{if(event.key==="Escape" && entryMenu.value){event.stopPropagation();closeEntryMenu();}};
onMounted(()=>{document.addEventListener("pointerdown",onDocPointer,true);document.addEventListener("keydown",onDocKey,true);});
onUnmounted(()=>{document.removeEventListener("pointerdown",onDocPointer,true);document.removeEventListener("keydown",onDocKey,true);});
// 첨부가 붙은 질문은 첨부를 뺀 질문만 제목으로 보여 준다
const entryTitle=entry=>parseQuestion(entry?.title || "").question || "새 대화";
const conversationTitle=computed(()=>active.value ? entryTitle(active.value) : "새 대화");
async function selectHistory(entry){
  if(entry.mode==="item"){
    const target=targetCatalog.targets.find(target=>target.id===entry.itemId);
    if(target)navigate(target.frontend_name);
    else if (observedObject(entry.itemId)) store.universe.focusRequest = { id: entry.itemId };
  }
  if(listNarrow())listOpen.value=false;
  await restore(entry);
}
function onScroll() {
  const el=answerScroll.value;if(!el)return;
  followBottom.value=el.scrollHeight-el.clientHeight-el.scrollTop<50;
  if(followBottom.value)unread.value=false;
}
// 좁은 화면에서는 목록이 대화 위를 덮는 서랍이 된다.
const listNarrow = () => window.matchMedia("(max-width: 860px)").matches;
function toggleList() { listOpen.value = !listOpen.value; }
function openSearch() { listOpen.value = true; nextTick(()=>searchInput.value?.focus()); }
function startNew() {if(listNarrow())listOpen.value=false;newConversation();followBottom.value=true;unread.value=false;nextTick(()=>input.value?.focus());}
async function older() {
  const el=answerScroll.value,height=el?.scrollHeight || 0,top=el?.scrollTop || 0;
  followBottom.value=false;await loadOlder();await nextTick();
  if(el)el.scrollTop=top+el.scrollHeight-height;
}
function navigate(value) {
  dockHidden.value=true; // 링크를 누르면 아틀라스를 접어 이동한 장면이 가려지지 않게 한다
  const item=typeof value==="string" ? {name:value,label:registry.get(value)?.displayName || value,kind:"body"} : value;
  if (!item?.name) return;
  const mode=linkMode(item);
  if (mode==="ground") {
    atlasLinkRequest.ground={label:item.label,id:item.ref?.id};
    setView("ground");
  } else if (mode==="chronicle" && item.kind==="launcher") {
    atlasLinkRequest.hangar=item.ref.launcher;
    setView("chronicle");
  } else if (mode==="chronicle") {
    openChronicle({highlight:[item.ref.missionId]});
  } else {
    if (!registry.has(item.name)) return;
    setView("solar");
    revealBody(item.name);
    focusBody(item.name);
  }
}
async function selectItem(itemId) {
  dockHidden.value=true;
  const target=targetCatalog.targets.find(target=>target.id===itemId);
  // 대화 범위는 바꾸지 않고 카메라만 옮긴다(이후 질문에 그 천체가 맥락으로 붙는다).
  if (target && registry.has(target.frontend_name)) navigate(target.frontend_name);
  else if (observedObject(itemId)) store.universe.focusRequest = { id: itemId };
  nextTick(()=>input.value?.focus());
}
function send() {
  if(composing.value || !canSend.value)return;
  if(attachment.value){state.draft=composeQuestion(attachment.value,state.draft.trim());attachment.value=null;}
  else if(contextOn.value && !body.value.id && body.value.name && body.value.name!=="태양계"){
    // 카탈로그에 없는 대상(별·별자리·발사체 모델)은 item_id 대신 맥락 문장으로 붙인다.
    const mode=MODE_LABELS[viewMode.value] || "유니버스",name=body.value.name;
    state.draft=composeQuestion({title:`${mode} · ${name}`,text:`지금 ${mode}에서 ${name}${josa(name,"을","를")} 보고 있습니다.`},state.draft.trim());
  }
  menuOpen.value=false;
  submit(null,{skills:[...pinnedSkills.value]});
}
// 메뉴 밖을 누르면 닫는다
function closeMenuOutside(event){ if(menuOpen.value && !event.target.closest?.(".chat-plus-wrap")) menuOpen.value=false; }
watch(menuOpen,open=>{ if(open) document.addEventListener("pointerdown",closeMenuOutside,true); else document.removeEventListener("pointerdown",closeMenuOutside,true); });
onUnmounted(()=>document.removeEventListener("pointerdown",closeMenuOutside,true));
function toggleContext() { contextOn.value=!contextOn.value; menuOpen.value=false; nextTick(()=>input.value?.focus()); }
// 빈 화면 추천 질문: 지금 보고 있는 천체에 맞춘다
const suggestions=computed(()=>{
  const name=body.value.name;
  if(!name || name==="태양계")return ["태양계에서 가장 큰 행성은 어디야?","지금 밤하늘에서 볼 만한 행성은?","명왕성은 왜 행성에서 빠졌어?"];
  // 카탈로그 밖 대상: 플라네타리움의 별·별자리, 크로니클의 발사체
  if(!body.value.id && viewMode.value==="chronicle")return [`${name}${josa(name,"은","는")} 어떤 발사체야?`,`${name}의 주요 임무를 알려줘`,`${name}${josa(name,"은","는")} 어떻게 개발됐어?`];
  if(!body.value.id)return [`${name}${josa(name,"은","는")} 어떤 대상이야?`,`${name}에서 가장 흥미로운 점은?`,`${name}${josa(name,"을","를")} 밤하늘에서 어떻게 찾아?`];
  return [`${name}${josa(name,"은","는")} 어떤 천체야?`,`${name}에서 가장 흥미로운 점은?`,`${name}${josa(name,"을","를")} 탐사한 미션을 알려줘`];
});
function ask(question) { state.draft=question; nextTick(send); }
// 질문 수정: 그 질문부터 뒤를 걷어내고 고친 질문을 새로 보낸다(첨부는 그대로 유지된 문자열)
function editQuestion(row,question) {
  if(blocked.value || !question.trim() || !rewind(row))return;
  state.draft=question;followBottom.value=true;nextTick(()=>submit());
}
// 되돌리기: 그 질문부터 뒤를 걷어내고, 질문은 입력창에 돌려준다
function rewindTo(row,question) {
  if(!rewind(row))return;
  state.draft=question;nextTick(()=>input.value?.focus());
}
function regenerate(question) {if(blocked.value)return;state.draft=question;followBottom.value=true;nextTick(()=>submit());}
function askAgain(question) {state.draft=question;input.value?.focus();}
function enter(event) {
  event.preventDefault();
  if(event.isComposing || event.keyCode===229 || composing.value)return;
  send();
}
function dateLabel(value) {
  const date=new Date(value);return Number.isNaN(date.getTime())?"":date.toLocaleString("ko-KR",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
}
watch(()=>store.userSettings.focusedBody,()=>{composing.value=false;});
const dockStorageKey = "solarAtlas.atlasDock";
let savedDock;
try { savedDock = JSON.parse(localStorage.getItem(dockStorageKey)); } catch {}
// 처음 들어오면(저장값 없음) 대화창은 접어 둔다.
const dockHidden = ref(savedDock ? savedDock.hidden === true : true);
const listOpen = ref(typeof savedDock?.listOpen === "boolean" ? savedDock.listOpen : !window.matchMedia("(max-width: 860px)").matches);
state.expanded = !dockHidden.value;
// 펼침 요청(다른 화면의 질문, 기록 선택 등)은 숨긴 대화창을 다시 꺼내고, 숨기면 펼침도 끈다.
watch(() => state.expanded, open => { if (open) dockHidden.value = false; });
watch(dockHidden, hidden => { state.expanded = !hidden; if (!hidden) scrollBottom(true); });
watch([atlasOpenRequested, universeNavigationLocked], ([requested, locked]) => {
  if (!requested || locked) return;
  atlasOpenRequested.value = null;
  if (requested.draft) state.draft = requested.draft;
  dockHidden.value = false;
  state.expanded = true;
  scrollBottom(true);
}, { immediate: true, flush: "post" });
watch([dockHidden, () => state.expanded, listOpen], ([hidden, expanded, list]) => {
  try { localStorage.setItem(dockStorageKey, JSON.stringify({ hidden, expanded, listOpen: list })); } catch {}
}, { flush: "sync" });
const emit = defineEmits(["clearance", "panel-open"]);
watch(dockHidden, hidden => emit("panel-open", !hidden), { immediate: true });
const dock = ref();
const handle = ref();
let dockObserver;
function measureClearance() {
  const node = dock.value;
  if (!node) { emit("clearance", 0); return; }
  // transform 애니메이션 중 getBoundingClientRect는 중간값이라, 목표 높이로 clearance를 바로 넣어
  // 하단 타임라인 등이 같은 ease로 bottom만 움직이게 한다.
  if (dockHidden.value) {
    emit("clearance", handle.value?.offsetHeight || 0);
    return;
  }
  // --dock-bottom은 max(...) 식이라 숫자로 읽을 수 없다. 고정 배치 요소의 offsetTop은
  // transform을 무시한 실제 위치라, 화면 아래에서 손잡이 윗변까지의 거리를 바로 얻는다.
  emit("clearance", Math.max(0, window.innerHeight - node.offsetTop));
}
// 다른 화면(Constellation "이 장면 설명해 줘" 등)이 질문을 넣어 바로 보낸다: atlas:ask { question }
function askFromElsewhere(event) {
  const { detail } = event;
  if (!detail?.question) return;
  event.preventDefault(); // 받았다는 답: 보낸 쪽(atlasBridge.askAbout)이 다시 보내기를 멈춘다
  dockHidden.value = false;
  // 하던 대화 뒤에 붙이면 앞 답변이 화면에 남고 다른 주제의 맥락이 섞인다: 새 대화로 묻는다.
  if (active.value) newConversation();
  state.expanded = true;
  followBottom.value = true;
  state.draft = String(detail.question).slice(0, 1000);
  nextTick(() => { if (canSend.value) void submit(); });
}
onMounted(() => {
  window.addEventListener("atlas:ask", askFromElsewhere);
  setTimeout(loadLinkTargets, 2500);
  dockObserver = new ResizeObserver(measureClearance);
  dockObserver.observe(dock.value);
  window.addEventListener("resize", measureClearance);
  measureClearance();
});
onUnmounted(() => {
  window.removeEventListener("atlas:ask", askFromElsewhere);
  dockObserver?.disconnect();
  window.removeEventListener("resize", measureClearance);
});
watch(dockHidden, measureClearance, { flush: "post" });
watch(() => state.expanded, () => nextTick(measureClearance));
</script>
<template>
  <section ref="dock" class="chat-dock" aria-label="아틀라스 대화" @pointerdown.stop @click.stop @wheel.stop>
    <div class="chat-slide" :class="{ 'chat-slide-hidden': dockHidden, 'chat-slide-open': true }">
      <button ref="handle" class="chat-dock-handle" type="button" :aria-expanded="!dockHidden" aria-controls="atlas-chat-stack"
              :aria-label="dockHidden ? '아틀라스 대화창 열기' : '아틀라스 대화창 숨기기'" :class="{ 'chat-handle-arrived': dockHidden && (arrived || currentPending) }"
              @click="dockHidden = !dockHidden">
        <svg viewBox="0 0 16 12" aria-hidden="true"><path :d="dockHidden ? 'M2 10 8 2l6 8Z' : 'M2 2h12L8 10Z'"/></svg>
      </button>
      <div id="atlas-chat-stack" class="chat-stack chat-stack-open" :class="{ 'chat-list-open': listOpen }" :inert="dockHidden">
        <nav class="chat-rail" aria-label="대화 도구">
          <button type="button" class="chat-rail-button" :aria-expanded="listOpen" aria-controls="chat-history"
            :aria-label="listOpen ? '대화 목록 닫기' : '대화 목록 열기'" :title="listOpen ? '대화 목록 닫기' : '대화 목록 열기'" @click="toggleList">
            <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.5" /><path d="M8 4v12" /></svg>
          </button>
          <button type="button" class="chat-rail-button" :disabled="blocked" aria-label="새 대화" title="새 대화" @click="startNew">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-4" /><path d="M14.5 3.5l2 2L10 12H8v-2z" /></svg>
          </button>
          <button type="button" class="chat-rail-button" aria-label="대화 검색" title="대화 검색" @click="openSearch">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5" /><path d="M13 13l3.5 3.5" /></svg>
          </button>
        </nav>
        <aside id="chat-history" v-show="listOpen" class="chat-side" aria-label="대화 목록">
          <label class="chat-search-box">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="5" /><path d="M13 13l3.5 3.5" /></svg>
            <span class="chat-sr-only">대화 검색</span>
            <input ref="searchInput" v-model="search" type="search" placeholder="대화 검색" autocomplete="off" />
          </label>
          <div class="chat-history">
            <p v-if="!entries.length" class="chat-history-empty">아직 저장된 대화가 없어요.</p>
            <p v-else-if="!entryGroups.length" class="chat-history-empty">검색 결과가 없어요.</p>
            <section v-for="group in entryGroups" :key="group.label" class="chat-history-group">
              <p class="chat-history-caption">{{ group.label }}</p>
              <div v-for="entry in group.entries" :key="entry.key" class="chat-history-row"
                :class="{selected:active?.key===entry.key,'menu-open':entryMenu?.key===entry.key}">
                <input v-if="renaming===entry.key" ref="renameInput" v-model="renameText" class="chat-history-rename" maxlength="80"
                  aria-label="대화 이름" @keydown.enter.prevent="finishRename(true)" @keydown.esc.prevent.stop="finishRename(false)" @blur="finishRename(true)">
                <button v-else type="button" class="chat-history-entry"
                  :class="{selected:active?.key===entry.key}" :disabled="state.restoring || state.olderLoading" :title="entryTitle(entry)" @click="selectHistory(entry)">
                  <span>{{ entryTitle(entry) }}</span>
                  <small v-if="entryBody(entry)" class="chat-history-tag">{{ entryBody(entry) }}</small>
                  <i v-if="entry.unread" class="chat-history-arrival" aria-label="답변 도착"></i>
                </button>
                <button v-if="renaming!==entry.key" type="button" class="chat-entry-more" :aria-label="`${entryTitle(entry)} 대화 옵션`"
                  aria-haspopup="menu" :aria-expanded="entryMenu?.key===entry.key" @click.stop="openEntryMenu(entry,$event)">
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="3" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="13" cy="8" r="1.4"/></svg>
                </button>
              </div>
            </section>
          </div>
          <p class="chat-side-foot">이 브라우저에 저장된 대화</p>
          <Teleport to="body">
            <div v-if="entryMenu && menuEntry" class="chat-entry-menu" role="menu" :style="{left:`${entryMenu.x}px`,top:`${entryMenu.y}px`}">
              <button type="button" role="menuitem" @click="menuPin">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 2l4 4-2.2.8-2.6 2.6.3 3.1-1.2 1.2-2.6-2.6L2.5 14.3l-.8-.8 3.2-3.2-2.6-2.6 1.2-1.2 3.1.3 2.6-2.6z"/></svg>
                {{ menuEntry.pinned ? "고정 해제" : "고정" }}
              </button>
              <button type="button" role="menuitem" @click="menuRename">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11 2.5l2.5 2.5L6 12.5 3 13l.5-3z"/></svg>
                이름 변경
              </button>
              <hr>
              <button type="button" role="menuitem" class="danger" :disabled="menuEntry.pending || (active?.key===menuEntry.key && blocked)" @click="menuDelete">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>
                {{ entryMenu.confirm ? "한 번 더 누르면 삭제" : "삭제" }}
              </button>
            </div>
          </Teleport>
        </aside>
        <div class="chat-main" :class="{ 'chat-main-empty': !state.turns.length && !state.restoring }">
          <header class="chat-answer-header">
            <h2 :title="conversationTitle">{{ conversationTitle }}</h2>
            <span v-if="currentPending" class="chat-header-status"><i></i>답변 준비 중</span>
          </header>
          <div v-if="state.restoring" class="chat-notice" role="status">이전 대화를 불러오고 있어요…</div>
          <p v-if="state.historyError" class="chat-notice chat-notice-error" role="alert">{{ state.historyError }}</p>
          <p v-if="state.storageError" class="chat-notice chat-notice-error" role="alert">{{ state.storageError }}</p>
          <article id="atlas-conversation-panel" class="chat-answer" :class="{'chat-flight-active':currentPending}" aria-label="아틀라스 대화">
            <RocketLoading :key="flightTurn?.key || 'idle'" :state="flightTurn?.state" :panel-open="!dockHidden" :message="flightTurn?.progress" />
            <div ref="answerScroll" class="chat-answer-scroll" role="log" aria-label="질문과 답변 기록" aria-live="polite" aria-relevant="additions" @scroll="onScroll">
              <div class="chat-column">
                <button v-if="state.hasOlder" type="button" class="chat-older" :disabled="blocked" @click="older">{{ state.olderLoading ? "불러오는 중…" : "이전 메시지 더 보기" }}</button>
                <div v-if="!state.turns.length && !state.restoring" class="chat-welcome">
                  <AssistantSprite character="atlas" class="chat-welcome-sprite" />
                  <p class="chat-welcome-title">오늘은 어떤 천체가 궁금한가요?</p>
                </div>
                <ChatTurn v-for="(row,index) in state.turns" :key="row.key" :row="row" :last="index===state.turns.length-1"
                  :busy="blocked" :missing="state.missing" :find-mentions="findMentions" :link-info="linkInfo" :observation="row.observation || targetLabels.get(row.itemId) || ''"
                  @navigate="navigate" @select-item="selectItem" @retry="submit" @ask-again="askAgain" @regenerate="regenerate" @edit="editQuestion" @rewind="rewindTo" @typing="scrollBottom()" />
              </div>
            </div>
            <button v-if="unread" type="button" class="chat-new-response" @click="scrollBottom(true)">최근 메시지로 이동 ↓</button>
          </article>
          <form class="chat-search" aria-label="질문 입력" @submit.prevent="send">
            <div class="chat-composer">
              <div v-if="attachment" class="chat-attachment">
                <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.5" /><path d="M3 13l4-4 3 3 2-2 5 5" /></svg>
                <span><strong>{{ attachment.title }}</strong><small>{{ attachment.text }}</small></span>
                <button type="button" aria-label="첨부 빼기" title="첨부 빼기" @click="attachment=null">×</button>
              </div>
              <div class="chat-input-row">
                <div class="chat-plus-wrap">
                  <button type="button" class="chat-plus" :aria-expanded="menuOpen" aria-haspopup="menu" aria-label="맥락과 스킬" title="맥락과 스킬" @click="menuOpen=!menuOpen">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
                  </button>
                  <div v-if="menuOpen" class="chat-plus-menu" role="menu">
                    <button type="button" role="menuitem" @click="toggleContext">
                      <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.2" /><ellipse cx="10" cy="10" rx="7.5" ry="2.8" transform="rotate(-20 10 10)" /></svg>
                      <span>{{ contextOn ? "천체 맥락 빼기" : "천체 맥락 넣기" }}<small>{{ contextOn ? "일반 질문으로 보냅니다" : `${body.name}을(를) 함께 보냅니다` }}</small></span>
                    </button>
                    <p class="chat-plus-heading">스킬 <small>켜 두면 질문마다 씁니다</small></p>
                    <button v-for="skill in SKILL_OPTIONS" :key="skill.id" type="button" role="menuitemcheckbox" :aria-checked="pinnedSkills.includes(skill.id)" @click="toggleSkill(skill.id)">
                      <svg v-if="skill.id==='web_search'" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c2.2 2.1 2.2 11.9 0 14M10 3c-2.2 2.1-2.2 11.9 0 14" /></svg>
                      <svg v-else-if="skill.id==='tonight_sky'" viewBox="0 0 20 20" aria-hidden="true"><path d="M14.5 12.5A6 6 0 0 1 7.5 5.5a6 6 0 1 0 7 7z" /><path d="M14 3v3M12.5 4.5h3" /></svg>
                      <svg v-else-if="skill.id==='space_events'" viewBox="0 0 20 20" aria-hidden="true"><rect x="3.5" y="4.5" width="13" height="12" rx="2" /><path d="M3.5 8.5h13M7 3v3M13 3v3" /></svg>
                      <svg v-else-if="skill.id==='nasa_images'" viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M3.5 14l4-4 3 3 2-2 4 4" /><circle cx="13" cy="7.5" r="1.2" /></svg>
                      <svg v-else viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H16v12H5.5A1.5 1.5 0 0 0 4 16.5zM4 16.5A1.5 1.5 0 0 0 5.5 18H16" /></svg>
                      <span>{{ skill.label }}<small>{{ skill.hint }}</small></span>
                      <svg v-if="pinnedSkills.includes(skill.id)" class="chat-plus-check" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.2 3L15 7" /></svg>
                    </button>
                  </div>
                </div>
                <span v-if="contextOn && body.name" class="chat-body-badge" :title="`지금 보고 있는 ${body.name}을(를) 질문 맥락으로 함께 보내요`">{{ body.name }}<button type="button" :aria-label="`${body.name} 맥락 빼기`" @click="contextOn=false">×</button></span>
                <span v-for="skill in pinnedSkillOptions" :key="skill.id" class="chat-skill-chip" :title="`${skill.label}을(를) 켜 두었어요 · ${skill.hint}`">{{ skill.label }}<button type="button" :aria-label="`${skill.label} 끄기`" @click="toggleSkill(skill.id)">×</button></span>
                <label class="chat-sr-only" for="celestial-question">아틀라스에게 질문하기</label>
                <input id="celestial-question" ref="input" v-model="state.draft" type="text" name="question" maxlength="1600" autocomplete="off"
                  placeholder="아틀라스에게 물어보세요" aria-describedby="chat-input-hint"
                  @compositionstart="composing=true" @compositionend="composing=false" @keydown.enter="enter" @keydown.esc="menuOpen=false" />
                <button class="chat-send" type="submit" :disabled="!canSend || composing" aria-label="질문 보내기" title="질문 보내기">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
              </div>
            </div>
            <div v-if="!state.turns.length && !state.restoring" class="chat-suggestions" aria-label="추천 질문">
              <button v-for="item in suggestions" :key="item" type="button" :disabled="blocked || unresolved" @click="ask(item)">{{ item }}</button>
            </div>
            <p v-if="state.pending && !currentPending" class="chat-input-hint">다른 대화의 답변을 준비하고 있어요. 완료되면 질문을 보낼 수 있어요.</p>
            <p id="chat-input-hint" class="chat-input-hint" :class="{'chat-sr-only':!unresolved && !state.missing}">{{ state.missing ? "새 대화를 시작해주세요." : unresolved ? "이전 질문의 답변 상태를 확인하거나 새 대화를 시작해주세요." : "지금 보고 있는 천체를 질문 맥락으로 함께 보냅니다." }}</p>
          </form>
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.chat-dock {
  --dock-bottom: max(20px, env(safe-area-inset-bottom)); --handle-height: 20px;
  --panel-bg: #0f1014f8; --line: #ffffff12; --muted: #8d949f; --text: #e4e6ea; --accent: #fd7e14; --accent-soft: #ffc38f;
  --dock-side: calc(var(--mode-switch-edge, 32px) + var(--mode-switch-size, 84px) * var(--mode-switch-scale, 1.4) + 10px);
  position: fixed; left: var(--dock-side); right: var(--dock-side); bottom: var(--dock-bottom); z-index: 20;
  display: flex; justify-content: center; pointer-events: none;
}
.chat-dock:has(.chat-slide-open) { --dock-bottom: max(calc(var(--atlas-controls-bottom, 20px) + var(--atlas-control-size, 76px) + 12px), env(safe-area-inset-bottom)); }
@media (min-width: 1760px) {
  .chat-dock:has(.chat-slide-open) { --dock-bottom: max(24px, env(safe-area-inset-bottom)); }
  .chat-slide { max-width: 1320px; }
  .chat-stack { height: min(calc(100dvh - 200px - var(--atlas-dock-reserve, 0px)), 980px); }
}
.chat-dock-overlay { z-index: 96; }
.chat-slide { width: 100%; max-width: 1180px; display: flex; flex-direction: column; align-items: center; transition: transform 340ms cubic-bezier(.25,.1,.25,1); }
.chat-slide-hidden { transform: translateY(calc(100% - var(--handle-height) + var(--dock-bottom))); }
.chat-dock-handle {
  position: relative; display: grid; place-items: center; width: 75px; height: var(--handle-height);
  padding: 0 0 2px; border: 0; background: #555965; color: #dadce5; cursor: pointer;
  pointer-events: auto; clip-path: polygon(18% 0, 82% 0, 100% 100%, 0 100%);
  transition: color 160ms ease, background-color 160ms ease;
}
.chat-dock-handle::before { content: ""; position: absolute; inset: 1px 1px 0; background: #181a20; clip-path: polygon(17% 0, 83% 0, 100% 100%, 0 100%); }
.chat-dock-handle svg { position: relative; width: 13px; height: 10px; fill: currentColor; }
.chat-dock-handle:hover, .chat-dock-handle:focus-visible { color: #fff; background: #e6a96f; }
.chat-handle-arrived { color: #ffc38f; background: #fd7e14; }

.chat-stack { position: relative; width: 100%; height: min(calc(100dvh - 290px - var(--atlas-dock-reserve, 0px)), 860px); min-height: 360px; display: flex; pointer-events: auto; color: var(--text);
  background: var(--panel-bg); border: 1px solid var(--line); border-radius: var(--atlas-radius-l); box-shadow: 0 18px 60px #000a; overflow: hidden; }
.chat-slide-hidden .chat-stack { pointer-events: none; }
:global(.low-fx) .chat-stack { background: #0f1014; }

/* 얇은 레일 */
.chat-rail { flex: 0 0 52px; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 10px 0; border-right: 1px solid var(--line); }
.chat-rail-button { display: grid; place-items: center; width: 36px; height: 36px; border: 0; border-radius: var(--atlas-radius-m); background: transparent; color: #a3a9b8; cursor: pointer; transition: background 150ms, color 150ms; }
.chat-rail-button svg { width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.chat-rail-button:hover:enabled { background: #ffffff0d; color: #fff; }
.chat-rail-button[aria-expanded="true"] { color: #fff; }
.chat-rail-button:disabled { opacity: .35; cursor: default; }

/* 대화 목록 */
.chat-side { flex: 0 0 248px; width: 248px; min-width: 0; overflow: hidden; display: flex; flex-direction: column; gap: 10px; padding: 12px 8px 10px; border-right: 1px solid var(--line); background: #0b0c10; }
.chat-search-box { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: var(--atlas-radius-m); background: #ffffff08; color: var(--muted); }
.chat-search-box:focus-within { box-shadow: inset 0 0 0 1px #fd7e1455; }
.chat-search-box svg { flex-shrink: 0; width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; }
.chat-search-box input { flex: 1; min-width: 0; border: 0; background: none; color: var(--text); font-size: 12.5px; outline: none; }
.chat-search-box input::placeholder { color: #6f7682; }
.chat-history { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #33363f transparent; }
.chat-history-group + .chat-history-group { margin-top: 10px; }
.chat-history-caption { margin: 4px 8px 4px; font-size: 11px; color: #6a717d; }
.chat-history-row { position: relative; display: flex; align-items: center; border-radius: var(--atlas-radius-m); }
.chat-history-row:hover, .chat-history-row.menu-open { background: #ffffff08; }
.chat-history-row.selected { background: #ffffff10; }
.chat-history-row .chat-history-entry:hover, .chat-history-row .chat-history-entry.selected { background: transparent; }
.chat-history-row:is(:hover, :focus-within, .menu-open) .chat-history-entry { padding-right: 34px; }
.chat-entry-more { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); display: none; place-items: center; width: 26px; height: 26px; border: 0; border-radius: var(--atlas-radius-s); background: transparent; color: #9aa1ad; cursor: pointer; fill: currentColor; }
.chat-history-row:is(:hover, :focus-within, .menu-open) .chat-entry-more { display: grid; }
.chat-entry-more:hover, .chat-history-row.menu-open .chat-entry-more { background: #ffffff12; color: #fff; }
.chat-history-rename { width: 100%; margin: 2px; padding: 6px 8px; border: 1px solid var(--accent); border-radius: var(--atlas-radius-s); background: #0c0f15; color: #fff; font: inherit; font-size: 12.5px; outline: none; }
.chat-history-entry { display: flex; align-items: center; gap: 6px; width: 100%; padding: 8px 9px; border: 0; border-radius: var(--atlas-radius-m); background: transparent; color: #b9bec8; font-size: 12.5px; text-align: left; cursor: pointer; }
.chat-history-entry > span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chat-history-tag { flex-shrink: 0; max-width: 64px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 6px; border-radius: 999px; background: #ffffff0a; color: #8d949f; font-size: 10px; }
.chat-history-entry:hover { background: #ffffff08; color: var(--text); }
.chat-history-entry.selected { background: #ffffff10; color: #fff; }
.chat-history-entry:disabled { opacity: .5; cursor: default; }
.chat-history-arrival { flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; background: var(--accent); }
.chat-history-empty { margin: 10px 8px; font-size: 12px; color: #6f7682; }
.chat-side-foot { font-size: 10.5px; color: #4f5560; padding: 0 8px; }

/* 대화 */
.chat-main { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; }
.chat-answer-header { flex-shrink: 0; display: flex; align-items: center; gap: 10px; height: 48px; padding: 0 20px; }
.chat-answer-header h2 { min-width: 0; font-size: 13.5px; font-weight: 500; color: #d7d9e2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chat-header-status { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; padding: 3px 9px; border-radius: 999px; background: #fd7e1414; color: var(--accent-soft); font-size: 11px; }
.chat-header-status i { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); animation: atlas-pulse 1.2s ease-in-out infinite; }
.chat-answer { position: relative; isolation: isolate; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.chat-answer-scroll, .chat-notice, .chat-new-response { position: relative; z-index: 1; }
.chat-answer-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 28px 20px; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #33363f transparent; }
.chat-flight-active .chat-answer-scroll, .chat-answer:has(.atlas-flight-layer) .chat-answer-scroll { padding-bottom: 84px; }
.chat-column { max-width: 780px; margin: 0 auto; }
.chat-notice { padding: 8px 20px; font-size: 12px; color: #aeb5c1; }
.chat-notice-error { color: #eac1ac; }
.chat-older { display: block; margin: 0 auto 22px; border: 1px solid var(--line); border-radius: 999px; padding: 6px 14px; background: transparent; color: #aeb4c2; font-size: 11.5px; cursor: pointer; }
.chat-new-response { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); border: 1px solid #fd7e1444; border-radius: 999px; padding: 6px 14px; background: #1d1f26; color: var(--accent-soft); font-size: 11.5px; box-shadow: 0 6px 20px #0008; cursor: pointer; }

/* 빈 화면: 인사말과 입력창을 세로 가운데에 모은다 */
.chat-welcome { display: grid; justify-items: center; gap: 14px; text-align: center; }
.chat-welcome-sprite { --asteria-sprite-width: 96px; filter: drop-shadow(0 0 20px #fd7e1433) drop-shadow(0 6px 14px #0008); }
.chat-welcome-title { font-size: 22px; font-weight: 500; color: #f0f1f4; letter-spacing: -.01em; }
.chat-main-empty .chat-answer { flex: 0 0 auto; margin-top: auto; }
.chat-main-empty .chat-answer-scroll { overflow: visible; padding-bottom: 22px; }
.chat-main-empty .chat-search { margin-bottom: auto; padding-bottom: 48px; }
.chat-main-empty .chat-answer-header h2 { color: transparent; }

/* 입력 */
.chat-search { flex-shrink: 0; padding: 8px 28px 18px; }
.chat-composer { position: relative; max-width: 780px; margin: 0 auto; border-radius: 22px; background: #1d1f25; box-shadow: inset 0 0 0 1px #ffffff12; transition: box-shadow 150ms; }
.chat-composer:focus-within { box-shadow: inset 0 0 0 1px #fd7e1466; }
.chat-input-row { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 6px; }
.chat-attachment { display: flex; align-items: center; gap: 10px; margin: 8px 8px 0; padding: 8px 10px; border-radius: var(--atlas-radius-l); background: #ffffff08; }
.chat-attachment > svg { flex-shrink: 0; width: 18px; height: 18px; fill: none; stroke: var(--accent-soft); stroke-width: 1.4; stroke-linejoin: round; }
.chat-attachment span { flex: 1; min-width: 0; display: grid; }
.chat-attachment strong { font-size: 12px; font-weight: 500; color: #e4e6ea; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chat-attachment small { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chat-attachment button, .chat-body-badge button { flex-shrink: 0; border: 0; background: none; color: inherit; opacity: .6; cursor: pointer; font-size: 14px; line-height: 1; padding: 0 2px; }
.chat-attachment button:hover, .chat-body-badge button:hover { opacity: 1; }
.chat-plus-wrap { position: relative; flex-shrink: 0; }
.chat-plus { display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: transparent; color: #c1c6cf; cursor: pointer; transition: background 150ms; }
.chat-plus svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; }
.chat-plus:hover, .chat-plus[aria-expanded="true"] { background: #ffffff10; color: #fff; }
/* + 메뉴: ChatGPT처럼 입력창 너비로 펼친다. 대화 중에는 위로, 첫 화면(입력창이 가운데)에서는 아래로 연다. */
.chat-plus-wrap { position: static; }
.chat-plus-menu { position: absolute; z-index: 20; left: 0; right: 0; bottom: calc(100% + 8px); max-height: min(420px, 60vh); overflow-y: auto; padding: 6px; border-radius: var(--atlas-radius-l); background: #26272c; box-shadow: 0 0 0 1px #ffffff12, 0 18px 48px #000c; }
.chat-main-empty .chat-plus-menu { bottom: auto; top: calc(100% + 8px); }
.chat-plus-menu button { display: flex; align-items: center; gap: 12px; width: 100%; padding: 10px 12px; border: 0; border-radius: var(--atlas-radius-m); background: transparent; color: #eceef1; font-size: 14px; text-align: left; cursor: pointer; }
.chat-plus-menu button:hover, .chat-plus-menu button:focus-visible { background: #ffffff10; outline: none; }
.chat-plus-menu svg { flex-shrink: 0; width: 18px; height: 18px; fill: none; stroke: #c9cdd4; stroke-width: 1.4; stroke-linejoin: round; stroke-linecap: round; }
.chat-plus-menu span { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
.chat-plus-menu small { font-size: 13px; color: #8d939e; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chat-plus-heading { margin: 8px 12px 4px; font-size: 12.5px; font-weight: 400; color: #7f8590; }
.chat-plus-heading small { display: none; }
.chat-plus-menu .chat-plus-check { margin-left: auto; stroke: var(--accent-soft); stroke-width: 1.8; fill: none; }
.chat-skill-chip { flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; font-size: 12px; font-weight: 500; color: #9fc3ff; background: #4d8dff17; padding: 5px 11px; border-radius: 999px; }
.chat-skill-chip button { border: 0; background: none; color: inherit; opacity: .6; cursor: pointer; font-size: 14px; line-height: 1; padding: 0 2px; }
.chat-skill-chip button:hover { opacity: 1; }
.chat-suggestions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; max-width: 720px; margin: 14px auto 0; }
.chat-suggestions button { padding: 7px 13px; border: 1px solid #ffffff14; border-radius: 999px; background: transparent; color: #b9bec8; font-size: 12.5px; cursor: pointer; transition: border-color 150ms, color 150ms; }
.chat-suggestions button:hover:enabled { border-color: #fd7e1455; color: #ffc38f; }
.chat-suggestions button:disabled { opacity: .4; cursor: default; }
.chat-body-badge { flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px; max-width: 30%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 500; color: var(--accent-soft); background: #fd7e1414; padding: 5px 11px; border-radius: 999px; }
.chat-input-row input { flex: 1; min-width: 0; width: 100%; border: 0; background: none; padding: 9px 4px; color: #f4f4f5; font-size: 14.5px; outline: none; }
.chat-input-row input::placeholder { color: #7d8390; }
.chat-send { flex-shrink: 0; width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 50%; background: var(--accent); color: #1a1008; cursor: pointer; transition: background 150ms; }
.chat-send svg { width: 18px; height: 18px; }
.chat-send:hover:enabled { background: #ff9c4b; }
.chat-send:disabled { background: #ffffff12; color: #6b707c; cursor: default; }
.chat-input-hint { max-width: 720px; margin: 0 auto; font-size: 11px; color: #b2a591; padding: 7px 12px 0; }
.chat-rail-button:focus-visible, .chat-history-entry:focus-visible, .chat-send:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.chat-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@keyframes atlas-pulse { 50% { opacity: .35; } }

/* 좁은 화면: 목록은 레일 오른쪽에서 대화 위를 덮는 서랍이 된다 */
@media (max-width: 860px) {
  .chat-side { position: absolute; z-index: 5; top: 0; bottom: 0; left: 52px; width: min(260px, calc(100% - 64px)); box-shadow: 12px 0 40px #000a; }
}
@media (max-width: 700px) {
  .chat-dock { left: 12px; right: 12px; --dock-bottom: max(12px, env(safe-area-inset-bottom)); }
  /* 모바일은 펼치면 아래 HUD까지 덮는 전면 시트로 쓴다 */
  .chat-dock:has(.chat-slide-open) { --dock-bottom: max(12px, env(safe-area-inset-bottom)); z-index: 320; }
  .chat-stack { height: min(calc(100dvh - 150px), 680px); min-height: 320px; }
  .chat-rail { flex-basis: 44px; }
  .chat-side { left: 44px; }
  .chat-answer-scroll { padding: 6px 14px 14px; }
  .chat-search { padding: 6px 12px 12px; }
  .chat-input-row input { font-size: 16px; }
  .chat-body-badge { font-size: 11px; padding: 4px 8px; }
}
@media (prefers-reduced-motion: reduce) { .chat-slide, .chat-dock-handle { transition: none; } .chat-header-status i { animation: none; } }
/* 대화 옵션 메뉴: 목록 스크롤에 잘리지 않게 body로 옮겨 띄운다 */
:global(.chat-entry-menu) { position: fixed; z-index: 2000; min-width: 168px; padding: 5px; border: 1px solid #ffffff14; border-radius: var(--atlas-radius-m); background: #24262c; box-shadow: 0 12px 32px #0008; }
:global(.chat-entry-menu button) { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-radius: var(--atlas-radius-m); background: transparent; color: #e3e6ec; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
:global(.chat-entry-menu button:hover:not(:disabled)) { background: #ffffff10; }
:global(.chat-entry-menu button:disabled) { opacity: .45; cursor: default; }
:global(.chat-entry-menu button.danger) { color: #ff7b7b; }
:global(.chat-entry-menu svg) { width: 15px; height: 15px; flex-shrink: 0; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linejoin: round; stroke-linecap: round; }
:global(.chat-entry-menu hr) { margin: 4px 6px; border: 0; border-top: 1px solid #ffffff12; }
</style>

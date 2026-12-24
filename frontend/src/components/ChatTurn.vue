<script setup>
import AssistantSprite from "./AsteriaSprite.vue";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { composeQuestion, parseQuestion } from "../api/chatAttachment";
const props=defineProps({row:{type:Object,required:true},last:Boolean,busy:Boolean,missing:Boolean,
  findMentions:{type:Function,required:true},linkInfo:{type:Function,default:item=>({cross:false,title:`${item.label} 보기`})},observation:{type:String,default:""}});
const emit=defineEmits(["navigate","retry","ask-again","select-item","regenerate","edit","rewind","typing"]);
function travelLabel(label) {
  const code=label.charCodeAt(label.length-1)-0xac00;
  const final=code>=0 && code<=11171 ? code%28 : 0;
  return `${label}${final && final!==8 ? "으로" : "로"} 이동 ↗`;
}
const sourcesOpen = ref(false), bodiesOpen = ref(false), copied = ref(false);
const evidenceElements = new Map();
function registerEvidence(number, element) {
  if (element) evidenceElements.set(number, element);
  else evidenceElements.delete(number);
}
async function showEvidence(number) {
  if (!props.row.answer?.documents?.length) return;
  sourcesOpen.value = true;
  await nextTick();
  const element = evidenceElements.get(number);
  element?.focus({ preventScroll: true });
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  element?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
}
const parsed=computed(()=>parseQuestion(props.row.question));
const attachmentOpen=ref(false);
// 질문 복사·수정·되돌리기
const editing=ref(false),editDraft=ref(""),questionCopied=ref(false),editBox=ref(null);
async function copyQuestion(){
  try{await navigator.clipboard.writeText(parsed.value.question);questionCopied.value=true;setTimeout(()=>{questionCopied.value=false;},1600);}catch{}
}
function startEdit(){editDraft.value=parsed.value.question;editing.value=true;nextTick(()=>{editBox.value?.focus();editBox.value?.select();});}
function saveEdit(){
  const text=editDraft.value.trim();if(!text)return;
  editing.value=false;
  if(text!==parsed.value.question.trim())emit("edit",props.row,composeQuestion(parsed.value.attachment,text));
}
function rewindHere(){emit("rewind",props.row,parsed.value.question);}
// 답변 시각과 걸린 시간
const clock=new Intl.DateTimeFormat("ko-KR",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
// 처리 과정 토글(ChatGPT의 "생각" 토글처럼): 진행 중에는 지금 단계, 끝나면 "N초 동안 처리함"
const processOpen=ref(false);
const processSeconds=computed(()=>{
  const seconds=Math.round((new Date(props.row.finishedAt || "")-new Date(props.row.createdAt || ""))/1000);
  return Number.isFinite(seconds) && seconds>0 && seconds<3600 ? seconds : 0;
});
const processSteps=computed(()=>props.row.state==="pending"
  ? [...(props.row.statuses || []).map((status,index,all)=>({key:status.stage,label:status.message,live:index===all.length-1})),
     ...(props.row.interims || []).map((interim,index)=>({key:`interim-${index}`,label:interim.message,note:true}))]
  : (props.row.answer?.steps || []).map((step,index)=>({key:`${step.stage}-${index}`,label:step.label,detail:step.detail,at:step.at})));
const processSkills=computed(()=>props.row.answer?.skillsUsed || []);
const processVisible=computed(()=>props.row.state==="pending" || processSteps.value.length>0);
const processTitle=computed(()=>{
  if(props.row.state==="pending")return props.row.progress || "질문을 살펴보고 있어요…";
  const took=processSeconds.value, time=took ? (took<60?`${took}초`:`${Math.floor(took/60)}분 ${took%60}초`) : "";
  return time ? `${time} 동안 처리함` : "처리 과정";
});
const answerTime=computed(()=>{
  const end=new Date(props.row.finishedAt || ""),start=new Date(props.row.createdAt || "");
  if(Number.isNaN(end.getTime()))return "";
  const seconds=Math.round((end-start)/1000);
  const took=!processVisible.value && Number.isFinite(seconds) && seconds>0 && seconds<3600 ? ` · ${seconds<60?`${seconds}초`:`${Math.floor(seconds/60)}분 ${seconds%60}초`} 걸림` : "";
  return clock.format(end)+took;
});
const questionBodies=computed(()=>props.findMentions(props.row.question));
// 이동 칩은 답변 아래 한 줄에만 둔다: 답변에서 언급한 천체 먼저, 질문에만 나온 천체는 뒤에 붙인다(중복 제거).
const answerBodies=computed(()=>{
  const seen=new Set(),list=[];
  for(const body of [...props.findMentions(props.row.answer?.answer),...questionBodies.value])
    if(!seen.has(body.name)){seen.add(body.name);list.push(body);}
  return list;
});
// 빈 줄로 나뉜 문단은 빈 줄 대신 짧은 간격으로 이어 보여 준다.
const paragraphs=text=>String(text??"").split(/\n[ \t]*\n+/);
// 답변 본문을 문단 → (글자 | 천체 링크) 조각으로 나눈다. 천체마다 답변 전체에서 첫 언급만 링크가 된다.
// 방금 도착한 답변만 한 글자씩 흘려 보여 준다(저장된 답변을 불러올 때는 바로 보인다).
// 검증이 끝난 완성 답변을 화면에서만 나눠 보여 주는 것이라, 인용·링크·버튼은 다 쓴 뒤에 나타난다.
const typed=ref(Infinity);
let typingTimer=0;
function stopTyping(){cancelAnimationFrame(typingTimer);typingTimer=0;typed.value=Infinity;}
function startTyping(total){
  if(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !total)return;
  typed.value=0;
  const perFrame=Math.max(1,Math.ceil(total/150)); // 길어도 약 2.5초 안에 끝난다
  const step=()=>{
    typed.value+=perFrame;emit("typing");
    if(typed.value>=total)stopTyping();else typingTimer=requestAnimationFrame(step);
  };
  typingTimer=requestAnimationFrame(step);
}
const typing=computed(()=>typed.value!==Infinity);
watch(()=>props.row.state,(state,before)=>{
  if(before==="pending" && state==="completed" && props.row.answer)nextTick(()=>startTyping(answerLength.value));
});
onBeforeUnmount(()=>cancelAnimationFrame(typingTimer));
const answerLength=computed(()=>answerBlocks.value.reduce((sum,block)=>sum+block.paragraphs.flat().reduce((n,seg)=>n+seg.text.length,0),0));
const shownBlocks=computed(()=>{
  if(!typing.value)return answerBlocks.value;
  let budget=typed.value;const out=[];
  for(const block of answerBlocks.value){
    if(budget<=0)break;
    const paragraphs=[];
    for(const segments of block.paragraphs){
      if(budget<=0)break;
      const kept=[];
      for(const segment of segments){
        if(budget<=0)break;
        const text=segment.text.slice(0,budget);budget-=segment.text.length;
        kept.push({text});
      }
      paragraphs.push(kept);
    }
    out.push({section:block.section,paragraphs,citations:budget>0 ? block.citations : []});
  }
  return out;
});
const answerBlocks=computed(()=>{
  const answer=props.row.answer;if(!answer)return [];
  const linked=new Set(),parts=answer.parts || [{text:answer.answer,citations:[]}];
  // 이름이 겹치는 천체(아틀라스 등)는 질문과 답변 전체를 보고 링크 여부를 정한다
  const context=`${props.row.question || ""}\n${parts.map(part=>part.text).join("")}`;
  return parts.map(part=>({section:part.section,citations:part.citations || [],
    paragraphs:paragraphs(part.text).map(piece=>props.findMentions.segments?props.findMentions.segments(piece,linked,context):[{text:piece}])}));
});
// 같은 소제목끼리 묶는다. 소제목이 없는 조각(문장 사이 공백, 맺음말)은 앞 묶음에 붙는다.
const answerGroups=computed(()=>{
  const groups=[];
  for(const block of shownBlocks.value){
    const current=groups.at(-1);
    if(!current || (block.section && block.section!==current.section))groups.push({section:block.section,blocks:[block]});
    else current.blocks.push(block);
  }
  return groups;
});
const facts=computed(()=>props.row.answer?.facts || []);
const answerText=computed(()=>props.row.answer?.answer || (props.row.answer?.parts || []).map(part=>part.text).join(""));
async function copyAnswer(){
  try{await navigator.clipboard.writeText(answerText.value);copied.value=true;setTimeout(()=>{copied.value=false;},1600);}catch{}
}
</script>
<template>
  <article class="chat-turn">
    <div class="chat-message chat-message-user-wrap" :class="{ editing }">
      <button v-if="parsed.attachment" type="button" class="chat-question-attachment" :aria-expanded="attachmentOpen" @click="attachmentOpen=!attachmentOpen">
        <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2.5" /><path d="M3 13l4-4 3 3 2-2 5 5" /></svg>
        <span><strong>{{ parsed.attachment.title }}</strong><small :class="{ open: attachmentOpen }">{{ parsed.attachment.text }}</small></span>
      </button>
      <form v-if="editing" class="chat-edit" @submit.prevent="saveEdit">
        <textarea ref="editBox" v-model="editDraft" rows="3" maxlength="1600" aria-label="질문 수정" @keydown.enter.exact.prevent="saveEdit" @keydown.esc="editing=false"></textarea>
        <div><button type="button" @click="editing=false">취소</button><button type="submit" class="primary" :disabled="!editDraft.trim()">보내기</button></div>
      </form>
      <div v-else class="chat-message chat-message-user">
        <div class="chat-sr-only">나</div>
        <p class="chat-message-text">{{ parsed.question }}</p>
      </div>
      <div v-if="!editing" class="chat-actions-row chat-user-actions">
        <button type="button" class="chat-action" :aria-label="questionCopied ? '복사됨' : '질문 복사'" :title="questionCopied ? '복사됨' : '질문 복사'" @click="copyQuestion">
          <svg v-if="!questionCopied" viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="10" rx="2" /><path d="M13 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1" /></svg>
          <svg v-else viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg>
        </button>
        <button v-if="!missing" type="button" class="chat-action" :disabled="busy" aria-label="질문 수정" title="질문 수정 (이 질문부터 다시 보냅니다)" @click="startEdit">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.5 3.5l3 3L8 15H5v-3z" /></svg>
        </button>
        <button v-if="!missing" type="button" class="chat-action" :disabled="busy" aria-label="여기로 되돌리기" title="여기로 되돌리기 (이 질문부터 지우고 입력창으로 돌려놓습니다)" @click="rewindHere">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5L3.5 8.5 7 12" /><path d="M4 8.5h7a5 5 0 0 1 0 10H8" /></svg>
        </button>
      </div>
    </div>
    <div class="chat-message chat-message-assistant">
      <div v-if="last" class="atlas-speaker" :class="{ thinking: row.state==='pending' }">
        <span class="atlas-avatar"><AssistantSprite character="atlas" :motion="row.state === 'pending' ? 'thinking' :
          row.state === 'completed' ? (row.answer?.clarification ? 'question' : 'reply') : 'idle'" /></span>
      </div>
      <p class="chat-sr-only">아틀라스</p>
      <div v-if="processVisible" class="chat-process" :class="{ pending: row.state==='pending', open: processOpen }">
        <button type="button" class="chat-process-toggle" :aria-expanded="processOpen" @click="processOpen=!processOpen">
          <span class="chat-process-title">{{ processTitle }}</span>
          <span v-for="skill in processSkills" :key="skill.id" class="chat-process-skill" :title="skill.how==='pinned' ? '켜 둔 스킬' : '아틀라스가 고른 스킬'">{{ skill.label }}</span>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5l5 5-5 5" /></svg>
        </button>
        <ol v-if="processOpen" class="chat-process-steps">
          <li v-for="step in processSteps" :key="step.key" :class="{ live: step.live, note: step.note }">
            <span class="chat-process-dot" aria-hidden="true"></span>
            <span class="chat-process-label">{{ step.label }}<small v-if="step.detail">{{ step.detail }}</small></span>
            <time v-if="step.at!=null">{{ step.at }}초</time>
          </li>
          <li v-if="!processSteps.length" class="live"><span class="chat-process-dot" aria-hidden="true"></span><span class="chat-process-label">질문을 접수했어요</span></li>
        </ol>
      </div>
      <div v-if="row.state==='completed' && row.answer" class="chat-final-answer" :class="{ typing }">
        <div class="chat-message-text chat-answer-body">
          <template v-for="(group,groupIndex) in answerGroups" :key="groupIndex">
            <h4 v-if="group.section && (answerGroups.length>1 || facts.length)" class="chat-answer-heading">{{ group.section }}</h4>
            <p class="chat-answer-para"><template v-for="(block,blockIndex) in group.blocks" :key="blockIndex"><template v-for="(segments,pieceIndex) in block.paragraphs" :key="pieceIndex"><span v-if="pieceIndex" class="chat-para-gap" aria-hidden="true"></span><template v-for="(segment,segmentIndex) in segments" :key="segmentIndex"><button v-if="segment.body" type="button" class="chat-body-link" :class="{ cross: linkInfo(segment.body).cross }" :title="linkInfo(segment.body).title" @click="$emit('navigate',segment.body)">{{ segment.text }}</button><template v-else>{{ segment.text }}</template></template></template><button v-for="citation in block.citations" :key="citation.evidenceId" type="button" class="chat-citation" :aria-label="`근거 ${citation.number} 보기`" @click.stop="showEvidence(citation.number)">[{{ citation.number }}]</button></template></p>
            <dl v-if="groupIndex===0 && facts.length && !typing" class="chat-facts" aria-label="주요 특성">
              <div v-for="fact in facts" :key="fact.label"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}<button v-for="citation in fact.citations" :key="citation.evidenceId" type="button" class="chat-citation" :aria-label="`근거 ${citation.number} 보기`" @click.stop="showEvidence(citation.number)">[{{ citation.number }}]</button></dd></div>
            </dl>
          </template>
        </div>
        <div v-if="row.answer.images?.length && !typing" class="chat-images" aria-label="NASA 이미지">
          <a v-for="image in row.answer.images" :key="image.url" :href="image.url" target="_blank" rel="noopener noreferrer" class="chat-image" :title="`${image.title} · ${image.credit} · NASA 이미지 라이브러리에서 보기`">
            <img :src="image.thumb" :alt="image.title" loading="lazy" referrerpolicy="no-referrer" />
            <span>{{ image.title }}<small>{{ image.date }} · {{ image.credit }}</small></span>
          </a>
        </div>
        <div v-if="row.answer.cards?.length" class="chat-discovery-cards" aria-label="조건에 맞는 천체">
          <article v-for="card in row.answer.cards" :key="card.itemId" class="chat-discovery-card" @click.stop="$emit('select-item',card.itemId)">
            <button type="button" class="chat-discovery-select" :aria-label="`${card.name}(으)로 이동`" @click.stop="$emit('select-item',card.itemId)">
              <strong>{{ card.name }}</strong><span>보러 가기 ↗</span>
            </button>
            <p>{{ card.reason }}<button v-for="citation in card.citations" :key="citation.evidenceId" type="button" class="chat-citation" :aria-label="`근거 ${citation.number} 보기`" @click.stop="showEvidence(citation.number)">[{{ citation.number }}]</button></p>
          </article>
        </div>
        <p v-for="(warning,index) in row.answer.warnings" :key="index" class="chat-warning">{{ warning }}</p>
        <p v-if="row.answer.noSources" class="chat-warning">이 답변에 연결된 출처는 없어요.</p>
        <div class="chat-actions-row" :class="{ 'is-last': last }">
          <button type="button" class="chat-action" :aria-label="copied ? '복사됨' : '답변 복사'" :title="copied ? '복사됨' : '답변 복사'" @click="copyAnswer">
            <svg v-if="!copied" viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="10" rx="2" /><path d="M13 7V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1" /></svg>
            <svg v-else viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg>
          </button>
          <button v-if="last && !missing" type="button" class="chat-action" :disabled="busy" aria-label="다시 생성" title="다시 생성" @click="$emit('regenerate',row.question)">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M15.5 8A6 6 0 1 0 16 12" /><path d="M16 4v4h-4" /></svg>
          </button>
          <button v-if="row.answer.documents.length" type="button" class="chat-action chat-action-text" :aria-expanded="sourcesOpen" @click="sourcesOpen=!sourcesOpen">
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3h7l3 3v11H5z M8 9h5 M8 12h5" /></svg>출처 {{ row.answer.documents.length }}
          </button>
          <button v-if="answerBodies.length" type="button" class="chat-action chat-action-text" :aria-expanded="bodiesOpen" @click="bodiesOpen=!bodiesOpen">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.2" /><ellipse cx="10" cy="10" rx="7.5" ry="2.8" transform="rotate(-20 10 10)" /></svg>언급된 천체 {{ answerBodies.length }}
          </button>
          <time v-if="answerTime" class="chat-answer-time" :datetime="row.finishedAt">{{ answerTime }}</time>
        </div>
        <div v-if="bodiesOpen" class="chat-body-links" aria-label="질문과 답변에서 언급한 천체">
          <button v-for="item in answerBodies" :key="item.name" type="button" :title="linkInfo(item).title" @click="$emit('navigate',item)">{{ travelLabel(item.label) }}</button>
        </div>
        <div v-show="sourcesOpen" class="chat-sources">
          <p class="chat-sources-title">출처 {{ row.answer.documents.length }}개 · 인용 근거 {{ row.answer.evidenceCount }}개</p>
          <div v-for="document in row.answer.documents" :key="document.key" class="chat-source-excerpt">
            <strong v-if="document.calculation" class="chat-source-calc">{{ document.title }}</strong>
            <a v-else :href="document.url" target="_blank" rel="noopener noreferrer">{{ document.title }} ↗</a>
            <p v-if="document.sections.length">{{ document.sections.join(", ") }}</p>
            <p v-if="document.translated">영문 위키백과 · 한국어 기계 번역 근거</p>
            <template v-if="document.evidence?.length">
              <div v-for="evidence in document.evidence" :key="evidence.number" :ref="element => registerEvidence(evidence.number,element)" tabindex="-1" class="chat-numbered-evidence" :aria-label="`근거 ${evidence.number}`">
                <p><strong>[{{ evidence.number }}]</strong> {{ evidence.section }}<span v-if="evidence.kind==='metadata'"> · 천체 메타데이터</span></p>
                <blockquote v-if="evidence.quote">{{ evidence.quote }}</blockquote>
              </div>
            </template>
            <template v-else><blockquote v-for="quote in document.quotes" :key="quote">{{ quote }}</blockquote></template>
            <details v-if="document.originalPassages.length">
              <summary>대응 영어 원문 문단 보기</summary>
              <blockquote v-for="original in document.originalPassages" :key="original">{{ original }}</blockquote>
            </details>
          </div>
        </div>
      </div>
      <div v-else-if="row.state!=='pending'" class="chat-error">
        <p>{{ row.error || "답변을 완료하지 못했어요." }}</p>
        <button v-if="last && !missing" type="button" :disabled="busy" @click="$emit('retry',row)">{{ row.retrySame ? "답변 상태 확인" : "다시 시도" }}</button>
        <button v-else-if="!missing" type="button" :disabled="busy" @click="$emit('ask-again',row.question)">입력창에서 다시 질문</button>
      </div>
    </div>
  </article>
</template>
<style scoped>
.chat-turn { display:grid;gap:18px;margin:0 0 34px; }
.chat-turn:last-child { margin-bottom:0; }
.chat-message { max-width:94%;min-width:0; }
.chat-message-user-wrap { justify-self:end;max-width:82%;width:fit-content;display:grid;justify-items:end;gap:6px; }
.chat-question-attachment { display:flex;align-items:flex-start;gap:9px;max-width:100%;padding:8px 12px 8px 10px;border:1px solid #ffffff14;border-radius:var(--atlas-radius-l);background:transparent;color:inherit;text-align:left;cursor:pointer; }
.chat-question-attachment:hover { border-color:#ffffff30; }
.chat-question-attachment svg { flex-shrink:0;width:17px;height:17px;margin-top:1px;fill:none;stroke:#ffc38f;stroke-width:1.4;stroke-linejoin:round; }
.chat-question-attachment span { display:grid;min-width:0; }
.chat-question-attachment strong { font-size:12px;font-weight:500;color:#e4e6ea; }
.chat-question-attachment small { font-size:11.5px;line-height:1.6;color:#8d949f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }
.chat-question-attachment small.open { white-space:normal; }
.chat-message-user { max-width:100%;background:#262932;border-radius:16px 16px 4px 16px;padding:11px 15px;color:#eceef2; }
.chat-message-user .chat-message-text { font-size:14px;line-height:1.7; }
.chat-message-user .chat-body-links { justify-content:flex-end; }
.chat-message-assistant { justify-self:stretch;max-width:100%;padding:0; }
.chat-message-label { display:flex;flex-wrap:wrap;gap:7px;font-size:11px;color:#d3b99d;margin-bottom:7px; }
.chat-message-label span { color:#8c919f;font-size:10px; }
.chat-message-assistant .chat-message-label { color:#c1c6cf;font-size:12px;font-weight:600;margin-bottom:10px; }
.chat-message-text { font-size:14.5px;line-height:1.9;color:#dfe2e8;white-space:pre-wrap;overflow-wrap:anywhere; }
.chat-discovery-cards { display:grid;grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr));gap:9px;margin-top:14px; }
.chat-discovery-card { border:1px solid #ffffff14;border-radius:var(--atlas-radius-m);background:#ffffff05;padding:12px 13px;min-width:0;cursor:pointer;transition:border-color 150ms; }
.chat-discovery-card:hover { border-color:#fd7e1455; }
.chat-discovery-select { width:100%;display:flex;justify-content:space-between;align-items:center;gap:12px;border:0;background:transparent;color:#ffc38f;text-align:left;padding:0;cursor:pointer; }
.chat-discovery-select strong { font-size:13px;font-weight:500; }
.chat-discovery-select span { font-size:10px;color:#a8a9b3; }
.chat-discovery-select:hover span { color:#ffc38f; }
.chat-discovery-select:focus-visible { outline:2px solid #fd7e14;outline-offset:4px;border-radius:3px; }
.chat-discovery-card>p { font-size:12px;line-height:1.7;color:#c3c6d1;margin-top:7px;overflow-wrap:anywhere; }
/* 인용 번호: 본문 흐름을 덜 끊도록 작은 알약 모양으로 살짝 올린다 */
.chat-citation { display:inline-block;min-width:1.5em;padding:0 4px;margin-left:3px;border:0;border-radius:var(--atlas-radius-s);background:#fd7e1414;color:#ffb47a;font:inherit;font-size:10.5px;line-height:1.55;font-variant-numeric:tabular-nums;vertical-align:.25em;cursor:pointer;transition:background 150ms; }
.chat-citation + .chat-citation { margin-left:2px; }
.chat-citation:hover { background:#fd7e1433;color:#ffd2ad; }
.chat-citation:focus-visible,.chat-numbered-evidence:focus { outline:2px solid #fd7e14;outline-offset:3px; }
.chat-numbered-evidence { margin-top:10px;border-radius:var(--atlas-radius-s);scroll-margin:12px; }
.chat-numbered-evidence strong { color:#ffc38f; }
.chat-process { margin:2px 0 12px; }
.chat-images { display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:14px 0 4px; }
.chat-image { display:grid;overflow:hidden;border-radius:var(--atlas-radius-m);background:#ffffff08;color:#d9dce1;text-decoration:none;transition:background 150ms; }
.chat-image:hover { background:#ffffff12; }
.chat-image img { width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:#0b0c0f; }
.chat-image span { display:grid;gap:2px;padding:7px 9px 8px;font-size:11.5px;line-height:1.35;overflow:hidden; }
.chat-image small { color:#7b828e;font-size:10.5px; }
.chat-source-calc { display:block;font-size:12.5px;color:#9fc3ff; }
.chat-process-toggle { display:inline-flex;align-items:center;gap:7px;max-width:100%;padding:3px 0;border:0;background:none;color:#8c93a0;font:inherit;font-size:13px;cursor:pointer;text-align:left; }
.chat-process-toggle:hover { color:#c9ced6; }
.chat-process-toggle:focus-visible { outline:2px solid #fd7e14;outline-offset:2px;border-radius:var(--atlas-radius-s); }
.chat-process-toggle svg { flex-shrink:0;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;transition:transform 160ms; }
.chat-process.open .chat-process-toggle svg { transform:rotate(90deg); }
.chat-process-title { overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
.chat-process.pending .chat-process-title { background:linear-gradient(90deg,#8c93a0 0%,#e6e8ec 45%,#8c93a0 90%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:chat-shimmer 1.8s linear infinite; }
@keyframes chat-shimmer { from { background-position:120% 0; } to { background-position:-100% 0; } }
.chat-process-skill { flex-shrink:0;font-size:11px;color:#9fc3ff;background:#4d8dff17;padding:2px 8px;border-radius:999px; }
.chat-process-steps { list-style:none;margin:6px 0 2px;padding:2px 0 2px 2px;display:grid;gap:9px;border-left:1px solid #ffffff12;margin-left:6px; }
.chat-process-steps li { position:relative;display:flex;gap:10px;align-items:baseline;padding-left:14px;font-size:12.5px;color:#aeb4be; }
.chat-process-dot { position:absolute;left:-4.5px;top:.45em;width:8px;height:8px;border-radius:50%;background:#3a3f48;box-shadow:0 0 0 3px var(--chat-bg,#141519); }
.chat-process-steps li:not(.note) .chat-process-dot { background:#5fbf7f; }
.chat-process-steps li.live .chat-process-dot { background:#fd7e14;animation:chat-pulse 1.1s ease-in-out infinite; }
.chat-process-steps li.note { color:#8c93a0;font-style:italic; }
@keyframes chat-pulse { 50% { opacity:.35; } }
.chat-process-label { display:grid;gap:2px;min-width:0; }
.chat-process-label small { font-size:11.5px;color:#7b828e;overflow-wrap:anywhere; }
.chat-process-steps time { margin-left:auto;flex-shrink:0;font-size:11px;color:#5f6672;font-variant-numeric:tabular-nums; }
@media (prefers-reduced-motion: reduce) { .chat-process.pending .chat-process-title, .chat-process-steps li.live .chat-process-dot { animation:none; } .chat-process.pending .chat-process-title { color:#c9ced6;background:none; } }
.chat-body-links { display:flex;flex-wrap:wrap;gap:6px;margin-top:11px; }
.chat-body-links button,.chat-error button { border:1px solid #ffffff1c;border-radius:999px;padding:5px 11px;background:#ffffff06;color:#ffc38f;font-size:11.5px;cursor:pointer; }
.chat-body-links button:hover { border-color:#fd7e1466;background:#fd7e1412; }
.chat-body-links button:focus-visible,.chat-error button:focus-visible { outline:2px solid #fd7e14;outline-offset:2px; }
.chat-final-answer { animation:atlas-answer-in .2s ease-out; }
.chat-final-answer.typing > :not(:first-child) { display:none; }
.chat-answer-body { display:block; }
.chat-answer-para { margin:0; }
.chat-answer-heading { margin:1.5em 0 .35em;font-size:15px;font-weight:600;line-height:1.5;color:#f3f4f7;letter-spacing:-.01em; }
.chat-answer-heading:first-child { margin-top:0; }
.chat-facts { display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:0 18px;margin:.9em 0 .2em;padding:4px 14px;border-radius:var(--atlas-radius-m);background:#ffffff06;box-shadow:inset 0 0 0 1px #ffffff0f; }
.chat-facts div { display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid #ffffff0a;min-width:0;line-height:1.5; }
.chat-facts { padding:0 14px; }
.chat-facts div:nth-child(-n+2) { border-top:0; }
@media (max-width: 520px) { .chat-facts div:nth-child(2) { border-top:1px solid #ffffff0a; } }
.chat-facts dt { flex-shrink:0;font-size:12px;color:#8d949f; }
.chat-facts dd { margin:0;font-size:13px;color:#e4e6ea;text-align:right;font-variant-numeric:tabular-nums;min-width:0; }
.chat-final-answer.typing .chat-answer-para:last-of-type::after { content:"";display:inline-block;width:.5em;height:1em;margin-left:2px;vertical-align:-.15em;border-radius:1px;background:#fd7e14;animation:chat-caret .8s steps(2) infinite; }
@keyframes chat-caret { 50% { opacity:0; } }
.chat-error { font-size:13px;color:#edbcae;line-height:1.7; }
.chat-error button { margin-top:10px; }
.chat-error button:disabled { opacity:.4;cursor:default; }
.chat-warning { font-size:12px;color:#cfbb9f;margin-top:9px; }
.chat-sources { margin-top:12px;padding:12px 14px;border-radius:var(--atlas-radius-m);background:#ffffff06;box-shadow:inset 0 0 0 1px #ffffff0c;font-size:12px;line-height:1.7;color:#a3a9b8; }
.chat-sources-title { font-size:11.5px;color:#c1c6cf; }
.chat-source-excerpt:first-of-type { margin-top:8px; }
.chat-actions-row { display:flex;align-items:center;gap:2px;margin-top:12px;margin-left:-6px;opacity:.55;transition:opacity 150ms; }
.chat-turn:hover .chat-actions-row,.chat-actions-row.is-last,.chat-actions-row:focus-within { opacity:1; }
.chat-action { display:inline-flex;align-items:center;gap:6px;height:30px;min-width:30px;justify-content:center;padding:0 7px;border:0;border-radius:var(--atlas-radius-m);background:transparent;color:#8d949f;font-size:12px;cursor:pointer;transition:background 150ms,color 150ms; }
.chat-action svg { width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round; }
.chat-action-text { padding:0 9px 0 7px; }
.chat-action:hover:enabled,.chat-action[aria-expanded="true"] { background:#ffffff0b;color:#e4e6ea; }
.chat-action:disabled { opacity:.35;cursor:default; }
.chat-action:focus-visible,.chat-body-link:focus-visible { outline:2px solid #fd7e14;outline-offset:2px; }
.chat-body-link { display:inline;padding:0;border:0;background:none;font:inherit;color:#ffb47a;cursor:pointer;text-decoration:none;transition:color 150ms; }
.chat-user-actions { justify-content:flex-end;margin:0 -6px 0 0;opacity:0; }
.chat-turn:hover .chat-user-actions,.chat-user-actions:focus-within { opacity:1; }
.chat-answer-time { margin-left:auto;font-size:11px;color:#6f7682;white-space:nowrap; }
.chat-message-user-wrap.editing { width:min(560px,100%);max-width:100%; }
.chat-edit { width:100%;box-sizing:border-box;display:grid;gap:8px;padding:10px;border-radius:var(--atlas-radius-l);background:#262932;box-shadow:inset 0 0 0 1px #fd7e1455; }
.chat-edit textarea { width:100%;min-height:64px;resize:vertical;border:0;background:none;color:#eceef2;font:inherit;font-size:14px;line-height:1.7;outline:none; }
.chat-edit div { display:flex;justify-content:flex-end;gap:6px; }
.chat-edit button { padding:6px 13px;border:0;border-radius:999px;background:#ffffff10;color:#d7d9e2;font-size:12px;cursor:pointer; }
.chat-edit button.primary { background:#fd7e14;color:#1a1008; }
.chat-edit button:disabled { opacity:.4;cursor:default; }
.chat-body-link.cross::after { content:"↗";margin-left:1px;font-size:.72em;vertical-align:.35em;color:#ffb47a;text-decoration:none;display:inline-block; }
.chat-body-link:hover { color:#ffd2ad;text-decoration:underline;text-underline-offset:3px; }
.chat-sources[open] summary { border-color:#fd7e1455;color:#ffc38f; }
.chat-para-gap { display:block;height:.55em; }
.chat-source-excerpt { margin-top:12px;overflow-wrap:anywhere; }
.chat-source-excerpt a { color:#ffc38f; }
.chat-source-excerpt blockquote { margin:7px 0;padding-left:10px;border-left:2px solid #fd7e1444;white-space:pre-wrap; }
@keyframes atlas-answer-in { from {opacity:0;transform:translateY(3px)} to {opacity:1;transform:none} }
@media(prefers-reduced-motion:reduce) { .chat-final-answer { animation:none; } }
.atlas-speaker { display:flex;align-items:center;gap:9px; }
/* 픽셀 스프라이트를 둥근 아바타 칸에 담아 매끈한 UI와 한 덩어리로 보이게 한다 */
.atlas-avatar { flex-shrink:0;display:grid;place-items:end center;width:34px;height:34px;overflow:hidden;border-radius:50%;background:radial-gradient(circle at 50% 70%,#2b2f3a,#16181e 70%);box-shadow:inset 0 0 0 1px #ffffff17;--asteria-sprite-width:40px; }
.atlas-avatar :deep(.asteria-sprite) { margin-bottom:-5px; }
.atlas-speaker { margin-bottom:10px; }
.atlas-speaker.thinking .atlas-avatar { box-shadow:inset 0 0 0 1px #fd7e1455,0 0 14px #fd7e1422; }
.atlas-speaker-status { font-size:12px;color:#8d949f; }
.chat-sr-only { position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap; }
</style>

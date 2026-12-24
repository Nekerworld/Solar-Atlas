const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const letter = /[\p{L}\p{N}_]/u;
const particle = /^(?:에서는|에서|으로|보다|처럼|까지|부터|하고|이랑|인가|인데|은|는|이|가|을|를|과|와|의|에|로|도|만|랑)/;
// 서비스·캐릭터 이름과 겹치는 천체 이름: 글 전체(질문+답변)에 그 천체를 가리키는 말이 있을 때만 링크한다.
// 예) "토성의 위성 아틀라스"는 링크, "아틀라스에게 물어보세요"는 링크하지 않는다.
const GUARDED = new Map([["아틀라스", /토성|위성|Saturn|moon/i], ["Atlas", /토성|위성|Saturn|moon/i]]);
const STOP = new Set(["아스테리아"]);
// extras: 태양계 밖 대상(별·별자리·성운, 발사체, 임무). { name: 고유 키, label, aliases, kind, ref }
// 같은 이름이면 태양계 천체가 이기고, 3글자 미만 별칭은 흔한 낱말과 겹치기 쉬워 링크하지 않는다.
export function createMentionFinder(bodies, targets, extras = []) {
  const registered = new Map(bodies.map(body=>[body.name,body]));
  const entries = new Map();
  for (const target of targets) {
    const body=registered.get(target.frontend_name);
    if (!body) continue;
    entries.set(body.name,{name:body.name,label:body.displayName || target.name_ko,
      kind:"body",aliases:new Set([body.name,body.displayName,target.name_ko,...(body.aliases || []),...(target.aliases || [])].filter(Boolean))});
  }
  const claimed=new Set([...entries.values()].flatMap(entry=>[...entry.aliases].map(alias=>alias.normalize("NFKC").trim())));
  for (const extra of extras) {
    if (!extra?.name || entries.has(extra.name)) continue;
    const aliases=new Set([extra.label,...(extra.aliases || [])].filter(alias=>{
      const value=String(alias || "").normalize("NFKC").trim();
      return value.length>=3 && !claimed.has(value);
    }));
    if (!aliases.size) continue;
    for (const alias of aliases) claimed.add(String(alias).normalize("NFKC").trim());
    entries.set(extra.name,{name:extra.name,label:extra.label,kind:extra.kind,ref:extra.ref,aliases});
  }
  const aliases=[];
  for (const entry of entries.values()) for (const raw of entry.aliases) {
    const alias=raw.normalize("NFKC").trim();
    if (STOP.has(alias)) continue;
    // Ambiguous one-character aliases such as 해 are excluded. 달/판 are canonical names.
    if (alias.length<2 && !["달","판"].includes(alias)) continue;
    aliases.push({entry,alias,pattern:new RegExp(escape(alias).replace(/\s+/g,"\\s*"),"giu")});
  }
  aliases.sort((a,b)=>b.alias.length-a.alias.length);
  function scan(text, context=text) {
    const value=String(text || "").normalize("NFKC"), found=new Map(), occupied=[];
    for (const {entry,alias,pattern} of aliases) {
      if (GUARDED.has(alias) && !GUARDED.get(alias).test(String(context || ""))) continue;
      pattern.lastIndex=0;
      for (const match of value.matchAll(pattern)) {
        const start=match.index,end=start+match[0].length,before=value.slice(0,start),after=value.slice(end);
        if (letter.test(value[start-1] || "") && !/(?:과|와|랑|하고)$/.test(before)) continue;
        if (letter.test(after[0] || "") && !particle.test(after)) continue;
        if (alias==="달" && /(?:한|두|세|네|몇|이번|다음|지난|매|\d+)\s*$/.test(before)) continue;
        if (occupied.some(([a,b])=>start<b && end>a)) continue;
        occupied.push([start,end,entry]);
        // 긴 별칭(영문 이름 등)을 먼저 훑으므로, 나중에 찾은 짧은 이름이 더 앞에 있으면 그 위치로 순서를 잡는다
        const seen=found.get(entry.name);
        if (!seen) found.set(entry.name,{name:entry.name,label:entry.label,kind:entry.kind,ref:entry.ref,index:start});
        else if (start<seen.index) seen.index=start;
      }
    }
    return {value,found,occupied};
  }
  const find = text => [...scan(text).found.values()].sort((a,b)=>a.index-b.index).map(({name,label,kind,ref})=>({name,label,kind,ref}));
  // 본문 속 천체 이름을 링크로 만들 때 쓴다: 각 천체의 첫 언급만 {body} 조각으로 나누고 나머지는 글자 그대로 둔다.
  find.segments = (text, linked=new Set(), context=text) => {
    const {value,occupied}=scan(text,context), segments=[];
    let cursor=0;
    for (const [start,end,entry] of [...occupied].sort((a,b)=>a[0]-b[0])) {
      if (linked.has(entry.name)) continue;
      linked.add(entry.name);
      if (start>cursor) segments.push({text:value.slice(cursor,start)});
      segments.push({text:value.slice(start,end),body:{name:entry.name,label:entry.label,kind:entry.kind,ref:entry.ref}});
      cursor=end;
    }
    if (cursor<value.length || !segments.length) segments.push({text:value.slice(cursor)});
    return segments;
  };
  return find;
}

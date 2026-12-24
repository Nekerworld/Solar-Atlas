import { describe, expect, it } from "vitest";
import { createMentionFinder } from "../../src/api/chatNavigation";
const bodies=[{name:"Jupiter",displayName:"목성"},{name:"Saturn",displayName:"토성"},
 {name:"Moon",displayName:"달"},{name:"Sun",displayName:"태양"},{name:"Io",displayName:"이오"}];
const targets=bodies.map(body=>({frontend_name:body.name,name_ko:body.displayName,aliases:body.name==="Sun"?["해"]:[]}));
const find=createMentionFinder(bodies,targets);
describe("celestial message navigation",()=>{
 it("finds Korean particles and English aliases once, in message order",()=>{
   expect(find("목성과 토성을 비교해줘. Jupiter도 궁금해요.").map(body=>body.name)).toEqual(["Jupiter","Saturn"]);
 });
 it("does not link ambiguous syllables or unknown bodies",()=>{
   expect(find("한 달 동안 알아본 바이오 자료에 대해 알려줘. 미등록천체.")).toEqual([]);
   expect(find("달은 왜 태양을 가릴까?").map(body=>body.name)).toEqual(["Moon","Sun"]);
 });
 it("only exposes catalog entries that exist in the scene",()=>{
   const missing=createMentionFinder(bodies,[...targets,{frontend_name:"Unknown",name_ko:"없는천체",aliases:[]}]);
   expect(missing("없는천체와 목성").map(body=>body.name)).toEqual(["Jupiter"]);
 });
 it("treats punctuation in aliases as literal text",()=>{
   const match=createMentionFinder([{name:"X",displayName:"천체(A)"}],[{frontend_name:"X",name_ko:"천체(A)",aliases:[]}]);
   expect(match("천체(A)를 보여줘").map(body=>body.name)).toEqual(["X"]);
 });
 it("links stars, launchers and missions as extra kinds while solar bodies keep their names",()=>{
   const extras=[{name:"sky:ori",label:"오리온자리",kind:"sky",ref:{id:"ori"}},
     {name:"launcher:새턴 V",label:"새턴 V",kind:"launcher",ref:{launcher:"새턴 V"}},
     {name:"mission:a11",label:"아폴로 11호",kind:"mission",ref:{missionId:"a11"}},
     {name:"sky:moon-dup",label:"목성",kind:"sky",ref:{id:"x"}}, {name:"sky:short",label:"해",kind:"sky"}];
   const finder=createMentionFinder(bodies,targets,extras);
   expect(finder("새턴 V로 발사한 아폴로 11호는 달에 갔고, 오리온자리와 목성도 보여요.").map(item=>[item.name,item.kind]))
     .toEqual([["launcher:새턴 V","launcher"],["mission:a11","mission"],["Moon","body"],["sky:ori","sky"],["Jupiter","body"]]);
   const link=finder.segments("오리온자리를 보세요").find(segment=>segment.body).body;
   expect(link).toEqual({name:"sky:ori",label:"오리온자리",kind:"sky",ref:{id:"ori"}});
 });
 it("links the moon Atlas only when the text is about Saturn or moons",()=>{
   const finder=createMentionFinder([{name:"Atlas",displayName:"아틀라스"}],[{frontend_name:"Atlas",name_ko:"아틀라스"}]);
   expect(finder("아틀라스에게 물어보세요")).toEqual([]);
   expect(finder("토성의 위성 아틀라스는 작아요").map(item=>item.name)).toEqual(["Atlas"]);
   expect(finder.segments("아틀라스는 작아요",new Set(),"토성의 위성 아틀라스는?").some(segment=>segment.body)).toBe(true);
 });
});

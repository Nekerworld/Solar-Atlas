// Codex app-server에 계정 사용량만 묻는다(인증 파일은 읽지 않는다)
import {spawn} from 'node:child_process'; import readline from 'node:readline';
const p=spawn('codex',['app-server'],{shell:true,stdio:['pipe','pipe','ignore']}); const send=o=>p.stdin.write(JSON.stringify(o)+'\n');
const end=c=>{p.stdin.end(); setTimeout(()=>process.exit(c),300)};
readline.createInterface({input:p.stdout}).on('line',l=>{let d;try{d=JSON.parse(l)}catch{return}
 if(d.id===1){send({method:'initialized'});send({id:2,method:'account/rateLimits/read'})}
 if(d.id===2){console.log(process.argv[2]==='raw'||d.error?JSON.stringify(d,null,1):(()=>{const r=d.result.rateLimits;const f=(n,w)=>w?`${n} ${w.usedPercent}% 사용 (${w.windowDurationMins}분 창, 초기화 ${new Date(w.resetsAt*1000).toLocaleString('ko-KR')})`:'';return [r.planType,f('주 한도',r.primary),f('보조 한도',r.secondary)].filter(Boolean).join(' | ')})());end(d.error?1:0)}});
send({id:1,method:'initialize',params:{clientInfo:{name:'usage-check',title:'usage',version:'1'}}}); setTimeout(()=>{console.log('timeout');end(2)},25000);

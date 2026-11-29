import { writeFile, mkdir } from 'node:fs/promises';
import { scenarios } from './scenarios';
import { generateSkitWithGemini, generateLiveTurn, generateSequelPart } from '../src/core/geminiService';
import { appendUserTurn, applyLiveResult, ClarificationError } from '../src/core/storyLogic';
import { providerForKey } from '../src/core/aiProvider';
const key=process.env.OPENROUTER_API_KEY || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY;
await mkdir('test-results',{recursive:true});
if(!key){
 await writeFile('test-results/live-evaluation.json',JSON.stringify({status:'blocked',reason:'No provider credential supplied. Set OPENROUTER_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY or GROQ_API_KEY locally. Never commit keys.',scenarioCount:scenarios.length,semanticQualityVerified:false},null,2));
 console.error(`Live evaluation not run: no provider credential. ${scenarios.length} scenarios are ready.`);process.exit(2);
}
const storage=new Map([['lvnchat_gemini_api_key',key]]);
if(process.env.AI_MODEL)storage.set(`lvnchat_model_${providerForKey(key)}`,process.env.AI_MODEL);
Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)}});
const results:any[]=[];
const selected=process.env.EVAL_CASE ? scenarios.filter(s=>s.id===process.env.EVAL_CASE) : scenarios;
for(const c of selected){
 const row:any={id:c.id,prompt:c.prompt,rubric:c.rubric,semanticReviewRequired:true};
 try{
  let s=await generateSkitWithGemini({prompt:c.prompt,length:'short',...c.options});
  row.session=s;
  row.blindReview = {lines:s.messages.map(message => message.text), questions:[
    "Can you identify each speaker from their choices and diction?",
    "Which message changes what the characters know?",
    "What earlier detail earns the final reply?"
  ]};
  const names=s.participants.map(p=>p.name.toLowerCase());
  row.checks={expectedNames:(c.expectedNames||[]).every(n=>names.includes(n.toLowerCase())),forbiddenNames:(c.forbiddenNames||[]).every(n=>!names.includes(n.toLowerCase())),format:c.group===undefined||s.isGroup===c.group,expectedClarification:!c.clarify};
  row.followups=[];
  for(const q of c.followups||[]){
    const pov=s.participants.find(p=>p.id===s.povParticipantId)!;
    const m={id:crypto.randomUUID(),type:'chat' as const,senderId:pov.id,senderName:pov.name,text:q,isMe:true,time:'12:30'};
    const next=appendUserTurn(s,m), result=await generateLiveTurn(next,m,[s]);
    s=applyLiveResult(next,next,result.messages,result.memory)!;
    row.followups.push({question:q,result});
  }
  if(c.sequel)row.sequel=await generateSequelPart(s,[s],c.sequel);
  row.status=Object.values(row.checks).every(Boolean)?'contract-pass-review-content':'failed';
 }catch(error){row.status=error instanceof ClarificationError && c.clarify?'expected-clarification': 'failed';row.error=error instanceof Error?error.message:'Unknown failure';}
 results.push(row);
 await writeFile('test-results/live-evaluation.json',JSON.stringify({provider:providerForKey(key),semanticQualityVerified:false,results},null,2));
 console.log(`${c.id}: ${row.status}`);
}
if(results.some(r=>r.status==='failed'))process.exitCode=1;

import { forwardedMessage } from "../src/core/forwardMessage";
import { canonizeEpisode, nextSeasonEpisode, type Season } from "../src/core/season";
import { chatLook, conversationSubtitle, messageClock, readableChatAccent, startsMessageBurst, voiceClock } from "../src/core/chatLook";
import { wallpaperPatternStyle, wallpaperSettings } from "../src/core/wallpaper";
import { composeImagePrompt, requestChatImage, requestsImageBeat } from "../src/core/chatImage";
import { computeRealisticSchedule } from "../src/core/timingEngine";
import { addEpisodeChat, episodePlayback, episodeSceneContext, knowledgeBefore, newEpisode, resolveEpisodeClip, sampleEpisodePlayback } from "../src/core/episode";
import { generateEpisodeScene, planEpisode, validateEpisodePlan } from "../src/core/episodeAi";
import { canRepeatScene, parseTimingOverride, resolveSceneRange } from "../src/core/rehearsal";
import { applySceneRewrite, requestSceneRewrite, reviewScript, reviewScriptWithAi } from "../src/core/sceneEditing";
import { reviseScript } from "../src/core/reviseScript";
import { branchAtMessage } from '../src/core/storyLogic';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { requestJson, providerForKey, verifyGeminiApiKey } from '../src/core/aiProvider';
import { generateSkitWithGemini, generateSequelPart, generateLiveTurn, requestedRange, STORY_SYSTEM, LIVE_SYSTEM } from '../src/core/geminiService';
import { validateOutput, fingerprint, compactContext, buildContinuityMemoryFromChain, applyLiveResult, appendUserTurn, ClarificationError, EMOTIONS } from '../src/core/storyLogic';
import { resolveCharacterVoiceProfile, shapeExpressiveSpokenText, synthesizeCharacterVoiceNote } from '../src/core/voiceEngine';
import { saveChatSession, getAllChatSessions } from '../src/core/storageService';
import type { ChatSession, ChatMessage } from '../src/types/chat';
const store = new Map<string,string>();
Object.defineProperty(globalThis, 'localStorage', { value: { getItem:(k:string)=>store.get(k)??null, setItem:(k:string,v:string)=>store.set(k,v), removeItem:(k:string)=>store.delete(k) }, configurable:true });
test('a branch keeps the selected prefix and drops future plot context', () => {
  const source = session();
  source.originalPrompt = 'Reveal the culprit in the finale.';
  const branch = branchAtMessage(source, source.messages[2].id);
  assert.deepEqual(branch.messages, source.messages.slice(0, 3));
  assert.notEqual(branch.id, source.id);
  assert.equal(branch.continuityMemory, undefined);
  assert.equal(branch.originalPrompt, undefined);
  branch.messages[0].text = 'Alternate opening';
  assert.notEqual(source.messages[0].text, branch.messages[0].text);
  assert.equal(source.messages.length, 16);
});

const originalFetch = globalThis.fetch;
let calls: {url:string;body:any;headers:any}[] = [];
const rawStory = (count=15) => ({ status:'ok', brief:'Batman asks Iron Man to repair a scanner; they agree on a diagnostic.', title:'Iron Man', isGroup:false, pov:'batman', characters:[{id:'batman',name:'Batman',voice:'Terse detective; wants the scanner repaired.'},{id:'ironman',name:'Iron Man',voice:'Witty engineer; asks for evidence before fixing it.'}], messages:Array.from({length:count},(_,i)=>({speaker:i%2?'ironman':'batman',text:`Diagnostic step ${i}: ${i%2?'Please check circuit':'The scanner reports error'} ${i}.`,emotion:i%2?'sarcastic':'normal'})), ending:'none', state:{summary:'They agreed to repair the scanner.',facts:['The scanner failed.'],open:[]} });
const user = ():ChatMessage => ({id:'user-turn',type:'chat',senderId:'batman',senderName:'Batman',text:'Which component should I replace?',isMe:true,time:'12:10'});
const rawLive = () => ({ status:'ok', messages:[{speaker:'ironman',text:'Replace the damaged capacitor, then retest the scanner.',emotion:'normal',replyTo:'user-turn'}],state:{summary:'Tony identified the damaged capacitor.',facts:['The capacitor is damaged.'],open:[]} });
function session():ChatSession { const o=validateOutput(rawStory(), {mode:'story',min:15,max:18,voice:false});const s:ChatSession={id:'story',title:o.title,platform:'whatsapp',isGroup:o.isGroup,povParticipantId:o.pov,participants:o.participants,messages:[...o.messages,user()],endingType:'none',partNumber:1,createdAt:1,updatedAt:1};s.continuityMemory={...o.memory,sourceFingerprint:fingerprint(s)};return s; }
const response = (value:unknown,provider='gemini',status=200) => new Response(JSON.stringify(status !== 200 ? {error:{message:'private-secret'}} : provider==='gemini' ? { candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}],usageMetadata:{promptTokenCount:100,candidatesTokenCount:80,thoughtsTokenCount:10} } : {choices:[{finish_reason:'stop',message:{content:JSON.stringify(value)}}],usage:{prompt_tokens:100,completion_tokens:80}}),{status,headers:{'content-type':'application/json','retry-after':'0.001'}});
function mock(handler:(url:string,body:any,n:number)=>Response|Promise<Response>) {globalThis.fetch=async (input,init)=>{const url=String(input),body=JSON.parse(String(init?.body));calls.push({url,body,headers:init?.headers});return handler(url,body,calls.length);};}
beforeEach(()=>{store.clear();calls=[];store.set('lvnchat_gemini_api_key','test-key');});
afterEach(()=>{globalThis.fetch=originalFetch;});
for (const [key,provider] of [['test-key','gemini'],['sk-test','openai'],['gsk_test','groq']] as const) {
  test(`${provider}: routes new story, sequel AND live reply correctly`,async()=>{
    store.set('lvnchat_gemini_api_key',key);
    mock((url,body)=>{assert.ok(url.includes(provider==='gemini'?'googleapis.com':provider==='groq'?'groq.com':'openai.com'));const data=JSON.parse(provider==='gemini'?body.contents[0].parts[0].text:body.messages[1].content);return response(data.task==='respond to latest user turn'?rawLive():rawStory(data.task.startsWith('next episode')?20:15),provider);});
    const s=await generateSkitWithGemini({prompt:'Batman messages Iron Man',length:'short'});
    assert.equal(s.generation?.provider,provider);assert.equal(s.participants[0].name,'Batman');
    await generateSequelPart(s,[s]);await generateLiveTurn({...s,messages:[...s.messages,user()]},user(),[s]);
    assert.equal(calls.length,3);assert.ok(calls.every(c=>!c.url.includes(key)));assert.equal(providerForKey(key),provider);
    assert.ok(calls[0].body.generationConfig?.maxOutputTokens || calls[0].body.max_completion_tokens);
  });
}
for(const code of [400,401,402,403,404]) test(`HTTP ${code}: no retry, no fake dialogue, no leaked body`,async()=>{mock(()=>response(null,'gemini',code));await assert.rejects(()=>generateSkitWithGemini({prompt:'A detective asks an engineer for help'}),e=>e instanceof Error&&!e.message.includes('private-secret')&&e.message.includes(String(code)));assert.equal(calls.length,1);});
for(const code of [429,500,502,503]) test(`HTTP ${code}: bounded retries then visible error`,async()=>{mock(()=>response(null,'gemini',code));await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100}));assert.equal(calls.length,3);});
test('transient HTTP failure recovers',async()=>{mock((_,__,n)=>n===1?response(null,'gemini',429):response({ok:true}));assert.deepEqual((await requestJson({system:'test',input:{},maxTokens:100})).value,{ok:true});assert.equal(calls.length,2);});
test('no credentials never produces a canned story',async()=>{store.clear();mock(()=>response(rawStory()));await assert.rejects(()=>generateSkitWithGemini({prompt:'Batman messages Iron Man'}),/Connect an AI provider/);assert.equal(calls.length,0);});
test('network rejection is not duplicated or hidden',async()=>{mock(()=>Promise.reject(new TypeError('secret endpoint')));await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100}),/Could not reach/);assert.equal(calls.length,1);});
test('pre-aborted request makes no call',async()=>{const c=new AbortController();c.abort();mock(()=>response(rawStory()));await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100,signal:c.signal}),/cancelled/);assert.equal(calls.length,0);});
test('abort during request is reported as cancellation',async()=>{const c=new AbortController();globalThis.fetch=async(_,init)=>new Promise((_,reject)=>{init!.signal!.addEventListener('abort',()=>reject(new Error('aborted')));queueMicrotask(()=>c.abort());});await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100,signal:c.signal}),/cancelled/);});
test('provider truncation is not treated as successful JSON',async()=>{mock(()=>new Response(JSON.stringify({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:JSON.stringify(rawStory())}]}}]})));await assert.rejects(()=>generateSkitWithGemini({prompt:'A story'}),/output budget/);assert.equal(calls.length,1);});
test('refusal is visible and not replaced',async()=>{mock(()=>new Response(JSON.stringify({promptFeedback:{blockReason:'SAFETY'}})));await assert.rejects(()=>generateSkitWithGemini({prompt:'A story'}),/could not complete/);assert.equal(calls.length,1);});
test('thought parts are ignored and text parts joined',async()=>{mock(()=>new Response(JSON.stringify({candidates:[{content:{parts:[{thought:true,text:'not JSON'},{text:'{"ok":'},{text:'true}'}]}}]})));assert.deepEqual((await requestJson({system:'test',input:{},maxTokens:100})).value,{ok:true});});
test('empty provider response is visible',async()=>{mock(()=>new Response('{}'));await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100}),/no text/);});
test('one JSON repair attempt is allowed',async()=>{mock((_,__,n)=>n===1?new Response(JSON.stringify({candidates:[{content:{parts:[{text:'{bad'}]}}]})):response(rawStory()));const s=await generateSkitWithGemini({prompt:'Batman messages Iron Man',length:'short'});assert.equal(calls.length,2);assert.equal(s.generation?.repaired,true);});
test('selected platform is repaired when ignored and tone reaches generation', async () => {
  mock((_, body, attempt) => {
    const request = body.contents[0].parts[0].text;
    assert.match(request, /understatement/);
    return response({ ...rawStory(), platform: attempt === 1 ? 'whatsapp' : 'discord' });
  });
  const story = await generateSkitWithGemini({
    prompt: 'Batman messages Iron Man',
    length: 'short',
    direction: { platform: 'discord', tone: 'dry' },
  });
  assert.equal(story.platform, 'discord');
  assert.equal(story.generation?.repaired, true);
});
test('invalid speaker is repaired once with feedback',async()=>{mock((_,body,n)=>{if(n===1){const d=rawStory();d.messages[0].speaker='unknown';return response(d);}assert.match(body.contents[0].parts[0].text,/speaker/i);return response(rawStory());});const s=await generateSkitWithGemini({prompt:'Batman messages Iron Man',length:'short'});assert.equal(s.generation?.inputTokens,200);assert.equal(s.generation?.repaired,true);});
test('two invalid attempts terminate',async()=>{mock(()=>response({...rawStory(),characters:[]}));await assert.rejects(()=>generateSkitWithGemini({prompt:'A story'}),/failed validation/);assert.equal(calls.length,2);});
test('ambiguous input produces clarification without fallback or retries',async()=>{mock(()=>response({status:'clarify',question:'Do you mean Netflix arguing with you or watching with you?'}));await assert.rejects(()=>generateSkitWithGemini({prompt:'Netflix are being with you'}),ClarificationError);assert.equal(calls.length,1);});
test('custom model used by verification without saving candidate key',async()=>{mock((_,body)=>{assert.equal(body.model,'my-model');return response({ok:true},'openai');});assert.equal((await verifyGeminiApiKey('sk-candidate','my-model')).valid,true);assert.equal(store.get('lvnchat_gemini_api_key'),'test-key');});
const rules={mode:'story' as const,min:15,max:18,voice:false};
for(const [name,mutate] of Object.entries({
  'null output':()=>null,'array output':()=>[], 'empty output':()=>({}), 'missing characters':(d:any)=>{delete d.characters;return d}, 'duplicate ids':(d:any)=>{d.characters[1].id=d.characters[0].id;return d}, 'duplicate names':(d:any)=>{d.characters[1].name=d.characters[0].name;return d}, 'unknown pov':(d:any)=>({...d,pov:'nobody'}), 'wrong format':(d:any)=>({...d,isGroup:true}), 'invalid ending':(d:any)=>({...d,ending:'explode'}), 'group exit in DM':(d:any)=>({...d,ending:'left-group'}), 'unknown speaker':(d:any)=>{d.messages[0].speaker='ghost';return d}, 'future quote':(d:any)=>{d.messages[0].replyTo=5;return d}, 'missing historical quote':(d:any)=>{d.messages[0].replyTo='missing';return d}, 'empty text':(d:any)=>{d.messages[0].text='';return d}, 'nonstring text':(d:any)=>{d.messages[0].text={};return d}, 'too many messages':(d:any)=>({...d,messages:[...d.messages,...d.messages]}), 'too few messages':(d:any)=>({...d,messages:d.messages.slice(0,2)}), 'duplicate long text':(d:any)=>{d.messages[1].text=d.messages[0].text;return d}, 'invalid emotion':(d:any)=>{d.messages[0].emotion='evil';return d}, 'voice opt-out violation':(d:any)=>{d.messages[0].voiceNote=true;return d}, 'wrong facts shape':(d:any)=>{d.state.facts='a fact';return d}, 'missing state':(d:any)=>{delete d.state;return d}, 'nonboolean group':(d:any)=>({...d,isGroup:'false'}),
})) test(`validation rejects ${name}`,()=>assert.throws(()=>validateOutput(mutate(rawStory()),rules)));
for(const emotion of EMOTIONS) test(`preserves per-message emotion: ${emotion}`,()=>{const d=rawStory();d.messages[0].emotion=emotion;assert.equal(validateOutput(d,rules).messages[0].voiceEmotion,emotion);});
test('quotes derive exact text and sender from target',()=>{const d:any=rawStory();d.messages[3].replyTo=0;const o=validateOutput(d,rules);assert.equal(o.messages[3].replyTo?.targetId,o.messages[0].id);assert.equal(o.messages[3].replyTo?.text,o.messages[0].text);});
test('explicit POV works independent of character array order',()=>{const d=rawStory();d.characters.reverse();const o=validateOutput(d,rules);assert.equal(o.messages[0].isMe,true);assert.equal(o.messages[1].isMe,false);});
test('Unicode character names and dialogue survive normalization',()=>{const d=rawStory();d.characters[0].name='Àjọkẹ́';d.characters[1].name='李明';d.messages[0].text='你好！Can we discuss the £20 deposit?';const o=validateOutput(d,rules);assert.equal(o.participants[0].name,'Àjọkẹ́');assert.match(o.messages[0].text,/你好/);});
test('live repeats are rejected even with punctuation/case changes',()=>{const s=session(),d=rawLive();d.messages[0].text=s.messages[1].text.toUpperCase()+'!!!';assert.throws(()=>validateOutput(d,{mode:'live',parent:s,userMessage:user(),min:1,max:3,voice:false}),/Repeated/);});
test('live replies cannot impersonate the user',()=>{const d=rawLive();d.messages[0].speaker='batman';assert.throws(()=>validateOutput(d,{mode:'live',parent:session(),userMessage:user(),min:1,max:3,voice:false}),/speaker/);});
test('new live turn updates state and clears resolved conflicts',async()=>{const s=session();s.continuityMemory!.unresolvedConflicts=['What broke?'];mock(()=>response(rawLive()));const result=await generateLiveTurn(s,user());const updated=applyLiveResult(s,s,result.messages,result.memory)!;assert.deepEqual(updated.continuityMemory?.unresolvedConflicts,[]);assert.match(updated.continuityMemory!.canonFacts[0],/capacitor/);});
test('old unresolved conflicts are not resurrected from parents',()=>{const parent=session();parent.continuityMemory!.unresolvedConflicts=['old debt'];const child={...session(),id:'child',parentChatId:parent.id,partNumber:2};assert.deepEqual(buildContinuityMemoryFromChain(child,[parent]).unresolvedConflicts,[]);});
test('editing dialogue invalidates inferred memory',()=>{const s=session();s.messages[0].text='Actually the scanner works.';assert.deepEqual(buildContinuityMemoryFromChain(s).canonFacts,[]);});
test('memory traversal terminates on cycles',()=>{const a=session(),b={...session(),id:'b',parentChatId:a.id};a.parentChatId=b.id;assert.equal(buildContinuityMemoryFromChain(a,[a,b]).previousPartsCount,2);});
test('context retrieves older relevant evidence within budget',()=>{const s=session();s.messages=Array.from({length:300},(_,i)=>({...user(),id:`m${i}`,text:i===7?'The password for the greenhouse is orchid.':`Unrelated event ${i}: `+'context '.repeat(20)}));const c=compactContext(s,[],'What is the greenhouse password?',5000);assert.ok(c.transcript.some(m=>m.id==='m7'));assert.ok(c.omittedMessages>0);assert.ok(JSON.stringify(c.transcript).length<5400);assert.equal(c.transcript.at(-1)?.id,'m299');});
test('append preserves every unrevealed message',()=>{const s=session();const out=appendUserTurn(s,{...user(),id:'second'});assert.equal(out.messages.length,s.messages.length+1);assert.deepEqual(out.messages.slice(0,-1),s.messages);});
test('stale replies cannot overwrite an edited transcript',()=>{const s=session();const edited=structuredClone(s);edited.messages[0].text='Changed during request';assert.equal(applyLiveResult(edited,s,[],s.continuityMemory!),null);});
test('stale replies cannot cross conversations',()=>{const s=session();assert.equal(applyLiveResult({...s,id:'other'},s,[],s.continuityMemory!),null);});
test('unrelated appearance edits survive reply merge',()=>{const s=session();const result=applyLiveResult({...s,wallpaperColor:'#123456'},s,[],s.continuityMemory!);assert.equal(result?.wallpaperColor,'#123456');});
test('deleted character rejects pending user turn',()=>{const s=session();s.participants=s.participants.filter(p=>p.id!=='batman');assert.throws(()=>appendUserTurn(s,user()));});
test('sequel clears inherited ending',async()=>{const s=session();s.endingType='blocked';mock(()=>response(rawStory(20)));const sequel=await generateSequelPart(s);assert.equal(sequel.endingType,'none');assert.equal(sequel.parentChatId,s.id);});
test('new IDs are unique even within the same millisecond',()=>{assert.notEqual(validateOutput(rawStory(),rules).messages[0].id,validateOutput(rawStory(),rules).messages[0].id);});
for (const [prompt,count] of [['Use exactly 4 messages',4],['Use only eight messages',8],['Write 60 messages',60]] as const) test(`explicit length: ${prompt}`,()=>assert.deepEqual(requestedRange(prompt,'epic'),[count,count]));
for (const prompt of ['', ' '.repeat(4), 'x'.repeat(12001)]) test(`invalid input length ${prompt.length} avoids API cost`,async()=>{mock(()=>response(rawStory()));await assert.rejects(()=>generateSkitWithGemini({prompt}));assert.equal(calls.length,0);});
test('oversized requested count asks for a feasible size',()=>assert.throws(()=>requestedRange('Write 1000 messages','epic'),ClarificationError));
test('prompt token overhead stays bounded',()=>{assert.ok(STORY_SYSTEM.length<4000);assert.ok(LIVE_SYSTEM.length<2200);});
test('voice shaping adds no stock interjections',()=>{assert.equal(shapeExpressiveSpokenText('Where is the key?','normal','nigerian-lagos'),'Where is the key?');assert.doesNotMatch(shapeExpressiveSpokenText('Where is the key?','shouting','nigerian-lagos'),/AH-AH|CHAI/);});
test('missing voice provider fails instead of returning fake speech',async()=>{store.clear();await assert.rejects(()=>synthesizeCharacterVoiceNote({text:'Hello there',participant:session().participants[0],emotion:'normal'}),/Voice synthesis is unavailable/);});
test('OpenAI credentials are never sent to Gemini TTS',async()=>{store.set('lvnchat_gemini_api_key','sk-test');mock(()=>response({}));await assert.rejects(()=>synthesizeCharacterVoiceNote({text:'Hello',participant:session().participants[0],emotion:'normal'}));assert.equal(calls.length,0);});
test('offline persistence round-trips full conversation',async()=>{const s=session();await saveChatSession(s);const loaded=await getAllChatSessions();assert.equal(loaded.length,1);assert.deepEqual(loaded[0].messages,s.messages);});
test('storage-full failure is not reported as saved',async()=>{const ls=globalThis.localStorage;Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>null,setItem:()=>{throw new Error('quota')},removeItem:()=>{}},configurable:true});try{await assert.rejects(()=>saveChatSession(session()),/Could not save/);}finally{Object.defineProperty(globalThis,'localStorage',{value:ls,configurable:true});}});
test('daily quota exhaustion is not retried',async()=>{mock(()=>new Response(JSON.stringify({error:{details:[{violations:[{quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]}]}}),{status:429}));await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100}),/daily quota/);assert.equal(calls.length,1);});
test('appending a user turn retains valid prior story memory',()=>{const s=session();s.continuityMemory!.sourceMessageCount=s.messages.length;const next=appendUserTurn(s,{...user(),id:'next',text:'What happened earlier?'});assert.deepEqual(buildContinuityMemoryFromChain(next).canonFacts,s.continuityMemory!.canonFacts);});
test('negated message count does not override selected length',()=>assert.deepEqual(requestedRange('Do not write only 3 messages. Write a full conversation.','short'),[15,18]));
test('short repeated acknowledgements remain allowed in live conversation',()=>{const s=session();s.messages.push({...user(),id:'prior-yes',senderId:'ironman',text:'Yes.'});const d=rawLive();d.messages[0].text='Yes.';assert.equal(validateOutput(d,{mode:'live',parent:s,userMessage:user(),min:1,max:3,voice:false}).messages[0].text,'Yes.');});
test('short reaction loops are rejected',()=>{const d=rawStory();d.messages[0].text='Wait';d.messages[1].text='Wait';d.messages[2].text='Wait';assert.throws(()=>validateOutput(d,rules),/Repeated/);});
test('unavailable Gemini model recovers using advertised models only',async()=>{
 const attempted:string[]=[];
 globalThis.fetch=async(input,init)=>{
  const url=String(input);
  if(init?.method!=='POST')return new Response(JSON.stringify({models:[{name:'models/gemini-3.7-flash',supportedGenerationMethods:['generateContent']},{name:'models/gemini-3.9-flash-image',supportedGenerationMethods:['generateContent']},{name:'models/evil',supportedGenerationMethods:['generateContent']}]}));
  attempted.push(url);const body=JSON.parse(String(init.body));assert.ok(body.contents[0].parts[0].text.includes('preserve me'));
  return attempted.length===1?response(null,'gemini',404):response({ok:true});
 };
 const r=await requestJson({system:'test',input:'preserve me',maxTokens:100});assert.equal(r.model,'gemini-3.7-flash');assert.equal(attempted.length,2);assert.ok(!attempted.some(s=>s.includes('image')));
});
test('model recovery is bounded when every advertised model is unavailable',async()=>{
 let posts=0;
 globalThis.fetch=async(_,init)=>{if(init?.method==='POST'){posts++;return response(null,'gemini',404);}return new Response(JSON.stringify({models:[1,2,3,4].map(n=>({name:`models/gemini-${n}.0-flash`,supportedGenerationMethods:['generateContent']}))}));};
 await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100}),/Automatic recovery/);assert.equal(posts,3);
});
test('authentication errors never discover or switch models',async()=>{
 let gets=0,posts=0;globalThis.fetch=async(_,init)=>{if(init?.method==='POST')posts++;else gets++;return response(null,'gemini',403);};await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100}));assert.equal(posts,1);assert.equal(gets,0);
});
test('cancelled model discovery stops recovery',async()=>{
 const c=new AbortController();let posts=0;globalThis.fetch=async(_,init)=>{if(init?.method==='POST'){posts++;return response(null,'gemini',404);}c.abort();throw new Error('abort');};await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100,signal:c.signal}),/cancelled/);assert.equal(posts,1);
});
test('long Retry-After is respected rather than shortened',async()=>{let count=0;globalThis.fetch=async()=>{count++;return new Response('{}',{status:503,headers:{'Retry-After':'120'}});};await assert.rejects(()=>requestJson({system:'test',input:{},maxTokens:100}),/120 seconds/);assert.equal(count,1);});

test('OpenRouter selects the free router and records the serving model', async () => {
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), 'https://openrouter.ai/api/v1/chat/completions');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, 'openrouter/free');
    assert.equal(body.max_tokens, 128);
    return Response.json({ model: 'test/free-model', choices: [{ finish_reason: 'stop', message: { content: '{"ok":true}' } }] });
  };
  const result = await requestJson({ system: 'test', input: 'verify', maxTokens: 128 }, 'sk-or-test');
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'test/free-model');
});

test('a requested Discord scene uses the generated platform in the saved session', async () => {
  store.set('lvnchat_gemini_api_key', 'gsk_test');
  globalThis.fetch = async () => Response.json({ choices: [{ finish_reason: 'stop', message: {
    content: JSON.stringify({ ...rawStory(), platform: 'discord' }),
  } }] });
  const result = await generateSkitWithGemini({ prompt: 'Batman messages Iron Man on Discord', length: 'short' });
  assert.equal(result.platform, 'discord');
});

test('revising a voice line refreshes linked quotes and invalidates its recorded audio', () => {
  const voice: ChatMessage = { ...user(), mediaType: 'voice-note', voiceAudioUrl: 'old-audio', voiceTranscript: 'old' };
  const reply: ChatMessage = { ...user(), id: 'reply', replyTo: { targetId: voice.id, senderName: voice.senderName, text: voice.text } };
  const changed = reviseScript([voice, reply], [{ ...voice, text: 'New line' }, reply]);
  assert.equal(changed[0].voiceAudioUrl, undefined);
  assert.equal(changed[0].voiceTranscript, 'New line');
  assert.equal(changed[1].replyTo?.text, 'New line');
  const afterDeletion = reviseScript(changed, [changed[1]]);
  assert.equal(afterDeletion[0].replyTo?.targetId, undefined);
  assert.equal(afterDeletion[0].replyTo?.text, 'New line');
});


test('changing a story title does not recast the speaker or change their delivery', () => {
  const person = { name: 'Kuda', personality: 'A deadpan British speaker.' };
  const original = resolveCharacterVoiceProfile(person, 'Late rent');
  assert.deepEqual(resolveCharacterVoiceProfile(person, 'Anxiety in Lagos'), original);
  assert.equal(original.defaultEmotion, 'deadpan');
  assert.equal(original.accent, 'british');
  assert.equal(resolveCharacterVoiceProfile({ name: 'Kuda' }).defaultEmotion, 'normal');
});

test('script review gives stable message IDs for repetition, broken replies and blank dialogue', () => {
  const story = session();
  story.messages[2] = { ...story.messages[2], text: story.messages[0].text };
  story.messages[3] = { ...story.messages[3], replyTo: { targetId: story.messages[4].id, senderName: 'Batman', text: 'Later' } };
  story.messages[4] = { ...story.messages[4], text: '' };
  assert.deepEqual(reviewScript(story).map(issue => [issue.messageId, issue.title]), [
    [story.messages[2].id, 'Repeated dialogue'],
    [story.messages[3].id, 'Confusing reply'],
    [story.messages[4].id, 'Empty message'],
  ]);
});

test('AI review rejects references outside the reviewed transcript', async () => {
  mock(() => response({ issues: [{ number: 999, title: 'Pacing', detail: 'A repeated question.', suggestion: 'Combine the questions.' }] }));
  await assert.rejects(reviewScriptWithAi(session()), /could not be matched/);
});

test('scene rewrite rejects provider changes to locked lines', async () => {
  const story = session();
  const lockedIds = new Set([story.messages[1].id]);
  mock((_, body) => {
    const input = JSON.parse(body.contents[0].parts[0].text);
    assert.equal(input.scene[0].editable, true);
    assert.equal(input.scene[1].editable, false);
    return response({ edits: [{ number: 2, text: 'An edit to the locked line.' }] });
  });
  await assert.rejects(requestSceneRewrite(story, {
    start: 1, end: 2, lockedIds, style: 'pacing', note: '',
  }), /outside the editable lines/);
});

test('selective scene application preserves structure, refuses stale drafts and refreshes quotes and audio', async () => {
  const story = session();
  story.endingType = 'to-be-continued';
  const original = story.messages[0] = { ...story.messages[0], mediaType: 'voice-note', voiceAudioUrl: 'data:original', voiceTranscript: 'Old speech' };
  story.messages[3] = { ...story.messages[3], replyTo: { targetId: original.id, senderName: original.senderName, text: original.text } };
  mock(() => response({ edits: [{ number: 1, text: 'I found a clue in the scanner.' }, { number: 2, text: 'This suggestion is unchecked.' }] }));
  const proposal = await requestSceneRewrite(story, { start: 1, end: 2, lockedIds: new Set(), style: 'natural', note: '' });
  const approved = new Set([original.id]);
  const applied = applySceneRewrite(story, proposal, approved);
  assert.ok(applied);
  assert.equal(applied.endingType, 'to-be-continued');
  assert.equal(applied.messages[0].senderId, original.senderId);
  assert.equal(applied.messages[0].id, original.id);
  assert.equal(applied.messages[1], story.messages[1]);
  assert.equal(applied.messages.at(-1), story.messages.at(-1));
  const refreshed = reviseScript(story.messages, applied.messages);
  assert.equal(refreshed[0].voiceAudioUrl, undefined);
  assert.equal(refreshed[0].voiceTranscript, 'I found a clue in the scanner.');
  assert.equal(refreshed[3].replyTo?.text, refreshed[0].text);
  assert.equal(applySceneRewrite({ ...story, endingType: 'blocked' }, proposal, approved), null);
  assert.equal(applySceneRewrite(applied, proposal, approved), null);
});

test('rehearsal resolves inclusive message IDs and rejects missing or reversed boundaries', () => {
  const messages = session().messages;
  const range = { firstId: messages[2].id, lastId: messages[4].id };
  assert.deepEqual(resolveSceneRange(messages, range), { start: 2, end: 5 });
  assert.deepEqual(resolveSceneRange(messages.slice(1), range), { start: 1, end: 4 });
  assert.deepEqual(resolveSceneRange(messages, { firstId: range.lastId, lastId: range.lastId }), { start: 4, end: 5 });
  assert.equal(resolveSceneRange(messages, { firstId: range.lastId, lastId: range.firstId }), null);
  assert.equal(resolveSceneRange(messages.filter(message => message.id !== range.lastId), range), null);
});

test('rehearsal timing keeps zero distinct from automatic and waits for the final voice note', () => {
  assert.equal(parseTimingOverride(""), undefined);
  assert.equal(parseTimingOverride("0"), 0);
  assert.equal(parseTimingOverride("1.275"), 1275);
  assert.equal(parseTimingOverride("-1"), null);
  assert.equal(parseTimingOverride("121"), null);
  assert.equal(parseTimingOverride("Infinity"), null);
  assert.equal(canRepeatScene(899, false), false);
  assert.equal(canRepeatScene(900, false), true);
  assert.equal(canRepeatScene(5000, true), false);
  assert.equal(canRepeatScene(30000, true), true);
});

const rawEpisode = () => ({
  title: "The warning",
  cast: [{ id: "a", name: "Alex", voice: "Dry and direct" }, { id: "b", name: "Sam", voice: "Quick replies" }, { id: "c", name: "Taylor", voice: "Careful questions" }],
  facts: [{ id: "secret", text: "The rent letter was sent early.", knownBy: ["a"] }],
  scenes: [
    { title: "Private warning", beat: "Alex tells Sam what happened.", platform: "whatsapp", castIds: ["a", "b"], povId: "b", reveals: ["secret"] },
    { title: "Group reaction", beat: "Sam responds in the group.", platform: "discord", castIds: ["a", "b", "c"], povId: "c", reveals: [] },
  ],
});

test("episode cuts reuse shared cast and change POV without editing source chats", () => {
  const first = session();
  const second = { ...first, id: "next-chat", title: "Another chat", platform: "discord" as const,
    participants: first.participants.map(person => ({ ...person, id: "other-" + person.id })),
    messages: first.messages.map(message => ({ ...message, senderId: "other-" + message.senderId })),
    povParticipantId: "other-ironman",
  };
  const episode = addEpisodeChat(addEpisodeChat(newEpisode(), first), second);
  assert.equal(episode.cast.length, 2);
  const clips = episode.scenes.map(scene => resolveEpisodeClip(episode, { ...scene, start: 2, end: 3 }, [first, second])!);
  assert.equal(clips[1].session.povParticipantId, "ironman");
  assert.equal(clips[1].session.messages[1].isMe, true);
  assert.equal(second.messages[1].senderId, "other-ironman");
  assert.equal(resolveEpisodeClip(episode, { ...episode.scenes[0], start: 2.5, end: 3 }, [first]), null);
  const sequence = episodePlayback(clips);
  assert.equal(sampleEpisodePlayback(sequence, sequence.scenes[1].start - 1)?.index, 0);
  assert.equal(sampleEpisodePlayback(sequence, sequence.scenes[1].start)?.index, 1);
  assert.equal(sampleEpisodePlayback(sequence, sequence.scenes[1].start)?.shown, 0);
});

test("episode plans track who knows a secret and invalidate generated continuity after a reorder", async () => {
  const raw = rawEpisode();
  const validated = validateEpisodePlan(raw);
  const draft = { ...newEpisode(), ...validated };
  assert.deepEqual([...knowledgeBefore(draft, 1).get("secret")!], ["a", "b"]);
  const reordered = { ...draft, scenes: [...draft.scenes].reverse() };
  assert.deepEqual([...knowledgeBefore(reordered, 0).get("secret")!], ["a"]);
  assert.notEqual(episodeSceneContext(draft, 1), episodeSceneContext(reordered, 0));
  assert.throws(() => validateEpisodePlan({ ...raw, scenes: raw.scenes.map(scene => ({ ...scene, povId: "unknown" })) }), /perspective/);
  mock(() => response(raw));
  const first = await planEpisode("A rent letter sets off a misunderstanding.");
  const second = await planEpisode("A rent letter sets off another misunderstanding.");
  assert.notEqual(first.cast[0].id, second.cast[0].id);
  assert.equal(first.scenes[0].povId, first.cast[1].id);
  assert.equal(first.scenes[0].reveals[0], first.facts[0].id);
});

test("episode scene generation repairs premature knowledge and preserves shared cast and the phone owner", async () => {
  const episode = { ...newEpisode(), ...validateEpisodePlan(rawEpisode()) };
  mock((_, body, attempt) => {
    const request = JSON.parse(body.contents[0].parts[0].text);
    if (attempt === 1) assert.deepEqual(request.facts[0].knownBy, ["a"]);
    else assert.match(request.correction, /before learning/);
    return response({ summary: "Alex warns Sam.", open: [], messages: [
      { speaker: "b", text: "Is there something I should know?", usesFacts: attempt === 1 ? ["secret"] : [], revealsFacts: [] },
      { speaker: "a", text: "The rent letter was sent early.", usesFacts: ["secret"], revealsFacts: ["secret"] },
      { speaker: "b", text: "That explains the date at the top.", usesFacts: ["secret"], revealsFacts: [] },
      { speaker: "a", text: "Please talk to the others.", usesFacts: [], revealsFacts: [] },
    ] });
  });
  const generated = await generateEpisodeScene(episode, 0, []);
  assert.equal(calls.length, 2);
  assert.equal(generated.povParticipantId, "b");
  assert.equal(generated.participants[0].id, "a");
  assert.equal(generated.messages[0].isMe, true);
  assert.deepEqual(generated.continuityMemory?.canonFacts, ["The rent letter was sent early."]);
});
import { guaranteedKnowledge, inspectEpisodeRoutes, resolveEpisodeRoute, reviewEpisodeRoute } from "../src/core/episodeRoutes";
import { screenshotDownload } from "../src/core/screenshotExport";

test("interactive routes preserve choice order and intersect knowledge at a join", () => {
  const base = session();
  const draft = [1, 2, 3, 4].reduce((episode, n) => addEpisodeChat(episode, { ...base, id: "route-" + n }), newEpisode());
  const [entry, left, right, join] = draft.scenes;
  const book = { ...draft, facts: [{ id: "secret", text: "A secret", knownBy: [] }], scenes: [
    { ...entry, choices: [{ id: "left", label: "Share", targetId: left.id }, { id: "right", label: "Keep private", targetId: right.id }] },
    { ...left, reveals: ["secret"], choices: [{ id: "join", label: "Continue", targetId: join.id }] },
    { ...right, choices: [{ id: "join", label: "Continue", targetId: join.id }] }, join,
  ] };
  assert.equal(resolveEpisodeRoute(book, {}).complete, false);
  assert.deepEqual(resolveEpisodeRoute(book, { [entry.id]: "left", [left.id]: "join" }).scenes.map(scene => scene.id), [entry.id, left.id, join.id]);
  assert.equal(guaranteedKnowledge(book, join.id).get("secret")?.size, 0);
  const invalid = { ...book, scenes: book.scenes.map(scene => scene.id === join.id
    ? { ...scene, choices: [{ id: "loop", label: "Go back", targetId: entry.id }] } : scene) };
  assert.match(inspectEpisodeRoutes(invalid).errors[0], /loops back/);
  const broken = { ...book, scenes: book.scenes.filter(scene => scene.id !== left.id) };
  assert.match(inspectEpisodeRoutes(broken).errors[0], /without a label or destination/);
});

test("route review catches a generated line using a fact through a trimmed or skipped reveal", () => {
  const story = session();
  const a = { ...story, id: "route-reveal", episodeFactUses: [{ messageId: story.messages[0].id, factId: "f", revealed: true }] };
  const b = { ...story, id: "route-use", episodeFactUses: [{ messageId: story.messages[0].id, factId: "f", revealed: false }] };
  const draft = addEpisodeChat(addEpisodeChat(newEpisode(), a), b);
  const episode = { ...draft, facts: [{ id: "f", text: "Private evidence", knownBy: [] }], scenes: [
    { ...draft.scenes[0], reveals: ["f"], start: 2 }, draft.scenes[1],
  ] };
  const clips = episode.scenes.map(scene => resolveEpisodeClip(episode, scene, [a, b])!);
  const alerts = reviewEpisodeRoute(episode, episode.scenes, clips);
  assert.equal(alerts.length, 2);
  assert.match(alerts[0], /omits its planned reveal/);
  assert.match(alerts[1], /before learning it/);
});

test("screenshot downloads return a single PNG directly and multi-page packs use ordered ZIP records", async () => {
  const first = { name: "01.png", blob: new Blob([Uint8Array.from([1, 2, 3])], { type: "image/png" }) };
  const second = { name: "02.png", blob: new Blob([Uint8Array.from([4, 5, 6])], { type: "image/png" }) };
  assert.equal(await screenshotDownload([first], "all.zip"), first);
  const zipped = await screenshotDownload([first, second], "all.zip");
  const data = new DataView(await zipped.blob.arrayBuffer());
  assert.equal(zipped.name, "all.zip");
  assert.equal(data.getUint32(0, true), 0x04034b50);
  assert.equal(data.getUint32(data.byteLength - 22, true), 0x06054b50);
  assert.equal(data.getUint16(data.byteLength - 12, true), 2);
});

test("forwarding copies the message and media while using the destination speaker and dropping private quote metadata", () => {
  const story = session();
  const original = { ...story.messages[0], mediaType: "image" as const, mediaUrl: "data:image/png;base64,AAA",
    replyTo: { targetId: "private", text: "Private context", senderName: "Friend" }, reactions: ["❤️"], sfx: "vine-boom" as const };
  const copied = forwardedMessage(original, story.participants[1], "09:30", story.participants[1].id);
  assert.equal(copied.text, original.text);
  assert.equal(copied.mediaUrl, original.mediaUrl);
  assert.equal(copied.forwarded, true);
  assert.equal(copied.isMe, true);
  assert.equal(copied.senderId, story.participants[1].id);
  assert.equal(copied.replyTo, undefined);
  assert.equal(copied.reactions, undefined);
  assert.equal(copied.sfx, undefined);
});

test("AI forwarding uses an earlier real message and ignores invented forwarded wording", () => {
  const input = rawStory();
  const ruled = { mode: "story" as const, min: 15, max: 18, voice: false };
  const draft = { ...input, messages: input.messages.map((line, index) => index === 1 ? { ...line, text: "invented", forwardFrom: 0 } : line) };
  const result = validateOutput(draft, ruled);
  assert.equal(result.messages[1].text, input.messages[0].text);
  assert.equal(result.messages[1].forwarded, true);
  draft.messages[1] = { ...draft.messages[1], forwardFrom: 14 };
  assert.throws(() => validateOutput(draft, ruled), /earlier message/);
});

test("canonical endings carry the actual revealed knowledge into the next episode", () => {
  const story = session();
  const episode = addEpisodeChat(newEpisode(), story);
  const fact = { id: "receipt", text: "The receipt arrived.", knownBy: [story.participants[0].id] };
  episode.facts = [fact];
  episode.scenes[0].reveals = [fact.id];
  episode.scenes[0].beat = "Everyone sees the receipt.";
  const clip = resolveEpisodeClip(episode, episode.scenes[0], [story])!;
  const season: Season = { id: "season", title: "Receipt season", episodes: [], updatedAt: 1 };
  const next = nextSeasonEpisode(canonizeEpisode(season, episode, episode.scenes, [clip]));
  assert.equal(next.seasonId, season.id);
  assert.match(next.premise, /Everyone sees the receipt/);
  assert.deepEqual(next.facts[0].knownBy, story.participants.map(person => person.id));
  assert.deepEqual(next.cast.map(person => person.id), story.participants.map(person => person.id));
});

test("the shared chat palette keeps group subtitles and message time formatting consistent", () => {
  const story = session();
  assert.notEqual(chatLook(true).header, chatLook(false).header);
  assert.notEqual(chatLook(true, "desktop").background, chatLook(true, "mobile").background);
  assert.match(conversationSubtitle({ ...story, isGroup: true }), /^2 members · /);
  assert.equal(messageClock("00:07"), "12:07 am");
  assert.equal(messageClock("20:55"), "8:55 pm");
  assert.equal(voiceClock(74.8), "1:14");
});

test("forwarded messages preserve the read beat without retyping the original message", () => {
  const previous = session().messages[0];
  const forward = { ...previous, id: "forward", isMe: false, text: "A long message from the group", forwarded: true, delayBefore: 500, typingDuration: undefined };
  const natural = computeRealisticSchedule(previous, forward, 1);
  assert.equal(natural.readPauseMs, 500);
  assert.equal(natural.typingPart1Ms + natural.typingPart2Ms + natural.isMeComposeMs, 0);
  const explicit = computeRealisticSchedule(previous, { ...forward, typingDuration: 650 }, 1);
  assert.equal(explicit.typingPart1Ms + explicit.typingPart2Ms, 650);
  const voice = computeRealisticSchedule(previous, { ...forward, mediaType: "voice-note", voiceDurationSec: 3 }, 1);
  assert.equal(voice.voicePlayMs, 3000);
});

test("wallpaper density follows the chosen viewport and respects explicit or legacy settings", () => {
  const background = { platform: "whatsapp" as const };
  const phone = wallpaperSettings(background, false);
  const desktop = wallpaperSettings(background, true, "desktop");
  assert(phone.pattern && desktop.pattern);
  assert(phone.width < desktop.width);
  assert.notEqual(phone.ink, desktop.ink);
  assert.match(wallpaperPatternStyle(phone).maskImage, /chat-illustrations/);
  assert.equal(wallpaperSettings({ ...background, wallpaperStyle: "light" }, true).ink, phone.ink);
  assert.equal(wallpaperSettings({ ...background, wallpaperStyle: "solid" }, true).pattern, false);
  assert.equal(wallpaperSettings({ ...background, wallpaperImage: "data:image/png;base64,AAA" }, true).pattern, false);
  assert.equal(wallpaperSettings({ ...background, wallpaperScale: 9 }, true).size, 1.4);
  assert.equal(wallpaperSettings({ ...background, wallpaperStrength: 0 }, false).strength, 0);
});

test("message groups handle quiet gaps and midnight, and dark labels stay readable", () => {
  const at = (time: string, senderId = "s") => ({ time, senderId, type: "chat" as const });
  assert.equal(startsMessageBurst(at("11:59 pm"), at("00:01")), false);
  assert.equal(startsMessageBurst(at("18:06"), at("6:15 pm")), true);
  assert.equal(startsMessageBurst(at("18:06"), at("18:07", "other")), true);
  const dark = chatLook(true);
  assert.notEqual(readableChatAccent("#082032", dark.incoming, dark.accent), "#082032");
  assert.equal(readableChatAccent("#e0efff", dark.incoming, dark.accent), "#e0efff");
});

test("photo ideas stay opt-in and only one relevant suggestion survives validation", () => {
  assert.equal(requestsImageBeat("Ada sends a photo of the mistaken address."), true);
  assert.equal(requestsImageBeat("Ada sends a note. Do not send a photo."), false);
  assert.equal(requestsImageBeat("A story about a photographer."), false);
  const source = rawStory();
  const output = { ...source, messages: source.messages.map((line, index) => ({
    ...line, imageIdea: index < 3 ? "A handwritten package label." : undefined,
  })) };
  const rules = { mode: "story" as const, min: 15, max: 18, voice: false };
  assert.equal(validateOutput(output, rules).messages.filter(line => line.imageIdea).length, 0);
  assert.equal(validateOutput(output, { ...rules, imageIdea: true }).messages.filter(line => line.imageIdea).length, 1);
});

test("image requests select a provider once and keep the author’s style and privacy choices", async () => {
  const common = { key: "test-token", prompt: "A paper boat on a desk", style: "comic" as const, ratio: "3:4" as const };
  assert.match(composeImagePrompt(common), /comic panel/);
  assert.doesNotMatch(composeImagePrompt(common), /Optional fictional scene context/);
  let requests = 0;
  const mockGemini: typeof fetch = async (url, init) => {
    requests++;
    assert.match(String(url), /gemini-3\.1-flash-lite-image:generateContent/);
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "test-token");
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(body.generationConfig, { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "3:4" } });
    assert.match(body.contents[0].parts[0].text, /The desk is blue/);
    return Response.json({ candidates:[{ content:{ parts:[
      { thought: true, inlineData: { mimeType:"image/jpeg", data:"AA==" } },
      { inlineData: { mimeType:"image/png", data:"AQI=" } },
    ] } }] });
  };
  const image = await requestChatImage({ ...common, provider: "gemini", context: "The desk is blue" }, undefined, mockGemini);
  assert.equal(image.type, "image/png");
  assert.deepEqual([...new Uint8Array(await image.arrayBuffer())], [1, 2]);
  assert.equal(requests, 1);
  await assert.rejects(requestChatImage({ ...common, provider: "pollinations" }, undefined, async (url, init) => {
    const endpoint = new URL(String(url));
    assert.equal(endpoint.searchParams.get("model"), "black-forest-labs/flux.1-schnell");
    assert.equal(endpoint.searchParams.get("width"), "576");
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer test-token");
    assert(!endpoint.href.includes(common.key));
    return new Response("", { status: 429 });
  }), /reached a quota/);
});
import { privateThreads, reorderStoryParts, storyParts } from "../src/core/storyParts";
import { getChatModels } from "../src/core/modelCatalog";

test("inbox threads follow their part after reorder and branches start independent stories", () => {
  const root = session();
  const next = { ...root, id: "inbox", title: "Afternoon (Part 2)", partNumber: 2, parentChatId: root.id, inboxFolder: true };
  const thread = { ...next, id: "another-contact", inboxFolder: false, inboxPartId: next.id };
  assert.deepEqual(privateThreads([root, next], next).map(chat => chat.id), [next.id]);
  const reordered = reorderStoryParts([next, root], [root, next, thread]);
  const dm = reordered.find(chat => chat.id === thread.id)!;
  assert.equal(dm.partNumber, 1);
  assert.deepEqual(storyParts(reordered, dm).map(chat => chat.id), [next.id, root.id]);
  assert.equal(reordered[0].title, "Afternoon (Part 1)");
  const branch = branchAtMessage(dm, dm.messages[0].id);
  assert.deepEqual(storyParts([...reordered, branch], branch).map(chat => chat.id), [branch.id]);
});

test("Gemini catalog paginates, drops speech models and caches per key", async () => {
  const calls: string[] = [];
  globalThis.fetch = async (url, init) => {
    const key = new Headers(init?.headers).get("x-goog-api-key")!;
    calls.push(key);
    const next = new URL(String(url)).searchParams.has("pageToken");
    const names = next ? ["gemini-demo-tts", "gemini-second"] : ["gemini-first"];
    return Response.json({models: names.map(name => ({name: "models/" + name, supportedGenerationMethods: ["generateContent"]})), nextPageToken: next ? undefined : "second"});
  };
  const key = "AIzaCatalogOne";
  assert.deepEqual((await getChatModels(key)).map(model => model.value), ["gemini-first", "gemini-second"]);
  await getChatModels(key);
  await getChatModels("AIzaCatalogTwo");
  assert.deepEqual(calls, [key, key, "AIzaCatalogTwo", "AIzaCatalogTwo"]);
});
import { screenshotOffsets } from "../src/core/screenshotPages";
import { futureReferences } from "../src/core/storyParts";
import { receiptStory } from "../src/presets/receiptStory";

test("phone screenshot offsets restart a clipped bubble and cover oversized messages without gaps", () => {
  const bubbles = [{top:10,bottom:370},{top:380,bottom:580},{top:600,bottom:3000}];
  const pages = screenshotOffsets(bubbles, 500);
  assert.equal(pages[0], 0);
  assert.equal(pages[1], 374);
  assert.equal(pages.at(-1)! + 500, 3012);
  for (const offsets of [pages, screenshotOffsets(bubbles, 500, {1:9000,2:-200})]) {
    offsets.slice(1).forEach((y,i) => { assert.ok(y > offsets[i]); assert.ok(y < offsets[i]+500); });
  }
  assert.deepEqual(screenshotOffsets([{top:8,bottom:90}],500), [0]);
});

test("a scheduled private conversation reads only the triggering group prefix", () => {
  const [group, thread] = receiptStory();
  const context = compactContext(thread,[group,thread]);
  assert.ok(context.transcript.some(row => row.id === group.messages[2].id));
  assert.ok(!context.transcript.some(row => row.id === group.messages[3].id));
  assert.deepEqual(context.transcript.at(-1)?.knownTo, thread.participants.map(person => person.id));
  const owner = group.participants[0];
  const forward = forwardedMessage(thread.messages[0],owner,"08:42",owner.id);
  assert.equal(forward.forwardedFromId,thread.messages[0].id);
  const before = {...group,messages:[forward],partNumber:1};
  const after = {...thread,inboxPartId:undefined,id:"later",partNumber:2,parentChatId:before.id};
  assert.equal(futureReferences([before,after],before)[0].source.chat.id,after.id);
});
test("a question stays with its short answer if both fit on the next screen", () => {
  const pages = screenshotOffsets([{top:0,bottom:310},{top:320,bottom:465},{top:480,bottom:525,keepWithPrevious:true},{top:535,bottom:1500}],500);
  assert.equal(pages[1],314);
});
test("a private disclosure is available to its recipient but excluded from shared group context", () => {
  const [group,dm] = receiptStory();
  dm.inboxCue!.opened = true;
  assert.ok(compactContext(group,[group,dm],"",14000,[dm.participants[1].id],true).transcript.some(row=>row.id===dm.messages[0].id));
  assert.ok(!compactContext(group,[group,dm],"",14000,group.participants.map(p=>p.id),true).transcript.some(row=>row.id===dm.messages[0].id));
});

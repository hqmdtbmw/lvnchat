import { episodePlayback, type Episode, type EpisodeClip } from "./episode";
import { conversationSubtitle, startsMessageBurst } from "./chatLook";
import { sceneChoices } from "./episodeRoutes";
import { downloadFile, fileSlug } from "./screenshotExport";

export function buildPlayerManifest(episode: Episode, clips: EpisodeClip[]) {
  const scenes = clips.flatMap(clip => {
    const scene = episode.scenes.find(item => item.id === clip.id);
    if (!scene) return [];
    const timing = episodePlayback([clip]).scenes[0];
    const { wallpaperStyle, wallpaperColor, wallpaperImage, wallpaperStrength, wallpaperScale, wallpaperBrightness } = clip.session;
    const people = new Map(clip.session.participants.map(person => [person.id, person]));
    return [{
      id: clip.id, title: clip.title, contact: clip.session.title, platform: clip.session.platform,
      group: clip.session.isGroup, subtitle: conversationSubtitle(clip.session),
      wallpaper: { wallpaperStyle, wallpaperColor, wallpaperImage, wallpaperStrength, wallpaperScale, wallpaperBrightness },
      duration: timing.end,
      lines: timing.messages.map((message, index) => ({
        at: timing.cues[index].deliver, text: message.voiceTranscript ?? message.text,
        name: people.get(message.senderId)?.name || message.senderName,
        color: people.get(message.senderId)?.color || message.color,
        burst: startsMessageBurst(timing.messages[index - 1], message),
        time: message.time, outgoing: message.isMe, notice: message.type !== "chat",
        image: message.mediaType === "image" ? message.mediaUrl : undefined,
        audio: message.mediaType === "voice-note" ? message.voiceAudioUrl : undefined,
        waveform: message.mediaType === "voice-note" ? message.voiceWaveform : undefined,
        voiceDuration: message.mediaType === "voice-note" ? message.voiceDurationSec : undefined,
        voice: message.mediaType === "voice-note", forwarded: Boolean(message.forwarded),
        quote: message.replyTo ? { name: message.replyTo.senderName, text: message.replyTo.text, color: message.replyTo.color } : undefined,
      })), choices: sceneChoices(episode, scene).map(({ id, label, targetId }) => ({ id: id || `next-${clip.id}`, label, targetId })),
      reply: scene.viewerReply?.prompt.trim() ? scene.viewerReply : undefined,
    }];
  });
  return { title: episode.title, entry: episode.scenes[0]?.id, scenes };
}

export type PlayerManifest = ReturnType<typeof buildPlayerManifest>;
export function interactiveEpisodeFile(episode: Episode, clips: EpisodeClip[]) {
  const manifest = buildPlayerManifest(episode, clips);
  // Escape data before embedding it in an HTML script element. The player uses textContent for authored text.
  const payload = JSON.stringify(manifest).replace(/</g, "\\u003c");
  const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Interactive episode</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f1efed;color:#202020;font:15px/1.45 system-ui,sans-serif}
main{width:min(100% - 24px,480px);margin:14px auto;background:white;border-radius:24px;overflow:hidden;box-shadow:0 8px 32px #0002}
header,footer{padding:12px 16px}h1{font-size:21px;margin:0}h2{font-size:15px;margin:2px 0}header p{margin:4px 0 0;color:#555}
#chat{height:min(60dvh,630px);overflow:auto;background:#efeae2;display:flex;flex-direction:column;gap:6px;padding:12px}
#chat[data-platform=discord]{background:#313338;color:#fff}#chat[data-platform=imessage]{background:#fff}
.bubble{align-self:flex-start;max-width:84%;padding:7px 10px;border-radius:14px;background:white;overflow-wrap:anywhere;white-space:pre-wrap}
#chat[data-platform=discord] .bubble{background:#3f4248}.bubble.out{align-self:flex-end;background:#d8fdd3;color:#111}.bubble.notice{align-self:center;font-size:12px}
.bubble strong,.quote{display:block;font-size:12px}.quote{border-left:2px solid #777;padding-left:6px;margin-bottom:4px}.bubble small{display:block;text-align:right;color:#777}
img,audio{display:block;max-width:100%;margin:5px 0;border-radius:8px}img{max-height:280px;object-fit:contain}
footer{display:flex;flex-wrap:wrap;gap:6px}button{border:0;border-radius:999px;padding:8px 14px;background:#ededed;color:#161616;cursor:pointer;font:inherit}
.choice{background:#252525;color:#fff}#status{margin:0;align-self:center;color:#555}button[hidden]{display:none}
</style>
<main><header><h1 id="title"></h1><h2 id="scene"></h2><p id="contact"></p></header>
<div id="chat" aria-label="Conversation" role="log"></div>
<footer><button id="start">Play scene</button><button id="skip" hidden>Show all messages</button><button id="restart">Replay episode</button><p id="status" role="status"></p><div id="choices"></div></footer></main>
<script type="application/json" id="data">${payload}</script>
<script>
const story=JSON.parse(document.getElementById('data').textContent);
const el=id=>document.getElementById(id);
const sceneMap=new Map(story.scenes.map(scene=>[scene.id,scene]));
let active,timers=[];
function cancel(){for(const timer of timers)clearTimeout(timer);timers=[]}
function textNode(tag,text,cls){const node=document.createElement(tag);node.textContent=text;if(cls)node.className=cls;return node}
function safe(value,kind){return typeof value==='string'&&(value.startsWith('https://')||value.startsWith('data:'+kind+'/'))?value:''}
function append(line){
 const row=textNode('div','',line.notice?'bubble notice':line.outgoing?'bubble out':'bubble');
 if(!line.notice)row.append(textNode('strong',line.name));
 if(line.forwarded)row.append(textNode('span','» Forwarded','quote'));
 if(line.quote)row.append(textNode('span',line.quote.name+': '+line.quote.text,'quote'));
 if(safe(line.image,'image')){const img=document.createElement('img');img.src=line.image;img.alt='Shared photo';row.append(img)}
 if(safe(line.audio,'audio')){const audio=document.createElement('audio');audio.src=line.audio;audio.controls=true;row.append(audio)}
 if(line.text)row.append(document.createTextNode(line.text));else if(line.voice)row.append(document.createTextNode('Voice note'));
 if(line.time)row.append(textNode('small',line.time));
 el('chat').append(row);el('chat').scrollTop=el('chat').scrollHeight;
}
function showChoices(choices){
 el('choices').replaceChildren();
 el('status').textContent=choices.length?'What happens next?':'You reached an ending.';
 for(const choice of choices){
  const button=textNode('button',choice.label,'choice');
  button.onclick=()=>openScene(choice.targetId);
  el('choices').append(button);
 }
}
function finish(){
 cancel();el('skip').hidden=true;el('choices').replaceChildren();
 if(active.reply){
  el('status').textContent=active.reply.prompt;
  const form=document.createElement('form'), input=document.createElement('input');
  input.required=true;input.maxLength=240;input.placeholder='Type your reply';input.setAttribute('aria-label','Your reply');
  form.append(input,textNode('button','Send reply'));
  form.onsubmit=event=>{
   event.preventDefault();
   const message=input.value.trim(), normalized=message.toLocaleLowerCase();
   if(!message)return;
   const rule=active.reply.rules.find(item=>item.keyword.trim()&&normalized.includes(item.keyword.trim().toLocaleLowerCase()));
   append({name:'You',text:message,outgoing:true});
   append({name:active.reply.speaker,text:rule?rule.response:active.reply.fallback});
   showChoices(rule?.choiceId?active.choices.filter(choice=>choice.id===rule.choiceId):active.choices);
  };
  el('choices').append(form);
 } else showChoices(active.choices);
}
function openScene(id){
 cancel();active=sceneMap.get(id);if(!active)return;
 el('chat').replaceChildren();el('choices').replaceChildren();el('chat').dataset.platform=active.platform;
 el('scene').textContent=active.title;el('contact').textContent=active.contact;el('status').textContent='';
 el('start').hidden=false;el('skip').hidden=true;
}
el('start').onclick=()=>{
 if(!active)return;
 el('start').hidden=true;el('skip').hidden=false;
 for(const line of active.lines)timers.push(setTimeout(()=>append(line),line.at));
 timers.push(setTimeout(finish,active.duration));
};
el('skip').onclick=()=>{if(!active)return;el('chat').replaceChildren();active.lines.forEach(append);finish()};
el('restart').onclick=()=>openScene(story.entry);
el('title').textContent=story.title;document.title=story.title;openScene(story.entry);
</script></html>`;
  return { name: `${fileSlug(episode.title)}-interactive.html`, blob: new Blob([html], { type: "text/html;charset=utf-8" }) };
}

export function downloadInteractiveEpisode(episode: Episode, clips: EpisodeClip[]) {
  downloadFile(interactiveEpisodeFile(episode, clips));
}

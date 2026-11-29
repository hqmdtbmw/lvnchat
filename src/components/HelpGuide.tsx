import { AudioLines, BookOpen, Clapperboard, Download, Forward, ImagePlus, Layers3, PencilLine, Play, Settings2, Users } from "lucide-react";
import "./helpGuide.css";

const guide = [
  { id: "start", title: "Start a story", icon: BookOpen, summary: "Set up a chat and choose how to write it.",
    steps: [
      "Open Studio and choose Make a story or New story. Pick AI generation, a starter, or a blank chat.",
      "Describe what triggers the conversation, who is involved, and what should change by the end. Add details like the tone, platform, direct chat or group, and desired length when they matter.",
      "For a working example, open Browse story ideas and choose Play the private receipt demo. Watch until the landlord asks for the receipt, open Ada’s private message, and try forwarding it back to the group.",
      "Drag Chat length to see the message count and estimated viewing time. Choose how many parts you plan to make. Studio generates the opening part first. After generation, click the runtime beside the part tabs to review the longest moments.",
      "Review each step and create the story. My stories opens saved chats, and the project menu lets you duplicate, rename through the editor title field, or back up a story.",
    ], tip: "Try “Two roommates find the same package outside their door, and one sends a photo of its handwritten label.”" },
  { id: "parts", title: "Continue a story in parts", icon: Layers3, summary: "Move between a group conversation and the characters’ private inboxes.",
    steps: [
      "Click + beside the part tabs. Choose Keep current format, Group chat, or One-on-one inbox. In an inbox, select the contact whose chat opens first.",
      "Describe what happens next and choose a length. Clear Generate dialogue with AI to start with an empty conversation you can write yourself.",
      "Open a group bubble’s actions and choose Schedule private message. Select a sender and write the private line. It appears in Inbox when the triggering group line arrives. Back to group returns you to that moment.",
      "Open Inbox to switch contacts. On an empty private chat, open Inbox and choose Generate this thread, or take over and send the first message.",
      "Drag a part tab or use the arrows to change its order. Review references shows quotes and forwards whose source now comes later. Open the source or preview a standalone rewrite before applying it. Export story parts opens Rehearse with the populated chats in sequence.",
    ] },
  { id: "editor", title: "Edit the transcript", icon: PencilLine, summary: "Write, find, insert, and time individual messages.", shot: "studio",
    shotAlt: "Studio showing the Transcript list next to its phone preview",
    steps: [
      "Use Transcript for the message list and Preview for the conversation. On phones, switch between them from the bottom navigation.",
      "Type directly into a transcript message. Change its speaker with the name selector and open its menu for pauses, typing duration, quoted replies, forwarding, inserts, and branching.",
      "Use Find in script to jump to matching dialogue. In Preview, right-click a bubble for its actions. Ctrl or Command + Shift + Enter adds a message, and Ctrl or Command + Enter submits the inline editor.",
      "In the preview, Take over here saves the visible conversation as a branch. Original brings you back to that message. Message actions also show the source of a quote or forward.",
      "Branch from the line where you want a different outcome. Studio saves a new story starting from that version of the conversation.",
    ], tip: "A manual pause gives a reveal room to land. Leave timing on Auto when the natural typing rhythm works." },
  { id: "cast", title: "Cast, voices, and style", icon: Users, summary: "Set the phone owner, characters, and look of the chat.",
    steps: [
      "Open Cast & Voices. Choose a character to edit their name, avatar, role, and voice. Pick a brand avatar or upload your own artwork.",
      "Choose the phone owner to decide whose messages appear on the right. In Continuity & Style, adjust the platform, theme, wallpaper, and ending.",
      "Switch the Preview between phone and desktop to see how bubbles, headers, and wallpaper will fit your export.",
    ] },
  { id: "media", title: "Upload or generate images", icon: ImagePlus, summary: "Give a character a picture at the moment the story needs it.", shot: "image",
    shotAlt: "Image dialog with a description field, style, framing, provider, and a separate send button",
    steps: [
      "Click the paperclip in Preview to create a new image message. To attach it to an existing line, open that message’s options and choose Add an image.",
      "On Upload, choose, drop, or paste a JPEG, PNG, or WebP under 12 MB. For a new line, choose who sends it and add an optional caption.",
      "On Generate, write what should be visible, pick Natural photo, Cinematic still, Illustration, Comic art, or Custom style, then choose square, portrait, or landscape.",
      "Choose Pollinations or Gemini and enter your provider key. You can include a preview of nearby dialogue if it helps the model. Generate one image, inspect it, then use Send image or Attach to message.",
      "When a story explicitly calls for a picture, look for Review image idea under that line. It opens a suggested prompt that you can edit before you generate.",
    ], tip: "Describe what the camera can see. For the lost-package story, a close-up of the label is more useful than a wide shot of the hallway." },
  { id: "forward", title: "Forward or quote a message", icon: Forward, summary: "Move the original attachment to another chat or reply in place.", shot: "forward",
    shotAlt: "Forward message dialog showing an image preview, destination, sender, and message time",
    steps: [
      "Open a message’s menu and choose Forward message. Review the original text, photo, or audio, then select the destination chat and the character who forwards it.",
      "Set the destination time or keep the suggested next minute. Turn on Open destination after forwarding to jump there, then choose Add forwarded message.",
      "To respond in the current chat, swipe a bubble to the right, use Reply in the Preview bubble menu or select an earlier message in the transcript’s reply field. This displays a quote above the new message.",
    ], tip: "Synthesize a voice note before forwarding it so the recipient hears the original speaker." },
  { id: "voice", title: "Voice notes and sound effects", icon: AudioLines, summary: "Add a spoken beat or a sound cue.",
    steps: [
      "Use Voice note on the transcript line or the microphone in Preview. Write the words to be spoken and choose a delivery such as normal, deadpan, or whispering.",
      "Use Synthesize to review the voice. In Preview, play, pause, seek, or change speed. Configure the key and voice in Provider settings when synthesis needs a provider.",
      "Open the line’s SFX selector to add a cue. Use a sound where it supports the beat, then rehearse in context.",
    ] },
  { id: "rehearse", title: "Rehearse and direct", icon: Play, summary: "Review pacing, try changes, and edit in a larger preview.",
    steps: [
      "Use Play to watch messages arrive. Rehearse lets you review a shorter range and loop a section to tune a pause or sound.",
      "The perspective prompt identifies whose phone you are watching. Choose Watch chat to play, Take over to write as that person, or Join group to enter under your own name. Connect a dialogue provider for character responses.",
      "Use Full screen for a larger Preview. Use the conversation menu or right-click a bubble to add, edit, or forward while you are there.",
      "Review a line or short range with the scene tools when a response feels flat. Keep a branch or backup before changing a sequence you want to compare.",
    ] },
  { id: "episode", title: "Build an episode and publish", icon: Clapperboard, summary: "Link chats, arrange scenes, author choices, and review a release.", shot: "episode",
    shotAlt: "Episode Studio showing the Timeline, Continuity, Generate, Rehearse, Play, and Release tabs",
    steps: [
      "Open Episode Studio from the clapperboard in the top bar. Add existing chats to Timeline or write new scene beats. Reorder scenes and set each scene’s phone owner and cast.",
      "Use Continuity to record facts and who knows them. Add choices and their destinations on the scene, then set endings. Viewer reply lets you author keyword responses and a fallback.",
      "Rehearse the selected route and use Play to test the viewer experience. Save a route as season canon if character knowledge should carry into the next episode.",
      "On Release, sign in with a verified email, create a private review version, then publish the selected version when ready. The public link plays that version. Unpublish to turn public playback off.",
    ] },
  { id: "export", title: "Export and back up", icon: Download, summary: "Choose video, screenshots, a release pack, or project JSON.", shot: "export",
    shotAlt: "Export dialog where video and screenshot formats can be selected",
    steps: [
      "Choose Export and select the output and message range. For screenshots, pick a portrait, social, or wide layout. A multi-page export downloads as a ZIP.",
      "Preview each screenshot with Previous and Next. Each PNG shows a fixed screen. A partially visible bubble reappears on the next screen, and very long bubbles continue with overlapping lines. Show earlier lines and Show later lines fine-tune a page before saving.",
      "For video, check the framing, quality, playback preview, and whether audio is included. Export renders the selected range using your chat theme.",
      "From Episode Studio → Release, build a release pack to review and download the route’s screenshots, teaser, thumbnail, caption, and interactive player.",
      "Download a project backup from the story menu. Use Import story to reopen the JSON on another browser or device.",
    ] },
  { id: "settings", title: "Provider setup and storage", icon: Settings2, summary: "Connect keys and troubleshoot failed requests.",
    steps: [
      "Open Provider settings for dialogue or voice synthesis. The image dialog has separate provider controls and can reuse a saved Gemini key when available.",
      "Paste your dialogue provider key and wait for Chat model to load. Choose a listed model, verify it, and save. Retry model list lets you request it again after an error.",
      "Gemini image generation requires billed API access. Pollinations can use available account credits. Create a key restricted to FLUX Schnell and set a spending cap in the provider’s dashboard. Check access and remaining credits after a quota error.",
      "Projects are saved in this browser. A private review or public release stores the selected version in Firebase. The admin dashboard is available to authorized accounts under Admin.",
    ] },
] as const;

export function HelpGuide() {
  return <div className="help-guide">
    <header className="site-heading help-heading">
      <div className="site-icon"><BookOpen /></div>
      <h1>LvnChat Help</h1>
      <p>From the first message to the finished story.</p>
      <a className="site-launch" href="/">Open Studio</a>
    </header>
    <div className="help-layout">
      <nav className="help-index" aria-label="Guide topics"><strong>On this page</strong>
        {guide.map(item => <a href={`#${item.id}`} key={item.id}><item.icon size={16} />{item.title}</a>)}
      </nav>
      <div className="help-sections">
        {guide.map(item => <section key={item.id} id={item.id} className="help-section" aria-labelledby={`${item.id}-heading`}>
          <header><item.icon size={22} /><div><h2 id={`${item.id}-heading`}>{item.title}</h2><p>{item.summary}</p></div></header>
          {"shot" in item && <figure>
            <a href={`/help/${item.shot}.webp`} target="_blank" rel="noreferrer" aria-label={`Open full-size screenshot of ${item.title.toLowerCase()}`}>
              <img src={`/help/${item.shot}.webp`} alt={item.shotAlt} loading="lazy" decoding="async" />
            </a>
          </figure>}
          <ol>{item.steps.map(step => <li key={step}>{step}</li>)}</ol>
          {"tip" in item && <aside><Layers3 size={16} /><p>{item.tip}</p></aside>}
        </section>)}
      </div>
    </div>
  </div>;
}

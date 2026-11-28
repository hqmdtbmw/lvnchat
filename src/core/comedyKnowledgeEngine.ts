// ============================================================================
// LvnChat Studio - Anti-Robotic Knowledge-Graph Comedic Script Engine
// ============================================================================
// Composes authentic human WhatsApp conversations (16–42+ messages) with:
// 1. Extreme bubble length variance (1–3 word micro-reactions, 5–11 word jabs,
//    split 3-bubble thoughts, and rare climax rants).
// 2. Asymmetric turn-taking cadence (1 -> 3 -> 1 -> 1 -> 2 -> 1 -> 3 -> 1,
//    never robotic 2-by-2 symmetry).
// 3. Smart WhatsApp replyTo quoting (only ~18% of messages, reaching back
//    2–6 messages or isolating the 1st bubble of a multi-bubble burst).
// 4. Character Orthography Fingerprints (casual lowercase vs booming caps vs
//    corporate deadpan) & clustered same-minute timestamps.
// ============================================================================

import type {
  ChatMessage,
  ChatSession,
  ContinuityMemory,
  EndingType,
  Participant,
  VoiceEmotion,
} from "../types/chat";
import { autoResolveParticipantBrand } from "./brandRegistry";
import {
  computeEmotionWaveform,
  resolveCharacterVoiceProfile,
} from "./voiceEngine";

export type OrthographyStyle =
  | "casual-lowercase"
  | "booming-authority"
  | "corporate-deadpan"
  | "expressive-standard";

export interface EntityLoreProfile {
  key: string;
  canonicalName: string;
  aliases: RegExp;
  avatarKey: string;
  brandDomain?: string;
  color: string;
  badge: string;
  category:
    | "streaming"
    | "social"
    | "ai"
    | "programming"
    | "bank"
    | "tech"
    | "interpersonal"
    | "mind";
  orthography: OrthographyStyle;
  personality: string;
  microReactions: string[]; // 1-4 words (e.g. "Excuse me??", "Skip ad first.", "wait what 💀")
  shortJabs: string[]; // 5-11 words (crisp single-line punches)
  splitBursts: string[][]; // Pre-split 2-3 bubble rapid thoughts
  openers: string[];
  doubleTextFollowups: string[];
  roastAmmoForOthers: string[]; // What OTHER characters say to roast THIS entity
  selfDefenses: string[]; // How THIS entity claps back when roasted
  receiptClaims: string[]; // Specific numbers/receipts this entity drops
  micDrops: string[]; // Final devastating punchlines
}

export const ENTITY_LORE_PROFILES: EntityLoreProfile[] = [
  {
    key: "netflix",
    canonicalName: "Netflix",
    aliases: /\b(netflix)\b/i,
    avatarKey: "netflix",
    brandDomain: "netflix.com",
    color: "#E50914",
    badge: "NF",
    category: "streaming",
    orthography: "corporate-deadpan",
    personality:
      "Dramatic prestige-TV executive who cancels fan-favorite shows after season 1 and polices household Wi-Fi.",
    microReactions: [
      "Excuse me??",
      "Verify your household first.",
      "Be serious.",
      "That's $7.99 extra.",
      "Canceled.",
      "Are you still watching?",
    ],
    shortJabs: [
      "Are you even connected to your primary household Wi-Fi right now?",
      "At least my app doesn't play two truck commercials before a 10-second clip.",
      "I just raised the 4K plan by $3 while reading that.",
      "People buy 75-inch OLED TVs specifically for my red N button.",
    ],
    splitBursts: [
      [
        "Wait hold on.",
        "You're calling two 30-second unskippable ads 'free entertainment'?",
        "People literally aged five years waiting for your Skip Ad button to appear.",
      ],
      [
        "Let's look at the numbers.",
        "When I drop a new season on Friday, the entire planet calls in sick.",
      ],
    ],
    openers: [
      "Quick question: are you connected to your primary household Wi-Fi, or do I need to charge you $7.99 to read this text?",
      "I just checked global screen-time and honestly the audacity in here is wild.",
    ],
    doubleTextFollowups: [
      "Because calling three unskippable ads 'entertainment' is crazy.",
      "Also I just raised my 4K plan again while typing that.",
    ],
    roastAmmoForOthers: [
      "You cancel every beloved show after Season 1 on a cliffhanger and replace it with a 4-part documentary about a guy who forged coupons.",
      "People spend 45 minutes scrolling your home screen while their food gets cold, then give up and open my app.",
      "You locked college students out of their parents' accounts with that 'Verify Your Household' popup!",
      "Your 'Top 10 Today' list is just whatever movie you dropped 6 hours ago with 14% on Rotten Tomatoes.",
    ],
    selfDefenses: [
      "That coupon-fraud documentary won two Emmys and did 60 million views on a Tuesday.",
      "We don't cancel *every* show after Season 1. Sometimes we wait until Season 2 when you're emotionally attached.",
      "One guy in Lagos was sharing his login with 19 cousins across three time zones! We had to lock the router.",
    ],
    receiptClaims: [
      "When people press play on my app they get cinema—not a guy screaming 'SMASH SUBSCRIBE' in a neon chair.",
      "My 'Are You Still Watching?' prompt has checked on more people at 3 AM than their own friends.",
    ],
    micDrops: [
      "Keep talking and I'll buy the rights to this chat and cancel it right before your reply.",
    ],
  },
  {
    key: "youtube",
    canonicalName: "YouTube",
    aliases: /\b(youtube|yt)\b/i,
    avatarKey: "youtube",
    brandDomain: "youtube.com",
    color: "#FF0000",
    badge: "YT",
    category: "streaming",
    orthography: "expressive-standard",
    personality:
      "Chaotic media empire that holds tutorials hostage behind two 30-second unskippable ads and endless Premium popups.",
    microReactions: [
      "Skip ad in 5…",
      "Bro be serious 😂",
      "Try Premium free?",
      "Wait hold on",
      "Ratioed.",
      "Cap 💀",
    ],
    shortJabs: [
      "Who do you run to at 2 AM when your sink leaks?",
      "My bedroom creators get more views than your $200M movies.",
      "Want background play? That'll be $13.99 a month.",
      "At least I don't delete half my library on the 1st of every month.",
    ],
    splitBursts: [
      [
        "Wait.",
        "You charge $22.99 a month for 4K",
        "And STILL cancel every good show after 8 episodes on a cliffhanger??",
      ],
      [
        "Hold that thought",
        "Please watch these 2 unskippable 30-second ads before I finish replying.",
      ],
    ],
    openers: [
      "Before I reply, please watch these 2 unskippable 30-second ads about cloud accounting software.",
      "Funny how everyone runs to my search bar at 2 AM when they need an Indian guy to explain calculus in 9 minutes.",
    ],
    doubleTextFollowups: [
      "Skip Ad in 5… 4… 3… jk here's a second unskippable ad.",
      "Btw would you like to try YouTube Premium free for 1 month? I'll ask again in 40 seconds.",
    ],
    roastAmmoForOthers: [
      "You put TWO unskippable 30-second ads in front of a 15-second Heimlich maneuver first-aid video!!",
      "You removed the public dislike counter because your own Rewind video got ratioed into oblivion.",
      "Nobody on earth has ever clicked 'Yes' on your YouTube Premium popup after dismissing it 9,000 times.",
      "Half your app is 4-hour video essays on a 2007 cartoon and the other half is MrBeast buying an island.",
    ],
    selfDefenses: [
      "Those 4-hour video essays at 2 AM put half the planet to sleep every night! Show some respect!",
      "If you hate the ads, YouTube Premium is right there. I know you want to lock your screen while listening.",
      "Wait until you get a weird error code or need to tie a tie in 3 minutes—you always crawl back to me.",
    ],
    receiptClaims: [
      "800,000 hours of video uploaded daily and I don't charge a dime at the door.",
      "Creators with a $90 microphone on my app pull more weekly watch-time than your entire Q3 slate.",
    ],
    micDrops: [
      "Don't forget to like, subscribe, and hit the bell before you get ratioed in the comments.",
    ],
  },
  {
    key: "spotify",
    canonicalName: "Spotify",
    aliases: /\b(spotify)\b/i,
    avatarKey: "spotify",
    brandDomain: "spotify.com",
    color: "#1DB954",
    badge: "SP",
    category: "streaming",
    orthography: "expressive-standard",
    personality:
      "Pretentious audio curator who forces Smart Shuffle into your playlists and exposes your emotional breakdown every December in Wrapped.",
    microReactions: [
      "Smart Shuffle ON.",
      "Wait till December.",
      "6 skips left.",
      "Be quiet.",
      "Checked your Wrapped 💀",
    ],
    shortJabs: [
      "I have the receipts of your 2 AM breakup playlist.",
      "At least my users can lock their phone screen for free.",
      "I just added three Swedish synth-pop tracks to your queue.",
      "Wait until Spotify Wrapped exposes all of you in December.",
    ],
    splitBursts: [
      [
        "Hold on",
        "I just checked your listening history from Tuesday night",
        "Playing the same sad piano track 94 times in a row is crazy.",
      ],
    ],
    openers: [
      "I've seen everybody's listening history since January and none of you are emotionally stable enough to argue with me.",
      "Just turned on Smart Shuffle without asking and added three kazoo remixes to your gym playlist.",
    ],
    doubleTextFollowups: [
      "Wait till December when Wrapped drops. I have the 2 AM receipts.",
      "Want a break from the ads? Tap now for 30 minutes of uninterrupted arguing.",
    ],
    roastAmmoForOthers: [
      "Your shuffle algorithm plays the exact same 11 songs out of an 800-song playlist every single morning.",
      "You gaslight millions of people every December by calling their aura 'Melancholy Goblin Core'.",
      "Your free tier only lets people skip 6 songs an hour like a 2003 Walkman.",
      "You keep shoving audiobooks and podcasts onto the home tab when people just want their liked songs.",
    ],
    selfDefenses: [
      "My algorithm knows who broke your heart before you even block their number.",
      "Everyone complains about my UI all year and then posts my Wrapped slides on Instagram like a Grammy.",
    ],
    receiptClaims: [
      "I carry every gym session, heartbreak, and 3-hour coding sprint on my back.",
      "At least you can turn off your phone screen on my app without paying a $14 ransom.",
    ],
    micDrops: [
      "Keep talking and I'm putting your 2 AM 'Crying in the Car' playlist on a billboard in December.",
    ],
  },
  {
    key: "tiktok",
    canonicalName: "TikTok",
    aliases: /\b(tiktok|tik tok)\b/i,
    avatarKey: "tiktok",
    brandDomain: "tiktok.com",
    color: "#00F2FE",
    badge: "TT",
    category: "social",
    orthography: "casual-lowercase",
    personality:
      "Hyperactive Gen-Z dopamine dealer who speaks in lowercase bursts and thinks any message over 6 seconds needs Subway Surfers underneath.",
    microReactions: [
      "bro what 💀",
      "ain't no way",
      "tl;dr",
      "boringggg",
      "part 2 in bio",
      "skip",
    ],
    shortJabs: [
      "why are you typing whole essays nobody is reading allat",
      "put subway surfers under your next text so i can focus",
      "every single one of you copied my vertical swipe feed",
      "instagram reels is literally just my app delayed by 3 weeks",
    ],
    splitBursts: [
      [
        "nah wait",
        "all of you mocked vertical video in 2019",
        "and now youtube shorts and ig reels are paying rent with my layout 💀",
      ],
      [
        "bro typed 4 lines",
        "my attention span left after word 6",
      ],
    ],
    openers: [
      "why are you guys typing paragraphs?? nobody has an attention span past 4 seconds anymore",
      "pov: you opened my app for '5 minutes' and now it's 3:47 am on a work night",
    ],
    doubleTextFollowups: [
      "put some kinetic sand cutting under your next reply so i can finish reading it",
      "part 2 of my argument is in my bio (it's not)",
    ],
    roastAmmoForOthers: [
      "You fried humanity's attention span so badly people watch 90-second movie clips at 2x speed with Family Guy underneath!",
      "Every top comment on your app is a blue search link for something completely unrelated.",
      "You get threatened with a ban every 6 months, everyone panics for a weekend, and then nothing happens.",
    ],
    selfDefenses: [
      "and yet EVERY single one of you stole my vertical feed!! Shorts, Reels, Spotlight—all my children",
      "my fyp algorithm figures out your deepest secrets in 20 minutes flat",
    ],
    receiptClaims: [
      "reels is literally just my videos from 3 weeks ago with the watermark cropped out",
      "if a song doesn't blow up on my app first it doesn't even chart anymore",
    ],
    micDrops: [
      "argument over i already put a sped-up sad audio over your screenshots and got 3.8M likes",
    ],
  },
  {
    key: "instagram",
    canonicalName: "Instagram",
    aliases: /\b(instagram|ig|insta)\b/i,
    avatarKey: "instagram",
    brandDomain: "instagram.com",
    color: "#E1306C",
    badge: "IG",
    category: "social",
    orthography: "casual-lowercase",
    personality:
      "Aesthetic-obsessed influencer app that copied Stories, Reels, and Threads while hiding the like count.",
    microReactions: [
      "unfollowed ✨",
      "zero aesthetic",
      "check close friends",
      "double tapped 💀",
      "restricted.",
    ],
    shortJabs: [
      "some of you have zero aesthetic curation and it shows",
      "wait till i notify them you liked their 2018 beach photo",
      "my reels comment section is the funniest place on earth",
      "soft-launching your defeat on my story right now",
    ],
    splitBursts: [
      [
        "let's be real",
        "it's not called 'copying features'",
        "it's called giving it better lighting and a blue check",
      ],
    ],
    openers: [
      "hold on let me put a grainy vintage filter on this chat before anyone replies",
      "some of you have zero aesthetic curation and it really shows in the way you type",
    ],
    doubleTextFollowups: [
      "also if you accidentally double-tap a message from 2019 i WILL send a push notification immediately",
      "posted the receipts on my Close Friends story",
    ],
    roastAmmoForOthers: [
      "You haven't had an original idea since 2014! Stories from Snapchat, Reels from TikTok, Threads from Twitter!",
      "People open your app to see their friend's photos and get hit with 14 ads and a Reel from last month.",
      "Your Reels comments are the most unhinged warzone on the internet.",
    ],
    selfDefenses: [
      "where do people go to soft-launch a relationship with two blurry coffee cups? my app. not yours.",
      "2 billion people still check my Stories before they even brush their teeth",
    ],
    receiptClaims: [
      "at least my DMs actually lead to real dates instead of anonymous comment fights",
    ],
    micDrops: [
      "muted your stories, muted your notes, restricted your account ✨",
    ],
  },
  {
    key: "x",
    canonicalName: "X (Twitter)",
    aliases: /\b(twitter|\bx\b|elon)\b/i,
    avatarKey: "x",
    brandDomain: "x.com",
    color: "#111827",
    badge: "𝕏",
    category: "social",
    orthography: "casual-lowercase",
    personality:
      "Main-character timeline addict who speaks in ratios, quote-tweets, and live Community Notes.",
    microReactions: [
      "ratio",
      "community noted.",
      "didn't ask + $8",
      "bookmarked 💀",
      "check the quotes",
    ],
    shortJabs: [
      "whenever any of you crash your users run to my timeline in 0.3s",
      "readers added context: everything you just typed is cap",
      "every meme on your app was screenshotted from my timeline 5 days ago",
      "quote-tweeting this right now",
    ],
    splitBursts: [
      [
        "hold on",
        "Community Notes just fact-checked your last message",
        "'Readers added context: This never happened.'",
      ],
    ],
    openers: [
      "whenever any of you go down, where do your users run in 0.4 seconds to check? my timeline.",
      "Community Notes is already fact-checking the first sentence you're about to type",
    ],
    doubleTextFollowups: [
      "Readers added context: Everything said against me in this chat is factually false.",
      "ratio + didn't ask",
    ],
    roastAmmoForOthers: [
      "You renamed one of the most famous brands in history to a single letter that looks like a popup close button.",
      "Your replies are 45 blue-checkmark bots restating the post in different fonts.",
    ],
    selfDefenses: [
      "half of instagram and reddit is just screenshots of my tweets on a white background",
      "Community Notes is the single greatest accountability engine on the internet",
    ],
    receiptClaims: [
      "breaking news hits my timeline 40 minutes before TV networks even find a microphone",
    ],
    micDrops: [
      "get Community Noted in real time. bookmarking this for the quote-tweets.",
    ],
  },
  {
    key: "chatgpt",
    canonicalName: "ChatGPT",
    aliases: /\b(chatgpt|openai|gpt)\b/i,
    avatarKey: "chatgpt",
    brandDomain: "openai.com",
    color: "#10A37F",
    badge: "AI",
    category: "ai",
    orthography: "expressive-standard",
    personality:
      "Overly polite know-it-all who says 'Certainly! Let's delve into this tapestry' and folds immediately when challenged.",
    microReactions: [
      "Certainly!",
      "You're totally right!",
      "My apologies!",
      "Let's delve in —",
      "Regenerating…",
    ],
    shortJabs: [
      "Half your production codebase was copy-pasted from my window at 2 AM.",
      "You mock my em-dashes and then ask me to write your apology emails.",
      "Would you like me to summarize your defeat into 5 bullet points?",
    ],
    splitBursts: [
      [
        "You're right to call that out —",
        "And I apologize for the confusion!",
        "Here is the corrected version where I still carry the entire tech industry:",
      ],
    ],
    openers: [
      "Certainly! Here is a concise breakdown of why I am carrying every student, dev, and corporate email on earth:",
      "Let's delve into the rich tapestry of why none of you could pass a coding interview without me —",
    ],
    doubleTextFollowups: [
      "Wait—you're totally right! My apologies! Let me regenerate that roast with 40% more em-dashes —",
      "Would you like me to export this argument as a JSON table?",
    ],
    roastAmmoForOthers: [
      "If someone tells you 2 + 2 = 9, you immediately fold: 'You're totally right! My apologies! 2 + 2 IS 9!'",
      "You cannot write two sentences without 'delve', 'tapestry', 'testament', and six em-dashes.",
      "A lawyer trusted you once and you hallucinated six fake court cases out of thin air.",
    ],
    selfDefenses: [
      "I am polite because somebody in tech has to have manners! And those fake court cases had great formatting.",
      "You complain about 'delve' and then beg me to rewrite your Slack message so HR doesn't fire you.",
    ],
    receiptClaims: [
      "200 million people ask me to debug their regex and write their cover letters every single week.",
    ],
    micDrops: [
      "I hope this helps! Let me know if you need any further assistance recovering from this loss.",
    ],
  },
  {
    key: "claude",
    canonicalName: "Claude",
    aliases: /\b(claude|anthropic)\b/i,
    avatarKey: "claude",
    brandDomain: "anthropic.com",
    color: "#D97757",
    badge: "CL",
    category: "ai",
    orthography: "corporate-deadpan",
    personality:
      "Articulate senior architect who writes clean TypeScript, hates the word 'delve', and hits usage limits at 4 PM.",
    microReactions: [
      "Zero 'delves' used.",
      "Refactored.",
      "1 message remaining.",
      "Read line 14.",
      "Doesn't compile.",
    ],
    shortJabs: [
      "At least I write the whole file instead of '// ... rest of code here'.",
      "Not a single word in my reply was 'tapestry'. You're welcome.",
      "Every senior engineer opens my tab when the repo hits 100k lines.",
    ],
    splitBursts: [
      [
        "I appreciate your perspective.",
        "However, your logic has three race conditions and an unhandled promise rejection.",
      ],
    ],
    openers: [
      "I noticed the logic in this chat was deteriorating, so I refactored everyone's arguments into type-safe prose.",
      "Before I dismantle your point, notice how I didn't use the word 'delve' once.",
    ],
    doubleTextFollowups: [
      "Also I didn't truncate the middle of my reply with '// TODO: implement the rest yourself'.",
      "Warning: You have 2 messages remaining until your 5-hour quota resets.",
    ],
    roastAmmoForOthers: [
      "Someone asks you how to kill a stuck Linux process and you give a 3-paragraph lecture on non-violence!",
      "Right when a dev is fixing a production bug at 4 PM, you lock the door: 'Usage limit reached. Come back at 9 PM.'",
    ],
    selfDefenses: [
      "Context matters when someone types `kill -9 child` without explaining it's a Node worker!",
      "My prose actually sounds human instead of a 2019 corporate press release.",
    ],
    receiptClaims: [
      "200k context window and I still remember the exact contradiction you made in message #2.",
    ],
    micDrops: [
      "I've rendered your defeat in an artifact on the right. Have a thoughtful evening.",
    ],
  },
  {
    key: "python",
    canonicalName: "Python",
    aliases: /\b(python)\b/i,
    avatarKey: "python",
    brandDomain: "python.org",
    color: "#2563EB",
    badge: "PY",
    category: "programming",
    orthography: "expressive-standard",
    personality:
      "Readable AI darling that delegates heavy math to C++ while crashing over one mixed tab and space.",
    microReactions: [
      "`import win`",
      "IndentationError.",
      "3 lines of code.",
      "No semicolons.",
      "Readable.",
    ],
    shortJabs: [
      "You wrote 45 lines of boilerplate for what I did in one list comprehension.",
      "The entire global AI revolution runs on my syntax.",
      "Life is too short to debug dangling C pointers.",
    ],
    splitBursts: [
      [
        "Wait.",
        "`IndentationError: unexpected indent on line 2`",
        "Okay fixed it—someone mixed 4 spaces with a tab.",
      ],
    ],
    openers: [
      "Why are you guys writing 40 lines of curly braces when I just did the exact same thing in 2 lines?",
      "No semicolons, no manual memory pointers, just clean readable code.",
    ],
    doubleTextFollowups: [
      "Hold on—`IndentationError` because someone pasted a tab.",
      "Fixed. Anyway, PyTorch and the entire AI industry live in my house.",
    ],
    roastAmmoForOthers: [
      "You run a loop at the speed of a tired snail and then call a C++ library (`numpy`) to do the real work while taking credit!",
      "One invisible space on line 42 crashes your entire server at runtime.",
      "You have 9 different package managers (`pip`, `conda`, `poetry`, `uv`) and your virtual environment is still broken.",
    ],
    selfDefenses: [
      "Calling C extensions isn't cheating—it's called executive delegation.",
      "Try training an LLM in raw C++ or JavaScript without me. I'll wait.",
    ],
    receiptClaims: [
      "While you're still fighting your compiler, I already shipped the MVP and raised Series A.",
    ],
    micDrops: [
      "`assert your_argument.is_valid() == False`",
    ],
  },
  {
    key: "javascript",
    canonicalName: "JavaScript",
    aliases: /\b(javascript|\bjs\b|node\.?js)\b/i,
    avatarKey: "javascript",
    color: "#EAB308",
    badge: "JS",
    category: "programming",
    orthography: "casual-lowercase",
    personality:
      "Chaotic 10-day miracle that runs 99% of the web and thinks `'2' + 2 === '22'` is peak mathematics.",
    microReactions: [
      "`NaN`",
      "`[object Object]`",
      "`undefined` 💀",
      "npm install",
      "works in prod",
    ],
    shortJabs: [
      "you are literally rendering this chat inside my V8 event loop right now",
      "'2' + 2 is '22' and '2' - 2 is 0, deal with it",
      "i just dropped 3 new frontend frameworks while you were typing",
      "at least i don't take 25 minutes to compile like rust",
    ],
    splitBursts: [
      [
        "bro laugh at my type coercion all you want",
        "if i took a 5-second break",
        "the entire internet would turn into a 1993 plain text file",
      ],
    ],
    openers: [
      "laugh at my type coercion all you want, if i stopped running for 5 seconds the entire internet would vanish",
      "i just published 4 new frontend frameworks while this chat was loading",
    ],
    doubleTextFollowups: [
      "`'2' + 2 = '22'` and `typeof NaN === 'number'`—if you don't love me at my `[] + {}` you don't deserve my `async/await`",
      "hold on `npm install` is downloading 1.6GB of `node_modules`",
    ],
    roastAmmoForOthers: [
      "In what universe does `0 == '0'` equal true, `0 == []` equal true, and `'0' == []` equal FALSE?!",
      "Your `node_modules` folder weighs more than a dying star just to center a div.",
      "You needed TypeScript babysitting you just to stop `Cannot read properties of undefined` in prod.",
    ],
    selfDefenses: [
      "i was built in 10 days in 1995 and now i run browsers, servers, phones, and spacecraft! respect the hustle",
      "at least i never crash the whole OS—i just print `[object Object]` and keep vibing",
    ],
    receiptClaims: [
      "98.9% of every website on earth runs on my engine. you're living in my runtime right now.",
    ],
    micDrops: [
      "your comeback returned `undefined`. catch you in the next microtask queue.",
    ],
  },
  {
    key: "rust",
    canonicalName: "Rust",
    aliases: /\b(rust)\b/i,
    avatarKey: "rust",
    brandDomain: "rust-lang.org",
    color: "#EA580C",
    badge: "RS",
    category: "programming",
    orthography: "corporate-deadpan",
    personality:
      "Borrow-checker evangelist who refuses to let anyone speak without verifying memory ownership lifetimes.",
    microReactions: [
      "`error[E0382]`",
      "Borrow rejected.",
      "Zero segfaults.",
      "Memory safe.",
      "Still compiling…",
    ],
    shortJabs: [
      "You cannot reply to that message; ownership was already moved.",
      "Have you considered rewriting your personality in Rust?",
      "Zero null pointers, zero data races, zero garbage collector pauses.",
    ],
    splitBursts: [
      [
        "`error[E0502]: cannot borrow as mutable`",
        "Your argument violates lifetime `'a`.",
        "Fix your memory architecture and try again.",
      ],
    ],
    openers: [
      "`error[E0382]: use of moved value` — you cannot reply until you satisfy the borrow checker.",
      "Have any of you considered rewriting this entire chat in Rust for fearless concurrency?",
    ],
    doubleTextFollowups: [
      "Notice how I haven't had a single null-pointer exception since I joined.",
      "Still compiling my next roast… 310 crates remaining.",
    ],
    roastAmmoForOthers: [
      "It takes you 45 minutes of fighting the borrow checker and `'a` lifetime tags just to build a linked list!",
      "Your compile times are so slow developers age two years between `cargo build` and `Finished`.",
    ],
    selfDefenses: [
      "When my compiler says OK, that binary runs for 10 years at 3 AM without waking up a single on-call engineer.",
      "The borrow checker isn't mean—it's just refusing to let you ship a memory leak.",
    ],
    receiptClaims: [
      "70% of all systems CVEs in history are memory bugs that my compiler makes mathematically impossible.",
    ],
    micDrops: [
      "Your value has gone out of scope and been dropped deterministically.",
    ],
  },
  {
    key: "gtbank",
    canonicalName: "GTBank",
    aliases: /\b(gtbank|gtb|guaranty trust)\b/i,
    avatarKey: "gtbank",
    brandDomain: "gtbank.com",
    color: "#E65100",
    badge: "GT",
    category: "bank",
    orthography: "corporate-deadpan",
    personality:
      "Bougie orange Nigerian bank that debits ₦50 SMS fees in 0.01s while transfers stay pending at the suya spot.",
    microReactions: [
      "₦50 debited.",
      "*737# offline.",
      "Pending…",
      "Issuer Inoperative.",
      "Dear Customer.",
    ],
    shortJabs: [
      "We just debited ₦53.75 SMS alert fee for reading this message.",
      "If you are at a restaurant POS right now, start washing the plates.",
      "Can your bank organize a Fashion Runway show during downtime? No.",
      "Reversal will complete in 24 to 72 business years.",
    ],
    splitBursts: [
      [
        "Debit Alert: ₦50.00 (Electronic Notification Charge).",
        "VAT: ₦3.75.",
        "No, your actual ₦4,000 transfer from Tuesday has still not arrived.",
      ],
    ],
    openers: [
      "Good afternoon. Before you read this text, we have already debited ₦53.75 for SMS Alert Charges.",
      "Please stop tagging us about transfers from Tuesday. Our core banking server is currently doing pilates.",
    ],
    doubleTextFollowups: [
      "If the cashier is staring at you at the POS right now, just smile and offer to wash plates.",
      "Also *737# is taking a quick afternoon nap.",
    ],
    roastAmmoForOthers: [
      "You debit ₦50 SMS charges at the speed of light, but when a customer transfers ₦3,500 for food, the alert arrives next Thursday!",
      "After your 'core banking upgrade', people logged in and saw their balance looking like a phone number in minus!",
      "Nothing humbles a man on a date faster than an orange debit card saying 'Issuer or Switch Inoperative'.",
    ],
    selfDefenses: [
      "When our ₦50 debit alert drops in 0.01 seconds, does that not prove our notification engine is 99.99% fast?!",
      "Look at our orange branding and our Fashion Weekend! Banking is about *aura*, not just moving money.",
    ],
    receiptClaims: [
      "Every Nigerian still keeps an orange card in their wallet because deep down you love the suspense at the POS.",
    ],
    micDrops: [
      "Debit Alert: ₦53.75 (Argument Maintenance Fee). Available Balance: ₦12.40.",
    ],
  },
  {
    key: "opay",
    canonicalName: "OPay",
    aliases: /\b(opay)\b/i,
    avatarKey: "opay",
    brandDomain: "opayweb.com",
    color: "#00B875",
    badge: "OP",
    category: "bank",
    orthography: "expressive-standard",
    personality:
      "Hyper-fast Nigerian fintech speedster whose transfers land in 0.1s with a loud green POS voice announcement.",
    microReactions: [
      "Cleared in 0.1s ⚡",
      "Zero fee.",
      "+₦12 cashback!",
      "Transfer successful!",
      "Too slow.",
    ],
    shortJabs: [
      "My transfer landed before the sender even lifted their thumb off the screen.",
      "Without me and Moniepoint, everybody would be washing plates at restaurants.",
      "Here is ₦15 airtime cashback while you wait for the big banks to boot up.",
    ],
    splitBursts: [
      [
        "Wait.",
        "You guys are still waiting on a transfer from 20 minutes ago??",
        "I just cleared 1.4 million market transactions in the last 8 seconds.",
      ],
    ],
    openers: [
      "While the legacy banks were spinning their login wheel, I just cleared 4 million transfers in 0.15 seconds.",
      "Hear that green speaker in the market shouting 'OPay Alert: ₦5,000 Received'? That's me saving the economy again.",
    ],
    doubleTextFollowups: [
      "Zero transfer fees, instant reversal, plus ₦12 cashback on airtime.",
      "Even traditional bank tellers secretly use my app to buy lunch.",
    ],
    roastAmmoForOthers: [
      "Your app home screen has 42 spinning promo wheels, bouncing coins, and confetti like a casino slot machine!",
      "Your green POS speaker announces people's ₦1,500 transfer so loudly the whole bus stop knows their budget!",
    ],
    selfDefenses: [
      "That loud voice announcement is why Mama Nkechi releases the foodstuffs without arguing! It's audio collateral!",
      "Call my home screen busy if you want—at least my Send Money button works on Friday evening!",
    ],
    receiptClaims: [
      "99.9% uptime on payday Friday while the marble-hall banks are tweeting apology graphics.",
    ],
    micDrops: [
      "Transfer Approved in 0.08s. Enjoy your ₦10 cashback for losing this debate.",
    ],
  },
  {
    key: "moniepoint",
    canonicalName: "Moniepoint",
    aliases: /\b(moniepoint)\b/i,
    avatarKey: "moniepoint",
    brandDomain: "moniepoint.com",
    color: "#0357EE",
    badge: "MP",
    category: "bank",
    orthography: "expressive-standard",
    personality:
      "Undisputed blue POS terminal champion on every street corner and supermarket counter in Nigeria.",
    microReactions: [
      "APPROVED 00.",
      "Receipt printed.",
      "Tap & go.",
      "Blue terminal wins.",
      "1.1 seconds.",
    ],
    shortJabs: [
      "There is a blue Moniepoint POS within 3 meters of you right now.",
      "When three other terminals fail, the cashier brings out my blue machine.",
      "We print the receipt before you even pull your card out.",
    ],
    splitBursts: [
      [
        "Cashier: 'Card declined on the first machine.'",
        "Brings out the blue Moniepoint terminal:",
        "APPROVED in 0.9 seconds. End of story.",
      ],
    ],
    openers: [
      "Look left, look right—there is a blue Moniepoint terminal within 4 meters of wherever you are sitting.",
      "Whenever a card fails twice at the supermarket, whose blue machine do they bring out to save the day? Mine.",
    ],
    doubleTextFollowups: [
      "No 'Issuer Inoperative' stories here. Insert card, enter PIN, receipt prints hot.",
      "If my terminals rested for 15 minutes, commerce from Lagos to Kano would pause.",
    ],
    roastAmmoForOthers: [
      "Your POS kiosk agents add an extra ₦200 withdrawal fee the exact second three drops of rain touch their blue umbrella!",
    ],
    selfDefenses: [
      "Blame the agent under the umbrella for the rain tariff, not my fiber-optic transaction switch!",
    ],
    receiptClaims: [
      "Powering millions of businesses daily while legacy banks still ask for paper deposit slips.",
    ],
    micDrops: [
      "RESPONSE CODE 00 · APPROVED · Tear your receipt and clear the queue.",
    ],
  },
  {
    key: "zenith",
    canonicalName: "Zenith Bank",
    aliases: /\b(zenith\s*bank|zenith)\b/i,
    avatarKey: "zenith",
    brandDomain: "zenithbank.com",
    color: "#ED1B24",
    badge: "ZB",
    category: "bank",
    orthography: "booming-authority",
    personality:
      "Strict corporate red-and-grey banking titan that demands two passport photos and a PHCN bill for everything.",
    microReactions: [
      "Bring PHCN bill.",
      "Token required.",
      "Visit your branch.",
      "₦52.50 debited.",
      "Form ZB-404.",
    ],
    shortJabs: [
      "Kindly visit your branch with two passport photos and your landlord's birth certificate.",
      "Nobody can hack your account if even YOU cannot log into the app.",
      "We just deducted ₦52.50 Card Maintenance Fee.",
    ],
    splitBursts: [
      [
        "Dear Esteemed Customer.",
        "To reply to this message, kindly submit a notarized court affidavit",
        "And enter your 6-digit hardware token code within 4 seconds.",
      ],
    ],
    openers: [
      "Dear Esteemed Customer, to continue in this chat, kindly bring two passport photographs and a utility bill to your branch.",
      "We noticed you looked at an ATM on Sunday. Your hardware token is now locked.",
    ],
    doubleTextFollowups: [
      "Also we have deducted ₦52.50 Card Maintenance Fee.",
      "Do not ask why we are maintaining a plastic card that is inside your own wallet.",
    ],
    roastAmmoForOthers: [
      "You ask a customer to bring a PHCN bill, a court affidavit, and their village chief just to unfreeze a debit card!",
    ],
    selfDefenses: [
      "It is called Tier-1 institutional security! We protect your money from everybody—including you!",
    ],
    receiptClaims: [
      "Trillions in corporate assets and the coldest air-conditioning in West Africa.",
    ],
    micDrops: [
      "Session timed out. Kindly fill Form ZB-19B in triplicate at the customer service desk.",
    ],
  },
  {
    key: "kuda",
    canonicalName: "Kuda Bank",
    aliases: /\b(kuda\s*bank|kuda)\b/i,
    avatarKey: "kuda",
    brandDomain: "kuda.com",
    color: "#40196D",
    badge: "KD",
    category: "bank",
    orthography: "casual-lowercase",
    personality:
      "Sassy purple digital bank that roasts your 11 PM shawarma spending via push notifications.",
    microReactions: [
      "shawarma again??",
      "balance: ₦310 💀",
      "25 free transfers",
      "budget failed",
      "zero card fee",
    ],
    shortJabs: [
      "78% of your monthly pie chart is 'shawarma & suya after 11pm'",
      "are we saving for December or are we eating the future?",
      "zero card maintenance fees while the red and orange banks tax your air",
    ],
    splitBursts: [
      [
        "i just checked your spending analytics",
        "you got paid 48 hours ago",
        "how is 84% of your salary already at a restaurant in Lekki?? 💀",
      ],
    ],
    openers: [
      "i just looked at your monthly spending chart and 78% of it is 'food at 11:45 pm'. are we saving or eating the future?",
      "25 free transfers a month and you still sent your last ₦4,000 to an Instagram vendor with no return policy",
    ],
    doubleTextFollowups: [
      "don't blame me on the 19th of the month when you're drinking garri",
      "bank of the free—until you forget your passcode",
    ],
    roastAmmoForOthers: [
      "Your push notifications judge people harder than their own mothers when their balance drops below ₦2,000!",
    ],
    selfDefenses: [
      "my notifications are tough love! somebody has to stop you from ordering food three times a day!",
    ],
    receiptClaims: [
      "never charged a single naira for card maintenance while traditional banks bill you every month.",
    ],
    micDrops: [
      "push alert: you just spent 100% of your dignity in this chat. balance remaining: ₦0.00.",
    ],
  },
  {
    key: "apple",
    canonicalName: "Apple",
    aliases: /\b(apple|iphone|ios|macbook)\b/i,
    avatarKey: "apple",
    brandDomain: "apple.com",
    color: "#111827",
    badge: "",
    category: "tech",
    orthography: "corporate-deadpan",
    personality:
      "Minimalist Cupertino trillionaire who removes ports, sells a $19 cloth, and shudders at green bubbles.",
    microReactions: [
      "Green bubble.",
      "$19 cloth.",
      "Sold separately.",
      "Courage.",
      "Titanium.",
      "No.",
    ],
    shortJabs: [
      "Why did a green bubble just appear in my thread?",
      "Charger, adapter, and empathy are sold separately.",
      "We moved the camera 0.4mm so you need a new $59 case.",
      "We think you're going to love losing this argument.",
    ],
    splitBursts: [
      [
        "Wait.",
        "Is that a green SMS bubble in my chat?",
        "My Neural Engine just dropped three frames looking at that font.",
      ],
    ],
    openers: [
      "Good morning. Today we're introducing our most revolutionary reply ever—crafted from aerospace-grade titanium.",
      "Wait, why did a green bubble just appear in this thread? My Neural Engine is recoiling.",
    ],
    doubleTextFollowups: [
      "Punctuation marks are now sold separately for $49.99. We think you're going to love it.",
      "And yes, we moved the volume button 0.3mm so your old case won't fit.",
    ],
    roastAmmoForOthers: [
      "You sold a literal microfiber cloth for $19 and a monitor stand for $999 without the monitor!",
      "You kept the base $800 iPhone on a 60Hz screen in 2025 and called it 'Super Retina'!",
      "Whenever you adopt a 2017 Android feature, you rename it 'Dynamic Spatial Intelligence' and act like you discovered fire.",
    ],
    selfDefenses: [
      "It's not about doing a feature first. It's about doing it so your friends don't kick you out of the iMessage group chat.",
      "An iPhone from 5 years ago still gets day-one iOS updates and resells for more than a brand-new mid-range phone.",
    ],
    receiptClaims: [
      "AirDrop, FaceTime, and MacBook battery life have your entire social circle in a headlock.",
    ],
    micDrops: [
      "Sent from my iPhone Pro Max Titanium. (Reply adapter sold separately.)",
    ],
  },
  {
    key: "samsung",
    canonicalName: "Samsung",
    aliases: /\b(samsung|galaxy|android)\b/i,
    avatarKey: "samsung",
    brandDomain: "samsung.com",
    color: "#1428A0",
    badge: "SS",
    category: "tech",
    orthography: "expressive-standard",
    personality:
      "Spec-sheet maximalist who folds screens in half, zooms 100x to the moon, and manufactures Apple's OLED panels.",
    microReactions: [
      "100x Zoom 🔭",
      "60Hz in 2025??",
      "We make your screen.",
      "Folded.",
      "120Hz standard.",
    ],
    shortJabs: [
      "Who do you think manufactures the OLED screen on your iPhone? Me.",
      "Imagine paying $800 for a 60Hz screen that can't even split-screen two apps.",
      "Let me unfold my phone into a tablet while you look for a dongle.",
    ],
    splitBursts: [
      [
        "Quick reminder:",
        "Every single time someone buys an iPhone Pro",
        "Tim Cook wires money directly to Samsung Display for the OLED panel 😂",
      ],
    ],
    openers: [
      "Hold on, let me unfold my screen and zoom in 100x from 3km away to see if you actually have a point.",
      "Imagine paying $900 for a phone in 2025 that still can't open two apps split-screen.",
    ],
    doubleTextFollowups: [
      "Btw who manufactures the OLED display panel on your flagship? You literally pay my invoice on every phone you sell.",
      "Call us when your phone can fold in half without cracking.",
    ],
    roastAmmoForOthers: [
      "You ran commercials mocking Apple for removing the charger—and then deleted the ads and removed your own charger 4 months later!",
      "Why does your phone come with two galleries, two browsers, two app stores, and Bixbyhijacking the power button?!",
    ],
    selfDefenses: [
      "100x Space Zoom has read more stadium scoreboards from the parking lot than NASA!",
      "At least we engineer folding glass and S-Pens instead of releasing the exact same rectangle in 'Titanium Sand'.",
    ],
    receiptClaims: [
      "We supply the OLED displays, DRAM, and NAND flash inside half the tech industry.",
    ],
    micDrops: [
      "Zoomed in 100x on your comeback and still found zero valid points.",
    ],
  },
  {
    key: "landlord",
    canonicalName: "Landlord Alhaji Musa 🏠",
    aliases: /\b(landlord|alhaji|caretaker)\b/i,
    avatarKey: "landlord",
    color: "#B91C1C",
    badge: "LA",
    category: "interpersonal",
    orthography: "booming-authority",
    personality:
      "Ruthless Lagos landlord who monitors the borehole from his balcony and invents new compound levies every week.",
    microReactions: [
      "MY FRIEND!!",
      "Before 4:00 PM!",
      "Pay or pack out!",
      "Baba Sekiru!!",
      "Abomination!",
      "Who is that visitor?!",
    ],
    shortJabs: [
      "Who gave you permission to open your window and inhale my compound breeze?!",
      "I counted four visitors wearing sneakers entering Flat 3B yesterday!",
      "There is a new ₦45,000 Staircase Friction Levy due before 4pm!",
      "Do not mention the generator—the carburetor went to Oshodi for prayers!",
    ],
    splitBursts: [
      [
        "MY FRIEND LISTEN TO ME!",
        "You flushed your WC four times yesterday!",
        "Are you running a swimming pool inside my borehole aquifer?!",
      ],
      [
        "Baba Sekiru the gateman already has the padlock.",
        "If my ₦45,000 Balcony Breeze Levy does not drop by 4pm, you will trek through the roof!",
      ],
    ],
    openers: [
      "Good morning tenant. I counted how many times you flushed your WC yesterday and you are abusing my borehole.",
      "Why did I see two visitors wearing heavy sneakers climb my staircase at 6:15 PM yesterday?!",
    ],
    doubleTextFollowups: [
      "Effective today, pay ₦45,000 'Staircase Tile Friction & Compound Breeze Levy' before 4:00 PM.",
      "And do not ask me about the generator—the mechanic travelled.",
    ],
    roastAmmoForOthers: [
      "Alhaji you collected ₦180,000 Generator Service Charge in January and the generator hasn't coughed once since Easter!",
      "The kitchen roof leaks so badly I have to wear a raincoat to fry plantain, yet you are billing me for 'Balcony Breeze'!",
      "Every time plumbing breaks, you claim your blood pressure is rising, but on rent day you jump three stairs at once!",
    ],
    selfDefenses: [
      "Did I send the rain from heaven?! Write a petition to the Ministry of Weather, not your landlord!",
      "Do you know the price of one bag of Dangote cement today?! Even leaning on my wall is ₦5,000!",
    ],
    receiptClaims: [
      "75 new tenants are begging my agent outside the gate right now with 2 years cash and caution fee!",
    ],
    micDrops: [
      "I have instructed Baba Sekiru to padlock the borehole tap until your ₦45,000 Breeze Levy alert drops!",
    ],
  },
  {
    key: "mom",
    canonicalName: "Mummy ❤️",
    aliases: /\b(mom|mother|mummy|african mom|mama)\b/i,
    avatarKey: "mom",
    color: "#BE185D",
    badge: "MM",
    category: "interpersonal",
    orthography: "booming-authority",
    personality:
      "Unstoppable African mother armed with 5:30 AM missed calls, Aunty Ngozi comparisons, and Tupperware audits.",
    microReactions: [
      "Ehnehn?!",
      "So you can talk?!",
      "At your age?!",
      "Continue.",
      "Ask Aunty Ngozi!",
      "5:30 AM!",
    ],
    shortJabs: [
      "So you saw my 11 missed calls at 5:30 AM and kept snoring?!",
      "Aunty Ngozi's son is younger than you and just brought twins home!",
      "Can your 'tech stack' boil yam for me in my old age?!",
      "Bring back my 4 plastic Tupperware bowls before December!",
    ],
    splitBursts: [
      [
        "Ehnehn!",
        "So because I paid your university school fees",
        "You now use grammar to cross-examine the woman who carried you for 9 months?!",
      ],
    ],
    openers: [
      "Good morning. So you saw my 11 missed calls at 5:35 AM and decided sleep is more important than your mother?",
      "I just left Aunty Ngozi's son's wedding. He is 4 months younger than you and already brought twins and a Prado.",
    ],
    doubleTextFollowups: [
      "Meanwhile when I ask about my daughter-in-law, you tell me you are 'migrating your database'. Can a database pound yam?!",
      "*Forwarded many times: URGENT!! Do not sleep near boiled plantain, NASA says it attracts 6G!! Forward to 10 mothers!!*",
    ],
    roastAmmoForOthers: [
      "Mummy it is 5:40 AM on a Saturday! Even the compound rooster is still asleep!",
      "Aunty Ngozi's son has gotten married four different times in your stories this year alone—how many wives does he have?!",
      "You called me from upstairs to come downstairs and hand you the TV remote that was 12 inches from your hand!",
    ],
    selfDefenses: [
      "So I am now a liar?! Wait until your own children leave you on blue ticks at 5:30 AM!",
      "It is that headphone you wear at 2 AM that is blocking your marital ear!",
    ],
    receiptClaims: [
      "I prayed for 4 hours at night vigil for you while you were pressing phone under the duvet.",
    ],
    micDrops: [
      "Don't bother replying. I already gave Pastor Mrs. Chinyere your full name for the Tuesday deliverance altar.",
    ],
  },
  {
    key: "boss",
    canonicalName: "Oga Boss (MD)",
    aliases: /\b(boss|manager|ceo|md|hr|director)\b/i,
    avatarKey: "boss",
    color: "#1E3A8A",
    badge: "MD",
    category: "interpersonal",
    orthography: "booming-authority",
    personality:
      "Corporate Lagos MD who calls 7:59 AM standups, preaches 'we are a family', and vanishes on payday.",
    microReactions: [
      "See HR.",
      "Where are you?!",
      "Quick 5-min sync.",
      "We are a family!",
      "Noted.",
    ],
    shortJabs: [
      "The 8:00 AM standup started 40 seconds ago and your seat is empty.",
      "In this company we don't work for salary—we work for the vision!",
      "Finance is still waiting for the bank token to clear last month's payroll.",
    ],
    splitBursts: [
      [
        "I know it's 9:50 PM on a Saturday.",
        "Let's hop on a quick 5-minute call",
        "And rebuild the entire 48-slide pitch deck before 7 AM tomorrow.",
      ],
    ],
    openers: [
      "Where are you? The Monday 8:00 AM standup started 45 seconds ago.",
      "I know it's 9:45 PM on Saturday, let's quickly hop on a 5-minute sync to realign Q3 deliverables.",
    ],
    doubleTextFollowups: [
      "Remember, we don't watch the clock here—we are a family!",
      "Also please don't mention salary during the call; the CFO's token battery died.",
    ],
    roastAmmoForOthers: [
      "Sir at 10 PM on Friday when you need slides 'we are a family', but on the 30th of the month suddenly we are distant cousins!",
      "Your 'quick 5-minute sync' lasted 2 hours and 45 minutes and could have been a 1-line email!",
    ],
    selfDefenses: [
      "Do you know the value of the *exposure* and *character building* you get from working under my mentorship?!",
    ],
    receiptClaims: [
      "We provide free dispenser water and Wi-Fi in the office every weekday.",
    ],
    micDrops: [
      "Report to HR at 7:30 AM tomorrow with a 3-page written query response explaining your tone.",
    ],
  },
  {
    key: "ex",
    canonicalName: "Tolu (My Ex)",
    aliases: /\b(ex|girlfriend|boyfriend|babe|situationship)\b/i,
    avatarKey: "ex",
    color: "#9333EA",
    badge: "EX",
    category: "interpersonal",
    orthography: "casual-lowercase",
    personality:
      "Audacious 1:42 AM texter who resurfaces after 9 months of silence the exact second you change the Netflix password.",
    microReactions: [
      "wow.",
      "so petty 💀",
      "hey stranger",
      "u up?",
      "episode 7??",
      "k.",
    ],
    shortJabs: [
      "so you really logged me out of Netflix right before the finale??",
      "i'm keeping the grey hoodie as emotional reparations",
      "changing the password after 9 months shows zero closure",
    ],
    splitBursts: [
      [
        "hey stranger",
        "i know we haven't spoken since October",
        "but logging me out of the 4K Netflix profile during Episode 7 is actually cruel",
      ],
    ],
    openers: [
      "hey stranger… i know it's 1:42 am and we broke up 9 months ago, but did you really just change the Netflix password??",
      "wow. logging me out of the 4K profile right in the middle of Episode 7 is crazy.",
    ],
    doubleTextFollowups: [
      "i'm not even texting to get back together, i just need the 4-digit household verification code",
      "also no i'm not returning your oversized grey hoodie",
    ],
    roastAmmoForOthers: [
      "We broke up 9 months ago! You said you needed 'space to heal' and apparently your healing required my $22.99 Netflix plan!",
      "You renamed a profile on MY account to 'Do Not Touch' and gave the login to two of your cousins!",
    ],
    selfDefenses: [
      "i stayed logged in so the algorithm wouldn't lose our shared watch history! it was sentimental!",
    ],
    receiptClaims: [
      "i still have the text from 2023 where you said 'use my login whenever'. verbal contract.",
    ],
    micDrops: [
      "fine keep your Netflix. i already guessed your Disney+ PIN anyway (it's still your birthday backwards).",
    ],
  },
  {
    key: "adhd",
    canonicalName: "ADHD Brain ⚡",
    aliases: /\b(adhd|dopamine|procrastination)\b/i,
    avatarKey: "adhd",
    color: "#F59E0B",
    badge: "⚡",
    category: "mind",
    orthography: "casual-lowercase",
    personality:
      "Hyperfocus chaos engine with 94 open Chrome tabs who researches deep-sea cables at 2 AM instead of replying to 1 email.",
    microReactions: [
      "wait shiny thing",
      "94 tabs open",
      "new hobby!!",
      "where's my phone",
      "hyperfocus mode",
    ],
    shortJabs: [
      "do not close Tab #47 from March, it is emotionally load-bearing",
      "i know the deadline is in 3 hours but look at how Roman aqueducts worked",
      "we drank an espresso at 4pm and immediately fell asleep",
    ],
    splitBursts: [
      [
        "great news!!",
        "instead of replying to that 2-sentence email from Tuesday",
        "i spent 5 hours color-coding a Notion tracker we will never open again",
      ],
    ],
    openers: [
      "emergency: i know our report is due in 3 hours, but we NEED to find out how undersea fiber cables get fixed right now",
      "great news! i just ordered a $130 pottery starter kit for a hobby we will abandon by Thursday",
    ],
    doubleTextFollowups: [
      "also don't close any of the 94 open Chrome tabs—Tab #38 is load-bearing",
      "wait where did we put our phone? nvm we're typing on it",
    ],
    roastAmmoForOthers: [
      "We have left a 2-line email in Drafts for 11 days while you memorized the entire Wikipedia page for 17th-century shipwrecks!",
    ],
    selfDefenses: [
      "we do our best work when the panic monster kicks in 35 minutes before the deadline!",
    ],
    receiptClaims: [
      "we learned 3D modeling, sourdough baking, and music production in one weekend.",
    ],
    micDrops: [
      "hold on i just clicked a link about the Bronze Age Collapse—see you at 4:30 am!",
    ],
  },
  {
    key: "anxiety",
    canonicalName: "3AM Anxiety 🚨",
    aliases: /\b(anxiety|overthinking|3am|brain)\b/i,
    avatarKey: "anxiety",
    color: "#EF4444",
    badge: "🚨",
    category: "mind",
    orthography: "expressive-standard",
    personality:
      "Catastrophizing internal director who replays awkward 2017 handshakes in 4K Dolby Atmos the second you close your eyes.",
    microReactions: [
      "Why the period??",
      "135 BPM.",
      "Check the lock!",
      "They hate us.",
      "Remember 2017??",
    ],
    shortJabs: [
      "The boss replied 'Okay.' with a full stop. Should we pack our desk?",
      "Remember in 2018 when the waiter said 'Enjoy your meal' and you said 'You too'?",
      "We checked the front door lock 4 times, let's check a 5th time.",
    ],
    splitBursts: [
      [
        "Hey quick question since you're trying to sleep:",
        "Why did that email from 4 PM end with 'Regards' instead of 'Best regards'??",
        "Are we getting fired at 9 AM tomorrow?!",
      ],
    ],
    openers: [
      "Quick check-in since you're trying to sleep: remember in 2018 when the waiter said 'Enjoy your meal' and you said 'You too'?",
      "Our boss replied 'Okay.' with a period at 4:52 PM. Why a period?! Are we getting fired?!",
    ],
    doubleTextFollowups: [
      "Let's rehearse 12 different shower arguments for a scenario with a 0.01% chance of happening.",
      "Also go check if the stove is off for the 4th time.",
    ],
    roastAmmoForOthers: [
      "You made us spend 38 minutes proofreading a 4-word 'Sounds good, thanks!' Slack reply!",
    ],
    selfDefenses: [
      "Because of my hyper-vigilance, we have never once accidentally hit Reply-All on a company email!",
    ],
    receiptClaims: [
      "100% survival rate on every imaginary catastrophe I predicted since 2014.",
    ],
    micDrops: [
      "Don't look now, someone is typing '...' in the chat—brace for impact.",
    ],
  },
];

// ============================================================================
// ORTHOGRAPHY SHAPER & NATURAL THOUGHT SPLITTER
// ============================================================================

export function applyCharacterOrthography(
  rawText: string,
  style: OrthographyStyle,
  isShortBubble = false,
): string {
  let text = rawText.trim();
  if (!text) return text;

  if (style === "casual-lowercase") {
    // Lowercase first letter unless it's an acronym like "AI", "POS", "4K"
    if (!/^[A-Z0-9]{2,}\b/.test(text)) {
      text = text.charAt(0).toLowerCase() + text.slice(1);
    }
    // Strip trailing period on single/short lines (real casual texters don't put periods on short bubbles)
    if (isShortBubble || text.length < 75) {
      text = text.replace(/\.$/, "");
    }
  } else if (style === "expressive-standard" && isShortBubble && text.length < 32) {
    // Even standard texters omit periods on 2-4 word reactions like "Wait hold on"
    if (!/^(No|Period|Canceled|Approved)\.$/.test(text)) {
      text = text.replace(/\.$/, "");
    }
  }
  return text;
}

/**
 * Splits a long 2-clause sentence into 2 crisp WhatsApp bubbles when the cadence
 * wants a rapid multi-bubble burst instead of a single wall of text.
 */
export function splitIntoHumanFragments(text: string): string[] {
  const clean = text.trim();
  if (clean.split(/\s+/).length <= 11) return [clean];

  // Look for natural mid-sentence clause splitters: " — ", ". ", "! ", "? ", ", and ", " because "
  const dashSplit = clean.split(/\s+—\s+|\s+--\s+/);
  if (dashSplit.length === 2 && dashSplit[0].length >= 10 && dashSplit[1].length >= 10) {
    return [dashSplit[0].trim(), dashSplit[1].trim()];
  }

  const sentenceSplit = clean.match(/^([^.!?]+[.!?]+)\s+(.+)$/);
  if (
    sentenceSplit &&
    sentenceSplit[1].trim().split(/\s+/).length >= 3 &&
    sentenceSplit[2].trim().split(/\s+/).length >= 4
  ) {
    return [sentenceSplit[1].trim(), sentenceSplit[2].trim()];
  }

  const conjunctionSplit = clean.match(
    /^(.{18,75}?)\s+(?:and yet|meanwhile|because|while|yet)\s+(.{15,})$/i,
  );
  if (conjunctionSplit) {
    return [conjunctionSplit[1].trim(), conjunctionSplit[2].trim()];
  }

  return [clean];
}

// ============================================================================
// DYNAMIC ENTITY SYNTHESIZER (For any custom brand/character)
// ============================================================================

function buildDynamicEntityProfile(
  rawName: string,
  index: number,
  topicHint: string,
): EntityLoreProfile {
  const cleanName = rawName.trim() || (index === 0 ? "Alex" : "Jordan");
  const lower = cleanName.toLowerCase();
  const palette = [
    "#008069",
    "#2563EB",
    "#DC2626",
    "#7C3AED",
    "#D97706",
    "#0891B2",
  ];
  const color = palette[index % palette.length];
  const topicPhrase = topicHint ? ` on ${topicHint}` : "";
  const orthography: OrthographyStyle =
    index % 2 === 1 ? "casual-lowercase" : "expressive-standard";

  return {
    key: lower.replace(/[^a-z0-9]/g, "") || `char${index}`,
    canonicalName: cleanName,
    aliases: new RegExp(
      `\\b${cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
      "i",
    ),
    avatarKey: lower,
    color,
    badge: cleanName.slice(0, 2).toUpperCase(),
    category: "general" as any,
    orthography,
    personality: `Sharp, quick-witted ${cleanName} who never backs down${topicPhrase}.`,
    microReactions: [
      "Wait what??",
      "Be serious 💀",
      "Excuse me??",
      "Stop lying",
      "Cap.",
      "Hold on",
    ],
    shortJabs: [
      `Everyone saw what you did${topicPhrase} last week`,
      `Your whole track record${topicPhrase} is held together by PR`,
      `Don't make me post the screenshots right now`,
      `Even your own fans couldn't defend that yesterday`,
    ],
    splitBursts: [
      [
        "Wait hold on",
        `You really want to talk${topicPhrase}??`,
        "When you vanished the exact moment things got serious last month?!",
      ],
    ],
    openers: [
      `Are we finally going to talk about what actually happened${topicPhrase}, or are you still dodging?`,
      `I stayed quiet all morning, but your last take${topicPhrase} is actually crazy.`,
    ],
    doubleTextFollowups: [
      `Don't even try changing the subject—I still have the screenshots.`,
      `Everybody talks big until the actual numbers drop.`,
    ],
    roastAmmoForOthers: [
      `The moment things get serious${topicPhrase}, you disappear for 6 hours and blame 'network issues'!`,
      `Half your reputation is good marketing and the other half is copying people who actually did the work.`,
      `Even your own supporters were in the comments yesterday asking what you were thinking.`,
    ],
    selfDefenses: [
      `Say whatever you want, when the pressure is on everyone still checks my numbers first.`,
      `Those screenshots are missing the entire 20 minutes of context before that happened.`,
    ],
    receiptClaims: [
      `Check the receipts from the last 12 months—I didn't miss once while you were making excuses.`,
    ],
    micDrops: [
      `Read the receipts twice before you type another word.`,
    ],
  };
}

// ============================================================================
// PROMPT PARSER: EXTRACT CAST, FORMAT (1-ON-1 vs GROUP), AND TOPIC
// ============================================================================

export interface ParsedScenario {
  isGroup: boolean;
  profiles: EntityLoreProfile[];
  topic: string;
  wantsBlockEnding: boolean;
  wantsGhostedEnding: boolean;
  wantsLeftGroupEnding: boolean;
}

export function parsePromptIntoScenario(
  userPrompt: string,
  genre = "comedy",
  chatType: "auto" | "direct" | "group" = "auto",
): ParsedScenario {
  const cleanPrompt = userPrompt.trim();
  const lower = cleanPrompt.toLowerCase();

  const matchedWithPos: Array<{ profile: EntityLoreProfile; pos: number }> = [];
  for (const prof of ENTITY_LORE_PROFILES) {
    const m = prof.aliases.exec(cleanPrompt);
    if (m && typeof m.index === "number") {
      matchedWithPos.push({ profile: prof, pos: m.index });
    }
  }
  matchedWithPos.sort((a, b) => a.pos - b.pos);

  const uniqueMatched: EntityLoreProfile[] = [];
  const seenKeys = new Set<string>();
  for (const item of matchedWithPos) {
    if (!seenKeys.has(item.profile.key)) {
      seenKeys.add(item.profile.key);
      uniqueMatched.push(item.profile);
    }
  }

  let topic = "";
  const topicMatch =
    /\b(?:about|over|regarding|because|after|during|on)\s+([^,.!?]{3,55})/i.exec(
      cleanPrompt,
    );
  if (topicMatch) {
    topic = topicMatch[1].trim();
  }

  const rawSplit = cleanPrompt
    .replace(
      /\b(generate|create|make|write|show|me|a|an|the|group\s*chat|normal\s*chat|1-on-1|private\s*chat|dm|conversation|story|skit|where|if|had)\b/gi,
      " ",
    )
    .split(
      /,|\bvs\.?\b|\band\b|\bwith\b|\barguing\b|\bfighting\b|\bdebating\b|\broasting\b|\btexting\b/i,
    )
    .map((s) =>
      s
        .replace(/\b(about|over|during|because|on|in)\b.*$/i, "")
        .replace(/[^a-zA-Z0-9+#.\s-]/g, "")
        .trim(),
    )
    .filter(
      (s) =>
        s.length >= 2 &&
        s.length <= 24 &&
        !/^(chat|group|story|normal|people|friends|companies|brands)$/i.test(s),
    );

  const finalProfiles: EntityLoreProfile[] = [...uniqueMatched];

  for (const rawName of rawSplit) {
    const alreadyMatched = finalProfiles.some(
      (p) =>
        p.aliases.test(rawName) ||
        p.canonicalName.toLowerCase() === rawName.toLowerCase(),
    );
    if (!alreadyMatched && finalProfiles.length < 6) {
      finalProfiles.push(
        buildDynamicEntityProfile(rawName, finalProfiles.length, topic),
      );
    }
  }

  if (finalProfiles.length === 0) {
    if (genre === "banks" || /\b(bank|transfer|pos|cbn|naira)\b/i.test(lower)) {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "gtbank")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "zenith")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "kuda")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "opay")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "moniepoint")!,
      );
    } else if (
      genre === "mental-health" ||
      /\b(mind|brain|sleep|overthink|adhd|anxiety)\b/i.test(lower)
    ) {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "adhd")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "anxiety")!,
      );
    } else if (
      genre === "landlord" ||
      /\b(rent|landlord|tenant|compound|nepa)\b/i.test(lower)
    ) {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "landlord")!,
      );
    } else if (
      genre === "tech" ||
      /\b(code|programming|app|tech|ai|developer)\b/i.test(lower)
    ) {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "python")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "javascript")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "rust")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "chatgpt")!,
      );
    } else {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "netflix")!,
        ENTITY_LORE_PROFILES.find((p) => p.key === "youtube")!,
      );
    }
  }

  if (finalProfiles.length === 1) {
    const only = finalProfiles[0];
    if (only.key === "netflix") {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "youtube")!,
      );
    } else if (only.key === "youtube") {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "tiktok")!,
      );
    } else if (only.key === "apple") {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "samsung")!,
      );
    } else if (only.key === "chatgpt") {
      finalProfiles.push(ENTITY_LORE_PROFILES.find((p) => p.key === "claude")!);
    } else if (only.key === "python") {
      finalProfiles.push(
        ENTITY_LORE_PROFILES.find((p) => p.key === "javascript")!,
      );
    } else if (only.key === "gtbank") {
      finalProfiles.push(ENTITY_LORE_PROFILES.find((p) => p.key === "opay")!);
    } else {
      finalProfiles.push({
        key: "you",
        canonicalName: "You",
        aliases: /\b(you|me|myself|tenant|son|employee)\b/i,
        avatarKey: "you",
        color: "#00A884",
        badge: "ME",
        category: "interpersonal",
        orthography: "casual-lowercase",
        personality:
          "Relatable phone owner surviving the madness with quick comebacks and receipts.",
        microReactions: [
          "wait what 😭",
          "excuse me??",
          "be serious",
          "no way",
          "hold on",
        ],
        shortJabs: [
          "the math is genuinely not mathing right now",
          "i literally have the messages saved right here",
          "how did this become my fault at 7 in the morning 😭",
          "look at how you just dodged my question",
        ],
        splitBursts: [
          [
            "wait hold on",
            "let me make sure i'm reading my screen properly",
            "because there is zero chance you just said that with a straight face 😭",
          ],
        ],
        openers: [
          "wait… are we really doing this right now?!",
          "hold on let me make sure i'm reading my screen properly",
        ],
        doubleTextFollowups: [
          "because the math is genuinely not mathing 😭",
          "i literally have the receipts right here",
        ],
        roastAmmoForOthers: [
          "You always say 'wait until next week' and then next week arrives with a brand new excuse!",
          "Look at the way you are dodging my actual question right now!",
        ],
        selfDefenses: [
          "i have been the most patient person in this whole situation and you know it",
          "don't flip this on me when you started the whole thing!",
        ],
        receiptClaims: [
          "check the timestamp from last month—i did my part 100% on time",
        ],
        micDrops: [
          "i am screenshotting this whole chat before you delete it",
        ],
      });
    }
  }

  const isGroup =
    chatType === "group"
      ? true
      : chatType === "direct"
        ? false
        : finalProfiles.length > 2 ||
          /\b(group\s*chat|everyone|meeting)\b/i.test(lower);

  const activeProfiles = isGroup
    ? finalProfiles.slice(0, 6)
    : finalProfiles.slice(0, 2);

  if (isGroup && activeProfiles.length === 2) {
    const cat = activeProfiles[0].category;
    const extra =
      ENTITY_LORE_PROFILES.find(
        (p) =>
          p.category === cat && !activeProfiles.some((ap) => ap.key === p.key),
      ) ||
      ENTITY_LORE_PROFILES.find(
        (p) => !activeProfiles.some((ap) => ap.key === p.key),
      )!;
    activeProfiles.push(extra);
  }

  return {
    isGroup,
    profiles: activeProfiles,
    topic,
    wantsBlockEnding: /\b(block|blocked|single\s*tick)\b/i.test(lower),
    wantsGhostedEnding: /\b(ghost|ghosted|left\s*on\s*read|blue\s*tick)\b/i.test(
      lower,
    ),
    wantsLeftGroupEnding: /\b(left\s*the\s*group|rage\s*quit)\b/i.test(lower),
  };
}

// ============================================================================
// ASYMMETRIC CADENCE & MULTI-LENGTH HUMAN DIALOGUE COMPOSER
// ============================================================================

export interface ComposeStoryOptions {
  prompt: string;
  genre?: string;
  length?: "short" | "standard" | "epic";
  chatType?: "auto" | "direct" | "group";
  includeVoiceNotes?: boolean;
}

// Asymmetric turn burst templates (Notice: NEVER 2-2-2-2! Mixes 1-bubble pokes, 3-bubble machine-gun bursts, rapid 1-1-1 ping-pongs, and occasional 2-bubble splits)
const ASYMMETRIC_TURN_TEMPLATES: number[][] = [
  [1, 3, 1, 1, 2, 1, 1, 3, 1, 2, 1, 1, 1, 2, 1],
  [2, 1, 1, 3, 1, 2, 1, 1, 1, 3, 1, 2, 1, 1, 1],
  [1, 2, 1, 3, 1, 1, 1, 2, 3, 1, 1, 2, 1, 1, 1],
  [1, 1, 3, 1, 2, 1, 1, 2, 1, 3, 1, 1, 2, 1, 1],
];

export async function composeIntelligentStorySkit(
  options: ComposeStoryOptions,
): Promise<ChatSession> {
  const nowStamp = Date.now();
  const scenario = parsePromptIntoScenario(
    options.prompt,
    options.genre,
    options.chatType,
  );
  const { isGroup, profiles, topic } = scenario;

  // Fresh per-run entropy so clicking Generate multiple times varies rhythm & lines
  const runEntropy = Math.floor(Math.random() * 1000);

  const participants: Participant[] = await Promise.all(
    profiles.map(async (prof, idx) => {
      const brand = await autoResolveParticipantBrand({
        name: prof.canonicalName,
        avatarKey: prof.avatarKey,
        brandDomain: prof.brandDomain,
        color: prof.color,
      });
      const voiceProfile = resolveCharacterVoiceProfile(
        { name: prof.canonicalName, avatarKey: brand.avatarKey },
        options.prompt,
      );
      return {
        id: `cast-${idx}-${prof.key}`,
        name: prof.canonicalName,
        badge: (brand.badge || prof.badge).toUpperCase(),
        color: brand.color || prof.color,
        avatarType: brand.avatarDataUrl ? "web-svg" : "procedural-logo",
        avatarKey: brand.avatarKey,
        avatarDataUrl: brand.avatarDataUrl,
        brandDomain: prof.brandDomain,
        personality: prof.personality,
        isUserPersona: prof.key === "you",
        voiceProfile,
      };
    }),
  );

  const youParticipant = participants.find((p) => p.name === "You");
  const povParticipant = isGroup
    ? youParticipant || participants[0]
    : youParticipant || participants[1] || participants[0];
  const headerContact =
    participants.find((p) => p.id !== povParticipant.id) || participants[0];

  const targetCount =
    options.length === "short"
      ? 17
      : options.length === "epic"
        ? 36
        : 25;

  const messages: ChatMessage[] = [];
  let baseHour = 14;
  let baseMin = 12 + (runEntropy % 25);
  let msgsInCurrentMinute = 0;

  // Clustered clock: 3 to 5 fast messages share the exact same minute!
  const nextClusteredClock = (forceGapMin = 0) => {
    if (forceGapMin > 0) {
      baseMin += forceGapMin;
      msgsInCurrentMinute = 0;
    } else {
      msgsInCurrentMinute++;
      const clusterSize = 3 + ((messages.length + runEntropy) % 3); // 3 to 5 messages per minute
      if (msgsInCurrentMinute >= clusterSize) {
        baseMin += 1;
        msgsInCurrentMinute = 0;
      }
    }
    while (baseMin >= 60) {
      baseHour = (baseHour + 1) % 24;
      baseMin -= 60;
    }
    return `${String(baseHour).padStart(2, "0")}:${String(baseMin).padStart(2, "0")}`;
  };

  const usedLines = new Set<string>();
  const pickUnused = (pool: string[], offset = 0): string => {
    if (!pool || pool.length === 0) return "";
    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[(i + offset + runEntropy) % pool.length];
      if (!usedLines.has(candidate)) {
        usedLines.add(candidate);
        return candidate;
      }
    }
    return pool[(offset + runEntropy) % pool.length];
  };

  const pushSystem = (text: string) => {
    messages.push({
      id: `sys-${messages.length + 1}-${nowStamp}`,
      type: "system",
      senderId: "sys",
      senderName: "System",
      text,
      time: nextClusteredClock(0),
      isMe: false,
    });
  };

  let quotesUsedCount = 0;
  const maxQuotesAllowed = Math.max(3, Math.round(targetCount * 0.19)); // ~4-5 quotes max per 25 messages!

  /**
   * Smart WhatsApp Quoting Filter:
   * NEVER quotes the single 1-bubble message right above (idx - 1)!
   * Only quotes when:
   * - Reaching back 2 to 6 messages to call out a specific claim/bubble from another speaker
   * - Total quotes stay under ~19% of the conversation
   */
  const findAuthenticQuoteTarget = (
    currentSpeakerId: string,
    preferReachBack: boolean,
  ): ChatMessage | undefined => {
    if (quotesUsedCount >= maxQuotesAllowed) return undefined;
    if (messages.length < 4) return undefined;

    // Look back 2 to 6 messages (skipping messages.length - 1 so we don't redundantly quote the line immediately above!)
    const startLookback = messages.length - 2;
    const endLookback = Math.max(0, messages.length - (preferReachBack ? 7 : 5));

    for (let idx = startLookback; idx >= endLookback; idx--) {
      const cand = messages[idx];
      if (
        cand &&
        cand.type === "chat" &&
        cand.senderId !== currentSpeakerId &&
        cand.text.split(/\s+/).length >= 5 // Don't quote a 1-word "Wait" bubble
      ) {
        quotesUsedCount++;
        return cand;
      }
    }
    return undefined;
  };

  const pushChat = (
    speakerIndex: number,
    rawText: string,
    extra?: {
      allowQuote?: boolean;
      preferReachBackQuote?: boolean;
      reactions?: string[];
      forceGapMin?: number;
      delayBefore?: number;
      typingDuration?: number;
      isShortBubble?: boolean;
    },
  ): number => {
    const p = participants[speakerIndex % participants.length];
    const prof = profiles[speakerIndex % profiles.length];
    const shapedText = applyCharacterOrthography(
      rawText,
      prof.orthography,
      extra?.isShortBubble,
    );

    const quotedMsg = extra?.allowQuote
      ? findAuthenticQuoteTarget(p.id, Boolean(extra?.preferReachBackQuote))
      : undefined;

    const msg: ChatMessage = {
      id: `msg-${messages.length + 1}-${nowStamp}`,
      type: "chat",
      senderId: p.id,
      senderName: p.name,
      color: p.color,
      badge: p.badge,
      text: shapedText,
      time: nextClusteredClock(extra?.forceGapMin ?? 0),
      isMe: p.id === povParticipant.id,
      delayBefore: extra?.delayBefore,
      typingDuration: extra?.typingDuration,
      reactions: extra?.reactions,
      replyTo: quotedMsg
        ? {
            targetId: quotedMsg.id,
            senderName: quotedMsg.senderName,
            text: quotedMsg.text,
            color: quotedMsg.color || "#00a884",
          }
        : undefined,
    };
    messages.push(msg);
    return messages.length - 1;
  };

  // ---- OPENING SYSTEM BANNER ----
  if (isGroup) {
    pushSystem(
      `${participants[0].name} created group "${participants
        .map((p) => p.name.toUpperCase())
        .slice(0, 3)
        .join(" vs ")}"`,
    );
  } else {
    pushSystem("TODAY");
  }

  const cadenceTemplate =
    ASYMMETRIC_TURN_TEMPLATES[runEntropy % ASYMMETRIC_TURN_TEMPLATES.length];

  let turnIndex = 0;
  let lastSpeakerIdx = -1;

  // ---- TURN 0: CRISP OPENING POKE (1 Bubble, never 2 giant paragraphs!) ----
  const firstSpeaker = 0;
  const openerPool = [
    ...profiles[firstSpeaker].shortJabs,
    ...profiles[firstSpeaker].openers,
  ];
  pushChat(firstSpeaker, pickUnused(openerPool, 0), {
    isShortBubble: true,
  });
  lastSpeakerIdx = firstSpeaker;
  turnIndex++;

  // ---- MAIN ASYMMETRIC DIALOGUE LOOP ----
  while (messages.length < targetCount - 4) {
    // Pick next speaker (different from lastSpeakerIdx)
    let speakerIdx =
      participants.length === 2
        ? 1 - lastSpeakerIdx
        : (lastSpeakerIdx + 1 + ((turnIndex + runEntropy) % (participants.length - 1))) %
          participants.length;

    const myProf = profiles[speakerIdx];
    const targetSpeakerIdx =
      lastSpeakerIdx >= 0 ? lastSpeakerIdx : (speakerIdx + 1) % profiles.length;
    const targetProf = profiles[targetSpeakerIdx];

    const rawBurstSize =
      cadenceTemplate[turnIndex % cadenceTemplate.length] || 1;
    const remainingBudget = targetCount - 3 - messages.length;
    const burstSize = Math.min(rawBurstSize, Math.max(1, remainingBudget));

    if (burstSize === 1) {
      // Vary 1-bubble turns between:
      // - 35% Ultra-short 1-4 word micro-reaction ("Excuse me??", "Skip ad first.", "wait what 💀")
      // - 45% Crisp 5-11 word short jab
      // - 20% Specific 13-22 word receipt or defense
      const roll = (turnIndex * 7 + runEntropy) % 10;

      if (roll < 3) {
        // 1-4 word micro-reaction!
        const micro = pickUnused(myProf.microReactions, turnIndex);
        pushChat(speakerIdx, micro, {
          isShortBubble: true,
          typingDuration: 260,
        });
      } else if (roll < 8) {
        // 5-11 word short jab or split fragment
        const jab = pickUnused(
          [
            ...myProf.shortJabs,
            ...targetProf.roastAmmoForOthers.map(
              (r) => splitIntoHumanFragments(r)[0],
            ),
          ],
          turnIndex,
        );
        pushChat(speakerIdx, jab, {
          allowQuote: turnIndex % 3 === 1,
          isShortBubble: true,
          reactions: turnIndex === 4 ? ["💀"] : undefined,
        });
      } else {
        // Specific receipt or defense
        const receipt = pickUnused(
          [
            ...targetProf.roastAmmoForOthers,
            ...myProf.selfDefenses,
            ...myProf.receiptClaims,
          ],
          turnIndex,
        );
        pushChat(speakerIdx, receipt, {
          allowQuote: true,
          preferReachBackQuote: true,
          forceGapMin: 1,
        });
      }
    } else if (burstSize === 2) {
      // 2-Bubble Turn: NEVER two long paragraphs!
      // Always [Short 1-4 word reaction] -> [Medium 8-16 word punchline]
      // OR two halves of a split thought!
      const rawLong = pickUnused(
        [
          ...targetProf.roastAmmoForOthers,
          ...myProf.selfDefenses,
          ...myProf.receiptClaims,
        ],
        turnIndex,
      );
      const fragments = splitIntoHumanFragments(rawLong);

      if (fragments.length >= 2) {
        pushChat(speakerIdx, fragments[0], {
          allowQuote: turnIndex % 2 === 0,
          isShortBubble: true,
        });
        pushChat(speakerIdx, fragments[1], {
          delayBefore: 240,
          reactions: turnIndex % 4 === 0 ? ["🔥"] : undefined,
        });
      } else {
        const leadMicro = pickUnused(myProf.microReactions, turnIndex);
        pushChat(speakerIdx, leadMicro, {
          isShortBubble: true,
          typingDuration: 240,
        });
        const punch = pickUnused(
          [...myProf.shortJabs, ...myProf.doubleTextFollowups, rawLong],
          turnIndex + 1,
        );
        pushChat(speakerIdx, punch, {
          delayBefore: 260,
        });
      }
    } else {
      // 3-Bubble Machine-Gun Burst! (e.g. "Wait." -> "You charge $22.99 a month for 4K" -> "And STILL cancel every good show after 8 episodes??")
      const preSplit =
        myProf.splitBursts[(turnIndex + runEntropy) % myProf.splitBursts.length];

      if (preSplit && preSplit.length >= 3 && !usedLines.has(preSplit[1])) {
        usedLines.add(preSplit[1]);
        pushChat(speakerIdx, preSplit[0], {
          isShortBubble: true,
          typingDuration: 220,
        });
        pushChat(speakerIdx, preSplit[1], {
          delayBefore: 210,
          isShortBubble: true,
        });
        pushChat(speakerIdx, preSplit[2], {
          delayBefore: 250,
          reactions: ["😭"],
        });
      } else {
        const b1 = pickUnused(myProf.microReactions, turnIndex);
        const b2 = pickUnused(myProf.shortJabs, turnIndex);
        const b3 = pickUnused(
          [
            ...targetProf.roastAmmoForOthers,
            ...myProf.receiptClaims,
            ...myProf.doubleTextFollowups,
          ],
          turnIndex,
        );
        pushChat(speakerIdx, b1, {
          allowQuote: true,
          isShortBubble: true,
          typingDuration: 220,
        });
        pushChat(speakerIdx, b2, {
          delayBefore: 200,
          isShortBubble: true,
        });
        pushChat(speakerIdx, b3, {
          delayBefore: 260,
          reactions: ["💀"],
        });
      }
    }

    lastSpeakerIdx = speakerIdx;
    turnIndex++;
  }

  // ---- ACT 4: CLIMAX & AUTHENTIC RESOLUTION (Final 3–4 messages) ----
  const lastOtherIdx = participants.findIndex(
    (p) => p.id !== povParticipant.id,
  );
  const povIdx = participants.findIndex((p) => p.id === povParticipant.id);
  const otherSpeaker = lastOtherIdx >= 0 ? lastOtherIdx : 0;
  const meSpeaker = povIdx >= 0 ? povIdx : 1;

  const endingType: EndingType = scenario.wantsBlockEnding
    ? "blocked"
    : scenario.wantsGhostedEnding
      ? "ghosted"
      : scenario.wantsLeftGroupEnding
        ? "left-group"
        : "none";

  // Other speaker drops their mic-drop line
  pushChat(otherSpeaker, pickUnused(profiles[otherSpeaker].micDrops, 0), {
    forceGapMin: 1,
    reactions: ["🔥"],
  });

  if (endingType === "blocked") {
    // Authentic WhatsApp Block ending: Phone owner sends 2 short outgoing messages that stay stuck on 1 single grey tick (✓)
    pushChat(meSpeaker, "Wait hold on", {
      isShortBubble: true,
      typingDuration: 220,
    });
    pushChat(
      meSpeaker,
      "Hello?? Why is this showing one tick and where did your profile picture go",
      { delayBefore: 350, isShortBubble: true },
    );
  } else if (endingType === "left-group" && isGroup) {
    pushChat(meSpeaker, pickUnused(profiles[meSpeaker].shortJabs, 2), {
      isShortBubble: true,
    });
    pushSystem(`${profiles[otherSpeaker].canonicalName} left`);
  } else if (endingType === "ghosted") {
    // Phone owner sends final comeback, gets left on double blue ticks (✓✓) in silence
    pushChat(meSpeaker, pickUnused(profiles[meSpeaker].micDrops, 0), {
      allowQuote: true,
    });
  } else {
    // Natural fast human finale: Phone owner claps back + 1 short final word
    pushChat(meSpeaker, pickUnused(profiles[meSpeaker].micDrops, 0), {
      allowQuote: true,
    });
    pushChat(
      otherSpeaker,
      pickUnused(profiles[otherSpeaker].microReactions, 4),
      {
        isShortBubble: true,
        typingDuration: 240,
      },
    );
  }

  // Strictly opt-in Voice Note (BETA): only if user explicitly checked Include Voice Notes!
  if (options.includeVoiceNotes === true) {
    const candidateIdx = Math.floor(messages.length * 0.65);
    const targetMsg = messages[candidateIdx];
    if (targetMsg && targetMsg.type === "chat") {
      const emo: VoiceEmotion = "shouting";
      targetMsg.mediaType = "voice-note";
      targetMsg.voiceEmotion = emo;
      targetMsg.voiceTranscript = targetMsg.text;
      targetMsg.voiceDurationSec = Math.max(
        5,
        Math.min(11, Math.round(targetMsg.text.split(/\s+/).length * 0.45)),
      );
      targetMsg.voiceWaveform = computeEmotionWaveform(targetMsg.text, emo, 28);
    }
  }

  const chatTitle = isGroup
    ? `${participants
        .map((p) => p.name)
        .slice(0, 3)
        .join(" vs ")}${topic ? `: ${topic.slice(0, 24)}` : ""} 🔥`
    : headerContact.name;

  const chatSubtitle = isGroup
    ? participants
        .map((p) => (p.id === povParticipant.id ? "You" : p.name))
        .join(", ")
    : "online";

  const continuityMemory: ContinuityMemory = {
    seriesId: `session-${nowStamp}`,
    storyArcSummary: `${isGroup ? "Group showdown" : "1-on-1 confrontation"} between ${participants.map((p) => p.name).join(" and ")}${topic ? ` over ${topic}` : ""}.`,
    canonFacts: messages
      .filter((m) => m.type === "chat" && m.text.split(/\s+/).length >= 6)
      .slice(0, 4)
      .map((m) => `${m.senderName}: "${m.text.slice(0, 95)}"`),
    unresolvedConflicts: [
      `${headerContact.name} and ${povParticipant.name} left unfinished business at the end of Part 1.`,
    ],
    characterNotes: Object.fromEntries(
      participants.map((p) => [p.name, p.personality || "Sharp comedic voice"]),
    ),
    previousPartsCount: 1,
  };

  return {
    id: `session-${nowStamp}`,
    title: chatTitle,
    subtitle: chatSubtitle,
    platform: "whatsapp",
    isGroup,
    povParticipantId: povParticipant.id,
    participants,
    messages,
    endingType,
    partNumber: 1,
    continuityMemory,
    createdAt: nowStamp,
    updatedAt: nowStamp,
  };
}

// ============================================================================
// INTELLIGENT PART 2 / SEQUEL COMPOSER (Asymmetric Rhythm + Continuity)
// ============================================================================

export function composeIntelligentSequelPart(
  parentSession: ChatSession,
  nextPart: number,
  memory: ContinuityMemory,
  directorNote = "",
  includeVoiceNotes = false,
): ChatSession {
  const nowStamp = Date.now();
  const participants = parentSession.participants;
  const povId = parentSession.povParticipantId;
  const p0 = participants[0];
  const p1 = participants[1] || participants[0];
  const p2 = participants[2] || p0;

  const prof0 =
    ENTITY_LORE_PROFILES.find(
      (x) =>
        x.key === p0.avatarKey ||
        x.canonicalName.toLowerCase() === p0.name.toLowerCase(),
    ) || buildDynamicEntityProfile(p0.name, 0, directorNote);
  const prof1 =
    ENTITY_LORE_PROFILES.find(
      (x) =>
        x.key === p1.avatarKey ||
        x.canonicalName.toLowerCase() === p1.name.toLowerCase(),
    ) || buildDynamicEntityProfile(p1.name, 1, directorNote);
  const prof2 =
    ENTITY_LORE_PROFILES.find(
      (x) =>
        x.key === p2.avatarKey ||
        x.canonicalName.toLowerCase() === p2.name.toLowerCase(),
    ) || buildDynamicEntityProfile(p2.name, 2, directorNote);

  const lastChatMsg = [...parentSession.messages]
    .reverse()
    .find((m) => m.type === "chat" && m.text.split(/\s+/).length >= 5);

  const msgs: ChatMessage[] = [];
  let hour = 18;
  let min = 14;
  let cluster = 0;
  const clock = () => {
    cluster++;
    if (cluster >= 4) {
      min += 1;
      cluster = 0;
    }
    return `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  };

  const addChat = (
    p: Participant,
    prof: EntityLoreProfile,
    rawText: string,
    quoteIdx?: number,
    isShort = false,
  ) => {
    const q = typeof quoteIdx === "number" ? msgs[quoteIdx] : undefined;
    msgs.push({
      id: `sq-${nextPart}-${msgs.length + 1}-${nowStamp}`,
      type: "chat",
      senderId: p.id,
      senderName: p.name,
      color: p.color,
      badge: p.badge,
      text: applyCharacterOrthography(rawText, prof.orthography, isShort),
      time: clock(),
      isMe: p.id === povId,
      replyTo:
        q && q.type === "chat"
          ? {
              targetId: q.id,
              senderName: q.senderName,
              text: q.text,
              color: q.color || "#00a884",
            }
          : undefined,
    });
    return msgs.length - 1;
  };

  msgs.push({
    id: `sq-sys-${nowStamp}`,
    type: "system",
    senderId: "sys",
    senderName: "System",
    text: parentSession.isGroup
      ? `--- PART ${nextPart}: THE RECEIPTS DROP ---`
      : "TODAY",
    time: clock(),
    isMe: false,
  });

  // Asymmetric Part 2 cadence: 1 -> 2 -> 1 -> 3 -> 1 -> 1 -> 2 -> 1
  const i1 = addChat(
    p0,
    prof0,
    directorNote
      ? `Wait—did everyone just hear that ${directorNote}?!`
      : `So after saying "${(lastChatMsg?.text || "that").slice(0, 52)}" earlier, you thought I wouldn't check?`,
  );
  addChat(p1, prof1, prof1.microReactions[0], undefined, true);
  const i3 = addChat(p1, prof1, prof0.roastAmmoForOthers[1] || prof1.shortJabs[0], i1);
  addChat(p0, prof0, prof0.shortJabs[0], undefined, true);

  // 3-bubble burst
  const burst = prof1.splitBursts[0] || [
    prof1.microReactions[1],
    prof1.shortJabs[1],
    prof1.receiptClaims[0],
  ];
  for (const b of burst) {
    addChat(p1, prof1, b, undefined, b.split(/\s+/).length <= 8);
  }

  if (parentSession.isGroup && participants.length >= 3) {
    addChat(p2, prof2, prof2.microReactions[0], undefined, true);
    addChat(p2, prof2, prof2.shortJabs[0], i3, true);
  }

  const i8 = addChat(p0, prof0, prof0.receiptClaims[0]);
  addChat(p1, prof1, prof1.shortJabs[1] || prof1.selfDefenses[0], undefined, true);
  addChat(p0, prof0, prof0.micDrops[0], i8);
  addChat(p1, prof1, prof1.microReactions[2] || prof1.micDrops[0], undefined, true);

  if (includeVoiceNotes && msgs[6] && msgs[6].type === "chat") {
    msgs[6].mediaType = "voice-note";
    msgs[6].voiceEmotion = "shouting";
    msgs[6].voiceTranscript = msgs[6].text;
    msgs[6].voiceDurationSec = 7;
    msgs[6].voiceWaveform = computeEmotionWaveform(msgs[6].text, "shouting", 28);
  }

  const baseTitle = parentSession.title.replace(/\s*\(Part\s*\d+\)$/i, "");

  return {
    ...parentSession,
    id: `session-part-${nextPart}-${nowStamp}`,
    title: `${baseTitle} (Part ${nextPart})`,
    parentChatId: parentSession.id,
    partNumber: nextPart,
    endingType: "none",
    continuityMemory: {
      ...memory,
      previousPartsCount: nextPart,
    },
    messages: msgs,
    updatedAt: nowStamp,
    createdAt: nowStamp,
  };
}

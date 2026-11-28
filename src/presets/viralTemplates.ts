// ============================================================================
// LvnChat Studio - 1-Tap Viral Premise Templates
// ============================================================================

export interface ViralTemplate {
  id: string;
  title: string;
  tag: string;
  genre: "comedy" | "tech" | "banks" | "landlord" | "general";
  chatType: "auto" | "direct" | "group";
  includeVoiceNotes: boolean;
  prompt: string;
}

export const VIRAL_PREMISE_TEMPLATES: ViralTemplate[] = [
  {
    id: "bank-2am-debit",
    title: "2 AM Bank Debit",
    tag: "Banks",
    genre: "banks",
    chatType: "group",
    includeVoiceNotes: true,
    prompt:
      "A chaotic Nigerian WhatsApp group chat with GTBank, Kuda, and OPay at 2:14 AM after my ₦45,000 transfer vanished mid-air while I'm standing at a suya spot trying to pay. Each bank blames the other and drops an emotional voice note.",
  },
  {
    id: "landlord-generator",
    title: "Lagos Landlord",
    tag: "Comedy",
    genre: "landlord",
    chatType: "group",
    includeVoiceNotes: true,
    prompt:
      "Compound tenants WhatsApp group chat where the Lagos landlord catches me on CCTV sneaking a small generator upstairs at midnight after banning generators. Include an angry landlord voice note and nosy neighbors taking sides.",
  },
  {
    id: "startup-layoff-discord",
    title: "Startup Chaos",
    tag: "Tech",
    genre: "tech",
    chatType: "group",
    includeVoiceNotes: false,
    prompt:
      "A Discord #general channel at an AI startup where the CEO accidentally pastes the secret layoff spreadsheet instead of the lunch menu, and the intern who built the entire backend responds calmly before revoking production AWS keys.",
  },
  {
    id: "3am-ex-imessage",
    title: "3 AM Ex Text",
    tag: "Drama",
    genre: "comedy",
    chatType: "direct",
    includeVoiceNotes: false,
    prompt:
      "An iMessage direct chat at 2:47 AM where my ex texts 'u up? I still have your hoodie' and I slowly reveal I'm currently wearing their favorite jacket at their best friend's birthday dinner. Ends with them blocking me.",
  },
  {
    id: "family-group-wedding",
    title: "Family Group",
    tag: "Comedy",
    genre: "comedy",
    chatType: "group",
    includeVoiceNotes: true,
    prompt:
      "A chaotic family WhatsApp group where Aunty Tola forwards a fake '5G causes baldness' broadcast, my cousin fact-checks her with receipts, and Grandma sends a 12-second voice note exposing everyone's secrets.",
  },
  {
    id: "ai-support-rogue",
    title: "Rogue Support Bot",
    tag: "Tech",
    genre: "tech",
    chatType: "direct",
    includeVoiceNotes: false,
    prompt:
      "Instagram DM with a luxury airline's AI customer support bot after they lost my luggage in London. The bot starts overly polite, gets frustrated by my sarcasm, and accidentally offers me a free first-class flight just to end the chat.",
  },
];

import type { ChatSession, ChatMessage, Participant } from "../types/chat";

export function receiptStory(): [ChatSession, ChatSession] {
  const person = (name: string, color: string): Participant => ({ id: crypto.randomUUID(), name, color, avatarType: "procedural-logo" });
  const owner = person("Tobi", "#376db1"), ada = person("Ada", "#a45178"), landlord = person("Mr Bello", "#357456");
  const message = (sender: Participant, text: string, time: string): ChatMessage => ({
    id: crypto.randomUUID(), type: "chat", senderId: sender.id, senderName: sender.name, text, time,
    color: sender.color, isMe: sender.id === owner.id,
  });
  const group: ChatSession = {
    id: crypto.randomUUID(), title: "Flat 4 · Rent", platform: "whatsapp", isGroup: true, povParticipantId: owner.id,
    participants: [owner, ada, landlord], partNumber: 1, endingType: "none", createdAt: Date.now(), updatedAt: Date.now(),
    messages: [
      message(landlord, "Morning. Whoever sent the rent as ‘snacks’ should help me understand my bank statement.", "08:40"),
      message(owner, "How expensive were these snacks?", "08:40"),
      message(landlord, "Flat 4 expensive. Does anyone have the receipt?", "08:41"),
      message(ada, "One second. Let me find the transfer.", "08:41"),
      message(landlord, "I only need the reference. My accountant has already put it under catering.", "08:42"),
    ],
  };
  const receipt = message(ada, "Transfer confirmed · ₦240,000 · Ref FL4-0821 · Description: snacks", "08:41");
  const thread: ChatSession = {
    ...group, id: crypto.randomUUID(), title: "Ada", isGroup: false, participants: [owner, ada],
    parentChatId: group.id, inboxPartId: group.id, inboxCue: { messageId: group.messages[2].id, opened: false },
    messages: [receipt, message(ada, "That was my saved transfer description. Can you forward him the receipt? I'll never hear the end of this.", "08:41")],
  };
  return [group, thread];
}

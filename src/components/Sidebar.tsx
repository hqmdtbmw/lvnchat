import React, { useState } from 'react';
import {
  Sparkles,
  User,
  Plus,
  Trash2,
  FastForward,
  Loader2,
  Check,
  Building,
  Brain,
  Home,
  Code,
  Smile,
  Upload,
} from 'lucide-react';
import type { ChatSession } from '../types/chat';

interface SidebarProps {
  sessions: ChatSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onGenerate: (prompt: string, genre: string, length: 'short' | 'standard' | 'epic') => Promise<void>;
  onGenerateSequel: () => Promise<void>;
  onInjectUserPersona: (name: string, avatarDataUrl?: string) => void;
  isGenerating: boolean;
  isGeneratingSequel: boolean;
  activeSession: ChatSession;
}

const GENRE_CHIPS = [
  { id: 'banks', label: 'Banks', icon: Building, prompt: 'Nigerian banks emergency group chat during an ATM and network downtime' },
  { id: 'mental-health', label: 'ADHD Mind', icon: Brain, prompt: 'Inside the ADHD mind at 2:00 AM: Logic vs Dopamine vs Anxiety vs Memory' },
  { id: 'landlord', label: 'Landlord', icon: Home, prompt: 'A wicked Lagos landlord charging service fee for breathing extra oxygen' },
  { id: 'tech', label: 'Tech War', icon: Code, prompt: 'If programming languages had a WhatsApp group: C, Python, JavaScript, Rust' },
  { id: 'comedy', label: 'Campus Group', icon: Smile, prompt: 'Final year university project group chat 30 minutes before submission deadline' },
];

export function Sidebar({
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onGenerate,
  onGenerateSequel,
  onInjectUserPersona,
  isGenerating,
  isGeneratingSequel,
  activeSession,
}: SidebarProps) {
  const [prompt, setPrompt] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('banks');
  const [skitLength, setSkitLength] = useState<'short' | 'standard' | 'epic'>('standard');

  // User Persona Self-Injection states
  const [userName, setUserName] = useState('Alex');
  const [userAvatarUrl, setUserAvatarUrl] = useState<string | undefined>(undefined);
  const [personaAdded, setPersonaAdded] = useState(false);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = prompt.trim();
    if (!clean || isGenerating) return;
    await onGenerate(clean, selectedGenre, skitLength);
  };

  const handleSelectGenre = (genre: typeof GENRE_CHIPS[0]) => {
    setSelectedGenre(genre.id);
    setPrompt(genre.prompt);
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setUserAvatarUrl(ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleAddMeToChat = () => {
    onInjectUserPersona(userName.trim() || 'Alex', userAvatarUrl);
    setPersonaAdded(true);
    setTimeout(() => setPersonaAdded(false), 2000);
  };

  return (
    <aside className="space-y-4">
      {/* 1. AI STORY GENERATOR CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4.5 shadow-xs border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Create New Story
          </span>
          <span className="text-xs text-[#008069] font-bold flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5" />
            AI Director
          </span>
        </div>

        {/* Genre Chips */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {GENRE_CHIPS.map((g) => {
            const Icon = g.icon;
            const isSel = selectedGenre === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => handleSelectGenre(g)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  isSel
                    ? 'bg-[#008069] text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{g.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3">
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe the drama, roasts, or argument scenario..."
            className="w-full rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008069]/20 focus:border-[#008069] resize-none"
          />

          {/* Length Selector */}
          <div className="flex items-center justify-between text-xs">
            <span className="text-[11px] text-slate-400 font-semibold uppercase">Length</span>
            <div className="bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl flex gap-1">
              {(['short', 'standard', 'epic'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setSkitLength(l)}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                    skitLength === l
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating || !prompt.trim()}
            className="w-full bg-[#008069] hover:bg-[#006e5a] disabled:opacity-50 text-white font-semibold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Writing Dialogue & Beats...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate Skit</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* 2. USER PERSONA / SELF-INJECTION CARD */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4.5 shadow-xs border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            My Persona (Self-Injection)
          </span>
          <span className="text-[11px] text-[#008069] font-semibold">Join Group</span>
        </div>

        <p className="text-xs text-slate-500 mb-3 leading-relaxed">
          Step into this chat! Register your name & photo, join the group, and watch the characters roast you.
        </p>

        <div className="flex items-center gap-3 mb-3">
          <label className="relative cursor-pointer shrink-0 group">
            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center overflow-hidden border border-slate-200 dark:border-slate-700 group-hover:border-[#008069]">
              {userAvatarUrl ? (
                <img src={userAvatarUrl} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <User className="w-5 h-5 text-slate-400" />
              )}
            </div>
            <div className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-[10px]">
              <Upload className="w-3.5 h-3.5" />
            </div>
            <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
          </label>

          <input
            type="text"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            placeholder="Your Name (e.g. Alex)"
            className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100"
          />
        </div>

        <button
          type="button"
          onClick={handleAddMeToChat}
          className="w-full bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-xs py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          {personaAdded ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span className="text-emerald-600 dark:text-emerald-400">Added to Group!</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5 text-[#008069]" />
              <span>Add Me to Active Chat</span>
            </>
          )}
        </button>
      </div>

      {/* 3. SEQUEL STORY CONTINUATION (Part 2/3) */}
      <div className="bg-gradient-to-br from-[#008069]/10 to-emerald-500/5 rounded-3xl p-4.5 border border-[#008069]/20">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
            <FastForward className="w-3.5 h-3.5 text-[#008069]" />
            <span>Story Sequels</span>
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#008069] text-white">
            Current: Part {activeSession.partNumber || 1}
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 mb-3 leading-relaxed">
          Generate the next episode continuing from this story’s climax without losing character continuity.
        </p>

        <button
          type="button"
          onClick={onGenerateSequel}
          disabled={isGeneratingSequel}
          className="w-full bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-100 text-white dark:text-slate-900 font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs disabled:opacity-50"
        >
          {isGeneratingSequel ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Writing Part {(activeSession.partNumber || 1) + 1}...</span>
            </>
          ) : (
            <>
              <FastForward className="w-3.5 h-3.5 text-emerald-400" />
              <span>Generate Part {(activeSession.partNumber || 1) + 1}</span>
            </>
          )}
        </button>
      </div>

      {/* 4. PERSISTENT SAVED SESSIONS LIST */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4.5 shadow-xs border border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Saved Chats ({sessions.length})
          </span>
          <span className="text-[10px] text-slate-400">Auto-saved to device</span>
        </div>

        <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
          {sessions.map((item) => {
            const isSelected = item.id === activeSessionId;
            const lastMsg = item.messages[item.messages.length - 1];
            return (
              <div
                key={item.id}
                className={`group flex items-center justify-between p-2.5 rounded-2xl transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#008069]/10 ring-1 ring-[#008069]/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
                onClick={() => onSelectSession(item.id)}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-[11px] shrink-0"
                    style={{ backgroundColor: item.participants[0]?.color || '#008069' }}
                  >
                    {(item.participants[0]?.badge || item.title.slice(0, 2)).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      {item.partNumber > 1 && (
                        <span className="px-1 py-0.2 rounded text-[9px] font-extrabold bg-[#008069] text-white">
                          P{item.partNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {lastMsg ? lastMsg.text : `${item.messages.length} messages`}
                    </p>
                  </div>
                </div>

                {sessions.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(item.id);
                    }}
                    title="Delete chat"
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500 p-1.5 rounded-lg transition-all cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

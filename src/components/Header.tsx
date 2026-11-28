import React, { useRef } from 'react';
import {
  MessageSquarePlus,
  Smartphone,
  Monitor,
  Sun,
  Moon,
  Key,
  Download,
  Upload,
  Repeat,
  Sparkles,
} from 'lucide-react';
import type { ChatSession } from '../types/chat';
import { exportChatToJson, importChatFromJsonFile } from '../core/storageService';

interface HeaderProps {
  session: ChatSession;
  viewMode: 'mobile' | 'desktop';
  onToggleViewMode: (mode: 'mobile' | 'desktop') => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onFlipPov: () => void;
  onOpenExportModal: () => void;
  onOpenApiKeyModal: () => void;
  onImportSession: (session: ChatSession) => void;
  onToast: (msg: string) => void;
}

export function Header({
  session,
  viewMode,
  onToggleViewMode,
  darkMode,
  onToggleDarkMode,
  onFlipPov,
  onOpenExportModal,
  onOpenApiKeyModal,
  onImportSession,
  onToast,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const povParticipant = session.participants.find((p) => p.id === session.povParticipantId) || session.participants[0];

  const handleBackupJson = () => {
    try {
      exportChatToJson(session);
      onToast('Saved project backup (.lvnchat.json)');
    } catch {
      onToast('Failed to export project file.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importChatFromJsonFile(file);
      onImportSession(imported);
      onToast(`Imported "${imported.title}" successfully!`);
    } catch {
      onToast('Invalid project file format.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-30 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        {/* App Logo & Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#008069] text-white flex items-center justify-center shadow-xs shrink-0">
            <MessageSquarePlus className="w-4 h-4" />
          </div>
          <div className="truncate">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[15px] tracking-tight text-slate-900 dark:text-white">
                LvnChat Studio
              </span>
              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#008069]/10 text-[#008069]">
                PRO
              </span>
            </div>
            <p className="hidden md:block text-[11px] text-slate-400 truncate">
              Viral AI Texting Story & Video Engine
            </p>
          </div>
        </div>

        {/* Center / Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Observer POV Switcher Button */}
          <button
            type="button"
            onClick={onFlipPov}
            title={`Current Observer (Holding Phone): ${povParticipant?.name || 'You'}. Click to flip perspective!`}
            className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer border border-slate-200/60 dark:border-slate-700"
          >
            <Repeat className="w-3.5 h-3.5 text-[#008069]" />
            <span className="truncate max-w-[110px]">POV: {povParticipant?.name || 'You'}</span>
          </button>

          {/* Viewport Switcher */}
          <div className="bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl flex items-center border border-slate-200/70 dark:border-slate-700">
            <button
              type="button"
              onClick={() => onToggleViewMode('mobile')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'mobile'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Mobile</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleViewMode('desktop')}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                viewMode === 'desktop'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs font-semibold'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Desktop</span>
            </button>
          </div>

          {/* Light / Dark Mode */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            title="Toggle WhatsApp Theme"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Hidden File Input for JSON Project Import */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.lvnchat"
            onChange={handleFileChange}
            className="hidden"
          />

          {/* JSON Project Backup & Import Buttons */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import Project (.lvnchat.json)"
            className="hidden sm:flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleBackupJson}
            title="Download Project Script Backup"
            className="hidden sm:flex p-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* API Key Modal Button */}
          <button
            type="button"
            onClick={onOpenApiKeyModal}
            title="Configure Gemini API Key"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <Key className="w-4 h-4" />
          </button>

          {/* Primary Export CTA */}
          <button
            type="button"
            onClick={onOpenExportModal}
            className="flex items-center gap-1.5 bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-semibold px-3 sm:px-3.5 py-2 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Export Skit</span>
          </button>
        </div>
      </div>
    </header>
  );
}

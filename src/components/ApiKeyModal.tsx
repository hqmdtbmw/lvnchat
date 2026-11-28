import geminiMark from "simple-icons/icons/googlegemini.svg?url";
import routerMark from "simple-icons/icons/openrouter.svg?url";
import elevenMark from "simple-icons/icons/elevenlabs.svg?url";
import { getModel, setModel, providerForKey } from "../core/aiProvider";
import { Modal } from "./Modal";
import React, { useState, useEffect } from "react";
import {
  Key,
  X,
  Check,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import {
  getStoredGeminiApiKey,
  setStoredGeminiApiKey,
  verifyGeminiApiKey,
} from "../core/geminiService";
import {
  getStoredElevenLabsApiKey,
  setStoredElevenLabsApiKey,
  fetchElevenLabsUserVoices,
} from "../core/voiceEngine";

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function ApiKeyModal({ isOpen, onClose, onSaved }: ApiKeyModalProps) {
  const [geminiKey, setGeminiKey] = useState(getStoredGeminiApiKey());
  const [model, setModelName] = useState(getModel(providerForKey(getStoredGeminiApiKey())));
  const [elevenKey, setElevenKey] = useState(getStoredElevenLabsApiKey());
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);
  const [testingGemini, setTestingGemini] = useState(false);
  const [voiceCount, setVoiceCount] = useState<number | null>(null);
  const [testingEleven, setTestingEleven] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setGeminiKey(getStoredGeminiApiKey());
      setModelName(getModel(providerForKey(getStoredGeminiApiKey())));
      setElevenKey(getStoredElevenLabsApiKey());
      setVoiceCount(null);
      setGeminiStatus(null);
    }
  }, [isOpen]);

  const provider = providerForKey(geminiKey.trim());
  const accountLinks = { gemini: "https://aistudio.google.com/app/apikey", openai: "https://platform.openai.com/api-keys", groq: "https://console.groq.com/keys", openrouter: "https://openrouter.ai/settings/keys" };
  if (!isOpen) return null;

  const handleTestGemini = async () => {
    setTestingGemini(true);
    const res = await verifyGeminiApiKey(geminiKey, model);
    setGeminiStatus({ valid: res.valid, message: res.message });
    setTestingGemini(false);
  };

  const handleTestElevenLabs = async () => {
    setTestingEleven(true);
    const voices = await fetchElevenLabsUserVoices(elevenKey.trim());
    setVoiceCount(voices.length);
    setTestingEleven(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setStoredGeminiApiKey(geminiKey);
    setModel(providerForKey(geminiKey), model);
    setStoredElevenLabsApiKey(elevenKey);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onSaved();
      onClose();
    }, 650);
  };

  return (
    <Modal onClose={onClose} label="AI & Voice Engine Settings">
      <div className="provider-settings dialog-content">
        <button
          aria-label="Close dialog"
          onClick={onClose}
          className="dialog-close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-[var(--surface-radius)] bg-[#008069]/10 text-[#008069] flex items-center justify-center">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Provider settings
            </h3>
            <p className="text-xs text-slate-500">
              Story generation and voice notes
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          {/* 1. GEMINI / GROQ / OPENAI API KEY */}
          <div className="p-4 rounded-[var(--surface-radius)] bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                {(provider === "gemini" || provider === "openrouter") && <img width={18} height={18} alt="" src={provider === "gemini" ? geminiMark : routerMark} />}
                <span>Story generation API key</span>
              </label>
              <a
                href={accountLinks[provider]}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] hover:underline"
              >
                <span>Get provider key</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type="password" aria-label="Story provider API key"
                value={geminiKey}
                onChange={(e) => { setGeminiKey(e.target.value); setModelName(getModel(providerForKey(e.target.value.trim()))); setGeminiStatus(null); }}
                placeholder="Paste your provider key"
                className="flex-1 px-3.5 py-2.5 rounded-[var(--detail-radius)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008069]"
              />
              {geminiKey && (
                <button
                  type="button"
                  onClick={handleTestGemini}
                  disabled={testingGemini}
                  className="px-3 py-2 rounded-[var(--detail-radius)] bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${testingGemini ? "animate-spin" : ""}`}
                  />
                  <span>Verify</span>
                </button>
              )}
            </div>
            <label className="text-xs text-slate-600 block">
              Model ({providerForKey(geminiKey.trim())})
              <input aria-label="AI model" value={model} onChange={e => { setModelName(e.target.value); setGeminiStatus(null); }} className="w-full mt-1 px-3 py-2 rounded-[var(--detail-radius)] border border-slate-300 text-slate-900 bg-white" />
            </label>
            {geminiStatus && (
              <p
                className={`text-[11px] font-semibold leading-relaxed p-2.5 rounded-[var(--detail-radius)] ${
                  geminiStatus.valid
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                }`}
              >
                {geminiStatus.message}
              </p>
            )}
            <p className="text-[11px] text-slate-500 leading-relaxed">
              OpenRouter defaults to its free router. You can also enter a specific model ID.
            </p>
          </div>

          {/* 2. ELEVENLABS API KEY */}
          <div className="p-4 rounded-[var(--surface-radius)] bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <img width={18} height={18} alt="" src={elevenMark} />
                <span>ElevenLabs voice key</span>
              </label>
              <a
                href="https://elevenlabs.io/app/settings/api-keys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] hover:underline"
              >
                <span>Get ElevenLabs key</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type="password" aria-label="ElevenLabs API key"
                value={elevenKey}
                onChange={(e) => { setElevenKey(e.target.value); setVoiceCount(null); }}
                placeholder="sk_..."
                className="flex-1 px-3.5 py-2.5 rounded-[var(--detail-radius)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008069]"
              />
              {elevenKey && (
                <button
                  type="button"
                  onClick={handleTestElevenLabs}
                  disabled={testingEleven}
                  className="px-3 py-2 rounded-[var(--detail-radius)] bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${testingEleven ? "animate-spin" : ""}`}
                  />
                  <span>Verify</span>
                </button>
              )}
            </div>
            {voiceCount !== null && (
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                {voiceCount > 0
                  ? `✓ Connected! Loaded ${voiceCount} custom voices from your ElevenLabs account.`
                  : "Could not load voices—check your ElevenLabs API key permissions."}
              </p>
            )}
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Voice notes use ElevenLabs or a Gemini key with speech access.
            </p>
          </div>

          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/40 rounded-[var(--detail-radius)] text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Keys are saved in this browser and sent to the selected provider.
            </span>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-[var(--detail-radius)] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 px-4 rounded-[var(--detail-radius)] bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              {savedSuccess ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Saved!</span>
                </>
              ) : (
                <span>Save Settings</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

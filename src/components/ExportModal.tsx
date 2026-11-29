import { ScreenshotProof } from "./ScreenshotProof";
import { VideoProof } from "./VideoProof";
import { Select } from "./Select";
import { Modal } from "./Modal";
import { useEffect, useRef, useState } from "react";
import {
  Film,
  Image as ImageIcon,
  X,
  Loader2,
  Download,
  Layers,
  Volume2,
  Sparkles,
  Copy,
  Check,
  LayoutGrid,
  Smartphone,
} from "lucide-react";
import type { ChatSession, ExportRangeOptions } from "../types/chat";
import {
  exportChatVideo,
  exportChatPng,
  exportChatCarousel,
  generateViralCaptionPack,
  type CarouselSlide,
  type SynthesizedVoicePatch,
} from "../core/videoExporter";
import confetti from "canvas-confetti";
import { downloadFile, fileSlug, renderEpisodeScreenshots, screenshotDownload } from "../core/screenshotExport";

const EMPTY_OFFSETS: Record<number, number> = {};
interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: ChatSession;
  viewMode: "mobile" | "desktop";
  darkMode: boolean;
  onToast: (msg: string) => void;
  onPersistVoices?: (patches: SynthesizedVoicePatch[]) => void;
}

export function ExportModal({
  isOpen,
  onClose,
  session,
  viewMode,
  darkMode,
  onToast,
  onPersistVoices,
}: ExportModalProps) {
  const [exportStep, setExportStep] = useState<1 | 2>(1);
  const exportHeading = useRef<HTMLHeadingElement>(null);
  const [exportType, setExportType] = useState<"video" | "carousel" | "png" | "screenshots">("video");
  const [screenshotFormat, setScreenshotFormat] = useState<"portrait" | "social" | "wide">(viewMode === "desktop" ? "wide" : "portrait");
  const [pageChanges, setPageChanges] = useState<Record<string, Record<number, number>>>({});
  const [screenshotStart, setScreenshotStart] = useState("1");
  const [screenshotEnd, setScreenshotEnd] = useState("");
  const [rangeMode, setRangeMode] = useState<
    "all" | "part1" | "part2" | "custom"
  >("all");
  const [customStart, setCustomStart] = useState(1);
  const [customEnd, setCustomEnd] = useState(session.messages.length);
  const [partBadgeText, setPartBadgeText] = useState(
    `PART ${session.partNumber || 1}`,
  );
  const [includeBadge, setIncludeBadge] = useState(session.partNumber > 1);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [hookText, setHookText] = useState("");
  const [voiceCaptions, setVoiceCaptions] = useState(false);
  const [framing, setFraming] = useState<"full-bleed" | "phone-glass">("full-bleed");
  const [watermark, setWatermark] = useState(false);
  const [messagesPerSlide, setMessagesPerSlide] = useState(4);
  const [fps, setFps] = useState<30 | 60>(30);
  const [aspectRatio, setAspectRatio] = useState<"9:16" | "1:1" | "16:9">(
    viewMode === "desktop" ? "16:9" : "9:16",
  );
  const [resolution, setResolution] = useState<1080 | 2160>(1080);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState("Rendering video…");
  const [copiedCaption, setCopiedCaption] = useState(false);

  const [recording, setRecording] = useState<{ url: string; filename: string } | null>(null);
  const [carouselSlides, setCarouselSlides] = useState<CarouselSlide[] | null>(null);
  const [playback, setPlayback] = useState<"loading" | "ready" | "failed">("loading");
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    if (recording) URL.revokeObjectURL(recording.url);
  }, [recording]);

  const closeSettings = () => {
    setExportStep(1);
    onClose();
  };

  const changeStep = (step: 1 | 2) => {
    setExportStep(step);
    requestAnimationFrame(() => exportHeading.current?.focus());
  };

  const closeReview = () => {
    setRecording(null);
    setCarouselSlides(null);
    closeSettings();
  };

  const handleCopyCaption = async () => {
    const caption = generateViralCaptionPack(session, hookText);
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedCaption(true);
      onToast("Viral caption & hashtags copied!");
      setTimeout(() => setCopiedCaption(false), 2200);
    } catch {
      onToast("Could not copy caption.");
    }
  };

  const handleCancelRender = () => {
    abortRef.current?.abort();
  };

  const suggestHook = () => {
    const firstNonMe = session.participants.find((p) => p.id !== session.povParticipantId);
    const label = firstNonMe?.name || session.title;
    setHookText(`POV: ${label} texted at 2:14 AM…`);
  };

  if (!isOpen) return null;

  if (carouselSlides) {
    const downloadSlide = (slide: CarouselSlide) => {
      const a = document.createElement("a");
      a.download = slide.filename;
      a.href = slide.dataUrl;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };
    const downloadAll = () => {
      carouselSlides.forEach((slide, idx) => {
        setTimeout(() => downloadSlide(slide), idx * 180);
      });
      onToast(`Downloading ${carouselSlides.length} carousel slides…`);
      confetti({ particleCount: 55, spread: 65, origin: { y: 0.8 } });
    };
    return (
      <Modal className="wide-dialog" label="Review carousel slides" onClose={closeReview}>
        <div className="dialog-content">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                TikTok / Instagram Carousel ({carouselSlides.length} slides)
              </h2>
              <p className="text-xs text-slate-500">
                1080×1350 (4:5) high-DPI slides ready for Photo Mode & Carousels
              </p>
            </div>
            <button
              type="button"
              aria-label="Close dialog"
              onClick={closeReview}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
            {carouselSlides.map((slide) => (
              <div
                key={slide.index}
                className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 flex flex-col"
              >
                <img
                  src={slide.dataUrl}
                  alt={slide.label}
                  className="w-full aspect-[4/5] object-cover"
                />
                <div className="p-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                    {slide.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadSlide(slide)}
                    className="text-[#008069] font-semibold hover:underline cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCarouselSlides(null)}
              className="py-2.5 px-4 rounded-[var(--detail-radius)] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Adjust export
            </button>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="py-2.5 px-4 rounded-[var(--detail-radius)] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCaption ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCaption ? "Copied caption!" : "Copy Viral Caption"}</span>
            </button>
            <button
              type="button"
              onClick={downloadAll}
              className="flex-1 py-2.5 px-4 rounded-[var(--detail-radius)] bg-[#008069] hover:bg-[#006e5a] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download All {carouselSlides.length} Slides</span>
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  if (recording) return (
    <Modal label="Review exported video" onClose={closeReview}>
      <div className="recording-review">
        <h2>Review your video</h2>
        <video
          controls
          playsInline
          preload="auto"
          src={recording.url}
          aria-label="Finished video"
          onLoadedData={() => setPlayback("ready")}
          onError={() => setPlayback("failed")}
        />
        {playback === "failed" && (
          <p role="alert">This browser could not play the rendered video. Try another export setting.</p>
        )}
        <div>
          <button onClick={() => setRecording(null)}>Adjust export</button>
          <button type="button" onClick={handleCopyCaption}>
            {copiedCaption ? "Copied caption!" : "Copy Viral Caption"}
          </button>
          {playback === "ready" && (
            <a download={recording.filename} href={recording.url}>Download video</a>
          )}
          <button onClick={closeReview}>Done</button>
        </div>
      </div>
    </Modal>
  );

  const totalMsgs = session.messages.length;
  const halfPoint = Math.min(totalMsgs, Math.max(1, Math.floor(totalMsgs / 2)));

  let startIdx = 0;
  let endIdx = totalMsgs;

  if (rangeMode === "part1") {
    startIdx = 0;
    endIdx = halfPoint;
  } else if (rangeMode === "part2") {
    startIdx = halfPoint;
    endIdx = totalMsgs;
  } else if (rangeMode === "custom") {
    startIdx = Math.min(Math.max(0, totalMsgs - 1), Math.max(0, customStart - 1));
    endIdx = Math.min(totalMsgs, Math.max(startIdx + 1, customEnd));
  }

  const exportCount = endIdx - startIdx;

  const firstScreenshotMessage = Number(screenshotStart);
  const lastScreenshotMessage = screenshotEnd ? Number(screenshotEnd) : totalMsgs;
  const screenshotRangeValid = Number.isInteger(firstScreenshotMessage) && Number.isInteger(lastScreenshotMessage)
    && firstScreenshotMessage >= 1 && lastScreenshotMessage >= firstScreenshotMessage && lastScreenshotMessage <= totalMsgs;

  const pageKey = [session.id, session.updatedAt, screenshotFormat, firstScreenshotMessage, lastScreenshotMessage].join("/");
  const pageOffsets = pageChanges[pageKey] || EMPTY_OFFSETS;
  const handleStartExport = async () => {
    if (exportType === "screenshots") {
      if (!screenshotRangeValid) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setIsExporting(true);
      setProgress(0);
      setStatusLabel("Capturing screenshots…");
      try {
        const files = await renderEpisodeScreenshots([{
          id: session.id, title: session.title, session, start: firstScreenshotMessage - 1, end: lastScreenshotMessage,
        }], { title: session.title, format: screenshotFormat, offsets: pageOffsets, darkMode, signal: controller.signal });
        const file = await screenshotDownload(files, `${fileSlug(session.title)}-screenshots.zip`, controller.signal);
        controller.signal.throwIfAborted();
        downloadFile(file);
        onToast(`Saved ${files.length} ${files.length === 1 ? "screenshot" : "screenshots"}.`);
        closeSettings();
      } catch (error) {
        if (!controller.signal.aborted) onToast(error instanceof Error ? error.message : "Screenshot export failed.");
      } finally {
        abortRef.current = null;
        setProgress(0);
        setIsExporting(false);
      }
      return;
    }
    if (exportType === "png") {
      try {
        setIsExporting(true);
        await exportChatPng(session, viewMode, darkMode, resolution);
        onToast("PNG Storyboard saved!");
        confetti({ particleCount: 45, spread: 60, origin: { y: 0.8 } });
        closeSettings();
      } catch {
        onToast("Failed to export PNG.");
      }
      setIsExporting(false);
      return;
    }

    if (exportType === "carousel") {
      try {
        setIsExporting(true);
        setStatusLabel("Rendering carousel slides…");
        const slides = await exportChatCarousel(session, {
          startIndex: startIdx,
          endIndex: endIdx,
          darkMode,
          hookText: hookText.trim() || undefined,
          partLabel: includeBadge ? partBadgeText : undefined,
          framing,
          watermark,
          messagesPerSlide,
        });
        setCarouselSlides(slides);
      } catch (err: unknown) {
        onToast(err instanceof Error ? err.message : "Carousel export failed.");
      } finally {
        setIsExporting(false);
      }
      return;
    }

    // Video Export
    const controller = new AbortController();
    abortRef.current = controller;
    setIsExporting(true);
    setProgress(0);
    setStatusLabel("Preparing audio & frames…");

    const options: ExportRangeOptions = {
      resolution,
      startIndex: startIdx,
      endIndex: endIdx,
      partLabel: includeBadge ? partBadgeText : undefined,
      hookText: hookText.trim() || undefined,
      voiceCaptions,
      framing,
      watermark,
      signal: controller.signal,
      fps,
      aspectRatio,
      includeAudio,
      viewMode,
      darkMode,
    };

    try {
      const { blob, extension, synthesizedVoices } = await exportChatVideo(
        session,
        options,
        (pct, status) => {
          setProgress(pct);
          if (status) setStatusLabel(status);
        },
      );
      if (synthesizedVoices.length && onPersistVoices) {
        onPersistVoices(synthesizedVoices);
      }
      const url = URL.createObjectURL(blob);
      const slug = session.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const partSuffix = rangeMode !== "all" ? `-${rangeMode}` : "";
      setPlayback("loading");
      setRecording({ url, filename: `${slug || "lvnchat"}${partSuffix}-${viewMode}.${extension}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Video export failed.";
      onToast(msg);
    } finally {
      abortRef.current = null;
      setIsExporting(false);
      setProgress(0);
    }
  };

  return (
    <Modal onClose={closeSettings} label="Export story" locked={isExporting} className="export-dialog">
      <div className="export-settings" aria-busy={isExporting}>
        <header className="export-header">
          <div>
            <p>Step {exportStep} of 2</p>
            <h2 ref={exportHeading} tabIndex={-1}>{exportStep === 1 ? "Export your story" : "Export settings"}</h2>
          </div>
          <button
            type="button"
            className="dialog-close"
            aria-label="Close export"
            onClick={closeSettings}
            disabled={isExporting}
          >
            <X size={20} />
          </button>
        </header>
        <div className="export-body">
          {exportStep === 1 ? (
            <>
              <div className="export-formats export-formats-four" role="group" aria-label="Export format">
                {([
                  { value: "video", label: "Video", icon: Film },
                  { value: "carousel", label: "Carousel", icon: LayoutGrid },
                  { value: "png", label: "Long PNG", icon: ImageIcon },
                  { value: "screenshots", label: "Screenshots", icon: Layers },
                ] as const).map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={exportType === value}
                    onClick={() => setExportType(value)}
                  >
                    <Icon size={14} />
                    {label}
                  </button>
                ))}
              </div>

              <p className="export-format-help">
                {exportType === "video" ? "Render your conversation as a video with optional audio."
                  : exportType === "carousel" ? "Split the conversation into slides for a carousel."
                    : exportType === "screenshots" ? "Save readable PNG pages that split between messages."
                      : "Save the full conversation as one tall image."}
              </p>
            </>
          ) : (
            <>
              {(exportType === "video" || exportType === "carousel") && (
                <div className="space-y-4 mb-5">
                  {exportType === "video" && (
                    <details className="export-proof">
                      <summary>Preview video</summary>
                      <VideoProof
                        session={session}
                        viewMode={viewMode}
                        darkMode={darkMode}
                        aspectRatio={aspectRatio}
                        startIndex={startIdx}
                        endIndex={endIdx}
                        partLabel={includeBadge ? partBadgeText : undefined}
                        hookText={hookText.trim() || undefined}
                        framing={framing}
                        voiceCaptions={voiceCaptions}
                        watermark={watermark}
                      />
                    </details>
                  )}

                  {/* Viral Packaging Controls */}
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-[var(--surface-radius)] space-y-3 border border-slate-200/70 dark:border-slate-700/60">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#008069]" />
                        <span>Viral Packaging</span>
                      </span>
                      <button
                        type="button"
                        onClick={suggestHook}
                        className="text-[11px] font-semibold text-[#008069] hover:underline cursor-pointer"
                      >
                        Auto-suggest hook
                      </button>
                    </div>
                    <input
                      type="text"
                      value={hookText}
                      onChange={(e) => setHookText(e.target.value)}
                      placeholder="Optional 3s Hook Banner (e.g. POV: GTBank replied at 2 AM…)"
                      className="w-full px-3 py-2 rounded-[var(--detail-radius)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setFraming("full-bleed")}
                        className={`py-1.5 px-2.5 rounded-[var(--detail-radius)] border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                          framing === "full-bleed"
                            ? "border-[#008069] bg-[#008069]/10 text-[#008069]"
                            : "border-slate-200 dark:border-slate-700 text-slate-500"
                        }`}
                      >
                        <span>Full Bleed</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFraming("phone-glass")}
                        className={`py-1.5 px-2.5 rounded-[var(--detail-radius)] border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                          framing === "phone-glass"
                            ? "border-[#008069] bg-[#008069]/10 text-[#008069]"
                            : "border-slate-200 dark:border-slate-700 text-slate-500"
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        <span>Phone Glass</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 pt-0.5">
                      {exportType === "video" && (
                        <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={voiceCaptions}
                            onChange={(e) => setVoiceCaptions(e.target.checked)}
                            className="rounded text-[#008069] w-3.5 h-3.5 cursor-pointer"
                          />
                          <span>Voice note karaoke captions</span>
                        </label>
                      )}
                      <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={watermark}
                          onChange={(e) => setWatermark(e.target.checked)}
                          className="rounded text-[#008069] w-3.5 h-3.5 cursor-pointer"
                        />
                        <span>Ending tag (Made with LvnChat)</span>
                      </label>
                    </div>
                  </div>

                  {/* Range Selection */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#008069]" />
                        <span>Episode Slice / Range</span>
                      </label>
                      <span className="text-[11px] text-[#008069] font-medium">
                        {exportCount} of {totalMsgs} messages
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRangeMode("all")}
                        className={`p-3 rounded-[var(--detail-radius)] border text-left text-xs transition-all cursor-pointer ${
                          rangeMode === "all"
                            ? "border-[#008069] bg-[#008069]/5 text-slate-900 dark:text-white ring-1 ring-[#008069]"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="font-semibold">Full Skit</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          All {totalMsgs} msgs
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRangeMode("part1");
                          setPartBadgeText("PART 1");
                          setIncludeBadge(true);
                        }}
                        className={`p-3 rounded-[var(--detail-radius)] border text-left text-xs transition-all cursor-pointer ${
                          rangeMode === "part1"
                            ? "border-[#008069] bg-[#008069]/5 text-slate-900 dark:text-white ring-1 ring-[#008069]"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="font-semibold">Part 1 Slice</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Msgs 1 to {halfPoint}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRangeMode("part2");
                          setPartBadgeText("PART 2");
                          setIncludeBadge(true);
                        }}
                        className={`p-3 rounded-[var(--detail-radius)] border text-left text-xs transition-all cursor-pointer ${
                          rangeMode === "part2"
                            ? "border-[#008069] bg-[#008069]/5 text-slate-900 dark:text-white ring-1 ring-[#008069]"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="font-semibold">Part 2 Slice</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Msgs {halfPoint + 1} to {totalMsgs}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRangeMode("custom")}
                        className={`p-3 rounded-[var(--detail-radius)] border text-left text-xs transition-all cursor-pointer ${
                          rangeMode === "custom"
                            ? "border-[#008069] bg-[#008069]/5 text-slate-900 dark:text-white ring-1 ring-[#008069]"
                            : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <div className="font-semibold">Custom Range</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Pick exact start & end
                        </div>
                      </button>
                    </div>

                    {rangeMode === "custom" && (
                      <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-[var(--detail-radius)] flex items-center gap-3 text-xs">
                        <div className="flex-1">
                          <label className="text-[10px] text-slate-400 font-semibold uppercase">
                            From Message #
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={totalMsgs}
                            value={customStart}
                            onChange={(e) =>
                              setCustomStart(
                                Math.max(1, Math.min(totalMsgs, parseInt(e.target.value) || 1)),
                              )
                            }
                            className="w-full mt-1 px-2.5 py-1.5 rounded-[var(--detail-radius)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          />
                        </div>
                        <div className="flex-1">
                          <label className="text-[10px] text-slate-400 font-semibold uppercase">
                            To Message #
                          </label>
                          <input
                            type="number"
                            min={customStart}
                            max={totalMsgs}
                            value={customEnd}
                            onChange={(e) =>
                              setCustomEnd(
                                Math.min(
                                  totalMsgs,
                                  Math.max(customStart, parseInt(e.target.value) || totalMsgs),
                                ),
                              )
                            }
                            className="w-full mt-1 px-2.5 py-1.5 rounded-[var(--detail-radius)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {exportType === "carousel" && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-[var(--detail-radius)] flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Messages added per slide
                      </span>
                      <Select
                        label="Messages per slide"
                        value={String(messagesPerSlide)}
                        onChange={(v) => setMessagesPerSlide(Number(v))}
                        options={[
                          { value: "3", label: "3 msgs (Punchy)" },
                          { value: "4", label: "4 msgs (Balanced)" },
                          { value: "5", label: "5 msgs (Dense)" },
                        ]}
                      />
                    </div>
                  )}

                  {exportType === "video" && (
                    <>
                      {/* Mastered Audio Track Toggle */}
                      <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/50 rounded-[var(--detail-radius)] flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-slate-800 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={includeAudio}
                            onChange={(e) => setIncludeAudio(e.target.checked)}
                            className="rounded text-[#008069] focus:ring-[#008069] w-4 h-4 cursor-pointer"
                          />
                          <Volume2 className="w-4 h-4 text-[#008069]" />
                          <span>Include Mastered Audio (Voice Notes, Pops & SFX)</span>
                        </label>
                      </div>

                      {/* Part Badge Option */}
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-[var(--detail-radius)] flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={includeBadge}
                            onChange={(e) => setIncludeBadge(e.target.checked)}
                            className="rounded text-[#008069] focus:ring-[#008069] w-4 h-4 cursor-pointer"
                          />
                          <span>Show Episode Header Badge</span>
                        </label>
                        {includeBadge && (
                          <input
                            type="text"
                            value={partBadgeText}
                            onChange={(e) => setPartBadgeText(e.target.value)}
                            placeholder="PART 1"
                            className="w-24 px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-[var(--detail-radius)] text-xs font-bold text-center"
                          />
                        )}
                      </div>

                      {/* Quality & Aspect Ratio */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                            Aspect Ratio
                          </label>
                          <Select
                            label="Aspect ratio"
                            value={aspectRatio}
                            onChange={(v) => setAspectRatio(v as typeof aspectRatio)}
                            options={[
                              { value: "9:16", label: "9:16 · Vertical" },
                              { value: "1:1", label: "1:1 · Square" },
                              { value: "16:9", label: "16:9 · Landscape" },
                            ]}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                            Frame Rate
                          </label>
                          <Select
                            label="Frame rate"
                            value={String(fps)}
                            onChange={(v) => setFps(Number(v) as 30 | 60)}
                            options={[
                              { value: "30", label: "30 FPS" },
                              { value: "60", label: "60 FPS" },
                            ]}
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {exportType === "screenshots" && (
                <div className="episode-fields">
                  <label>Screenshot layout
                    <Select label="Screenshot layout" value={screenshotFormat} onChange={value => setScreenshotFormat(value as typeof screenshotFormat)} options={[
                      { value: "portrait", label: "Tall portrait (9:16)" }, { value: "social", label: "Social portrait (4:5)" }, { value: "wide", label: "Web landscape (16:9)" },
                    ]} />
                  </label>
                  <div className="episode-columns">
                    <label>First message<input type="number" min="1" max={totalMsgs} value={screenshotStart} onChange={event => setScreenshotStart(event.target.value)} /></label>
                    <label>Last message<input type="number" min="1" max={totalMsgs} placeholder={String(totalMsgs)} value={screenshotEnd} onChange={event => setScreenshotEnd(event.target.value)} /></label>
                  </div>
                  <p>Swipe through the exported pages in order. A clipped bubble reappears on the next screen. Long messages continue with a few lines of overlap.</p>
                  {screenshotRangeValid && <ScreenshotProof key={pageKey} session={session} start={firstScreenshotMessage-1} end={lastScreenshotMessage}
                    format={screenshotFormat} darkMode={Boolean(darkMode)} adjustments={pageOffsets}
                    onAdjust={(index, offset) => setPageChanges(prev => ({ ...prev, [pageKey]: { ...prev[pageKey], [index]: offset } }))} />}
                  {!screenshotRangeValid && <p role="status">Choose a valid message range.</p>}
                </div>
              )}
              {exportType !== "carousel" && exportType !== "screenshots" && (
                <div className="mb-5">
                  <label className="block text-xs text-slate-500 mb-2">
                    Export resolution
                  </label>
                  <Select
                    label="Export resolution"
                    value={String(resolution)}
                    onChange={(v) => setResolution(Number(v) as 1080 | 2160)}
                    options={[
                      { value: "1080", label: "1080p · Full HD" },
                      { value: "2160", label: "2160p · 4K Ultra HD" },
                    ]}
                  />
                  <p className="text-xs text-slate-400 mt-2">
                    {exportType === "png"
                      ? "Exports a crisp full-length PNG storyboard of all messages."
                      : includeAudio
                        ? "Exports include synchronized message pops, sound effects, and synthesized character voice notes."
                        : "Silent video export selected."}
                  </p>
                </div>
              )}

            </>
          )}
        </div>
        <footer className="export-footer">
          {/* Progress Bar */}
          {isExporting && (
            <div className="mb-4">
              <div role="status" className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                <span>{statusLabel}</span>
                <span className="tabular-nums">{progress}%</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className="bg-[#008069] h-full transition-all duration-150 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="export-footer-actions">
            {exportStep === 1 ? (
              <button type="button" className="primary-button" onClick={() => changeStep(2)}>Continue</button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={isExporting ? handleCancelRender : () => changeStep(1)}
                  className="secondary-button flex-1 cursor-pointer"
                >
                  {isExporting ? "Stop render" : "Back"}
                </button>
                <button
                  type="button"
                  onClick={handleStartExport}
                  disabled={isExporting || (exportType === "screenshots" ? !screenshotRangeValid : exportType !== "png" ? exportCount < 1 : !totalMsgs)}
                  className="primary-button flex-1 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Rendering…</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>
                        {exportType === "video"
                          ? "Export Video"
                          : exportType === "carousel"
                            ? "Generate Carousel"
                            : exportType === "screenshots" ? "Save screenshots" : "Save PNG"}
                      </span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </Modal>
  );
}

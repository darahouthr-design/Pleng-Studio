import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Download,
  Share2,
  CheckCircle2,
  Loader2,
  Smartphone,
  Radio,
  Square,
} from 'lucide-react';
import { studioAudio } from '../audio/AudioEngine';
import { INSTRUMENT_ORDER } from '../audio/theory';
import { SongProject } from '../types/music';

interface ExportModalProps {
  isOpen: boolean;
  project: SongProject;
  currentStep?: number;
  backingBeatName?: string | null;
  onUpdateTitle: (title: string) => void;
  onSyncPlayState: (playing: boolean) => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  project,
  currentStep = 0,
  backingBeatName = null,
  onUpdateTitle,
  onSyncPlayState,
  onClose,
}) => {
  const [exportTab, setExportTab] = useState<'offline' | 'live'>('offline');
  const [loopCount, setLoopCount] = useState<number>(4);
  const [liveStopLoops, setLiveStopLoops] = useState<number | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [fileExt, setFileExt] = useState<string>('wav');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  // Unlimited Live Audio Capture state
  const [isCapturingLive, setIsCapturingLive] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(0);

  const lastProjectUpdatedRef = useRef<number>(project.updatedAt);
  const autoStopTimerRef = useRef<number | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  audioUrlRef.current = audioUrl;

  const clearPreviousResult = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      setAudioUrl(null);
      setAudioBlob(null);
    }
    setShareStatus(null);
    setErrorMsg(null);
  }, []);

  useEffect(() => {
    return () => {
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
      }
      if (autoStopTimerRef.current !== null) {
        window.clearTimeout(autoStopTimerRef.current);
      }
    };
  }, []);

  // Automatically invalidate stale exported audio whenever the user modifies the sequencer arrangement
  useEffect(() => {
    if (project.updatedAt !== lastProjectUpdatedRef.current) {
      lastProjectUpdatedRef.current = project.updatedAt;
      if (!isCapturingLive) {
        clearPreviousResult();
      }
    }
  }, [project.updatedAt, isCapturingLive, clearPreviousResult]);

  useEffect(() => {
    if (!isCapturingLive) return;
    const timer = window.setInterval(() => {
      setLiveSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isCapturingLive]);

  useEffect(() => {
    if (!isOpen) return;
    setShareStatus(null);
    setErrorMsg(null);
  }, [isOpen, loopCount]);

  // Accurate summary of what has been built in the Sequencer (រៀបចំចង្វាក់)
  const arrangementSummary = useMemo(() => {
    const anySolo = INSTRUMENT_ORDER.some((id) => project.tracks[id]?.solo);
    let activeTracks = 0;
    let totalPlacedNotes = 0;
    let customSpeedLanes = 0;
    let stretchedNotes = 0;

    INSTRUMENT_ORDER.forEach((id) => {
      const track = project.tracks[id];
      if (!track) return;
      const audible = !track.muted && (!anySolo || track.solo);
      const stepEntries = Object.entries(track.steps);
      const trackHasNotes = stepEntries.some(
        ([stepKey, notes]) => Number(stepKey) < project.stepCount && notes.length > 0
      );
      if (audible && trackHasNotes) {
        activeTracks += 1;
      }
      if (audible) {
        stepEntries.forEach(([stepKey, notes]) => {
          if (Number(stepKey) < project.stepCount) {
            totalPlacedNotes += notes.length;
          }
        });
        customSpeedLanes += Object.keys(track.noteSpeeds ?? {}).length;
        Object.entries(track.stepLengths ?? {}).forEach(([k, len]) => {
          const stepNum = Number(k.split(':')[0]);
          if (stepNum < project.stepCount && len > 1) {
            stretchedNotes += 1;
          }
        });
      }
    });

    return {
      activeTracks,
      totalPlacedNotes,
      customSpeedLanes,
      stretchedNotes,
    };
  }, [project]);

  const handleStopLiveCapture = useCallback(async () => {
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    try {
      const { blob, extension } = await studioAudio.stopLiveAudioCapture();
      studioAudio.stop();
      onSyncPlayState(false);
      setIsCapturingLive(false);
      const url = URL.createObjectURL(blob);
      setFileExt(extension);
      setAudioBlob(blob);
      setAudioUrl(url);
    } catch (err) {
      setIsCapturingLive(false);
      setErrorMsg(err instanceof Error ? err.message : 'មិនអាចបញ្ឈប់ការថតបានទេ។');
    }
  }, [onSyncPlayState]);

  if (!isOpen) return null;

  const stepDur = 60 / project.bpm / 4;
  const oneLoopSec = project.stepCount * stepDur;
  const estDurationSec = Math.round(oneLoopSec * loopCount);
  const baseFileName =
    (project.title || 'pleng-mix')
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '') || 'pleng_studio_mix';
  const safeFileName = `${baseFileName}.${fileExt}`;

  const handleRenderOffline = async () => {
    setIsRendering(true);
    setProgress(5);
    clearPreviousResult();
    studioAudio.setProject(project);

    try {
      const { blob } = await studioAudio.renderProjectToWav(project, loopCount, (pct) => {
        setProgress(pct);
      });
      const url = URL.createObjectURL(blob);
      setFileExt('wav');
      setAudioBlob(blob);
      setAudioUrl(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'មានបញ្ហាក្នុងការបម្លែងឯកសារសំឡេង សូមព្យាយាមម្តងទៀត។'
      );
    } finally {
      setIsRendering(false);
    }
  };

  const handleStartLiveCapture = async () => {
    clearPreviousResult();
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }

    // Restart cleanly from Step 1 so live recording captures the exact arranged sequencer beat from the beginning
    studioAudio.stop();
    studioAudio.setProject(project);
    const ok = await studioAudio.startLiveAudioCapture();
    if (!ok) {
      setErrorMsg('កម្មវិធីរុករកនេះមិនគាំទ្រការថតសំឡេងផ្ទាល់ទេ សូមប្រើមុខងារ Render WAV។');
      return;
    }

    studioAudio.start(0);
    onSyncPlayState(true);
    setLiveSeconds(0);
    setIsCapturingLive(true);

    if (liveStopLoops !== null && liveStopLoops >= 1) {
      const targetMs = Math.round((oneLoopSec * liveStopLoops + 0.45) * 1000);
      autoStopTimerRef.current = window.setTimeout(() => {
        void handleStopLiveCapture();
      }, targetMs);
    }
  };

  const handleMobileShare = async () => {
    if (!audioBlob) return;
    const file = new File([audioBlob], safeFileName, { type: audioBlob.type || 'audio/wav' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: project.title || 'Pleng Studio Mix',
        });
        setShareStatus('បានបញ្ជូនទៅផ្ទាំងរក្សាទុកក្នុងទូរស័ព្ទរួចរាល់!');
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setShareStatus('សូមចុចប៊ូតុង "ទាញយកឯកសារ" ដើម្បីរក្សាទុកក្នុងទូរស័ព្ទ។');
        }
      }
    }
  };

  const supportsFileShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  const displayStep = (currentStep % project.stepCount) + 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-[#151821] border border-white/[0.1] rounded-t-2xl sm:rounded-2xl w-full max-w-lg p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="export-modal-title" className="text-lg font-semibold text-white">
              ទាញយកភ្លេង & ថតផ្ទាល់តាមចង្វាក់ (Export)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              បម្លែង ឬថតផ្ទាល់តាមអ្វីដែលបានរៀបចំចង្វាក់ ល្បឿន ប្រវែងកាឡោន និងការ Mix ទាំងអស់
            </p>
          </div>
          <button
            type="button"
            disabled={isCapturingLive}
            onClick={onClose}
            aria-label="Close export modal"
            className="min-w-[40px] min-h-[40px] rounded-lg bg-[#1E2230] hover:bg-[#272C3D] disabled:opacity-40 flex items-center justify-center text-slate-300 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean unboxed sequencer arrangement summary */}
        <div className="pb-3 border-b border-white/[0.08] space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300 font-mono-tabular">
            <span className="font-semibold text-amber-300">
              {arrangementSummary.activeTracks} ឧបករណ៍សកម្ម
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>{project.stepCount} Steps</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>{project.bpm} BPM</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>
              {project.scaleRoot} {project.scaleType === 'major' ? 'Major' : 'Minor'}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span>{arrangementSummary.totalPlacedNotes} ណោត</span>
          </div>
          {(arrangementSummary.customSpeedLanes > 0 ||
            arrangementSummary.stretchedNotes > 0 ||
            backingBeatName) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 font-mono-tabular">
              {arrangementSummary.customSpeedLanes > 0 && (
                <span>{arrangementSummary.customSpeedLanes} កាឡោនល្បឿនផ្ទាល់ខ្លួន</span>
              )}
              {arrangementSummary.customSpeedLanes > 0 && arrangementSummary.stretchedNotes > 0 && (
                <span aria-hidden="true">·</span>
              )}
              {arrangementSummary.stretchedNotes > 0 && (
                <span>{arrangementSummary.stretchedNotes} ណោតអូសវែង</span>
              )}
              {backingBeatName && (
                <>
                  {(arrangementSummary.customSpeedLanes > 0 ||
                    arrangementSummary.stretchedNotes > 0) && <span aria-hidden="true">·</span>}
                  <span className="truncate max-w-[240px]">Beat: {backingBeatName}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Song Name */}
        <div className="space-y-1.5">
          <label htmlFor="export-song-title" className="block text-xs font-medium text-slate-300">
            ឈ្មោះបទភ្លេង (Song Title)
          </label>
          <input
            id="export-song-title"
            type="text"
            value={project.title}
            onChange={(e) => onUpdateTitle(e.target.value)}
            placeholder="បទភ្លេងថ្មីរបស់ខ្ញុំ"
            className="w-full min-h-[44px] bg-[#0D0F14] border border-white/[0.1] rounded-lg px-3.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>

        {/* Mode Tabs: Offline WAV Unlimited vs Live Unlimited Recording */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#0D0F14] border border-white/[0.08] rounded-xl">
          <button
            type="button"
            disabled={isCapturingLive}
            onClick={() => setExportTab('offline')}
            className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              exportTab === 'offline'
                ? 'bg-amber-500 text-[#0D0F14]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            បម្លែង WAV តាមចង្វាក់
          </button>
          <button
            type="button"
            disabled={isRendering}
            onClick={() => setExportTab('live')}
            className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              exportTab === 'live'
                ? 'bg-amber-500 text-[#0D0F14]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            ថតផ្ទាល់ (Live Capture)
          </button>
        </div>

        {exportTab === 'offline' ? (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">
                  ចំនួនជុំ ({project.stepCount} Steps/ជុំ)
                </span>
                <span className="font-mono-tabular text-amber-400 font-semibold">
                  រយៈពេលសរុប {formatDuration(estDurationSec)}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {[1, 4, 8, 16, 32].map((count) => {
                  const sec = Math.round(oneLoopSec * count);
                  const active = loopCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        setLoopCount(count);
                        clearPreviousResult();
                      }}
                      className={`min-h-[46px] rounded-lg border p-1.5 text-center transition-colors ${
                        active
                          ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                          : 'bg-[#0D0F14] border-white/[0.08] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-semibold whitespace-nowrap">{count} ជុំ</div>
                      <div className="font-mono-tabular text-[10px] text-slate-400">
                        {formatDuration(sec)}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Unlimited Custom Loops / Duration Input */}
              <div className="flex items-center justify-between gap-3 bg-[#0D0F14] border border-white/[0.08] rounded-lg px-3 py-2">
                <label htmlFor="custom-loop-count" className="text-xs text-slate-300">
                  ឬវាយបញ្ចូលចំនួនជុំតាមចិត្ត (មិនកំណត់):
                </label>
                <input
                  id="custom-loop-count"
                  type="number"
                  min={1}
                  value={loopCount}
                  onChange={(e) => {
                    const v = Math.max(1, Number(e.target.value) || 1);
                    setLoopCount(v);
                    clearPreviousResult();
                  }}
                  className="w-20 bg-[#151821] border border-white/[0.12] rounded px-2 py-1 text-center font-mono-tabular text-sm font-semibold text-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>
            </div>

            {!audioUrl && (
              <button
                type="button"
                disabled={isRendering}
                onClick={handleRenderOffline}
                className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#0D0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {isRendering ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>កំពុងបម្លែងសំឡេង... {progress}%</span>
                  </>
                ) : (
                  <span>បង្កើតឯកសារសំឡេង WAV ({formatDuration(estDurationSec)})</span>
                )}
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-slate-300 leading-relaxed">
                  ចាប់ផ្តើមថតផ្ទាល់ពី Step 1 តាមចង្វាក់ដែលបានរៀបចំ រួមទាំងការលេងបន្ថែមផ្ទាល់
                </span>
                <div className="text-right shrink-0">
                  <div className="font-mono-tabular text-base font-semibold text-amber-400">
                    {formatDuration(liveSeconds)}
                  </div>
                  {isCapturingLive && (
                    <div className="font-mono-tabular text-[11px] text-slate-400">
                      Step {String(displayStep).padStart(3, '0')}/{project.stepCount}
                    </div>
                  )}
                </div>
              </div>

              {/* Optional Loop-Synced Auto-Stop Selector */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-400">
                  របៀបបញ្ឈប់ការថតផ្ទាល់:
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {([null, 1, 2, 4, 8] as Array<number | null>).map((target) => {
                    const active = liveStopLoops === target;
                    const sec = target !== null ? Math.round(oneLoopSec * target) : 0;
                    return (
                      <button
                        key={target === null ? 'manual' : target}
                        type="button"
                        disabled={isCapturingLive}
                        onClick={() => setLiveStopLoops(target)}
                        className={`min-h-[42px] px-1.5 py-1 rounded-lg border text-center transition-colors disabled:opacity-50 ${
                          active
                            ? 'bg-amber-500/20 border-amber-500 text-amber-200'
                            : 'bg-[#0D0F14] border-white/[0.08] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-[11px] font-semibold whitespace-nowrap">
                          {target === null ? 'ដោយដៃ' : `${target} ជុំ`}
                        </div>
                        <div className="font-mono-tabular text-[10px] text-slate-400">
                          {target === null ? 'មិនកំណត់' : formatDuration(sec)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {!isCapturingLive ? (
                <button
                  type="button"
                  onClick={handleStartLiveCapture}
                  className="w-full min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Radio className="w-4 h-4 shrink-0" />
                  <span>
                    {liveStopLoops !== null
                      ? `ចាប់ផ្តើមថតផ្ទាល់ (${liveStopLoops} ជុំ · Step 1)`
                      : 'ចាប់ផ្តើមថតផ្ទាល់ពី Step 1'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopLiveCapture}
                  className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Square className="w-4 h-4 fill-current shrink-0" />
                  <span>បញ្ឈប់ការថត និងទទួលឯកសារ ({formatDuration(liveSeconds)})</span>
                </button>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Ready to Download & Save on Phone */}
        {audioUrl && audioBlob && (
          <div className="space-y-4 pt-3 border-t border-white/[0.08]">
            <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                បង្កើតឯកសារសំឡេងរួចរាល់ ({(audioBlob.size / (1024 * 1024)).toFixed(2)} MB · .
                {fileExt.toUpperCase()})
              </span>
            </div>

            <audio controls src={audioUrl} className="w-full h-10" />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={audioUrl}
                download={safeFileName}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold text-sm flex items-center justify-center gap-2 transition-colors text-center whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>ទាញយក .{fileExt.toUpperCase()}</span>
              </a>

              {supportsFileShare && (
                <button
                  type="button"
                  onClick={handleMobileShare}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1F2433] hover:bg-[#282F42] border border-white/[0.1] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>រក្សាទុកលើទូរស័ព្ទ</span>
                </button>
              )}
            </div>

            {shareStatus && <p className="text-xs text-amber-300">{shareStatus}</p>}

            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-[#0E1016] border border-white/[0.06] text-xs text-slate-400 leading-relaxed">
              <Smartphone className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
              <span>
                ឯកសារភ្លេងនឹងរក្សាទុកក្នុងថត Downloads / Files នៃទូរស័ព្ទរបស់អ្នក ហើយអាចចាក់ស្តាប់ ឬប្រើក្នុងកម្មវិធីកាត់តវីដេអូបានភ្លាមៗ។
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

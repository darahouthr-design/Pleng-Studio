import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Upload,
  Disc3,
  Radio,
  Square,
  Download,
  Share2,
  RotateCcw,
  Sparkles,
  ArrowLeftRight,
} from 'lucide-react';
import { DeckId, DeckState, djEngine } from '../audio/DjEngine';
import { GENRE_PRESETS } from '../audio/presets';
import { SongProject } from '../types/music';

interface DjDeckConsoleProps {
  studioProject: SongProject;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const DjDeckConsole: React.FC<DjDeckConsoleProps> = ({ studioProject }) => {
  const [, setTick] = useState(0);
  const [loadingDeck, setLoadingDeck] = useState<DeckId | null>(null);
  const [djError, setDjError] = useState<string | null>(null);

  // DJ Live Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedExt, setRecordedExt] = useState<string>('webm');
  const [autoMixing, setAutoMixing] = useState(false);

  const fileInputARef = useRef<HTMLInputElement | null>(null);
  const fileInputBRef = useRef<HTMLInputElement | null>(null);
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    djEngine.setOnUpdate(() => {
      setTick((t) => (t + 1) % 1000000);
    });
    return () => {
      djEngine.setOnUpdate(null);
    };
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => setRecordSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  // Center Master Spectrum Visualizer
  useEffect(() => {
    let rafId = 0;
    const freqData = new Uint8Array(new ArrayBuffer(64));

    const draw = () => {
      const canvas = spectrumCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const hasData = djEngine.getAnalyserData(freqData);
          const playing = djEngine.getDeck('A').isPlaying || djEngine.getDeck('B').isPlaying;
          const bars = 24;
          const gap = 3;
          const bw = (w - gap * (bars - 1)) / bars;

          for (let i = 0; i < bars; i++) {
            const val = hasData && playing ? Math.max(0.08, freqData[i] / 255) : 0.08;
            const bh = Math.max(3, val * (h - 4));
            const x = i * (bw + gap);
            const y = h - bh;
            ctx.fillStyle = val > 0.7 ? '#FBBF24' : val > 0.35 ? '#F59E0B' : 'rgba(245, 158, 11, 0.35)';
            ctx.beginPath();
            ctx.roundRect(x, y, bw, bh, 2);
            ctx.fill();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const deckA = djEngine.getDeck('A');
  const deckB = djEngine.getDeck('B');
  const crossfader = djEngine.getCrossfader();
  const masterVolume = djEngine.getMasterVolume();

  const handleLoadStudio = async (id: DeckId) => {
    setLoadingDeck(id);
    setDjError(null);
    try {
      await djEngine.loadStudioProjectToDeck(id, studioProject, 4);
    } catch {
      setDjError('មិនអាចផ្ទុកភ្លេង Studio ចូល Deck បានទេ សូមព្យាយាមម្តងទៀត។');
    } finally {
      setLoadingDeck(null);
    }
  };

  const handleLoadPreset = async (id: DeckId, presetId: string) => {
    const preset = GENRE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setLoadingDeck(id);
    setDjError(null);
    try {
      await djEngine.loadStudioProjectToDeck(
        id,
        {
          ...structuredClone(preset.project),
          id: `dj_${preset.id}`,
          updatedAt: Date.now(),
        },
        4
      );
    } catch {
      setDjError('មិនអាចផ្ទុកគំរូភ្លេងបានទេ។');
    } finally {
      setLoadingDeck(null);
    }
  };

  const handleLoadStarterPair = async () => {
    setLoadingDeck('A');
    setDjError(null);
    try {
      await djEngine.loadStudioProjectToDeck('A', studioProject, 4);
      const altPreset = GENRE_PRESETS[3]; // Modern Romvong
      await djEngine.loadStudioProjectToDeck(
        'B',
        {
          ...structuredClone(altPreset.project),
          id: 'dj_starter_b',
          updatedAt: Date.now(),
        },
        4
      );
    } catch {
      setDjError('មានបញ្ហាក្នុងការផ្ទុកភ្លេងគំរូ។');
    } finally {
      setLoadingDeck(null);
    }
  };

  const handleFileUpload = async (id: DeckId, file?: File) => {
    if (!file) return;
    setLoadingDeck(id);
    setDjError(null);
    try {
      await djEngine.loadFileToDeck(id, file);
    } catch {
      setDjError('មិនអាចអានឯកសារសំឡេងនេះបានទេ សូមជ្រើស MP3, WAV ឬ M4A។');
    } finally {
      setLoadingDeck(null);
    }
  };

  const handleAutoCrossfade = () => {
    if (autoMixing) return;
    setAutoMixing(true);
    const startVal = djEngine.getCrossfader();
    const targetVal = startVal <= 0 ? 1 : -1;
    const durationMs = 2800;
    const startTime = performance.now();

    if (targetVal > 0 && deckB.buffer && !deckB.isPlaying) {
      djEngine.playDeck('B');
    } else if (targetVal < 0 && deckA.buffer && !deckA.isPlaying) {
      djEngine.playDeck('A');
    }

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      djEngine.setCrossfader(startVal + (targetVal - startVal) * eased);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        setAutoMixing(false);
      }
    };
    requestAnimationFrame(step);
  };

  const handleStartDjRecord = () => {
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
      setRecordedBlob(null);
    }
    const ok = djEngine.startLiveRecording();
    if (!ok) {
      setDjError('កម្មវិធីរុករកនេះមិនគាំទ្រការថតសំឡេងផ្ទាល់ទេ។');
      return;
    }
    setRecordSec(0);
    setIsRecording(true);
  };

  const handleStopDjRecord = async () => {
    try {
      const { blob, extension } = await djEngine.stopLiveRecording();
      setIsRecording(false);
      const url = URL.createObjectURL(blob);
      setRecordedExt(extension);
      setRecordedBlob(blob);
      setRecordedUrl(url);
    } catch {
      setIsRecording(false);
    }
  };

  const handleShareDjMix = async () => {
    if (!recordedBlob) return;
    const filename = `DJ_Mix_${Date.now()}.${recordedExt}`;
    const file = new File([recordedBlob], filename, { type: recordedBlob.type || 'audio/webm' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Pleng Studio DJ Mix' });
      } catch {
        // Ignore cancel
      }
    }
  };

  const supportsFileShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  return (
    <section aria-label="DJ Dual Deck Mixing Console" className="space-y-4">
      {/* Top DJ Bar */}
      <div className="bg-[#151821] border border-white/[0.08] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            ក្បាលចាក់ DJ Dual-Deck (DJ Turntable Mixer)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            បង្វិលថាស Scratch លៃតម្រូវ EQ, Filter, Crossfader និងលាយបទភ្លេង ២ ខ្សែបញ្ចូលគ្នាផ្ទាល់
          </p>
        </div>

        <button
          type="button"
          disabled={loadingDeck !== null}
          onClick={handleLoadStarterPair}
          className="min-h-[42px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-[#0D0F14] font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          <span>ផ្ទុកភ្លេងគំរូ Deck A + B ភ្លាម</span>
        </button>
      </div>

      {djError && (
        <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
          {djError}
        </div>
      )}

      {/* 3-Column DJ Hardware Console: Deck A | Center Mixer | Deck B */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px_1fr] gap-4 items-stretch">
        <DeckUnit
          deck={deckA}
          accentHex="#F59E0B"
          isLoading={loadingDeck === 'A'}
          onLoadStudio={() => handleLoadStudio('A')}
          onLoadPreset={(p) => handleLoadPreset('A', p)}
          onClickUpload={() => fileInputARef.current?.click()}
          fileInputRef={fileInputARef}
          onFileSelected={(f) => handleFileUpload('A', f)}
        />

        {/* Center DJ Mixer, EQ, Crossfader, FX & Live Recording */}
        <div className="bg-[#12151D] border border-white/[0.09] rounded-xl p-4 flex flex-col justify-between gap-4">
          {/* Master Meter & Volume */}
          <div className="space-y-2.5 pb-3 border-b border-white/[0.07]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Center DJ Mixer</span>
              <span className="font-mono-tabular text-xs text-amber-400">
                Master {Math.round(masterVolume * 100)}%
              </span>
            </div>

            <div className="bg-[#0B0D12] border border-white/[0.06] rounded-lg px-3 py-2 flex items-center justify-center">
              <canvas ref={spectrumCanvasRef} width={260} height={34} className="block w-full" />
            </div>

            <input
              type="range"
              min={0}
              max={1.1}
              step={0.02}
              value={masterVolume}
              onChange={(e) => djEngine.setMasterVolume(Number(e.target.value))}
              aria-label="DJ Master Volume"
              className="studio-slider w-full"
            />
          </div>

          {/* Dual 3-Band EQ & Filter */}
          <div className="grid grid-cols-2 gap-3 pb-3 border-b border-white/[0.07]">
            <DeckEqColumn deck={deckA} label="EQ Deck A" accentClass="text-amber-400" />
            <DeckEqColumn deck={deckB} label="EQ Deck B" accentClass="text-sky-400" />
          </div>

          {/* Crossfader A <-> B */}
          <div className="space-y-2.5 pb-3 border-b border-white/[0.07]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-400">DECK A</span>
              <span className="font-mono-tabular text-slate-300">
                {Math.abs(crossfader) < 0.08
                  ? 'CENTER 50/50'
                  : crossfader < 0
                  ? `A ${Math.round(Math.abs(crossfader) * 100)}%`
                  : `B ${Math.round(crossfader * 100)}%`}
              </span>
              <span className="font-semibold text-sky-400">DECK B</span>
            </div>

            <input
              type="range"
              min={-1}
              max={1}
              step={0.02}
              value={crossfader}
              onChange={(e) => djEngine.setCrossfader(Number(e.target.value))}
              aria-label="DJ Crossfader"
              className="studio-slider w-full"
            />

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => djEngine.setCrossfader(-1)}
                className="min-h-[34px] rounded bg-[#1A1E2A] hover:bg-[#23293A] text-[11px] font-medium text-amber-300"
              >
                Full A
              </button>
              <button
                type="button"
                onClick={() => djEngine.setCrossfader(0)}
                className="min-h-[34px] rounded bg-[#1A1E2A] hover:bg-[#23293A] text-[11px] font-medium text-slate-200"
              >
                Mid
              </button>
              <button
                type="button"
                onClick={() => djEngine.setCrossfader(1)}
                className="min-h-[34px] rounded bg-[#1A1E2A] hover:bg-[#23293A] text-[11px] font-medium text-sky-300"
              >
                Full B
              </button>
              <button
                type="button"
                disabled={autoMixing}
                onClick={handleAutoCrossfade}
                className="min-h-[34px] rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-[11px] font-semibold text-amber-300 flex items-center justify-center gap-1"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Auto</span>
              </button>
            </div>
          </div>

          {/* DJ Sound FX Pads */}
          <div className="space-y-2 pb-3 border-b border-white/[0.07]">
            <div className="text-xs font-medium text-slate-300">សំឡេង DJ FX ពិសេស</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onPointerDown={() => djEngine.triggerDjFx('horn')}
                className="min-h-[42px] rounded-lg bg-[#1A1E2B] hover:bg-amber-500/20 border border-white/[0.08] hover:border-amber-500/40 text-xs font-medium text-white active:scale-95 transition-transform"
              >
                ស៊ីរ៉ែន DJ (Horn)
              </button>
              <button
                type="button"
                onPointerDown={() => djEngine.triggerDjFx('riser')}
                className="min-h-[42px] rounded-lg bg-[#1A1E2B] hover:bg-amber-500/20 border border-white/[0.08] hover:border-amber-500/40 text-xs font-medium text-white active:scale-95 transition-transform"
              >
                សំឡេងឡើង (Riser)
              </button>
              <button
                type="button"
                onPointerDown={() => djEngine.triggerDjFx('drop')}
                className="min-h-[42px] rounded-lg bg-[#1A1E2B] hover:bg-sky-500/20 border border-white/[0.08] hover:border-sky-500/40 text-xs font-medium text-white active:scale-95 transition-transform"
              >
                Bass Drop
              </button>
              <button
                type="button"
                onPointerDown={() => djEngine.triggerDjFx('scratch')}
                className="min-h-[42px] rounded-lg bg-[#1A1E2B] hover:bg-sky-500/20 border border-white/[0.08] hover:border-sky-500/40 text-xs font-medium text-white active:scale-95 transition-transform"
              >
                Scratch FX
              </button>
            </div>
          </div>

          {/* Unlimited Live DJ Mix Recorder */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">ថតសំឡេង Mix DJ (មិនកំណត់នាទី)</span>
              <span className="font-mono-tabular text-amber-400 font-semibold">
                {formatTime(recordSec)}
              </span>
            </div>

            {!isRecording ? (
              <button
                type="button"
                onClick={handleStartDjRecord}
                className="w-full min-h-[44px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Radio className="w-4 h-4" />
                <span>ចាប់ផ្តើមថតការ Mix DJ</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopDjRecord}
                className="w-full min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>បញ្ឈប់ការថត ({formatTime(recordSec)})</span>
              </button>
            )}

            {recordedUrl && (
              <div className="space-y-2 pt-2">
                <audio controls src={recordedUrl} className="w-full h-9" />
                <div className="flex items-center gap-2">
                  <a
                    href={recordedUrl}
                    download={`DJ_Mix.${recordedExt}`}
                    className="flex-1 min-h-[40px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>ទាញយក DJ Mix</span>
                  </a>
                  {supportsFileShare && (
                    <button
                      type="button"
                      onClick={handleShareDjMix}
                      className="min-h-[40px] px-3 rounded-lg bg-[#1C212E] border border-white/[0.1] text-white text-xs flex items-center gap-1.5"
                    >
                      <Share2 className="w-3.5 h-3.5 text-amber-400" />
                      <span>រក្សាទុក</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <DeckUnit
          deck={deckB}
          accentHex="#0EA5E9"
          isLoading={loadingDeck === 'B'}
          onLoadStudio={() => handleLoadStudio('B')}
          onLoadPreset={(p) => handleLoadPreset('B', p)}
          onClickUpload={() => fileInputBRef.current?.click()}
          fileInputRef={fileInputBRef}
          onFileSelected={(f) => handleFileUpload('B', f)}
        />
      </div>
    </section>
  );
};

interface DeckUnitProps {
  deck: DeckState;
  accentHex: string;
  isLoading: boolean;
  onLoadStudio: () => void;
  onLoadPreset: (presetId: string) => void;
  onClickUpload: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileSelected: (file?: File) => void;
}

const DeckUnit: React.FC<DeckUnitProps> = ({
  deck,
  accentHex,
  isLoading,
  onLoadStudio,
  onLoadPreset,
  onClickUpload,
  fileInputRef,
  onFileSelected,
}) => {
  const platterDragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const effectiveBpm = (deck.baseBpm * deck.playbackRate).toFixed(1);
  const pitchPct = ((deck.playbackRate - 1) * 100).toFixed(1);
  const rotationDeg = (deck.position * 180 * deck.playbackRate) % 360;

  return (
    <div className="bg-[#151821] border border-white/[0.08] rounded-xl p-4 flex flex-col justify-between gap-4">
      {/* Header & Source Loading */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="px-2 py-0.5 rounded text-xs font-bold text-[#0D0F14] shrink-0"
              style={{ backgroundColor: accentHex }}
            >
              DECK {deck.id}
            </span>
            <h3 className="text-sm font-semibold text-white truncate">{deck.title}</h3>
          </div>

          <span className="font-mono-tabular text-xs font-semibold text-slate-200 shrink-0">
            {effectiveBpm} BPM
          </span>
        </div>

        {/* Load buttons: Current Studio, Preset, or Device Audio File */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isLoading}
            onClick={onLoadStudio}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#1D2230] hover:bg-[#272D3F] border border-white/[0.08] text-xs font-medium text-white transition-colors"
          >
            {isLoading ? 'កំពុងផ្ទុក...' : 'ផ្ទុកភ្លេង Studio'}
          </button>

          <select
            aria-label={`Load preset to Deck ${deck.id}`}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) {
                onLoadPreset(e.target.value);
                e.target.value = '';
              }
            }}
            className="min-h-[36px] bg-[#0E1016] border border-white/[0.08] rounded-lg px-2 text-xs text-slate-300 cursor-pointer"
          >
            <option value="" disabled>
              គំរូភ្លេង...
            </option>
            {GENRE_PRESETS.filter((p) => p.id !== 'empty_canvas').map((p) => (
              <option key={p.id} value={p.id} className="bg-[#151821] text-white">
                {p.titleKm}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isLoading}
            onClick={onClickUpload}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0E1016] hover:bg-[#191E2B] border border-white/[0.08] text-xs font-medium text-amber-300 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>ពីទូរស័ព្ទ</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              onFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Clickable Waveform Overview */}
      <div className="space-y-1">
        <div
          role="slider"
          aria-label={`Deck ${deck.id} waveform seek`}
          aria-valuemin={0}
          aria-valuemax={Math.round(deck.duration)}
          aria-valuenow={Math.round(deck.position)}
          tabIndex={0}
          onClick={(e) => {
            if (!deck.buffer) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            djEngine.seekDeck(deck.id, ratio * deck.duration);
          }}
          className="h-14 bg-[#0B0D12] border border-white/[0.06] rounded-lg px-2 flex items-center gap-[2px] relative overflow-hidden cursor-pointer"
        >
          {deck.waveformPeaks.map((peak, i) => {
            const pct = i / deck.waveformPeaks.length;
            const progress = deck.duration > 0 ? deck.position / deck.duration : 0;
            const passed = pct <= progress;
            return (
              <div
                key={i}
                className="flex-1 rounded-sm transition-colors"
                style={{
                  height: `${Math.max(12, Math.round(peak * 90))}%`,
                  backgroundColor: passed ? accentHex : 'rgba(255,255,255,0.18)',
                }}
              />
            );
          })}
        </div>

        <div className="flex justify-between font-mono-tabular text-[11px] text-slate-400">
          <span>{formatTime(deck.position)}</span>
          <span>-{formatTime(Math.max(0, deck.duration - deck.position))}</span>
        </div>
      </div>

      {/* Spinning Turntable Jog Wheel (Drag to Scratch / Seek) */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-5 py-1">
        <div
          onPointerDown={(e) => {
            platterDragRef.current = { active: true, lastX: e.clientX };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!platterDragRef.current.active) return;
            const dx = e.clientX - platterDragRef.current.lastX;
            platterDragRef.current.lastX = e.clientX;
            djEngine.scrubDeck(deck.id, dx * 0.035);
          }}
          onPointerUp={() => {
            platterDragRef.current.active = false;
          }}
          onPointerCancel={() => {
            platterDragRef.current.active = false;
          }}
          title="Drag left or right to Scratch / Seek"
          className="w-44 h-44 rounded-full bg-[#0A0C10] border-4 border-[#232836] flex items-center justify-center relative cursor-grab active:cursor-grabbing select-none touch-none shadow-inner"
        >
          {/* Vinyl Grooves */}
          <div
            className="w-36 h-36 rounded-full border border-white/[0.08] flex items-center justify-center relative"
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              background:
                'repeating-radial-gradient(circle, #141822 0px, #141822 3px, #0D1017 4px, #0D1017 7px)',
            }}
          >
            {/* Needle/Platter Marker Line */}
            <div
              className="w-1 h-12 rounded-full absolute top-2"
              style={{ backgroundColor: accentHex }}
            />
            <div className="w-14 h-14 rounded-full bg-[#1B202C] border border-white/15 flex flex-col items-center justify-center">
              <Disc3 className="w-5 h-5" style={{ color: accentHex }} />
              <span className="font-mono-tabular text-[10px] font-bold text-white">
                {deck.id}
              </span>
            </div>
          </div>
        </div>

        {/* Pitch / Tempo Fader */}
        <div className="flex sm:flex-col items-center gap-2 w-full sm:w-28 bg-[#0E1016] border border-white/[0.06] rounded-xl p-3">
          <div className="flex sm:flex-col items-center justify-between w-full gap-1">
            <span className="text-[11px] text-slate-400">Tempo / Pitch</span>
            <span className="font-mono-tabular text-xs font-semibold text-white">
              {Number(pitchPct) >= 0 ? `+${pitchPct}%` : `${pitchPct}%`}
            </span>
          </div>

          <input
            type="range"
            min={0.84}
            max={1.16}
            step={0.005}
            value={deck.playbackRate}
            onChange={(e) => djEngine.setPlaybackRate(deck.id, Number(e.target.value))}
            aria-label={`Deck ${deck.id} tempo pitch`}
            className="studio-slider w-full"
          />

          <button
            type="button"
            onClick={() => djEngine.setPlaybackRate(deck.id, 1)}
            className="px-2.5 py-1 rounded bg-[#1A1E2A] hover:bg-[#23293A] text-[10px] text-slate-300 flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>0%</span>
          </button>
        </div>
      </div>

      {/* Transport: Play/Pause, Cue, Sync, Loop 4/8 */}
      <div className="grid grid-cols-5 gap-2">
        <button
          type="button"
          disabled={!deck.buffer}
          onClick={() => djEngine.togglePlayDeck(deck.id)}
          className="col-span-2 min-h-[46px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40 transition-colors text-[#0D0F14]"
          style={{ backgroundColor: deck.isPlaying ? '#EF4444' : accentHex, color: deck.isPlaying ? '#FFFFFF' : '#0D0F14' }}
        >
          {deck.isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          <span>{deck.isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button
          type="button"
          disabled={!deck.buffer}
          onClick={() => djEngine.syncDeckToOther(deck.id)}
          className="min-h-[46px] rounded-xl bg-[#1B202E] hover:bg-[#242B3E] disabled:opacity-40 border border-white/[0.08] text-xs font-semibold text-white"
        >
          SYNC
        </button>

        <button
          type="button"
          disabled={!deck.buffer}
          onClick={() => djEngine.toggleLoop(deck.id, 4)}
          className={`min-h-[46px] rounded-xl border text-xs font-semibold disabled:opacity-40 transition-colors ${
            deck.loopEnabled && deck.loopBeats === 4
              ? 'bg-emerald-500 text-[#0D0F14] border-emerald-400'
              : 'bg-[#1B202E] text-slate-200 border-white/[0.08] hover:bg-[#242B3E]'
          }`}
        >
          Loop 4
        </button>

        <button
          type="button"
          disabled={!deck.buffer}
          onClick={() => djEngine.toggleLoop(deck.id, 8)}
          className={`min-h-[46px] rounded-xl border text-xs font-semibold disabled:opacity-40 transition-colors ${
            deck.loopEnabled && deck.loopBeats === 8
              ? 'bg-emerald-500 text-[#0D0F14] border-emerald-400'
              : 'bg-[#1B202E] text-slate-200 border-white/[0.08] hover:bg-[#242B3E]'
          }`}
        >
          Loop 8
        </button>
      </div>

      {/* 4 Hot Cue Pads */}
      <div className="grid grid-cols-4 gap-2">
        {deck.hotCues.map((cuePos, idx) => (
          <button
            key={idx}
            type="button"
            disabled={!deck.buffer}
            onClick={() => djEngine.triggerHotCue(deck.id, idx)}
            className={`min-h-[42px] rounded-lg border text-xs font-mono-tabular transition-colors disabled:opacity-40 ${
              cuePos !== null
                ? 'bg-[#1B2130] border-white/20 text-white hover:border-amber-400'
                : 'bg-[#0E1016] border-white/[0.06] text-slate-500'
            }`}
          >
            <div>CUE {idx + 1}</div>
            <div className="text-[10px] text-slate-400">
              {cuePos !== null ? formatTime(cuePos) : 'Set'}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

interface DeckEqColumnProps {
  deck: DeckState;
  label: string;
  accentClass: string;
}

const DeckEqColumn: React.FC<DeckEqColumnProps> = ({ deck, label, accentClass }) => {
  return (
    <div className="space-y-2 bg-[#0D1017] border border-white/[0.06] rounded-lg p-2.5">
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-semibold ${accentClass}`}>{label}</span>
        <button
          type="button"
          onClick={() => djEngine.setEq(deck.id, { low: 0, mid: 0, high: 0, filter: 0 })}
          className="text-[10px] text-slate-400 hover:text-white"
        >
          Reset
        </button>
      </div>

      <label className="block space-y-0.5">
        <div className="flex justify-between text-[10px] text-slate-400">
          <span>HIGH</span>
          <span className="font-mono-tabular text-slate-200">{deck.eq.high}dB</span>
        </div>
        <input
          type="range"
          min={-24}
          max={12}
          step={1}
          value={deck.eq.high}
          onChange={(e) => djEngine.setEq(deck.id, { high: Number(e.target.value) })}
          className="studio-slider w-full"
        />
      </label>

      <label className="block space-y-0.5">
        <div className="flex justify-between text-[10px] text-slate-400">
          <span>MID</span>
          <span className="font-mono-tabular text-slate-200">{deck.eq.mid}dB</span>
        </div>
        <input
          type="range"
          min={-24}
          max={12}
          step={1}
          value={deck.eq.mid}
          onChange={(e) => djEngine.setEq(deck.id, { mid: Number(e.target.value) })}
          className="studio-slider w-full"
        />
      </label>

      <label className="block space-y-0.5">
        <div className="flex justify-between text-[10px] text-slate-400">
          <span>LOW</span>
          <span className="font-mono-tabular text-slate-200">{deck.eq.low}dB</span>
        </div>
        <input
          type="range"
          min={-24}
          max={12}
          step={1}
          value={deck.eq.low}
          onChange={(e) => djEngine.setEq(deck.id, { low: Number(e.target.value) })}
          className="studio-slider w-full"
        />
      </label>

      <label className="block space-y-0.5">
        <div className="flex justify-between text-[10px] text-slate-400">
          <span>FILTER</span>
          <span className="font-mono-tabular text-slate-200">
            {Math.abs(deck.eq.filter) < 0.05
              ? 'OFF'
              : deck.eq.filter < 0
              ? 'LPF'
              : 'HPF'}
          </span>
        </div>
        <input
          type="range"
          min={-1}
          max={1}
          step={0.04}
          value={deck.eq.filter}
          onChange={(e) => djEngine.setEq(deck.id, { filter: Number(e.target.value) })}
          className="studio-slider w-full"
        />
      </label>

      <button
        type="button"
        onClick={() => djEngine.setEq(deck.id, { low: deck.eq.low <= -20 ? 0 : -24 })}
        className={`w-full py-1 rounded text-[10px] font-semibold transition-colors ${
          deck.eq.low <= -20
            ? 'bg-rose-500/25 text-rose-300 border border-rose-500/40'
            : 'bg-[#171B26] text-slate-300 hover:text-white'
        }`}
      >
        {deck.eq.low <= -20 ? 'Bass Killed' : 'Kill Bass'}
      </button>
    </div>
  );
};

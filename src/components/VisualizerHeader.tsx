import React, { useEffect, useRef } from 'react';
import { Play, Square, Circle, Minus, Plus, Music2, Sparkles } from 'lucide-react';
import { studioAudio } from '../audio/AudioEngine';
import { CHORD_PROGRESSIONS, NOTE_NAMES, SCALE_LABELS } from '../audio/theory';
import { ScaleType } from '../types/music';

interface VisualizerHeaderProps {
  isPlaying: boolean;
  isRecording: boolean;
  currentStep: number;
  stepCount: number;
  bpm: number;
  scaleRoot: number;
  scaleType: ScaleType;
  chordProgressionId: string;
  onTogglePlay: () => void;
  onToggleRecord: () => void;
  onChangeBpm: (bpm: number) => void;
  onChangeScaleRoot: (root: number) => void;
  onChangeScaleType: (type: ScaleType) => void;
  onChangeChordProgression: (id: string) => void;
  onAutoArrangeAll: () => void;
}

export const VisualizerHeader: React.FC<VisualizerHeaderProps> = ({
  isPlaying,
  isRecording,
  currentStep,
  stepCount,
  bpm,
  scaleRoot,
  scaleType,
  chordProgressionId,
  onTogglePlay,
  onToggleRecord,
  onChangeBpm,
  onChangeScaleRoot,
  onChangeScaleType,
  onChangeChordProgression,
  onAutoArrangeAll,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const freqData = new Uint8Array(new ArrayBuffer(128));

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const width = canvas.width;
          const height = canvas.height;
          ctx.clearRect(0, 0, width, height);

          const hasData = studioAudio.getAnalyserData(freqData);
          const barCount = 36;
          const gap = 3;
          const barWidth = (width - gap * (barCount - 1)) / barCount;

          for (let i = 0; i < barCount; i++) {
            const binIdx = Math.floor((i / barCount) * 48);
            const rawVal = hasData && isPlaying ? freqData[binIdx] / 255 : 0.06;
            const val = Math.max(0.08, rawVal);
            const barHeight = Math.max(3, val * (height - 6));
            const x = i * (barWidth + gap);
            const y = height - barHeight;

            ctx.fillStyle =
              val > 0.65 ? '#FBBF24' : val > 0.3 ? '#F59E0B' : 'rgba(245, 158, 11, 0.35)';
            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barHeight, 2);
            ctx.fill();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  return (
    <section
      aria-label="Transport and musical settings"
      className="bg-[#151821] border border-white/[0.08] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      {/* Left: Transport Controls */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onTogglePlay}
          className={`min-h-[44px] px-5 py-2.5 rounded-lg font-medium text-sm flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            isPlaying
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold'
          }`}
        >
          {isPlaying ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
          <span>{isPlaying ? 'ផ្អាកភ្លេង' : 'ចាក់ស្តាប់ Mix'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleRecord}
          title="Record live playing into the loop"
          className={`min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-medium flex items-center gap-2 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            isRecording
              ? 'bg-rose-500/20 border-rose-500/60 text-rose-300'
              : 'bg-[#1B1F2B] border-white/[0.08] text-slate-200 hover:bg-[#232838]'
          }`}
        >
          <Circle className={`w-3.5 h-3.5 ${isRecording ? 'fill-rose-500 text-rose-500' : 'text-rose-400'}`} />
          <span>{isRecording ? 'កំពុងថតណោត...' : 'ថតផ្ទាល់'}</span>
        </button>

        <div className="px-3 py-2 bg-[#0E1016] border border-white/[0.06] rounded-lg flex items-center gap-2.5 shrink-0">
          <span className="text-xs text-slate-400">Step</span>
          <span className="font-mono-tabular text-sm font-semibold text-amber-400">
            {String(currentStep + 1).padStart(3, '0')} / {stepCount}
          </span>
        </div>

        {/* Live Spectrum Canvas */}
        <div className="hidden sm:flex items-center bg-[#0E1016] border border-white/[0.06] rounded-lg px-2.5 py-1.5 h-[44px]">
          <canvas ref={canvasRef} width={160} height={30} className="block" aria-hidden="true" />
        </div>
      </div>

      {/* Right: BPM, Key & Chord Progression, Auto Arrange */}
      <div className="flex flex-wrap items-center gap-2.5">
        {/* Tempo BPM */}
        <div className="flex items-center gap-1 bg-[#0E1016] border border-white/[0.08] rounded-lg px-2 py-1 min-h-[44px]">
          <span className="text-xs text-slate-400 px-1">ល្បឿន</span>
          <button
            type="button"
            onClick={() => onChangeBpm(Math.max(50, bpm - 4))}
            aria-label="Decrease BPM"
            className="w-8 h-8 rounded flex items-center justify-center text-slate-300 hover:bg-white/10 transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-tabular text-sm font-semibold text-white w-14 text-center">
            {bpm} BPM
          </span>
          <button
            type="button"
            onClick={() => onChangeBpm(Math.min(200, bpm + 4))}
            aria-label="Increase BPM"
            className="w-8 h-8 rounded flex items-center justify-center text-slate-300 hover:bg-white/10 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Key Root, Transpose & Scale */}
        <div className="flex items-center gap-1.5 bg-[#0E1016] border border-white/[0.08] rounded-lg px-2 min-h-[44px]">
          <Music2 className="w-4 h-4 text-amber-400 shrink-0 ml-1" />
          <button
            type="button"
            onClick={() => onChangeScaleRoot((scaleRoot + 11) % 12)}
            title="បន្ថយ Key 1 សម្លេង (-1)"
            aria-label="Key down 1 semitone"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-300 hover:bg-white/10 transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <select
            aria-label="Musical Key"
            value={scaleRoot}
            onChange={(e) => onChangeScaleRoot(Number(e.target.value))}
            className="bg-transparent text-sm text-white font-semibold focus:outline-none cursor-pointer py-1"
          >
            {NOTE_NAMES.map((name, idx) => (
              <option key={name} value={idx} className="bg-[#151821] text-white">
                Key {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onChangeScaleRoot((scaleRoot + 1) % 12)}
            title="ដំឡើង Key 1 សម្លេង (+1)"
            aria-label="Key up 1 semitone"
            className="w-7 h-7 rounded flex items-center justify-center text-slate-300 hover:bg-white/10 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <span className="text-slate-600" aria-hidden="true">/</span>
          <select
            aria-label="Scale Type"
            value={scaleType}
            onChange={(e) => onChangeScaleType(e.target.value as ScaleType)}
            className="bg-transparent text-xs sm:text-sm text-slate-300 focus:outline-none cursor-pointer py-1 max-w-[155px]"
          >
            {(Object.keys(SCALE_LABELS) as ScaleType[]).map((st) => (
              <option key={st} value={st} className="bg-[#151821] text-white">
                {SCALE_LABELS[st].km}
              </option>
            ))}
          </select>
        </div>

        {/* Chord Progression */}
        <select
          aria-label="Chord Progression"
          value={chordProgressionId}
          onChange={(e) => onChangeChordProgression(e.target.value)}
          className="min-h-[44px] bg-[#0E1016] border border-white/[0.08] rounded-lg px-3 text-xs sm:text-sm text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer max-w-[220px]"
        >
          {CHORD_PROGRESSIONS.map((prog) => (
            <option key={prog.id} value={prog.id} className="bg-[#151821] text-white">
              {prog.nameKm}
            </option>
          ))}
        </select>

        {/* 1-Click Auto Arrange Full Band */}
        <button
          type="button"
          onClick={onAutoArrangeAll}
          className="min-h-[44px] px-4 py-2 bg-[#1D2230] hover:bg-[#262C3E] border border-amber-500/30 text-amber-300 rounded-lg text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          <Sparkles className="w-4 h-4" />
          <span>បង្កើត Mix ស្វ័យប្រវត្តិ</span>
        </button>
      </div>
    </section>
  );
};

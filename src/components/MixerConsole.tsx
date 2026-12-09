import React, { useEffect, useState } from 'react';
import { Sliders, RotateCcw } from 'lucide-react';
import { studioAudio } from '../audio/AudioEngine';
import { INSTRUMENTS, INSTRUMENT_ORDER } from '../audio/theory';
import { InstrumentId, MasterEffects, SongProject, TrackConfig } from '../types/music';

interface MixerConsoleProps {
  project: SongProject;
  onUpdateTrack: (id: InstrumentId, patch: Partial<TrackConfig>) => void;
  onUpdateMaster: (patch: Partial<MasterEffects>) => void;
  onResetMixer: () => void;
}

export const MixerConsole: React.FC<MixerConsoleProps> = ({
  project,
  onUpdateTrack,
  onUpdateMaster,
  onResetMixer,
}) => {
  const [meters, setMeters] = useState<Record<InstrumentId, number>>({
    drums: 0,
    bass: 0,
    subbass: 0,
    guitar: 0,
    piano: 0,
    strings: 0,
    lead: 0,
  });

  useEffect(() => {
    const timer = window.setInterval(() => {
      setMeters(studioAudio.sampleTrackMeters());
    }, 60);
    return () => window.clearInterval(timer);
  }, []);

  const formatPan = (pan: number) => {
    if (Math.abs(pan) < 0.05) return 'C';
    const pct = Math.round(Math.abs(pan) * 100);
    return pan < 0 ? `L${pct}` : `R${pct}`;
  };

  return (
    <section
      aria-label="Audio mixing console"
      className="bg-[#151821] border border-white/[0.08] rounded-xl p-4 sm:p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sliders className="w-5 h-5 text-amber-400" />
          <div>
            <h2 className="text-base font-semibold text-white">
              តុ Mix សំឡេង (7-Track Mixing Console)
            </h2>
            <p className="text-xs text-slate-400">
              លៃតម្រូវកម្រិតសំឡេង ឆ្វេង-ស្តាំ (Pan) និងបន្ទរ (Reverb / Echo) របស់ឧបករណ៍ទាំង ៧
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetMixer}
          className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0E1016] hover:bg-[#1C212E] border border-white/[0.08] text-xs font-medium text-slate-300 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>កំណត់ Mix ដើមវិញ</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4">
        {/* 7 Channel Strips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {INSTRUMENT_ORDER.map((id, idx) => {
            const meta = INSTRUMENTS[id];
            const track = project.tracks[id];
            const meterLevel = track.muted ? 0 : meters[id] || 0;

            return (
              <div
                key={id}
                className="bg-[#11141C] border border-white/[0.07] rounded-xl p-3.5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: meta.accentHex }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-white truncate">
                        0{idx + 1}. {meta.nameKm}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 truncate mt-0.5">{meta.nameEn}</div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdateTrack(id, { muted: !track.muted })}
                      className={`min-h-[36px] min-w-[36px] rounded-md text-xs font-semibold transition-colors ${
                        track.muted
                          ? 'bg-rose-500/25 text-rose-300 border border-rose-500/40'
                          : 'bg-[#1B1F2B] text-slate-300 hover:text-white'
                      }`}
                    >
                      M
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateTrack(id, { solo: !track.solo })}
                      className={`min-h-[36px] min-w-[36px] rounded-md text-xs font-semibold transition-colors ${
                        track.solo
                          ? 'bg-amber-500 text-[#0D0F14]'
                          : 'bg-[#1B1F2B] text-slate-300 hover:text-white'
                      }`}
                    >
                      S
                    </button>
                  </div>
                </div>

                {/* Real-time Signal Meter */}
                <div className="h-2 w-full bg-[#090B0F] rounded-full overflow-hidden">
                  <div
                    className="h-full transition-all duration-75 rounded-full"
                    style={{
                      width: `${Math.min(100, Math.round(meterLevel * 100))}%`,
                      backgroundColor: meterLevel > 0.85 ? '#EF4444' : meta.accentHex,
                    }}
                  />
                </div>

                {/* Volume Slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">កម្រិតសំឡេង (Vol)</span>
                    <span className="font-mono-tabular text-white font-medium">
                      {Math.round(track.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={track.volume}
                    onChange={(e) => onUpdateTrack(id, { volume: Number(e.target.value) })}
                    className="studio-slider w-full"
                    aria-label={`${meta.nameEn} volume`}
                  />
                </div>

                {/* Pan + Reverb + Delay */}
                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/[0.06]">
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Pan</span>
                      <span className="font-mono-tabular text-slate-200">{formatPan(track.pan)}</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={track.pan}
                      onChange={(e) => onUpdateTrack(id, { pan: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Reverb</span>
                      <span className="font-mono-tabular text-slate-200">
                        {Math.round(track.reverbSend * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={track.reverbSend}
                      onChange={(e) => onUpdateTrack(id, { reverbSend: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>Echo</span>
                      <span className="font-mono-tabular text-slate-200">
                        {Math.round(track.delaySend * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={track.delaySend}
                      onChange={(e) => onUpdateTrack(id, { delaySend: Number(e.target.value) })}
                      className="studio-slider w-full"
                    />
                  </label>
                </div>

                {/* Per-Track Speed Multiplier */}
                <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">ល្បឿនណោតភ្លេង</span>
                    <span className="font-mono-tabular text-amber-300 font-semibold">
                      {(track.speedMultiplier ?? 1).toFixed(2).replace(/\.00$/, '')}x ·{' '}
                      {Math.round(project.bpm * (track.speedMultiplier ?? 1))} BPM
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0.25}
                      max={2.5}
                      step={0.05}
                      value={track.speedMultiplier ?? 1}
                      onChange={(e) =>
                        onUpdateTrack(id, { speedMultiplier: Number(e.target.value) })
                      }
                      className="studio-slider flex-1"
                      aria-label={`${meta.nameEn} track speed`}
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      {[0.5, 1, 1.5, 2].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => onUpdateTrack(id, { speedMultiplier: spd })}
                          className={`px-1.5 py-0.5 rounded font-mono-tabular text-[10px] ${
                            Math.abs((track.speedMultiplier ?? 1) - spd) < 0.02
                              ? 'bg-amber-500 text-[#0D0F14] font-bold'
                              : 'bg-[#1B1F2B] text-slate-300 hover:text-white'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Master Bus Output Controls */}
        <div className="bg-[#0F1219] border border-amber-500/25 rounded-xl p-4 flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-amber-400">Master Bus (គុណភាពសំឡេងរួម)</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              គ្រប់គ្រងគុណភាពចុងក្រោយមុនពេលនាំចេញ
            </p>
          </div>

          <div className="space-y-3.5">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">សំឡេងរួម (Master Volume)</span>
                <span className="font-mono-tabular text-amber-300 font-semibold">
                  {Math.round(project.master.masterVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={project.master.masterVolume}
                onChange={(e) => onUpdateMaster({ masterVolume: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">បន្ទរ Studio (Master Reverb)</span>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(project.master.reverbMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={project.master.reverbMix}
                onChange={(e) => onUpdateMaster({ reverbMix: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">សំឡេងរន្ទឺ (Master Echo)</span>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(project.master.delayMix * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={project.master.delayMix}
                onChange={(e) => onUpdateMaster({ delayMix: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">ភាពកក់ក្តៅ Bass/Warmth</span>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(project.master.warmth * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={project.master.warmth}
                onChange={(e) => onUpdateMaster({ warmth: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-300">កម្លាំងបុក (Compressor)</span>
                <span className="font-mono-tabular text-slate-200">
                  {Math.round(project.master.punch * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={project.master.punch}
                onChange={(e) => onUpdateMaster({ punch: Number(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

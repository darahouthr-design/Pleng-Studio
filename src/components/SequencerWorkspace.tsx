import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Wand2,
  Trash2,
  Copy,
  Waves,
  Music,
  Layers,
  Gauge,
  Minus,
  Plus,
} from 'lucide-react';
import {
  CHORD_PROGRESSIONS,
  DRUM_LANES,
  INSTRUMENTS,
  INSTRUMENT_FULL_KEY_RANGES,
  INSTRUMENT_ORDER,
  NOTE_NAMES,
  SCALE_LABELS,
  getAllInstrumentKeys,
  getChordName,
  getChordNotes,
  getFilteredKeyNotes,
  getStackedNotesForKey,
  midiToName,
} from '../audio/theory';
import { InstrumentId, ScaleType, SongProject, TrackConfig } from '../types/music';

export type KeyStackMode = 'single' | 'fifth' | 'octave' | 'triad';
export type KeySelectMode = 'all_instrument' | 'filter_key';

interface SequencerWorkspaceProps {
  project: SongProject;
  activeInstrument: InstrumentId;
  currentStep: number;
  trackSteps?: Record<InstrumentId, number>;
  isPlaying: boolean;
  onSelectInstrument: (id: InstrumentId) => void;
  onToggleStepNote: (instrument: InstrumentId, step: number, midi: number) => void;
  onToggleStepNotesGroup: (instrument: InstrumentId, step: number, notes: number[]) => void;
  onToggleStepReverb: (instrument: InstrumentId, step: number) => void;
  onToggleBarChord: (instrument: InstrumentId, barIndex: number, chordNotes: number[]) => void;
  onUpdateTrack: (instrument: InstrumentId, patch: Partial<TrackConfig>) => void;
  onAutoFillTrack: (instrument: InstrumentId) => void;
  onClearTrack: (instrument: InstrumentId) => void;
  onDuplicateFirstBars: () => void;
  onResetTrackSpeeds?: () => void;
  onChangeStepCount: (count: number) => void;
  onAuditionNotes: (instrument: InstrumentId, notes: number[]) => void;
}

const STEP_PRESETS = [16, 32, 64, 128, 256, 500];
const TRACK_SPEED_PRESETS = [0.5, 0.75, 1, 1.5, 2];
const PAGE_SIZE = 32;

function buildTrackKeyList(
  id: InstrumentId,
  steps: Record<number, number[]>,
  mode: KeySelectMode,
  filterRoot: number,
  filterScale: ScaleType,
  octaveShift: number
): number[] {
  if (id === 'drums') return DRUM_LANES.map((d) => d.midi);
  const baseList =
    mode === 'all_instrument'
      ? getAllInstrumentKeys(id)
      : getFilteredKeyNotes(id, filterRoot, filterScale, octaveShift);
  const existingSet = new Set<number>(baseList);
  Object.values(steps).forEach((arr) => {
    arr?.forEach((n) => existingSet.add(n));
  });
  return Array.from(existingSet).sort((a, b) => b - a);
}

export const SequencerWorkspace: React.FC<SequencerWorkspaceProps> = ({
  project,
  activeInstrument,
  currentStep,
  trackSteps,
  isPlaying,
  onSelectInstrument,
  onToggleStepNote,
  onToggleStepNotesGroup,
  onToggleStepReverb,
  onToggleBarChord,
  onUpdateTrack,
  onAutoFillTrack,
  onClearTrack,
  onDuplicateFirstBars,
  onResetTrackSpeeds,
  onChangeStepCount,
  onAuditionNotes,
}) => {
  const [editMode, setEditMode] = useState<'notes' | 'reverb'>('notes');
  const [stackMode, setStackMode] = useState<KeyStackMode>('single');
  const [keySelectMode, setKeySelectMode] = useState<KeySelectMode>('filter_key');
  const [filterRootOverride, setFilterRootOverride] = useState<number | null>(null);
  const [filterScaleOverride, setFilterScaleOverride] = useState<ScaleType | null>(null);
  const [octaveShiftByTrack, setOctaveShiftByTrack] = useState<
    Partial<Record<InstrumentId, number>>
  >({});

  const activeFilterRoot = filterRootOverride ?? project.scaleRoot;
  const activeFilterScale = filterScaleOverride ?? project.scaleType;
  const [expandedTracks, setExpandedTracks] = useState<Record<InstrumentId, boolean>>({
    drums: true,
    bass: false,
    subbass: false,
    guitar: false,
    piano: false,
    strings: false,
    lead: false,
  });
  const [pageIndex, setPageIndex] = useState(0);
  const [autoFollow, setAutoFollow] = useState(true);

  const totalPages = Math.max(1, Math.ceil(project.stepCount / PAGE_SIZE));

  // Clamp page index when stepCount shrinks
  useEffect(() => {
    if (pageIndex >= totalPages) {
      setPageIndex(Math.max(0, totalPages - 1));
    }
  }, [pageIndex, totalPages]);

  // Auto-follow playhead across 32-step pages when playing
  useEffect(() => {
    if (isPlaying && autoFollow) {
      const targetPage = Math.floor(currentStep / PAGE_SIZE);
      if (targetPage !== pageIndex && targetPage < totalPages) {
        setPageIndex(targetPage);
      }
    }
  }, [currentStep, isPlaying, autoFollow, pageIndex, totalPages]);

  const pageStart = pageIndex * PAGE_SIZE;
  const pageEnd = Math.min(project.stepCount, pageStart + PAGE_SIZE);
  const visibleSteps = useMemo(
    () => Array.from({ length: pageEnd - pageStart }, (_, i) => pageStart + i),
    [pageStart, pageEnd]
  );

  const progression =
    CHORD_PROGRESSIONS.find((p) => p.id === project.chordProgressionId) ?? CHORD_PROGRESSIONS[0];

  const stepDurationSec = 60 / project.bpm / 4;
  const totalLoopSec = Math.round(project.stepCount * stepDurationSec);

  const toggleExpand = (id: InstrumentId) => {
    setExpandedTracks((prev) => ({ ...prev, [id]: !prev[id] }));
    onSelectInstrument(id);
  };

  return (
    <section
      aria-label="Standard vertical multi-track DAW sequencer"
      className="bg-[#151821] border border-white/[0.08] rounded-xl overflow-hidden"
    >
      {/* Top Sequencer Control Bar: Step Count up to 500 & Note/Reverb Step Mode */}
      <div className="border-b border-white/[0.08] p-4 bg-[#12151D] space-y-3.5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              តារាងរៀបចំភ្លេងតាមជួរស្តង់ដារ (7 Tracks · 8–500 Steps)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              ស្គរ · បាស់ · សាប់បាស់ · ហ្គីតា · ព្យាណូ · String & Pad · Lead រៀបជាជួរចុះក្រោម
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Edit Mode Switch: Notes vs Step Reverb */}
            <div className="flex items-center gap-1 p-1 bg-[#0D0F14] border border-white/[0.08] rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setEditMode('notes')}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  editMode === 'notes'
                    ? 'bg-amber-500 text-[#0D0F14] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                <span>ដាក់ណោត (Notes)</span>
              </button>
              <button
                type="button"
                onClick={() => setEditMode('reverb')}
                className={`min-h-[36px] px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  editMode === 'reverb'
                    ? 'bg-sky-500 text-[#0D0F14] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                <span>រីវើប Step (Reverb)</span>
              </button>
            </div>

            {/* Key Stacking Mode: Single vs Layered Harmonies */}
            {editMode === 'notes' && (
              <div className="flex items-center gap-1 p-1 bg-[#0D0F14] border border-white/[0.08] rounded-lg shrink-0">
                <span className="text-[11px] text-slate-400 px-1.5 hidden sm:inline">
                  ដាក់ Key ជាន់គ្នា:
                </span>
                {(
                  [
                    { id: 'single', label: '1 Key' },
                    { id: 'fifth', label: '+5th' },
                    { id: 'octave', label: '+Octave' },
                    { id: 'triad', label: 'Chord (3 Key)' },
                  ] as Array<{ id: KeyStackMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setStackMode(m.id)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      stackMode === m.id
                        ? 'bg-[#1D2230] text-amber-300 border border-amber-500/40 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {project.stepCount > 32 && (
              <button
                type="button"
                onClick={onDuplicateFirstBars}
                title="Copy the first 32 steps across all remaining steps"
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1B202D] hover:bg-[#242B3C] border border-white/[0.08] text-xs font-medium text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Copy className="w-3.5 h-3.5 text-amber-400" />
                <span>ចម្លង 32 Step ដំបូងទៅគ្រប់ជួរ</span>
              </button>
            )}

            {onResetTrackSpeeds &&
              INSTRUMENT_ORDER.some(
                (inst) => Math.abs((project.tracks[inst]?.speedMultiplier ?? 1) - 1) > 0.01
              ) && (
                <button
                  type="button"
                  onClick={onResetTrackSpeeds}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#1B202D] hover:bg-[#242B3C] border border-amber-500/35 text-xs font-medium text-amber-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Gauge className="w-3.5 h-3.5" />
                  <span>កំណត់ល្បឿន 1x ទាំងអស់</span>
                </button>
              )}
          </div>
        </div>

        {/* 2-Option Key Note Selection Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-300">ជ្រើសរើស Key ណោត:</span>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0D0F14] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setKeySelectMode('all_instrument')}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  keySelectMode === 'all_instrument'
                    ? 'bg-amber-500 text-[#0D0F14] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ១. Key ណោតទាំងអស់តាមឧបករណ៍
              </button>
              <button
                type="button"
                onClick={() => setKeySelectMode('filter_key')}
                className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  keySelectMode === 'filter_key'
                    ? 'bg-amber-500 text-[#0D0F14] font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                ២. តាម Filter Key
              </button>
            </div>
          </div>

          {keySelectMode === 'filter_key' ? (
            <div className="flex flex-wrap items-center gap-2 bg-[#0D0F14] border border-white/[0.08] rounded-lg px-2.5 py-1">
              <span className="text-[11px] text-amber-300 font-medium">Filter Key:</span>
              <select
                aria-label="Filter Key Root"
                value={filterRootOverride === null ? 'project' : String(filterRootOverride)}
                onChange={(e) =>
                  setFilterRootOverride(e.target.value === 'project' ? null : Number(e.target.value))
                }
                className="bg-transparent text-xs text-white font-medium focus:outline-none cursor-pointer py-1"
              >
                <option value="project" className="bg-[#151821] text-white">
                  តាមបទ (Key {NOTE_NAMES[project.scaleRoot]})
                </option>
                {NOTE_NAMES.map((name, idx) => (
                  <option key={name} value={idx} className="bg-[#151821] text-white">
                    Key {name}
                  </option>
                ))}
              </select>
              <span className="text-slate-600" aria-hidden="true">/</span>
              <select
                aria-label="Filter Key Scale"
                value={filterScaleOverride === null ? 'project' : filterScaleOverride}
                onChange={(e) =>
                  setFilterScaleOverride(
                    e.target.value === 'project' ? null : (e.target.value as ScaleType)
                  )
                }
                className="bg-transparent text-xs text-slate-300 focus:outline-none cursor-pointer py-1"
              >
                <option value="project" className="bg-[#151821] text-white">
                  តាម Scale បទ ({SCALE_LABELS[project.scaleType].km})
                </option>
                {(Object.keys(SCALE_LABELS) as ScaleType[]).map((st) => (
                  <option key={st} value={st} className="bg-[#151821] text-white">
                    {SCALE_LABELS[st].km}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <span className="text-[11px] text-slate-400">
              បង្ហាញ Key ណោតពេញទាំងអស់តាមជួរសំឡេងរបស់ឧបករណ៍ភ្លេងនីមួយៗ
            </span>
          )}
        </div>

        {/* Step Count Selector (up to 500) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-300">កំណត់ចំនួន Step (8–500):</span>
            <div className="flex flex-wrap items-center gap-1">
              {STEP_PRESETS.map((presetCount) => (
                <button
                  key={presetCount}
                  type="button"
                  onClick={() => onChangeStepCount(presetCount)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md font-mono-tabular text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    project.stepCount === presetCount
                      ? 'bg-amber-500 text-[#0D0F14] border-amber-400 font-semibold'
                      : 'bg-[#0D0F14] text-slate-300 border-white/[0.08] hover:border-white/25'
                  }`}
                >
                  {presetCount}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 bg-[#0D0F14] border border-white/[0.08] rounded-lg px-2.5 py-1">
              <input
                type="range"
                min={8}
                max={500}
                step={1}
                value={project.stepCount}
                onChange={(e) => onChangeStepCount(Number(e.target.value))}
                aria-label="Step count slider up to 500"
                className="studio-slider w-24 sm:w-32"
              />
              <input
                type="number"
                min={8}
                max={500}
                value={project.stepCount}
                onChange={(e) => {
                  const val = Math.max(8, Math.min(500, Number(e.target.value) || 8));
                  onChangeStepCount(val);
                }}
                aria-label="Step count exact value"
                className="w-14 bg-[#151821] border border-white/[0.1] rounded px-1.5 py-0.5 text-center font-mono-tabular text-xs font-semibold text-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
              <span className="text-[11px] text-slate-400 font-mono-tabular whitespace-nowrap">
                Steps · ~{totalLoopSec}s
              </span>
            </div>
          </div>

          {editMode === 'reverb' && (
            <p className="text-xs text-sky-300">
              ចុចលើ Step ណាមួយដើម្បីបើក/បន្ថែមកម្រិតរីវើប (0% · 50% · 90%) លើ Step នោះ
            </p>
          )}
        </div>

        {/* Bar / Page Window Navigation when stepCount > 32 */}
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-1">ទំព័រ Step:</span>
              {Array.from({ length: totalPages }, (_, idx) => {
                const start = idx * PAGE_SIZE + 1;
                const end = Math.min(project.stepCount, (idx + 1) * PAGE_SIZE);
                const isCurrentPage = idx === pageIndex;
                const containsPlayhead =
                  isPlaying && currentStep >= idx * PAGE_SIZE && currentStep < (idx + 1) * PAGE_SIZE;

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setAutoFollow(false);
                      setPageIndex(idx);
                    }}
                    className={`min-h-[32px] px-2.5 py-1 rounded-md font-mono-tabular text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      isCurrentPage
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                        : containsPlayhead
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#0D0F14] border-white/[0.07] text-slate-400 hover:text-white'
                    }`}
                  >
                    {start}–{end}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setAutoFollow((f) => !f)}
              className={`min-h-[32px] px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                autoFollow
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                  : 'bg-[#0D0F14] border-white/[0.07] text-slate-400'
              }`}
            >
              {autoFollow ? 'តាមដាន Playhead: បើក' : 'តាមដាន Playhead: បិទ'}
            </button>
          </div>
        )}
      </div>

      {/* Synchronized Timeline + Vertical Track Stack */}
      <div className="overflow-x-auto">
        <div className="min-w-[1090px]">
          {/* Timeline Ruler Header */}
          <div className="grid grid-cols-[310px_1fr] border-b border-white/[0.08] bg-[#10131A]">
            <div className="px-4 py-2.5 text-xs font-semibold text-slate-400 border-r border-white/[0.08] flex items-center justify-between">
              <span>ឧបករណ៍ភ្លេង & ល្បឿន (7 Tracks)</span>
              <span className="font-mono-tabular text-[11px] text-slate-500">
                Steps {pageStart + 1}–{pageEnd}
              </span>
            </div>

            <div className="px-3 py-2 flex items-center">
              <div
                className="grid gap-1 w-full"
                style={{ gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(0, 1fr))` }}
              >
                {visibleSteps.map((s) => {
                  const isBeatStart = s % 4 === 0;
                  const isBarStart = s % 16 === 0;
                  const isActive = isPlaying && currentStep === s;
                  return (
                    <div
                      key={s}
                      className={`text-center font-mono-tabular text-[10px] py-1 rounded ${
                        isActive
                          ? 'bg-amber-500 text-[#0D0F14] font-bold'
                          : isBarStart
                          ? 'bg-white/[0.07] text-amber-300 font-semibold'
                          : isBeatStart
                          ? 'text-slate-300 font-medium'
                          : 'text-slate-600'
                      }`}
                    >
                      {isBarStart ? `B${Math.floor(s / 16) + 1}` : isBeatStart ? `${s + 1}` : '·'}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 7 Stacked Instrument Rows (Drums -> Bass -> Sub Bass -> Guitar -> Piano -> String & Pad -> Lead) */}
          <div className="divide-y divide-white/[0.07]">
            {INSTRUMENT_ORDER.map((id, trackIdx) => {
              const meta = INSTRUMENTS[id];
              const track = project.tracks[id];
              const isSelected = activeInstrument === id;
              const isExpanded = expandedTracks[id];
              const trackSpeed = track.speedMultiplier ?? 1;
              const trackTranspose = track.transpose ?? 0;
              const effectiveKeyName =
                NOTE_NAMES[((project.scaleRoot + trackTranspose) % 12 + 12) % 12];
              const effectiveBpm = Math.round(project.bpm * trackSpeed);
              const trackPlayhead = trackSteps?.[id] ?? currentStep;
              const trackOctaveShift = octaveShiftByTrack[id] ?? 0;
              const laneOctave = Math.max(1, Math.min(6, meta.defaultOctave + trackOctaveShift));
              const scaleNotes = buildTrackKeyList(
                id,
                track.steps,
                keySelectMode,
                activeFilterRoot,
                activeFilterScale,
                trackOctaveShift
              );

              return (
                <div
                  key={id}
                  className={isSelected ? 'bg-[#171B26]/80' : 'bg-[#13161F]'}
                >
                  {/* Primary Track Row */}
                  <div className="grid grid-cols-[310px_1fr] items-stretch">
                    {/* Left Track Control Header */}
                    <div
                      onClick={() => onSelectInstrument(id)}
                      className="p-3 border-r border-white/[0.08] flex flex-col justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2 h-6 rounded-sm shrink-0"
                            style={{ backgroundColor: meta.accentHex }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono-tabular text-[11px] text-slate-500">
                                0{trackIdx + 1}.
                              </span>
                              <span className="text-sm font-semibold text-white truncate">
                                {meta.nameKm}
                              </span>
                              <span className="text-[11px] text-slate-400 truncate">
                                ({meta.nameEn})
                              </span>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(id);
                          }}
                          title={isExpanded ? 'បង្រួមណោត' : 'បើកណោតលម្អិត'}
                          className={`min-h-[30px] px-2 py-1 rounded text-[11px] font-medium flex items-center gap-1 border transition-colors shrink-0 ${
                            isExpanded
                              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                              : 'bg-[#0E1016] border-white/[0.08] text-slate-300 hover:text-white'
                          }`}
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>ណោត</span>
                        </button>
                      </div>

                      {/* Variant + Quick Mute/Solo + Auto/Clear */}
                      <div className="flex items-center justify-between gap-1.5">
                        <select
                          aria-label={`${meta.nameEn} sound variant`}
                          value={track.variant}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => onUpdateTrack(id, { variant: e.target.value })}
                          className="bg-[#0D0F14] border border-white/[0.08] rounded px-2 py-1 text-[11px] text-slate-200 focus:outline-none cursor-pointer max-w-[132px] truncate"
                        >
                          {meta.variants.map((v) => (
                            <option key={v.id} value={v.id} className="bg-[#151821] text-white">
                              {v.labelKm}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateTrack(id, { muted: !track.muted });
                            }}
                            title="Mute"
                            className={`w-7 h-7 rounded text-[11px] font-semibold transition-colors ${
                              track.muted
                                ? 'bg-rose-500/25 text-rose-300 border border-rose-500/40'
                                : 'bg-[#0D0F14] text-slate-400 hover:text-white border border-white/[0.06]'
                            }`}
                          >
                            M
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateTrack(id, { solo: !track.solo });
                            }}
                            title="Solo"
                            className={`w-7 h-7 rounded text-[11px] font-semibold transition-colors ${
                              track.solo
                                ? 'bg-amber-500 text-[#0D0F14]'
                                : 'bg-[#0D0F14] text-slate-400 hover:text-white border border-white/[0.06]'
                            }`}
                          >
                            S
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAutoFillTrack(id);
                            }}
                            title="បំពេញភ្លេងស្វ័យប្រវត្តិ"
                            className="w-7 h-7 rounded bg-[#0D0F14] hover:bg-amber-500/20 text-amber-400 border border-white/[0.06] flex items-center justify-center"
                          >
                            <Wand2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClearTrack(id);
                            }}
                            title="សម្អាតណោត"
                            className="w-7 h-7 rounded bg-[#0D0F14] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/[0.06] flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Inline Volume, Track Reverb & Per-Track Speed Slider */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 text-[10px] text-slate-400"
                        >
                          <span className="shrink-0">Vol</span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={track.volume}
                            onChange={(e) => onUpdateTrack(id, { volume: Number(e.target.value) })}
                            className="studio-slider w-full"
                          />
                        </label>
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 text-[10px] text-sky-300"
                        >
                          <span className="shrink-0">Rev</span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={track.reverbSend}
                            onChange={(e) =>
                              onUpdateTrack(id, { reverbSend: Number(e.target.value) })
                            }
                            className="studio-slider w-full"
                          />
                        </label>
                        <label
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 text-[10px] text-amber-300"
                          title={`ល្បឿន ${meta.nameKm}: ${trackSpeed}x (${effectiveBpm} BPM)`}
                        >
                          <span className="shrink-0">Spd</span>
                          <input
                            type="range"
                            min={0.25}
                            max={2.5}
                            step={0.05}
                            value={trackSpeed}
                            onChange={(e) =>
                              onUpdateTrack(id, { speedMultiplier: Number(e.target.value) })
                            }
                            aria-label={`${meta.nameEn} speed multiplier`}
                            className="studio-slider w-full"
                          />
                        </label>
                      </div>

                      {/* Per-Track Speed Multiplier Quick Selector & Effective BPM */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/[0.05]"
                      >
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-slate-400 mr-0.5">ល្បឿន:</span>
                          {TRACK_SPEED_PRESETS.map((presetSpd) => {
                            const activeSpd = Math.abs(trackSpeed - presetSpd) < 0.02;
                            return (
                              <button
                                key={presetSpd}
                                type="button"
                                onClick={() =>
                                  onUpdateTrack(id, { speedMultiplier: presetSpd })
                                }
                                className={`h-5 px-1.5 rounded font-mono-tabular text-[10px] transition-colors ${
                                  activeSpd
                                    ? 'bg-amber-500 text-[#0D0F14] font-bold'
                                    : 'bg-[#0D0F14] text-slate-400 hover:text-white border border-white/[0.06]'
                                }`}
                              >
                                {presetSpd}x
                              </button>
                            );
                          })}
                        </div>
                        <span
                          className={`font-mono-tabular text-[10px] whitespace-nowrap ${
                            Math.abs(trackSpeed - 1) > 0.01
                              ? 'text-amber-300 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {effectiveBpm} BPM
                        </span>
                      </div>

                      {/* Per-Track Key & Transpose Control (melodic tracks) */}
                      {id !== 'drums' && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/[0.05]"
                        >
                          <span className="text-[10px] text-slate-400">Key ជួរ:</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateTrack(id, {
                                  transpose: Math.max(-12, trackTranspose - 1),
                                })
                              }
                              title="បន្ថយ Key 1 សម្លេង (-1)"
                              className="w-5 h-5 rounded bg-[#0D0F14] hover:bg-white/10 border border-white/[0.06] flex items-center justify-center text-slate-300"
                            >
                              <Minus className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateTrack(id, { transpose: 0 })}
                              title="ចុចដើម្បីកំណត់ Key ត្រឡប់ទៅដើម (+0)"
                              className={`h-5 px-2 rounded font-mono-tabular text-[10px] border transition-colors ${
                                trackTranspose !== 0
                                  ? 'bg-amber-500/20 border-amber-500/40 text-amber-300 font-semibold'
                                  : 'bg-[#0D0F14] border-white/[0.06] text-slate-300'
                              }`}
                            >
                              Key {effectiveKeyName}
                              {trackTranspose !== 0
                                ? ` (${trackTranspose > 0 ? `+${trackTranspose}` : trackTranspose})`
                                : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateTrack(id, {
                                  transpose: Math.min(12, trackTranspose + 1),
                                })
                              }
                              title="ដំឡើង Key 1 សម្លេង (+1)"
                              className="w-5 h-5 rounded bg-[#0D0F14] hover:bg-white/10 border border-white/[0.06] flex items-center justify-center text-slate-300"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Step Summary / Step Reverb Strip */}
                    <div className="px-3 py-3 flex items-center">
                      <div
                        className="grid gap-1 w-full"
                        style={{
                          gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {visibleSteps.map((s) => {
                          const notes = track.steps[s] ?? [];
                          const hasNote = notes.length > 0;
                          const stepRev = track.stepReverbs?.[s] ?? 0;
                          const isPlayhead = isPlaying && trackPlayhead === s;
                          const isBeatGroup = Math.floor(s / 4) % 2 === 0;

                          const labelText = !hasNote
                            ? ''
                            : id === 'drums'
                            ? `${notes.length}`
                            : notes.length > 1
                            ? `${notes.length}K`
                            : midiToName(notes[0] + trackTranspose);

                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => {
                                if (editMode === 'reverb') {
                                  onToggleStepReverb(id, s);
                                } else {
                                  if (id === 'drums') {
                                    onToggleStepNote('drums', s, 36);
                                    if (!notes.includes(36)) onAuditionNotes('drums', [36]);
                                  } else {
                                    const barIdx = Math.floor(s / 8) % progression.chords.length;
                                    const chord = progression.chords[barIdx];
                                    const rootMidi =
                                      (laneOctave + 1) * 12 +
                                      ((project.scaleRoot + chord.rootOffset) % 12);
                                    const defaultNotes =
                                      stackMode !== 'single'
                                        ? getStackedNotesForKey(
                                            rootMidi,
                                            stackMode,
                                            project.scaleRoot,
                                            project.scaleType
                                          )
                                        : id === 'guitar' || id === 'piano' || id === 'strings'
                                        ? getChordNotes(project.scaleRoot, chord, laneOctave)
                                        : [rootMidi];
                                    if (hasNote && stackMode === 'single') {
                                      notes.forEach((n) => onToggleStepNote(id, s, n));
                                    } else {
                                      onToggleStepNotesGroup(id, s, defaultNotes);
                                      onAuditionNotes(id, defaultNotes);
                                    }
                                  }
                                }
                              }}
                              title={
                                editMode === 'reverb'
                                  ? `Step ${s + 1} Reverb: ${Math.round(stepRev * 100)}%`
                                  : hasNote
                                  ? `Step ${s + 1}: ${notes
                                      .map((n) => midiToName(n + trackTranspose))
                                      .join(' + ')}`
                                  : `Step ${s + 1}`
                              }
                              className={`h-12 rounded-md border relative overflow-hidden flex flex-col items-center justify-center transition-transform active:scale-95 ${
                                hasNote
                                  ? 'border-white/35 text-white font-semibold'
                                  : isBeatGroup
                                  ? 'bg-[#191D28] border-white/[0.06] hover:bg-[#222838]'
                                  : 'bg-[#10131A] border-white/[0.04] hover:bg-[#191E2A]'
                              } ${isPlayhead ? 'ring-2 ring-amber-400' : ''}`}
                              style={
                                hasNote
                                  ? {
                                      backgroundColor:
                                        editMode === 'reverb'
                                          ? 'rgba(255,255,255,0.08)'
                                          : meta.accentHex,
                                    }
                                  : undefined
                              }
                            >
                              <span className="text-[10px] font-mono-tabular leading-none drop-shadow-sm">
                                {editMode === 'reverb'
                                  ? stepRev > 0
                                    ? `${Math.round(stepRev * 100)}%`
                                    : ''
                                  : labelText}
                              </span>

                              {/* Visual Step Reverb Indicator Bar */}
                              {stepRev > 0 && (
                                <span
                                  className="absolute bottom-0 left-0 right-0 bg-sky-400"
                                  style={{ height: `${Math.max(3, Math.round(stepRev * 7))}px` }}
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Inline Note Lanes inside this Vertical Track Row */}
                  {isExpanded && (
                    <div className="border-t border-white/[0.06] bg-[#0E1118] py-2.5 space-y-2">
                      {/* Expanded Key Mode (1. All by Instrument vs 2. By Filter Key), Octave & Quick Chords */}
                      {id !== 'drums' && (
                        <div className="grid grid-cols-[310px_1fr] items-center gap-y-2">
                          <div className="px-4 border-r border-white/[0.06] flex flex-wrap items-center justify-between gap-1.5">
                            <div className="inline-flex rounded bg-[#141822] border border-white/[0.07] p-0.5">
                              <button
                                type="button"
                                onClick={() => setKeySelectMode('all_instrument')}
                                className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                                  keySelectMode === 'all_instrument'
                                    ? 'bg-amber-500 text-[#0D0F14] font-semibold'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                ១. ទាំងអស់
                              </button>
                              <button
                                type="button"
                                onClick={() => setKeySelectMode('filter_key')}
                                className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                                  keySelectMode === 'filter_key'
                                    ? 'bg-amber-500 text-[#0D0F14] font-semibold'
                                    : 'text-slate-400 hover:text-white'
                                }`}
                              >
                                ២. Filter Key
                              </button>
                            </div>

                            {keySelectMode === 'filter_key' ? (
                              <div className="flex items-center gap-1 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOctaveShiftByTrack((p) => ({
                                      ...p,
                                      [id]: Math.max(-2, (p[id] ?? 0) - 1),
                                    }))
                                  }
                                  className="w-5 h-5 rounded bg-[#161A25] hover:bg-white/10 text-slate-300 flex items-center justify-center"
                                  title="Octave Down"
                                >
                                  -
                                </button>
                                <span className="font-mono-tabular text-slate-300 px-1">
                                  Oct {laneOctave}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOctaveShiftByTrack((p) => ({
                                      ...p,
                                      [id]: Math.min(2, (p[id] ?? 0) + 1),
                                    }))
                                  }
                                  className="w-5 h-5 rounded bg-[#161A25] hover:bg-white/10 text-slate-300 flex items-center justify-center"
                                  title="Octave Up"
                                >
                                  +
                                </button>
                              </div>
                            ) : (
                              <span className="font-mono-tabular text-[10px] text-slate-400">
                                {INSTRUMENT_FULL_KEY_RANGES[id].labelKm}
                              </span>
                            )}
                          </div>

                          <div className="px-3 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-400 flex items-center gap-1 mr-1">
                              <Layers className="w-3.5 h-3.5 text-amber-400" />
                              <span>ដាក់អង្គរជាន់គ្នា:</span>
                            </span>
                            {Array.from(
                              { length: Math.ceil(visibleSteps.length / 8) },
                              (_, localBar) => {
                                const globalBar = Math.floor(pageStart / 8) + localBar;
                                const chord =
                                  progression.chords[globalBar % progression.chords.length];
                                const chordName = getChordName(
                                  (project.scaleRoot + trackTranspose + 12) % 12,
                                  chord
                                );
                                const chordNotes = getChordNotes(
                                  project.scaleRoot,
                                  chord,
                                  laneOctave
                                );
                                const startStep = globalBar * 8;
                                const hasChord = (track.steps[startStep]?.length ?? 0) >= 2;
                                return (
                                  <button
                                    key={globalBar}
                                    type="button"
                                    onClick={() => {
                                      onToggleBarChord(id, globalBar, chordNotes);
                                      if (!hasChord) onAuditionNotes(id, chordNotes);
                                    }}
                                    className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors ${
                                      hasChord
                                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                                        : 'bg-[#161A25] border-white/[0.08] text-slate-300 hover:border-white/25'
                                    }`}
                                  >
                                    Bar {globalBar + 1} · {chordName}
                                  </button>
                                );
                              }
                            )}
                          </div>
                        </div>
                      )}

                      {id === 'drums' ? (
                        <div className="space-y-1">
                          {DRUM_LANES.map((lane) => (
                            <div
                              key={lane.midi}
                              className="grid grid-cols-[310px_1fr] items-center"
                            >
                              <div className="px-4 border-r border-white/[0.06]">
                                <button
                                  type="button"
                                  onClick={() => onAuditionNotes('drums', [lane.midi])}
                                  className="w-full text-left px-2.5 py-1.5 rounded bg-[#161A25] hover:bg-[#1E2433] text-xs font-medium text-slate-200 transition-colors"
                                >
                                  {lane.labelKm}
                                </button>
                              </div>
                              <div className="px-3">
                                <div
                                  className="grid gap-1"
                                  style={{
                                    gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(0, 1fr))`,
                                  }}
                                >
                                  {visibleSteps.map((s) => {
                                    const active = track.steps[s]?.includes(lane.midi) ?? false;
                                    const stepRev = track.stepReverbs?.[s] ?? 0;
                                    const isPlayhead = isPlaying && trackPlayhead === s;
                                    const isBeatGroup = Math.floor(s / 4) % 2 === 0;
                                    return (
                                      <button
                                        key={s}
                                        type="button"
                                        aria-label={`${lane.labelEn} step ${s + 1}`}
                                        onClick={() => {
                                          if (editMode === 'reverb') {
                                            onToggleStepReverb('drums', s);
                                          } else {
                                            onToggleStepNote('drums', s, lane.midi);
                                            if (!active) onAuditionNotes('drums', [lane.midi]);
                                          }
                                        }}
                                        className={`h-7 rounded relative overflow-hidden border transition-transform active:scale-95 ${
                                          active
                                            ? 'border-white/40'
                                            : isBeatGroup
                                            ? 'bg-[#171B26] border-white/[0.05] hover:bg-[#222838]'
                                            : 'bg-[#11141C] border-white/[0.04] hover:bg-[#1A1E2B]'
                                        } ${isPlayhead ? 'ring-2 ring-amber-400' : ''}`}
                                        style={active ? { backgroundColor: meta.accentHex } : undefined}
                                      >
                                        {stepRev > 0 && (
                                          <span
                                            className="absolute bottom-0 left-0 right-0 h-1 bg-sky-400"
                                            aria-hidden="true"
                                          />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="space-y-1 max-h-[360px] overflow-y-auto pr-0.5">
                          {scaleNotes.map((midi) => {
                            const noteName = midiToName(midi + trackTranspose);
                            const semitone = ((midi + trackTranspose) % 12 + 12) % 12;
                            const isSharp = [1, 3, 6, 8, 10].includes(semitone);
                            const isRootKey =
                              semitone === ((activeFilterRoot + trackTranspose + 12) % 12);
                            return (
                              <div key={midi} className="grid grid-cols-[310px_1fr] items-center">
                                <div className="px-4 border-r border-white/[0.06]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const notesToPlay = getStackedNotesForKey(
                                        midi,
                                        stackMode,
                                        activeFilterRoot,
                                        activeFilterScale
                                      );
                                      onAuditionNotes(id, notesToPlay);
                                    }}
                                    className={`w-full text-left px-2.5 py-1 rounded flex items-center justify-between text-xs font-medium transition-colors ${
                                      isRootKey
                                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/30'
                                        : isSharp
                                        ? 'bg-[#0B0D12] hover:bg-[#161A25] text-slate-400 border border-white/[0.04]'
                                        : 'bg-[#161A25] hover:bg-[#1E2433] text-slate-200'
                                    }`}
                                  >
                                    <span>
                                      {noteName}
                                      {isRootKey ? ' · Key គោល' : ''}
                                    </span>
                                    <span className="font-mono-tabular text-[10px] text-slate-500">
                                      {stackMode === 'single' ? `MIDI ${midi + trackTranspose}` : stackMode}
                                    </span>
                                  </button>
                                </div>
                                <div className="px-3">
                                  <div
                                    className="grid gap-1"
                                    style={{
                                      gridTemplateColumns: `repeat(${visibleSteps.length}, minmax(0, 1fr))`,
                                    }}
                                  >
                                    {visibleSteps.map((s) => {
                                      const active = track.steps[s]?.includes(midi) ?? false;
                                      const stackedCount = track.steps[s]?.length ?? 0;
                                      const stepRev = track.stepReverbs?.[s] ?? 0;
                                      const isPlayhead = isPlaying && trackPlayhead === s;
                                      const isBeatGroup = Math.floor(s / 4) % 2 === 0;
                                      return (
                                        <button
                                          key={s}
                                          type="button"
                                          aria-label={`${meta.nameEn} ${noteName} step ${s + 1}`}
                                          onClick={() => {
                                            if (editMode === 'reverb') {
                                              onToggleStepReverb(id, s);
                                            } else if (stackMode === 'single') {
                                              onToggleStepNote(id, s, midi);
                                              if (!active) onAuditionNotes(id, [midi]);
                                            } else {
                                              const stacked = getStackedNotesForKey(
                                                midi,
                                                stackMode,
                                                activeFilterRoot,
                                                activeFilterScale
                                              );
                                              onToggleStepNotesGroup(id, s, stacked);
                                              onAuditionNotes(id, stacked);
                                            }
                                          }}
                                          title={
                                            stackedCount > 1
                                              ? `Step ${s + 1}: ជាន់ ${stackedCount} Key`
                                              : `Step ${s + 1}: ${noteName}`
                                          }
                                          className={`h-6 rounded relative overflow-hidden border transition-transform active:scale-95 ${
                                            active
                                              ? 'border-white/40'
                                              : isBeatGroup
                                              ? 'bg-[#171B26] border-white/[0.05] hover:bg-[#222838]'
                                              : 'bg-[#11141C] border-white/[0.04] hover:bg-[#1A1E2B]'
                                          } ${isPlayhead ? 'ring-2 ring-amber-400' : ''}`}
                                          style={active ? { backgroundColor: meta.accentHex } : undefined}
                                        >
                                          {stepRev > 0 && (
                                            <span
                                              className="absolute bottom-0 left-0 right-0 h-1 bg-sky-400"
                                              aria-hidden="true"
                                            />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Keyboard, Layers } from 'lucide-react';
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
import { InstrumentId, ScaleType } from '../types/music';
import { KeySelectMode, KeyStackMode } from './SequencerWorkspace';

interface LivePlayDeckProps {
  activeInstrument: InstrumentId;
  scaleRoot: number;
  scaleType: ScaleType;
  chordProgressionId: string;
  trackTranspose?: number;
  isRecording: boolean;
  onTriggerLiveNotes: (
    instrument: InstrumentId,
    notes: number[],
    layerInstruments?: InstrumentId[]
  ) => void;
}

const KEYBOARD_MAP: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
};

export const LivePlayDeck: React.FC<LivePlayDeckProps> = ({
  activeInstrument,
  scaleRoot,
  scaleType,
  chordProgressionId,
  trackTranspose = 0,
  isRecording,
  onTriggerLiveNotes,
}) => {
  const meta = INSTRUMENTS[activeInstrument];
  const [octaveShift, setOctaveShift] = useState(0);
  const [pressedId, setPressedId] = useState<string | null>(null);
  const [stackMode, setStackMode] = useState<KeyStackMode>('single');
  const [keySelectMode, setKeySelectMode] = useState<KeySelectMode>('filter_key');
  const [filterRootOverride, setFilterRootOverride] = useState<number | null>(null);
  const [filterScaleOverride, setFilterScaleOverride] = useState<ScaleType | null>(null);
  const [layerInstruments, setLayerInstruments] = useState<InstrumentId[]>([]);

  const activeFilterRoot = filterRootOverride ?? scaleRoot;
  const activeFilterScale = filterScaleOverride ?? scaleType;

  const baseOctave = Math.max(1, Math.min(6, meta.defaultOctave + octaveShift));
  const effectiveKeyRoot = ((activeFilterRoot + trackTranspose) % 12 + 12) % 12;
  const progression =
    CHORD_PROGRESSIONS.find((p) => p.id === chordProgressionId) ?? CHORD_PROGRESSIONS[0];

  const activeLayers =
    activeInstrument === 'drums'
      ? []
      : layerInstruments.filter((id) => id !== activeInstrument && id !== 'drums');

  const toggleLayerInstrument = (id: InstrumentId) => {
    setLayerInstruments((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const k = e.key.toLowerCase();
      if (activeInstrument === 'drums') {
        const drumMap: Record<string, number> = { z: 36, x: 38, c: 39, v: 42 };
        if (drumMap[k]) {
          onTriggerLiveNotes('drums', [drumMap[k]]);
          setPressedId(String(drumMap[k]));
          setTimeout(() => setPressedId(null), 140);
        }
        return;
      }

      if (k in KEYBOARD_MAP) {
        const rootMidi = (baseOctave + 1) * 12 + activeFilterRoot + KEYBOARD_MAP[k];
        const stacked = getStackedNotesForKey(
          rootMidi,
          stackMode,
          activeFilterRoot,
          activeFilterScale
        );
        onTriggerLiveNotes(activeInstrument, stacked, activeLayers);
        setPressedId(String(rootMidi));
        setTimeout(() => setPressedId(null), 160);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeInstrument,
    baseOctave,
    activeFilterRoot,
    activeFilterScale,
    stackMode,
    activeLayers,
    onTriggerLiveNotes,
  ]);

  const triggerAndFlash = (id: string, notes: number[], allowStack = false) => {
    setPressedId(id);
    const finalNotes =
      allowStack && activeInstrument !== 'drums' && notes.length === 1
        ? getStackedNotesForKey(notes[0], stackMode, activeFilterRoot, activeFilterScale)
        : notes;
    onTriggerLiveNotes(activeInstrument, finalNotes, activeLayers);
    window.setTimeout(() => {
      setPressedId((prev) => (prev === id ? null : prev));
    }, 150);
  };

  const liveKeyNotes =
    activeInstrument === 'drums'
      ? []
      : keySelectMode === 'all_instrument'
      ? getAllInstrumentKeys(activeInstrument)
      : getFilteredKeyNotes(activeInstrument, activeFilterRoot, activeFilterScale, octaveShift);

  const pianoKeys = liveKeyNotes.map((midi) => {
    const semitone = ((midi + trackTranspose) % 12 + 12) % 12;
    const isSharp = [1, 3, 6, 8, 10].includes(semitone);
    return { midi, isSharp };
  });

  const guitarChords = [
    ...progression.chords.map((ch, idx) => ({
      id: `prog_${idx}`,
      label: getChordName(activeFilterRoot, ch),
      notes: getChordNotes(activeFilterRoot, ch, baseOctave),
    })),
    {
      id: 'extra_high',
      label: `${getChordName(activeFilterRoot, progression.chords[0])} (High)`,
      notes: getChordNotes(activeFilterRoot, progression.chords[0], baseOctave + 1),
    },
    {
      id: 'extra_fifth',
      label: `${getChordName(activeFilterRoot, progression.chords[1])} (Oct)`,
      notes: getChordNotes(activeFilterRoot, progression.chords[1], baseOctave + 1),
    },
  ];

  return (
    <section
      aria-label="Live playable instrument deck"
      className="bg-[#151821] border border-white/[0.08] rounded-xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            លេងភ្លេងផ្ទាល់ដោយដៃ · {meta.nameKm} ({meta.nameEn})
            {activeInstrument !== 'drums' && (
              <span className="text-amber-400 font-mono-tabular text-sm ml-2">
                Key {NOTE_NAMES[effectiveKeyRoot]}
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {isRecording
              ? 'កំពុងបើកការថតផ្ទាល់: រាល់ការចុចរបស់អ្នកនឹងត្រូវកត់ត្រាចូលក្នុង Step ភ្លេងដោយស្វ័យប្រវត្តិ'
              : 'ចុចលើប៊ូតុង ឬក្តារចុចដើម្បីលេងផ្ទាល់ (អាចដាក់ Key ជាន់គ្នា និងលេងឧបករណ៍ជាន់គ្នាបាន)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeInstrument !== 'drums' && (
            <div className="flex items-center gap-1 bg-[#0E1016] border border-white/[0.08] rounded-lg px-2 py-1">
              <span className="text-xs text-slate-400 px-1">Octave {baseOctave}</span>
              <button
                type="button"
                aria-label="Octave Down"
                onClick={() => setOctaveShift((o) => Math.max(-2, o - 1))}
                className="w-8 h-8 rounded flex items-center justify-center text-slate-300 hover:bg-white/10"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Octave Up"
                onClick={() => setOctaveShift((o) => Math.min(2, o + 1))}
                className="w-8 h-8 rounded flex items-center justify-center text-slate-300 hover:bg-white/10"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400 px-2.5 py-2 bg-[#0E1016] border border-white/[0.06] rounded-lg">
            <Keyboard className="w-3.5 h-3.5 text-amber-400" />
            <span>{activeInstrument === 'drums' ? 'Keys: Z X C V' : 'Keys: A–L'}</span>
          </div>
        </div>
      </div>

      {/* 2-Option Key Note Selection + Multi-Key Stacking & Multi-Instrument Layer Bar */}
      {activeInstrument !== 'drums' && (
        <div className="mb-4 p-3 rounded-lg bg-[#0E1016] border border-white/[0.07] space-y-2.5">
          {/* Option 1 vs Option 2 Key Selection */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-slate-300 font-medium">ជ្រើសរើស Key ណោត:</span>
              <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-[#151821] border border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => setKeySelectMode('all_instrument')}
                  className={`min-h-[30px] px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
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
                  className={`min-h-[30px] px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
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
              <div className="flex flex-wrap items-center gap-1.5 bg-[#151821] border border-white/[0.07] rounded-md px-2 py-1">
                <span className="text-[10px] text-amber-300">Filter:</span>
                <select
                  aria-label="Live Filter Key Root"
                  value={filterRootOverride === null ? 'project' : String(filterRootOverride)}
                  onChange={(e) =>
                    setFilterRootOverride(e.target.value === 'project' ? null : Number(e.target.value))
                  }
                  className="bg-transparent text-[11px] text-white font-medium focus:outline-none cursor-pointer"
                >
                  <option value="project" className="bg-[#151821] text-white">
                    តាមបទ ({NOTE_NAMES[scaleRoot]})
                  </option>
                  {NOTE_NAMES.map((name, idx) => (
                    <option key={name} value={idx} className="bg-[#151821] text-white">
                      Key {name}
                    </option>
                  ))}
                </select>
                <span className="text-slate-600" aria-hidden="true">/</span>
                <select
                  aria-label="Live Filter Scale"
                  value={filterScaleOverride === null ? 'project' : filterScaleOverride}
                  onChange={(e) =>
                    setFilterScaleOverride(
                      e.target.value === 'project' ? null : (e.target.value as ScaleType)
                    )
                  }
                  className="bg-transparent text-[11px] text-slate-300 focus:outline-none cursor-pointer"
                >
                  <option value="project" className="bg-[#151821] text-white">
                    {SCALE_LABELS[scaleType].km}
                  </option>
                  {(Object.keys(SCALE_LABELS) as ScaleType[]).map((st) => (
                    <option key={st} value={st} className="bg-[#151821] text-white">
                      {SCALE_LABELS[st].km}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {INSTRUMENT_FULL_KEY_RANGES[activeInstrument].labelKm}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 mr-1">ដាក់ Key ជាន់គ្នា:</span>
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
                  className={`min-h-[30px] px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                    stackMode === m.id
                      ? 'bg-amber-500 text-[#0D0F14] font-semibold'
                      : 'bg-[#171B26] text-slate-300 hover:text-white border border-white/[0.06]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 flex items-center gap-1 mr-1">
                <Layers className="w-3.5 h-3.5 text-amber-400" />
                <span>លេងជាន់ឧបករណ៍:</span>
              </span>
              {INSTRUMENT_ORDER.filter((id) => id !== 'drums' && id !== activeInstrument).map(
                (id) => {
                  const instMeta = INSTRUMENTS[id];
                  const isLayered = activeLayers.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleLayerInstrument(id)}
                      className={`min-h-[30px] px-2.5 py-1 rounded text-[11px] font-medium border transition-colors ${
                        isLayered
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-200 font-semibold'
                          : 'bg-[#171B26] border-white/[0.06] text-slate-400 hover:text-white'
                      }`}
                    >
                      + {instMeta.nameKm}
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}

      {/* DRUMS LIVE PADS */}
      {activeInstrument === 'drums' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {DRUM_LANES.slice()
            .reverse()
            .map((pad) => {
              const isPressed = pressedId === String(pad.midi);
              return (
                <button
                  key={pad.midi}
                  type="button"
                  onPointerDown={() => triggerAndFlash(String(pad.midi), [pad.midi])}
                  className={`min-h-[84px] rounded-xl border p-4 flex flex-col items-start justify-between transition-transform active:scale-[0.97] select-none ${
                    isPressed
                      ? 'bg-amber-500 text-[#0D0F14] border-amber-300'
                      : 'bg-[#1A1F2C] hover:bg-[#222838] text-white border-white/[0.08]'
                  }`}
                >
                  <span className="text-sm font-semibold">{pad.labelKm}</span>
                  <span className={`text-xs ${isPressed ? 'text-[#0D0F14]/80' : 'text-slate-400'}`}>
                    {pad.labelEn}
                  </span>
                </button>
              );
            })}
        </div>
      )}

      {/* GUITAR CHORD STRUM PADS + STRING PLUCKS */}
      {activeInstrument === 'guitar' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {guitarChords.map((chord) => {
              const isPressed = pressedId === chord.id;
              return (
                <button
                  key={chord.id}
                  type="button"
                  onPointerDown={() => triggerAndFlash(chord.id, chord.notes)}
                  className={`min-h-[72px] rounded-xl border p-3 flex flex-col items-center justify-center gap-1 transition-transform active:scale-[0.97] select-none ${
                    isPressed
                      ? 'bg-orange-500 text-white border-orange-300'
                      : 'bg-[#1A1F2C] hover:bg-[#222838] text-white border-white/[0.08]'
                  }`}
                >
                  <span className="text-base font-bold">{chord.label}</span>
                  <span className={`text-[11px] ${isPressed ? 'text-white/90' : 'text-slate-400'}`}>
                    ដេញអង្គរ (Strum)
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-8 gap-2">
            {liveKeyNotes.map((midi) => {
              const isPressed = pressedId === `plk_${midi}`;
              const semitone = ((midi + trackTranspose) % 12 + 12) % 12;
              const isSharp = [1, 3, 6, 8, 10].includes(semitone);
              return (
                <button
                  key={midi}
                  type="button"
                  onPointerDown={() => triggerAndFlash(`plk_${midi}`, [midi], true)}
                  className={`min-h-[44px] rounded-lg border text-xs font-semibold font-mono-tabular transition-transform active:scale-[0.96] select-none ${
                    isPressed
                      ? 'bg-amber-500 text-[#0D0F14] border-amber-300'
                      : isSharp
                      ? 'bg-[#0B0D12] hover:bg-[#171B26] text-slate-400 border-white/[0.06]'
                      : 'bg-[#12151E] hover:bg-[#1B202D] text-slate-200 border-white/[0.08]'
                  }`}
                >
                  {midiToName(midi + trackTranspose)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* BASS & SUB BASS GROOVE PADS */}
      {(activeInstrument === 'bass' || activeInstrument === 'subbass') && (
        <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-8 gap-2">
          {liveKeyNotes.map((midi, idx) => {
            const isPressed = pressedId === String(midi);
            const semitone = ((midi + trackTranspose) % 12 + 12) % 12;
            const isSharp = [1, 3, 6, 8, 10].includes(semitone);
            const isRoot = semitone === effectiveKeyRoot;
            return (
              <button
                key={midi}
                type="button"
                onPointerDown={() => triggerAndFlash(String(midi), [midi], true)}
                className={`min-h-[60px] rounded-xl border p-2.5 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-[0.96] select-none ${
                  isPressed
                    ? activeInstrument === 'subbass'
                      ? 'bg-cyan-500 text-[#0D0F14] border-cyan-300'
                      : 'bg-sky-500 text-white border-sky-300'
                    : isRoot
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-500/40'
                    : isSharp
                    ? 'bg-[#0C0F16] hover:bg-[#171B26] text-slate-400 border-white/[0.05]'
                    : 'bg-[#1A1F2C] hover:bg-[#222838] text-white border-white/[0.08]'
                }`}
              >
                <span className="text-sm font-bold font-mono-tabular">
                  {midiToName(midi + trackTranspose)}
                </span>
                <span className="font-mono-tabular text-[10px] text-slate-400">
                  {isRoot
                    ? 'Key គោល'
                    : activeInstrument === 'subbass'
                    ? `Sub ${idx + 1}`
                    : `Note ${idx + 1}`}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* PIANO / STRINGS / LEAD KEYBOARD */}
      {(activeInstrument === 'piano' ||
        activeInstrument === 'strings' ||
        activeInstrument === 'lead') && (
        <div className="overflow-x-auto pb-1">
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${pianoKeys.length}, minmax(34px, 1fr))`,
            }}
          >
            {pianoKeys.map((k) => {
              const isPressed = pressedId === String(k.midi);
              const isRoot = ((k.midi + trackTranspose) % 12 + 12) % 12 === effectiveKeyRoot;
              return (
                <button
                  key={k.midi}
                  type="button"
                  onPointerDown={() => triggerAndFlash(String(k.midi), [k.midi], true)}
                  className={`min-h-[104px] rounded-lg border flex flex-col items-center justify-end pb-2.5 px-1 transition-transform active:scale-[0.97] select-none ${
                    isPressed
                      ? 'bg-amber-500 text-[#0D0F14] border-amber-300'
                      : isRoot
                      ? 'bg-amber-100 hover:bg-white text-[#0D0F14] border-amber-400 ring-1 ring-amber-400/70'
                      : k.isSharp
                      ? 'bg-[#0C0E14] hover:bg-[#191D29] text-slate-300 border-white/[0.1]'
                      : 'bg-[#E5E7EB] hover:bg-white text-[#111827] border-slate-300'
                  }`}
                >
                  <span className="text-[11px] font-semibold font-mono-tabular">
                    {midiToName(k.midi + trackTranspose)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

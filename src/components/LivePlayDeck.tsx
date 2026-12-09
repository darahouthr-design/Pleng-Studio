import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Gauge, Keyboard, Layers } from 'lucide-react';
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
  bpm?: number;
  trackSpeedMultiplier?: number;
  trackNoteSpeeds?: Record<number, number>;
  trackSteps?: Record<number, number[]>;
  isRecording: boolean;
  onChangeNoteSpeed?: (instrument: InstrumentId, midi: number, speed: number | null) => void;
  onTriggerLiveNotes: (
    instrument: InstrumentId,
    notes: number[],
    layerInstruments?: InstrumentId[]
  ) => void;
}

const PAD_SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];

// Full ergonomic keyboard layout (47 direct keys) so every note pad has its own shortcut
const FULL_KEYBOARD_KEYS: string[] = [
  'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'",
  'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']',
  'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/',
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=',
  '`', '\\',
];

// For Guitar: reserve 1-6 for the 6 chord strum pads, and remaining 41 keys for single plucks
const GUITAR_CHORD_KEYS: string[] = ['1', '2', '3', '4', '5', '6'];
const GUITAR_PLUCK_KEYS: string[] = [
  'a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'",
  'q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']',
  'z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/',
  '7', '8', '9', '0', '-', '=', '`', '\\',
];

const DRUM_KEY_TO_MIDI: Record<string, number> = {
  z: 36,
  x: 38,
  c: 41,
  v: 45,
  b: 48,
  n: 42,
  m: 49,
  ',': 51,
};

const CODE_TO_KEY: Record<string, string> = {
  KeyA: 'a', KeyB: 'b', KeyC: 'c', KeyD: 'd', KeyE: 'e', KeyF: 'f', KeyG: 'g',
  KeyH: 'h', KeyI: 'i', KeyJ: 'j', KeyK: 'k', KeyL: 'l', KeyM: 'm', KeyN: 'n',
  KeyO: 'o', KeyP: 'p', KeyQ: 'q', KeyR: 'r', KeyS: 's', KeyT: 't', KeyU: 'u',
  KeyV: 'v', KeyW: 'w', KeyX: 'x', KeyY: 'y', KeyZ: 'z',
  Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5',
  Digit6: '6', Digit7: '7', Digit8: '8', Digit9: '9', Digit0: '0',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  Backquote: '`', Backslash: '\\',
};

function normalizeShortcutKey(e: KeyboardEvent): string {
  if (e.code && CODE_TO_KEY[e.code]) {
    return CODE_TO_KEY[e.code];
  }
  return e.key.toLowerCase();
}

function formatKeyCap(key: string): string {
  if (key.length === 1 && key >= 'a' && key <= 'z') {
    return key.toUpperCase();
  }
  return key;
}

function describeKeyPoolRange(count: number, isGuitar: boolean): string {
  if (count <= 0) return 'Full Keyboard';
  const rowSizes = isGuitar ? [11, 12, 10, 8] : [11, 12, 10, 14];
  const pool = isGuitar ? GUITAR_PLUCK_KEYS : FULL_KEYBOARD_KEYS;
  const parts: string[] = [];
  let offset = 0;
  for (const size of rowSizes) {
    if (offset >= count) break;
    const end = Math.min(count, offset + size);
    const first = formatKeyCap(pool[offset]);
    const last = formatKeyCap(pool[end - 1]);
    parts.push(first === last ? first : `${first}–${last}`);
    offset = end;
  }
  return parts.join(' · ');
}

export const LivePlayDeck: React.FC<LivePlayDeckProps> = ({
  activeInstrument,
  scaleRoot,
  scaleType,
  chordProgressionId,
  trackTranspose = 0,
  bpm = 120,
  trackSpeedMultiplier = 1,
  trackNoteSpeeds = {},
  trackSteps = {},
  isRecording,
  onChangeNoteSpeed,
  onTriggerLiveNotes,
}) => {
  const meta = INSTRUMENTS[activeInstrument];
  const [octaveShift, setOctaveShift] = useState(0);
  const [pressedIds, setPressedIds] = useState<Record<string, boolean>>({});
  const [stackMode, setStackMode] = useState<KeyStackMode>('single');
  const [keySelectMode, setKeySelectMode] = useState<KeySelectMode>('all_instrument');
  const [filterRootOverride, setFilterRootOverride] = useState<number | null>(null);
  const [filterScaleOverride, setFilterScaleOverride] = useState<ScaleType | null>(null);
  const [layerInstruments, setLayerInstruments] = useState<InstrumentId[]>([]);
  const [speedPadMode, setSpeedPadMode] = useState(false);
  const [selectedSpeedMidi, setSelectedSpeedMidi] = useState<number | null>(null);

  useEffect(() => {
    setSelectedSpeedMidi(null);
  }, [activeInstrument]);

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

  const flashPad = (id: string, ms = 150) => {
    setPressedIds((prev) => ({ ...prev, [id]: true }));
    window.setTimeout(() => {
      setPressedIds((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }, ms);
  };

  // Match Sequencer notes 100% (base key selection + any notes placed in the track's sequencer rows)
  const liveKeyNotes = React.useMemo(() => {
    if (activeInstrument === 'drums') return [];
    const baseList =
      keySelectMode === 'all_instrument'
        ? getAllInstrumentKeys(activeInstrument)
        : getFilteredKeyNotes(activeInstrument, activeFilterRoot, activeFilterScale, octaveShift);
    const mergedSet = new Set<number>(baseList);
    Object.values(trackSteps).forEach((arr) => {
      arr?.forEach((n) => mergedSet.add(n));
    });
    return Array.from(mergedSet).sort((a, b) => a - b);
  }, [
    activeInstrument,
    keySelectMode,
    activeFilterRoot,
    activeFilterScale,
    octaveShift,
    trackSteps,
  ]);

  const guitarChords = React.useMemo(
    () => [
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
    ],
    [progression, activeFilterRoot, baseOctave]
  );

  // Build 1-to-1 keycap map for every live note pad
  const noteKeyCaps = React.useMemo(() => {
    const pool = activeInstrument === 'guitar' ? GUITAR_PLUCK_KEYS : FULL_KEYBOARD_KEYS;
    const byMidi = new Map<number, string>();
    const byKey = new Map<string, number>();
    liveKeyNotes.forEach((midi, idx) => {
      const key = pool[idx];
      if (key) {
        byMidi.set(midi, key);
        byKey.set(key, midi);
      }
    });
    return { byMidi, byKey };
  }, [activeInstrument, liveKeyNotes]);

  const triggerAndFlash = (
    id: string,
    notes: number[],
    allowStack = false,
    speedTargetMidi?: number
  ) => {
    flashPad(id);
    if (speedPadMode) {
      const targetMidi = speedTargetMidi ?? notes[0];
      if (typeof targetMidi === 'number') {
        setSelectedSpeedMidi(targetMidi);
      }
    }
    const finalNotes =
      allowStack && activeInstrument !== 'drums' && notes.length === 1
        ? getStackedNotesForKey(notes[0], stackMode, activeFilterRoot, activeFilterScale)
        : notes;
    onTriggerLiveNotes(activeInstrument, finalNotes, activeLayers);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const k = normalizeShortcutKey(e);
      if (activeInstrument === 'drums') {
        const drumMidi = DRUM_KEY_TO_MIDI[k];
        if (drumMidi !== undefined) {
          onTriggerLiveNotes('drums', [drumMidi]);
          flashPad(String(drumMidi), 140);
          if (speedPadMode) setSelectedSpeedMidi(drumMidi);
        }
        return;
      }

      if (activeInstrument === 'guitar') {
        const chordIdx = GUITAR_CHORD_KEYS.indexOf(k);
        if (chordIdx !== -1 && guitarChords[chordIdx]) {
          const chord = guitarChords[chordIdx];
          onTriggerLiveNotes('guitar', chord.notes, activeLayers);
          flashPad(chord.id, 160);
          if (speedPadMode && chord.notes[0] !== undefined) {
            setSelectedSpeedMidi(chord.notes[0]);
          }
          return;
        }
      }

      const targetMidi = noteKeyCaps.byKey.get(k);
      if (targetMidi !== undefined) {
        const stacked = getStackedNotesForKey(
          targetMidi,
          stackMode,
          activeFilterRoot,
          activeFilterScale
        );
        onTriggerLiveNotes(activeInstrument, stacked, activeLayers);
        flashPad(activeInstrument === 'guitar' ? `plk_${targetMidi}` : String(targetMidi), 160);
        if (speedPadMode) {
          setSelectedSpeedMidi(targetMidi);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeInstrument,
    activeFilterRoot,
    activeFilterScale,
    stackMode,
    activeLayers,
    speedPadMode,
    guitarChords,
    noteKeyCaps,
    onTriggerLiveNotes,
  ]);

  const selectedSpeedLabel =
    selectedSpeedMidi === null
      ? ''
      : activeInstrument === 'drums'
      ? DRUM_LANES.find((l) => l.midi === selectedSpeedMidi)?.labelKm ??
        `Drum ${selectedSpeedMidi}`
      : `${meta.nameKm} · ${midiToName(selectedSpeedMidi + trackTranspose)}`;

  const selectedCustomSpeed =
    selectedSpeedMidi !== null ? trackNoteSpeeds[selectedSpeedMidi] : undefined;
  const selectedEffectiveSpeed = selectedCustomSpeed ?? trackSpeedMultiplier;

  const pianoKeys = liveKeyNotes.map((midi) => {
    const semitone = ((midi + trackTranspose) % 12 + 12) % 12;
    const isSharp = [1, 3, 6, 8, 10].includes(semitone);
    return { midi, isSharp };
  });

  const mappedNoteKeyCount = noteKeyCaps.byMidi.size;
  const keyboardRangeSummary = describeKeyPoolRange(
    mappedNoteKeyCount,
    activeInstrument === 'guitar'
  );

  const keyboardBadgeText =
    activeInstrument === 'drums'
      ? '8 Keys: Z X C V B N M ,'
      : activeInstrument === 'guitar'
      ? `Chord 1–6 · ${mappedNoteKeyCount} Keys: ${keyboardRangeSummary}`
      : `${mappedNoteKeyCount} Keys: ${keyboardRangeSummary}`;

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
              : 'ចុចលើប៊ូតុង ឬក្តារចុចដើម្បីលេងផ្ទាល់ (គ្រប់ណោតចង្វាក់មានកូនសោពេញលេញ អាចដាក់ Key និងឧបករណ៍ជាន់គ្នាបាន)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onChangeNoteSpeed && (
            <button
              type="button"
              onClick={() => setSpeedPadMode((prev) => !prev)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                speedPadMode
                  ? 'bg-emerald-500 text-[#0D0F14] border-emerald-400 font-semibold'
                  : 'bg-[#0E1016] text-slate-300 border-white/[0.08] hover:text-white hover:border-white/20'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>កំណត់ល្បឿនលើប៊ូតុង</span>
            </button>
          )}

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

          <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-300 font-mono-tabular px-2.5 py-2 bg-[#0E1016] border border-white/[0.06] rounded-lg whitespace-nowrap shrink-0">
            <Keyboard className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{keyboardBadgeText}</span>
          </div>
        </div>
      </div>

      {/* Direct Per-Point Speed Adjuster on Clickable Live Pads */}
      {speedPadMode && onChangeNoteSpeed && (
        <div className="mb-4 p-3 rounded-lg bg-[#111722] border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3">
          {selectedSpeedMidi === null ? (
            <div className="flex items-center gap-2 text-xs text-emerald-300">
              <Gauge className="w-4 h-4 shrink-0" />
              <span>
                ចុចលើប៊ូតុង ឬកូនសោណាមួយខាងក្រោម ដើម្បីកំណត់ល្បឿនសំឡេងចំណុចនោះតែម្តង
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-xs">
                <Gauge className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-semibold text-white">{selectedSpeedLabel}</span>
                <span className="font-mono-tabular text-emerald-300 font-semibold">
                  {Number(selectedEffectiveSpeed.toFixed(2))}x (
                  {Math.round(bpm * selectedEffectiveSpeed)} BPM)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {PAD_SPEED_PRESETS.map((spd) => {
                  const activeSpd = Math.abs(selectedEffectiveSpeed - spd) < 0.02;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() =>
                        onChangeNoteSpeed(activeInstrument, selectedSpeedMidi, spd)
                      }
                      className={`h-7 px-2.5 rounded font-mono-tabular text-xs transition-colors whitespace-nowrap shrink-0 ${
                        activeSpd
                          ? 'bg-emerald-500 text-[#0D0F14] font-bold'
                          : 'bg-[#0D0F14] text-slate-300 hover:text-white border border-white/[0.08]'
                      }`}
                    >
                      {spd}x
                    </button>
                  );
                })}
                <input
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={selectedEffectiveSpeed}
                  onChange={(e) =>
                    onChangeNoteSpeed(
                      activeInstrument,
                      selectedSpeedMidi,
                      Number(e.target.value)
                    )
                  }
                  aria-label={`ល្បឿន ${selectedSpeedLabel}`}
                  className="studio-slider w-24 mx-1"
                />
                {selectedCustomSpeed !== undefined && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeNoteSpeed(activeInstrument, selectedSpeedMidi, null)
                    }
                    className="h-7 px-2.5 rounded bg-[#0D0F14] hover:bg-white/10 border border-white/[0.1] text-xs text-slate-300 whitespace-nowrap shrink-0"
                  >
                    តាមជួរ ({Number(trackSpeedMultiplier.toFixed(2))}x)
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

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
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {DRUM_LANES.map((pad) => {
              const isPressed = Boolean(pressedIds[String(pad.midi)]);
              const padCustomSpeed = trackNoteSpeeds[pad.midi];
              const isSelectedSpeed = speedPadMode && selectedSpeedMidi === pad.midi;
              return (
                <button
                  key={pad.midi}
                  type="button"
                  onPointerDown={() => triggerAndFlash(String(pad.midi), [pad.midi], false, pad.midi)}
                  className={`min-h-[88px] rounded-xl border p-3.5 flex flex-col items-start justify-between gap-2 transition-transform active:scale-[0.97] select-none ${
                    isPressed
                      ? 'bg-amber-500 text-[#0D0F14] border-amber-300'
                      : 'bg-[#1A1F2C] hover:bg-[#222838] text-white border-white/[0.08]'
                  } ${isSelectedSpeed ? 'ring-2 ring-emerald-400 border-emerald-400' : ''}`}
                >
                  <div className="w-full flex items-start justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-left leading-snug">
                      {pad.labelKm}
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                        isPressed
                          ? 'bg-[#0D0F14]/15 text-[#0D0F14]'
                          : 'bg-[#0E1016] text-amber-300 border border-white/[0.07]'
                      }`}
                    >
                      {pad.shortcutKey}
                    </span>
                  </div>
                  <div className="w-full flex items-center justify-between gap-2">
                    <span className={`text-xs ${isPressed ? 'text-[#0D0F14]/80' : 'text-slate-400'}`}>
                      {pad.labelEn}
                    </span>
                    {padCustomSpeed !== undefined && (
                      <span
                        className={`font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          isPressed
                            ? 'bg-[#0D0F14]/20 text-[#0D0F14]'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {Number(padCustomSpeed.toFixed(2))}x
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* GUITAR CHORD STRUM PADS + STRING PLUCKS */}
      {activeInstrument === 'guitar' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {guitarChords.map((chord, idx) => {
              const isPressed = Boolean(pressedIds[chord.id]);
              const rootMidi = chord.notes[0];
              const isSelectedSpeed = speedPadMode && selectedSpeedMidi === rootMidi;
              const chordShortcut = GUITAR_CHORD_KEYS[idx];
              return (
                <button
                  key={chord.id}
                  type="button"
                  onPointerDown={() => triggerAndFlash(chord.id, chord.notes, false, rootMidi)}
                  className={`relative min-h-[72px] rounded-xl border p-3 flex flex-col items-center justify-center gap-1 transition-transform active:scale-[0.97] select-none ${
                    isPressed
                      ? 'bg-orange-500 text-white border-orange-300'
                      : 'bg-[#1A1F2C] hover:bg-[#222838] text-white border-white/[0.08]'
                  } ${isSelectedSpeed ? 'ring-2 ring-emerald-400 border-emerald-400' : ''}`}
                >
                  {chordShortcut && (
                    <span
                      className={`absolute top-1.5 right-2 font-mono-tabular text-[10px] font-semibold ${
                        isPressed ? 'text-white/90' : 'text-amber-300/80'
                      }`}
                    >
                      {formatKeyCap(chordShortcut)}
                    </span>
                  )}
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
              const isPressed = Boolean(pressedIds[`plk_${midi}`]);
              const semitone = ((midi + trackTranspose) % 12 + 12) % 12;
              const isSharp = [1, 3, 6, 8, 10].includes(semitone);
              const padCustomSpeed = trackNoteSpeeds[midi];
              const isSelectedSpeed = speedPadMode && selectedSpeedMidi === midi;
              const keyCap = noteKeyCaps.byMidi.get(midi);
              return (
                <button
                  key={midi}
                  type="button"
                  onPointerDown={() => triggerAndFlash(`plk_${midi}`, [midi], true, midi)}
                  className={`relative min-h-[48px] rounded-lg border text-xs font-semibold font-mono-tabular flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-[0.96] select-none ${
                    isPressed
                      ? 'bg-amber-500 text-[#0D0F14] border-amber-300'
                      : isSharp
                      ? 'bg-[#0B0D12] hover:bg-[#171B26] text-slate-400 border-white/[0.06]'
                      : 'bg-[#12151E] hover:bg-[#1B202D] text-slate-200 border-white/[0.08]'
                  } ${isSelectedSpeed ? 'ring-2 ring-emerald-400 border-emerald-400' : ''}`}
                >
                  {keyCap && (
                    <span
                      className={`absolute top-1 right-1.5 text-[9px] font-semibold ${
                        isPressed ? 'text-[#0D0F14]/80' : 'text-amber-300/75'
                      }`}
                    >
                      {formatKeyCap(keyCap)}
                    </span>
                  )}
                  <span>{midiToName(midi + trackTranspose)}</span>
                  {padCustomSpeed !== undefined && (
                    <span className="text-[9px] text-emerald-300 font-semibold">
                      {Number(padCustomSpeed.toFixed(2))}x
                    </span>
                  )}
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
            const isPressed = Boolean(pressedIds[String(midi)]);
            const semitone = ((midi + trackTranspose) % 12 + 12) % 12;
            const isSharp = [1, 3, 6, 8, 10].includes(semitone);
            const isRoot = semitone === effectiveKeyRoot;
            const padCustomSpeed = trackNoteSpeeds[midi];
            const isSelectedSpeed = speedPadMode && selectedSpeedMidi === midi;
            const keyCap = noteKeyCaps.byMidi.get(midi);
            return (
              <button
                key={midi}
                type="button"
                onPointerDown={() => triggerAndFlash(String(midi), [midi], true, midi)}
                className={`relative min-h-[60px] rounded-xl border p-2.5 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-[0.96] select-none ${
                  isPressed
                    ? activeInstrument === 'subbass'
                      ? 'bg-cyan-500 text-[#0D0F14] border-cyan-300'
                      : 'bg-sky-500 text-white border-sky-300'
                    : isRoot
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border-amber-500/40'
                    : isSharp
                    ? 'bg-[#0C0F16] hover:bg-[#171B26] text-slate-400 border-white/[0.05]'
                    : 'bg-[#1A1F2C] hover:bg-[#222838] text-white border-white/[0.08]'
                } ${isSelectedSpeed ? 'ring-2 ring-emerald-400 border-emerald-400' : ''}`}
              >
                {keyCap && (
                  <span
                    className={`absolute top-1.5 right-2 font-mono-tabular text-[10px] font-semibold ${
                      isPressed ? 'text-[#0D0F14]/80' : 'text-amber-300/80'
                    }`}
                  >
                    {formatKeyCap(keyCap)}
                  </span>
                )}
                <span className="text-sm font-bold font-mono-tabular">
                  {midiToName(midi + trackTranspose)}
                </span>
                <span className="font-mono-tabular text-[10px] text-slate-400">
                  {padCustomSpeed !== undefined ? (
                    <span className="text-emerald-300 font-semibold">
                      {Number(padCustomSpeed.toFixed(2))}x
                    </span>
                  ) : isRoot ? (
                    'Key គោល'
                  ) : activeInstrument === 'subbass' ? (
                    `Sub ${idx + 1}`
                  ) : (
                    `Note ${idx + 1}`
                  )}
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
              gridTemplateColumns: `repeat(${pianoKeys.length}, minmax(32px, 1fr))`,
            }}
          >
            {pianoKeys.map((k) => {
              const isPressed = Boolean(pressedIds[String(k.midi)]);
              const isRoot = ((k.midi + trackTranspose) % 12 + 12) % 12 === effectiveKeyRoot;
              const padCustomSpeed = trackNoteSpeeds[k.midi];
              const isSelectedSpeed = speedPadMode && selectedSpeedMidi === k.midi;
              const keyCap = noteKeyCaps.byMidi.get(k.midi);
              return (
                <button
                  key={k.midi}
                  type="button"
                  onPointerDown={() => triggerAndFlash(String(k.midi), [k.midi], true, k.midi)}
                  className={`min-h-[112px] rounded-lg border flex flex-col items-center justify-between py-2 px-1 gap-1 transition-transform active:scale-[0.97] select-none ${
                    isPressed
                      ? 'bg-amber-500 text-[#0D0F14] border-amber-300'
                      : isRoot
                      ? 'bg-amber-100 hover:bg-white text-[#0D0F14] border-amber-400 ring-1 ring-amber-400/70'
                      : k.isSharp
                      ? 'bg-[#0C0E14] hover:bg-[#191D29] text-slate-300 border-white/[0.1]'
                      : 'bg-[#E5E7EB] hover:bg-white text-[#111827] border-slate-300'
                  } ${isSelectedSpeed ? 'ring-2 ring-emerald-400 border-emerald-400' : ''}`}
                >
                  <span
                    className={`font-mono-tabular text-[10px] font-semibold ${
                      isPressed
                        ? 'text-[#0D0F14]/80'
                        : k.isSharp
                        ? 'text-amber-300/80'
                        : 'text-slate-500'
                    }`}
                  >
                    {keyCap ? formatKeyCap(keyCap) : ''}
                  </span>
                  <div className="flex flex-col items-center gap-0.5">
                    {padCustomSpeed !== undefined && (
                      <span className="font-mono-tabular text-[9px] font-bold px-1 rounded bg-emerald-500 text-[#0D0F14]">
                        {Number(padCustomSpeed.toFixed(2))}x
                      </span>
                    )}
                    <span className="text-[11px] font-semibold font-mono-tabular">
                      {midiToName(k.midi + trackTranspose)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

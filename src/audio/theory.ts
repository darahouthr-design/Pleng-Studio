import { InstrumentId, InstrumentMeta, ScaleType } from '../types/music';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonic_major: [0, 2, 4, 7, 9],
  pentatonic_minor: [0, 3, 5, 7, 10],
};

export const SCALE_LABELS: Record<ScaleType, { km: string; en: string }> = {
  major: { km: 'ម៉ាជ័រ (ភ្លឺរីករាយ)', en: 'Major' },
  minor: { km: 'មីន័រ (មនោសញ្ចេតនា)', en: 'Minor' },
  pentatonic_major: { km: 'ផេនតាថូនីក (ខ្មែរ/ប៉ុប)', en: 'Pentatonic Major' },
  pentatonic_minor: { km: 'ផេនតាថូនីក មីន័រ', en: 'Pentatonic Minor' },
};

export interface ChordDef {
  label: string;
  rootOffset: number; // semitones from scaleRoot
  intervals: number[]; // chord tones relative to chord root
}

export interface ChordProgressionDef {
  id: string;
  nameKm: string;
  nameEn: string;
  scaleType: ScaleType;
  chords: [ChordDef, ChordDef, ChordDef, ChordDef]; // 4 chords across 32 steps (8 steps each), repeats across 500 steps
}

export const CHORD_PROGRESSIONS: ChordProgressionDef[] = [
  {
    id: 'pop_classic',
    nameKm: 'ប៉ុបពេញនិយម (I - V - vi - IV)',
    nameEn: 'Pop Classic',
    scaleType: 'major',
    chords: [
      { label: 'I', rootOffset: 0, intervals: [0, 4, 7] },
      { label: 'V', rootOffset: 7, intervals: [0, 4, 7] },
      { label: 'vi', rootOffset: 9, intervals: [0, 3, 7] },
      { label: 'IV', rootOffset: 5, intervals: [0, 4, 7] },
    ],
  },
  {
    id: 'ballad_soul',
    nameKm: 'មនោសញ្ចេតនា (vi - IV - I - V)',
    nameEn: 'Emotional Ballad',
    scaleType: 'minor',
    chords: [
      { label: 'i', rootOffset: 0, intervals: [0, 3, 7] },
      { label: 'VI', rootOffset: 8, intervals: [0, 4, 7] },
      { label: 'III', rootOffset: 3, intervals: [0, 4, 7] },
      { label: 'VII', rootOffset: 10, intervals: [0, 4, 7] },
    ],
  },
  {
    id: 'lofi_jazz',
    nameKm: 'Lo-Fi រ៉ូមែនទិក (ii7 - V7 - Imaj7 - vi7)',
    nameEn: 'Chill Lo-Fi',
    scaleType: 'major',
    chords: [
      { label: 'ii7', rootOffset: 2, intervals: [0, 3, 7, 10] },
      { label: 'V7', rootOffset: 7, intervals: [0, 4, 7, 10] },
      { label: 'Imaj7', rootOffset: 0, intervals: [0, 4, 7, 11] },
      { label: 'vi7', rootOffset: 9, intervals: [0, 3, 7, 10] },
    ],
  },
  {
    id: 'khmer_pentatonic',
    nameKm: 'រាំវង់ / ខ្មែរសម័យ (I - vi - IV - V)',
    nameEn: 'Khmer Fusion',
    scaleType: 'pentatonic_major',
    chords: [
      { label: 'I', rootOffset: 0, intervals: [0, 4, 7] },
      { label: 'vi', rootOffset: 9, intervals: [0, 3, 7] },
      { label: 'IV', rootOffset: 5, intervals: [0, 4, 7] },
      { label: 'V', rootOffset: 7, intervals: [0, 4, 7] },
    ],
  },
];

// Exact standard order requested: ស្គរ បាស់ សាប់បាស់ ហ្គីតា ព្យាណូ String & Pad Lead
export const INSTRUMENT_ORDER: InstrumentId[] = [
  'drums',
  'bass',
  'subbass',
  'guitar',
  'piano',
  'strings',
  'lead',
];

export const INSTRUMENTS: Record<InstrumentId, InstrumentMeta> = {
  drums: {
    id: 'drums',
    nameKm: 'ស្គរ',
    nameEn: 'Drums',
    descriptionKm: 'ឈុតស្គរស្តង់ដារ: ស្គរធំ (Kick), ស្គរអន្ទាក់ (Snare), ស្គរតូចធំ (Tom-toms), Hi-Hat, Crash & Ride Cymbal',
    accentHex: '#EF4444',
    defaultOctave: 2,
    variants: [
      { id: 'studio', labelKm: 'ស្គរ Studio ទំនើប', labelEn: 'Modern Studio' },
      { id: 'lofi', labelKm: 'ស្គរ Lo-Fi ទន់', labelEn: 'Dusty Lo-Fi' },
      { id: 'khmer_perc', labelKm: 'ស្គរដៃ & ឈិង (Fusion)', labelEn: 'Hand Drum & Ching' },
    ],
  },
  bass: {
    id: 'bass',
    nameKm: 'បាស់',
    nameEn: 'Bass',
    descriptionKm: 'សំឡេងបាស់ណែន ច្បាស់សម្រាប់ដឹកនាំចង្វាក់ភ្លេង',
    accentHex: '#0EA5E9',
    defaultOctave: 2,
    variants: [
      { id: 'finger', labelKm: 'បាស់ម្រាមដៃ (Studio)', labelEn: 'Finger Bass' },
      { id: 'slap', labelKm: 'បាស់ Slap (Funk)', labelEn: 'Slap Funk' },
      { id: 'pick', labelKm: 'បាស់ Pick (Rock/Pop)', labelEn: 'Pick Bass' },
    ],
  },
  subbass: {
    id: 'subbass',
    nameKm: 'សាប់បាស់',
    nameEn: 'Sub Bass',
    descriptionKm: 'សំឡេងសាប់បាស់ជ្រៅ ញ័រទ្រូង (808 & Deep Sub)',
    accentHex: '#06B6D4',
    defaultOctave: 1,
    variants: [
      { id: 'deep_808', labelKm: 'សាប់បាស់ 808 ជ្រៅ', labelEn: '808 Deep Sub' },
      { id: 'pure_sine', labelKm: 'សាប់បាស់ Sine សុទ្ធ', labelEn: 'Pure Sine Sub' },
      { id: 'reese', labelKm: 'សាប់បាស់ Reese (Warm)', labelEn: 'Warm Reese Sub' },
    ],
  },
  guitar: {
    id: 'guitar',
    nameKm: 'ហ្គីតា',
    nameEn: 'Guitar',
    descriptionKm: 'សំឡេងខ្សែហ្គីតាពិតៗ មានទាំងដេញអង្គរ និងកេះខ្សែ',
    accentHex: '#EA580C',
    defaultOctave: 3,
    variants: [
      { id: 'acoustic', labelKm: 'ហ្គីតាខ្សែដែក (Acoustic)', labelEn: 'Acoustic Steel' },
      { id: 'nylon', labelKm: 'ហ្គីតាខ្សែនីឡុង (Classic)', labelEn: 'Warm Nylon' },
      { id: 'electric', labelKm: 'ហ្គីតាអគ្គិសនី (Clean)', labelEn: 'Clean Electric' },
    ],
  },
  piano: {
    id: 'piano',
    nameKm: 'ព្យាណូ',
    nameEn: 'Piano',
    descriptionKm: 'សំឡេងព្យាណូស្រទន់ ច្បាស់លាស់សម្រាប់លេងអង្គរ ឬមេឡូឌី',
    accentHex: '#F59E0B',
    defaultOctave: 4,
    variants: [
      { id: 'grand', labelKm: 'ព្យាណូធម្មតា (Grand)', labelEn: 'Grand Piano' },
      { id: 'electric', labelKm: 'ព្យាណូអគ្គិសនី (Rhodes)', labelEn: 'Electric Piano' },
      { id: 'bright', labelKm: 'ព្យាណូភ្លឺ (Pop)', labelEn: 'Bright Pop' },
    ],
  },
  strings: {
    id: 'strings',
    nameKm: 'String & Pad',
    nameEn: 'String & Pad',
    descriptionKm: 'សំឡេងវីយូឡុង និង Pad រលូនបង្កើតបរិយាកាសមនោសញ្ចេតនា',
    accentHex: '#10B981',
    defaultOctave: 4,
    variants: [
      { id: 'warm_pad', labelKm: 'Warm Pad ស្រទន់', labelEn: 'Warm Pad' },
      { id: 'orchestra', labelKm: 'វង់ Strings (Orchestra)', labelEn: 'String Ensemble' },
      { id: 'choir_pad', labelKm: 'Dreamy Synth Pad', labelEn: 'Dreamy Pad' },
    ],
  },
  lead: {
    id: 'lead',
    nameKm: 'Lead',
    nameEn: 'Lead',
    descriptionKm: 'សំឡេងមេឡូឌីលេចធ្លោ រនាត ខ្លុយ និង Synth Lead',
    accentHex: '#8B5CF6',
    defaultOctave: 5,
    variants: [
      { id: 'marimba', labelKm: 'រនាត / Marimba', labelEn: 'Roneat / Marimba' },
      { id: 'flute', labelKm: 'ខ្លុយស្រទន់ (Flute)', labelEn: 'Soft Flute' },
      { id: 'synth_pluck', labelKm: 'Synth Pluck ទំនើប', labelEn: 'Modern Pluck' },
    ],
  },
};

export interface DrumLaneDef {
  midi: number;
  labelKm: string;
  labelEn: string;
  categoryKm: string;
  shortcutKey: string;
}

export const DRUM_LANES: DrumLaneDef[] = [
  {
    midi: 36,
    labelKm: '១. ស្គរធំ (Bass Drum / Kick)',
    labelEn: 'Bass Drum / Kick',
    categoryKm: '១. ស្គរធំ (Bass Drum / Kick)',
    shortcutKey: 'Z',
  },
  {
    midi: 38,
    labelKm: '២. ស្គរអន្ទាក់ (Snare Drum)',
    labelEn: 'Snare Drum',
    categoryKm: '២. ស្គរអន្ទាក់ (Snare Drum)',
    shortcutKey: 'X',
  },
  {
    midi: 41,
    labelKm: '៣. ស្គរតូចធំ · ស្គរទាប (Low Tom)',
    labelEn: 'Low Tom',
    categoryKm: '៣. ស្គរតូចធំ (Tom-toms)',
    shortcutKey: 'C',
  },
  {
    midi: 45,
    labelKm: '៣. ស្គរតូចធំ · ស្គរកណ្តាល (Mid Tom)',
    labelEn: 'Mid Tom',
    categoryKm: '៣. ស្គរតូចធំ (Tom-toms)',
    shortcutKey: 'V',
  },
  {
    midi: 48,
    labelKm: '៣. ស្គរតូចធំ · ស្គរតូច (High Tom)',
    labelEn: 'High Tom',
    categoryKm: '៣. ស្គរតូចធំ (Tom-toms)',
    shortcutKey: 'B',
  },
  {
    midi: 42,
    labelKm: '៤. ឈឹង · Hi-Hat',
    labelEn: 'Hi-Hat',
    categoryKm: '៤. ឈឹង និងស៊ីមបាល់ (Cymbals)',
    shortcutKey: 'N',
  },
  {
    midi: 49,
    labelKm: '៤. ស៊ីមបាល់ · Crash Cymbal',
    labelEn: 'Crash Cymbal',
    categoryKm: '៤. ឈឹង និងស៊ីមបាល់ (Cymbals)',
    shortcutKey: 'M',
  },
  {
    midi: 51,
    labelKm: '៤. ស៊ីមបាល់ · Ride Cymbal',
    labelEn: 'Ride Cymbal',
    categoryKm: '៤. ឈឹង និងស៊ីមបាល់ (Cymbals)',
    shortcutKey: ',',
  },
];

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToName(midi: number): string {
  const note = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${note}${octave}`;
}

export function getScaleNotes(root: number, scaleType: ScaleType, baseOctave: number, count = 8): number[] {
  const intervals = SCALE_INTERVALS[scaleType];
  const baseMidi = (baseOctave + 1) * 12 + root;
  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    const octaveShift = Math.floor(i / intervals.length) * 12;
    const interval = intervals[i % intervals.length];
    result.push(baseMidi + octaveShift + interval);
  }
  return result;
}

export function getChordName(scaleRoot: number, chord: ChordDef): string {
  const noteIdx = (scaleRoot + chord.rootOffset) % 12;
  const name = NOTE_NAMES[noteIdx];
  const isMinor = chord.intervals[1] === 3;
  const isSeventh = chord.intervals.includes(10);
  const isMaj7 = chord.intervals.includes(11);
  if (isMaj7) return `${name}maj7`;
  if (isMinor && isSeventh) return `${name}m7`;
  if (isSeventh) return `${name}7`;
  return isMinor ? `${name}m` : name;
}

export function getChordNotes(scaleRoot: number, chord: ChordDef, octave: number): number[] {
  const base = (octave + 1) * 12 + ((scaleRoot + chord.rootOffset) % 12);
  return chord.intervals.map((iv) => base + iv);
}

export function getChromaticNotes(root: number, baseOctave: number, count = 12): number[] {
  const baseMidi = (baseOctave + 1) * 12 + root;
  return Array.from({ length: count }, (_, i) => baseMidi + i);
}

export const INSTRUMENT_FULL_KEY_RANGES: Record<
  Exclude<InstrumentId, 'drums'>,
  { minMidi: number; maxMidi: number; labelKm: string }
> = {
  bass: { minMidi: 28, maxMidi: 55, labelKm: 'E1 – G3 (បាស់ពេញ)' },
  subbass: { minMidi: 24, maxMidi: 48, labelKm: 'C1 – C3 (សាប់បាស់ជ្រៅ)' },
  guitar: { minMidi: 40, maxMidi: 71, labelKm: 'E2 – B4 (ហ្គីតាពេញ)' },
  piano: { minMidi: 48, maxMidi: 84, labelKm: 'C3 – C6 (ព្យាណូ 3 អុកតាវ)' },
  strings: { minMidi: 48, maxMidi: 79, labelKm: 'C3 – G5 (Strings ពេញ)' },
  lead: { minMidi: 60, maxMidi: 96, labelKm: 'C4 – C7 (Lead 3 អុកតាវ)' },
};

export function getAllInstrumentKeys(instrument: InstrumentId): number[] {
  if (instrument === 'drums') return DRUM_LANES.map((d) => d.midi);
  const range = INSTRUMENT_FULL_KEY_RANGES[instrument];
  const notes: number[] = [];
  for (let m = range.minMidi; m <= range.maxMidi; m++) {
    notes.push(m);
  }
  return notes;
}

export function getFilteredKeyNotes(
  instrument: InstrumentId,
  filterRoot: number,
  filterScale: ScaleType,
  octaveShift = 0
): number[] {
  if (instrument === 'drums') return DRUM_LANES.map((d) => d.midi);
  const intervals = SCALE_INTERVALS[filterScale];
  const meta = INSTRUMENTS[instrument];
  const baseOctave = Math.max(1, Math.min(6, meta.defaultOctave + octaveShift));
  return getScaleNotes(filterRoot, filterScale, baseOctave, intervals.length * 2);
}

export function getStackedNotesForKey(
  rootMidi: number,
  stackMode: 'single' | 'fifth' | 'octave' | 'triad',
  scaleRoot: number,
  scaleType: ScaleType
): number[] {
  if (stackMode === 'single') return [rootMidi];
  if (stackMode === 'fifth') return [rootMidi, rootMidi + 7];
  if (stackMode === 'octave') return [rootMidi, rootMidi + 12];

  // Diatonic 3-note triad built along the active scale
  const intervals = SCALE_INTERVALS[scaleType];
  const rel = (((rootMidi % 12) - scaleRoot) % 12 + 12) % 12;
  const idx = intervals.indexOf(rel);
  if (idx === -1) {
    // Fallback to major triad if chromatic note outside scale
    return [rootMidi, rootMidi + 4, rootMidi + 7];
  }
  const getIntervalAt = (stepIdx: number) => {
    const oct = Math.floor(stepIdx / intervals.length);
    return intervals[stepIdx % intervals.length] + oct * 12;
  };
  const baseIv = getIntervalAt(idx);
  const thirdIv = getIntervalAt(idx + 2) - baseIv;
  const fifthIv = getIntervalAt(idx + 4) - baseIv;
  return [rootMidi, rootMidi + thirdIv, rootMidi + fifthIv];
}



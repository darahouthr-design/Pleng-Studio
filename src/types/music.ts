export type InstrumentId =
  | 'drums'
  | 'bass'
  | 'subbass'
  | 'guitar'
  | 'piano'
  | 'strings'
  | 'lead';

export type DrumMidiNote = 36 | 38 | 41 | 45 | 48 | 42 | 49 | 51 | 39;

export interface InstrumentVariantOption {
  id: string;
  labelKm: string;
  labelEn: string;
}

export interface InstrumentMeta {
  id: InstrumentId;
  nameKm: string;
  nameEn: string;
  descriptionKm: string;
  accentHex: string;
  defaultOctave: number;
  variants: InstrumentVariantOption[];
}

export interface TrackConfig {
  id: InstrumentId;
  variant: string;
  volume: number; // 0 to 1
  pan: number; // -1 to 1
  reverbSend: number; // 0 to 1
  delaySend: number; // 0 to 1
  muted: boolean;
  solo: boolean;
  speedMultiplier: number; // 0.25 to 4 (default 1x)
  noteSpeeds?: Record<number, number>; // optional per-lane / per-note MIDI speed multiplier (0.25 to 2.5)
  transpose: number; // -12 to +12 semitones per track Key offset (default 0)
  steps: Record<number, number[]>; // step index (0..499) -> array of MIDI note numbers
  stepLengths?: Record<string, number>; // "${step}:${midi}" -> stretched step count (default 1)
  stepReverbs: Record<number, number>; // step index (0..499) -> extra step reverb amount (0..1)
}

export interface MasterEffects {
  masterVolume: number; // 0 to 1
  reverbMix: number; // 0 to 1
  delayMix: number; // 0 to 1
  warmth: number; // 0 to 1
  punch: number; // 0 to 1
}

export type ScaleType = 'major' | 'minor' | 'pentatonic_major' | 'pentatonic_minor';

export interface SongProject {
  id: string;
  title: string;
  bpm: number;
  stepCount: number; // 8 up to 500 steps
  scaleRoot: number; // 0 = C, 1 = C#, ... 11 = B
  scaleType: ScaleType;
  chordProgressionId: string;
  tracks: Record<InstrumentId, TrackConfig>;
  master: MasterEffects;
  updatedAt: number;
}

export type PresetCategory = 'remix' | 'khmer' | 'chill' | 'starter';

export interface GenrePreset {
  id: string;
  category?: PresetCategory;
  titleKm: string;
  titleEn: string;
  subtitleKm: string;
  bpm: number;
  project: Omit<SongProject, 'id' | 'updatedAt'>;
}

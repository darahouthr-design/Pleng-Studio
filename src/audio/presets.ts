import { GenrePreset, InstrumentId, ScaleType, SongProject, TrackConfig } from '../types/music';
import { CHORD_PROGRESSIONS, INSTRUMENT_ORDER, getChordNotes, getScaleNotes } from './theory';

export type PatternStyle =
  | 'groove'
  | 'melodic'
  | 'chill'
  | 'remix_club'
  | 'remix_khmer'
  | 'remix_vinahouse'
  | 'remix_trap'
  | 'remix_edm'
  | 'remix_reggaeton'
  | 'remix_breakbeat'
  | 'empty';

export function createBaseTracks(): Record<InstrumentId, TrackConfig> {
  return {
    drums: {
      id: 'drums',
      variant: 'studio',
      volume: 0.85,
      pan: 0,
      reverbSend: 0.14,
      delaySend: 0,
      muted: false,
      solo: false,
      speedMultiplier: 1,
      transpose: 0,
      steps: {},
      stepReverbs: {},
    },
    bass: {
      id: 'bass',
      variant: 'finger',
      volume: 0.78,
      pan: 0,
      reverbSend: 0.04,
      delaySend: 0,
      muted: false,
      solo: false,
      speedMultiplier: 1,
      transpose: 0,
      steps: {},
      stepReverbs: {},
    },
    subbass: {
      id: 'subbass',
      variant: 'deep_808',
      volume: 0.76,
      pan: 0,
      reverbSend: 0,
      delaySend: 0,
      muted: false,
      solo: false,
      speedMultiplier: 1,
      transpose: 0,
      steps: {},
      stepReverbs: {},
    },
    guitar: {
      id: 'guitar',
      variant: 'acoustic',
      volume: 0.74,
      pan: -0.22,
      reverbSend: 0.28,
      delaySend: 0.16,
      muted: false,
      solo: false,
      speedMultiplier: 1,
      transpose: 0,
      steps: {},
      stepReverbs: {},
    },
    piano: {
      id: 'piano',
      variant: 'grand',
      volume: 0.76,
      pan: 0.18,
      reverbSend: 0.34,
      delaySend: 0.14,
      muted: false,
      solo: false,
      speedMultiplier: 1,
      transpose: 0,
      steps: {},
      stepReverbs: {},
    },
    strings: {
      id: 'strings',
      variant: 'warm_pad',
      volume: 0.56,
      pan: 0.08,
      reverbSend: 0.52,
      delaySend: 0.12,
      muted: false,
      solo: false,
      speedMultiplier: 1,
      transpose: 0,
      steps: {},
      stepReverbs: {},
    },
    lead: {
      id: 'lead',
      variant: 'marimba',
      volume: 0.72,
      pan: -0.1,
      reverbSend: 0.32,
      delaySend: 0.36,
      muted: false,
      solo: false,
      speedMultiplier: 1,
      noteSpeeds: {},
      transpose: 0,
      steps: {},
      stepReverbs: {},
    },
  };
}

// Safely upgrade older saved drafts to include Sub Bass and stepReverbs
export function hydrateProject(raw: Partial<SongProject>): SongProject {
  const baseTracks = createBaseTracks();
  const mergedTracks = { ...baseTracks };

  INSTRUMENT_ORDER.forEach((id) => {
    const existing = raw.tracks?.[id];
    if (existing) {
      mergedTracks[id] = {
        ...baseTracks[id],
        ...existing,
        speedMultiplier:
          typeof existing.speedMultiplier === 'number'
            ? Math.max(0.25, Math.min(4, existing.speedMultiplier))
            : 1,
        noteSpeeds: existing.noteSpeeds ?? {},
        transpose:
          typeof existing.transpose === 'number'
            ? Math.max(-12, Math.min(12, Math.round(existing.transpose)))
            : 0,
        steps: existing.steps ?? {},
        stepLengths: existing.stepLengths ?? {},
        stepReverbs: existing.stepReverbs ?? {},
      };
    }
  });

  return {
    id: raw.id ?? `proj_${Date.now()}`,
    title: raw.title ?? 'បទភ្លេងថ្មីរបស់ខ្ញុំ',
    bpm: typeof raw.bpm === 'number' ? Math.max(50, Math.min(200, raw.bpm)) : 108,
    stepCount: typeof raw.stepCount === 'number' ? Math.max(8, Math.min(500, raw.stepCount)) : 32,
    scaleRoot: typeof raw.scaleRoot === 'number' ? raw.scaleRoot : 0,
    scaleType: raw.scaleType ?? 'major',
    chordProgressionId: raw.chordProgressionId ?? 'pop_classic',
    tracks: mergedTracks,
    master: {
      masterVolume: raw.master?.masterVolume ?? 0.88,
      reverbMix: raw.master?.reverbMix ?? 0.36,
      delayMix: raw.master?.delayMix ?? 0.24,
      warmth: raw.master?.warmth ?? 0.55,
      punch: raw.master?.punch ?? 0.5,
    },
    updatedAt: raw.updatedAt ?? Date.now(),
  };
}

// Smart harmonious pattern generator supporting any stepCount up to 500
export function generateSmartTrackPattern(
  instrument: InstrumentId,
  scaleRoot: number,
  scaleType: ScaleType,
  chordProgressionId: string,
  style: PatternStyle = 'groove',
  stepCount = 32
): { steps: Record<number, number[]>; stepReverbs: Record<number, number> } {
  if (style === 'empty') {
    return { steps: {}, stepReverbs: {} };
  }

  const prog = CHORD_PROGRESSIONS.find((p) => p.id === chordProgressionId) ?? CHORD_PROGRESSIONS[0];
  const steps: Record<number, number[]> = {};
  const stepReverbs: Record<number, number> = {};

  if (instrument === 'drums') {
    for (let s = 0; s < stepCount; s++) {
      const hits: number[] = [];
      const m32 = s % 32;
      const m16 = s % 16;
      const m8 = s % 8;

      if (style === 'chill') {
        if (m8 === 0 || m32 === 10 || m32 === 26) hits.push(36);
        if (m8 === 4) hits.push(38);
        if (s % 2 === 0) hits.push(42);
        if (m32 === 0) hits.push(49);
        if (m16 === 6 || m16 === 14) hits.push(51);
        if (m32 === 30) hits.push(45);
        if (m32 === 31) hits.push(41);
      } else if (style === 'melodic') {
        if (m8 === 0 || m8 === 3 || m32 === 18) hits.push(36);
        if (m8 === 4) hits.push(38);
        if (s % 4 === 2) hits.push(42);
        if (m32 === 0) hits.push(49);
        if (m16 === 12) hits.push(51);
        if (m32 === 29) hits.push(48);
        if (m32 === 31) hits.push(41);
      } else if (style === 'remix_club' || style === 'remix_edm') {
        // 4-on-the-floor punchy club kick + snare + hi-hat/ride + tom fills + crash
        if (s % 4 === 0) hits.push(36);
        if (m8 === 4) hits.push(38);
        if (s % 4 === 2) hits.push(42);
        if (m32 === 0) hits.push(49);
        if (m16 === 0 || m16 === 8) hits.push(51);
        if (style === 'remix_edm' && m32 >= 28) {
          hits.push(m32 === 28 ? 48 : m32 === 29 ? 45 : m32 === 30 ? 41 : 38);
          stepReverbs[s] = 0.55;
        }
        if (m32 === 12 || m32 === 28) {
          stepReverbs[s] = Math.max(stepReverbs[s] ?? 0, 0.55);
        }
      } else if (style === 'remix_vinahouse') {
        // Heavy Asian club pounding kick + snare/tom roll + crash/ride
        if (s % 4 === 0) hits.push(36);
        if (m8 === 4) hits.push(38);
        if (s % 2 === 1) hits.push(42);
        if (m32 === 0) hits.push(49);
        if (m16 === 4 || m16 === 12) hits.push(51);
        if (m32 >= 28) {
          hits.push(m32 === 28 ? 48 : m32 === 29 ? 45 : m32 === 30 ? 41 : 38);
          stepReverbs[s] = 0.72;
        }
      } else if (style === 'remix_khmer') {
        // Energetic Khmer Remix / Kontrem Club beat with tom fills & cymbals
        if (s % 4 === 0 || m16 === 10) hits.push(36);
        if (m8 === 4 || m32 === 30) hits.push(38);
        if (s % 2 === 0) hits.push(42);
        if (m32 === 0) hits.push(49);
        if (s % 4 === 2) hits.push(51);
        if (m16 === 7) hits.push(48);
        if (m16 === 15) {
          hits.push(41);
          stepReverbs[s] = 0.48;
        }
      } else if (style === 'remix_trap') {
        // Heavy 808 Trap half-time drums + rapid hi-hat rolls + crash
        if (m16 === 0 || m16 === 6 || m16 === 10 || m32 === 27) hits.push(36);
        if (m32 === 0) hits.push(49);
        if (m16 === 8) {
          hits.push(38);
          stepReverbs[s] = 0.65;
        }
        if (s % 2 === 0 || m16 === 11 || m16 === 13 || m16 === 14 || m16 === 15) {
          hits.push(42);
        }
        if (m32 === 29) hits.push(45);
        if (m32 === 31) hits.push(41);
      } else if (style === 'remix_reggaeton') {
        // Signature Dembow / Moombahton rhythm
        if (s % 4 === 0) hits.push(36);
        if (m8 === 3 || m8 === 6) hits.push(38);
        if (m32 === 0) hits.push(49);
        if (m16 === 14) {
          hits.push(45);
          stepReverbs[s] = 0.52;
        }
        if (s % 2 === 0) hits.push(42);
      } else if (style === 'remix_breakbeat') {
        // Funky Breakbeat syncopated groove with ride & tom fills
        if (m16 === 0 || m16 === 3 || m16 === 10 || m32 === 22) hits.push(36);
        if (m32 === 0) hits.push(49);
        if (m16 === 4 || m16 === 12 || m32 === 30) {
          hits.push(38);
          if (m32 === 30) stepReverbs[s] = 0.55;
        }
        if (s % 2 === 0) hits.push(42);
        if (m16 === 2 || m16 === 10) hits.push(51);
        if (m16 === 7) hits.push(48);
        if (m16 === 15) hits.push(41);
      } else {
        // Default groove
        if (s % 4 === 0 || m32 === 10 || m32 === 26) hits.push(36);
        if (m8 === 4) hits.push(38);
        if (s % 2 === 0) hits.push(42);
        if (m32 === 0) hits.push(49);
        if (m16 === 6 || m16 === 14) hits.push(51);
        if (m32 === 29) hits.push(48);
        if (m32 === 30) hits.push(45);
        if (m32 === 31) {
          hits.push(41);
          stepReverbs[s] = 0.55;
        }
      }

      if (hits.length > 0) steps[s] = hits;
    }
    return { steps, stepReverbs };
  }

  const totalBars = Math.ceil(stepCount / 8);
  for (let bar = 0; bar < totalBars; bar++) {
    const chord = prog.chords[bar % prog.chords.length];
    const barStart = bar * 8;
    const put = (offset: number, notes: number[], reverb = 0) => {
      const idx = barStart + offset;
      if (idx < stepCount) {
        steps[idx] = notes;
        if (reverb > 0) stepReverbs[idx] = reverb;
      }
    };

    if (instrument === 'bass') {
      const rootMidi = 36 + ((scaleRoot + chord.rootOffset) % 12);
      const fifthMidi = rootMidi + 7;
      if (style === 'chill') {
        put(0, [rootMidi]);
        put(5, [rootMidi]);
        put(6, [fifthMidi]);
      } else if (style === 'remix_vinahouse' || style === 'remix_club' || style === 'remix_edm') {
        // Pumping off-beat club bassline
        put(2, [rootMidi]);
        put(3, [rootMidi + 12]);
        put(6, [fifthMidi]);
        put(7, [rootMidi]);
      } else if (style === 'remix_khmer' || style === 'remix_breakbeat') {
        // Bouncy syncopated slap bass
        put(0, [rootMidi]);
        put(2, [rootMidi]);
        put(3, [fifthMidi]);
        put(5, [rootMidi + 12]);
        put(6, [fifthMidi]);
      } else if (style === 'remix_reggaeton') {
        put(0, [rootMidi]);
        put(3, [fifthMidi]);
        put(4, [rootMidi]);
        put(6, [fifthMidi]);
      } else if (style === 'remix_trap') {
        put(0, [rootMidi]);
        put(3, [rootMidi]);
        put(6, [fifthMidi]);
      } else {
        put(0, [rootMidi]);
        put(3, [rootMidi]);
        put(4, [fifthMidi]);
        put(6, [rootMidi + 12]);
      }
    } else if (instrument === 'subbass') {
      const subRoot = 24 + ((scaleRoot + chord.rootOffset) % 12);
      const subFifth = subRoot + 7;
      if (style === 'chill') {
        put(0, [subRoot]);
      } else if (style === 'remix_vinahouse' || style === 'remix_club') {
        // Pumping off-beat deep sub bounce
        put(0, [subRoot]);
        put(2, [subRoot]);
        put(6, [subRoot]);
      } else if (style === 'remix_trap') {
        // Heavy 808 slide hits synced to kick
        put(0, [subRoot]);
        put(3, [subRoot + 12]);
        put(6, [subFifth]);
      } else if (style === 'remix_khmer' || style === 'remix_edm') {
        put(0, [subRoot]);
        put(4, [subRoot]);
        put(6, [subFifth]);
      } else {
        put(0, [subRoot]);
        put(6, [subRoot]);
      }
    } else if (instrument === 'guitar') {
      const chordNotes = getChordNotes(scaleRoot, chord, 3);
      if (style === 'chill') {
        put(0, [chordNotes[0]]);
        put(2, [chordNotes[1]]);
        put(4, [chordNotes[2]]);
        put(6, [chordNotes[1]], 0.45);
      } else if (style === 'remix_club' || style === 'remix_edm' || style === 'remix_vinahouse') {
        // Crisp offbeat dance guitar chops
        put(2, chordNotes, 0.35);
        put(6, [chordNotes[1], chordNotes[2]], 0.45);
      } else if (style === 'remix_khmer' || style === 'remix_reggaeton') {
        // Syncopated rhythm chops
        put(0, [chordNotes[0]]);
        put(2, chordNotes, 0.3);
        put(5, [chordNotes[1], chordNotes[2]]);
        put(6, chordNotes, 0.4);
      } else {
        put(0, chordNotes);
        put(3, chordNotes);
        put(6, [chordNotes[0], chordNotes[2]], 0.5);
      }
    } else if (instrument === 'piano') {
      const chordNotes = getChordNotes(scaleRoot, chord, 4);
      if (style === 'melodic') {
        put(0, chordNotes);
        put(2, [chordNotes[2]]);
        put(4, [chordNotes[1]]);
        put(6, [chordNotes[0] + 12], 0.6);
      } else if (style === 'remix_club' || style === 'remix_edm' || style === 'remix_vinahouse') {
        // Pumping house/club piano stabs
        put(0, chordNotes, 0.3);
        put(3, chordNotes, 0.35);
        put(6, chordNotes, 0.55);
      } else if (style === 'remix_trap') {
        // Atmospheric minor chords with big reverb tail
        put(0, [chordNotes[0], chordNotes[2]], 0.65);
        put(4, [chordNotes[1] + 12], 0.75);
      } else if (style === 'remix_khmer' || style === 'remix_breakbeat') {
        put(0, chordNotes, 0.25);
        put(2, [chordNotes[1], chordNotes[2]]);
        put(4, chordNotes, 0.35);
        put(7, [chordNotes[0] + 12], 0.5);
      } else {
        put(0, chordNotes);
        put(4, chordNotes, 0.4);
      }
    } else if (instrument === 'strings') {
      const chordNotes = getChordNotes(scaleRoot, chord, 4);
      if (style === 'remix_edm' || style === 'remix_club') {
        put(0, [chordNotes[0], chordNotes[1], chordNotes[2]], 0.7);
        put(4, [chordNotes[0] + 12, chordNotes[2]], 0.8);
      } else {
        put(0, [chordNotes[0], chordNotes[2]], 0.65);
      }
    } else if (instrument === 'lead') {
      const scale = getScaleNotes(scaleRoot, scaleType, 5, 8);
      if (style === 'remix_vinahouse' || style === 'remix_edm' || style === 'remix_club') {
        // Catchy festival arpeggiated drop hook
        const dropMotifs = [
          [0, 4, 2, 4, 5, 4, 2, 0],
          [2, 4, 5, 4, 7, 5, 4, 2],
          [0, 2, 4, 7, 5, 4, 2, 4],
          [4, 2, 0, 2, 4, 5, 4, 2],
        ];
        const motif = dropMotifs[bar % dropMotifs.length];
        for (let step = 0; step < 8; step++) {
          const rev = step === 3 || step === 7 ? 0.68 : 0.25;
          put(step, [scale[motif[step] % scale.length]], rev);
        }
      } else if (style === 'remix_khmer') {
        // High-energy Khmer pentatonic hook
        const khmerMotifs = [
          [4, 2, 3, 4, 2, 0],
          [2, 4, 5, 4, 2, 1],
          [0, 2, 4, 5, 4, 2],
          [3, 4, 2, 1, 0, 2],
        ];
        const m = khmerMotifs[bar % khmerMotifs.length];
        put(0, [scale[m[0] % scale.length]]);
        put(1, [scale[m[1] % scale.length]]);
        put(2, [scale[m[2] % scale.length]], 0.35);
        put(4, [scale[m[3] % scale.length]]);
        put(5, [scale[m[4] % scale.length]]);
        put(6, [scale[m[5] % scale.length]], 0.72);
      } else if (style === 'remix_trap') {
        const trapMotifs = [
          [4, 2, 0],
          [5, 4, 2],
          [3, 2, 0],
          [4, 5, 7],
        ];
        const m = trapMotifs[bar % trapMotifs.length];
        put(0, [scale[m[0] % scale.length]], 0.55);
        put(3, [scale[m[1] % scale.length]], 0.65);
        put(6, [scale[m[2] % scale.length]], 0.85);
      } else if (style === 'remix_reggaeton' || style === 'remix_breakbeat') {
        const syncMotifs = [
          [0, 2, 4, 2],
          [2, 4, 5, 4],
          [4, 3, 2, 0],
          [1, 2, 4, 5],
        ];
        const m = syncMotifs[bar % syncMotifs.length];
        put(0, [scale[m[0] % scale.length]]);
        put(2, [scale[m[1] % scale.length]], 0.35);
        put(4, [scale[m[2] % scale.length]]);
        put(7, [scale[m[3] % scale.length]], 0.65);
      } else {
        const motifs = [
          [0, 2, 4, 2],
          [4, 3, 2, 0],
          [2, 4, 5, 4],
          [3, 2, 1, 0],
        ];
        const motif = motifs[bar % motifs.length];
        put(0, [scale[motif[0] % scale.length]]);
        put(2, [scale[motif[1] % scale.length]]);
        put(4, [scale[motif[2] % scale.length]], 0.45);
        put(6, [scale[motif[3] % scale.length]], 0.75);
      }
    }
  }

  return { steps, stepReverbs };
}

function buildPresetProject(
  title: string,
  bpm: number,
  scaleRoot: number,
  scaleType: ScaleType,
  chordProgressionId: string,
  variants: Partial<Record<InstrumentId, string>>,
  volumes: Partial<Record<InstrumentId, number>>,
  styleMap: Partial<Record<InstrumentId, PatternStyle>>,
  defaultStyle: PatternStyle = 'groove',
  stepCount = 32,
  masterOverrides?: Partial<SongProject['master']>
): Omit<SongProject, 'id' | 'updatedAt'> {
  const tracks = createBaseTracks();
  INSTRUMENT_ORDER.forEach((id) => {
    if (variants[id]) tracks[id].variant = variants[id]!;
    if (volumes[id] !== undefined) tracks[id].volume = volumes[id]!;
    const st = styleMap[id] ?? defaultStyle;
    if (st !== 'empty') {
      const generated = generateSmartTrackPattern(id, scaleRoot, scaleType, chordProgressionId, st, stepCount);
      tracks[id].steps = generated.steps;
      tracks[id].stepReverbs = generated.stepReverbs;
    }
  });

  return {
    title,
    bpm,
    stepCount,
    scaleRoot,
    scaleType,
    chordProgressionId,
    tracks,
    master: {
      masterVolume: masterOverrides?.masterVolume ?? 0.88,
      reverbMix: masterOverrides?.reverbMix ?? 0.38,
      delayMix: masterOverrides?.delayMix ?? 0.24,
      warmth: masterOverrides?.warmth ?? 0.55,
      punch: masterOverrides?.punch ?? 0.5,
    },
  };
}

export const GENRE_PRESETS: GenrePreset[] = [
  // Keep index 0 as Khmer Pop Fusion (default starter)
  {
    id: 'khmer_pop_fusion',
    category: 'khmer',
    titleKm: 'ប៉ុបរស់រវើក (Pop Fusion)',
    titleEn: 'Khmer Pop Fusion',
    subtitleKm: 'ស្គរ · បាស់ · សាប់បាស់ · ហ្គីតា · ព្យាណូ · Lead',
    bpm: 108,
    project: buildPresetProject(
      'បទភ្លេង Pop Fusion',
      108,
      0,
      'pentatonic_major',
      'khmer_pentatonic',
      {
        drums: 'studio',
        bass: 'finger',
        subbass: 'deep_808',
        guitar: 'acoustic',
        piano: 'grand',
        strings: 'warm_pad',
        lead: 'marimba',
      },
      { drums: 0.86, bass: 0.78, subbass: 0.76, guitar: 0.72, piano: 0.74, strings: 0.48, lead: 0.76 },
      { lead: 'melodic' }
    ),
  },
  // Remix Collection
  {
    id: 'remix_khmer_club',
    category: 'remix',
    titleKm: 'រីម៉ិច ខ្មែរក្លឹប (Khmer Club Remix)',
    titleEn: 'Khmer Club Remix',
    subtitleKm: 'រីម៉ិច · ស្គរដៃក្លឹប · បាស់ Slap · សាប់បាស់ 808 · រនាត Lead',
    bpm: 132,
    project: buildPresetProject(
      'រីម៉ិច ខ្មែរក្លឹប',
      132,
      7,
      'pentatonic_major',
      'khmer_pentatonic',
      {
        drums: 'khmer_perc',
        bass: 'slap',
        subbass: 'deep_808',
        guitar: 'electric',
        piano: 'bright',
        strings: 'warm_pad',
        lead: 'marimba',
      },
      { drums: 0.94, bass: 0.84, subbass: 0.86, guitar: 0.7, piano: 0.76, strings: 0.42, lead: 0.85 },
      { strings: 'empty' },
      'remix_khmer',
      64,
      { masterVolume: 0.9, reverbMix: 0.34, delayMix: 0.28, warmth: 0.62, punch: 0.78 }
    ),
  },
  {
    id: 'remix_bek_sloy',
    category: 'remix',
    titleKm: 'រីម៉ិច បែកស្លុយ (Asian Club / Vinahouse)',
    titleEn: 'Asian Club / Vinahouse Remix',
    subtitleKm: 'រីម៉ិច · ស្គរបុកខ្លាំង · បាស់កន្ត្រាក់ · សាប់បាស់ញ័រ · Synth Drop',
    bpm: 138,
    project: buildPresetProject(
      'រីម៉ិច បែកស្លុយ Club',
      138,
      9,
      'minor',
      'ballad_soul',
      {
        drums: 'studio',
        bass: 'pick',
        subbass: 'reese',
        guitar: 'electric',
        piano: 'bright',
        strings: 'choir_pad',
        lead: 'synth_pluck',
      },
      { drums: 0.96, bass: 0.86, subbass: 0.9, guitar: 0.64, piano: 0.78, strings: 0.5, lead: 0.88 },
      {},
      'remix_vinahouse',
      64,
      { masterVolume: 0.92, reverbMix: 0.42, delayMix: 0.34, warmth: 0.58, punch: 0.88 }
    ),
  },
  // Keep index 3 as Modern Romvong (used by DjDeckConsole starter pair)
  {
    id: 'romvong_modern',
    category: 'khmer',
    titleKm: 'រាំវង់សម័យថ្មី (Khmer Groove)',
    titleEn: 'Modern Romvong',
    subtitleKm: 'ស្គរដៃ & ឈិង · បាស់ Slap · ហ្គីតា · រនាត Lead',
    bpm: 112,
    project: buildPresetProject(
      'រាំវង់សម័យថ្មី',
      112,
      7,
      'pentatonic_major',
      'khmer_pentatonic',
      {
        drums: 'khmer_perc',
        bass: 'slap',
        subbass: 'deep_808',
        guitar: 'electric',
        piano: 'bright',
        strings: 'warm_pad',
        lead: 'marimba',
      },
      { drums: 0.9, bass: 0.8, subbass: 0.72, guitar: 0.74, piano: 0.68, strings: 0.35, lead: 0.84 },
      { drums: 'melodic', strings: 'empty', lead: 'melodic' }
    ),
  },
  {
    id: 'remix_kantrem_bass',
    category: 'remix',
    titleKm: 'រីម៉ិច កន្ទ្រឹមបាស់ធ្ងន់ (Kantrem Bass)',
    titleEn: 'Kantrem Bass Remix',
    subtitleKm: 'រីម៉ិច · ចង្វាក់កន្ទ្រឹមក្លឹប · សាប់បាស់ 808 · ខ្លុយ & រនាត',
    bpm: 130,
    project: buildPresetProject(
      'រីម៉ិច កន្ទ្រឹមបាស់ធ្ងន់',
      130,
      2,
      'pentatonic_minor',
      'khmer_pentatonic',
      {
        drums: 'khmer_perc',
        bass: 'slap',
        subbass: 'deep_808',
        guitar: 'acoustic',
        piano: 'electric',
        strings: 'warm_pad',
        lead: 'flute',
      },
      { drums: 0.95, bass: 0.85, subbass: 0.88, guitar: 0.74, piano: 0.66, strings: 0.38, lead: 0.84 },
      { strings: 'empty' },
      'remix_khmer',
      64,
      { masterVolume: 0.9, reverbMix: 0.36, delayMix: 0.3, warmth: 0.66, punch: 0.82 }
    ),
  },
  {
    id: 'remix_edm_drop',
    category: 'remix',
    titleKm: 'រីម៉ិច EDM Festival Drop',
    titleEn: 'EDM Festival Remix',
    subtitleKm: 'រីម៉ិច · Electro House · Warm Pad · Synth Pluck Drop',
    bpm: 128,
    project: buildPresetProject(
      'រីម៉ិច EDM Drop',
      128,
      0,
      'major',
      'pop_classic',
      {
        drums: 'studio',
        bass: 'pick',
        subbass: 'reese',
        guitar: 'electric',
        piano: 'bright',
        strings: 'choir_pad',
        lead: 'synth_pluck',
      },
      { drums: 0.92, bass: 0.82, subbass: 0.84, guitar: 0.64, piano: 0.8, strings: 0.66, lead: 0.88 },
      {},
      'remix_edm',
      64,
      { masterVolume: 0.9, reverbMix: 0.48, delayMix: 0.36, warmth: 0.56, punch: 0.82 }
    ),
  },
  {
    id: 'remix_trap_808',
    category: 'remix',
    titleKm: 'រីម៉ិច Trap 808 ញ័រទ្រូង',
    titleEn: 'Heavy 808 Trap Remix',
    subtitleKm: 'រីម៉ិច · សាប់បាស់ 808 វែង · Hi-Hat ញាប់ · ព្យាណូ Minor',
    bpm: 140,
    project: buildPresetProject(
      'រីម៉ិច Trap 808',
      140,
      4,
      'pentatonic_minor',
      'ballad_soul',
      {
        drums: 'studio',
        bass: 'finger',
        subbass: 'deep_808',
        guitar: 'nylon',
        piano: 'grand',
        strings: 'choir_pad',
        lead: 'synth_pluck',
      },
      { drums: 0.92, bass: 0.68, subbass: 0.96, guitar: 0.7, piano: 0.78, strings: 0.54, lead: 0.8 },
      { guitar: 'chill' },
      'remix_trap',
      64,
      { masterVolume: 0.9, reverbMix: 0.46, delayMix: 0.34, warmth: 0.68, punch: 0.84 }
    ),
  },
  {
    id: 'remix_deep_house',
    category: 'remix',
    titleKm: 'រីម៉ិច Deep House & Dance',
    titleEn: 'Deep House Remix',
    subtitleKm: 'រីម៉ិច · បាស់ទន់ជ្រៅ · ព្យាណូ Rhodes · ខ្លុយ Lead',
    bpm: 124,
    project: buildPresetProject(
      'រីម៉ិច Deep House',
      124,
      5,
      'minor',
      'lofi_jazz',
      {
        drums: 'studio',
        bass: 'finger',
        subbass: 'pure_sine',
        guitar: 'electric',
        piano: 'electric',
        strings: 'warm_pad',
        lead: 'flute',
      },
      { drums: 0.9, bass: 0.82, subbass: 0.86, guitar: 0.72, piano: 0.82, strings: 0.58, lead: 0.78 },
      {},
      'remix_club',
      64,
      { masterVolume: 0.88, reverbMix: 0.44, delayMix: 0.3, warmth: 0.72, punch: 0.72 }
    ),
  },
  {
    id: 'remix_moombahton',
    category: 'remix',
    titleKm: 'រីម៉ិច Dembow / Moombahton',
    titleEn: 'Moombahton Club Remix',
    subtitleKm: 'រីម៉ិច · ចង្វាក់ Latin Bounce · ហ្គីតានីឡុង · រនាត Lead',
    bpm: 106,
    project: buildPresetProject(
      'រីម៉ិច Moombahton Bounce',
      106,
      9,
      'minor',
      'pop_classic',
      {
        drums: 'khmer_perc',
        bass: 'slap',
        subbass: 'deep_808',
        guitar: 'nylon',
        piano: 'electric',
        strings: 'warm_pad',
        lead: 'marimba',
      },
      { drums: 0.92, bass: 0.82, subbass: 0.86, guitar: 0.78, piano: 0.72, strings: 0.44, lead: 0.84 },
      {},
      'remix_reggaeton',
      64,
      { masterVolume: 0.9, reverbMix: 0.36, delayMix: 0.28, warmth: 0.64, punch: 0.76 }
    ),
  },
  {
    id: 'remix_breakbeat_funk',
    category: 'remix',
    titleKm: 'រីម៉ិច Breakbeat Funk',
    titleEn: 'Breakbeat Funk Remix',
    subtitleKm: 'រីម៉ិច · ស្គរ Breakbeat · បាស់ Slap · ហ្គីតា Funk',
    bpm: 118,
    project: buildPresetProject(
      'រីម៉ិច Breakbeat Funk',
      118,
      2,
      'pentatonic_minor',
      'lofi_jazz',
      {
        drums: 'studio',
        bass: 'slap',
        subbass: 'pure_sine',
        guitar: 'electric',
        piano: 'electric',
        strings: 'warm_pad',
        lead: 'synth_pluck',
      },
      { drums: 0.92, bass: 0.86, subbass: 0.78, guitar: 0.8, piano: 0.76, strings: 0.42, lead: 0.82 },
      {},
      'remix_breakbeat',
      64,
      { masterVolume: 0.89, reverbMix: 0.34, delayMix: 0.26, warmth: 0.6, punch: 0.78 }
    ),
  },
  {
    id: 'acoustic_ballad',
    category: 'chill',
    titleKm: 'មនោសញ្ចេតនា (Acoustic Ballad)',
    titleEn: 'Acoustic Ballad',
    subtitleKm: 'ហ្គីតានីឡុង · ព្យាណូ · String & Pad · សាប់បាស់',
    bpm: 80,
    project: buildPresetProject(
      'ចម្រៀងមនោសញ្ចេតនា',
      80,
      9,
      'minor',
      'ballad_soul',
      {
        drums: 'lofi',
        bass: 'finger',
        subbass: 'pure_sine',
        guitar: 'nylon',
        piano: 'grand',
        strings: 'orchestra',
        lead: 'flute',
      },
      { drums: 0.64, bass: 0.68, subbass: 0.74, guitar: 0.82, piano: 0.8, strings: 0.62, lead: 0.7 },
      { drums: 'chill', bass: 'chill', subbass: 'chill', guitar: 'chill', piano: 'melodic', strings: 'chill', lead: 'melodic' }
    ),
  },
  {
    id: 'chill_lofi',
    category: 'chill',
    titleKm: 'Lo-Fi សម្រាកអារម្មណ៍',
    titleEn: 'Chill Lo-Fi Beats',
    subtitleKm: 'ព្យាណូ Rhodes · សាប់បាស់ · ហ្គីតា · ស្គរ Lo-Fi',
    bpm: 84,
    project: buildPresetProject(
      'Lo-Fi ពេលល្ងាច',
      84,
      5,
      'major',
      'lofi_jazz',
      {
        drums: 'lofi',
        bass: 'finger',
        subbass: 'pure_sine',
        guitar: 'electric',
        piano: 'electric',
        strings: 'choir_pad',
        lead: 'marimba',
      },
      { drums: 0.78, bass: 0.66, subbass: 0.82, guitar: 0.66, piano: 0.82, strings: 0.44, lead: 0.56 },
      { drums: 'chill', bass: 'chill', subbass: 'chill', guitar: 'chill', piano: 'groove', strings: 'chill', lead: 'empty' }
    ),
  },
  {
    id: 'empty_canvas',
    category: 'starter',
    titleKm: 'ផ្ទាំងទទេ (បង្កើតពីដំបូង)',
    titleEn: 'Blank Studio Project',
    subtitleKm: 'ចាប់ផ្តើមរៀបចំភ្លេងថ្មីដោយខ្លួនឯង (រហូតដល់ 500 Steps)',
    bpm: 100,
    project: buildPresetProject(
      'បទភ្លេងថ្មីរបស់ខ្ញុំ',
      100,
      0,
      'major',
      'pop_classic',
      {},
      {},
      { drums: 'empty', bass: 'empty', subbass: 'empty', guitar: 'empty', piano: 'empty', strings: 'empty', lead: 'empty' }
    ),
  },
];

export function createInitialProject(): SongProject {
  const first = GENRE_PRESETS[0];
  return {
    ...structuredClone(first.project),
    id: `proj_${Date.now()}`,
    updatedAt: Date.now(),
  };
}

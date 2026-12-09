import { useCallback, useEffect, useState } from 'react';
import { Download, Music2, X } from 'lucide-react';
import { studioAudio } from './audio/AudioEngine';
import { DeckId, djEngine } from './audio/DjEngine';
import {
  GENRE_PRESETS,
  createInitialProject,
  generateSmartTrackPattern,
  hydrateProject,
} from './audio/presets';
import { INSTRUMENTS, INSTRUMENT_ORDER } from './audio/theory';
import { UploadedBeatRecord } from './audio/uploadedBeatsDb';
import { DjDeckConsole } from './components/DjDeckConsole';
import { ExportModal } from './components/ExportModal';
import { LibraryModal } from './components/LibraryModal';
import { LivePlayDeck } from './components/LivePlayDeck';
import { MixerConsole } from './components/MixerConsole';
import { SequencerWorkspace } from './components/SequencerWorkspace';
import { SponsorSpotlight } from './components/SponsorSpotlight';
import { VisualizerHeader } from './components/VisualizerHeader';
import {
  GenrePreset,
  InstrumentId,
  MasterEffects,
  ScaleType,
  SongProject,
  TrackConfig,
} from './types/music';

type WorkspaceView = 'studio' | 'live' | 'mixer' | 'dj';

const DRAFT_STORAGE_KEY = 'pleng_studio_draft_v1';
const SAVED_STORAGE_KEY = 'pleng_studio_saved_v1';

function loadInitialDraft(): SongProject {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SongProject>;
      if (parsed && parsed.tracks) {
        return hydrateProject(parsed);
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return createInitialProject();
}

function loadSavedProjects(): SongProject[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Array<Partial<SongProject>>;
      if (Array.isArray(parsed)) return parsed.map((p) => hydrateProject(p));
    }
  } catch {
    // Ignore invalid storage
  }
  return [];
}

export default function App() {
  const [project, setProject] = useState<SongProject>(loadInitialDraft);
  const [savedProjects, setSavedProjects] = useState<SongProject[]>(loadSavedProjects);
  const [activeInstrument, setActiveInstrument] = useState<InstrumentId>('drums');
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [trackSteps, setTrackSteps] = useState<Record<InstrumentId, number>>({
    drums: 0,
    bass: 0,
    subbass: 0,
    guitar: 0,
    piano: 0,
    strings: 0,
    lead: 0,
  });
  const [laneSteps, setLaneSteps] = useState<Record<string, number>>({});
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [backingBeat, setBackingBeat] = useState<{
    id: string;
    name: string;
    durationSec: number;
  } | null>(null);
  const [backingVolume, setBackingVolume] = useState(0.78);

  useEffect(() => {
    studioAudio.setProject(project);
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Ignore storage quota issues
    }
  }, [project]);

  useEffect(() => {
    studioAudio.setStepListener((step) => {
      setCurrentStep(step);
    });
    studioAudio.setTrackStepsListener((steps) => {
      setTrackSteps(steps);
    });
    studioAudio.setLaneStepsListener((steps) => {
      setLaneSteps(steps);
    });
    return () => {
      studioAudio.setStepListener(null);
      studioAudio.setTrackStepsListener(null);
      studioAudio.setLaneStepsListener(null);
      studioAudio.stop();
    };
  }, []);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      studioAudio.stop();
      setIsPlaying(false);
      setIsRecording(false);
    } else {
      studioAudio.setProject(project);
      studioAudio.start();
      setIsPlaying(true);
    }
  }, [isPlaying, project]);

  const handleToggleRecord = useCallback(() => {
    if (!isRecording && !isPlaying) {
      studioAudio.setProject(project);
      studioAudio.start();
      setIsPlaying(true);
    }
    setIsRecording((prev) => !prev);
  }, [isRecording, isPlaying, project]);

  const handleToggleStepNote = useCallback(
    (instrument: InstrumentId, step: number, midi: number) => {
      setProject((prev) => {
        const track = prev.tracks[instrument];
        const existing = track.steps[step] ?? [];
        const hasNote = existing.includes(midi);
        const updatedNotes = hasNote
          ? existing.filter((n) => n !== midi)
          : [...existing, midi];

        const nextSteps = { ...track.steps };
        if (updatedNotes.length === 0) {
          delete nextSteps[step];
        } else {
          nextSteps[step] = updatedNotes;
        }

        const nextStepLengths = { ...(track.stepLengths ?? {}) };
        if (hasNote) {
          delete nextStepLengths[`${step}:${midi}`];
        }

        return {
          ...prev,
          updatedAt: Date.now(),
          tracks: {
            ...prev.tracks,
            [instrument]: {
              ...track,
              steps: nextSteps,
              stepLengths: nextStepLengths,
            },
          },
        };
      });
    },
    []
  );

  // Add or remove a stacked group of Keys/Chords on a step without erasing other stacked keys
  const handleToggleStepNotesGroup = useCallback(
    (instrument: InstrumentId, step: number, groupNotes: number[]) => {
      if (groupNotes.length === 0) return;
      setProject((prev) => {
        const track = prev.tracks[instrument];
        const existing = track.steps[step] ?? [];
        const allPresent = groupNotes.every((n) => existing.includes(n));
        const updatedNotes = allPresent
          ? existing.filter((n) => !groupNotes.includes(n))
          : Array.from(new Set([...existing, ...groupNotes])).sort((a, b) => a - b);

        const nextSteps = { ...track.steps };
        if (updatedNotes.length === 0) {
          delete nextSteps[step];
        } else {
          nextSteps[step] = updatedNotes;
        }

        const nextStepLengths = { ...(track.stepLengths ?? {}) };
        if (allPresent) {
          groupNotes.forEach((n) => {
            delete nextStepLengths[`${step}:${n}`];
          });
        }

        return {
          ...prev,
          updatedAt: Date.now(),
          tracks: {
            ...prev.tracks,
            [instrument]: {
              ...track,
              steps: nextSteps,
              stepLengths: nextStepLengths,
            },
          },
        };
      });
    },
    []
  );

  // Stretch or shrink a note cell across steps ("${step}:${midi}" -> step span >= 1)
  const handleSetStepLength = useCallback(
    (instrument: InstrumentId, step: number, midi: number, span: number) => {
      const clampedSpan = Math.max(1, Math.min(64, Math.round(span)));
      setProject((prev) => {
        const track = prev.tracks[instrument];
        const existing = track.steps[step] ?? [];
        const nextSteps = { ...track.steps };
        if (!existing.includes(midi)) {
          nextSteps[step] = [...existing, midi];
        }

        const nextStepLengths = { ...(track.stepLengths ?? {}) };
        if (clampedSpan <= 1) {
          delete nextStepLengths[`${step}:${midi}`];
        } else {
          nextStepLengths[`${step}:${midi}`] = clampedSpan;
        }

        return {
          ...prev,
          updatedAt: Date.now(),
          tracks: {
            ...prev.tracks,
            [instrument]: {
              ...track,
              steps: nextSteps,
              stepLengths: nextStepLengths,
            },
          },
        };
      });
    },
    []
  );

  // Cycle Step Reverb: 0% -> 50% -> 90% -> 0%
  const handleToggleStepReverb = useCallback((instrument: InstrumentId, step: number) => {
    setProject((prev) => {
      const track = prev.tracks[instrument];
      const curr = track.stepReverbs?.[step] ?? 0;
      const nextVal = curr === 0 ? 0.5 : curr < 0.85 ? 0.9 : 0;
      const nextStepReverbs = { ...(track.stepReverbs ?? {}) };
      if (nextVal === 0) {
        delete nextStepReverbs[step];
      } else {
        nextStepReverbs[step] = nextVal;
      }

      return {
        ...prev,
        updatedAt: Date.now(),
        tracks: {
          ...prev.tracks,
          [instrument]: {
            ...track,
            stepReverbs: nextStepReverbs,
          },
        },
      };
    });
  }, []);

  const handleToggleBarChord = useCallback(
    (instrument: InstrumentId, barIndex: number, chordNotes: number[]) => {
      const startStep = barIndex * 8;
      setProject((prev) => {
        const track = prev.tracks[instrument];
        const nextSteps = { ...track.steps };
        const existing = nextSteps[startStep] ?? [];

        if (existing.length >= 2) {
          delete nextSteps[startStep];
        } else {
          nextSteps[startStep] = chordNotes;
        }

        return {
          ...prev,
          updatedAt: Date.now(),
          tracks: {
            ...prev.tracks,
            [instrument]: {
              ...track,
              steps: nextSteps,
            },
          },
        };
      });
    },
    []
  );

  const handleUpdateTrack = useCallback((id: InstrumentId, patch: Partial<TrackConfig>) => {
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      tracks: {
        ...prev.tracks,
        [id]: {
          ...prev.tracks[id],
          ...patch,
        },
      },
    }));
  }, []);

  const handleUpdateNoteSpeed = useCallback(
    (instrument: InstrumentId, midi: number, speed: number | null) => {
      setProject((prev) => {
        const track = prev.tracks[instrument];
        const trackSpeed = track.speedMultiplier ?? 1;
        const nextNoteSpeeds = { ...(track.noteSpeeds ?? {}) };
        if (speed === null || Math.abs(speed - trackSpeed) < 0.01) {
          delete nextNoteSpeeds[midi];
        } else {
          nextNoteSpeeds[midi] = Math.max(0.25, Math.min(2.5, Number(speed.toFixed(2))));
        }
        return {
          ...prev,
          updatedAt: Date.now(),
          tracks: {
            ...prev.tracks,
            [instrument]: {
              ...track,
              noteSpeeds: nextNoteSpeeds,
            },
          },
        };
      });
    },
    []
  );

  const handleUpdateMaster = useCallback((patch: Partial<MasterEffects>) => {
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      master: {
        ...prev.master,
        ...patch,
      },
    }));
  }, []);

  const handleAutoFillTrack = useCallback(
    (instrument: InstrumentId) => {
      setProject((prev) => {
        const style = instrument === 'lead' || instrument === 'piano' ? 'melodic' : 'groove';
        const generated = generateSmartTrackPattern(
          instrument,
          prev.scaleRoot,
          prev.scaleType,
          prev.chordProgressionId,
          style,
          prev.stepCount
        );
        return {
          ...prev,
          updatedAt: Date.now(),
          tracks: {
            ...prev.tracks,
            [instrument]: {
              ...prev.tracks[instrument],
              steps: generated.steps,
              stepReverbs: generated.stepReverbs,
            },
          },
        };
      });
      showNotice(`បានបំពេញចង្វាក់ភ្លេង ${INSTRUMENTS[instrument].nameKm} រួចរាល់`);
    },
    [showNotice]
  );

  const handleAutoArrangeAll = useCallback(() => {
    setProject((prev) => {
      const nextTracks = { ...prev.tracks };
      INSTRUMENT_ORDER.forEach((id) => {
        const style = id === 'lead' || id === 'piano' ? 'melodic' : 'groove';
        const generated = generateSmartTrackPattern(
          id,
          prev.scaleRoot,
          prev.scaleType,
          prev.chordProgressionId,
          style,
          prev.stepCount
        );
        nextTracks[id] = {
          ...nextTracks[id],
          steps: generated.steps,
          stepReverbs: generated.stepReverbs,
        };
      });
      return {
        ...prev,
        updatedAt: Date.now(),
        tracks: nextTracks,
      };
    });
    showNotice('បានបង្កើត Mix ភ្លេងថ្មីទាំង 7 ឧបករណ៍រួចរាល់');
  }, [showNotice]);

  const handleDuplicateFirstBars = useCallback(() => {
    setProject((prev) => {
      const sourceSpan = Math.min(32, prev.stepCount);
      const nextTracks = { ...prev.tracks };

      INSTRUMENT_ORDER.forEach((id) => {
        const track = prev.tracks[id];
        const nextSteps: Record<number, number[]> = {};
        const nextReverbs: Record<number, number> = {};
        const nextStepLengths: Record<string, number> = {};

        for (let s = 0; s < prev.stepCount; s++) {
          const srcStep = s % sourceSpan;
          const srcNotes = track.steps[srcStep];
          if (srcNotes?.length) {
            nextSteps[s] = [...srcNotes];
            srcNotes.forEach((m) => {
              const len = track.stepLengths?.[`${srcStep}:${m}`];
              if (len && len > 1) {
                nextStepLengths[`${s}:${m}`] = len;
              }
            });
          }
          if (track.stepReverbs?.[srcStep]) {
            nextReverbs[s] = track.stepReverbs[srcStep];
          }
        }

        nextTracks[id] = {
          ...track,
          steps: nextSteps,
          stepLengths: nextStepLengths,
          stepReverbs: nextReverbs,
        };
      });

      return {
        ...prev,
        updatedAt: Date.now(),
        tracks: nextTracks,
      };
    });
    showNotice('បានចម្លងចង្វាក់ 32 Step ដំបូងទៅគ្រប់ Step រួចរាល់');
  }, [showNotice]);

  const handleClearTrack = useCallback((instrument: InstrumentId) => {
    setProject((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      tracks: {
        ...prev.tracks,
        [instrument]: {
          ...prev.tracks[instrument],
          steps: {},
          stepLengths: {},
          stepReverbs: {},
        },
      },
    }));
  }, []);

  const handleTriggerLiveNotes = useCallback(
    (instrument: InstrumentId, notes: number[], layerInstruments: InstrumentId[] = []) => {
      const targets = [instrument, ...layerInstruments.filter((id) => id !== instrument)];
      targets.forEach((targetInst) => {
        studioAudio.playLiveNotes(targetInst, notes);
      });

      if (isRecording && isPlaying) {
        setProject((prev) => {
          const nextTracks = { ...prev.tracks };
          targets.forEach((targetInst) => {
            const track = prev.tracks[targetInst];
            const nextSteps = { ...track.steps };
            notes.forEach((midi) => {
              const recStep =
                track.noteSpeeds?.[midi] !== undefined
                  ? studioAudio.getLaneCurrentStep(targetInst, midi) % prev.stepCount
                  : studioAudio.getTrackCurrentStep(targetInst) % prev.stepCount;
              const existing = nextSteps[recStep] ?? [];
              if (!existing.includes(midi)) {
                nextSteps[recStep] = [...existing, midi].sort((a, b) => a - b);
              }
            });
            nextTracks[targetInst] = {
              ...track,
              steps: nextSteps,
            };
          });
          return {
            ...prev,
            updatedAt: Date.now(),
            tracks: nextTracks,
          };
        });
      }
    },
    [isRecording, isPlaying]
  );

  const handleLoadPreset = useCallback(
    (preset: GenrePreset) => {
      const nextProject: SongProject = {
        ...structuredClone(preset.project),
        id: `proj_${Date.now()}`,
        updatedAt: Date.now(),
      };
      setProject(nextProject);
      showNotice(`បានបើកគំរូ៖ ${preset.titleKm}`);
    },
    [showNotice]
  );

  const handleSaveCurrent = useCallback(() => {
    const copy: SongProject = {
      ...structuredClone(project),
      id: `saved_${Date.now()}`,
      updatedAt: Date.now(),
    };
    setSavedProjects((prev) => {
      const next = [copy, ...prev];
      try {
        localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    showNotice('បានរក្សាទុកបទភ្លេងទៅក្នុងបណ្ណាល័យ');
  }, [project, showNotice]);

  const handleDeleteSaved = useCallback((id: string) => {
    setSavedProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleResetTrackSpeeds = useCallback(() => {
    setProject((prev) => {
      const nextTracks = { ...prev.tracks };
      INSTRUMENT_ORDER.forEach((id) => {
        nextTracks[id] = {
          ...nextTracks[id],
          speedMultiplier: 1,
          noteSpeeds: {},
        };
      });
      return {
        ...prev,
        updatedAt: Date.now(),
        tracks: nextTracks,
      };
    });
    showNotice('បានកំណត់ល្បឿនណោតភ្លេងទាំង 7 ត្រឡប់ទៅ 1x ធម្មតា');
  }, [showNotice]);

  const handleResetMixer = useCallback(() => {
    const base = GENRE_PRESETS[0].project;
    setProject((prev) => {
      const nextTracks = { ...prev.tracks };
      INSTRUMENT_ORDER.forEach((id) => {
        nextTracks[id] = {
          ...nextTracks[id],
          volume: base.tracks[id].volume,
          pan: base.tracks[id].pan,
          reverbSend: base.tracks[id].reverbSend,
          delaySend: base.tracks[id].delaySend,
          speedMultiplier: 1,
          noteSpeeds: {},
          transpose: 0,
          muted: false,
          solo: false,
        };
      });
      return {
        ...prev,
        updatedAt: Date.now(),
        tracks: nextTracks,
        master: { ...base.master },
      };
    });
    showNotice('បានកំណត់តុ Mix ត្រឡប់ទៅស្តង់ដារដើម');
  }, [showNotice]);

  return (
    <div className="min-h-screen bg-[#0D0F14] text-[#F3F4F6] flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-white/[0.08] bg-[#11141C]/95 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('studio');
            }}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <span className="h-9 w-[54px] rounded-md overflow-hidden border border-amber-400/35 bg-[#000814] flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(245,158,11,0.18)]">
              <img
                src="/assets/aistudio/Khmer_Gold_Pleng_Studio_Emblem_754db9a9.png"
                alt="Pleng Studio Logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </span>
            <span>Pleng Studio</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => setActiveView('studio')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeView === 'studio'
                  ? 'text-amber-400 border-amber-400'
                  : 'border-transparent'
              }`}
            >
              រៀបចំចង្វាក់
            </button>
            <button
              type="button"
              onClick={() => setActiveView('live')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeView === 'live'
                  ? 'text-amber-400 border-amber-400'
                  : 'border-transparent'
              }`}
            >
              លេងឧបករណ៍ផ្ទាល់
            </button>
            <button
              type="button"
              onClick={() => setActiveView('mixer')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeView === 'mixer'
                  ? 'text-amber-400 border-amber-400'
                  : 'border-transparent'
              }`}
            >
              តុ Mix សំឡេង
            </button>
            <button
              type="button"
              onClick={() => setActiveView('dj')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
                activeView === 'dj'
                  ? 'text-amber-400 border-amber-400'
                  : 'border-transparent'
              }`}
            >
              ក្បាលចាក់ DJ
            </button>
            <button
              type="button"
              onClick={() => setIsLibraryOpen(true)}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent"
            >
              គំរូភ្លេង & បណ្ណាល័យ
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsExportOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0D0F14] font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>ទាញយកភ្លេង</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Canvas */}
      <main
        id="top"
        className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8 space-y-5"
      >
        <SponsorSpotlight />

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight text-balance">
              {project.title || 'បទភ្លេងថ្មីរបស់ខ្ញុំ'}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
              <span>ស្គរ · បាស់ · សាប់បាស់ · ហ្គីតា · ព្យាណូ · String & Pad · Lead</span>
              <span aria-hidden="true">/</span>
              <span className="font-mono-tabular">{project.stepCount} Steps</span>
              <span aria-hidden="true">/</span>
              <span className="font-mono-tabular">{project.bpm} BPM</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {statusNotice && (
              <span className="text-xs font-medium text-amber-300 mr-2">{statusNotice}</span>
            )}
            <button
              type="button"
              onClick={() => setIsLibraryOpen(true)}
              className="md:hidden min-h-[40px] px-3.5 py-2 rounded-lg bg-[#181C27] border border-white/[0.08] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
            >
              គំរូភ្លេង & បណ្ណាល័យ
            </button>
          </div>
        </div>

        {activeView !== 'dj' && (
          <VisualizerHeader
            isPlaying={isPlaying}
            isRecording={isRecording}
            currentStep={currentStep}
            stepCount={project.stepCount}
            bpm={project.bpm}
            scaleRoot={project.scaleRoot}
            scaleType={project.scaleType}
            chordProgressionId={project.chordProgressionId}
            onTogglePlay={handleTogglePlay}
            onToggleRecord={handleToggleRecord}
            onChangeBpm={(bpm) => setProject((p) => ({ ...p, bpm, updatedAt: Date.now() }))}
            onChangeScaleRoot={(scaleRoot) =>
              setProject((p) => ({ ...p, scaleRoot, updatedAt: Date.now() }))
            }
            onChangeScaleType={(scaleType: ScaleType) =>
              setProject((p) => ({ ...p, scaleType, updatedAt: Date.now() }))
            }
            onChangeChordProgression={(chordProgressionId) =>
              setProject((p) => ({ ...p, chordProgressionId, updatedAt: Date.now() }))
            }
            onAutoArrangeAll={handleAutoArrangeAll}
          />
        )}

        {activeView !== 'dj' && backingBeat && (
          <div className="bg-[#151821] border border-amber-500/35 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Music2 className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-medium text-white truncate">
                  ចង្វាក់ភ្លេង Upload កំពុងប្រើ: {backingBeat.name}
                </div>
                <div className="text-[11px] text-slate-400 font-mono-tabular">
                  {Math.floor(backingBeat.durationSec / 60)}:
                  {String(Math.floor(backingBeat.durationSec % 60)).padStart(2, '0')} · Mix ជាមួយឧបករណ៍ Studio
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <span>កម្រិត</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={backingVolume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setBackingVolume(v);
                    studioAudio.setBackingBeatVolume(v);
                  }}
                  className="studio-slider w-24"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  studioAudio.setBackingBeat(null);
                  setBackingBeat(null);
                  showNotice('បានដកចង្វាក់ភ្លេង Upload ចេញពី Studio');
                }}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#1D2230] hover:bg-rose-500/20 text-xs text-slate-300 hover:text-rose-300 flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>ដកចេញ</span>
              </button>
            </div>
          </div>
        )}

        {activeView === 'studio' && (
          <div className="space-y-5">
            <SequencerWorkspace
              project={project}
              activeInstrument={activeInstrument}
              currentStep={currentStep}
              trackSteps={trackSteps}
              laneSteps={laneSteps}
              isPlaying={isPlaying}
              onSelectInstrument={setActiveInstrument}
              onToggleStepNote={handleToggleStepNote}
              onToggleStepNotesGroup={handleToggleStepNotesGroup}
              onSetStepLength={handleSetStepLength}
              onToggleStepReverb={handleToggleStepReverb}
              onToggleBarChord={handleToggleBarChord}
              onUpdateTrack={handleUpdateTrack}
              onChangeNoteSpeed={handleUpdateNoteSpeed}
              onAutoFillTrack={handleAutoFillTrack}
              onClearTrack={handleClearTrack}
              onDuplicateFirstBars={handleDuplicateFirstBars}
              onResetTrackSpeeds={handleResetTrackSpeeds}
              onChangeStepCount={(count) =>
                setProject((p) => ({
                  ...p,
                  stepCount: Math.max(8, Math.min(500, count)),
                  updatedAt: Date.now(),
                }))
              }
              onAuditionNotes={(inst, notes, durationSec) =>
                studioAudio.playLiveNotes(inst, notes, 0.88, durationSec)
              }
            />

            <LivePlayDeck
              activeInstrument={activeInstrument}
              scaleRoot={project.scaleRoot}
              scaleType={project.scaleType}
              chordProgressionId={project.chordProgressionId}
              trackTranspose={project.tracks[activeInstrument]?.transpose ?? 0}
              bpm={project.bpm}
              trackSpeedMultiplier={project.tracks[activeInstrument]?.speedMultiplier ?? 1}
              trackNoteSpeeds={project.tracks[activeInstrument]?.noteSpeeds ?? {}}
              trackSteps={project.tracks[activeInstrument]?.steps ?? {}}
              isRecording={isRecording}
              onChangeNoteSpeed={handleUpdateNoteSpeed}
              onTriggerLiveNotes={handleTriggerLiveNotes}
            />
          </div>
        )}

        {activeView === 'live' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {INSTRUMENT_ORDER.map((id) => {
                const active = activeInstrument === id;
                const meta = INSTRUMENTS[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveInstrument(id)}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium transition-colors ${
                      active
                        ? 'bg-amber-500 text-[#0D0F14] border-amber-400 font-semibold'
                        : 'bg-[#151821] text-slate-200 border-white/[0.08] hover:bg-[#1C202D]'
                    }`}
                  >
                    {meta.nameKm} ({meta.nameEn})
                  </button>
                );
              })}
            </div>

            <LivePlayDeck
              activeInstrument={activeInstrument}
              scaleRoot={project.scaleRoot}
              scaleType={project.scaleType}
              chordProgressionId={project.chordProgressionId}
              trackTranspose={project.tracks[activeInstrument]?.transpose ?? 0}
              bpm={project.bpm}
              trackSpeedMultiplier={project.tracks[activeInstrument]?.speedMultiplier ?? 1}
              trackNoteSpeeds={project.tracks[activeInstrument]?.noteSpeeds ?? {}}
              trackSteps={project.tracks[activeInstrument]?.steps ?? {}}
              isRecording={isRecording}
              onChangeNoteSpeed={handleUpdateNoteSpeed}
              onTriggerLiveNotes={handleTriggerLiveNotes}
            />
          </div>
        )}

        {activeView === 'mixer' && (
          <MixerConsole
            project={project}
            onUpdateTrack={handleUpdateTrack}
            onUpdateMaster={handleUpdateMaster}
            onResetMixer={handleResetMixer}
          />
        )}

        {activeView === 'dj' && <DjDeckConsole studioProject={project} />}

        <footer className="pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>Pleng Studio · កម្មវិធីបង្កើត និង Mix ភ្លេង</span>
          <span className="font-semibold text-amber-300 tracking-wide">
            SPONSORED BY HOUT DARA
          </span>
        </footer>
      </main>

      <nav
        aria-label="Mobile workspace navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#11141C]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 h-14"
      >
        <button
          type="button"
          onClick={() => setActiveView('studio')}
          className={`flex items-center justify-center text-[11px] font-medium transition-colors ${
            activeView === 'studio' ? 'text-amber-400 font-semibold' : 'text-slate-400'
          }`}
        >
          ចង្វាក់
        </button>
        <button
          type="button"
          onClick={() => setActiveView('live')}
          className={`flex items-center justify-center text-[11px] font-medium transition-colors ${
            activeView === 'live' ? 'text-amber-400 font-semibold' : 'text-slate-400'
          }`}
        >
          លេងផ្ទាល់
        </button>
        <button
          type="button"
          onClick={() => setActiveView('mixer')}
          className={`flex items-center justify-center text-[11px] font-medium transition-colors ${
            activeView === 'mixer' ? 'text-amber-400 font-semibold' : 'text-slate-400'
          }`}
        >
          តុ Mix
        </button>
        <button
          type="button"
          onClick={() => setActiveView('dj')}
          className={`flex items-center justify-center text-[11px] font-medium transition-colors ${
            activeView === 'dj' ? 'text-amber-400 font-semibold' : 'text-slate-400'
          }`}
        >
          ក្បាល DJ
        </button>
        <button
          type="button"
          onClick={() => setIsExportOpen(true)}
          className="flex items-center justify-center text-[11px] font-semibold text-amber-400"
        >
          ទាញយក
        </button>
      </nav>

      <ExportModal
        isOpen={isExportOpen}
        project={project}
        currentStep={currentStep}
        backingBeatName={backingBeat?.name ?? null}
        onUpdateTitle={(title) => setProject((p) => ({ ...p, title, updatedAt: Date.now() }))}
        onSyncPlayState={setIsPlaying}
        onClose={() => setIsExportOpen(false)}
      />

      <LibraryModal
        isOpen={isLibraryOpen}
        currentProject={project}
        savedProjects={savedProjects}
        activeBackingId={backingBeat?.id ?? null}
        onLoadPreset={handleLoadPreset}
        onSaveCurrent={handleSaveCurrent}
        onLoadSaved={(proj) => {
          setProject(hydrateProject(proj));
          showNotice(`បានបើកបទ៖ ${proj.title}`);
        }}
        onImportProject={(proj) => {
          setSavedProjects((prev) => {
            const next = [proj, ...prev];
            try {
              localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
            } catch {
              // Ignore
            }
            return next;
          });
          setProject(proj);
          showNotice(`បានបញ្ចូលគម្រោង៖ ${proj.title}`);
        }}
        onDeleteSaved={handleDeleteSaved}
        onUseBackingBeat={(record: UploadedBeatRecord, buffer: AudioBuffer) => {
          studioAudio.setBackingBeat(buffer, backingVolume);
          setBackingBeat({
            id: record.id,
            name: record.name,
            durationSec: record.durationSec,
          });
          setActiveView('studio');
          showNotice(`បានផ្ទុកចង្វាក់ភ្លេង៖ ${record.name}`);
        }}
        onSendToDjDeck={(deckId: DeckId, title: string, buffer: AudioBuffer) => {
          djEngine.loadBufferToDeck(deckId, buffer, title, 110);
          setActiveView('dj');
          showNotice(`បានផ្ទុក "${title}" ទៅ Deck ${deckId}`);
        }}
        onClose={() => setIsLibraryOpen(false)}
      />
    </div>
  );
}

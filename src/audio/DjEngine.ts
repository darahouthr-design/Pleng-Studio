import { SongProject } from '../types/music';
import { studioAudio } from './AudioEngine';

export type DeckId = 'A' | 'B';

export interface DeckEqState {
  low: number; // -24 to +12 dB
  mid: number; // -24 to +12 dB
  high: number; // -24 to +12 dB
  filter: number; // -1 (LPF) to +1 (HPF), 0 = bypass
  gain: number; // 0 to 1.2
}

export interface DeckState {
  id: DeckId;
  title: string;
  buffer: AudioBuffer | null;
  waveformPeaks: number[];
  duration: number;
  position: number;
  isPlaying: boolean;
  playbackRate: number; // 0.84 to 1.16
  baseBpm: number;
  eq: DeckEqState;
  hotCues: Array<number | null>; // 4 hot cue timestamps in seconds
  loopEnabled: boolean;
  loopStart: number;
  loopBeats: 4 | 8;
}

interface DeckAudioNodes {
  source: AudioBufferSourceNode | null;
  trimGain: GainNode;
  lowFilter: BiquadFilterNode;
  midFilter: BiquadFilterNode;
  highFilter: BiquadFilterNode;
  sweepFilter: BiquadFilterNode;
  crossfadeGain: GainNode;
}

function extractWaveformPeaks(buffer: AudioBuffer, bars = 96): number[] {
  const data = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(data.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    const end = Math.min(data.length, start + blockSize);
    let max = 0;
    for (let j = start; j < end; j += Math.max(1, Math.floor(blockSize / 24))) {
      const v = Math.abs(data[j]);
      if (v > max) max = v;
    }
    peaks.push(Math.max(0.06, Math.min(1, max)));
  }
  return peaks;
}

export function createInitialDeckState(id: DeckId): DeckState {
  return {
    id,
    title: id === 'A' ? 'មិនទាន់មានបទនៅ Deck A' : 'មិនទាន់មានបទនៅ Deck B',
    buffer: null,
    waveformPeaks: Array.from({ length: 96 }, () => 0.12),
    duration: 0,
    position: 0,
    isPlaying: false,
    playbackRate: 1,
    baseBpm: 108,
    eq: {
      low: 0,
      mid: 0,
      high: 0,
      filter: 0,
      gain: 0.9,
    },
    hotCues: [null, null, null, null],
    loopEnabled: false,
    loopStart: 0,
    loopBeats: 4,
  };
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: BlobPart[] = [];

  private decks: Record<DeckId, DeckState> = {
    A: createInitialDeckState('A'),
    B: createInitialDeckState('B'),
  };

  private nodes: Record<DeckId, DeckAudioNodes | null> = {
    A: null,
    B: null,
  };

  private crossfader = 0; // -1 = full A, 0 = center, +1 = full B
  private masterVolume = 0.9;

  private lastTickTime = 0;
  private rafId: number | null = null;
  private onUpdateCallback: (() => void) | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildGraph(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.16;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.masterVolume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.78;

    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    if (typeof ctx.createMediaStreamDestination === 'function') {
      this.streamDest = ctx.createMediaStreamDestination();
      masterGain.connect(this.streamDest);
    }

    this.compressor = compressor;
    this.masterGain = masterGain;
    this.analyser = analyser;

    (['A', 'B'] as DeckId[]).forEach((id) => {
      const trimGain = ctx.createGain();
      trimGain.gain.value = this.decks[id].eq.gain;

      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'lowshelf';
      lowFilter.frequency.value = 240;

      const midFilter = ctx.createBiquadFilter();
      midFilter.type = 'peaking';
      midFilter.frequency.value = 1050;
      midFilter.Q.value = 0.85;

      const highFilter = ctx.createBiquadFilter();
      highFilter.type = 'highshelf';
      highFilter.frequency.value = 4400;

      const sweepFilter = ctx.createBiquadFilter();
      sweepFilter.type = 'allpass';
      sweepFilter.frequency.value = 1000;

      const crossfadeGain = ctx.createGain();

      trimGain.connect(lowFilter);
      lowFilter.connect(midFilter);
      midFilter.connect(highFilter);
      highFilter.connect(sweepFilter);
      sweepFilter.connect(crossfadeGain);
      crossfadeGain.connect(compressor);

      this.nodes[id] = {
        source: null,
        trimGain,
        lowFilter,
        midFilter,
        highFilter,
        sweepFilter,
        crossfadeGain,
      };
    });

    this.applyCrossfader();
  }

  public setOnUpdate(cb: (() => void) | null): void {
    this.onUpdateCallback = cb;
  }

  private startTicker(): void {
    if (this.rafId !== null) return;
    this.lastTickTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - this.lastTickTime) / 1000;
      this.lastTickTime = now;
      let anyPlaying = false;

      (['A', 'B'] as DeckId[]).forEach((id) => {
        const deck = this.decks[id];
        if (!deck.isPlaying || !deck.buffer) return;
        anyPlaying = true;

        let nextPos = deck.position + dt * deck.playbackRate;
        if (deck.loopEnabled) {
          const beatSec = 60 / (deck.baseBpm * deck.playbackRate);
          const loopLen = Math.max(0.5, beatSec * deck.loopBeats);
          const loopEnd = Math.min(deck.duration, deck.loopStart + loopLen);
          if (nextPos >= loopEnd) {
            nextPos = deck.loopStart;
            this.restartSourceAt(id, nextPos);
          }
        } else if (nextPos >= deck.duration) {
          // Loop full track cleanly or stop at end
          nextPos = 0;
          this.restartSourceAt(id, 0);
        }
        deck.position = nextPos;
      });

      this.onUpdateCallback?.();

      if (anyPlaying) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public getDeck(id: DeckId): DeckState {
    return this.decks[id];
  }

  public getCrossfader(): number {
    return this.crossfader;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public async loadFileToDeck(id: DeckId, file: File): Promise<void> {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.loadBufferToDeck(id, decoded, file.name.replace(/\.[^/.]+$/, ''), 110);
  }

  public async loadStudioProjectToDeck(
    id: DeckId,
    project: SongProject,
    loops = 2
  ): Promise<void> {
    const ctx = this.ensureContext();
    const { blob } = await studioAudio.renderProjectToWav(project, loops);
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.loadBufferToDeck(id, decoded, project.title || 'Studio Mix', project.bpm);
  }

  public loadBufferToDeck(
    id: DeckId,
    buffer: AudioBuffer,
    title: string,
    baseBpm: number
  ): void {
    this.pauseDeck(id);
    const prev = this.decks[id];
    this.decks[id] = {
      ...prev,
      title,
      buffer,
      waveformPeaks: extractWaveformPeaks(buffer, 96),
      duration: buffer.duration,
      position: 0,
      isPlaying: false,
      baseBpm,
      hotCues: [
        0,
        buffer.duration > 6 ? buffer.duration * 0.25 : null,
        buffer.duration > 12 ? buffer.duration * 0.5 : null,
        buffer.duration > 18 ? buffer.duration * 0.75 : null,
      ],
      loopEnabled: false,
      loopStart: 0,
    };
    this.onUpdateCallback?.();
  }

  private restartSourceAt(id: DeckId, offsetSec: number): void {
    const ctx = this.ensureContext();
    const deck = this.decks[id];
    const node = this.nodes[id];
    if (!deck.buffer || !node) return;

    if (node.source) {
      try {
        node.source.stop();
        node.source.disconnect();
      } catch {
        // Ignore already stopped
      }
      node.source = null;
    }

    const src = ctx.createBufferSource();
    src.buffer = deck.buffer;
    src.playbackRate.setValueAtTime(deck.playbackRate, ctx.currentTime);
    src.connect(node.trimGain);
    src.start(0, Math.max(0, Math.min(deck.duration - 0.02, offsetSec)));
    node.source = src;
  }

  public playDeck(id: DeckId): void {
    this.ensureContext();
    const deck = this.decks[id];
    if (!deck.buffer || deck.isPlaying) return;

    deck.isPlaying = true;
    this.restartSourceAt(id, deck.position);
    this.startTicker();
    this.onUpdateCallback?.();
  }

  public pauseDeck(id: DeckId): void {
    const deck = this.decks[id];
    const node = this.nodes[id];
    if (node?.source) {
      try {
        node.source.stop();
        node.source.disconnect();
      } catch {
        // Ignore
      }
      node.source = null;
    }
    deck.isPlaying = false;
    this.onUpdateCallback?.();
  }

  public togglePlayDeck(id: DeckId): void {
    if (this.decks[id].isPlaying) {
      this.pauseDeck(id);
    } else {
      this.playDeck(id);
    }
  }

  public seekDeck(id: DeckId, positionSec: number): void {
    const deck = this.decks[id];
    if (!deck.buffer) return;
    deck.position = Math.max(0, Math.min(deck.duration - 0.02, positionSec));
    if (deck.isPlaying) {
      this.restartSourceAt(id, deck.position);
    }
    this.onUpdateCallback?.();
  }

  // Scratch / Jog Wheel nudge in seconds
  public scrubDeck(id: DeckId, deltaSeconds: number): void {
    const deck = this.decks[id];
    if (!deck.buffer) return;
    const nextPos = Math.max(0, Math.min(deck.duration - 0.05, deck.position + deltaSeconds));
    deck.position = nextPos;
    if (deck.isPlaying) {
      this.restartSourceAt(id, nextPos);
    }
    this.onUpdateCallback?.();
  }

  public setPlaybackRate(id: DeckId, rate: number): void {
    const clamped = Math.max(0.84, Math.min(1.16, rate));
    this.decks[id].playbackRate = clamped;
    const node = this.nodes[id];
    if (this.ctx && node?.source) {
      node.source.playbackRate.setTargetAtTime(clamped, this.ctx.currentTime, 0.02);
    }
    this.onUpdateCallback?.();
  }

  public syncDeckToOther(targetId: DeckId): void {
    const otherId: DeckId = targetId === 'A' ? 'B' : 'A';
    const target = this.decks[targetId];
    const other = this.decks[otherId];
    if (!target.buffer || !other.buffer) return;

    const otherEffectiveBpm = other.baseBpm * other.playbackRate;
    const neededRate = otherEffectiveBpm / target.baseBpm;
    this.setPlaybackRate(targetId, neededRate);
  }

  public setEq(id: DeckId, patch: Partial<DeckEqState>): void {
    const deck = this.decks[id];
    deck.eq = { ...deck.eq, ...patch };
    const node = this.nodes[id];
    if (this.ctx && node) {
      const now = this.ctx.currentTime;
      node.lowFilter.gain.setTargetAtTime(deck.eq.low, now, 0.02);
      node.midFilter.gain.setTargetAtTime(deck.eq.mid, now, 0.02);
      node.highFilter.gain.setTargetAtTime(deck.eq.high, now, 0.02);
      node.trimGain.gain.setTargetAtTime(deck.eq.gain, now, 0.02);

      // DJ Filter Sweep: -1..0 = Lowpass, 0 = Allpass bypass, 0..+1 = Highpass
      const f = deck.eq.filter;
      if (Math.abs(f) < 0.04) {
        node.sweepFilter.type = 'allpass';
        node.sweepFilter.Q.setValueAtTime(0.7, now);
      } else if (f < 0) {
        node.sweepFilter.type = 'lowpass';
        const cutoff = 18000 * Math.pow(0.015, Math.abs(f));
        node.sweepFilter.frequency.setTargetAtTime(Math.max(180, cutoff), now, 0.02);
        node.sweepFilter.Q.setTargetAtTime(2.6, now, 0.02);
      } else {
        node.sweepFilter.type = 'highpass';
        const cutoff = 30 * Math.pow(140, f);
        node.sweepFilter.frequency.setTargetAtTime(Math.min(4800, cutoff), now, 0.02);
        node.sweepFilter.Q.setTargetAtTime(2.6, now, 0.02);
      }
    }
    this.onUpdateCallback?.();
  }

  public setCrossfader(val: number): void {
    this.crossfader = Math.max(-1, Math.min(1, val));
    this.applyCrossfader();
    this.onUpdateCallback?.();
  }

  private applyCrossfader(): void {
    if (!this.ctx || !this.nodes.A || !this.nodes.B) return;
    // Equal-power DJ crossfade curve
    const x = (this.crossfader + 1) / 2; // 0 (A) to 1 (B)
    const gainA = Math.cos(x * 0.5 * Math.PI);
    const gainB = Math.cos((1 - x) * 0.5 * Math.PI);
    const now = this.ctx.currentTime;
    this.nodes.A.crossfadeGain.gain.setTargetAtTime(gainA, now, 0.015);
    this.nodes.B.crossfadeGain.gain.setTargetAtTime(gainB, now, 0.015);
  }

  public setMasterVolume(val: number): void {
    this.masterVolume = Math.max(0, Math.min(1.1, val));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02);
    }
    this.onUpdateCallback?.();
  }

  public triggerHotCue(id: DeckId, cueIndex: number): void {
    const deck = this.decks[id];
    if (!deck.buffer) return;
    const saved = deck.hotCues[cueIndex];
    if (saved === null) {
      deck.hotCues[cueIndex] = deck.position;
      this.onUpdateCallback?.();
    } else {
      this.seekDeck(id, saved);
      if (!deck.isPlaying) {
        this.playDeck(id);
      }
    }
  }

  public clearHotCue(id: DeckId, cueIndex: number): void {
    this.decks[id].hotCues[cueIndex] = null;
    this.onUpdateCallback?.();
  }

  public toggleLoop(id: DeckId, beats: 4 | 8): void {
    const deck = this.decks[id];
    if (!deck.buffer) return;
    if (deck.loopEnabled && deck.loopBeats === beats) {
      deck.loopEnabled = false;
    } else {
      deck.loopEnabled = true;
      deck.loopBeats = beats;
      deck.loopStart = deck.position;
    }
    this.onUpdateCallback?.();
  }

  // Built-in DJ Sound FX Pads routed into DJ Master Bus (so they record cleanly too!)
  public triggerDjFx(fx: 'horn' | 'riser' | 'drop' | 'scratch'): void {
    const ctx = this.ensureContext();
    if (!this.compressor) return;
    const now = ctx.currentTime;

    if (fx === 'horn') {
      // Classic Club Horn Chord
      [392, 493.88, 587.33].forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 0.985, now + 0.55);
        filter.type = 'lowpass';
        filter.frequency.value = 2600;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.22, now + 0.02);
        g.gain.setValueAtTime(0.2, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.compressor!);
        osc.start(now);
        osc.stop(now + 0.65);
      });
      return;
    }

    if (fx === 'riser') {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(1280, now + 1.4);
      filter.type = 'bandpass';
      filter.Q.value = 3;
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(3600, now + 1.4);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 1.25);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 1.55);
      return;
    }

    if (fx === 'drop') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.75);
      g.gain.setValueAtTime(0.75, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(now);
      osc.stop(now + 0.95);
      return;
    }

    // Vinyl Scratch Chirp
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(680, now + 0.08);
    osc.frequency.linearRampToValueAtTime(140, now + 0.18);
    osc.frequency.linearRampToValueAtTime(520, now + 0.27);
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 2.2;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.35, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public getAnalyserData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  // Unlimited-duration DJ Mix session recorder
  public startLiveRecording(): boolean {
    this.ensureContext();
    if (!this.streamDest || typeof MediaRecorder === 'undefined') return false;

    const mime =
      [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

    this.recordedChunks = [];
    this.mediaRecorder = mime
      ? new MediaRecorder(this.streamDest.stream, { mimeType: mime, audioBitsPerSecond: 192000 })
      : new MediaRecorder(this.streamDest.stream);

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.recordedChunks.push(ev.data);
    };
    this.mediaRecorder.start(500);
    return true;
  }

  public stopLiveRecording(): Promise<{ blob: Blob; extension: string }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('No active DJ recording'));
        return;
      }
      const rec = this.mediaRecorder;
      const mimeType = rec.mimeType || 'audio/webm';
      const extension = mimeType.includes('mp4')
        ? 'm4a'
        : mimeType.includes('ogg')
        ? 'ogg'
        : 'webm';

      rec.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve({ blob, extension });
      };

      if (rec.state !== 'inactive') {
        rec.stop();
      } else {
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve({ blob, extension });
      }
    });
  }
}

export const djEngine = new DjAudioEngine();

import { InstrumentId, SongProject } from '../types/music';
import { createReverbImpulse, triggerInstrumentVoice } from './synthVoices';
import { INSTRUMENT_ORDER } from './theory';

interface TrackGraphNodes {
  input: GainNode;
  dryGain: GainNode;
  reverbSend: GainNode;
  delaySend: GainNode;
  panner: StereoPannerNode;
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(buffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      let sample = channels[ch][i];
      sample = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private warmthFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private convolverNode: ConvolverNode | null = null;
  private reverbReturn: GainNode | null = null;
  private delayReturn: GainNode | null = null;
  private trackNodes: Partial<Record<InstrumentId, TrackGraphNodes>> = {};

  // Unlimited duration live audio stream capture
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: BlobPart[] = [];

  private project: SongProject | null = null;
  private isPlaying = false;
  private currentStep = 0;
  private nextNoteTime = 0;
  private schedulerTimer: number | null = null;

  private nextTrackTime: Record<InstrumentId, number> = {
    drums: 0,
    bass: 0,
    subbass: 0,
    guitar: 0,
    piano: 0,
    strings: 0,
    lead: 0,
  };
  private trackStepIndex: Record<InstrumentId, number> = {
    drums: 0,
    bass: 0,
    subbass: 0,
    guitar: 0,
    piano: 0,
    strings: 0,
    lead: 0,
  };
  private liveTrackSteps: Record<InstrumentId, number> = {
    drums: 0,
    bass: 0,
    subbass: 0,
    guitar: 0,
    piano: 0,
    strings: 0,
    lead: 0,
  };

  // Optional Uploaded Backing Beat Track
  private backingBuffer: AudioBuffer | null = null;
  private backingSource: AudioBufferSourceNode | null = null;
  private backingGainNode: GainNode | null = null;
  private backingVolume = 0.78;

  private onStepCallback: ((step: number) => void) | null = null;
  private onTrackStepsCallback: ((steps: Record<InstrumentId, number>) => void) | null = null;
  private onLaneStepsCallback: ((steps: Record<string, number>) => void) | null = null;
  private laneSchedulers = new Map<string, { nextTime: number; stepIndex: number }>();
  private liveLaneSteps: Record<string, number> = {};
  private trackActivity: Record<InstrumentId, number> = {
    drums: 0,
    bass: 0,
    subbass: 0,
    guitar: 0,
    piano: 0,
    strings: 0,
    lead: 0,
  };

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildMasterGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildMasterGraph(ctx: AudioContext): void {
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.85;

    const warmthFilter = ctx.createBiquadFilter();
    warmthFilter.type = 'lowshelf';
    warmthFilter.frequency.value = 180;
    warmthFilter.gain.value = 1.5;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -12;
    compressor.knee.value = 14;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;

    // Master Reverb Bus
    const convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, 2.2, 2.3);
    const reverbHP = ctx.createBiquadFilter();
    reverbHP.type = 'highpass';
    reverbHP.frequency.value = 250;
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.35;

    convolver.connect(reverbHP);
    reverbHP.connect(reverbReturn);
    reverbReturn.connect(warmthFilter);

    // Master Stereo Delay Bus
    const delayNode = ctx.createDelay(1.0);
    delayNode.delayTime.value = 0.36;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.34;
    const delayLP = ctx.createBiquadFilter();
    delayLP.type = 'lowpass';
    delayLP.frequency.value = 2400;
    const delayReturn = ctx.createGain();
    delayReturn.gain.value = 0.25;

    delayNode.connect(delayLP);
    delayLP.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayLP.connect(delayReturn);
    delayReturn.connect(warmthFilter);

    // Final output chain
    warmthFilter.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    // Stream capture destination for unlimited-length live audio recording
    if (typeof ctx.createMediaStreamDestination === 'function') {
      this.streamDest = ctx.createMediaStreamDestination();
      masterGain.connect(this.streamDest);
    }

    this.masterGain = masterGain;
    this.warmthFilter = warmthFilter;
    this.compressor = compressor;
    this.analyser = analyser;
    this.convolverNode = convolver;
    this.reverbReturn = reverbReturn;
    this.delayReturn = delayReturn;

    const backingGain = ctx.createGain();
    backingGain.gain.value = this.backingVolume;
    backingGain.connect(warmthFilter);
    this.backingGainNode = backingGain;

    // Per-track channel strips
    INSTRUMENT_ORDER.forEach((id) => {
      const input = ctx.createGain();
      const dryGain = ctx.createGain();
      const reverbSend = ctx.createGain();
      const delaySend = ctx.createGain();
      const panner = ctx.createStereoPanner();

      input.connect(panner);
      panner.connect(dryGain);
      dryGain.connect(warmthFilter);

      panner.connect(reverbSend);
      reverbSend.connect(convolver);

      panner.connect(delaySend);
      delaySend.connect(delayNode);

      this.trackNodes[id] = { input, dryGain, reverbSend, delaySend, panner };
    });

    if (this.project) {
      this.syncGraphParams(this.project);
    }
  }

  public setProject(project: SongProject): void {
    this.project = project;
    if (this.ctx) {
      this.syncGraphParams(project);
    }
  }

  private syncGraphParams(project: SongProject): void {
    if (
      !this.ctx ||
      !this.masterGain ||
      !this.warmthFilter ||
      !this.compressor ||
      !this.reverbReturn ||
      !this.delayReturn
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(project.master.masterVolume, now, 0.02);
    this.reverbReturn.gain.setTargetAtTime(project.master.reverbMix * 0.85, now, 0.02);
    this.delayReturn.gain.setTargetAtTime(project.master.delayMix * 0.55, now, 0.02);
    this.warmthFilter.gain.setTargetAtTime((project.master.warmth - 0.3) * 6, now, 0.03);
    this.compressor.threshold.setTargetAtTime(-8 - project.master.punch * 14, now, 0.03);

    const anySolo = INSTRUMENT_ORDER.some((id) => project.tracks[id]?.solo);

    INSTRUMENT_ORDER.forEach((id) => {
      const track = project.tracks[id];
      const nodes = this.trackNodes[id];
      if (!nodes || !track) return;

      const audible = !track.muted && (!anySolo || track.solo);
      const gainVal = audible ? track.volume : 0;
      nodes.input.gain.setTargetAtTime(gainVal, now, 0.015);
      nodes.panner.pan.setTargetAtTime(track.pan, now, 0.015);
      nodes.reverbSend.gain.setTargetAtTime(track.reverbSend, now, 0.02);
      nodes.delaySend.gain.setTargetAtTime(track.delaySend, now, 0.02);
    });
  }

  public setStepListener(cb: ((step: number) => void) | null): void {
    this.onStepCallback = cb;
  }

  public setTrackStepsListener(
    cb: ((steps: Record<InstrumentId, number>) => void) | null
  ): void {
    this.onTrackStepsCallback = cb;
  }

  public setLaneStepsListener(
    cb: ((steps: Record<string, number>) => void) | null
  ): void {
    this.onLaneStepsCallback = cb;
  }

  public getTrackCurrentStep(id: InstrumentId): number {
    return this.liveTrackSteps[id] ?? this.currentStep;
  }

  public getLaneCurrentStep(id: InstrumentId, midi: number): number {
    return this.liveLaneSteps[`${id}:${midi}`] ?? this.getTrackCurrentStep(id);
  }

  public async decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const arr = await blob.arrayBuffer();
    return await ctx.decodeAudioData(arr);
  }

  public setBackingBeat(buffer: AudioBuffer | null, volume?: number): void {
    this.stopBackingSource();
    this.backingBuffer = buffer;
    if (typeof volume === 'number') {
      this.setBackingBeatVolume(volume);
    }
    if (buffer && this.isPlaying && this.ctx) {
      this.startBackingSource(this.ctx.currentTime + 0.02);
    }
  }

  public setBackingBeatVolume(vol: number): void {
    this.backingVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.backingGainNode) {
      this.backingGainNode.gain.setTargetAtTime(this.backingVolume, this.ctx.currentTime, 0.02);
    }
  }

  public getBackingBeatVolume(): number {
    return this.backingVolume;
  }

  private startBackingSource(startTime: number): void {
    this.stopBackingSource();
    if (!this.ctx || !this.backingBuffer || !this.backingGainNode) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.backingBuffer;
    src.loop = true;
    src.connect(this.backingGainNode);
    src.start(startTime);
    this.backingSource = src;
  }

  private stopBackingSource(): void {
    if (this.backingSource) {
      try {
        this.backingSource.stop();
        this.backingSource.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.backingSource = null;
    }
  }

  public start(startFromStep = 0): void {
    const ctx = this.ensureContext();
    if (this.isPlaying) return;

    this.isPlaying = true;
    const total = this.project?.stepCount ?? 32;
    const initialStep = Math.max(0, startFromStep % total);
    this.currentStep = initialStep;
    this.nextNoteTime = ctx.currentTime + 0.04;

    this.laneSchedulers.clear();
    this.liveLaneSteps = {};

    INSTRUMENT_ORDER.forEach((id) => {
      this.nextTrackTime[id] = this.nextNoteTime;
      this.trackStepIndex[id] = initialStep;
      this.liveTrackSteps[id] = initialStep;
    });

    if (this.backingBuffer) {
      this.startBackingSource(this.nextNoteTime);
    }

    this.schedulerTimer = window.setInterval(() => {
      this.scheduleAhead();
    }, 25);
  }

  public stop(): void {
    this.isPlaying = false;
    this.stopBackingSource();
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.currentStep = 0;
    this.laneSchedulers.clear();
    this.liveLaneSteps = {};
    INSTRUMENT_ORDER.forEach((id) => {
      this.trackStepIndex[id] = 0;
      this.liveTrackSteps[id] = 0;
    });
    if (this.onStepCallback) {
      this.onStepCallback(0);
    }
    if (this.onTrackStepsCallback) {
      this.onTrackStepsCallback({ ...this.liveTrackSteps });
    }
    if (this.onLaneStepsCallback) {
      this.onLaneStepsCallback({});
    }
  }

  public getCurrentStep(): number {
    return this.currentStep;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  // Unlimited-length real-time audio recording (MediaRecorder on live Master output)
  public async startLiveAudioCapture(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore resume failure
      }
    }
    if (!this.streamDest || typeof MediaRecorder === 'undefined') {
      return false;
    }

    const mimeCandidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

    this.recordedChunks = [];
    this.mediaRecorder = mimeType
      ? new MediaRecorder(this.streamDest.stream, { mimeType, audioBitsPerSecond: 192000 })
      : new MediaRecorder(this.streamDest.stream);

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.recordedChunks.push(ev.data);
      }
    };

    this.mediaRecorder.start(250);
    return true;
  }

  public stopLiveAudioCapture(): Promise<{ blob: Blob; extension: string }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        reject(new Error('No active live audio recording.'));
        return;
      }

      const recorder = this.mediaRecorder;
      const mimeType = recorder.mimeType || 'audio/webm';
      const extension = mimeType.includes('mp4')
        ? 'm4a'
        : mimeType.includes('ogg')
        ? 'ogg'
        : 'webm';

      recorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve({ blob, extension });
      };

      recorder.onerror = () => {
        this.mediaRecorder = null;
        reject(new Error('Audio capture failed.'));
      };

      if (recorder.state !== 'inactive') {
        if (recorder.state === 'recording' && typeof recorder.requestData === 'function') {
          try {
            recorder.requestData();
          } catch {
            // Ignore browsers that throw on final requestData
          }
        }
        recorder.stop();
      } else {
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        this.recordedChunks = [];
        this.mediaRecorder = null;
        resolve({ blob, extension });
      }
    });
  }

  private scheduleAhead(): void {
    if (!this.ctx || !this.project || !this.isPlaying) return;

    const scheduleAheadTime = 0.12;
    const baseStepDur = 60 / this.project.bpm / 4;
    const totalSteps = Math.max(1, this.project.stepCount);

    // Master playhead clock (1x)
    if (this.nextNoteTime < this.ctx.currentTime - 0.15) {
      this.nextNoteTime = this.ctx.currentTime;
    }
    while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadTime) {
      const stepSnap = this.currentStep % totalSteps;
      const delayMs = Math.max(0, (this.nextNoteTime - this.ctx.currentTime) * 1000);
      window.setTimeout(() => {
        if (this.isPlaying && this.onStepCallback) {
          this.onStepCallback(stepSnap);
        }
      }, delayMs);

      this.nextNoteTime += baseStepDur;
      this.currentStep = (this.currentStep + 1) % totalSteps;
    }

    // Independent per-instrument & per-lane schedulers
    const anySolo = INSTRUMENT_ORDER.some((id) => this.project!.tracks[id]?.solo);
    const activeCustomLaneKeys = new Set<string>();

    INSTRUMENT_ORDER.forEach((id) => {
      const track = this.project!.tracks[id];
      if (!track) return;
      const customNoteSpeeds = track.noteSpeeds ?? {};
      const speed = Math.max(0.25, Math.min(4, track.speedMultiplier ?? 1));
      const trackStepDur = baseStepDur / speed;

      if (this.nextTrackTime[id] < this.ctx!.currentTime - 0.15) {
        this.nextTrackTime[id] = this.ctx!.currentTime;
      }

      const laneSeedTime = this.nextTrackTime[id];
      const laneSeedStep = this.trackStepIndex[id] % totalSteps;

      while (this.nextTrackTime[id] < this.ctx!.currentTime + scheduleAheadTime) {
        const trackStepSnap = this.trackStepIndex[id] % totalSteps;
        const scheduleAt = this.nextTrackTime[id];

        this.scheduleSingleTrackStep(id, trackStepSnap, scheduleAt, trackStepDur, anySolo, customNoteSpeeds);

        const delayMs = Math.max(0, (scheduleAt - this.ctx!.currentTime) * 1000);
        window.setTimeout(() => {
          if (this.isPlaying) {
            this.liveTrackSteps[id] = trackStepSnap;
            if (this.onTrackStepsCallback) {
              this.onTrackStepsCallback({ ...this.liveTrackSteps });
            }
          }
        }, delayMs);

        this.nextTrackTime[id] += trackStepDur;
        this.trackStepIndex[id] = (this.trackStepIndex[id] + 1) % totalSteps;
      }

      // Independent per-lane / per-MIDI-note speed schedulers
      Object.entries(customNoteSpeeds).forEach(([midiKey, rawLaneSpeed]) => {
        const midi = Number(midiKey);
        if (!Number.isFinite(midi) || typeof rawLaneSpeed !== 'number') return;
        const laneSpeed = Math.max(0.25, Math.min(4, rawLaneSpeed));
        const laneKey = `${id}:${midi}`;
        activeCustomLaneKeys.add(laneKey);

        let state = this.laneSchedulers.get(laneKey);
        if (!state) {
          state = {
            nextTime: laneSeedTime,
            stepIndex: laneSeedStep,
          };
          this.laneSchedulers.set(laneKey, state);
        }
        if (state.nextTime < this.ctx!.currentTime - 0.15) {
          state.nextTime = this.ctx!.currentTime;
        }

        const laneStepDur = baseStepDur / laneSpeed;
        while (state.nextTime < this.ctx!.currentTime + scheduleAheadTime) {
          const laneStepSnap = state.stepIndex % totalSteps;
          const scheduleAt = state.nextTime;

          this.scheduleSingleLaneNote(id, midi, laneStepSnap, scheduleAt, laneStepDur, anySolo);

          const delayMs = Math.max(0, (scheduleAt - this.ctx!.currentTime) * 1000);
          window.setTimeout(() => {
            if (this.isPlaying) {
              this.liveLaneSteps[laneKey] = laneStepSnap;
              if (this.onLaneStepsCallback) {
                this.onLaneStepsCallback({ ...this.liveLaneSteps });
              }
            }
          }, delayMs);

          state.nextTime += laneStepDur;
          state.stepIndex = (state.stepIndex + 1) % totalSteps;
        }
      });
    });

    // Clean up removed custom lane schedulers
    Array.from(this.laneSchedulers.keys()).forEach((k) => {
      if (!activeCustomLaneKeys.has(k)) {
        this.laneSchedulers.delete(k);
        delete this.liveLaneSteps[k];
      }
    });
  }

  private scheduleSingleTrackStep(
    id: InstrumentId,
    step: number,
    time: number,
    stepDur: number,
    anySolo: boolean,
    customNoteSpeeds: Record<number, number> = {}
  ): void {
    if (!this.ctx || !this.project) return;
    const track = this.project.tracks[id];
    if (!track) return;
    const audible = !track.muted && (!anySolo || track.solo);
    if (!audible) return;

    const allNotes = track.steps[step];
    if (!allNotes || allNotes.length === 0) return;

    // Exclude notes handled by independent custom per-lane speed schedulers
    const notes = allNotes.filter((m) => customNoteSpeeds[m] === undefined);
    if (notes.length === 0) return;

    const nodes = this.trackNodes[id];
    if (!nodes) return;

    const stepReverb = track.stepReverbs?.[step] ?? 0;
    let targetDest: AudioNode = nodes.input;

    // Per-Step Reverb routing when stepReverb > 0
    if (stepReverb > 0 && this.convolverNode) {
      const stepBus = this.ctx.createGain();
      stepBus.connect(nodes.input);

      const stepRevGain = this.ctx.createGain();
      stepRevGain.gain.setValueAtTime(stepReverb * track.volume * 1.15, time);
      stepBus.connect(stepRevGain);
      stepRevGain.connect(this.convolverNode);
      targetDest = stepBus;
    }

    const transpose = id === 'drums' ? 0 : Math.max(-12, Math.min(12, track.transpose ?? 0));

    notes.forEach((midi, idx) => {
      const shiftedMidi = Math.max(21, Math.min(108, midi + transpose));
      const stepSpan = track.stepLengths?.[`${step}:${midi}`] ?? 1;
      const noteDur = this.computeNoteDuration(id, stepDur, stepSpan);
      triggerInstrumentVoice({
        ctx: this.ctx!,
        destination: targetDest,
        instrument: id,
        variant: track.variant,
        midi: shiftedMidi,
        time,
        duration: noteDur,
        velocity: 0.85,
        strumIndex: idx,
      });
    });

    this.trackActivity[id] = Math.min(1, track.volume * 0.95);
  }

  private computeNoteDuration(id: InstrumentId, stepDur: number, stepSpan: number): number {
    const span = Math.max(1, stepSpan);
    if (span > 1) {
      return stepDur * span * (id === 'strings' ? 1.25 : 1.06);
    }
    return id === 'strings'
      ? stepDur * 4
      : id === 'subbass'
      ? stepDur * 2.5
      : id === 'guitar' || id === 'piano'
      ? stepDur * 2.2
      : stepDur * 1.4;
  }

  private scheduleSingleLaneNote(
    id: InstrumentId,
    midi: number,
    step: number,
    time: number,
    stepDur: number,
    anySolo: boolean
  ): void {
    if (!this.ctx || !this.project) return;
    const track = this.project.tracks[id];
    if (!track) return;
    const audible = !track.muted && (!anySolo || track.solo);
    if (!audible) return;

    const notes = track.steps[step];
    if (!notes || !notes.includes(midi)) return;

    const nodes = this.trackNodes[id];
    if (!nodes) return;

    const stepReverb = track.stepReverbs?.[step] ?? 0;
    let targetDest: AudioNode = nodes.input;

    if (stepReverb > 0 && this.convolverNode) {
      const stepBus = this.ctx.createGain();
      stepBus.connect(nodes.input);

      const stepRevGain = this.ctx.createGain();
      stepRevGain.gain.setValueAtTime(stepReverb * track.volume * 1.15, time);
      stepBus.connect(stepRevGain);
      stepRevGain.connect(this.convolverNode);
      targetDest = stepBus;
    }

    const stepSpan = track.stepLengths?.[`${step}:${midi}`] ?? 1;
    const noteDur = this.computeNoteDuration(id, stepDur, stepSpan);

    const transpose = id === 'drums' ? 0 : Math.max(-12, Math.min(12, track.transpose ?? 0));
    const shiftedMidi = Math.max(21, Math.min(108, midi + transpose));
    triggerInstrumentVoice({
      ctx: this.ctx,
      destination: targetDest,
      instrument: id,
      variant: track.variant,
      midi: shiftedMidi,
      time,
      duration: noteDur,
      velocity: 0.85,
      strumIndex: 0,
    });

    this.trackActivity[id] = Math.min(1, track.volume * 0.95);
  }

  public playLiveNotes(
    instrument: InstrumentId,
    notes: number[],
    velocity = 0.88,
    durationSec?: number
  ): void {
    const ctx = this.ensureContext();
    const nodes = this.trackNodes[instrument];
    const track = this.project?.tracks[instrument];
    if (!nodes || !track) return;

    const now = ctx.currentTime + 0.005;
    const defaultDur =
      instrument === 'strings'
        ? 1.1
        : instrument === 'subbass'
        ? 0.75
        : instrument === 'guitar' || instrument === 'piano'
        ? 0.85
        : 0.45;
    const dur = typeof durationSec === 'number' && durationSec > 0 ? durationSec : defaultDur;

    const transpose =
      instrument === 'drums' ? 0 : Math.max(-12, Math.min(12, track.transpose ?? 0));

    notes.forEach((midi, idx) => {
      const shiftedMidi = Math.max(21, Math.min(108, midi + transpose));
      triggerInstrumentVoice({
        ctx,
        destination: nodes.input,
        instrument,
        variant: track.variant,
        midi: shiftedMidi,
        time: now,
        duration: dur,
        velocity,
        strumIndex: idx,
      });
    });

    this.trackActivity[instrument] = Math.min(1, Math.max(0.4, track.volume));
  }

  public getAnalyserData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public sampleTrackMeters(): Record<InstrumentId, number> {
    const snapshot = { ...this.trackActivity };
    INSTRUMENT_ORDER.forEach((id) => {
      this.trackActivity[id] *= 0.84;
      if (this.trackActivity[id] < 0.02) this.trackActivity[id] = 0;
    });
    return snapshot;
  }

  // Render full mixed arrangement offline into a 44.1kHz Stereo WAV file (supports unlimited loop lengths)
  public async renderProjectToWav(
    project: SongProject,
    loopCount: number,
    onProgress?: (pct: number) => void
  ): Promise<{ blob: Blob; durationSec: number }> {
    const sampleRate = 44100;
    const stepDur = 60 / project.bpm / 4;
    const musicDuration = project.stepCount * stepDur * loopCount;
    const anySolo = INSTRUMENT_ORDER.some((id) => project.tracks[id]?.solo);

    // Compute enough tail time so stretched notes and reverb/delay rings never clip
    let longestStretchedTail = 2.6;
    INSTRUMENT_ORDER.forEach((id) => {
      const track = project.tracks[id];
      if (!track) return;
      const audible = !track.muted && (!anySolo || track.solo);
      if (!audible) return;
      const trackSpeed = Math.max(0.25, Math.min(4, track.speedMultiplier ?? 1));
      const customNoteSpeeds = track.noteSpeeds ?? {};
      Object.entries(track.steps).forEach(([stepKey, notes]) => {
        const stepNum = Number(stepKey);
        if (!Array.isArray(notes) || stepNum >= project.stepCount) return;
        notes.forEach((midi) => {
          const laneSpeed = customNoteSpeeds[midi];
          const effSpeed =
            typeof laneSpeed === 'number' ? Math.max(0.25, Math.min(4, laneSpeed)) : trackSpeed;
          const effStepDur = stepDur / effSpeed;
          const stepSpan = track.stepLengths?.[`${stepNum}:${midi}`] ?? 1;
          const noteDur = this.computeNoteDuration(id, effStepDur, stepSpan);
          longestStretchedTail = Math.max(longestStretchedTail, noteDur + 1.8);
        });
      });
    });

    const tailDuration = Math.min(10, longestStretchedTail);
    const totalDuration = musicDuration + tailDuration;
    const totalFrames = Math.ceil(totalDuration * sampleRate);

    onProgress?.(10);
    const offline = new OfflineAudioContext(2, totalFrames, sampleRate);

    const masterGain = offline.createGain();
    masterGain.gain.setValueAtTime(project.master.masterVolume, 0);
    masterGain.gain.setValueAtTime(project.master.masterVolume, Math.max(0, totalDuration - 0.5));
    masterGain.gain.linearRampToValueAtTime(0, totalDuration);

    const warmthFilter = offline.createBiquadFilter();
    warmthFilter.type = 'lowshelf';
    warmthFilter.frequency.value = 180;
    warmthFilter.gain.value = (project.master.warmth - 0.3) * 6;

    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -8 - project.master.punch * 14;
    compressor.knee.value = 14;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;

    const convolver = offline.createConvolver();
    convolver.buffer = createReverbImpulse(offline, 2.2, 2.3);
    const reverbHP = offline.createBiquadFilter();
    reverbHP.type = 'highpass';
    reverbHP.frequency.value = 250;
    const reverbReturn = offline.createGain();
    reverbReturn.gain.value = project.master.reverbMix * 0.85;

    convolver.connect(reverbHP);
    reverbHP.connect(reverbReturn);
    reverbReturn.connect(warmthFilter);

    const delayNode = offline.createDelay(1.0);
    delayNode.delayTime.value = 0.36;
    const delayFeedback = offline.createGain();
    delayFeedback.gain.value = 0.34;
    const delayLP = offline.createBiquadFilter();
    delayLP.type = 'lowpass';
    delayLP.frequency.value = 2400;
    const delayReturn = offline.createGain();
    delayReturn.gain.value = project.master.delayMix * 0.55;

    delayNode.connect(delayLP);
    delayLP.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayLP.connect(delayReturn);
    delayReturn.connect(warmthFilter);

    warmthFilter.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(offline.destination);

    const trackInputs: Partial<Record<InstrumentId, GainNode>> = {};

    INSTRUMENT_ORDER.forEach((id) => {
      const track = project.tracks[id];
      if (!track) return;
      const audible = !track.muted && (!anySolo || track.solo);
      const input = offline.createGain();
      input.gain.value = audible ? track.volume : 0;

      const panner = offline.createStereoPanner();
      panner.pan.value = track.pan;

      const dryGain = offline.createGain();
      const reverbSend = offline.createGain();
      reverbSend.gain.value = track.reverbSend;
      const delaySend = offline.createGain();
      delaySend.gain.value = track.delaySend;

      input.connect(panner);
      panner.connect(dryGain);
      dryGain.connect(warmthFilter);
      panner.connect(reverbSend);
      reverbSend.connect(convolver);
      panner.connect(delaySend);
      delaySend.connect(delayNode);

      trackInputs[id] = input;
    });

    if (this.backingBuffer) {
      const backingFadeStart = 0.02 + musicDuration;
      const backingFadeEnd = Math.min(totalDuration, backingFadeStart + 0.45);
      const backingOfflineGain = offline.createGain();
      backingOfflineGain.gain.setValueAtTime(this.backingVolume, 0);
      backingOfflineGain.gain.setValueAtTime(this.backingVolume, backingFadeStart);
      backingOfflineGain.gain.linearRampToValueAtTime(0, backingFadeEnd);

      const backingSrc = offline.createBufferSource();
      backingSrc.buffer = this.backingBuffer;
      backingSrc.loop = true;
      backingSrc.connect(backingOfflineGain);
      backingOfflineGain.connect(warmthFilter);
      backingSrc.start(0.02);
      backingSrc.stop(totalDuration);
    }

    onProgress?.(30);

    INSTRUMENT_ORDER.forEach((id) => {
      const track = project.tracks[id];
      if (!track) return;
      const audible = !track.muted && (!anySolo || track.solo);
      if (!audible) return;

      const baseDest = trackInputs[id];
      if (!baseDest) return;

      const customNoteSpeeds = track.noteSpeeds ?? {};
      const speed = Math.max(0.25, Math.min(4, track.speedMultiplier ?? 1));
      const trackStepDur = stepDur / speed;

      let gStep = 0;
      while (true) {
        const elapsed = gStep * trackStepDur;
        if (elapsed >= musicDuration - 0.001) break;

        const step = gStep % project.stepCount;
        const time = elapsed + 0.02;

        const rawNotes = track.steps[step] ?? [];
        const notes = rawNotes.filter((m) => customNoteSpeeds[m] === undefined);
        if (notes.length > 0) {
          const stepReverb = track.stepReverbs?.[step] ?? 0;
          let dest: AudioNode = baseDest;

          if (stepReverb > 0) {
            const stepBus = offline.createGain();
            stepBus.connect(baseDest);
            const stepRevGain = offline.createGain();
            stepRevGain.gain.setValueAtTime(stepReverb * track.volume * 1.15, time);
            stepBus.connect(stepRevGain);
            stepRevGain.connect(convolver);
            dest = stepBus;
          }

          const transpose = id === 'drums' ? 0 : Math.max(-12, Math.min(12, track.transpose ?? 0));

          notes.forEach((midi, idx) => {
            const shiftedMidi = Math.max(21, Math.min(108, midi + transpose));
            const stepSpan = track.stepLengths?.[`${step}:${midi}`] ?? 1;
            const noteDur = this.computeNoteDuration(id, trackStepDur, stepSpan);
            triggerInstrumentVoice({
              ctx: offline,
              destination: dest,
              instrument: id,
              variant: track.variant,
              midi: shiftedMidi,
              time,
              duration: noteDur,
              velocity: 0.85,
              strumIndex: idx,
            });
          });
        }

        gStep += 1;
      }

      // Render independent per-lane custom speeds offline into WAV
      Object.entries(customNoteSpeeds).forEach(([midiKey, rawLaneSpeed]) => {
        const midi = Number(midiKey);
        if (!Number.isFinite(midi) || typeof rawLaneSpeed !== 'number') return;
        const laneSpeed = Math.max(0.25, Math.min(4, rawLaneSpeed));
        const laneStepDur = stepDur / laneSpeed;

        let lStep = 0;
        while (true) {
          const lElapsed = lStep * laneStepDur;
          if (lElapsed >= musicDuration - 0.001) break;

          const step = lStep % project.stepCount;
          const notes = track.steps[step];
          if (notes && notes.includes(midi)) {
            const time = lElapsed + 0.02;
            const stepReverb = track.stepReverbs?.[step] ?? 0;
            let dest: AudioNode = baseDest;

            if (stepReverb > 0) {
              const stepBus = offline.createGain();
              stepBus.connect(baseDest);
              const stepRevGain = offline.createGain();
              stepRevGain.gain.setValueAtTime(stepReverb * track.volume * 1.15, time);
              stepBus.connect(stepRevGain);
              stepRevGain.connect(convolver);
              dest = stepBus;
            }

            const transpose = id === 'drums' ? 0 : Math.max(-12, Math.min(12, track.transpose ?? 0));
            const shiftedMidi = Math.max(21, Math.min(108, midi + transpose));
            const stepSpan = track.stepLengths?.[`${step}:${midi}`] ?? 1;
            const laneNoteDur = this.computeNoteDuration(id, laneStepDur, stepSpan);
            triggerInstrumentVoice({
              ctx: offline,
              destination: dest,
              instrument: id,
              variant: track.variant,
              midi: shiftedMidi,
              time,
              duration: laneNoteDur,
              velocity: 0.85,
              strumIndex: 0,
            });
          }

          lStep += 1;
        }
      });
    });

    onProgress?.(60);
    const renderedBuffer = await offline.startRendering();
    onProgress?.(90);
    const blob = encodeWavFromAudioBuffer(renderedBuffer);
    onProgress?.(100);

    return { blob, durationSec: musicDuration };
  }
}

export const studioAudio = new StudioAudioEngine();

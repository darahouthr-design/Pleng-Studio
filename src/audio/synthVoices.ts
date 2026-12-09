import { InstrumentId } from '../types/music';
import { midiToFreq } from './theory';

// Cache Karplus-Strong plucked guitar buffers per sampleRate + variant + midi for zero-latency reuse
const guitarBufferCache = new Map<string, Float32Array<ArrayBuffer>>();

function getOrCreateGuitarWave(
  sampleRate: number,
  midi: number,
  variant: string
): Float32Array<ArrayBuffer> {
  const key = `${sampleRate}_${variant}_${midi}`;
  const existing = guitarBufferCache.get(key);
  if (existing) return existing;

  const freq = midiToFreq(midi);
  const durationSec = variant === 'nylon' ? 1.85 : variant === 'electric' ? 2.1 : 1.95;
  const length = Math.floor(sampleRate * durationSec);
  const output = new Float32Array(new ArrayBuffer(length * 4));

  const period = Math.max(2, Math.round(sampleRate / freq));
  const ring = new Float32Array(period);

  // Pick excitation waveform: warmer filtered noise for nylon, brighter pluck for acoustic/electric
  let prevNoise = 0;
  const brightness = variant === 'nylon' ? 0.35 : variant === 'electric' ? 0.65 : 0.55;
  for (let i = 0; i < period; i++) {
    const white = Math.random() * 2 - 1;
    // Triangle pluck shape mixed with filtered noise for natural string attack
    const pluckShape = (i / period < 0.3 ? (i / (period * 0.3)) : 1 - (i - period * 0.3) / (period * 0.7)) * 2 - 1;
    prevNoise = prevNoise * (1 - brightness) + white * brightness;
    ring[i] = prevNoise * 0.72 + pluckShape * 0.28;
  }

  // Karplus-Strong damping & lowpass loop
  const decay = variant === 'nylon' ? 0.9935 : variant === 'electric' ? 0.9965 : 0.995;
  const blend = variant === 'nylon' ? 0.38 : 0.5;
  let idx = 0;
  for (let n = 0; n < length; n++) {
    const nextIdx = (idx + 1) % period;
    const current = ring[idx];
    const next = ring[nextIdx];
    output[n] = current;
    ring[idx] = (current * blend + next * (1 - blend)) * decay;
    idx = nextIdx;
  }

  // Normalize peak cleanly
  let maxAbs = 0.001;
  for (let n = 0; n < Math.min(length, 4096); n++) {
    const a = Math.abs(output[n]);
    if (a > maxAbs) maxAbs = a;
  }
  const norm = 0.85 / maxAbs;
  for (let n = 0; n < length; n++) {
    output[n] *= norm;
  }

  guitarBufferCache.set(key, output);
  return output;
}

// Create stereo studio hall impulse response for ConvolverNode
export function createReverbImpulse(ctx: BaseAudioContext, seconds = 2.0, decay = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ctx.createBuffer(2, length, rate);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const white = Math.random() * 2 - 1;
      // Warm damping on tail
      lp = lp * 0.65 + white * 0.35;
      data[i] = lp * env * 0.7;
    }
  }
  return impulse;
}

// Shared noise buffer helper
function createNoiseBuffer(ctx: BaseAudioContext, durationSec: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

export interface VoiceTriggerParams {
  ctx: BaseAudioContext;
  destination: AudioNode;
  instrument: InstrumentId;
  variant: string;
  midi: number;
  time: number;
  duration: number;
  velocity: number;
  strumIndex?: number;
}

export function triggerInstrumentVoice(params: VoiceTriggerParams): void {
  const { ctx, destination, instrument, variant, midi, time, duration, velocity, strumIndex = 0 } = params;
  const vel = Math.max(0.05, Math.min(1, velocity));

  switch (instrument) {
    case 'drums':
      triggerDrum(ctx, destination, midi, time, vel, variant, duration);
      break;
    case 'bass':
      triggerBass(ctx, destination, midi, time, duration, vel, variant);
      break;
    case 'subbass':
      triggerSubBass(ctx, destination, midi, time, duration, vel, variant);
      break;
    case 'guitar':
      triggerGuitar(ctx, destination, midi, time + strumIndex * 0.018, duration, vel, variant);
      break;
    case 'piano':
      triggerPiano(ctx, destination, midi, time + strumIndex * 0.004, duration, vel, variant);
      break;
    case 'strings':
      triggerStrings(ctx, destination, midi, time, duration, vel, variant);
      break;
    case 'lead':
      triggerLead(ctx, destination, midi, time, duration, vel, variant);
      break;
  }
}

function triggerDrum(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  vel: number,
  variant: string,
  duration = 0.35
): void {
  const isLofi = variant === 'lofi';
  const isKhmer = variant === 'khmer_perc';
  const extraStretch = Math.max(0, Math.min(6, duration - 0.35));

  if (midi === 36) {
    // KICK
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startFreq = isLofi ? 115 : isKhmer ? 140 : 155;
    const endFreq = isLofi ? 46 : isKhmer ? 62 : 44;
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.075);

    const baseDur = isLofi ? 0.28 : 0.34;
    const dur = Math.min(3.8, baseDur + extraStretch * 0.85);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vel * 0.95, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    // Subtle click beater
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(isLofi ? 600 : 1200, time);
    clickOsc.frequency.exponentialRampToValueAtTime(140, time + 0.02);
    clickGain.gain.setValueAtTime(vel * 0.22, time);
    clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.025);

    osc.connect(gain);
    clickOsc.connect(clickGain);
    gain.connect(dest);
    clickGain.connect(dest);

    osc.start(time);
    osc.stop(time + dur + 0.02);
    clickOsc.start(time);
    clickOsc.stop(time + 0.03);
    return;
  }

  if (midi === 38) {
    // SNARE / SKOR BODY
    const noiseDur = Math.min(2.8, (isLofi ? 0.16 : 0.21) + extraStretch * 0.72);
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, noiseDur + 0.05);

    const filter = ctx.createBiquadFilter();
    filter.type = isLofi ? 'bandpass' : 'highpass';
    filter.frequency.setValueAtTime(isLofi ? 1400 : isKhmer ? 1100 : 1850, time);
    if (isLofi) filter.Q.value = 0.8;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vel * (isKhmer ? 0.32 : 0.58), time);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + noiseDur);

    const bodyDur = Math.min(2.2, (isKhmer ? 0.19 : 0.13) + extraStretch * 0.55);
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(isKhmer ? 255 : 195, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(isKhmer ? 150 : 118, time + 0.08);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(vel * (isKhmer ? 0.65 : 0.45), time);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + bodyDur);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(dest);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(dest);

    noise.start(time);
    noise.stop(time + noiseDur + 0.03);
    bodyOsc.start(time);
    bodyOsc.stop(time + bodyDur + 0.03);
    return;
  }

  if (midi === 41 || midi === 45 || midi === 48) {
    // TOM-TOMS (41: Low Tom, 45: Mid Tom, 48: High Tom)
    const baseMap: Record<number, { start: number; end: number; dur: number }> = {
      41: { start: isKhmer ? 128 : 112, end: isKhmer ? 72 : 56, dur: 0.34 },
      45: { start: isKhmer ? 175 : 158, end: isKhmer ? 105 : 86, dur: 0.28 },
      48: { start: isKhmer ? 235 : 215, end: isKhmer ? 142 : 118, dur: 0.24 },
    };
    const cfg = baseMap[midi];
    const tomDur = Math.min(3.2, cfg.dur + extraStretch * 0.8);

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(isLofi ? cfg.start * 0.88 : cfg.start, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(
      isLofi ? cfg.end * 0.88 : cfg.end,
      time + 0.085
    );

    const overOsc = ctx.createOscillator();
    overOsc.type = 'triangle';
    overOsc.frequency.setValueAtTime(cfg.start * 1.45, time);
    overOsc.frequency.exponentialRampToValueAtTime(cfg.end * 1.25, time + 0.04);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, time);
    bodyGain.gain.linearRampToValueAtTime(vel * 0.82, time + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + tomDur);

    const overGain = ctx.createGain();
    overGain.gain.setValueAtTime(vel * 0.24, time);
    overGain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    bodyOsc.connect(bodyGain);
    overOsc.connect(overGain);
    bodyGain.connect(dest);
    overGain.connect(dest);

    bodyOsc.start(time);
    overOsc.start(time);
    bodyOsc.stop(time + tomDur + 0.03);
    overOsc.stop(time + 0.06);
    return;
  }

  if (midi === 42) {
    // HI-HAT / CHING (stretches into Open Hi-Hat shimmer when cell is dragged long)
    const hatDur = Math.min(2.6, (isLofi ? 0.055 : 0.075) + extraStretch * 0.85);
    if (isKhmer) {
      const chingDur = Math.min(2.6, 0.18 + extraStretch * 0.85);
      const freqs = [2480, 3760, 5210];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, time);
        g.gain.setValueAtTime(vel * (0.14 / (idx + 1)), time);
        g.gain.exponentialRampToValueAtTime(0.0008, time + chingDur);
        osc.connect(g);
        g.connect(dest);
        osc.start(time);
        osc.stop(time + chingDur + 0.03);
      });
      return;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, hatDur + 0.04);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(isLofi ? 5200 : 7200, time);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vel * 0.34, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + hatDur);

    noise.connect(hp);
    hp.connect(g);
    g.connect(dest);

    noise.start(time);
    noise.stop(time + hatDur + 0.03);
    return;
  }

  if (midi === 49) {
    // CRASH CYMBAL
    const dur = Math.min(6.0, (isLofi ? 0.95 : 1.25) + extraStretch * 0.95);
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, dur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isLofi ? 4800 : 6200, time);
    bp.Q.value = 0.65;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3400, time);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, time);
    noiseGain.gain.linearRampToValueAtTime(vel * 0.48, time + 0.008);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    noise.connect(bp);
    bp.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(dest);
    noise.start(time);
    noise.stop(time + dur + 0.03);

    // Metallic inharmonic shimmer partials
    const ratios = [310, 462, 688, 945, 1340, 1890];
    ratios.forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f * (isKhmer ? 1.12 : 1), time);
      const mh = ctx.createBiquadFilter();
      mh.type = 'highpass';
      mh.frequency.value = 4200;
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(vel * 0.032, time);
      mg.gain.exponentialRampToValueAtTime(0.0005, time + dur * 0.72);
      osc.connect(mh);
      mh.connect(mg);
      mg.connect(dest);
      osc.start(time);
      osc.stop(time + dur * 0.75);
    });
    return;
  }

  if (midi === 51) {
    // RIDE CYMBAL (defined stick ping + glassy shimmer tail)
    const dur = Math.min(5.5, (isLofi ? 0.65 : 0.85) + extraStretch * 0.9);
    const pingFreqs = [2850, 4120, 5680];
    pingFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, time);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(vel * (idx === 0 ? 0.16 : 0.08), time);
      pg.gain.exponentialRampToValueAtTime(0.0006, time + (idx === 0 ? Math.min(1.5, 0.28 + extraStretch * 0.4) : dur));
      osc.connect(pg);
      pg.connect(dest);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    });

    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, dur);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6400, time);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vel * 0.22, time);
    ng.gain.exponentialRampToValueAtTime(0.0008, time + dur * 0.85);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(dest);
    noise.start(time);
    noise.stop(time + dur);
    return;
  }

  // CLAP / HAND PERC (legacy midi === 39)
  if (isKhmer) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, time);
    osc.frequency.exponentialRampToValueAtTime(215, time + 0.09);
    g.gain.setValueAtTime(vel * 0.52, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + 0.16);
    return;
  }

  const delays = [0, 0.011, 0.022, 0.034];
  delays.forEach((offset, idx) => {
    const noise = ctx.createBufferSource();
    noise.buffer = createNoiseBuffer(ctx, 0.14);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1350, time + offset);
    bp.Q.value = 1.4;

    const g = ctx.createGain();
    const peak = idx === delays.length - 1 ? vel * 0.45 : vel * 0.26;
    const decayDur = idx === delays.length - 1 ? 0.15 : 0.025;
    g.gain.setValueAtTime(peak, time + offset);
    g.gain.exponentialRampToValueAtTime(0.001, time + offset + decayDur);

    noise.connect(bp);
    bp.connect(g);
    g.connect(dest);

    noise.start(time + offset);
    noise.stop(time + offset + 0.16);
  });
}

function triggerBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  duration: number,
  vel: number,
  variant: string
): void {
  const freq = midiToFreq(midi);
  const dur = Math.max(0.18, Math.min(duration * 1.1, 8.0));

  const subOsc = ctx.createOscillator();
  const bodyOsc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  subOsc.type = 'sine';
  subOsc.frequency.setValueAtTime(freq, time);

  if (variant === 'pick') {
    bodyOsc.type = 'sawtooth';
    bodyOsc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.value = 2.4;
    filter.frequency.setValueAtTime(1650, time);
    filter.frequency.exponentialRampToValueAtTime(340, time + 0.16);
  } else if (variant === 'slap') {
    bodyOsc.type = 'sawtooth';
    bodyOsc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(2200, time);
    filter.frequency.exponentialRampToValueAtTime(360, time + 0.14);
  } else {
    // Finger bass
    bodyOsc.type = 'sawtooth';
    bodyOsc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(980, time);
    filter.frequency.exponentialRampToValueAtTime(250, time + 0.22);
  }

  const subGain = ctx.createGain();
  subGain.gain.value = 0.56;
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = variant === 'slap' ? 0.45 : variant === 'pick' ? 0.42 : 0.34;

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vel * 0.75, time + 0.008);
  gain.gain.setValueAtTime(vel * 0.65, time + Math.max(0.02, dur - 0.06));
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.05);

  subOsc.connect(subGain);
  bodyOsc.connect(bodyGain);
  subGain.connect(filter);
  bodyGain.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  subOsc.start(time);
  bodyOsc.start(time);
  subOsc.stop(time + dur + 0.07);
  bodyOsc.stop(time + dur + 0.07);
}

function triggerSubBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  duration: number,
  vel: number,
  variant: string
): void {
  // Keep Sub Bass deeply anchored in 28Hz - 98Hz chest-thump range
  const freq = midiToFreq(Math.min(midi, 46));
  const dur = Math.max(0.32, Math.min(duration * 1.2, 8.0));

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(variant === 'reese' ? 240 : 175, time);
  lp.Q.value = 1.1;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vel * 0.88, time + 0.01);
  gain.gain.setValueAtTime(vel * 0.76, time + Math.max(0.04, dur - 0.14));
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.08);

  lp.connect(gain);
  gain.connect(dest);

  if (variant === 'reese') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc1.detune.value = -9;
    osc2.detune.value = 9;
    osc1.connect(lp);
    osc2.connect(lp);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.1);
    osc2.stop(time + dur + 0.1);
    return;
  }

  const subOsc = ctx.createOscillator();
  subOsc.type = 'sine';
  if (variant === 'deep_808') {
    subOsc.frequency.setValueAtTime(freq * 1.65, time);
    subOsc.frequency.exponentialRampToValueAtTime(freq, time + 0.045);
  } else {
    subOsc.frequency.setValueAtTime(freq, time);
  }

  const harmonic = ctx.createOscillator();
  harmonic.type = 'triangle';
  harmonic.frequency.setValueAtTime(freq * 2, time);
  const harmGain = ctx.createGain();
  harmGain.gain.value = variant === 'deep_808' ? 0.18 : 0.08;

  subOsc.connect(lp);
  harmonic.connect(harmGain);
  harmGain.connect(lp);

  subOsc.start(time);
  harmonic.start(time);
  subOsc.stop(time + dur + 0.1);
  harmonic.stop(time + dur + 0.1);
}

function triggerGuitar(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  duration: number,
  vel: number,
  variant: string
): void {
  const wave = getOrCreateGuitarWave(ctx.sampleRate, midi, variant);
  const buffer = ctx.createBuffer(1, wave.length, ctx.sampleRate);
  buffer.copyToChannel(wave, 0);

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  // Guitar wooden body warmth filter
  const bodyPeak = ctx.createBiquadFilter();
  bodyPeak.type = 'peaking';
  bodyPeak.frequency.value = variant === 'electric' ? 850 : 210;
  bodyPeak.gain.value = variant === 'electric' ? 2.5 : 3.5;
  bodyPeak.Q.value = 1.1;

  const toneFilter = ctx.createBiquadFilter();
  toneFilter.type = 'lowpass';
  toneFilter.frequency.setValueAtTime(
    variant === 'nylon' ? 2600 : variant === 'electric' ? 4200 : 3600,
    time
  );

  const gain = ctx.createGain();
  const playDur = Math.max(0.45, Math.min(duration * 1.25, 6.0));
  if (playDur > wave.length / ctx.sampleRate) {
    src.loop = true;
    src.loopStart = Math.min(0.45, (wave.length / ctx.sampleRate) * 0.25);
    src.loopEnd = Math.min(1.45, (wave.length / ctx.sampleRate) * 0.8);
  }
  gain.gain.setValueAtTime(vel * 0.62, time);
  gain.gain.setValueAtTime(vel * 0.56, time + Math.max(0.05, playDur - 0.18));
  gain.gain.exponentialRampToValueAtTime(0.001, time + playDur);

  src.connect(bodyPeak);
  bodyPeak.connect(toneFilter);
  toneFilter.connect(gain);
  gain.connect(dest);

  src.start(time);
  src.stop(time + playDur + 0.02);
}

function triggerPiano(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  duration: number,
  vel: number,
  variant: string
): void {
  const freq = midiToFreq(midi);
  const dur = Math.max(0.32, Math.min(duration * 1.2, 8.0));

  if (variant === 'electric') {
    // Rhodes FM electric piano
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const tineOsc = ctx.createOscillator();
    const tineGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, time);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2, time);
    modGain.gain.setValueAtTime(freq * 1.1 * vel, time);
    modGain.gain.exponentialRampToValueAtTime(0.01, time + 0.35);

    tineOsc.type = 'sine';
    tineOsc.frequency.setValueAtTime(freq * 7, time);
    tineGain.gain.setValueAtTime(vel * 0.08, time);
    tineGain.gain.exponentialRampToValueAtTime(0.0005, time + 0.09);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vel * 0.45, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(gain);
    tineOsc.connect(tineGain);
    tineGain.connect(gain);
    gain.connect(dest);

    carrier.start(time);
    mod.start(time);
    tineOsc.start(time);
    carrier.stop(time + dur + 0.03);
    mod.stop(time + dur + 0.03);
    tineOsc.stop(time + 0.12);
    return;
  }

  // Acoustic Grand / Bright Pop Piano
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const osc3 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, time);
  osc1.detune.value = -2.5;

  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(freq, time);
  osc2.detune.value = 2.5;

  osc3.type = 'sine';
  osc3.frequency.setValueAtTime(freq * 2, time);

  const g1 = ctx.createGain();
  g1.gain.value = 0.55;
  const g2 = ctx.createGain();
  g2.gain.value = variant === 'bright' ? 0.32 : 0.2;
  const g3 = ctx.createGain();
  g3.gain.value = 0.18;

  filter.type = 'lowpass';
  const brightCutoff = variant === 'bright' ? 5400 : 3400;
  filter.frequency.setValueAtTime(brightCutoff * (0.55 + 0.45 * vel), time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(450, freq * 2.2), time + dur * 0.85);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vel * 0.48, time + 0.005);
  gain.gain.exponentialRampToValueAtTime(vel * 0.24, time + 0.22);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc1.connect(g1);
  osc2.connect(g2);
  osc3.connect(g3);
  g1.connect(filter);
  g2.connect(filter);
  g3.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc3.start(time);
  osc1.stop(time + dur + 0.04);
  osc2.stop(time + dur + 0.04);
  osc3.stop(time + dur + 0.04);
}

function triggerStrings(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  duration: number,
  vel: number,
  variant: string
): void {
  const freq = midiToFreq(midi);
  const dur = Math.max(0.55, Math.min(duration * 1.25, 10.0));
  const detunes = [-11, -3.5, 3.5, 11];

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(
    variant === 'orchestra' ? 2400 : variant === 'choir_pad' ? 1900 : 1450,
    time
  );
  filter.Q.value = variant === 'choir_pad' ? 2.2 : 0.7;

  const gain = ctx.createGain();
  const attack = variant === 'orchestra' ? 0.14 : 0.22;
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vel * 0.26, time + attack);
  gain.gain.setValueAtTime(vel * 0.22, time + Math.max(attack + 0.05, dur - 0.25));
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.18);

  filter.connect(gain);
  gain.connect(dest);

  detunes.forEach((d, idx) => {
    const osc = ctx.createOscillator();
    osc.type = variant === 'warm_pad' && idx % 2 === 0 ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.detune.value = d;
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + dur + 0.2);
  });
}

function triggerLead(
  ctx: BaseAudioContext,
  dest: AudioNode,
  midi: number,
  time: number,
  duration: number,
  vel: number,
  variant: string
): void {
  const freq = midiToFreq(midi);

  if (variant === 'marimba') {
    // Warm Roneat / Marimba bamboo mallet
    const dur = Math.max(0.28, Math.min(duration * 1.05, 4.5));
    const fund = ctx.createOscillator();
    const over = ctx.createOscillator();
    const overGain = ctx.createGain();
    const gain = ctx.createGain();

    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, time);

    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 4, time);
    overGain.gain.setValueAtTime(vel * 0.22, time);
    overGain.gain.exponentialRampToValueAtTime(0.0008, time + 0.065);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vel * 0.56, time + 0.004);
    gain.gain.setValueAtTime(vel * 0.42, time + Math.max(0.06, dur - 0.14));
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    over.connect(overGain);
    overGain.connect(gain);
    fund.connect(gain);
    gain.connect(dest);

    fund.start(time);
    over.start(time);
    fund.stop(time + dur + 0.02);
    over.stop(time + 0.08);
    return;
  }

  if (variant === 'flute') {
    const dur = Math.max(0.25, Math.min(duration * 1.15, 8.0));
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.2, time);
    lfoGain.gain.setValueAtTime(0, time);
    lfoGain.gain.linearRampToValueAtTime(5.5, time + 0.14);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(4800, freq * 3.5);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vel * 0.36, time + 0.06);
    gain.gain.setValueAtTime(vel * 0.32, time + Math.max(0.08, dur - 0.1));
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    lfo.start(time);
    osc.stop(time + dur + 0.03);
    lfo.stop(time + dur + 0.03);
    return;
  }

  // Modern synth pluck / sustained synth lead
  const dur = Math.max(0.22, Math.min(duration * 1.08, 8.0));
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, time);
  osc2.type = 'square';
  osc2.frequency.setValueAtTime(freq, time);
  osc2.detune.value = 6;

  filter.type = 'lowpass';
  filter.Q.value = 2.0;
  filter.frequency.setValueAtTime(3800, time);
  filter.frequency.exponentialRampToValueAtTime(480, time + Math.min(0.45, dur * 0.6));

  const g2 = ctx.createGain();
  g2.gain.value = 0.25;

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(vel * 0.38, time + 0.004);
  if (dur > 0.45) {
    gain.gain.setValueAtTime(vel * 0.31, time + Math.max(0.05, dur - 0.12));
  }
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc1.connect(filter);
  osc2.connect(g2);
  g2.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + dur + 0.02);
  osc2.stop(time + dur + 0.02);
}

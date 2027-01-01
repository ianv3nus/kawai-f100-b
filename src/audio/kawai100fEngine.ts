// Web Audio host for the Synthesizer-100F voice. All sound generation happens in the
// AudioWorklet (kawaiVoice.ts); this class only forwards panel and keyboard events.

import voiceWorkletUrl from './kawaiVoice.worklet?worker&url';
import limiterWorkletUrl from './kawaiLimiter.worklet?worker&url';
import bossPs3WorkletUrl from './bossPs3.worklet?worker&url';
import phaserWorkletUrl from './phaser.worklet?worker&url';
import flangerWorkletUrl from './flanger.worklet?worker&url';
import { DEFAULT_SYNTH_PARAMS, type KawaiSynthParams, type VoiceMessage } from './kawaiParams';
import { TeiscoPedalboardDsp } from './teiscoPedalboardDsp';
import { DEFAULT_PEDAL_SLOTS, PEDAL_SLOT_COUNT, type PedalSlotState } from './teiscoPedals';
import { KawaiRv4Dsp } from './kawaiRv4Dsp';
import { DEFAULT_RV4_STATE, cloneRv4State, type Rv4State } from './kawaiRv4';

export * from './kawaiParams';

const LATENCY_STORAGE_KEY = 'kawai100f.latencyHint';

function isValidLatencyHint(v: unknown): v is AudioContextLatencyCategory {
  return v === 'interactive' || v === 'balanced' || v === 'playback';
}

function loadLatencyHint(): AudioContextLatencyCategory {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LATENCY_STORAGE_KEY) : null;
    if (isValidLatencyHint(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'interactive';
}

function saveLatencyHint(hint: AudioContextLatencyCategory): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LATENCY_STORAGE_KEY, hint);
  } catch {
    // ignore storage errors
  }
}

export interface DiagEvent {
  time: string;
  reason: 'RELOJ' | 'WORKLET' | 'UI' | 'CLIP';
  detail: string;
  lightMode: boolean;
  antiClip: boolean;
  combo: string;
}

export interface ModePerfSummary {
  samples: number;
  sumClockRatio: number;
  minClockRatio: number;
  audioCuts: number;
  uiStalls: number;
  maxFrameMs: number;
  maxIrSamples: number;
}

function emptyModeSummary(): ModePerfSummary {
  return {
    samples: 0,
    sumClockRatio: 0,
    minClockRatio: 1,
    audioCuts: 0,
    uiStalls: 0,
    maxFrameMs: 0,
    maxIrSamples: 0,
  };
}

export interface UiDiagStatus {
  audioRunning: boolean;
  lightMode: boolean;
  antiClip: boolean;
  audioCutCount: number;
  uiStallCount: number;
  hasClip: boolean;
  hasClockDrop: boolean;
}

export interface AudioDiagnostics {
  audioRunning: boolean;
  sampleRate: number;
  latencyHint: AudioContextLatencyCategory;
  baseLatencyMs: number | null;
  outputLatencyMs: number | null;
  // Audio clock ratio (Δctx.currentTime / Δperformance.now()); ~1.0 means healthy, <0.94 means dropouts/underruns
  audioClockRatio: number;
  minClockRatio: number;
  clockDrops: number;
  // Peaks (linear amplitude; >1.0 = clipping)
  voicePeak: number;
  voicePeakHold: number;
  voiceClips: number;
  pedalPeak: number;
  pedalPeakHold: number;
  pedalClips: number;
  outPeakL: number;
  outPeakR: number;
  outPeakHold: number;
  outClips: number;
  // Limiter A/B state
  antiClip: boolean;
  limiterGrDb: number;
  limiterMaxGrDb: number;
  // Worklet block gap stats
  maxBlockGapMs: number;
  gapAnomalies: number;
  // DSP & cache stats
  activePedals: number;
  activeCombo: string;
  curveCacheHits: number;
  curveCacheMisses: number;
  rv4On: boolean;
  rv4LightMode: boolean;
  rv4ActiveSections: number;
  rv4Convolvers: number;
  rv4TotalIrSamples: number;
  impCacheSize: number;
  impCacheHits: number;
  impCacheMisses: number;
  lastImpGenMs: number;
  // A/B mode comparison & separated event logs
  modeStats: {
    full: ModePerfSummary;
    light: ModePerfSummary;
  };
  audioCuts: DiagEvent[];
  uiStalls: DiagEvent[];
  clipEvents: DiagEvent[];
}

export class Kawai100FEngine {
  private ctx: AudioContext | null = null;
  private initPromise: Promise<void> | null = null;
  private voice: AudioWorkletNode | null = null;
  private pedalboard: TeiscoPedalboardDsp | null = null;
  private rv4: KawaiRv4Dsp | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private poweredOn = true;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  private params: KawaiSynthParams = { ...DEFAULT_SYNTH_PARAMS };
  private pedalSlots: PedalSlotState[] = DEFAULT_PEDAL_SLOTS.map((s) => ({ ...s, knobs: { ...s.knobs } }));
  private rv4State: Rv4State = cloneRv4State(DEFAULT_RV4_STATE);

  // Temporary non-invasive diagnostic taps (connected only while perf meter is expanded)
  private diagTapsConnected = false;
  private pedalTapAnalyser: AnalyserNode | null = null;
  private outSplitter: ChannelSplitterNode | null = null;
  private outAnalyserL: AnalyserNode | null = null;
  private outAnalyserR: AnalyserNode | null = null;
  private readonly diagBufPedal = new Float32Array(1024);
  private readonly diagBufL = new Float32Array(1024);
  private readonly diagBufR = new Float32Array(1024);

  private voicePeak = 0;
  private voicePeakHold = 0;
  private voiceClips = 0;
  private pedalPeak = 0;
  private pedalPeakHold = 0;
  private pedalClips = 0;
  private outPeakL = 0;
  private outPeakR = 0;
  private outPeakHold = 0;
  private outClips = 0;
  private maxBlockGapMs = 0;
  private gapAnomalies = 0;

  private lastWallMs = 0;
  private lastAudioSec = 0;
  private audioClockRatio = 1;
  private minClockRatio = 1;
  private clockDrops = 0;
  private rv4LightMode = false;
  private antiClip = true;
  private latencyHint: AudioContextLatencyCategory = loadLatencyHint();
  private latencyListeners = new Set<(ms: number | null) => void>();
  private latencyTimers: ReturnType<typeof setTimeout>[] = [];
  private lastEmittedLatencyMs: number | null | undefined = undefined;
  private limiterNode: AudioWorkletNode | null = null;
  private outBus: GainNode | null = null;
  private limiterGrDb = 0;
  private limiterMaxGrDb = 0;
  private graphReadyAtMs = 0;

  private audioCuts: DiagEvent[] = [];
  private uiStalls: DiagEvent[] = [];
  private clipEvents: DiagEvent[] = [];
  private lastLogStamp = new Map<string, number>();

  private modeStats: { full: ModePerfSummary; light: ModePerfSummary } = {
    full: emptyModeSummary(),
    light: emptyModeSummary(),
  };

  public isAudioReady(): boolean {
    return this.voice !== null && this.ctx !== null && this.ctx.state === 'running';
  }

  public async init(): Promise<void> {
    if (this.voice && this.ctx && this.ctx.state !== 'closed') {
      const existing = this.ctx;
      if (existing.state === 'suspended') await existing.resume();
      const stateAfterResume: AudioContextState = existing.state;
      if (this.ctx === existing && stateAfterResume !== 'closed') return;
    }
    if (this.ctx?.state === 'closed') this.dispose();
    if (!this.initPromise) {
      this.initPromise = this.buildGraph().finally(() => {
        this.initPromise = null;
      });
    }
    return this.initPromise;
  }

  private async buildGraph(): Promise<void> {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) throw new Error('Este navegador no ofrece Web Audio API.');
    const ctx = new AudioCtx({ latencyHint: this.latencyHint });
    this.ctx = ctx;
    ctx.addEventListener('statechange', this.handleCtxStateChange);
    try {
      if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') {
        throw new Error('Este navegador no ofrece AudioWorklet; se requiere Chrome o Edge actualizado.');
      }
      await Promise.all([
      ctx.audioWorklet.addModule(voiceWorkletUrl),
      ctx.audioWorklet.addModule(limiterWorkletUrl),
      ctx.audioWorklet.addModule(bossPs3WorkletUrl),
      ctx.audioWorklet.addModule(phaserWorkletUrl),
      ctx.audioWorklet.addModule(flangerWorkletUrl),
    ]);

    const voice = new AudioWorkletNode(ctx, 'kawai-100f-voice', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 1,
      channelCountMode: 'explicit',
    });

    voice.port.onmessage = (event: MessageEvent) => {
      const m = event.data;
      if (m && m.type === 'diag') {
        const vp = Number(m.voicePeak) || 0;
        this.voicePeak = vp;
        if (vp > this.voicePeakHold) this.voicePeakHold = vp;
        this.voiceClips += Number(m.voiceClips) || 0;
        const gap = Number(m.maxBlockGapMs) || 0;
        if (gap > this.maxBlockGapMs) this.maxBlockGapMs = gap;
        const anoms = Number(m.gapAnomalies) || 0;
        if (anoms > 0) {
          this.gapAnomalies += anoms;
          this.recordEvent('WORKLET', `${gap.toFixed(1)} ms (${anoms})`);
        }
      }
    };

    const limiterNode = new AudioWorkletNode(ctx, 'kawai-peak-limiter', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: 'explicit',
    });
    limiterNode.port.onmessage = (event: MessageEvent) => {
      const m = event.data;
      if (m && m.type === 'gr') {
        const gr = Number(m.grDb) || 0;
        this.limiterGrDb = gr;
        if (gr < this.limiterMaxGrDb) this.limiterMaxGrDb = gr;
      }
    };

    const pedalboard = new TeiscoPedalboardDsp(ctx, PEDAL_SLOT_COUNT);
    pedalboard.applySlots(this.pedalSlots, true);
    const rv4 = new KawaiRv4Dsp(ctx);
    rv4.setLightMode(this.rv4LightMode);
    rv4.applyState(this.rv4State, true);
    const master = ctx.createGain();
    master.channelCount = 2;
    master.channelCountMode = 'explicit';
    master.gain.value = this.masterTarget();
    const outBus = ctx.createGain();
    outBus.channelCount = 2;
    outBus.channelCountMode = 'explicit';
    outBus.gain.value = 1;
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.72;

    // Exact original main signal path (untouched when antiClip === false)
    voice.connect(pedalboard.input);
    pedalboard.output.connect(rv4.input);
    rv4.output.connect(master);
    if (this.antiClip) {
      master.connect(limiterNode);
      limiterNode.connect(outBus);
    } else {
      master.connect(outBus);
    }
    outBus.connect(analyser);
    analyser.connect(ctx.destination);

    this.voice = voice;
    this.pedalboard = pedalboard;
    this.rv4 = rv4;
    this.masterGain = master;
    this.limiterNode = limiterNode;
    this.outBus = outBus;
    this.analyser = analyser;
    this.pedalTapAnalyser = null;
    this.outSplitter = null;
    this.outAnalyserL = null;
    this.outAnalyserR = null;
    if (this.diagTapsConnected) {
      this.connectDiagnosticTaps();
    }
    this.lastWallMs = performance.now();
    this.lastAudioSec = ctx.currentTime;
    this.graphReadyAtMs = performance.now();
    this.send({ type: 'params', params: this.params });
    } catch (error) {
      // Do not leave a half-created AudioContext behind: a later init() must be retryable.
      ctx.removeEventListener('statechange', this.handleCtxStateChange);
      this.pedalboard?.dispose();
      this.pedalboard = null;
      this.rv4?.dispose();
      this.rv4 = null;
      try { this.limiterNode?.disconnect(); } catch { /* ignore partial graph */ }
      this.limiterNode = null;
      this.voice = null;
      this.masterGain = null;
      this.outBus = null;
      this.analyser = null;
      if (this.ctx === ctx) this.ctx = null;
      try { await ctx.close(); } catch { /* context may already be closed */ }
      throw error;
    }
  }

  private connectDiagnosticTaps(): void {
    const ctx = this.ctx;
    const pedalboard = this.pedalboard;
    const outBus = this.outBus;
    if (!ctx || !pedalboard || !outBus) return;
    if (this.pedalTapAnalyser && this.outSplitter && this.outAnalyserL && this.outAnalyserR) return;

    const pedalTap = ctx.createAnalyser();
    pedalTap.fftSize = 1024;
    pedalboard.output.connect(pedalTap);

    const outSplitter = ctx.createChannelSplitter(2);
    const outAnalyserL = ctx.createAnalyser();
    outAnalyserL.fftSize = 1024;
    const outAnalyserR = ctx.createAnalyser();
    outAnalyserR.fftSize = 1024;
    outBus.connect(outSplitter);
    outSplitter.connect(outAnalyserL, 0);
    outSplitter.connect(outAnalyserR, 1);

    this.pedalTapAnalyser = pedalTap;
    this.outSplitter = outSplitter;
    this.outAnalyserL = outAnalyserL;
    this.outAnalyserR = outAnalyserR;
  }

  private disconnectDiagnosticTaps(): void {
    try {
      if (this.pedalTapAnalyser) this.pedalboard?.output.disconnect(this.pedalTapAnalyser);
    } catch {
      // ignore
    }
    try {
      if (this.outSplitter) this.outBus?.disconnect(this.outSplitter);
    } catch {
      // ignore
    }
    try {
      this.pedalTapAnalyser?.disconnect();
      this.outSplitter?.disconnect();
      this.outAnalyserL?.disconnect();
      this.outAnalyserR?.disconnect();
    } catch {
      // ignore
    }
    this.pedalTapAnalyser = null;
    this.outSplitter = null;
    this.outAnalyserL = null;
    this.outAnalyserR = null;
  }

  public setDiagnosticsEnabled(enabled: boolean): void {
    this.diagTapsConnected = enabled;
    if (enabled) {
      this.connectDiagnosticTaps();
    } else {
      this.disconnectDiagnosticTaps();
    }
  }

  public setPedalSlots(slots: PedalSlotState[], commit = true): void {
    this.pedalSlots = slots.map((s) => ({ ...s, knobs: { ...s.knobs } }));
    this.pedalboard?.applySlots(this.pedalSlots, commit);
  }

  public setRv4State(next: Rv4State, commit = true): void {
    this.rv4State = cloneRv4State(next);
    this.rv4?.applyState(this.rv4State, commit);
  }

  public setRv4LightMode(enabled: boolean): void {
    this.rv4LightMode = enabled;
    this.rv4?.setLightMode(enabled);
  }

  public getRv4LightMode(): boolean {
    return this.rv4LightMode;
  }

  public setAntiClip(enabled: boolean): void {
    if (this.antiClip === enabled) return;
    this.antiClip = enabled;
    this.limiterGrDb = 0;
    const master = this.masterGain;
    const limiter = this.limiterNode;
    const outBus = this.outBus;
    const ctx = this.ctx;
    if (!master || !limiter || !outBus || !ctx) return;

    const now = ctx.currentTime;
    outBus.gain.cancelScheduledValues(now);
    outBus.gain.setTargetAtTime(0.001, now, 0.003);

    if (enabled) {
      master.connect(limiter);
      limiter.connect(outBus);
      try {
        master.disconnect(outBus);
      } catch {
        // ignore
      }
    } else {
      master.connect(outBus);
      try {
        master.disconnect(limiter);
        limiter.disconnect(outBus);
      } catch {
        // ignore
      }
    }
    outBus.gain.setTargetAtTime(1, now + 0.008, 0.008);
  }

  public isAntiClip(): boolean {
    return this.antiClip;
  }

  public getLatencyHint(): AudioContextLatencyCategory {
    return this.latencyHint;
  }

  public onLatencyChange(listener: (ms: number | null) => void): () => void {
    this.latencyListeners.add(listener);
    const current = this.getCurrentLatencyMs();
    if (current !== null) listener(current);
    return () => {
      this.latencyListeners.delete(listener);
    };
  }

  private clearLatencyTimers(): void {
    for (const t of this.latencyTimers) clearTimeout(t);
    this.latencyTimers = [];
  }

  private emitLatency(force = false): void {
    const ms = this.getCurrentLatencyMs();
    if (!force && ms === this.lastEmittedLatencyMs) return;
    this.lastEmittedLatencyMs = ms;
    this.latencyListeners.forEach((cb) => cb(ms));
  }

  private scheduleLatencyRefreshes(): void {
    this.clearLatencyTimers();
    this.emitLatency();
    // Browsers often report outputLatency === 0 until the first audio blocks finish rendering.
    for (const delayMs of [150, 500, 1500]) {
      const id = setTimeout(() => {
        if (this.ctx && this.ctx.state === 'running') {
          this.emitLatency();
        }
      }, delayMs);
      this.latencyTimers.push(id);
    }
  }

  private readonly handleCtxStateChange = (): void => {
    if (this.ctx?.state === 'running') {
      this.scheduleLatencyRefreshes();
    }
  };

  public async setLatencyHint(next: AudioContextLatencyCategory): Promise<void> {
    if (this.latencyHint === next) return;
    this.latencyHint = next;
    saveLatencyHint(next);
    if (!this.ctx) return;
    // Cleanly tear down and rebuild AudioContext preserving all params, pedals, RV-4, mic and A/B flags
    const micStream = this.micSource?.mediaStream ?? null;
    this.micSource?.disconnect();
    this.micSource = null;
    this.dispose();
    await this.buildGraph();
    if (micStream) this.connectMic(micStream);
    this.scheduleLatencyRefreshes();
  }

  private connectMic(stream: MediaStream): void {
    const ctx = this.ctx as AudioContext | null;
    const voice = this.voice as AudioWorkletNode | null;
    if (!ctx || !voice) return;
    this.micSource = ctx.createMediaStreamSource(stream);
    this.micSource.connect(voice);
  }

  public getUiStatus(): UiDiagStatus {
    return {
      audioRunning: Boolean(this.ctx && this.ctx.state === 'running'),
      lightMode: this.rv4LightMode,
      antiClip: this.antiClip,
      audioCutCount: this.audioCuts.length,
      uiStallCount: this.uiStalls.length,
      hasClip: this.outClips > 0 || this.outPeakHold > 1.0,
      hasClockDrop: this.clockDrops > 0 || this.gapAnomalies > 0,
    };
  }

  private getActiveComboString(): string {
    const pb = this.pedalboard?.getStats();
    const rv = this.rv4?.getStats();
    const pbPart = pb && pb.activeNames.length > 0 ? `Ped:[${pb.activeNames.join(', ')}]` : 'Ped:[—]';
    const rvPart =
      rv && rv.poweredOn
        ? `RV4(${rv.routing}):[${rv.activeNames.length > 0 ? rv.activeNames.join(', ') : '—'}]`
        : 'RV4:[OFF]';
    return `${pbPart} · ${rvPart}`;
  }

  private recordEvent(reason: DiagEvent['reason'], detail: string): void {
    const combo = this.getActiveComboString();
    const nowMs = performance.now();
    const key = `${reason}:${this.rv4LightMode}:${this.antiClip}:${combo}`;
    const prev = this.lastLogStamp.get(key) ?? 0;
    if (nowMs - prev < 1500) return;
    this.lastLogStamp.set(key, nowMs);

    const bucket = this.rv4LightMode ? this.modeStats.light : this.modeStats.full;
    const d = new Date();
    const time = `${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    const entry: DiagEvent = {
      time,
      reason,
      detail,
      lightMode: this.rv4LightMode,
      antiClip: this.antiClip,
      combo,
    };

    if (reason === 'UI') {
      bucket.uiStalls++;
      this.uiStalls.unshift(entry);
      if (this.uiStalls.length > 10) this.uiStalls.pop();
    } else if (reason === 'CLIP') {
      this.clipEvents.unshift(entry);
      if (this.clipEvents.length > 10) this.clipEvents.pop();
    } else {
      bucket.audioCuts++;
      this.audioCuts.unshift(entry);
      if (this.audioCuts.length > 10) this.audioCuts.pop();
    }
  }

  public recordUiStall(frameMs: number): void {
    // Ignore initial AudioContext + AudioWorklet startup window
    if (this.graphReadyAtMs > 0 && performance.now() - this.graphReadyAtMs < 800) return;
    const bucket = this.rv4LightMode ? this.modeStats.light : this.modeStats.full;
    if (frameMs > bucket.maxFrameMs) bucket.maxFrameMs = frameMs;
    if (frameMs > 34 && this.isAudioReady()) {
      this.recordEvent('UI', `${frameMs.toFixed(0)} ms`);
    }
  }

  public getDiagnostics(): AudioDiagnostics {
    const ctx = this.ctx;
    const running = Boolean(ctx && ctx.state === 'running');
    const pbStats = this.pedalboard?.getStats() ?? {
      activeCount: 0,
      activeNames: [] as string[],
      curveCacheHits: 0,
      curveCacheMisses: 0,
    };
    const rvStats = this.rv4?.getStats() ?? {
      poweredOn: false,
      routing: 'series' as const,
      lightMode: this.rv4LightMode,
      activeCount: 0,
      activeNames: [] as string[],
      convolverCount: 0,
      totalIrSamples: 0,
      impCacheSize: 0,
      impCacheHits: 0,
      impCacheMisses: 0,
      lastImpGenMs: 0,
    };
    const activeBucket = rvStats.lightMode ? this.modeStats.light : this.modeStats.full;
    if (rvStats.totalIrSamples > activeBucket.maxIrSamples) {
      activeBucket.maxIrSamples = rvStats.totalIrSamples;
    }

    if (running && ctx) {
      const nowWall = performance.now();
      const nowAudio = ctx.currentTime;
      const dWallSec = (nowWall - this.lastWallMs) / 1000;
      const dAudioSec = nowAudio - this.lastAudioSec;
      if (dWallSec >= 0.2) {
        const ratio = Math.max(0, Math.min(2, dAudioSec / dWallSec));
        this.audioClockRatio = ratio;
        if (dWallSec < 1.2 && dAudioSec > 0.01) {
          activeBucket.samples++;
          activeBucket.sumClockRatio += ratio;
          if (ratio < activeBucket.minClockRatio) activeBucket.minClockRatio = ratio;
          if (ratio < this.minClockRatio) this.minClockRatio = ratio;
          if (ratio < 0.94) {
            this.clockDrops++;
            this.recordEvent('RELOJ', `${Math.round(ratio * 100)}%`);
          }
        }
        this.lastWallMs = nowWall;
        this.lastAudioSec = nowAudio;
      }

      if (this.pedalTapAnalyser) {
        this.pedalTapAnalyser.getFloatTimeDomainData(this.diagBufPedal);
        let p = 0;
        let c = 0;
        for (let i = 0; i < this.diagBufPedal.length; i++) {
          const a = Math.abs(this.diagBufPedal[i]);
          if (a > p) p = a;
          if (a > 1.0) c++;
        }
        this.pedalPeak = p;
        if (p > this.pedalPeakHold) this.pedalPeakHold = p;
        this.pedalClips += c;
      }

      if (this.outAnalyserL && this.outAnalyserR) {
        this.outAnalyserL.getFloatTimeDomainData(this.diagBufL);
        this.outAnalyserR.getFloatTimeDomainData(this.diagBufR);
        let pL = 0;
        let pR = 0;
        let c = 0;
        for (let i = 0; i < this.diagBufL.length; i++) {
          const aL = Math.abs(this.diagBufL[i]);
          const aR = Math.abs(this.diagBufR[i]);
          if (aL > pL) pL = aL;
          if (aR > pR) pR = aR;
          if (aL > 1.0 || aR > 1.0) c++;
        }
        this.outPeakL = pL;
        this.outPeakR = pR;
        const pMax = pL > pR ? pL : pR;
        if (pMax > this.outPeakHold) this.outPeakHold = pMax;
        if (c > 0) {
          this.outClips += c;
          const db = 20 * Math.log10(Math.max(1.0001, pMax));
          this.recordEvent('CLIP', `+${db.toFixed(1)} dB`);
        }
      }
    }

    const activeCombo = `${pbStats.activeNames.length > 0 ? `Ped:[${pbStats.activeNames.join(', ')}]` : 'Ped:[—]'} · ${
      rvStats.poweredOn ? `RV4(${rvStats.routing}):[${rvStats.activeNames.length > 0 ? rvStats.activeNames.join(', ') : '—'}]` : 'RV4:[OFF]'
    }`;

    return {
      audioRunning: running,
      sampleRate: ctx?.sampleRate ?? 0,
      latencyHint: this.latencyHint,
      baseLatencyMs: ctx && ctx.baseLatency ? Math.round(ctx.baseLatency * 10000) / 10 : null,
      outputLatencyMs: ctx && ctx.outputLatency ? Math.round(ctx.outputLatency * 10000) / 10 : null,
      audioClockRatio: this.audioClockRatio,
      minClockRatio: this.minClockRatio,
      clockDrops: this.clockDrops,
      voicePeak: this.voicePeak,
      voicePeakHold: this.voicePeakHold,
      voiceClips: this.voiceClips,
      pedalPeak: this.pedalPeak,
      pedalPeakHold: this.pedalPeakHold,
      pedalClips: this.pedalClips,
      outPeakL: this.outPeakL,
      outPeakR: this.outPeakR,
      outPeakHold: this.outPeakHold,
      outClips: this.outClips,
      antiClip: this.antiClip,
      limiterGrDb: this.limiterGrDb,
      limiterMaxGrDb: this.limiterMaxGrDb,
      maxBlockGapMs: this.maxBlockGapMs,
      gapAnomalies: this.gapAnomalies,
      activePedals: pbStats.activeCount,
      activeCombo,
      curveCacheHits: pbStats.curveCacheHits,
      curveCacheMisses: pbStats.curveCacheMisses,
      rv4On: rvStats.poweredOn,
      rv4LightMode: rvStats.lightMode,
      rv4ActiveSections: rvStats.activeCount,
      rv4Convolvers: rvStats.convolverCount,
      rv4TotalIrSamples: rvStats.totalIrSamples,
      impCacheSize: rvStats.impCacheSize,
      impCacheHits: rvStats.impCacheHits,
      impCacheMisses: rvStats.impCacheMisses,
      lastImpGenMs: rvStats.lastImpGenMs,
      modeStats: {
        full: { ...this.modeStats.full },
        light: { ...this.modeStats.light },
      },
      audioCuts: this.audioCuts.slice(),
      uiStalls: this.uiStalls.slice(),
      clipEvents: this.clipEvents.slice(),
    };
  }

  public resetDiagnostics(): void {
    this.voicePeak = 0;
    this.voicePeakHold = 0;
    this.voiceClips = 0;
    this.pedalPeak = 0;
    this.pedalPeakHold = 0;
    this.pedalClips = 0;
    this.outPeakL = 0;
    this.outPeakR = 0;
    this.outPeakHold = 0;
    this.outClips = 0;
    this.limiterGrDb = 0;
    this.limiterMaxGrDb = 0;
    this.maxBlockGapMs = 0;
    this.gapAnomalies = 0;
    this.audioClockRatio = 1;
    this.minClockRatio = 1;
    this.clockDrops = 0;
    this.audioCuts = [];
    this.uiStalls = [];
    this.clipEvents = [];
    this.lastLogStamp.clear();
    this.modeStats = {
      full: emptyModeSummary(),
      light: emptyModeSummary(),
    };
    if (this.ctx) {
      this.lastWallMs = performance.now();
      this.lastAudioSec = this.ctx.currentTime;
    }
  }

  private send(message: VoiceMessage): void {
    if (!this.voice) return;
    try {
      this.voice.port.postMessage(message);
    } catch {
      // ignore detached worklet port during teardown
    }
  }

  private masterTarget(): number {
    return this.poweredOn ? this.params.masterVolume * 0.6 : 0;
  }

  private rampMaster(): void {
    if (this.ctx) this.masterGain?.gain.setTargetAtTime(this.masterTarget(), this.ctx.currentTime, 0.01);
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getCurrentLatencyMs(): number | null {
    if (!this.ctx) return null;
    const total = (this.ctx.baseLatency ?? 0) + (this.ctx.outputLatency ?? 0);
    return total > 0 ? Math.round(total * 1000) : null;
  }

  public async enableMicInput(): Promise<boolean> {
    if (!this.ctx || !this.voice) return false;
    try {
      const constraints: MediaTrackConstraints & { latency?: { ideal: number } } = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
        latency: { ideal: 0 },
      };
      const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints });
      this.micSource?.disconnect();
      this.micSource?.mediaStream.getTracks().forEach((t) => t.stop());
      this.connectMic(stream);
      return true;
    } catch {
      return false;
    }
  }

  public applyParams(next: KawaiSynthParams): void {
    this.params = { ...next };
    this.send({ type: 'params', params: this.params });
    this.rampMaster();
  }

  public setPower(on: boolean): void {
    this.poweredOn = on;
    this.cancelSuspend();
    if (!on) {
      this.allNotesOff();
      // Stop all DSP once delay/reverb tails have died out behind the muted master.
      this.suspendTimer = setTimeout(() => {
        this.suspendTimer = null;
        this.ctx?.suspend().catch(() => {});
      }, 6000);
    } else if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
    this.rampMaster();
  }

  private cancelSuspend(): void {
    if (this.suspendTimer !== null) clearTimeout(this.suspendTimer);
    this.suspendTimer = null;
  }

  public setPitchBend(bipolar: number): void {
    this.send({ type: 'bend', value: bipolar });
  }

  public noteOn(midi: number, sourceId = `note:${midi}`): void {
    if (!this.poweredOn) return;
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
    this.send({ type: 'noteOn', midi, id: sourceId });
  }

  public noteOff(sourceIdOrMidi: string | number): void {
    this.send({ type: 'noteOff', id: sourceIdOrMidi });
  }

  public allNotesOff(): void {
    this.send({ type: 'allNotesOff' });
  }

  public dispose(): void {
    this.cancelSuspend();
    this.clearLatencyTimers();
    this.lastEmittedLatencyMs = undefined;
    this.send({ type: 'dispose' });
    this.limiterNode?.port.postMessage({ type: 'dispose' });
    this.pedalboard?.dispose();
    this.pedalboard = null;
    this.rv4?.dispose();
    this.rv4 = null;
    try {
      this.limiterNode?.disconnect();
      this.outBus?.disconnect();
      this.pedalTapAnalyser?.disconnect();
      this.outSplitter?.disconnect();
      this.outAnalyserL?.disconnect();
      this.outAnalyserR?.disconnect();
    } catch {
      // ignore
    }
    this.limiterNode = null;
    this.outBus = null;
    this.pedalTapAnalyser = null;
    this.outSplitter = null;
    this.outAnalyserL = null;
    this.outAnalyserR = null;
    this.micSource?.mediaStream.getTracks().forEach((t) => t.stop());
    this.ctx?.removeEventListener('statechange', this.handleCtxStateChange);
    this.ctx?.close().catch(() => {});
    this.ctx = null;
    this.voice = null;
  }
}

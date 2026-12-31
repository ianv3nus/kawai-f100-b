// True-stereo Web Audio DSP engine emulating the Kawai RV-4 (4 independent stereo DSP sections).
// Supports all 19 factory algorithms, 4 routing topologies, smooth click-free bypass, and stereo output.

import type { Rv4AlgorithmId, Rv4RoutingMode, Rv4SectionState, Rv4State } from './kawaiRv4';
import {
  generateImpulseSamples,
  impulseCacheKey,
  type Rv4ImpulseKind,
} from './rv4ImpulseGen';
import type { ImpulseWorkerRequest, ImpulseWorkerResponse } from './rv4Impulse.worker';

const IMPULSE_CACHE = new Map<string, AudioBuffer>();
const MAX_IMPULSE_CACHE = 18;
const PENDING_IMPULSES = new Map<string, Array<(buf: AudioBuffer) => void>>();
const REVERB_ALGORITHMS = new Set<Rv4AlgorithmId>(['HALL', 'ROOM', 'VOCAL', 'PLATE', 'LIVE', 'SE_REV', 'GATE']);
let impCacheHits = 0;
let impCacheMisses = 0;
let lastImpGenMs = 0;
let impWorker: Worker | null = null;
let impWorkerFailed = false;
let impWorkerCtx: AudioContext | null = null;

function storeImpulse(key: string, buf: AudioBuffer): AudioBuffer {
  if (IMPULSE_CACHE.size >= MAX_IMPULSE_CACHE) {
    const oldest = IMPULSE_CACHE.keys().next().value;
    if (oldest !== undefined) IMPULSE_CACHE.delete(oldest);
  }
  IMPULSE_CACHE.set(key, buf);
  return buf;
}

function getOrCreateWorker(ctx: AudioContext): Worker | null {
  if (impWorkerFailed || typeof Worker === 'undefined') return null;
  if (impWorker && impWorkerCtx === ctx) return impWorker;
  if (impWorker) {
    try {
      impWorker.terminate();
    } catch {
      // ignore
    }
    impWorker = null;
    PENDING_IMPULSES.clear();
  }
  try {
    impWorker = new Worker(new URL('./rv4Impulse.worker.ts', import.meta.url), { type: 'module' });
    impWorkerCtx = ctx;
    impWorker.onmessage = (event: MessageEvent<ImpulseWorkerResponse>) => {
      const msg = event.data;
      lastImpGenMs = msg.genMs;
      const targetCtx = impWorkerCtx;
      if (!targetCtx || targetCtx.state === 'closed') {
        PENDING_IMPULSES.delete(msg.key);
        return;
      }
      const buf = targetCtx.createBuffer(msg.channels, msg.length, msg.sr);
      for (let ch = 0; ch < msg.channels; ch++) {
        buf.getChannelData(ch).set(msg.data[ch]);
      }
      storeImpulse(msg.key, buf);
      const waiters = PENDING_IMPULSES.get(msg.key);
      PENDING_IMPULSES.delete(msg.key);
      if (waiters) {
        for (const cb of waiters) cb(buf);
      }
    };
    impWorker.onerror = () => {
      impWorkerFailed = true;
      PENDING_IMPULSES.clear();
      try {
        impWorker?.terminate();
      } catch {
        // ignore
      }
      impWorker = null;
    };
    return impWorker;
  } catch {
    impWorkerFailed = true;
    return null;
  }
}

function requestImpulse(
  ctx: AudioContext,
  kind: Rv4ImpulseKind,
  revTimeNorm: number,
  hiDampNorm: number,
  lightMode: boolean,
  mono: boolean,
  onReady: (buf: AudioBuffer, key: string) => void
): string {
  const sr = ctx.sampleRate;
  const key = impulseCacheKey(sr, kind, revTimeNorm, hiDampNorm, lightMode, mono);
  const cached = IMPULSE_CACHE.get(key);
  if (cached) {
    impCacheHits++;
    IMPULSE_CACHE.delete(key);
    IMPULSE_CACHE.set(key, cached);
    onReady(cached, key);
    return key;
  }

  impCacheMisses++;
  const worker = getOrCreateWorker(ctx);
  if (worker) {
    const existing = PENDING_IMPULSES.get(key);
    if (existing) {
      existing.push((buf) => onReady(buf, key));
    } else {
      PENDING_IMPULSES.set(key, [(buf) => onReady(buf, key)]);
      const req: ImpulseWorkerRequest = { sr, kind, revTimeNorm, hiDampNorm, lightMode, mono };
      worker.postMessage(req);
    }
    return key;
  }

  // Fallback for environments without Web Worker support
  const gen = generateImpulseSamples(sr, kind, revTimeNorm, hiDampNorm, lightMode, mono);
  lastImpGenMs = gen.genMs;
  const buf = ctx.createBuffer(gen.channels, gen.length, gen.sr);
  for (let ch = 0; ch < gen.channels; ch++) {
    buf.getChannelData(ch).set(gen.data[ch]);
  }
  storeImpulse(key, buf);
  onReady(buf, key);
  return key;
}

function lpfHz(norm: number): number {
  return norm >= 0.96 ? 20000 : 1000 * Math.pow(14, norm);
}

function hpfHz(norm: number): number {
  return norm <= 0.03 ? 18 : 20 * Math.pow(50, norm);
}

function setStereoWidth(
  lToL: GainNode,
  lToR: GainNode,
  rToL: GainNode,
  rToR: GainNode,
  widthNorm: number,
  now: number
): void {
  // width=0 -> mono sum; width=1 -> full discrete L/R stereo
  const cross = (1 - widthNorm) * 0.5;
  const direct = 1 - cross;
  lToL.gain.setTargetAtTime(direct, now, 0.02);
  rToR.gain.setTargetAtTime(direct, now, 0.02);
  lToR.gain.setTargetAtTime(cross, now, 0.02);
  rToL.gain.setTargetAtTime(cross, now, 0.02);
}

interface BuiltRv4Effect {
  id: Exclude<Rv4AlgorithmId, 'OFF'>;
  hasConvolver?: boolean;
  getIrSamples?: () => number;
  update: (sec: Rv4SectionState, now: number, commit: boolean, lightMode: boolean) => void;
  dispose: () => void;
}

class Rv4SectionDsp {
  public readonly input: GainNode;
  public readonly output: GainNode;
  private readonly dryGain: GainNode;
  private readonly wetGain: GainNode;
  private readonly outLevel: GainNode;
  private readonly hpfL: BiquadFilterNode;
  private readonly hpfR: BiquadFilterNode;
  private readonly lpfL: BiquadFilterNode;
  private readonly lpfR: BiquadFilterNode;
  private readonly widthIn: ChannelSplitterNode;
  private readonly widthOut: ChannelMergerNode;
  private readonly wLL: GainNode;
  private readonly wLR: GainNode;
  private readonly wRL: GainNode;
  private readonly wRR: GainNode;
  private readonly ctx: AudioContext;
  private currentId: Rv4AlgorithmId = 'OFF';
  private effect: BuiltRv4Effect | null = null;
  private readonly fxIn: GainNode;
  private readonly fxOut: GainNode;

  private readonly eqSplit: ChannelSplitterNode;
  private readonly eqMerge: ChannelMergerNode;
  private isConnected = false;
  private disconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dryGain = ctx.createGain();
    this.wetGain = ctx.createGain();
    this.outLevel = ctx.createGain();
    this.fxIn = ctx.createGain();
    this.fxOut = ctx.createGain();

    this.input.channelCount = 2;
    this.input.channelCountMode = 'explicit';
    this.output.channelCount = 2;
    this.output.channelCountMode = 'explicit';
    this.fxIn.channelCount = 2;
    this.fxIn.channelCountMode = 'explicit';
    this.fxOut.channelCount = 2;
    this.fxOut.channelCountMode = 'explicit';

    // Wet chain EQ + stereo width matrix
    this.eqSplit = ctx.createChannelSplitter(2);
    this.eqMerge = ctx.createChannelMerger(2);
    this.hpfL = ctx.createBiquadFilter();
    this.hpfR = ctx.createBiquadFilter();
    this.lpfL = ctx.createBiquadFilter();
    this.lpfR = ctx.createBiquadFilter();
    this.hpfL.type = 'highpass';
    this.hpfR.type = 'highpass';
    this.lpfL.type = 'lowpass';
    this.lpfR.type = 'lowpass';

    this.widthIn = ctx.createChannelSplitter(2);
    this.widthOut = ctx.createChannelMerger(2);
    this.wLL = ctx.createGain();
    this.wLR = ctx.createGain();
    this.wRL = ctx.createGain();
    this.wRR = ctx.createGain();

    this.dryGain.gain.value = 1;
    this.wetGain.gain.value = 0;
    this.outLevel.gain.value = 1;

    // Dry path always ready
    this.input.connect(this.dryGain);
    this.dryGain.connect(this.output);

    // Internal wet EQ + width wiring (disconnected from input/wet when bypassed)
    this.eqSplit.connect(this.hpfL, 0);
    this.eqSplit.connect(this.hpfR, 1);
    this.hpfL.connect(this.lpfL);
    this.hpfR.connect(this.lpfR);
    this.lpfL.connect(this.eqMerge, 0, 0);
    this.lpfR.connect(this.eqMerge, 0, 1);

    this.eqMerge.connect(this.widthIn);
    this.widthIn.connect(this.wLL, 0);
    this.widthIn.connect(this.wLR, 0);
    this.widthIn.connect(this.wRL, 1);
    this.widthIn.connect(this.wRR, 1);
    this.wLL.connect(this.widthOut, 0, 0);
    this.wRL.connect(this.widthOut, 0, 0);
    this.wLR.connect(this.widthOut, 0, 1);
    this.wRR.connect(this.widthOut, 0, 1);

    this.widthOut.connect(this.wetGain);
    this.wetGain.connect(this.outLevel);
    this.outLevel.connect(this.output);
  }

  public isActive(): boolean {
    return this.isConnected && this.effect !== null;
  }

  public getActiveAlgorithm(): Rv4AlgorithmId | null {
    return this.isActive() ? this.currentId : null;
  }

  public hasActiveConvolver(): boolean {
    return Boolean(this.isActive() && this.effect?.hasConvolver);
  }

  public getActiveIrSamples(): number {
    return this.isActive() && this.effect?.getIrSamples ? this.effect.getIrSamples() : 0;
  }

  private setGraphConnected(connect: boolean): void {
    if (this.disconnectTimer !== null) {
      clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    if (connect) {
      if (!this.isConnected) {
        this.input.connect(this.fxIn);
        this.fxOut.connect(this.eqSplit);
        this.isConnected = true;
      }
      return;
    }
    if (this.isConnected) {
      this.disconnectTimer = setTimeout(() => {
        this.disconnectTimer = null;
        try {
          this.input.disconnect(this.fxIn);
          this.fxOut.disconnect(this.eqSplit);
        } catch {
          // ignore
        }
        this.isConnected = false;
      }, 48);
    }
  }

  public apply(sec: Rv4SectionState, commit = true, lightMode = false): void {
    const now = this.ctx.currentTime;
    if (sec.algorithm !== this.currentId) {
      this.teardown();
      this.currentId = sec.algorithm;
      if (sec.algorithm !== 'OFF') {
        this.effect = this.build(sec.algorithm);
      }
    }

    const active = sec.algorithm !== 'OFF' && !sec.bypassed && this.effect !== null;
    if (!active) {
      this.dryGain.gain.setTargetAtTime(1, now, 0.012);
      this.wetGain.gain.setTargetAtTime(0, now, 0.012);
      this.outLevel.gain.setTargetAtTime(1, now, 0.012);
      this.setGraphConnected(false);
      return;
    }

    this.setGraphConnected(true);
    const wet = Math.max(0, Math.min(1, sec.mix));
    const dry = Math.cos(wet * Math.PI * 0.5);
    const wetAmt = Math.sin(wet * Math.PI * 0.5) * 0.96;
    this.dryGain.gain.setTargetAtTime(dry, now, 0.012);
    this.wetGain.gain.setTargetAtTime(wetAmt, now, 0.012);
    this.outLevel.gain.setTargetAtTime(0.25 + sec.level * 0.78, now, 0.015);

    const lp = lpfHz(sec.lpf);
    const hp = hpfHz(sec.hpf);
    this.lpfL.frequency.setTargetAtTime(lp, now, 0.02);
    this.lpfR.frequency.setTargetAtTime(lp, now, 0.02);
    this.hpfL.frequency.setTargetAtTime(hp, now, 0.02);
    this.hpfR.frequency.setTargetAtTime(hp, now, 0.02);

    setStereoWidth(this.wLL, this.wLR, this.wRL, this.wRR, sec.width, now);
    this.effect?.update(sec, now, commit, lightMode);
  }

  private teardown(): void {
    if (this.disconnectTimer !== null) {
      clearTimeout(this.disconnectTimer);
      this.disconnectTimer = null;
    }
    if (this.isConnected) {
      try {
        this.input.disconnect(this.fxIn);
        this.fxOut.disconnect(this.eqSplit);
      } catch {
        // ignore
      }
      this.isConnected = false;
    }
    if (this.effect) {
      try {
        this.effect.dispose();
      } catch {
        // ignore
      }
      this.effect = null;
    }
  }

  public dispose(): void {
    this.teardown();
    const nodes: AudioNode[] = [
      this.input,
      this.output,
      this.dryGain,
      this.wetGain,
      this.outLevel,
      this.fxIn,
      this.fxOut,
      this.eqSplit,
      this.eqMerge,
      this.hpfL,
      this.hpfR,
      this.lpfL,
      this.lpfR,
      this.widthIn,
      this.widthOut,
      this.wLL,
      this.wLR,
      this.wRL,
      this.wRR,
    ];
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
        // ignore
      }
    }
  }

  private build(id: Exclude<Rv4AlgorithmId, 'OFF'>): BuiltRv4Effect {
    const ctx = this.ctx;
    const inNode = this.fxIn;
    const outNode = this.fxOut;

    const cleanup = (nodes: AudioNode[], stops: AudioScheduledSourceNode[] = []) => {
      for (const s of stops) {
        try {
          s.stop();
        } catch {
          // ignore
        }
      }
      for (const n of nodes) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
    };

    const buildReverbCore = (kind: Rv4ImpulseKind, targetIn: AudioNode, targetOut: AudioNode) => {
      // Ping-pong dual convolver crossfade eliminates clicks when changing reverb IRs live
      const preDelay = ctx.createDelay(0.25);
      const convA = ctx.createConvolver();
      const convB = ctx.createConvolver();
      const gainA = ctx.createGain();
      const gainB = ctx.createGain();
      const masterGain = ctx.createGain();
      const baseLevel = kind === 'se' ? 0.86 : 0.74;
      gainA.gain.value = 1;
      gainB.gain.value = 0;
      masterGain.gain.value = baseLevel;

      let activeSlot: 'A' | 'B' = 'A';
      let wantedKey = '';
      let activeKey = '';
      let swapGen = 0;
      let clearTimer: ReturnType<typeof setTimeout> | null = null;
      let disposed = false;

      targetIn.connect(preDelay);
      preDelay.connect(convA);
      preDelay.connect(convB);
      convA.connect(gainA);
      convB.connect(gainB);
      gainA.connect(masterGain);
      gainB.connect(masterGain);
      masterGain.connect(targetOut);

      return {
        getIrSamples: () => {
          const activeConv = activeSlot === 'A' ? convA : convB;
          return activeConv.buffer ? activeConv.buffer.length * activeConv.buffer.numberOfChannels : 0;
        },
        update: (revTime: number, preNorm: number, damp: number, now: number, commit: boolean, lightMode: boolean) => {
          preDelay.delayTime.setTargetAtTime(0.002 + preNorm * 0.2, now, 0.025);
          const nextKey = impulseCacheKey(ctx.sampleRate, kind, revTime, damp, lightMode, false);
          if (nextKey !== wantedKey && (commit || !wantedKey)) {
            wantedKey = nextKey;
            requestImpulse(ctx, kind, revTime, damp, lightMode, false, (buf, readyKey) => {
              if (disposed || readyKey !== wantedKey || readyKey === activeKey) return;
              activeKey = readyKey;
              const gen = ++swapGen;
              if (clearTimer !== null) {
                clearTimeout(clearTimer);
                clearTimer = null;
              }
              const t = ctx.currentTime;
              if (!convA.buffer && !convB.buffer) {
                convA.buffer = buf;
                activeSlot = 'A';
                gainA.gain.setValueAtTime(1, t);
                gainB.gain.setValueAtTime(0, t);
              } else if (activeSlot === 'A') {
                convB.buffer = buf;
                activeSlot = 'B';
                gainA.gain.setTargetAtTime(0, t, 0.022);
                gainB.gain.setTargetAtTime(1, t, 0.022);
                // Free inactive convolver buffer once crossfade settles to halve reverb CPU
                clearTimer = setTimeout(() => {
                  clearTimer = null;
                  if (!disposed && gen === swapGen && activeSlot === 'B') {
                    convA.buffer = null;
                  }
                }, 180);
              } else {
                convA.buffer = buf;
                activeSlot = 'A';
                gainB.gain.setTargetAtTime(0, t, 0.022);
                gainA.gain.setTargetAtTime(1, t, 0.022);
                clearTimer = setTimeout(() => {
                  clearTimer = null;
                  if (!disposed && gen === swapGen && activeSlot === 'A') {
                    convB.buffer = null;
                  }
                }, 180);
              }
            });
          }
        },
        dispose: () => {
          disposed = true;
          if (clearTimer !== null) {
            clearTimeout(clearTimer);
            clearTimer = null;
          }
          convA.buffer = null;
          convB.buffer = null;
          try {
            targetIn.disconnect(preDelay);
          } catch {
            // ignore
          }
          cleanup([preDelay, convA, convB, gainA, gainB, masterGain]);
        },
      };
    };

    const buildStereoEcho = (modulated: boolean, targetIn: AudioNode, targetOut: AudioNode) => {
      const split = ctx.createChannelSplitter(2);
      const merge = ctx.createChannelMerger(2);
      const dL = ctx.createDelay(1.05);
      const dR = ctx.createDelay(1.05);
      const fbL = ctx.createGain();
      const fbR = ctx.createGain();
      const crossLR = ctx.createGain();
      const crossRL = ctx.createGain();
      const dampL = ctx.createBiquadFilter();
      const dampR = ctx.createBiquadFilter();
      const dcL = ctx.createBiquadFilter();
      const dcR = ctx.createBiquadFilter();
      dampL.type = 'lowpass';
      dampR.type = 'lowpass';
      dampL.frequency.value = 3400;
      dampR.frequency.value = 3400;
      dampL.Q.value = dampR.Q.value = -3; // dB: Butterworth, no resonant peak in loop
      dcL.type = 'highpass';
      dcR.type = 'highpass';
      dcL.frequency.value = 45;
      dcR.frequency.value = 45;
      dcL.Q.value = dcR.Q.value = -3;

      const stops: AudioScheduledSourceNode[] = [];
      const extra: AudioNode[] = [];
      let lfoDepthL: GainNode | null = null;
      let lfoDepthR: GainNode | null = null;

      targetIn.connect(split);
      split.connect(dL, 0);
      split.connect(dR, 1);

      dL.connect(dcL);
      dR.connect(dcR);
      dcL.connect(dampL);
      dcR.connect(dampR);
      dampL.connect(fbL);
      dampR.connect(fbR);
      dampL.connect(crossLR);
      dampR.connect(crossRL);

      fbL.connect(dL);
      crossRL.connect(dL);
      fbR.connect(dR);
      crossLR.connect(dR);

      dampL.connect(merge, 0, 0);
      dampR.connect(merge, 0, 1);
      merge.connect(targetOut);

      if (modulated) {
        const lfoL = ctx.createOscillator();
        const lfoR = ctx.createOscillator();
        lfoDepthL = ctx.createGain();
        lfoDepthR = ctx.createGain();
        lfoL.type = 'sine';
        lfoR.type = 'sine';
        lfoL.frequency.value = 0.65;
        lfoR.frequency.value = 0.78;
        lfoL.connect(lfoDepthL);
        lfoR.connect(lfoDepthR);
        lfoDepthL.connect(dL.delayTime);
        lfoDepthR.connect(dR.delayTime);
        lfoL.start();
        lfoR.start();
        stops.push(lfoL, lfoR);
        extra.push(lfoL, lfoR, lfoDepthL, lfoDepthR);
      }

      return {
        update: (timeLNorm: number, param2Norm: number, fbNorm: number, now: number) => {
          const tL = 0.025 + timeLNorm * 0.975;
          const tR = modulated ? tL * 1.18 : 0.025 + param2Norm * 0.975;
          dL.delayTime.setTargetAtTime(tL, now, 0.035);
          dR.delayTime.setTargetAtTime(Math.min(1.02, tR), now, 0.035);
          // Per RV-4 Technical Notice (page 1): keep direct + cross feedback sum safely < 0.85
          const fb = Math.min(0.82, fbNorm * 0.82);
          fbL.gain.setTargetAtTime(fb * 0.56, now, 0.02);
          fbR.gain.setTargetAtTime(fb * 0.56, now, 0.02);
          crossLR.gain.setTargetAtTime(fb * 0.26, now, 0.02);
          crossRL.gain.setTargetAtTime(fb * 0.26, now, 0.02);
          if (modulated && lfoDepthL && lfoDepthR) {
            const d = 0.0004 + param2Norm * 0.0065;
            lfoDepthL.gain.setTargetAtTime(d, now, 0.025);
            lfoDepthR.gain.setTargetAtTime(d, now, 0.025);
          }
        },
        dispose: () => {
          try {
            targetIn.disconnect(split);
          } catch {
            // ignore
          }
          cleanup([split, merge, dL, dR, fbL, fbR, crossLR, crossRL, dcL, dcR, dampL, dampR, ...extra], stops);
        },
      };
    };

    switch (id) {
      // ---- Reverbs (7) ----
      case 'HALL':
      case 'ROOM':
      case 'VOCAL':
      case 'PLATE':
      case 'LIVE':
      case 'SE_REV':
      case 'GATE': {
        const kind: Rv4ImpulseKind =
          id === 'HALL'
            ? 'hall'
            : id === 'ROOM'
            ? 'room'
            : id === 'VOCAL'
            ? 'vocal'
            : id === 'PLATE'
            ? 'plate'
            : id === 'LIVE'
            ? 'live'
            : id === 'SE_REV'
            ? 'se'
            : 'gate';
        const rev = buildReverbCore(kind, inNode, outNode);
        return {
          id,
          hasConvolver: true,
          getIrSamples: rev.getIrSamples,
          update: (s, now, commit, lightMode) => rev.update(s.time, s.param2, s.hiDamp, now, commit, lightMode),
          dispose: rev.dispose,
        };
      }

      // ---- Delays (4) ----
      case 'MONO_DELAY': {
        // Mono delay line up to 2.7 seconds, fed identically to L/R outputs.
        const sumL = ctx.createGain();
        const sumR = ctx.createGain();
        const sumBus = ctx.createGain();
        const split = ctx.createChannelSplitter(2);
        const delay = ctx.createDelay(2.8);
        const dcBlock = ctx.createBiquadFilter();
        const damp = ctx.createBiquadFilter();
        const fb = ctx.createGain();
        const merge = ctx.createChannelMerger(2);

        sumL.gain.value = 0.5;
        sumR.gain.value = 0.5;
        dcBlock.type = 'highpass';
        dcBlock.frequency.value = 45;
        dcBlock.Q.value = -3; // dB: Butterworth, no resonant peak in loop
        damp.type = 'lowpass';
        damp.frequency.value = 6000;
        damp.Q.value = -3;

        inNode.connect(split);
        split.connect(sumL, 0);
        split.connect(sumR, 1);
        sumL.connect(sumBus);
        sumR.connect(sumBus);

        sumBus.connect(delay);
        delay.connect(dcBlock);
        dcBlock.connect(damp);
        damp.connect(fb);
        fb.connect(delay);

        damp.connect(merge, 0, 0);
        damp.connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            delay.delayTime.setTargetAtTime(0.025 + s.time * 2.675, now, 0.04);
            damp.frequency.setTargetAtTime(800 + s.param2 * 11200, now, 0.025);
            fb.gain.setTargetAtTime(Math.min(0.84, s.hiDamp * 0.84), now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup([split, sumL, sumR, sumBus, delay, dcBlock, damp, fb, merge]);
          },
        };
      }

      case 'TWIN_DELAY': {
        const echo = buildStereoEcho(false, inNode, outNode);
        return {
          id,
          update: (s, now) => echo.update(s.time, s.param2, s.hiDamp, now),
          dispose: echo.dispose,
        };
      }

      case 'TRI_PARA': {
        // Three parallel delay lines (DL3a = L, DL3b = C, DL3c = R) for rhythmic patterns.
        const split = ctx.createChannelSplitter(2);
        const merge = ctx.createChannelMerger(2);
        const dA = ctx.createDelay(1.2);
        const dB = ctx.createDelay(1.2);
        const dC = ctx.createDelay(1.2);
        const fbA = ctx.createGain();
        const fbB = ctx.createGain();
        const fbC = ctx.createGain();
        const gA = ctx.createGain();
        const gBL = ctx.createGain();
        const gBR = ctx.createGain();
        const gC = ctx.createGain();
        const dampA = ctx.createBiquadFilter();
        const dampB = ctx.createBiquadFilter();
        const dampC = ctx.createBiquadFilter();
        const dcA = ctx.createBiquadFilter();
        const dcB = ctx.createBiquadFilter();
        const dcC = ctx.createBiquadFilter();
        dcA.type = dcB.type = dcC.type = 'highpass';
        dcA.frequency.value = dcB.frequency.value = dcC.frequency.value = 45;
        dcA.Q.value = dcB.Q.value = dcC.Q.value = -3;
        dampA.type = dampB.type = dampC.type = 'lowpass';
        dampA.frequency.value = dampB.frequency.value = dampC.frequency.value = 4600;
        dampA.Q.value = dampB.Q.value = dampC.Q.value = -3;
        gA.gain.value = 0.68;
        gBL.gain.value = 0.48;
        gBR.gain.value = 0.48;
        gC.gain.value = 0.68;

        const sumMono = ctx.createGain();
        const inL = ctx.createGain();
        const inR = ctx.createGain();
        inL.gain.value = 0.5;
        inR.gain.value = 0.5;

        inNode.connect(split);
        split.connect(dA, 0);
        split.connect(inL, 0);
        split.connect(inR, 1);
        inL.connect(sumMono);
        inR.connect(sumMono);
        sumMono.connect(dB);
        split.connect(dC, 1);

        dA.connect(dcA);
        dB.connect(dcB);
        dC.connect(dcC);
        dcA.connect(dampA);
        dcB.connect(dampB);
        dcC.connect(dampC);

        dampA.connect(fbA);
        fbA.connect(dA);
        dampB.connect(fbB);
        fbB.connect(dB);
        dampC.connect(fbC);
        fbC.connect(dC);

        dampA.connect(gA);
        gA.connect(merge, 0, 0);
        dampB.connect(gBL);
        dampB.connect(gBR);
        gBL.connect(merge, 0, 0);
        gBR.connect(merge, 0, 1);
        dampC.connect(gC);
        gC.connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            const tA = 0.025 + s.time * 0.675;
            const spread = 0.5 + s.param2 * 1.25;
            const tB = Math.min(1.15, tA * (0.75 * spread));
            const tC = Math.min(1.15, tA * (1.25 * spread));
            dA.delayTime.setTargetAtTime(tA, now, 0.03);
            dB.delayTime.setTargetAtTime(tB, now, 0.03);
            dC.delayTime.setTargetAtTime(tC, now, 0.03);
            const fb = Math.min(0.76, s.hiDamp * 0.74);
            fbA.gain.setTargetAtTime(fb, now, 0.02);
            fbB.gain.setTargetAtTime(fb * 0.9, now, 0.02);
            fbC.gain.setTargetAtTime(fb, now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup(
              [split, merge, inL, inR, sumMono, dA, dB, dC, fbA, fbB, fbC, gA, gBL, gBR, gC, dcA, dcB, dcC, dampA, dampB, dampC]
            );
          },
        };
      }

      case 'TRI_SERIES': {
        // Three cascaded delay stages in series (DL4a -> DL4b -> DL4c) for dense chained echoes.
        const dA = ctx.createDelay(1.1);
        const dB = ctx.createDelay(1.1);
        const dC = ctx.createDelay(1.1);
        const tapA = ctx.createGain();
        const tapB = ctx.createGain();
        const tapC = ctx.createGain();
        const dampA = ctx.createBiquadFilter();
        const dampB = ctx.createBiquadFilter();
        const dampC = ctx.createBiquadFilter();
        const dcBlock = ctx.createBiquadFilter();
        const fb = ctx.createGain();
        const merge = ctx.createChannelMerger(2);

        dcBlock.type = 'highpass';
        dcBlock.frequency.value = 45;
        dcBlock.Q.value = -3;
        dampA.type = dampB.type = dampC.type = 'lowpass';
        dampA.frequency.value = 5200;
        dampB.frequency.value = 3900;
        dampC.frequency.value = 2800;
        dampA.Q.value = dampB.Q.value = dampC.Q.value = -3;
        tapA.gain.value = 0.55;
        tapB.gain.value = 0.5;
        tapC.gain.value = 0.45;

        inNode.connect(dA);
        dA.connect(dampA);
        dampA.connect(dB);
        dB.connect(dampB);
        dampB.connect(dC);
        dC.connect(dampC);

        dampC.connect(dcBlock);
        dcBlock.connect(fb);
        fb.connect(dA);

        dampA.connect(tapA);
        dampB.connect(tapB);
        dampC.connect(tapC);
        tapA.connect(merge, 0, 0);
        tapB.connect(merge, 0, 0);
        tapB.connect(merge, 0, 1);
        tapC.connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            const tA = 0.025 + s.time * 0.675;
            const ratio = 0.65 + s.param2 * 0.7;
            dA.delayTime.setTargetAtTime(tA, now, 0.035);
            dB.delayTime.setTargetAtTime(Math.min(1.05, tA * ratio), now, 0.035);
            dC.delayTime.setTargetAtTime(Math.min(1.05, tA * ratio * 0.85), now, 0.035);
            fb.gain.setTargetAtTime(Math.min(0.72, s.hiDamp * 0.7), now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(dA);
            } catch {
              // ignore
            }
            cleanup([dA, dB, dC, dampA, dampB, dampC, dcBlock, tapA, tapB, tapC, fb, merge]);
          },
        };
      }

      // ---- Modulation & EQ (8) ----
      case 'ENSEMBLE': {
        // Classic 3-voice dense string/synth stereo ensemble using phase-offset LFOs.
        const split = ctx.createChannelSplitter(2);
        const merge = ctx.createChannelMerger(2);
        const sumL = ctx.createGain();
        const sumR = ctx.createGain();
        sumL.gain.value = 0.33;
        sumR.gain.value = 0.33;

        const delays: DelayNode[] = [];
        const lfos: OscillatorNode[] = [];
        const depths: GainNode[] = [];
        const pansL: GainNode[] = [];
        const pansR: GainNode[] = [];
        const spreadGains: [number, number][] = [
          [0.95, 0.25],
          [0.6, 0.6],
          [0.25, 0.95],
        ];
        const baseRates = [0.55, 0.78, 1.12];
        const baseDelays = [0.011, 0.017, 0.023];

        inNode.connect(split);
        for (let i = 0; i < 3; i++) {
          const d = ctx.createDelay(0.06);
          d.delayTime.value = baseDelays[i];
          const lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.value = baseRates[i];
          const dep = ctx.createGain();
          dep.gain.value = 0.0025;
          const pL = ctx.createGain();
          const pR = ctx.createGain();
          pL.gain.value = spreadGains[i][0];
          pR.gain.value = spreadGains[i][1];

          split.connect(d, i === 2 ? 1 : 0);
          lfo.connect(dep);
          dep.connect(d.delayTime);
          d.connect(pL);
          d.connect(pR);
          pL.connect(sumL);
          pR.connect(sumR);
          lfo.start();

          delays.push(d);
          lfos.push(lfo);
          depths.push(dep);
          pansL.push(pL);
          pansR.push(pR);
        }
        sumL.connect(merge, 0, 0);
        sumR.connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            const rateScale = 0.3 + s.time * 2.4;
            const depth = 0.0008 + s.param2 * 0.0042;
            for (let i = 0; i < 3; i++) {
              lfos[i].frequency.setTargetAtTime(baseRates[i] * rateScale, now, 0.02);
              depths[i].gain.setTargetAtTime(depth * (i === 1 ? 0.85 : 1), now, 0.02);
              const w = 0.3 + s.hiDamp * 0.7;
              pansL[i].gain.setTargetAtTime(spreadGains[i][0] * w + 0.5 * (1 - w), now, 0.02);
              pansR[i].gain.setTargetAtTime(spreadGains[i][1] * w + 0.5 * (1 - w), now, 0.02);
            }
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup([split, merge, sumL, sumR, ...delays, ...lfos, ...depths, ...pansL, ...pansR], lfos);
          },
        };
      }

      case 'CHORUS':
      case 'FLANGER': {
        const isFlange = id === 'FLANGER';
        const split = ctx.createChannelSplitter(2);
        const merge = ctx.createChannelMerger(2);
        const dL = ctx.createDelay(0.08);
        const dR = ctx.createDelay(0.08);
        const dampL = ctx.createBiquadFilter();
        const dampR = ctx.createBiquadFilter();
        dampL.type = dampR.type = 'lowpass';
        dampL.frequency.value = dampR.frequency.value = 7200;
        const fbL = ctx.createGain();
        const fbR = ctx.createGain();
        const lfoL = ctx.createOscillator();
        const depL = ctx.createGain();
        const depR = ctx.createGain();
        const inv = ctx.createGain();
        inv.gain.value = -1;

        lfoL.type = isFlange ? 'triangle' : 'sine';
        lfoL.connect(depL);
        lfoL.connect(inv);
        inv.connect(depR);
        depL.connect(dL.delayTime);
        depR.connect(dR.delayTime);
        lfoL.start();

        inNode.connect(split);
        split.connect(dL, 0);
        split.connect(dR, 1);
        dL.connect(dampL);
        dR.connect(dampR);
        dampL.connect(fbL);
        fbL.connect(dL);
        dampR.connect(fbR);
        fbR.connect(dR);
        dampL.connect(merge, 0, 0);
        dampR.connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            const rate = 0.08 + s.time * (isFlange ? 4.8 : 6.2);
            lfoL.frequency.setTargetAtTime(rate, now, 0.02);
            const base = isFlange ? 0.002 + s.param2 * 0.004 : 0.015 + s.param2 * 0.012;
            const depth = Math.min(base * 0.82, isFlange ? 0.0007 + s.param2 * 0.0036 : 0.001 + s.param2 * 0.0085);
            dL.delayTime.setTargetAtTime(base, now, 0.02);
            dR.delayTime.setTargetAtTime(base, now, 0.02);
            depL.gain.setTargetAtTime(depth, now, 0.02);
            depR.gain.setTargetAtTime(depth, now, 0.02);
            const fb = (isFlange ? 0.72 : 0.36) * s.hiDamp;
            fbL.gain.setTargetAtTime(fb, now, 0.02);
            fbR.gain.setTargetAtTime(isFlange ? -fb : fb, now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup([split, merge, dL, dR, dampL, dampR, fbL, fbR, lfoL, depL, depR, inv], [lfoL]);
          },
        };
      }

      case 'VIBRATO': {
        // Cyclic pitch modulation (pure stereo vibrato delay without feedback).
        const split = ctx.createChannelSplitter(2);
        const merge = ctx.createChannelMerger(2);
        const dL = ctx.createDelay(0.05);
        const dR = ctx.createDelay(0.05);
        const toneL = ctx.createBiquadFilter();
        const toneR = ctx.createBiquadFilter();
        toneL.type = toneR.type = 'lowpass';
        const lfo = ctx.createOscillator();
        const depL = ctx.createGain();
        const depR = ctx.createGain();
        const inv = ctx.createGain();
        inv.gain.value = -1;

        lfo.type = 'sine';
        lfo.connect(depL);
        lfo.connect(inv);
        inv.connect(depR);
        depL.connect(dL.delayTime);
        depR.connect(dR.delayTime);
        lfo.start();

        inNode.connect(split);
        split.connect(dL, 0);
        split.connect(dR, 1);
        dL.connect(toneL);
        dR.connect(toneR);
        toneL.connect(merge, 0, 0);
        toneR.connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            const rate = 0.8 + s.time * 7.8;
            const depth = 0.0004 + s.param2 * 0.0042;
            const base = Math.max(0.005, depth + 0.002);
            lfo.frequency.setTargetAtTime(rate, now, 0.02);
            dL.delayTime.setTargetAtTime(base, now, 0.02);
            dR.delayTime.setTargetAtTime(base, now, 0.02);
            depL.gain.setTargetAtTime(depth, now, 0.02);
            depR.gain.setTargetAtTime(depth, now, 0.02);
            const hz = 1600 + s.hiDamp * 14000;
            toneL.frequency.setTargetAtTime(hz, now, 0.02);
            toneR.frequency.setTargetAtTime(hz, now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup([split, merge, dL, dR, toneL, toneR, lfo, depL, depR, inv], [lfo]);
          },
        };
      }

      case 'PHASER':
      case 'BI_PHASE': {
        const isBi = id === 'BI_PHASE';
        const stages = isBi ? 8 : 4;
        const split = ctx.createChannelSplitter(2);
        const merge = ctx.createChannelMerger(2);
        const lfo1 = ctx.createOscillator();
        const lfo2 = isBi ? ctx.createOscillator() : null;
        const depL1 = ctx.createGain();
        const depR1 = ctx.createGain();
        const depL2 = isBi ? ctx.createGain() : null;
        const depR2 = isBi ? ctx.createGain() : null;
        const inv1 = ctx.createGain();
        inv1.gain.value = -1;
        const inv2 = isBi ? ctx.createGain() : null;
        if (inv2) inv2.gain.value = -1;
        const fbL = ctx.createGain();
        const fbR = ctx.createGain();

        lfo1.type = 'sine';
        lfo1.start();
        lfo1.connect(depL1);
        lfo1.connect(inv1);
        inv1.connect(depR1);

        const stops: AudioScheduledSourceNode[] = [lfo1];
        const extras: AudioNode[] = [];
        if (lfo2 && depL2 && depR2 && inv2) {
          lfo2.type = 'triangle';
          lfo2.start();
          lfo2.connect(depL2);
          lfo2.connect(inv2);
          inv2.connect(depR2);
          stops.push(lfo2);
          extras.push(lfo2, depL2, depR2, inv2);
        }

        const stL: BiquadFilterNode[] = [];
        const stR: BiquadFilterNode[] = [];
        for (let i = 0; i < stages; i++) {
          const a = ctx.createBiquadFilter();
          const b = ctx.createBiquadFilter();
          a.type = 'allpass';
          b.type = 'allpass';
          a.frequency.value = 880 + i * 240;
          b.frequency.value = 960 + i * 240;
          stL.push(a);
          stR.push(b);
          if (isBi && i >= 4 && depL2 && depR2) {
            depL2.connect(a.frequency);
            depR2.connect(b.frequency);
          } else {
            depL1.connect(a.frequency);
            depR1.connect(b.frequency);
          }
        }

        inNode.connect(split);
        split.connect(stL[0], 0);
        split.connect(stR[0], 1);
        for (let i = 0; i < stages - 1; i++) {
          stL[i].connect(stL[i + 1]);
          stR[i].connect(stR[i + 1]);
        }
        stL[stages - 1].connect(fbL);
        fbL.connect(stL[0]);
        stR[stages - 1].connect(fbR);
        fbR.connect(stR[0]);
        stL[stages - 1].connect(merge, 0, 0);
        stR[stages - 1].connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            const rate = 0.1 + s.time * 6.5;
            lfo1.frequency.setTargetAtTime(rate, now, 0.02);
            if (lfo2) lfo2.frequency.setTargetAtTime(rate * 0.62 + 0.08, now, 0.02);
            // Strictly keep sweep below lowest allpass center frequency (880 Hz) to avoid buzzing
            const depth = 180 + s.param2 * 480;
            depL1.gain.setTargetAtTime(depth, now, 0.02);
            depR1.gain.setTargetAtTime(depth, now, 0.02);
            if (depL2 && depR2) {
              depL2.gain.setTargetAtTime(depth * 0.85, now, 0.02);
              depR2.gain.setTargetAtTime(depth * 0.85, now, 0.02);
            }
            const fb = s.hiDamp * (isBi ? 0.62 : 0.64);
            fbL.gain.setTargetAtTime(fb, now, 0.02);
            fbR.gain.setTargetAtTime(fb, now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup([split, merge, lfo1, depL1, depR1, inv1, fbL, fbR, ...extras, ...stL, ...stR], stops);
          },
        };
      }

      case 'TREMOLO': {
        const split = ctx.createChannelSplitter(2);
        const merge = ctx.createChannelMerger(2);
        const gL = ctx.createGain();
        const gR = ctx.createGain();
        const lfo = ctx.createOscillator();
        const depL = ctx.createGain();
        const depR = ctx.createGain();
        const inv = ctx.createGain();
        inv.gain.value = -1;
        lfo.type = 'sine';
        lfo.start();
        lfo.connect(depL);
        lfo.connect(inv);
        inv.connect(depR);
        depL.connect(gL.gain);
        depR.connect(gR.gain);

        inNode.connect(split);
        split.connect(gL, 0);
        split.connect(gR, 1);
        gL.connect(merge, 0, 0);
        gR.connect(merge, 0, 1);
        merge.connect(outNode);

        let lastType: OscillatorType = 'sine';
        return {
          id,
          update: (s, now) => {
            const nextType: OscillatorType = s.hiDamp > 0.65 ? 'triangle' : 'sine';
            if (nextType !== lastType) {
              lastType = nextType;
              lfo.type = nextType;
            }
            lfo.frequency.setTargetAtTime(0.2 + s.time * 9.5, now, 0.02);
            const depth = s.param2 * 0.48;
            gL.gain.setTargetAtTime(1 - depth, now, 0.02);
            gR.gain.setTargetAtTime(1 - depth, now, 0.02);
            depL.gain.setTargetAtTime(depth, now, 0.02);
            depR.gain.setTargetAtTime(depth, now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup([split, merge, gL, gR, lfo, depL, depR, inv], [lfo]);
          },
        };
      }

      case 'EQ': {
        // Stereo 3-band EQ (LOW shelf 180 Hz, MID peak 1.2 kHz, HIGH shelf 4.5 kHz, ±12 dB).
        const split = ctx.createChannelSplitter(2);
        const merge = ctx.createChannelMerger(2);
        const mkBand = (type: BiquadFilterType, freq: number, q = 1) => {
          const f = ctx.createBiquadFilter();
          f.type = type;
          f.frequency.value = freq;
          f.Q.value = q;
          f.gain.value = 0;
          return f;
        };
        const lowL = mkBand('lowshelf', 180);
        const midL = mkBand('peaking', 1200, 1.1);
        const highL = mkBand('highshelf', 4500);
        const lowR = mkBand('lowshelf', 180);
        const midR = mkBand('peaking', 1200, 1.1);
        const highR = mkBand('highshelf', 4500);

        inNode.connect(split);
        split.connect(lowL, 0);
        lowL.connect(midL);
        midL.connect(highL);
        highL.connect(merge, 0, 0);

        split.connect(lowR, 1);
        lowR.connect(midR);
        midR.connect(highR);
        highR.connect(merge, 0, 1);
        merge.connect(outNode);

        return {
          id,
          update: (s, now) => {
            const gLow = (s.time - 0.5) * 24;
            const gMid = (s.param2 - 0.5) * 24;
            const gHigh = (s.hiDamp - 0.5) * 24;
            lowL.gain.setTargetAtTime(gLow, now, 0.02);
            lowR.gain.setTargetAtTime(gLow, now, 0.02);
            midL.gain.setTargetAtTime(gMid, now, 0.02);
            midR.gain.setTargetAtTime(gMid, now, 0.02);
            highL.gain.setTargetAtTime(gHigh, now, 0.02);
            highR.gain.setTargetAtTime(gHigh, now, 0.02);
          },
          dispose: () => {
            try {
              inNode.disconnect(split);
            } catch {
              // ignore
            }
            cleanup([split, merge, lowL, midL, highL, lowR, midR, highR]);
          },
        };
      }
    }
  }
}

export class KawaiRv4Dsp {
  public readonly input: GainNode;
  public readonly output: GainNode;
  private readonly dryMaster: GainNode;
  private readonly wetMaster: GainNode;
  private readonly fxBusIn: GainNode;
  private readonly fxBusOut: GainNode;
  private readonly padGain: GainNode;
  private readonly outGain: GainNode;
  private readonly sections: [Rv4SectionDsp, Rv4SectionDsp, Rv4SectionDsp, Rv4SectionDsp];
  private routing: Rv4RoutingMode | null = null;
  private isMasterConnected = false;
  private masterDisconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private routingTimer: ReturnType<typeof setTimeout> | null = null;
  private lightMode = false;
  private lastState: Rv4State | null = null;

  constructor(ctx: AudioContext) {
    this.input = ctx.createGain();
    this.output = ctx.createGain();
    this.dryMaster = ctx.createGain();
    this.wetMaster = ctx.createGain();
    this.fxBusIn = ctx.createGain();
    this.fxBusOut = ctx.createGain();
    this.padGain = ctx.createGain();
    this.outGain = ctx.createGain();

    this.output.channelCount = 2;
    this.output.channelCountMode = 'explicit';
    this.fxBusIn.channelCount = 2;
    this.fxBusIn.channelCountMode = 'explicit';
    this.fxBusOut.channelCount = 2;
    this.fxBusOut.channelCountMode = 'explicit';

    this.sections = [
      new Rv4SectionDsp(ctx),
      new Rv4SectionDsp(ctx),
      new Rv4SectionDsp(ctx),
      new Rv4SectionDsp(ctx),
    ];

    this.input.connect(this.dryMaster);
    this.dryMaster.connect(this.outGain);

    this.padGain.connect(this.fxBusIn);
    this.wetMaster.connect(this.outGain);
    this.outGain.connect(this.output);

    this.dryMaster.gain.value = 1;
    this.wetMaster.gain.value = 0;
    this.wireRouting('series');
  }

  private setMasterConnected(connect: boolean): void {
    if (this.masterDisconnectTimer !== null) {
      clearTimeout(this.masterDisconnectTimer);
      this.masterDisconnectTimer = null;
    }
    if (connect) {
      if (!this.isMasterConnected) {
        this.input.connect(this.padGain);
        this.fxBusOut.connect(this.wetMaster);
        this.isMasterConnected = true;
      }
      return;
    }
    if (this.isMasterConnected) {
      this.masterDisconnectTimer = setTimeout(() => {
        this.masterDisconnectTimer = null;
        try {
          this.input.disconnect(this.padGain);
          this.fxBusOut.disconnect(this.wetMaster);
        } catch {
          // ignore
        }
        this.isMasterConnected = false;
      }, 48);
    }
  }

  private wireRouting(mode: Rv4RoutingMode): void {
    if (this.routing === mode) return;
    this.routing = mode;

    try {
      this.fxBusIn.disconnect();
    } catch {
      // ignore
    }
    for (const s of this.sections) {
      try {
        s.output.disconnect();
      } catch {
        // ignore
      }
    }

    const [s1, s2, s3, s4] = this.sections;
    if (mode === 'series') {
      this.fxBusIn.connect(s1.input);
      s1.output.connect(s2.input);
      s2.output.connect(s3.input);
      s3.output.connect(s4.input);
      s4.output.connect(this.fxBusOut);
    } else if (mode === 'parallel') {
      for (const s of this.sections) {
        this.fxBusIn.connect(s.input);
        s.output.connect(this.fxBusOut);
      }
    } else if (mode === 'pair_par') {
      this.fxBusIn.connect(s1.input);
      s1.output.connect(s2.input);
      s2.output.connect(this.fxBusOut);
      this.fxBusIn.connect(s3.input);
      s3.output.connect(s4.input);
      s4.output.connect(this.fxBusOut);
    } else {
      // mix_12_34: 1 -> (2 + 3) -> 4
      this.fxBusIn.connect(s1.input);
      s1.output.connect(s2.input);
      s1.output.connect(s3.input);
      s2.output.connect(s4.input);
      s3.output.connect(s4.input);
      s4.output.connect(this.fxBusOut);
    }
  }

  public setLightMode(enabled: boolean): void {
    if (this.lightMode === enabled) return;
    this.lightMode = enabled;
    if (this.lastState) {
      this.applyState(this.lastState, true);
    }
  }

  public isLightMode(): boolean {
    return this.lightMode;
  }

  public applyState(state: Rv4State, commit = true): void {
    this.lastState = state;
    const now = this.input.context.currentTime;
    const routingChanged = this.routing !== null && this.routing !== state.routing;
    if (routingChanged && this.isMasterConnected) {
      // Wait for micro-fade to dip before rewiring nodes so topology changes stay click-free
      if (this.routingTimer !== null) {
        clearTimeout(this.routingTimer);
        this.routingTimer = null;
      }
      const nextRouting = state.routing;
      const targetOutGain = 0.45 + state.outputLevel * 0.65;
      this.outGain.gain.cancelScheduledValues(now);
      this.outGain.gain.setTargetAtTime(0.001, now, 0.003);
      this.routingTimer = setTimeout(() => {
        this.routingTimer = null;
        if (this.input.context.state === 'closed') return;
        this.wireRouting(nextRouting);
        const t = this.input.context.currentTime;
        this.outGain.gain.setTargetAtTime(targetOutGain, t, 0.014);
      }, 14);
    } else {
      this.wireRouting(state.routing);
    }
    this.padGain.gain.setTargetAtTime(state.inputPad === 'line' ? 0.72 : 1.0, now, 0.015);

    if (!state.poweredOn) {
      this.dryMaster.gain.setTargetAtTime(1, now, 0.012);
      this.wetMaster.gain.setTargetAtTime(0, now, 0.012);
      this.outGain.gain.setTargetAtTime(1, now, 0.012);
      this.setMasterConnected(false);
      return;
    }

    this.setMasterConnected(true);
    const mix = Math.max(0, Math.min(1, state.masterMix));
    const dry = 1 - mix;
    this.dryMaster.gain.setTargetAtTime(dry, now, 0.012);
    this.wetMaster.gain.setTargetAtTime(mix, now, 0.012);
    if (!routingChanged) {
      this.outGain.gain.setTargetAtTime(0.45 + state.outputLevel * 0.65, now, 0.015);
    }

    // Auto-scale parallel summing bus so 2–4 active parallel sections never clip internally
    let activeCount = 0;
    let activeReverbCount = 0;
    for (let i = 0; i < 4; i++) {
      const s = state.sections[i];
      if (!s.bypassed && s.algorithm !== 'OFF') {
        activeCount++;
        if (REVERB_ALGORITHMS.has(s.algorithm)) activeReverbCount++;
      }
    }
    const busTrim =
      state.routing === 'parallel' && activeCount > 1
        ? 1 / Math.sqrt(activeCount)
        : state.routing === 'pair_par' && activeCount >= 2
        ? 0.74
        : 1.0;
    this.fxBusOut.gain.setTargetAtTime(busTrim, now, 0.018);

    const effectiveLightMode = this.lightMode || activeReverbCount >= 2;

    for (let i = 0; i < 4; i++) {
      this.sections[i].apply(state.sections[i], commit, effectiveLightMode);
    }
  }

  public getStats(): {
    poweredOn: boolean;
    routing: Rv4RoutingMode;
    lightMode: boolean;
    activeCount: number;
    activeNames: string[];
    convolverCount: number;
    totalIrSamples: number;
    impCacheSize: number;
    impCacheHits: number;
    impCacheMisses: number;
    lastImpGenMs: number;
  } {
    let activeCount = 0;
    let convolverCount = 0;
    let totalIrSamples = 0;
    const activeNames: string[] = [];
    if (this.isMasterConnected) {
      for (let i = 0; i < this.sections.length; i++) {
        const s = this.sections[i];
        const alg = s.getActiveAlgorithm();
        if (alg) {
          activeCount++;
          activeNames.push(`FX${i + 1}:${alg}`);
        }
        if (s.hasActiveConvolver()) {
          convolverCount++;
          totalIrSamples += s.getActiveIrSamples();
        }
      }
    }
    return {
      poweredOn: this.isMasterConnected,
      routing: this.routing ?? 'series',
      lightMode: this.lightMode,
      activeCount,
      activeNames,
      convolverCount,
      totalIrSamples,
      impCacheSize: IMPULSE_CACHE.size,
      impCacheHits,
      impCacheMisses,
      lastImpGenMs,
    };
  }

  public dispose(): void {
    if (this.masterDisconnectTimer !== null) {
      clearTimeout(this.masterDisconnectTimer);
      this.masterDisconnectTimer = null;
    }
    if (this.routingTimer !== null) {
      clearTimeout(this.routingTimer);
      this.routingTimer = null;
    }
    for (const s of this.sections) s.dispose();
    try {
      this.input.disconnect();
      this.output.disconnect();
      this.dryMaster.disconnect();
      this.wetMaster.disconnect();
      this.fxBusIn.disconnect();
      this.fxBusOut.disconnect();
      this.padGain.disconnect();
      this.outGain.disconnect();
    } catch {
      // ignore
    }
    if (impWorker && impWorkerCtx === this.input.context) {
      IMPULSE_CACHE.clear();
      PENDING_IMPULSES.clear();
      try {
        impWorker.terminate();
      } catch {
        // ignore
      }
      impWorker = null;
      impWorkerCtx = null;
    }
  }
}

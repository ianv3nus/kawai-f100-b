import { KawaiVoice } from './kawaiVoice';
import type { VoiceMessage } from './kawaiParams';

declare const sampleRate: number;
declare const currentTime: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

class Kawai100FVoiceProcessor extends AudioWorkletProcessor {
  private voice: KawaiVoice | null = null;
  private alive = true;
  private blockCount = 0;
  private voicePeak = 0;
  private voiceClips = 0;
  private lastReportTime = 0;
  private lastBlockTime = 0;
  private maxBlockGapMs = 0;
  private gapAnomalies = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<VoiceMessage>) => {
      const m = event.data;
      if (m.type === 'params') {
        if (this.voice) this.voice.setParams(m.params);
        else this.voice = new KawaiVoice(sampleRate, m.params);
      } else if (m.type === 'noteOn') this.voice?.noteOn(m.midi, m.id);
      else if (m.type === 'noteOff') this.voice?.noteOff(m.id);
      else if (m.type === 'allNotesOff') this.voice?.allNotesOff();
      else if (m.type === 'bend') this.voice?.setPitchBend(m.value);
      else if (m.type === 'dispose') this.alive = false;
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const now = currentTime;
    if (this.lastBlockTime > 0) {
      const gapMs = (now - this.lastBlockTime) * 1000;
      const expectedMs = (128 / sampleRate) * 1000;
      if (gapMs > this.maxBlockGapMs) this.maxBlockGapMs = gapMs;
      if (gapMs > expectedMs * 1.5) this.gapAnomalies++;
    }
    this.lastBlockTime = now;

    const out = outputs[0]?.[0];
    if (out && this.voice) {
      this.voice.process(out, inputs[0]?.[0]);
      for (let i = 0; i < out.length; i++) {
        let s = out[i];
        if (!Number.isFinite(s)) {
          s = 0;
          out[i] = 0;
        } else if (s > 4) {
          s = 4;
          out[i] = 4;
        } else if (s < -4) {
          s = -4;
          out[i] = -4;
        }
        const a = Math.abs(s);
        if (a > this.voicePeak) this.voicePeak = a;
        if (a > 1) this.voiceClips++;
      }
    }

    this.blockCount++;
    if (now - this.lastReportTime >= 0.25) {
      this.lastReportTime = now;
      this.port.postMessage({
        type: 'diag',
        voicePeak: this.voicePeak,
        voiceClips: this.voiceClips,
        maxBlockGapMs: this.maxBlockGapMs,
        gapAnomalies: this.gapAnomalies,
        blocks: this.blockCount,
      });
      this.voicePeak = 0;
      this.voiceClips = 0;
      this.maxBlockGapMs = 0;
      this.gapAnomalies = 0;
      this.blockCount = 0;
    }

    return this.alive;
  }
}

registerProcessor('kawai-100f-voice', Kawai100FVoiceProcessor);

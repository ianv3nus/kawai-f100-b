// Zero-latency, zero-auto-makeup stereo-linked peak limiter AudioWorklet.
// Applies fixed headroom (-6 dB) and prevents output from ever exceeding -1.0 dBFS.
// Zero allocations inside process().

declare const sampleRate: number;
declare const currentTime: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

const HEADROOM_GAIN = Math.pow(10, -6 / 20); // -6.0 dB fixed headroom (no auto-makeup)
const CEILING = Math.pow(10, -1 / 20); // -1.0 dBFS = 0.891250938...

class KawaiPeakLimiterProcessor extends AudioWorkletProcessor {
  private envGain = 1.0;
  private releaseCoeff = 0.999;
  private minEnvGain = 1.0;
  private lastReportTime = 0;
  private alive = true;

  constructor() {
    super();
    // ~140 ms smooth release
    this.releaseCoeff = Math.exp(-1 / (sampleRate * 0.14));
    this.port.onmessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'dispose') {
        this.alive = false;
      }
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const input = inputs[0];
    const output = outputs[0];
    if (!output || output.length === 0) return this.alive;

    const outL = output[0];
    const outR = output[1] ?? output[0];
    const inL = input?.[0];
    const inR = input?.[1] ?? inL;

    if (!inL) {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
      return this.alive;
    }

    const len = outL.length;
    let gain = this.envGain;
    let minG = this.minEnvGain;
    const rel = this.releaseCoeff;

    for (let i = 0; i < len; i++) {
      const sL = inL[i] * HEADROOM_GAIN;
      const sR = inR[i] * HEADROOM_GAIN;
      const absL = sL >= 0 ? sL : -sL;
      const absR = sR >= 0 ? sR : -sR;
      const peak = absL > absR ? absL : absR;

      const target = peak > CEILING ? CEILING / peak : 1.0;
      if (target < gain) {
        // Instant attack to guarantee output never exceeds -1 dBFS
        gain = target;
      } else {
        // Smooth release back toward 1.0 (no auto-makeup beyond unity)
        gain = 1.0 - (1.0 - gain) * rel;
        if (gain > 0.9999) gain = 1.0;
      }

      if (gain < minG) minG = gain;

      let yL = sL * gain;
      let yR = sR * gain;
      // Hard safety rail at exact -1.0 dBFS ceiling
      if (yL > CEILING) yL = CEILING;
      else if (yL < -CEILING) yL = -CEILING;
      if (yR > CEILING) yR = CEILING;
      else if (yR < -CEILING) yR = -CEILING;

      outL[i] = yL;
      if (outR !== outL) outR[i] = yR;
    }

    this.envGain = gain;
    this.minEnvGain = minG;

    const now = currentTime;
    if (now - this.lastReportTime >= 0.25) {
      this.lastReportTime = now;
      const grDb = minG < 0.9999 ? 20 * Math.log10(minG) : 0;
      this.port.postMessage({ type: 'gr', grDb });
      this.minEnvGain = gain;
    }

    return this.alive;
  }
}

registerProcessor('kawai-peak-limiter', KawaiPeakLimiterProcessor);

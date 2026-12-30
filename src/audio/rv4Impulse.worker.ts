import { generateImpulseSamples, type Rv4ImpulseKind } from './rv4ImpulseGen';

export interface ImpulseWorkerRequest {
  sr: number;
  kind: Rv4ImpulseKind;
  revTimeNorm: number;
  hiDampNorm: number;
  lightMode: boolean;
  mono: boolean;
}

export interface ImpulseWorkerResponse {
  key: string;
  sr: number;
  length: number;
  channels: number;
  data: Float32Array[];
  genMs: number;
}

self.onmessage = (event: MessageEvent<ImpulseWorkerRequest>) => {
  const { sr, kind, revTimeNorm, hiDampNorm, lightMode, mono } = event.data;
  const result = generateImpulseSamples(sr, kind, revTimeNorm, hiDampNorm, lightMode, mono);
  const transferables = result.data.map((arr) => arr.buffer);
  const msg: ImpulseWorkerResponse = {
    key: result.key,
    sr: result.sr,
    length: result.length,
    channels: result.channels,
    data: result.data,
    genMs: result.genMs,
  };
  (self as unknown as Worker).postMessage(msg, transferables);
};

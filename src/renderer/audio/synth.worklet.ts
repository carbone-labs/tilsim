import type { ControlFrame, MeterFrame } from '../../shared/types';
import { Room, softLimit, ThereminVoice } from './theremin';

declare const sampleRate: number;
declare const currentTime: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

export type SynthCommand = { type: 'connect'; port: MessagePort } | { type: 'master'; value: number };

const SCOPE = 512;
/** Takip bu kadar susarsa (donma, kamera kopması) nota asılı kalmaz. */
const STALL_SECONDS = 0.3;

class Synth extends AudioWorkletProcessor {
  private voice = new ThereminVoice(sampleRate);
  private room = new Room(sampleRate);
  private dry = new Float32Array(128);
  private scope = new Float32Array(SCOPE);
  private scopePos = 0;
  private peak = 0;
  private power = 0;
  private count = 0;
  private master = 0;
  private masterTarget = 0.7;
  private heard = 0;
  private last: ControlFrame = { type: 'control', on: false, midi: 60, level: 0 };

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<SynthCommand>) => {
      if (data.type === 'master') this.masterTarget = data.value;
      else data.port.onmessage = ({ data: c }: MessageEvent<ControlFrame>) => {
        this.last = c;
        this.heard = currentTime;
        this.voice.set(c.on, c.midi, c.level);
      };
    };
  }

  process(_in: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0] as [Float32Array, Float32Array];
    const n = left.length;
    if (this.last.on && currentTime - this.heard > STALL_SECONDS) {
      this.last = { ...this.last, on: false };
      this.voice.set(false, this.last.midi, 0);
    }
    if (this.dry.length !== n) this.dry = new Float32Array(n);
    this.dry.fill(0);
    this.voice.render(this.dry, n);
    this.room.process(this.dry, left, right, n);
    for (let i = 0; i < n; i++) {
      this.master += 0.002 * (this.masterTarget - this.master);
      left[i] = softLimit(left[i]! * this.master);
      right[i] = softLimit(right[i]! * this.master);
      const m = (left[i]! + right[i]!) / 2;
      this.peak = Math.max(this.peak, Math.abs(left[i]!), Math.abs(right[i]!));
      this.power += m * m;
      if (this.scopePos < SCOPE) this.scope[this.scopePos++] = m;
    }
    this.count += n;
    if (this.count >= sampleRate / 40) {
      const msg: MeterFrame = { type: 'meter', peak: this.peak, rms: Math.sqrt(this.power / this.count), scope: this.scope };
      this.port.postMessage(msg);
      this.peak = this.power = this.count = this.scopePos = 0;
    }
    return true;
  }
}
registerProcessor('synth', Synth);

import { patchOf, type SoundParams } from '../../shared/instruments';
import type { ControlFrame, MeterFrame } from '../../shared/types';
import type { CastId } from '../../shared/casts';
import { midiToHz } from '../../shared/pitch';
import { CastVoice } from './casts';
import { Effects, Impact, Limiter } from './effects';
import { Voice } from './voice';

declare const sampleRate: number;
declare const currentTime: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort }

export type SynthCommand = { type: 'connect'; port: MessagePort } | { type: 'params'; params: SoundParams } | { type: 'record'; on: boolean } | { type: 'burst' } | { type: 'cast'; id: CastId };
export type SynthEvent = MeterFrame | { type: 'audio'; samples: Int16Array; last: boolean };

const SCOPE = 512;
const RECORD_CHUNK = 16384;
/** Takip bu kadar susarsa (donma, kamera kopması) nota asılı kalmaz. */
const STALL_SECONDS = 0.6;

class Synth extends AudioWorkletProcessor {
  private params: SoundParams | null = null;
  private main = new Voice(sampleRate, patchOf('theremin'));
  private held = new Voice(sampleRate, patchOf('theremin'));
  private chord = [new Voice(sampleRate, patchOf('pad')), new Voice(sampleRate, patchOf('pad'))];
  private effects = new Effects(sampleRate);
  private impact = new Impact(sampleRate);
  private casts = [new CastVoice(sampleRate), new CastVoice(sampleRate)];
  private limiter = new Limiter(sampleRate);
  private scope = new Float32Array(SCOPE);
  private scopePos = 0;
  private peak = 0; private power = 0; private count = 0;
  private master = 0;
  private heard = 0;
  private c: ControlFrame | null = null;
  private vibrato = 0;
  private tape: Int16Array | null = null;
  private tapePos = 0;

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<SynthCommand>) => {
      if (data.type === 'params') {
        if (data.params.instrument !== this.params?.instrument) {
          this.main.load(patchOf(data.params.instrument));
          this.held.load(patchOf(data.params.instrument));
          if (this.c) this.apply({ ...this.c, burst: false });
        }
        this.params = data.params;
      } else if (data.type === 'record') {
        if (data.on) { this.tape = new Int16Array(RECORD_CHUNK); this.tapePos = 0; } else this.flush(true);
      } else if (data.type === 'burst') this.impact.fire();
      else if (data.type === 'cast') this.casts.reduce((a, b) => (b.left < a.left ? b : a)).fire(data.id, midiToHz(this.c?.midi ?? 57));
      else data.port.onmessage = ({ data: c }: MessageEvent<ControlFrame>) => { this.heard = currentTime; this.apply(c); };
    };
  }

  private apply(c: ControlFrame): void {
    this.main.set(c.on, c.midi, c.level, c.velocity);
    this.held.set(c.hold !== null, c.hold ?? 60, c.level, 0.4);
    this.chord.forEach((v, i) => v.set(c.on && c.chord > 0.02, c.chordNotes[i as 0 | 1], c.level * c.chord ** 0.5, 0.2));
    if (c.burst) this.impact.fire();
    this.c = c;
  }

  private flush(last: boolean): void {
    if (!this.tape) return;
    const samples = this.tape.slice(0, this.tapePos);
    this.port.postMessage({ type: 'audio', samples, last } satisfies SynthEvent, [samples.buffer]);
    this.tapePos = 0;
    if (last) this.tape = null;
  }

  process(_in: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0] as [Float32Array, Float32Array];
    const n = left.length;
    const p = this.params;
    if (!p) return true;
    if (this.c && (this.c.on || this.c.hold !== null) && currentTime - this.heard > STALL_SECONDS) this.apply({ ...this.c, on: false, hold: null, burst: false });
    this.vibrato += 0.03 * ((this.c?.vibrato ?? 0) * p.vibrato - this.vibrato);
    this.main.render(left, right, n, 0, this.vibrato);
    this.held.render(left, right, n, 0, 0);
    for (const v of this.chord) v.render(left, right, n, 0, 0);
    this.impact.render(left, right, n);
    for (const v of this.casts) v.render(left, right, n);
    this.effects.process(left, right, n, p, this.c?.pinch ?? 0);
    const target = p.master ** 2 * 1.5;
    for (let i = 0; i < n; i++) {
      this.master += 0.002 * (target - this.master);
      left[i]! *= this.master;
      right[i]! *= this.master;
    }
    this.limiter.process(left, right, n);
    for (let i = 0; i < n; i++) {
      const l = left[i]!; const r = right[i]!;
      const m = (l + r) / 2;
      this.peak = Math.max(this.peak, Math.abs(l), Math.abs(r));
      this.power += m * m;
      if (this.scopePos < SCOPE) this.scope[this.scopePos++] = m;
      if (this.tape) {
        this.tape[this.tapePos++] = l * 32767;
        this.tape[this.tapePos++] = r * 32767;
        if (this.tapePos === RECORD_CHUNK) this.flush(false);
      }
    }
    this.count += n;
    if (this.count >= sampleRate / 40) {
      this.port.postMessage({ type: 'meter', peak: this.peak, rms: Math.sqrt(this.power / this.count), scope: this.scope } satisfies SynthEvent);
      this.peak = this.power = this.count = this.scopePos = 0;
    }
    return true;
  }
}
registerProcessor('synth', Synth);

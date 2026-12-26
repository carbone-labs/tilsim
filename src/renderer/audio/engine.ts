import type { CastId } from '../../shared/casts';
import type { SoundParams } from '../../shared/instruments';
import type { MeterFrame } from '../../shared/types';
import type { SynthCommand, SynthEvent } from './synth.worklet';
import { encodeWav } from './wav';
import workletUrl from './synth.worklet.ts?worker&url';

/** 8 GB bellekli bir bilgisayarı zorlamasın: 15 dakika, yaklaşık 170 MB. */
export const MAX_RECORD_SECONDS = 900;

export class AudioEngine {
  onMeter: (m: MeterFrame) => void = () => undefined;
  onTake: () => void = () => undefined;
  private chunks: Int16Array[] = [];
  private player: AudioBufferSourceNode | null = null;
  recording = false;
  startedAt = 0;

  private constructor(readonly ctx: AudioContext, private node: AudioWorkletNode) {
    node.port.onmessage = ({ data }: MessageEvent<SynthEvent>) => {
      if (data.type === 'meter') this.onMeter(data);
      else {
        this.chunks.push(data.samples);
        if (data.last) this.onTake();
      }
    };
  }

  static async start(): Promise<AudioEngine> {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    await ctx.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(ctx, 'synth', { numberOfInputs: 0, outputChannelCount: [2] });
    node.connect(ctx.destination);
    void ctx.resume();
    return new AudioEngine(ctx, node);
  }

  private send(c: SynthCommand, transfer: Transferable[] = []) { this.node.port.postMessage(c, transfer); }
  connect(port: MessagePort) { this.send({ type: 'connect', port }, [port]); }
  setParams(params: SoundParams) { this.send({ type: 'params', params: { ...params } }); }
  cast(id: CastId) { this.send({ type: 'cast', id }); }
  burst() { this.send({ type: 'burst' }); }
  async setOutput(id: string) { await (this.ctx as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(id); }

  record(on: boolean): void {
    if (on === this.recording) return;
    this.recording = on;
    if (on) { this.stop(); this.chunks = []; this.startedAt = performance.now(); }
    this.send({ type: 'record', on });
  }
  get takeSeconds() { return this.chunks.reduce((s, c) => s + c.length, 0) / 2 / this.ctx.sampleRate; }
  get playing() { return !!this.player; }
  play(done: () => void): void {
    this.stop();
    const frames = this.chunks.reduce((s, c) => s + c.length / 2, 0);
    if (!frames) return;
    const buffer = this.ctx.createBuffer(2, frames, this.ctx.sampleRate);
    const [l, r] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    let at = 0;
    for (const c of this.chunks) for (let i = 0; i < c.length; i += 2) { l[at] = c[i]! / 32768; r[at++] = c[i + 1]! / 32768; }
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(this.ctx.destination);
    node.onended = () => { if (this.player === node) this.player = null; done(); };
    node.start();
    this.player = node;
  }
  stop(): void { this.player?.stop(); this.player = null; }
  wav() { return encodeWav(this.chunks, this.ctx.sampleRate); }
}

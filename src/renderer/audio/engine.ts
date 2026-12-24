import type { MeterFrame } from '../../shared/types';
import type { SynthCommand } from './synth.worklet';
import workletUrl from './synth.worklet.ts?worker&url';

export class AudioEngine {
  onMeter: (m: MeterFrame) => void = () => undefined;
  private constructor(private ctx: AudioContext, private node: AudioWorkletNode) {
    node.port.onmessage = ({ data }: MessageEvent<MeterFrame>) => this.onMeter(data);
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
  setMaster(value: number) { this.send({ type: 'master', value: value ** 2 }); }
  async setOutput(id: string) { await (this.ctx as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId(id); }
  get outputLatencyMs() { return (this.ctx.baseLatency + this.ctx.outputLatency) * 1000; }
}

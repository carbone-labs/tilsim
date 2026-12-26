import type { SignId } from './casts';

export interface Point { x: number; y: number; z: number }
export type Side = 'left' | 'right';
export type Shape = 'open' | 'fist' | 'two' | 'point';

export interface TrackedHand { side: Side; landmarks: Point[]; palm: Point; at?: number }

export interface HandState extends TrackedHand {
  shape: Shape;
  open: number;
  pinch: number;
  tilt: number;
}

export interface CastEvent { sign: SignId; side: Side; x: number; y: number; size: number; paths: Strokes }
export type Strokes = Partial<Record<Side, [number, number][]>>;

export type ScaleId = 'chromatic' | 'major' | 'minor' | 'harmonic' | 'pentatonic' | 'blues' | 'hicaz';
export interface PlayConfig { lowMidi: number; octaves: number; swap: boolean; root: number; scale: ScaleId; snap: number; draw?: DrawMode; mouth?: number }
export type DrawMode = 'mouth' | 'finger'
export type PlayRange = Pick<PlayConfig, 'lowMidi' | 'octaves'>;

export interface ControlFrame {
  type: 'control'; on: boolean; midi: number; level: number;
  velocity: number;
  pinch: number; vibrato: number;
  hold: number | null;
  chord: number; chordNotes: [number, number];
  burst: boolean;
  locked: boolean;
}

export interface TrackFrame { type: 'frame'; hands: HandState[]; control: ControlFrame; casts: CastEvent[]; strokes: Strokes; missed: SignId | null; mouth: { open: boolean; seen: boolean; amount: number } | null; stepMs: number; modelMs: number; fps: number }
export type TrackerEvent = TrackFrame | { type: 'ready'; delegate: 'GPU' | 'CPU' } | { type: 'error'; message: string };

export interface MeterFrame { type: 'meter'; peak: number; rms: number; scope: Float32Array }

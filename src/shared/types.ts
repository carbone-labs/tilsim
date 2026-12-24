export interface Point { x: number; y: number; z: number }
export type Side = 'left' | 'right';

/** Aynalanmış (sahnede görülen) düzlemde bir el. x sağa, y aşağı, 0..1. */
export interface TrackedHand { side: Side; landmarks: Point[]; palm: Point }

export interface PlayRange { lowMidi: number; octaves: number }

/** Takip worker'ından doğrudan ses işlemcisine giden tek mesaj türü. */
export interface ControlFrame { type: 'control'; on: boolean; midi: number; level: number }

export interface TrackFrame {
  type: 'frame'; hands: TrackedHand[]; control: ControlFrame;
  inferMs: number; fps: number;
}
export type TrackerEvent = TrackFrame | { type: 'ready'; delegate: 'GPU' | 'CPU' } | { type: 'error'; message: string };

export interface MeterFrame { type: 'meter'; peak: number; rms: number; scope: Float32Array }

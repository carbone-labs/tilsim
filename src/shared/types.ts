import type { SignId } from './casts';

export interface Point { x: number; y: number; z: number }
export type Side = 'left' | 'right';
export type Shape = 'open' | 'fist' | 'two' | 'point';

/** Aynalanmış (sahnede görülen) düzlemde bir el. x sağa, y aşağı, 0..1. */
export interface TrackedHand { side: Side; landmarks: Point[]; palm: Point; /** Parmakların okunduğu karenin zamanı; ara karelerde el yalnızca taşınır. */ at?: number }

export interface HandState extends TrackedHand {
  shape: Shape;
  /** Parmakların açıklığı, 0 yumruk, 1 açık. */
  open: number;
  /** Başparmak ve işaret parmağının kapanması, 0 ayrık, 1 değiyor. */
  pinch: number;
  /** Vibrato miktarı olarak el eğimi, 0..1. */
  tilt: number;
}

/** Havada yapılan büyü işaretleri: altısı çizilir, ikisi el hareketidir. */
export interface CastEvent { sign: SignId; side: Side; /** Sahnedeki merkez ve boy; boy kadraj yüksekliğine orandır. */ x: number; y: number; size: number; paths: Strokes }
export type Strokes = Partial<Record<Side, [number, number][]>>;

export type ScaleId = 'chromatic' | 'major' | 'minor' | 'harmonic' | 'pentatonic' | 'blues' | 'hicaz';
export interface PlayConfig { lowMidi: number; octaves: number; swap: boolean; root: number; scale: ScaleId; snap: number; /** Çizim ne zaman başlar: ağız açılınca (varsayılan) ya da tek işaret parmağıyla. */ draw?: DrawMode; /** Ağzın açık sayıldığı oran. */ mouth?: number }
export type DrawMode = 'mouth' | 'finger'
export type PlayRange = Pick<PlayConfig, 'lowMidi' | 'octaves'>;

/** Takip worker'ından doğrudan ses işlemcisine giden tek mesaj türü. */
export interface ControlFrame {
  type: 'control'; on: boolean; midi: number; level: number;
  /** Elin açılma hızı: 0 yumuşak, 1 sert başlangıç. */
  velocity: number;
  pinch: number; vibrato: number;
  /** İki parmakla tutulan nota. */
  hold: number | null;
  /** İki avuç arasında büyüyen akor ve onun sesleri. */
  chord: number; chordNotes: [number, number];
  /** Yalnızca vurgunun olduğu karede true. */
  burst: boolean;
  /** Sol yumrukla kilitlenmiş ses yüksekliği. */
  locked: boolean;
}

export interface TrackFrame { type: 'frame'; hands: HandState[]; control: ControlFrame; casts: CastEvent[]; strokes: Strokes; /** Çizilip okunamayan işaretin en yakını. */ missed: SignId | null; mouth: { open: boolean; seen: boolean; amount: number } | null; /** Bir kamera karesinin işlenme süresi. */ stepMs: number; /** Modelin parmakları çözme süresi. */ modelMs: number; fps: number }
export type TrackerEvent = TrackFrame | { type: 'ready'; delegate: 'GPU' | 'CPU' } | { type: 'error'; message: string };

export interface MeterFrame { type: 'meter'; peak: number; rms: number; scope: Float32Array }

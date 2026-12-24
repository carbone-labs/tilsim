import '@fontsource/ibm-plex-sans-condensed/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-ext-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-ext-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-300.css';
import './ui/style.css';
import type { MeterFrame, TrackerEvent, TrackFrame } from '../shared/types';
import { describe, FIELD, midiToHz, midiToX } from '../shared/pitch';
import { AudioEngine } from './audio/engine';
import { loadSettings, saveSettings } from './settings';
import { Stage } from './stage/stage';
import { classify, frameStream, openCamera, type CameraProblem } from './tracking/camera';
import type { TrackerCommand } from './tracking/track.worker';
import { type Key, type Lang, setLang, t } from './ui/i18n';

declare global { interface Window { desktop: { openCameraSettings(): Promise<void> } } }

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const settings = loadSettings();
const range = () => ({ lowMidi: settings.lowMidi, octaves: settings.octaves });

const video = document.createElement('video');
video.muted = true;
video.playsInline = true;
const stage = new Stage($<HTMLCanvasElement>('#view'), video);
const worker = new Worker(new URL('./tracking/track.worker.ts', import.meta.url), { type: 'module' });
const command = (c: TrackerCommand, transfer: Transferable[] = []) => worker.postMessage(c, transfer);

let audio: AudioEngine | null = null;
let trackerReady = false;
let problem: CameraProblem | 'tracker' | null = null;
let live = false;
let latest: TrackFrame | null = null;
let meter: MeterFrame = { type: 'meter', peak: 0, rms: 0, scope: new Float32Array(512) };
let peakHold = 0;
let scopeGain = 1;
let media: MediaStream | null = null;

function persist() { saveSettings(settings); }

/* ---- Kamera ---- */
let opening = 0;
async function startCamera(): Promise<void> {
  const attempt = ++opening;
  live = false;
  latest = null;
  media?.getTracks().forEach((k) => k.stop());
  media = null;
  try {
    const stream = await openCamera(settings.cameraId);
    if (attempt !== opening) return stream.getTracks().forEach((k) => k.stop());
    media = stream;
    const track = stream.getVideoTracks()[0]!;
    track.onended = () => attempt === opening && fail('none');
    video.srcObject = stream;
    await video.play();
    if (attempt !== opening) return;
    stage.attach();
    const frames = frameStream(track.clone());
    command({ type: 'frames', stream: frames }, [frames as unknown as Transferable]);
    live = true;
    if (problem !== 'tracker') problem = null;
    paintProblem();
    await listDevices();
    $<HTMLSelectElement>('#camera').value = track.getSettings().deviceId ?? '';
  } catch (e) {
    if (attempt === opening) fail(classify(e));
  }
}
function fail(p: NonNullable<typeof problem>) {
  problem = p;
  live = false;
  latest = null;
  paintProblem();
}
function paintProblem() {
  const box = $('#blocked');
  box.hidden = !problem;
  if (!problem) return;
  box.querySelector('h2')!.textContent = t(`${problem}Title` as Key);
  box.querySelector('p')!.textContent = t(`${problem}Body` as Key);
  $('#retry').hidden = problem === 'tracker';
  $('#open-settings').hidden = problem !== 'denied';
}

/* ---- Aygıt listeleri ---- */
function fill(select: HTMLSelectElement, items: { value: string; label: string }[], value: string) {
  select.replaceChildren(...items.map((i) => new Option(i.label, i.value)));
  select.value = items.some((i) => i.value === value) ? value : (items[0]?.value ?? '');
}
async function listDevices() {
  const all = await navigator.mediaDevices.enumerateDevices();
  const cams = all.filter((d) => d.kind === 'videoinput').map((d, i) => ({ value: d.deviceId, label: d.label || `${t('camera')} ${i + 1}` }));
  fill($('#camera'), cams.length ? cams : [{ value: '', label: t('noneTitle') }], settings.cameraId);
  $<HTMLSelectElement>('#camera').disabled = !cams.length;
  const outs = all.filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
  fill($('#output'), [{ value: '', label: t('defaultOutput') }, ...outs.map((d, i) => ({ value: d.deviceId, label: d.label || `${t('output')} ${i + 1}` }))], settings.outputId);
}
navigator.mediaDevices.addEventListener('devicechange', () => {
  void listDevices();
  if (problem === 'none') void startCamera();
});

/* ---- Ölçekler ---- */
const levelToY = (level: number) => stage.toView(0, FIELD.bottom - level * (FIELD.bottom - FIELD.top)).y;
function paintScales() {
  const span = settings.octaves * 12;
  const scale = $('#ruler .scale');
  scale.replaceChildren();
  for (let i = 0; i <= span; i++) {
    const midi = settings.lowMidi + i;
    const { name, octave, pc } = describe(midi, settings.naming);
    const natural = !name.includes('♯');
    const tick = document.createElement('i');
    tick.dataset.midi = String(midi);
    tick.className = pc === 0 ? 'root' : natural ? 'natural' : 'sharp';
    if (i === 0) tick.classList.add('first');
    if (i === span) tick.classList.add('last');
    if (natural && (settings.octaves < 4 || pc === 0 || pc === 7)) {
      const label = document.createElement('span');
      label.textContent = pc === 0 ? `${name}${octave}` : name;
      tick.append(label);
    }
    scale.append(tick);
  }
  placeTicks();
}
function placeTicks() {
  // Cetvel ve seviye ölçeği sahnenin kırpılmış hâline hizalanır; ibreyle el aynı çizgide kalır.
  const box = $('#stage').getBoundingClientRect();
  const ruler = $('#ruler');
  ruler.style.setProperty('--x', `${box.left}px`);
  ruler.style.setProperty('--w', `${box.width}px`);
  const ticks = $('#level-rail .ticks');
  ticks.style.top = `${levelToY(1) * 100}%`;
  ticks.style.bottom = `${(1 - levelToY(0)) * 100}%`;
  for (const el of document.querySelectorAll<HTMLElement>('#ruler .scale i')) {
    el.style.left = `${stage.toView(midiToX(Number(el.dataset.midi), range()), 0).x * 100}%`;
  }
}
new ResizeObserver(() => requestAnimationFrame(placeTicks)).observe($('#stage'));
$('#level-rail .ticks').replaceChildren(...Array.from({ length: 21 }, (_, i) => {
  const el = document.createElement('i');
  if (i % 5 === 0) el.className = 'major';
  return el;
}));

/* ---- Çizim döngüsü ---- */
const el = {
  note: $('#note'), octave: $('#octave'), detail: $('#detail'), hint: $('#hint'), status: $('#status'), readout: $('#readout'),
  pitch: $('#pitch-line'), level: $('#level-line'), needle: $('#ruler .needle'), pointer: $('#level-rail .pointer'),
  bar: $('#meter i'), hold: $('#meter b'),
};
const text = (node: HTMLElement, s: string) => { if (node.textContent !== s) node.textContent = s; };
const scopeCanvas = $<HTMLCanvasElement>('#scope');
const g = scopeCanvas.getContext('2d')!;
let shownX = 0.5;
let shownY = 0.5;
let lastStage = 0;

function paintOutput() {
  const db = (v: number) => Math.max(0, 1 + (20 * Math.log10(v + 1e-9)) / 54);
  peakHold = Math.max(meter.peak, peakHold * 0.985);
  el.bar.style.transform = `scaleY(${db(meter.rms * Math.SQRT2)})`;
  el.hold.style.bottom = `${db(peakHold) * 100}%`;
  const { width: w, height: h } = scopeCanvas;
  g.clearRect(0, 0, w, h);
  g.strokeStyle = '#33352f';
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  // Yükselen sıfır geçişinden başlat: dalga ekranda durur.
  const s = meter.scope;
  let start = 0;
  while (start < 200 && !(s[start]! <= 0 && s[start + 1]! > 0)) start++;
  if (start === 200) start = 0;
  // Dikey ölçek sese göre uyarlanır, ama gürültüyü büyütmesin diye en çok 8 kat.
  scopeGain += (Math.min(8, 0.8 / Math.max(0.02, meter.peak)) - scopeGain) * 0.1;
  g.strokeStyle = '#c59a4e';
  g.lineWidth = 2;
  g.beginPath();
  for (let i = 0; i < 300; i++) g.lineTo((i / 299) * w, h / 2 - (s[start + i] ?? 0) * scopeGain * h * 0.48);
  g.stroke();
}

function frame(now: number) {
  requestAnimationFrame(frame);
  // Kamera yeni kare vermediyse aynı görüntüyü yeniden çizip ekran kartını takipten çalma.
  if (stage.hasNewFrame() || now - lastStage > 100) { stage.render(now / 1000, live); lastStage = now; }
  if (!$('#setup').hidden) paintOutput();
  const c = latest?.control;
  const right = latest?.hands.find((h) => h.side === 'right');
  const left = latest?.hands.find((h) => h.side === 'left');
  document.body.classList.toggle('playing', !!right);
  el.level.classList.toggle('on', !!left);
  if (c && right) {
    const target = stage.toView(midiToX(c.midi, range()), 0).x;
    shownX += (target - shownX) * 0.45;
    const n = describe(c.midi, settings.naming);
    text(el.note, n.name.replace('♯', ''));
    el.note.classList.toggle('sharp', n.name.includes('♯'));
    text(el.octave, String(n.octave));
    text(el.detail, `${n.cents >= 0 ? '+' : '−'}${Math.abs(n.cents)} cent   ${midiToHz(c.midi).toFixed(1)} Hz   ${t('level')} ${Math.round(c.level * 100)}`);
  }
  if (c) shownY += (levelToY(c.level) - shownY) * 0.45;
  el.pitch.style.left = el.needle.style.left = `${shownX * 100}%`;
  el.level.style.top = el.pointer.style.top = `${shownY * 100}%`;
  text(el.hint, problem ? '' : !trackerReady ? t('loading') : !live ? t('starting') : !right ? t('noHands') : !left ? t('addLeft') : '');
  text(el.status, latest && live ? `${latest.fps.toFixed(0)} ${t('frames')}   ${latest.inferMs.toFixed(0)} ${t('perFrame')}` : '');
}

/* ---- Denetimler ---- */
function sendConfig() { command({ type: 'config', range: range(), swap: settings.swap }); }
function applyLanguage() {
  setLang(settings.lang);
  const names = Array.from({ length: 25 }, (_, i) => 36 + i);
  fill($('#low'), names.map((m) => { const n = describe(m, settings.naming); return { value: String(m), label: `${n.name}${n.octave}` }; }), String(settings.lowMidi));
  paintScales();
  paintProblem();
  void listDevices();
}
function toggleSetup(open = !settings.setupOpen) {
  $('#setup').hidden = !open;
  $('#toggle-setup').setAttribute('aria-expanded', String(open));
  settings.setupOpen = open;
  persist();
}
function bind<T extends HTMLInputElement | HTMLSelectElement>(sel: string, apply: (e: T) => void) {
  const node = $<T>(sel);
  node.addEventListener(node.matches('[type=range]') ? 'input' : 'change', () => { apply(node); persist(); });
}
bind<HTMLSelectElement>('#camera', (e) => { settings.cameraId = e.value; void startCamera(); });
bind<HTMLSelectElement>('#output', (e) => {
  settings.outputId = e.value;
  audio?.setOutput(e.value).catch(() => { settings.outputId = ''; persist(); void listDevices(); });
});
bind<HTMLSelectElement>('#low', (e) => { settings.lowMidi = Number(e.value); sendConfig(); paintScales(); });
bind<HTMLSelectElement>('#octaves', (e) => { settings.octaves = Number(e.value); sendConfig(); paintScales(); });
bind<HTMLInputElement>('#swap', (e) => { settings.swap = e.checked; sendConfig(); });
bind<HTMLInputElement>('#fader', (e) => { settings.master = Number(e.value); audio?.setMaster(settings.master); });
bind<HTMLSelectElement>('#lang', (e) => { settings.lang = e.value as Lang; applyLanguage(); });
bind<HTMLSelectElement>('#naming', (e) => { settings.naming = e.value as typeof settings.naming; applyLanguage(); });
$('#toggle-setup').addEventListener('click', () => toggleSetup());
$('#retry').addEventListener('click', () => void startCamera());
$('#open-settings').addEventListener('click', () => void window.desktop.openCameraSettings());
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.altKey && !(e.target instanceof HTMLSelectElement)) toggleSetup();
});

/* ---- Başlangıç ---- */
worker.onmessage = ({ data }: MessageEvent<TrackerEvent>) => {
  if (data.type === 'frame') { if (live) latest = data; }
  else if (data.type === 'ready') { trackerReady = true; document.body.dataset.delegate = data.delegate; }
  else { console.error('takip:', data.message); fail('tracker'); }
};
worker.onerror = (e) => { console.error('takip worker:', e.message); fail('tracker'); };

async function boot() {
  $<HTMLSelectElement>('#lang').value = settings.lang;
  $<HTMLSelectElement>('#naming').value = settings.naming;
  $<HTMLSelectElement>('#octaves').value = String(settings.octaves);
  $<HTMLInputElement>('#swap').checked = settings.swap;
  $<HTMLInputElement>('#fader').value = String(settings.master);
  applyLanguage();
  toggleSetup(settings.setupOpen);
  requestAnimationFrame(frame);

  const channel = new MessageChannel();
  command({ type: 'init', base: new URL('.', location.href).href, audio: channel.port1, delegate: localStorage.getItem('delegate') === 'CPU' ? 'CPU' : 'GPU' }, [channel.port1]);
  sendConfig();
  const camera = startCamera();
  audio = await AudioEngine.start();
  audio.connect(channel.port2);
  audio.setMaster(settings.master);
  audio.onMeter = (m) => (meter = m);
  await camera;
  if (settings.outputId) await audio.setOutput(settings.outputId).catch(() => undefined);
}
void boot();

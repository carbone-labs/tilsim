import '@fontsource/ibm-plex-sans-condensed/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-ext-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-ext-500.css';
import '@fontsource/grenze/latin-300.css';
import '@fontsource/grenze/latin-400.css';
import '@fontsource/grenze/latin-ext-400.css';
import './ui/style.css';
import { PATCHES } from '../shared/instruments';
import { BOUND, nextChoice, resolveSpell, SPELL_CHOICES, type SpellChoice } from '../shared/spells';
import { CAST_CHOICES, type CastChoice, SIGNS, type SignId, trace } from '../shared/casts';
import { inScale, SCALES } from '../shared/scales';
import type { CastEvent, HandState, MeterFrame, ScaleId, TrackerEvent, TrackFrame } from '../shared/types';
import { describe, FIELD, midiToHz, midiToX } from '../shared/pitch';
import { AudioEngine, MAX_RECORD_SECONDS } from './audio/engine';
import { DEFAULTS, limitsOf, loadSettings, type NumberKey, type QualityChoice, saveSettings } from './settings';
import { type Quality, Stage } from './stage/stage';
import { classify, frameStream, openCamera, type CameraProblem } from './tracking/camera';
import type { TrackerCommand } from './tracking/track.worker';
import { Knob, NoteWheel, soundList } from './ui/controls';
import { type Key, type Lang, setLang, t } from './ui/i18n';

declare global { interface Window { desktop: { openCameraSettings(): Promise<void>; saveWav(name: string, bytes: Uint8Array): Promise<'saved' | 'cancelled' | 'failed'> } } }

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

let saving = 0;
function persist() { clearTimeout(saving); saving = window.setTimeout(() => saveSettings(settings), 150); }

/* ---- Kamera ---- */
let opening = 0;
async function startCamera(): Promise<void> {
  const attempt = ++opening;
  live = false;
  latest = null;
  stage.setHands([], performance.now() / 1000);
  stage.setStrokes({});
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
  stage.setHands([], performance.now() / 1000);
  stage.setStrokes({});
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
    if (inScale(midi, settings.root, settings.scale)) tick.classList.add('in');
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
  pitch: $('#pitch-line'), needle: $('#ruler .needle'), pointer: $('#level-rail .pointer'), gLeft: $('#g-left'), gRight: $('#g-right'), gMouth: $('#g-mouth'), lip: $('#lip i'), take: $('#take'),
  bar: $('#meter i'), hold: $('#meter b'),
};
const text = (node: HTMLElement, s: string) => { if (node.textContent !== s) node.textContent = s; };
const scopeCanvas = $<HTMLCanvasElement>('#scope');
const g = scopeCanvas.getContext('2d')!;
let shownX = 0.5;
let shownY = 0.5;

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

function gestureName(h: HandState | undefined, locked: boolean, hold: boolean): string {
  if (!h) return t(hold ? 'held' : 'gNone');
  if (h.shape === 'point') return t('gPoint');
  if (h.shape === 'fist') return t(locked ? 'gLocked' : 'gFist');
  if (h.shape === 'two') return t('gTwo');
  if (h.pinch > 0.35) return t('gPinch');
  return t(h.tilt > 0.15 && h.side === 'right' ? 'gTilt' : 'gOpen');
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

let failedFrames = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  judgeSpeed(now);
  const c = latest?.control;
  const right = latest?.hands.find((h) => h.side === 'right');
  const left = latest?.hands.find((h) => h.side === 'left');
  const span = settings.octaves * 12;
  const sounding = !!c && (c.on || c.hold !== null);
  const midi = c ? (c.on ? c.midi : (c.hold ?? c.midi)) : 60;
  try {
    stage.render(now / 1000, live, { pitch: (midi - settings.lowMidi) / span, level: c?.level ?? 0.5, energy: Math.min(1, meter.rms * 3.2), note: midi }, c?.chord ?? 0);
  } catch (e) { if (!failedFrames++) console.error('sahne:', e); }
  if (settings.panels) paintOutput();
  document.body.classList.toggle('playing', sounding);
  if (c && sounding) {
    shownX += (stage.toView(midiToX(midi, range()), 0).x - shownX) * 0.45;
    const n = describe(midi, settings.naming);
    text(el.note, n.name.replace('♯', ''));
    el.note.classList.toggle('sharp', n.name.includes('♯'));
    text(el.octave, String(n.octave));
    text(el.detail, `${n.cents >= 0 ? '+' : '−'}${Math.abs(n.cents)} cent   ${midiToHz(midi).toFixed(1)} Hz   ${t('level')} ${Math.round(c.level * 100)}`);
  }
  if (settings.panels) wheel.point(sounding ? midi : null);
  if (c) shownY += (levelToY(c.level) - shownY) * 0.45;
  el.pitch.style.left = el.needle.style.left = `${shownX * 100}%`;
  el.pointer.style.top = `${shownY * 100}%`;
  text(el.gLeft, live ? gestureName(left, true, false) : '');
  text(el.gRight, live ? gestureName(right, false, c?.hold != null) : '');
  const shown = now < announceUntil;
  el.hint.classList.toggle('cast', shown);
  const mouth = live ? latest?.mouth : null;
  text(el.gMouth, !mouth ? '' : t(!mouth.seen && !mouth.open ? 'gNone' : mouth.open ? 'mouthOpen' : 'mouthClosed'));
  if (settings.panels) { el.lip.style.transform = `scaleX(${Math.min(1, (mouth?.amount ?? 0) / 0.7)})`; el.lip.classList.toggle('on', !!mouth?.open); }
  text(el.hint, problem ? '' : shown ? announced : mouth?.open ? t('writing') : !trackerReady || stage.warming ? t('loading') : !live ? t('starting') : !right && c?.hold == null ? t('noHands') : right?.shape === 'fist' ? t('openHand') : '');
  text(el.status, latest && live ? `${latest.fps.toFixed(0)} ${t('frames')}   ${latest.stepMs.toFixed(0)} ${t('perFrame')}   ${latest.modelMs.toFixed(0)} ${t('perModel')}` : '');
  if (audio?.recording) {
    const seconds = (now - audio.startedAt) / 1000;
    text(el.take, clock(seconds));
    if (seconds >= MAX_RECORD_SECONDS) toggleRecord();
  }
}

/* ---- Denetimler ---- */
function sendConfig() {
  const { lowMidi, octaves, swap, root, scale, snap, draw, mouth } = settings;
  command({ type: 'config', config: { lowMidi, octaves, swap, root, scale, snap, draw, mouth } });
}
let autoQuality: Quality = 'medium';
let slowness = 16;
let drawnAt = 0;
/** Takip işlemcide, çizim ekran kartında döner. Çizim kare kaçırmaya başlarsa kalite bir kez iner; ileri geri zıplamasın diye kendiliğinden çıkmaz. */
function judgeSpeed(now: number) {
  const dt = now - drawnAt;
  drawnAt = now;
  if (dt > 250 || stage.warming || !latest) return; // Arka planda ya da yüklenirken geçen süre ölçü değildir.
  slowness += 0.01 * (dt - slowness);
  if (settings.quality === 'auto' && autoQuality !== 'low' && slowness > 21) { autoQuality = 'low'; applySpell(); }
}
function applySpell() {
  const before = stage.settings.quality;
  stage.settings = { left: resolveSpell(settings.spellLeft, settings.instrument), right: resolveSpell(settings.spellRight, settings.instrument), power: settings.spellPower, size: settings.spellSize, sparks: settings.sparks, light: settings.light, quality: settings.quality === 'auto' ? autoQuality : settings.quality };
  if (before !== stage.settings.quality) stage.build();
}
const percent = (v: number) => `%${Math.round(v * 100)}`;
const formats: Partial<Record<NumberKey, (v: number) => string>> = {
  cutoff: (v) => { const hz = 60 * 300 ** v; return hz >= 1000 ? `${(hz / 1000).toFixed(1)} kHz` : `${Math.round(hz)} Hz`; },
  delayTime: (v) => `${Math.round(v * 1000)} ms`,
};
const knobs = new Map<NumberKey, Knob>();
for (const host of document.querySelectorAll<HTMLElement>('[data-knobs]')) {
  for (const key of host.dataset.knobs!.split(' ') as NumberKey[]) {
    const knob = new Knob(limitsOf(key), DEFAULTS[key], formats[key] ?? percent, (v) => {
      settings[key] = v;
      if (key === 'snap') sendConfig();
      else if (key.startsWith('spell') || key === 'sparks' || key === 'light') applySpell();
      else audio?.setParams(settings);
      persist();
    });
    knob.set(settings[key]);
    knobs.set(key, knob);
    host.append(knob.el);
  }
}
const wheel = new NoteWheel((pc) => { settings.root = pc; applyScale(); persist(); });
$('#wheel').append(wheel.el);
function applyScale() {
  wheel.paint(Array.from({ length: 12 }, (_, i) => describe(60 + i, settings.naming).name), (pc) => inScale(pc, settings.root, settings.scale), settings.root);
  sendConfig();
  paintScales();
}
function pickSound(id: typeof settings.instrument) {
  settings.instrument = id;
  audio?.setParams(settings);
  applySpell();
  paintSpells();
  for (const b of document.querySelectorAll<HTMLElement>('#sounds button')) b.setAttribute('aria-checked', String(b.dataset.id === id));
  persist();
}
/** Büyü eşleme tablosu: satırlar büyüler, sütunlar eller. */
function buildSpells() {
  $('#spells').replaceChildren(...SPELL_CHOICES.map((choice) => {
    const row = document.createElement('div');
    row.className = 'row';
    const name = document.createElement('span');
    row.append(name);
    for (const key of ['spellLeft', 'spellRight'] as const) {
      const pin = document.createElement('input');
      Object.assign(pin, { type: 'radio', name: key, value: choice });
      pin.setAttribute('aria-label', `${t(key === 'spellLeft' ? 'leftHand' : 'rightHand')}: ${t(choice)}`);
      pin.addEventListener('change', () => pickSpell(key, choice));
      row.append(pin);
    }
    return row;
  }));
  paintSpells();
}
function paintSpells() {
  const picks = [settings.spellLeft, settings.spellRight];
  document.querySelectorAll<HTMLElement>('#spells .row').forEach((row, i) => {
    const choice = SPELL_CHOICES[i]!;
    text(row.querySelector('span')!, choice === 'bound' ? `${t('bound')}: ${t(BOUND[settings.instrument])}` : t(choice));
    row.classList.toggle('on', picks.includes(choice));
    row.querySelectorAll('input').forEach((pin, k) => { pin.checked = picks[k] === choice; });
  });
}
function pickSpell(key: 'spellLeft' | 'spellRight', choice: SpellChoice) {
  settings[key] = choice;
  applySpell();
  paintSpells();
  persist();
}
/** İşaret eşleme tablosu: simgeye basınca etki denenir, listeden başka etki bağlanır. */
function buildSigns() {
  $('#signs').replaceChildren(...SIGNS.map((sign) => {
    const row = document.createElement('div');
    row.className = 'row';
    const test = document.createElement('button');
    test.type = 'button';
    test.title = `${t('tryIt')}: ${t(sign)}`;
    test.setAttribute('aria-label', test.title);
    test.append(signIcon(sign));
    test.addEventListener('click', () => conjure({ sign, side: 'right', x: 0.5, y: 0.45, size: 0.17, paths: {} }));
    const name = document.createElement('span');
    name.textContent = t(sign);
    const pick = document.createElement('select');
    pick.setAttribute('aria-label', t(sign));
    fill(pick, CAST_CHOICES.map((c) => ({ value: c, label: t(c) })), settings.casts[sign]);
    pick.addEventListener('change', () => { settings.casts = { ...settings.casts, [sign]: pick.value as CastChoice }; persist(); });
    row.append(test, name, pick);
    return row;
  }));
}
function signIcon(sign: SignId): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-1.35 -1.35 2.7 2.7');
  const add = (d: string) => { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.append(p); };
  // Şıklatma: iki parmak ucu ve kopan üç çizgi. İtme: avuç yayı önünde yayılan dalgalar.
  if (sign === 'flick') { add('M-.95 .95 L-.1 .1 M.55 1 L.05 .15'); add('M-.35 -.25 L-.6 -.75 M.05 -.3 L.1 -.95 M.4 -.1 L.95 -.45'); }
  else if (sign === 'push') { add('M-.9 -.55 Q-.55 0 -.9 .55'); add('M-.25 -.8 Q.25 0 -.25 .8 M.4 -1.05 Q1.05 0 .4 1.05'); }
  else add(trace(sign).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(''));
  return svg;
}
function pickTab(signs: boolean) {
  $('#spell').classList.toggle('signs', signs);
  $('#tab-spells').setAttribute('aria-selected', String(!signs));
  $('#tab-signs').setAttribute('aria-selected', String(signs));
}
function paintDraw() { $('#mouth-row').hidden = $('#g-mouth').hidden = $('#g-mouth-name').hidden = settings.draw === 'finger'; }
let announced = '';
let announceUntil = 0;
/** Bir işaret tanındı: bağlı etki hem görüntüde hem seste başlar. */
function conjure(c: CastEvent) {
  const pick = settings.casts[c.sign];
  const id = pick === 'none' ? null : pick;
  stage.cast(id, c);
  if (!id) return;
  audio?.cast(id);
  announced = t(id);
  announceUntil = performance.now() + 1400;
}
function miss(near: SignId) { announced = `${t('missed')} ${t(near)}`; announceUntil = performance.now() + 1800; }
function burst() { stage.burst(); audio?.burst(); }

let note: Key | null = null;
function paintTransport() {
  $('#record').classList.toggle('on', !!audio?.recording);
  text($('#record span'), t(audio?.recording ? 'stopRecord' : 'record'));
  text($('#play'), t(audio?.playing ? 'stop' : 'play'));
  const ready = !!audio && !audio.recording && audio.takeSeconds > 0;
  $<HTMLButtonElement>('#play').disabled = $<HTMLButtonElement>('#export').disabled = !ready;
  text(el.take, audio?.recording ? '' : ready ? `${clock(audio!.takeSeconds)}${note ? `   ${t(note)}` : ''}` : '');
}
function toggleRecord() {
  if (!audio) return;
  note = null;
  audio.record(!audio.recording);
  paintTransport();
}
async function exportWav() {
  if (!audio) return;
  const stamp = new Date().toLocaleString('sv').replaceAll(':', '-');
  const result = await window.desktop.saveWav(`Hava Piyanosu ${stamp}.wav`, audio.wav()).catch(() => 'failed' as const);
  note = result === 'cancelled' ? null : result === 'saved' ? 'saved' : 'saveFailed';
  paintTransport();
}
function applyLanguage() {
  setLang(settings.lang);
  const names = Array.from({ length: 25 }, (_, i) => 36 + i);
  fill($('#low'), names.map((m) => { const n = describe(m, settings.naming); return { value: String(m), label: `${n.name}${n.octave}` }; }), String(settings.lowMidi));
  fill($('#scale'), (Object.keys(SCALES) as ScaleId[]).map((k) => ({ value: k, label: t(k) })), settings.scale);
  fill($('#quality'), (['auto', 'low', 'medium', 'high'] as const).map((k) => ({ value: k, label: t(k) })), settings.quality);
  for (const [key, knob] of knobs) knob.label = t(key as Key);
  soundList($('#sounds'), t, settings.instrument, pickSound);
  buildSpells();
  buildSigns();
  fill($('#draw'), (['mouth', 'finger'] as const).map((k) => ({ value: k, label: t(k === 'mouth' ? 'byMouth' : 'byFinger') })), settings.draw);
  paintDraw();
  applyScale();
  paintTransport();
  togglePanels(settings.panels);
  paintProblem();
  void listDevices();
}
function toggleSetup(open = !!$('#setup').hidden) {
  $('#setup').hidden = !open;
  $('#toggle-setup').setAttribute('aria-expanded', String(open));
}
function togglePanels(show = !settings.panels) {
  settings.panels = show;
  document.body.classList.toggle('bare', !show);
  text($('#toggle-panels span'), t(show ? 'panels' : 'panelsShow'));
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
bind<HTMLInputElement>('#fader', (e) => { settings.master = Number(e.value); audio?.setParams(settings); });
bind<HTMLSelectElement>('#draw', (e) => { settings.draw = e.value as typeof settings.draw; sendConfig(); paintDraw(); });
bind<HTMLInputElement>('#mouth', (e) => { settings.mouth = Number(e.value); sendConfig(); });
bind<HTMLSelectElement>('#scale', (e) => { settings.scale = e.value as ScaleId; applyScale(); });
bind<HTMLSelectElement>('#quality', (e) => { settings.quality = e.value as QualityChoice; applySpell(); });
bind<HTMLSelectElement>('#lang', (e) => { settings.lang = e.value as Lang; applyLanguage(); });
bind<HTMLSelectElement>('#naming', (e) => { settings.naming = e.value as typeof settings.naming; applyLanguage(); });
$('#toggle-setup').addEventListener('click', () => toggleSetup());
$('#retry').addEventListener('click', () => void startCamera());
$('#open-settings').addEventListener('click', () => void window.desktop.openCameraSettings());
$('#toggle-panels').addEventListener('click', () => togglePanels());
$('#tab-spells').addEventListener('click', () => pickTab(false));
$('#tab-signs').addEventListener('click', () => pickTab(true));
$('#burst').addEventListener('click', burst);
$('#record').addEventListener('click', toggleRecord);
$('#play').addEventListener('click', () => { if (audio?.playing) audio.stop(); else audio?.play(paintTransport); paintTransport(); });
$('#export').addEventListener('click', () => void exportWav());
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.target instanceof HTMLSelectElement) return;
  const k = e.key.toLowerCase();
  if (k === 's') toggleSetup();
  else if (k === 'h') togglePanels();
  else if (k === 'r') toggleRecord();
  else if (k === 'q') pickSpell('spellLeft', nextChoice(settings.spellLeft));
  else if (k === 'w') pickSpell('spellRight', nextChoice(settings.spellRight));
  else if (k === 'escape') toggleSetup(false);
  else if (k === ' ') { e.preventDefault(); burst(); }
  else if (/^[0-9]$/.test(k)) pickSound(PATCHES[(Number(k) + 9) % 10]!.id);
});

/* ---- Başlangıç ---- */
worker.onmessage = ({ data }: MessageEvent<TrackerEvent>) => {
  if (data.type === 'frame') { if (live) { latest = data; stage.setHands(data.hands, performance.now() / 1000); stage.setStrokes(data.strokes); data.casts.forEach(conjure); if (data.missed) miss(data.missed); if (data.control.burst) stage.burst(); } }
  else if (data.type === 'ready') { trackerReady = true; document.body.dataset.delegate = data.delegate; }
  else { console.error('takip:', data.message); fail('tracker'); }
};
worker.onerror = (e) => { console.error('takip worker:', e.message); fail('tracker'); };

async function boot() {
  $<HTMLSelectElement>('#lang').value = settings.lang;
  $<HTMLSelectElement>('#naming').value = settings.naming;
  $<HTMLSelectElement>('#octaves').value = String(settings.octaves);
  $<HTMLInputElement>('#swap').checked = settings.swap;
  $<HTMLInputElement>('#mouth').value = String(settings.mouth);
  $<HTMLInputElement>('#fader').value = String(settings.master);
  applyLanguage();
  applySpell();
  requestAnimationFrame(frame);

  const channel = new MessageChannel();
  command({ type: 'init', base: new URL('.', location.href).href, audio: channel.port1, delegate: localStorage.getItem('delegate') === 'GPU' ? 'GPU' : 'CPU' }, [channel.port1]);
  const camera = startCamera();
  audio = await AudioEngine.start();
  audio.connect(channel.port2);
  audio.setParams(settings);
  audio.onTake = paintTransport;
  paintTransport();
  audio.onMeter = (m) => (meter = m);
  await camera;
  if (settings.outputId) await audio.setOutput(settings.outputId).catch(() => undefined);
}
void boot();

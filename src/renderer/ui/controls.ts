import { PATCHES, type Patch } from '../../shared/instruments';

const NS = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  parent?.append(el);
  return el;
}
const polar = (r: number, turns: number) => [r * Math.sin(turns * 2 * Math.PI), -r * Math.cos(turns * 2 * Math.PI)] as const;
const arc = (r: number, a: number, b: number) => {
  const [x0, y0] = polar(r, a); const [x1, y1] = polar(r, b);
  return `M${x0} ${y0}A${r} ${r} 0 ${b - a > 0.5 ? 1 : 0} 1 ${x1} ${y1}`;
};

/** Döner düğme: sürükle, tekerlek, ok tuşları; Shift ince ayar, çift tık başlangıç değeri. */
export class Knob {
  readonly el = document.createElement('div');
  private name = document.createElement('span');
  private value = 0;
  private hand: SVGElement; private fill: SVGPathElement;
  constructor(private range: [number, number], private initial: number, private format: (v: number) => string, private onChange: (v: number) => void) {
    this.el.className = 'knob';
    this.el.tabIndex = 0;
    this.el.setAttribute('role', 'slider');
    const s = svg('svg', { viewBox: '-30 -30 60 60' });
    for (let i = 0; i <= 10; i++) {
      const t = -0.375 + i * 0.075;
      const [x0, y0] = polar(i % 5 ? 26 : 24.5, t); const [x1, y1] = polar(28.5, t);
      svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'tick' }, s);
    }
    svg('path', { d: arc(22, -0.375, 0.375), class: 'groove' }, s);
    this.fill = svg('path', { class: 'fill' }, s);
    svg('circle', { r: 18.5, class: 'skirt' }, s);
    this.hand = svg('g', {}, s);
    for (let i = 0; i < 30; i++) { const [x0, y0] = polar(16.4, i / 30); const [x1, y1] = polar(18.4, i / 30); svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'knurl' }, this.hand); }
    svg('circle', { r: 14.5, class: 'cap' }, s);
    s.append(this.hand);
    svg('line', { x1: 0, y1: -7, x2: 0, y2: -17.5, class: 'mark' }, this.hand);
    this.el.append(s, this.name);
    let from = 0; let y = 0;
    this.el.addEventListener('pointerdown', (e) => { from = this.unit; y = e.clientY; this.el.setPointerCapture(e.pointerId); this.el.classList.add('held'); this.show(); });
    this.el.addEventListener('pointermove', (e) => { if (this.el.classList.contains('held')) { from += (y - e.clientY) / (e.shiftKey ? 900 : 170); from = Math.min(1, Math.max(0, from)); y = e.clientY; this.input(from); } });
    const drop = () => { this.el.classList.remove('held'); this.show(); };
    this.el.addEventListener('pointerup', drop);
    this.el.addEventListener('pointercancel', drop);
    this.el.addEventListener('dblclick', () => { this.set(this.initial); this.onChange(this.value); });
    this.el.addEventListener('wheel', (e) => { e.preventDefault(); this.input(this.unit - Math.sign(e.deltaY) * (e.shiftKey ? 0.005 : 0.03)); }, { passive: false });
    this.el.addEventListener('keydown', (e) => {
      const d = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02, PageUp: 0.1, PageDown: -0.1, Home: -1, End: 1 }[e.key];
      if (d) { e.preventDefault(); this.input(this.unit + d); }
    });
    for (const ev of ['pointerenter', 'pointerleave', 'focus', 'blur']) this.el.addEventListener(ev, () => this.show());
  }
  private label_ = '';
  set label(s: string) { this.label_ = s; this.el.setAttribute('aria-label', s); this.show(); }
  private get unit() { return (this.value - this.range[0]) / (this.range[1] - this.range[0]); }
  private input(unit: number) { this.set(this.range[0] + Math.min(1, Math.max(0, unit)) * (this.range[1] - this.range[0])); this.onChange(this.value); }
  /** Üzerindeyken adın yerinde değer okunur. */
  private show() { this.name.textContent = this.el.matches(':hover, :focus-visible, .held') ? this.format(this.value) : this.label_; }
  set(v: number): void {
    this.value = v;
    const t = -0.375 + this.unit * 0.75;
    this.hand.setAttribute('transform', `rotate(${t * 360})`);
    this.fill.setAttribute('d', this.unit > 0.004 ? arc(22, -0.375, t) : '');
    this.el.setAttribute('aria-valuemin', String(this.range[0]));
    this.el.setAttribute('aria-valuemax', String(this.range[1]));
    this.el.setAttribute('aria-valuenow', v.toFixed(3));
    this.el.setAttribute('aria-valuetext', this.format(v));
    this.show();
  }
}

/** Nota çarkı: on iki perde, gamın notaları pirinç kakma; ibre o an çalınanı gösterir, dilime basınca kök değişir. */
export class NoteWheel {
  readonly el = svg('svg', { viewBox: '-76 -76 152 152' });
  private wedges: SVGGElement[] = [];
  private needle: SVGGElement;
  constructor(onRoot: (pc: number) => void) {
    svg('circle', { r: 75, class: 'rim' }, this.el);
    for (let i = 0; i < 60; i++) { const [a, b] = polar(i % 5 ? 72 : 70, i / 60 + 1 / 120); const [c, d] = polar(74, i / 60 + 1 / 120); svg('line', { x1: a, y1: b, x2: c, y2: d, class: 'tick' }, this.el); }
    for (let i = 0; i < 12; i++) {
      const g = svg('g', { class: 'wedge', tabindex: 0, role: 'button' }, this.el);
      const [a, b] = [(i - 0.47) / 12, (i + 0.47) / 12];
      const [x0, y0] = polar(67, a); const [x1, y1] = polar(67, b); const [x2, y2] = polar(41, b); const [x3, y3] = polar(41, a);
      svg('path', { d: `M${x0} ${y0}A67 67 0 0 1 ${x1} ${y1}L${x2} ${y2}A41 41 0 0 0 ${x3} ${y3}Z` }, g);
      const [tx, ty] = polar(54, i / 12);
      svg('text', { x: tx, y: ty + 4.2 }, g);
      g.addEventListener('click', () => onRoot(i));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter') onRoot(i); });
      this.wedges.push(g);
    }
    svg('circle', { r: 38, class: 'well' }, this.el);
    this.needle = svg('g', { class: 'needle' }, this.el);
    svg('path', { d: 'M0 -39L3.4 -8L0 12L-3.4 -8Z' }, this.needle);
    svg('circle', { r: 4.5, class: 'pin' }, this.el);
  }
  paint(names: string[], active: (pc: number) => boolean, root: number): void {
    this.wedges.forEach((g, i) => {
      g.classList.toggle('in', active(i));
      g.classList.toggle('root', i === root);
      g.setAttribute('aria-label', names[i]!);
      g.querySelector('text')!.textContent = names[i]!;
    });
  }
  point(midi: number | null): void {
    this.needle.classList.toggle('on', midi !== null);
    if (midi !== null) this.needle.setAttribute('transform', `rotate(${(((midi % 12) + 12) % 12) * 30})`);
  }
}

/** Sesin gerçek dalga biçiminden bir periyot. */
function wavePath(p: Patch): string {
  const y = Array.from({ length: 73 }, (_, i) => {
    const t = i / 36;
    let v = 0;
    for (const q of p.partials) v += q.level * Math.sin(2 * Math.PI * q.ratio * t);
    for (const o of p.oscs) { const f = (o.ratio * t) % 1; v += o.level * (o.shape === 0 ? 1 - 2 * f : o.shape === 1 ? (f < 0.5 ? 0.8 : -0.8) : 1 - 4 * Math.abs(f - 0.5)); }
    return v;
  });
  const top = Math.max(...y.map(Math.abs));
  return y.map((v, i) => `${i ? 'L' : 'M'}${(i * 48) / 72} ${(-v / top) * 8}`).join('');
}
export function soundList(host: HTMLElement, name: (id: Patch['id']) => string, current: string, pick: (id: Patch['id']) => void): void {
  host.replaceChildren(...PATCHES.map((p, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(p.id === current));
    b.dataset.id = p.id;
    const key = document.createElement('kbd');
    key.textContent = String((i + 1) % 10);
    const label = document.createElement('span');
    label.textContent = name(p.id);
    const s = svg('svg', { viewBox: '0 -10 48 20' });
    svg('path', { d: wavePath(p) }, s);
    b.append(key, label, s);
    b.addEventListener('click', () => pick(p.id));
    return b;
  }));
}

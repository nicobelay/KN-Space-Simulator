// Visor 3D propio sobre Canvas 2D (sin dependencias): proyección en perspectiva,
// orden de pintado exacto para cajas alineadas, órbita/zoom/desplazamiento táctil,
// vistas predefinidas, secuencia de carga animada y selección de bultos.
import type { VehicleDef, Placed, Body } from '../types';

type V3 = [number, number, number];
type Kind = 'goods' | 'pallet' | 'cyl' | 'wall' | 'floor' | 'cab' | 'chassis' | 'wheel';

interface Item {
  kind: Kind;
  min: V3; max: V3;
  color: string;
  seq?: number; // pieza a la que pertenece
  label?: string;
  wall?: { normal: V3; alpha: number; solid: boolean };
  // calculado por frame
  sx0?: number; sy0?: number; sx1?: number; sy1?: number; depth?: number; visible?: boolean; hull?: number[];
}

export type ColorMode = 'line' | 'stop' | 'weight';
export type ViewPreset = '3d' | 'top' | 'side' | 'rear';

export interface SceneInput { vehicle: VehicleDef; placed: Placed[]; colorMode: ColorMode }

interface Cam { yaw: number; pitch: number; dist: number; target: V3 }

const STOP_COLORS = ['#3D8BFF', '#F5A524', '#17C3B2', '#F25F5C', '#9B7BFF', '#56CCF2', '#FF8A3D', '#8BD450', '#FF6FB5', '#E9C46A'];
const LIGHT: V3 = norm([0.38, -0.52, 0.76]);
const D2R = Math.PI / 180;
const AXES = [2, 0, 1]; // primero la separación vertical (capas), luego largo y ancho

function hull2d(p: number[]): number[] {
  const pts: [number, number][] = [];
  for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]);
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  const h = lo.slice(0, -1).concat(up.slice(0, -1));
  const out: number[] = [];
  for (const q of h) out.push(q[0], q[1]);
  return out;
}

function polysOverlap(a: number[] | undefined, b: number[] | undefined): boolean {
  if (!a || !b || a.length < 6 || b.length < 6) return true;
  for (const P of [a, b]) {
    const n = P.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const nx = P[j * 2 + 1] - P[i * 2 + 1], ny = P[i * 2] - P[j * 2];
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (let k = 0; k < a.length; k += 2) { const d = a[k] * nx + a[k + 1] * ny; if (d < amin) amin = d; if (d > amax) amax = d; }
      for (let k = 0; k < b.length; k += 2) { const d = b[k] * nx + b[k + 1] * ny; if (d < bmin) bmin = d; if (d > bmax) bmax = d; }
      const tol = 0.5 * Math.hypot(nx, ny);
      if (amax <= bmin + tol || bmax <= amin + tol) return false;
    }
  }
  return true;
}

function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function sub(a: V3, b: V3): V3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a: V3, b: V3) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

function hexRgb(h: string): [number, number, number] {
  const s = h.replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex: string, k: number, a = 1): string {
  const [r, g, b] = hexRgb(hex);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k)));
  return a < 1 ? `rgba(${f(r)},${f(g)},${f(b)},${a})` : `rgb(${f(r)},${f(g)},${f(b)})`;
}
function heat(t: number): string {
  // azul → cian → amarillo → rojo
  const stops: [number, number, number][] = [[46, 112, 255], [23, 195, 178], [245, 197, 36], [242, 76, 76]];
  const x = Math.max(0, Math.min(0.999, t)) * (stops.length - 1);
  const i = Math.floor(x), f = x - i;
  const c = stops[i].map((v, j) => Math.round(v + (stops[i + 1][j] - v) * f));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

const BODY_COLOR: Record<Body, string> = {
  furgon: '#E6EBF2', caja: '#DCE3ED', lona: '#E9EEF5', mega: '#E9EEF5', frigo: '#F5F8FC', plataforma: '#C9D2DE', contenedor: '#2F5C93',
};
const FLOOR_COLOR: Record<Body, string> = {
  furgon: '#5E6773', caja: '#7B5E43', lona: '#86664A', mega: '#86664A', frigo: '#A7B1BE', plataforma: '#7B5E43', contenedor: '#6B5440',
};

export class Viewer {
  private ctx: CanvasRenderingContext2D;
  private items: Item[] = [];
  private cam: Cam = { yaw: -40 * D2R, pitch: 26 * D2R, dist: 2000, target: [600, 124, 100] };
  private home: Cam = { ...this.cam };
  private anim: { from: Cam; to: Cam; t0: number; dur: number } | null = null;
  private drop: { seq: number; t0: number } | null = null;
  private dpr = 1;
  private w = 1; private h = 1;
  private fov = 38 * D2R;
  private eye: V3 = [0, 0, 0];
  private basis = { r: [1, 0, 0] as V3, u: [0, 0, 1] as V3, f: [0, 1, 0] as V3 };
  private focal = 1;
  private visibleCount = Infinity;
  private selected: number | null = null;
  private hits: { seq: number; poly: number[] }[] = [];
  private dirty = true;
  private raf = 0;
  private pointers = new Map<number, { x: number; y: number }>();
  private gesture: { x: number; y: number; t: number; moved: boolean; dist?: number; mid?: [number, number] } | null = null;
  private lastTap = 0;
  private bounds = { min: [0, 0, 0] as V3, max: [1, 1, 1] as V3 };
  private vehicle: VehicleDef | null = null;
  private preset: ViewPreset = '3d';
  onPick: (seq: number | null) => void = () => {};
  cycles = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.bindInput();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas);
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      if (this.anim) {
        const t = Math.min(1, (now - this.anim.t0) / this.anim.dur);
        const e = 1 - Math.pow(1 - t, 3);
        const a = this.anim.from, b = this.anim.to;
        this.cam = {
          yaw: a.yaw + (b.yaw - a.yaw) * e, pitch: a.pitch + (b.pitch - a.pitch) * e, dist: a.dist + (b.dist - a.dist) * e,
          target: [0, 1, 2].map((i) => a.target[i] + (b.target[i] - a.target[i]) * e) as V3,
        };
        if (t >= 1) this.anim = null;
        this.dirty = true;
      }
      if (this.drop) { if (now - this.drop.t0 > 320) this.drop = null; this.dirty = true; }
      if (this.dirty) { this.dirty = false; this.draw(); }
    };
    loop();
  }

  destroy() { cancelAnimationFrame(this.raf); }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.dirty = true;
  }

  // ——— escena
  setScene(s: SceneInput, keepCamera = true) {
    const v = s.vehicle;
    const changedVehicle = this.vehicle?.id !== v.id;
    this.vehicle = v;
    const items: Item[] = [];
    const deck = v.comps[0].deck;
    const ground = -deck;
    const W = Math.max(...v.comps.map((c) => c.W));

    // chasis, cabina y ruedas
    for (const ch of v.geom.chassis) {
      items.push({ kind: 'chassis', min: [ch.x0, W * 0.2, ground + ch.z - 34], max: [ch.x1, W * 0.8, ground + ch.z], color: '#1B212C' });
    }
    if (v.geom.cab) {
      const c = v.geom.cab;
      const bottom = c.kind === 'van' ? ground + 38 : ground + 55;
      items.push({ kind: 'cab', min: [c.x0, -4, bottom], max: [c.x1, W + 4, ground + c.top], color: '#0B3A75' });
    }
    for (const wh of v.geom.wheels) {
      const r = Math.min(wh.r, (deck - 18) / 2);
      for (const side of [0, 1]) {
        const y0 = side === 0 ? 2 : W - 28;
        items.push({ kind: 'wheel', min: [wh.x - r, y0, ground], max: [wh.x + r, y0 + 26, ground + 2 * r], color: '#121419' });
      }
    }

    // compartimentos
    for (const c of v.comps) {
      const x0 = c.gx, x1 = c.gx + c.L;
      const col = BODY_COLOR[v.body];
      const t = 3;
      items.push({ kind: 'floor', min: [x0, 0, -10], max: [x1, c.W, 0], color: FLOOR_COLOR[v.body] });
      if (v.body === 'plataforma') {
        items.push({ kind: 'wall', min: [x0 - t, 0, 0], max: [x0, c.W, Math.min(160, c.H)], color: '#3C4656', wall: { normal: [-1, 0, 0], alpha: 0.95, solid: true } });
        continue;
      }
      const solidSides = v.body !== 'lona' && v.body !== 'mega';
      items.push({ kind: 'wall', min: [x0 - t, 0, 0], max: [x0, c.W, c.H], color: col, wall: { normal: [-1, 0, 0], alpha: 0.92, solid: true } });
      items.push({ kind: 'wall', min: [x1, 0, 0], max: [x1 + t, c.W, c.H], color: col, wall: { normal: [1, 0, 0], alpha: 0.5, solid: false } });
      items.push({ kind: 'wall', min: [x0, -t, 0], max: [x1, 0, c.H], color: col, wall: { normal: [0, -1, 0], alpha: solidSides ? 0.62 : 0.5, solid: solidSides } });
      items.push({ kind: 'wall', min: [x0, c.W, 0], max: [x1, c.W + t, c.H], color: col, wall: { normal: [0, 1, 0], alpha: solidSides ? 0.62 : 0.5, solid: solidSides } });
      items.push({ kind: 'wall', min: [x0, 0, c.H], max: [x1, c.W, c.H + t], color: col, wall: { normal: [0, 0, 1], alpha: 0.35, solid: false } });
    }

    // carga
    const maxW = Math.max(1, ...s.placed.map((p) => p.weight));
    for (const p of s.placed) {
      const c = v.comps[p.comp];
      const X = c.gx + p.x, Y = p.y, Z = p.z;
      const color = s.colorMode === 'stop' ? STOP_COLORS[(p.stop - 1) % STOP_COLORS.length]
        : s.colorMode === 'weight' ? heat(p.weight / maxW) : p.color;
      const label = s.colorMode === 'stop' ? String(p.stop) : p.code;
      if (p.shape === 'pallet' && p.palletH > 0 && p.h > p.palletH + 2) {
        items.push({ kind: 'pallet', min: [X, Y, Z], max: [X + p.l, Y + p.w, Z + p.palletH], color: '#B8875A', seq: p.seq });
        const ins = 1.5;
        items.push({ kind: 'goods', min: [X + ins, Y + ins, Z + p.palletH], max: [X + p.l - ins, Y + p.w - ins, Z + p.h], color, seq: p.seq, label });
      } else if (p.shape === 'cyl') {
        items.push({ kind: 'cyl', min: [X, Y, Z], max: [X + p.l, Y + p.w, Z + p.h], color, seq: p.seq, label });
      } else {
        items.push({ kind: 'goods', min: [X, Y, Z], max: [X + p.l, Y + p.w, Z + p.h], color, seq: p.seq, label });
      }
    }
    this.items = items;

    const last = v.comps[v.comps.length - 1];
    const xmin = v.geom.cab ? v.geom.cab.x0 : -50;
    this.bounds = { min: [xmin, 0, ground], max: [last.gx + last.L, W, Math.max(...v.comps.map((c) => c.H))] };
    if (changedVehicle || !keepCamera) this.setView(this.preset, !changedVehicle);
    this.dirty = true;
  }

  setVisible(n: number, animateLast = false) {
    const prev = this.visibleCount;
    this.visibleCount = n;
    if (animateLast && n > 0 && n > prev) this.drop = { seq: n - 1, t0: performance.now() };
    this.dirty = true;
  }

  setSelected(seq: number | null) { this.selected = seq; this.dirty = true; }

  private framing(preset: ViewPreset): Cam {
    const b = this.bounds;
    const center: V3 = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
    const ext: V3 = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
    const aspect = this.w / this.h;
    const vf = this.fov, hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
    let yaw = -38 * D2R, pitch = 24 * D2R, half: number;
    if (preset === 'top') { yaw = 0; pitch = 89.4 * D2R; }
    if (preset === 'side') { yaw = -90 * D2R; pitch = 3 * D2R; }
    if (preset === 'rear') { yaw = 0; pitch = 7 * D2R; }
    // extensión aparente aproximada para encuadrar
    if (preset === 'top') half = Math.max(ext[0] / 2 / Math.tan(vf / 2), ext[1] / 2 / Math.tan(hf / 2));
    else if (preset === 'side') half = Math.max(ext[0] / 2 / Math.tan(hf / 2), ext[2] / 2 / Math.tan(vf / 2));
    else if (preset === 'rear') half = Math.max(ext[1] / 2 / Math.tan(hf / 2), ext[2] / 2 / Math.tan(vf / 2)) + ext[0] / 2;
    else {
      const R = Math.hypot(ext[0], ext[1], ext[2]) / 2;
      half = (R / Math.sin(Math.min(vf, hf) / 2)) * 0.82;
    }
    const pad = preset === '3d' ? 1 : 1.12;
    return { yaw, pitch, dist: half * pad + (preset === 'rear' ? 0 : ext[2] * 0.2), target: center };
  }

  setView(preset: ViewPreset, animate = true) {
    this.preset = preset;
    const to = this.framing(preset);
    this.home = to;
    if (animate) this.anim = { from: { ...this.cam, target: [...this.cam.target] as V3 }, to, t0: performance.now(), dur: 420 };
    else this.cam = to;
    this.dirty = true;
  }

  getView() { return this.preset; }

  // ——— proyección
  private setupCamera() {
    const c = this.cam;
    const cp = Math.cos(c.pitch);
    const off: V3 = [cp * Math.cos(c.yaw) * c.dist, cp * Math.sin(c.yaw) * c.dist, Math.sin(c.pitch) * c.dist];
    this.eye = [c.target[0] + off[0], c.target[1] + off[1], c.target[2] + off[2]];
    const f = norm(sub(c.target, this.eye));
    let r = cross(f, [0, 0, 1]);
    if (Math.hypot(...r) < 1e-6) r = [0, 1, 0];
    r = norm(r);
    const u = cross(r, f);
    this.basis = { r, u, f };
    this.focal = (this.h / 2) / Math.tan(this.fov / 2);
  }

  private project(p: V3): [number, number, number] {
    const d = sub(p, this.eye);
    const zc = dot(d, this.basis.f);
    const z = Math.max(zc, 1);
    return [this.w / 2 + (dot(d, this.basis.r) * this.focal) / z, this.h / 2 - (dot(d, this.basis.u) * this.focal) / z, zc];
  }

  // ——— pintado
  private draw() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    if (!this.vehicle) return;
    this.setupCamera();
    this.drawGround();

    const now = performance.now();
    const vis = this.items.filter((it) => it.seq === undefined || it.seq < this.visibleCount);
    // desplazamiento de la pieza que "cae" en la animación
    const dropSeq = this.drop?.seq;
    const dropZ = this.drop ? Math.pow(1 - Math.min(1, (now - this.drop.t0) / 320), 2) * 90 : 0;

    const n = vis.length;
    for (const it of vis) {
      const lift = it.seq !== undefined && it.seq === dropSeq ? dropZ : 0;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, dmin = Infinity;
      const pts: number[] = [];
      for (let i = 0; i < 8; i++) {
        const p: V3 = [i & 1 ? it.max[0] : it.min[0], i & 2 ? it.max[1] : it.min[1], (i & 4 ? it.max[2] : it.min[2]) + lift];
        const [sx, sy, z] = this.project(p);
        pts.push(sx, sy);
        if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy; if (z < dmin) dmin = z;
      }
      it.sx0 = x0; it.sx1 = x1; it.sy0 = y0; it.sy1 = y1; it.depth = dmin;
      it.hull = n < 900 ? hull2d(pts) : undefined;
      it.visible = dmin > 5;
    }
    const order = this.sortItems(vis.filter((it) => it.visible));
    this.hits = [];
    for (const it of order) {
      const lift = it.seq !== undefined && it.seq === dropSeq ? dropZ : 0;
      this.drawItem(it, lift);
    }
    // contorno de selección (visible a través de la carga)
    if (this.selected !== null) {
      for (const it of vis) {
        if (it.seq !== this.selected || it.kind === 'pallet') continue;
        this.outlineBox(it, '#FFFFFF', 2.2);
      }
    }
  }

  private drawGround() {
    const ctx = this.ctx;
    const b = this.bounds;
    const z = b.min[2];
    const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
    // sombra
    const pts: [number, number][] = [];
    const rx = (b.max[0] - b.min[0]) / 2 + 60, ry = (b.max[1] - b.min[1]) / 2 + 70;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const p = this.project([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z]);
      pts.push([p[0], p[1]]);
    }
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = 'rgba(0,8,24,0.38)';
    ctx.fill();
    // rejilla
    ctx.lineWidth = 1;
    const step = 100;
    const gx0 = Math.floor((b.min[0] - 400) / step) * step, gx1 = b.max[0] + 400;
    const gy0 = -500, gy1 = b.max[1] + 500;
    ctx.strokeStyle = 'rgba(120,160,230,0.07)';
    ctx.beginPath();
    for (let x = gx0; x <= gx1; x += step) { const a = this.project([x, gy0, z]), c = this.project([x, gy1, z]); if (a[2] > 5 && c[2] > 5) { ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); } }
    for (let y = gy0; y <= gy1; y += step) { const a = this.project([gx0, y, z]), c = this.project([gx1, y, z]); if (a[2] > 5 && c[2] > 5) { ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); } }
    ctx.stroke();
  }

  private sortItems(items: Item[]): Item[] {
    const n = items.length;
    if (n > 900) {
      return items.sort((a, b) => this.centerDist(b) - this.centerDist(a));
    }
    const e = this.eye;
    const adj: number[][] = items.map(() => []);
    const indeg = new Array(n).fill(0);
    const eps = 0.01;
    for (let i = 0; i < n; i++) {
      const a = items[i];
      for (let j = i + 1; j < n; j++) {
        const b = items[j];
        if (a.sx1! < b.sx0! || b.sx1! < a.sx0! || a.sy1! < b.sy0! || b.sy1! < a.sy0!) continue;
        if (!polysOverlap(a.hull!, b.hull!)) continue;
        let before: boolean | null = null;
        for (const ax of AXES) {
          if (a.max[ax] <= b.min[ax] + eps) { before = e[ax] > a.max[ax]; break; }
          if (b.max[ax] <= a.min[ax] + eps) { before = e[ax] < a.min[ax]; break; }
        }
        if (before === null) continue;
        if (before) { adj[i].push(j); indeg[j]++; } else { adj[j].push(i); indeg[i]++; }
      }
    }
    // Kahn con prioridad por distancia (más lejos primero)
    const ready: number[] = [];
    for (let i = 0; i < n; i++) if (!indeg[i]) ready.push(i);
    const out: Item[] = [];
    const dist = items.map((it) => this.centerDist(it));
    const done = new Array(n).fill(false);
    this.cycles = 0;
    while (out.length < n) {
      if (!ready.length) {
        // ciclo: forzar el elemento pendiente más lejano y seguir respetando el resto de relaciones
        let f = -1;
        for (let k = 0; k < n; k++) if (!done[k] && (f < 0 || dist[k] > dist[f])) f = k;
        ready.push(f);
        indeg[f] = 0;
        this.cycles++;
      }
      let bi = 0;
      for (let k = 1; k < ready.length; k++) if (dist[ready[k]] > dist[ready[bi]]) bi = k;
      const i = ready.splice(bi, 1)[0];
      if (done[i]) continue;
      done[i] = true;
      out.push(items[i]);
      for (const j of adj[i]) if (!done[j] && --indeg[j] === 0) ready.push(j);
    }
    return out;
  }

  private centerDist(it: Item) {
    const c: V3 = [(it.min[0] + it.max[0]) / 2, (it.min[1] + it.max[1]) / 2, (it.min[2] + it.max[2]) / 2];
    return Math.hypot(c[0] - this.eye[0], c[1] - this.eye[1], c[2] - this.eye[2]);
  }

  private faces(it: Item, lift: number) {
    const [x0, y0, z0] = it.min, [x1, y1, z1] = it.max;
    const Z0 = z0 + lift, Z1 = z1 + lift;
    const F: { n: V3; p: V3[] }[] = [
      { n: [-1, 0, 0], p: [[x0, y0, Z0], [x0, y1, Z0], [x0, y1, Z1], [x0, y0, Z1]] },
      { n: [1, 0, 0], p: [[x1, y0, Z0], [x1, y0, Z1], [x1, y1, Z1], [x1, y1, Z0]] },
      { n: [0, -1, 0], p: [[x0, y0, Z0], [x0, y0, Z1], [x1, y0, Z1], [x1, y0, Z0]] },
      { n: [0, 1, 0], p: [[x0, y1, Z0], [x1, y1, Z0], [x1, y1, Z1], [x0, y1, Z1]] },
      { n: [0, 0, -1], p: [[x0, y0, Z0], [x1, y0, Z0], [x1, y1, Z0], [x0, y1, Z0]] },
      { n: [0, 0, 1], p: [[x0, y0, Z1], [x0, y1, Z1], [x1, y1, Z1], [x1, y0, Z1]] },
    ];
    return F.filter((f) => dot(f.n, sub(this.eye, f.p[0])) > 0);
  }

  private poly(pts: V3[]): number[] {
    const out: number[] = [];
    for (const p of pts) { const s = this.project(p); out.push(s[0], s[1]); }
    return out;
  }

  private fillPoly(xy: number[], fill: string | null, stroke: string | null, lw = 1) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(xy[0], xy[1]);
    for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i], xy[i + 1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
  }

  private light(n: V3, base = 0.6) { return base + (1 - base) * Math.max(0, dot(n, LIGHT)) + (n[2] < 0 ? -0.15 : 0); }

  private sub(p: V3[], u0: number, u1: number, v0: number, v1: number): V3[] {
    // sub-cuadrilátero de una cara (u en el borde 0→3, v en 0→1)
    const [a, b, , d] = p;
    const U = sub(d, a), V = sub(b, a);
    const at = (u: number, v: number): V3 => [a[0] + U[0] * u + V[0] * v, a[1] + U[1] * u + V[1] * v, a[2] + U[2] * u + V[2] * v];
    return [at(u0, v0), at(u0, v1), at(u1, v1), at(u1, v0)];
  }

  private drawItem(it: Item, lift: number) {
    const dim = this.selected !== null && it.seq !== undefined && it.seq !== this.selected;
    switch (it.kind) {
      case 'wheel': return this.drawCylinder(it, 'y', '#15171C', '#A9B2BE');
      case 'cyl': {
        const hit = this.drawCylinder(it, 'z', it.color, null, lift, dim);
        if (it.seq !== undefined) for (const poly of hit) this.hits.push({ seq: it.seq, poly });
        return;
      }
      case 'wall': return this.drawWall(it);
    }
    const faces = this.faces(it, lift);
    const isGoods = it.kind === 'goods';
    const alpha = dim ? 0.28 : 1;
    for (const f of faces) {
      const xy = this.poly(f.p);
      const k = this.light(f.n);
      if (it.kind === 'cab') {
        this.fillPoly(xy, shade(it.color, k), 'rgba(255,255,255,0.10)', 1);
        // ventanas y franja en coordenadas reales (no dependen del orden de vértices de la cara)
        const [cx0, cy0, cz0] = it.min, [cx1, cy1, cz1] = it.max;
        const ch = cz1 - cz0, cl = cx1 - cx0, cw = cy1 - cy0;
        const zr = (k: number) => cz0 + ch * k;
        if (f.n[0] === -1) {
          // parabrisas: ancho casi completo, en la parte alta del frontal
          const glass: V3[] = [[cx0, cy0 + cw * 0.08, zr(0.55)], [cx0, cy1 - cw * 0.08, zr(0.55)], [cx0, cy1 - cw * 0.08, zr(0.9)], [cx0, cy0 + cw * 0.08, zr(0.9)]];
          this.fillPoly(this.poly(glass), 'rgba(160,200,255,0.35)', 'rgba(255,255,255,0.25)', 1);
          const grille: V3[] = [[cx0, cy0 + cw * 0.25, zr(0.2)], [cx0, cy1 - cw * 0.25, zr(0.2)], [cx0, cy1 - cw * 0.25, zr(0.42)], [cx0, cy0 + cw * 0.25, zr(0.42)]];
          this.fillPoly(this.poly(grille), 'rgba(0,10,30,0.35)', 'rgba(255,255,255,0.12)', 1);
        }
        if (f.n[1] !== 0) {
          const y = f.n[1] < 0 ? cy0 : cy1;
          // ventanilla de la puerta, en la parte delantera del lateral
          const win: V3[] = [[cx0 + cl * 0.08, y, zr(0.55)], [cx0 + cl * 0.5, y, zr(0.55)], [cx0 + cl * 0.5, y, zr(0.86)], [cx0 + cl * 0.08, y, zr(0.86)]];
          this.fillPoly(this.poly(win), 'rgba(160,200,255,0.3)', 'rgba(255,255,255,0.18)', 1);
          const stripe: V3[] = [[cx0, y, zr(0.18)], [cx1, y, zr(0.18)], [cx1, y, zr(0.24)], [cx0, y, zr(0.24)]];
          this.fillPoly(this.poly(stripe), 'rgba(255,255,255,0.55)', null);
        }
        continue;
      }
      if (it.kind === 'pallet') {
        this.fillPoly(xy, shade(it.color, k, alpha), 'rgba(60,35,10,0.45)', 0.8);
        if (f.n[2] === 0) {
          for (const [u0, u1] of [[0.1, 0.4], [0.6, 0.9]]) {
            const hole = this.sub(f.p, u0, u1, 0.22, 0.72);
            this.fillPoly(this.poly(hole), `rgba(30,20,10,${0.75 * alpha})`, null);
          }
        }
        if (it.seq !== undefined) this.hits.push({ seq: it.seq, poly: xy });
        continue;
      }
      const edge = isGoods ? `rgba(0,10,30,${0.35 * alpha})` : 'rgba(0,0,0,0.25)';
      this.fillPoly(xy, shade(it.color, k, alpha), edge, isGoods ? 0.9 : 0.6);
      if (isGoods && f.n[2] === 1 && !dim) {
        // brillo superior tipo film
        const hl = this.sub(f.p, 0.06, 0.94, 0.06, 0.94);
        this.fillPoly(this.poly(hl), null, 'rgba(255,255,255,0.18)', 1);
      }
      if (it.seq !== undefined) this.hits.push({ seq: it.seq, poly: xy });
    }
    if (isGoods && it.label && !dim) this.drawLabel(it, lift);
  }

  private drawLabel(it: Item, lift: number) {
    const top = this.faces(it, lift).find((f) => f.n[2] === 1);
    const side = top ?? this.faces(it, lift)[0];
    if (!side) return;
    const xy = this.poly(side.p);
    let cx = 0, cy = 0, minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
    for (let i = 0; i < 8; i += 2) {
      cx += xy[i]; cy += xy[i + 1];
      minx = Math.min(minx, xy[i]); maxx = Math.max(maxx, xy[i]); miny = Math.min(miny, xy[i + 1]); maxy = Math.max(maxy, xy[i + 1]);
    }
    const size = Math.min(maxx - minx, maxy - miny);
    if (size < 14) return;
    const ctx = this.ctx;
    const fs = Math.max(9, Math.min(15, size * 0.42));
    ctx.font = `700 ${fs}px -apple-system, "Segoe UI", Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 3;
    ctx.fillText(it.label!, cx / 4, cy / 4);
    ctx.shadowBlur = 0;
  }

  private drawWall(it: Item) {
    const w = it.wall!;
    const outer: V3 = [0, 1, 2].map((i) => (w.normal[i] > 0 ? it.max[i] : it.min[i])) as V3;
    const outside = dot(w.normal, sub(this.eye, outer)) > 0;
    const faces = this.faces(it, 0);
    // cara interior (la que mira al interior) o exterior según la cámara
    const face = faces.find((f) => (outside ? dot(f.n, w.normal) > 0 : dot(f.n, w.normal) < 0)) ?? faces[0];
    if (!face) return;
    const xy = this.poly(face.p);
    if (outside) {
      // pared cercana: solo marco y un velo muy suave
      const a = w.solid ? 0.1 : 0.05;
      this.fillPoly(xy, shade(it.color, 1, a), 'rgba(200,220,255,0.45)', 1.1);
    } else {
      const k = this.light([-w.normal[0], -w.normal[1], -w.normal[2]] as V3, 0.7);
      this.fillPoly(xy, shade(it.color, k * 0.92, w.alpha), 'rgba(255,255,255,0.35)', 1);
      if (!w.solid && w.normal[2] === 0) {
        // líneas de lona / puertas
        const ctx = this.ctx;
        ctx.strokeStyle = 'rgba(40,60,90,0.10)';
        ctx.lineWidth = 1;
        const span = w.normal[0] ? 4 : 18;
        for (let i = 1; i < span; i++) {
          const ln = this.sub(face.p, i / span, i / span, 0, 1);
          const p = this.poly([ln[0], ln[1]]);
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.stroke();
        }
      }
    }
  }

  private drawCylinder(it: Item, axis: 'y' | 'z', color: string, rim: string | null, lift = 0, dim = false): number[][] {
    const seg = 22;
    const alpha = dim ? 0.28 : 1;
    const c: V3 = [(it.min[0] + it.max[0]) / 2, (it.min[1] + it.max[1]) / 2, (it.min[2] + it.max[2]) / 2 + lift];
    let r: number, a0: V3, a1: V3, ax: V3;
    if (axis === 'z') {
      r = Math.min(it.max[0] - it.min[0], it.max[1] - it.min[1]) / 2;
      a0 = [c[0], c[1], it.min[2] + lift]; a1 = [c[0], c[1], it.max[2] + lift]; ax = [0, 0, 1];
    } else {
      r = (it.max[2] - it.min[2]) / 2;
      a0 = [c[0], it.min[1], c[2]]; a1 = [c[0], it.max[1], c[2]]; ax = [0, 1, 0];
    }
    const ring = (o: V3) => {
      const pts: V3[] = [];
      for (let i = 0; i < seg; i++) {
        const t = (i / seg) * Math.PI * 2;
        pts.push(axis === 'z' ? [o[0] + Math.cos(t) * r, o[1] + Math.sin(t) * r, o[2]] : [o[0] + Math.cos(t) * r, o[1], o[2] + Math.sin(t) * r]);
      }
      return pts;
    };
    const b = ring(a0), t = ring(a1);
    const hull: number[][] = [];
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      const mid: V3 = [(b[i][0] + b[j][0]) / 2, (b[i][1] + b[j][1]) / 2, (b[i][2] + b[j][2]) / 2];
      const n = norm(axis === 'z' ? [mid[0] - c[0], mid[1] - c[1], 0] : [mid[0] - c[0], 0, mid[2] - c[2]]);
      if (dot(n, sub(this.eye, mid)) <= 0) continue;
      const xy = this.poly([b[i], b[j], t[j], t[i]]);
      this.fillPoly(xy, shade(color, this.light(n), alpha), shade(color, this.light(n), alpha), 0.6);
      hull.push(xy);
    }
    for (const [cap, n] of [[t, ax], [b, [-ax[0], -ax[1], -ax[2]] as V3]] as [V3[], V3][]) {
      if (dot(n, sub(this.eye, cap[0])) <= 0) continue;
      const xy = this.poly(cap);
      this.fillPoly(xy, shade(color, this.light(n) * 1.05, alpha), 'rgba(0,10,30,0.35)', 0.8);
      if (rim) {
        const o = cap === t ? a1 : a0;
        const inner = cap.map((p) => [o[0] + (p[0] - o[0]) * 0.55, o[1] + (p[1] - o[1]) * 0.55, o[2] + (p[2] - o[2]) * 0.55] as V3);
        this.fillPoly(this.poly(inner), rim, null);
      }
      hull.push(xy);
    }
    if (axis === 'z' && it.label && !dim) {
      const s = this.project(a1);
      const pr = this.project([a1[0] + r, a1[1], a1[2]]);
      if (Math.abs(pr[0] - s[0]) > 9) {
        const ctx = this.ctx;
        ctx.font = '700 11px -apple-system, Roboto, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillText(it.label, s[0], s[1]);
      }
    }
    return hull;
  }

  private outlineBox(it: Item, color: string, lw: number) {
    const ctx = this.ctx;
    const [x0, y0, z0] = it.min, [x1, y1, z1] = it.max;
    const P: V3[] = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const S = P.map((p) => this.project(p));
    const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    ctx.strokeStyle = color; ctx.lineWidth = lw;
    ctx.shadowColor = 'rgba(61,139,255,0.9)'; ctx.shadowBlur = 8;
    ctx.beginPath();
    for (const [a, b] of E) { ctx.moveTo(S[a][0], S[a][1]); ctx.lineTo(S[b][0], S[b][1]); }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // ——— selección
  private pick(x: number, y: number): number | null {
    for (let k = this.hits.length - 1; k >= 0; k--) {
      const p = this.hits[k].poly;
      if (pointInPoly(x, y, p)) return this.hits[k].seq;
    }
    return null;
  }

  // ——— entrada táctil / ratón
  private bindInput() {
    const el = this.canvas;
    el.style.touchAction = 'none';
    const pos = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, pos(e));
      this.anim = null;
      const p = pos(e);
      if (this.pointers.size === 1) this.gesture = { x: p.x, y: p.y, t: performance.now(), moved: false };
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.gesture = { x: p.x, y: p.y, t: 0, moved: true, dist: Math.hypot(a.x - b.x, a.y - b.y), mid: [(a.x + b.x) / 2, (a.y + b.y) / 2] };
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId)!;
      const p = pos(e);
      this.pointers.set(e.pointerId, p);
      if (this.pointers.size === 1 && this.gesture) {
        const dx = p.x - prev.x, dy = p.y - prev.y;
        if (Math.hypot(p.x - this.gesture.x, p.y - this.gesture.y) > 6) this.gesture.moved = true;
        if (!this.gesture.moved) return;
        this.cam.yaw -= dx * 0.0085;
        this.cam.pitch = Math.max(2 * D2R, Math.min(89.4 * D2R, this.cam.pitch + dy * 0.0065));
        this.dirty = true;
      } else if (this.pointers.size === 2 && this.gesture?.dist) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mid: [number, number] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        this.zoom(this.gesture.dist / d);
        this.pan(mid[0] - this.gesture.mid![0], mid[1] - this.gesture.mid![1]);
        this.gesture.dist = d; this.gesture.mid = mid;
      }
    });
    const end = (e: PointerEvent) => {
      const g = this.gesture;
      const p = pos(e);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        if (g && !g.moved && performance.now() - g.t < 350) {
          const now = performance.now();
          if (now - this.lastTap < 300) { this.setView(this.preset); this.lastTap = 0; }
          else {
            this.lastTap = now;
            const seq = this.pick(p.x, p.y);
            this.onPick(seq);
          }
        }
        this.gesture = null;
      } else if (this.pointers.size === 1) {
        const [q] = [...this.pointers.values()];
        this.gesture = { x: q.x, y: q.y, t: 0, moved: true };
      }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  }

  private zoom(f: number) {
    const b = this.bounds;
    const ext = Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]);
    this.cam.dist = Math.max(ext * 0.12, Math.min(ext * 6, this.cam.dist * f));
    this.dirty = true;
  }

  private pan(dx: number, dy: number) {
    const k = this.cam.dist / this.focal;
    const { r, u } = this.basis;
    this.cam.target = [
      this.cam.target[0] - (r[0] * dx - u[0] * dy) * k,
      this.cam.target[1] - (r[1] * dx - u[1] * dy) * k,
      this.cam.target[2] - (r[2] * dx - u[2] * dy) * k,
    ];
    this.dirty = true;
  }
}

function pointInPoly(x: number, y: number, p: number[]): boolean {
  // el polígono puede ser una unión de caras: probar cada cuadrilátero/anillo por separado no es necesario
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

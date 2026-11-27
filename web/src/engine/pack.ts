// Motor de colocación: apilado en columnas + colocación en planta (MaxRects)
// respetando paradas de descarga, alturas, puertas, giros y holguras.
import { balanceAxles } from './axles';
import { t } from '../i18n';
import type { LoadLine, VehicleDef, Settings, Placed, PackResult, Unplaced, Compartment } from '../types';

interface Piece { idx: number; line: LoadLine; }
interface Column {
  pieces: Piece[];
  L: number; W: number; H: number;
  weight: number;
  stop: number;
  rotatable: boolean;
}
interface Rect { x: number; y: number; l: number; w: number }
interface Spot { x: number; y: number; l: number; w: number; rot: boolean; score: number }

const MAX_PIECES = 2500;

function fitsCompartment(line: LoadLine, c: Compartment): string | null {
  if (line.H > c.H) return t('Altura {a} cm > interior {b} cm', { a: line.H, b: c.H });
  if (c.doorH && line.H > c.doorH) return t('Altura {a} cm > puerta {b} cm', { a: line.H, b: c.doorH });
  const across = line.rotatable ? Math.min(line.L, line.W) : line.W;
  if (c.doorW && across > c.doorW) return t('Ancho {a} cm > puerta {b} cm', { a: across, b: c.doorW });
  const a = line.L <= c.L && line.W <= c.W;
  const b = line.rotatable && line.W <= c.L && line.L <= c.W;
  if (!a && !b) return t('No cabe en planta');
  return null;
}

// ——— Columnas (apilado)
function buildColumns(lines: LoadLine[], v: VehicleDef, s: Settings, unplaced: Unplaced[]): { cols: Column[]; total: number } {
  const hMin = Math.min(...v.comps.map((c) => c.H));
  const cols: Column[] = [];
  let idx = 0;
  let total = 0;
  for (const line of lines) {
    const qty = Math.max(0, Math.min(Math.floor(line.qty), MAX_PIECES - total));
    if (!qty) continue;
    total += qty;
    const reasons = v.comps.map((c) => fitsCompartment(line, c));
    if (reasons.every((r) => r !== null)) {
      unplaced.push({ lineId: line.id, code: line.code, name: line.name, count: qty, reason: reasons[0]! });
      idx += qty;
      continue;
    }
    let k = 1;
    if (line.stackable && line.canTop && !line.fragile) {
      k = Math.max(1, Math.floor(line.maxLayers || 1));
      k = Math.min(k, Math.max(1, Math.floor(hMin / line.H)));
      if (line.maxTopLoad > 0 && line.weight > 0) k = Math.min(k, 1 + Math.floor(line.maxTopLoad / line.weight));
    }
    for (let i = 0; i < qty; i += k) {
      const n = Math.min(k, qty - i);
      const pieces: Piece[] = [];
      for (let j = 0; j < n; j++) pieces.push({ idx: idx++, line });
      cols.push({ pieces, L: line.L, W: line.W, H: line.H * n, weight: line.weight * n, stop: line.stop, rotatable: line.rotatable });
    }
  }
  if (s.mixedStacking) mergeColumns(cols, hMin);
  return { cols, total };
}

function capacityAbove(c: Column): number {
  // carga adicional que admite la columna encima (kg)
  const top = c.pieces[c.pieces.length - 1].line;
  if (!top.stackable || top.fragile) return 0;
  let cap = Infinity;
  let above = 0;
  for (let i = c.pieces.length - 1; i >= 0; i--) {
    const ln = c.pieces[i].line;
    if (ln.maxTopLoad > 0) cap = Math.min(cap, ln.maxTopLoad - above);
    above += ln.weight;
  }
  return cap;
}

function mergeColumns(cols: Column[], hMax: number) {
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 50) {
    changed = false;
    const bases = [...cols].sort((a, b) => b.weight - a.weight);
    const tops = [...cols].sort((a, b) => a.weight - b.weight);
    const used = new Set<Column>();
    for (const top of tops) {
      if (used.has(top)) continue;
      if (!top.pieces.every((p) => p.line.canTop)) continue;
      for (const base of bases) {
        if (base === top || used.has(base)) continue;
        if (base.stop !== top.stop) continue;
        const same = Math.abs(base.L - top.L) <= 2 && Math.abs(base.W - top.W) <= 2;
        const swap = base.rotatable && top.rotatable && Math.abs(base.L - top.W) <= 2 && Math.abs(base.W - top.L) <= 2;
        if (!same && !swap) continue;
        if (base.H + top.H > hMax) continue;
        if (top.weight > capacityAbove(base)) continue;
        const bottomLine = base.pieces[0].line;
        if (base.pieces.length + top.pieces.length > Math.max(bottomLine.maxLayers, 1)) continue;
        const baseTop = base.pieces[base.pieces.length - 1].line;
        if (top.pieces[0].line.weight > baseTop.weight * 1.5) continue; // no poner lo pesado sobre lo ligero
        base.pieces.push(...top.pieces);
        base.H += top.H;
        base.weight += top.weight;
        base.rotatable = base.rotatable && top.rotatable;
        used.add(top);
        used.add(base);
        cols.splice(cols.indexOf(top), 1);
        changed = true;
        break;
      }
    }
  }
}

// ——— MaxRects
class Floor {
  free: Rect[];
  constructor(public L: number, public W: number) { this.free = [{ x: 0, y: 0, l: L, w: W }]; }

  find(l: number, w: number, barrier: number, mode: 'end' | 'start'): Spot | null {
    let best: Spot | null = null;
    for (const fr of this.free) {
      if (fr.w < w) continue;
      const x0 = Math.max(fr.x, barrier);
      if (fr.x + fr.l - x0 < l) continue;
      const score = mode === 'end' ? (x0 + l) * 1e4 + fr.y : x0 * 1e4 + fr.y;
      if (!best || score < best.score) best = { x: x0, y: fr.y, l, w, rot: false, score };
    }
    return best;
  }

  place(r: Rect) {
    const out: Rect[] = [];
    for (const fr of this.free) {
      if (r.x >= fr.x + fr.l || r.x + r.l <= fr.x || r.y >= fr.y + fr.w || r.y + r.w <= fr.y) { out.push(fr); continue; }
      if (r.x > fr.x) out.push({ x: fr.x, y: fr.y, l: r.x - fr.x, w: fr.w });
      if (r.x + r.l < fr.x + fr.l) out.push({ x: r.x + r.l, y: fr.y, l: fr.x + fr.l - (r.x + r.l), w: fr.w });
      if (r.y > fr.y) out.push({ x: fr.x, y: fr.y, l: fr.l, w: r.y - fr.y });
      if (r.y + r.w < fr.y + fr.w) out.push({ x: fr.x, y: r.y + r.w, l: fr.l, w: fr.y + fr.w - (r.y + r.w) });
    }
    // eliminar rectángulos contenidos en otros
    this.free = out.filter((a, i) => !out.some((b, j) => j !== i &&
      a.x >= b.x && a.y >= b.y && a.x + a.l <= b.x + b.l && a.y + a.w <= b.y + b.w &&
      (j < i || a.x !== b.x || a.y !== b.y || a.l !== b.l || a.w !== b.w)));
  }
}

type Strategy = 'free' | 'cross' | 'long' | 'start';

interface ColPlacement { col: Column; comp: number; x: number; y: number; l: number; w: number; rot: boolean }

function orientations(col: Column, strat: Strategy): { l: number; w: number; rot: boolean }[] {
  const a = { l: col.L, w: col.W, rot: false };
  const b = { l: col.W, w: col.L, rot: true };
  if (!col.rotatable || col.L === col.W) return [a];
  const longAlong = col.L >= col.W ? a : b;
  const longAcross = col.L >= col.W ? b : a;
  if (strat === 'cross') return [longAcross, longAlong];
  if (strat === 'long') return [longAlong, longAcross];
  return [a, b];
}

function placeColumns(cols: Column[], v: VehicleDef, s: Settings, strat: Strategy) {
  const g = Math.max(0, s.gap);
  const floors = v.comps.map((c) => new Floor(c.L + g, c.W + g));
  const barrier = v.comps.map(() => 0);
  const sorted = [...cols].sort((a, b) =>
    b.stop - a.stop || b.L * b.W - a.L * a.W || b.H - a.H || b.weight - a.weight);
  const placements: ColPlacement[] = [];
  const left: Column[] = [];
  let compIdx = 0;
  let i = 0;
  while (i < sorted.length) {
    const stop = sorted[i].stop;
    const group: Column[] = [];
    while (i < sorted.length && sorted[i].stop === stop) group.push(sorted[i++]);
    const startComp = compIdx;
    const groupMaxX = v.comps.map(() => -1);
    for (const col of group) {
      let done = false;
      for (let k = startComp; k < v.comps.length && !done; k++) {
        const c = v.comps[k];
        if (col.H > c.H) continue;
        let best: Spot | null = null;
        const ors = orientations(col, strat);
        for (let oi = 0; oi < ors.length; oi++) {
          const o = ors[oi];
          if (o.w > c.W || o.l > c.L) continue;
          const sp = floors[k].find(o.l + g, o.w + g, barrier[k], strat === 'start' ? 'start' : 'end');
          if (!sp) continue;
          sp.rot = o.rot;
          sp.l = o.l; sp.w = o.w;
          // en estrategias con preferencia, la primera orientación que cabe manda
          if (strat === 'cross' || strat === 'long') { best = sp; break; }
          if (!best || sp.score < best.score) best = sp;
        }
        if (best) {
          floors[k].place({ x: best.x, y: best.y, l: best.l + g, w: best.w + g });
          placements.push({ col, comp: k, x: best.x, y: best.y, l: best.l, w: best.w, rot: best.rot });
          groupMaxX[k] = Math.max(groupMaxX[k], best.x);
          compIdx = Math.max(compIdx, k);
          done = true;
        }
      }
      if (!done) left.push(col);
    }
    groupMaxX.forEach((x, k) => { if (x >= 0) barrier[k] = Math.max(barrier[k], x); });
  }
  return { placements, left };
}

export function pack(lines: LoadLine[], v: VehicleDef, s: Settings, quick = false): PackResult {
  const unplaced: Unplaced[] = [];
  const { cols, total } = buildColumns(lines, v, s, unplaced);
  const strategies: Strategy[] = quick ? ['long', 'cross', 'free'] : ['long', 'cross', 'free', 'start'];
  let best: { placements: ColPlacement[]; left: Column[]; strat: Strategy; score: number[] } | null = null;
  for (const st of strategies) {
    const r = placeColumns(cols, v, s, st);
    const pieces = r.placements.reduce((n, p) => n + p.col.pieces.length, 0);
    const weight = r.placements.reduce((n, p) => n + p.col.weight, 0);
    const len = r.placements.reduce((m, p) => Math.max(m, v.comps[p.comp].gx + p.x + p.l), 0);
    const score = [pieces, weight, -len];
    if (!best || cmp(score, best.score) > 0) best = { ...r, strat: st, score };
  }
  const b = best!;

  // centrar lateralmente la carga de cada compartimento
  const shiftY = v.comps.map((c, k) => {
    const ps = b.placements.filter((p) => p.comp === k);
    if (!ps.length) return 0;
    const maxY = Math.max(...ps.map((p) => p.y + p.w));
    return Math.max(0, (c.W - maxY) / 2);
  });

  const placed: Placed[] = [];
  for (const p of b.placements) {
    let z = 0;
    p.col.pieces.forEach((pc, li) => {
      const ln = pc.line;
      placed.push({
        i: pc.idx, seq: 0, lineId: ln.id, code: ln.code, comp: p.comp,
        x: p.x, y: p.y + shiftY[p.comp], z, l: p.l, w: p.w, h: ln.H,
        weight: ln.weight, stop: ln.stop, shape: ln.shape, palletH: ln.palletH, color: ln.color,
        rotated: p.rot, layer: li + 1,
      });
      z += ln.H;
    });
  }
  placed.sort((a, b2) => a.comp - b2.comp || Math.round(a.x / 10) - Math.round(b2.x / 10) || a.z - b2.z || a.y - b2.y);
  placed.forEach((p, i) => (p.seq = i));

  // sin espacio
  const leftByLine = new Map<string, Unplaced>();
  for (const col of b.left) {
    for (const pc of col.pieces) {
      const u = leftByLine.get(pc.line.id) ?? { lineId: pc.line.id, code: pc.line.code, name: pc.line.name, count: 0, reason: t('Sin espacio libre') };
      u.count++;
      leftByLine.set(pc.line.id, u);
    }
  }
  unplaced.push(...leftByLine.values());

  const usedLen = v.comps.map((_, k) => placed.filter((p) => p.comp === k).reduce((m, p) => Math.max(m, p.x + p.l), 0));
  const res: PackResult = { vehicle: v, placed, unplaced, totalPieces: total, strategy: b.strat, usedLen };
  balanceAxles(res);
  return res;
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

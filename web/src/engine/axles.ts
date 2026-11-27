// Reparto de pesos por ejes (modelo de viga apoyada en dos puntos por cada caja/semirremolque)
import type { VehicleDef, Placed, PackResult } from '../types';

export interface AxleLoad { id: string; name: string; load: number; limit: number; ratio: number }

export function axleLoads(v: VehicleDef, placed: Placed[], offsets: number[] = []): AxleLoad[] {
  const map = new Map(v.groups.map((gr) => [gr.id, gr.tare]));
  for (const c of v.carriers) {
    const span = c.rear.x - c.front.x;
    let front = c.tareFront;
    let rear = c.tareRear;
    for (const p of placed) {
      if (p.comp !== c.comp) continue;
      const cx = p.x + p.l / 2 + (offsets[c.comp] ?? 0);
      const r = (p.weight * (cx - c.front.x)) / span;
      rear += r;
      front += p.weight - r;
    }
    for (const t of c.front.to) map.set(t.g, (map.get(t.g) ?? 0) + front * t.f);
    for (const t of c.rear.to) map.set(t.g, (map.get(t.g) ?? 0) + rear * t.f);
  }
  return v.groups.map((gr) => {
    const load = Math.round(map.get(gr.id) ?? 0);
    return { id: gr.id, name: gr.name, load, limit: gr.limit, ratio: load / gr.limit };
  });
}

export function maxRatio(a: AxleLoad[]) { return Math.max(...a.map((x) => x.ratio)); }


// Si algún eje se pasa y hay hueco libre, desplaza la carga hacia atrás lo justo para equilibrar.
export function balanceAxles(res: PackResult): void {
  const v = res.vehicle;
  if (!res.placed.length) return;
  const off = v.comps.map(() => 0);
  let cur = maxRatio(axleLoads(v, res.placed));
  for (let pass = 0; pass < v.comps.length && cur > 1; pass++) {
    let best = { r: cur, k: -1, cm: 0 };
    v.comps.forEach((c, k) => {
      const free = c.L - res.usedLen[k] - off[k];
      for (let cm = 5; cm <= free; cm += 5) {
        const o = off.map((x, j) => (j === k ? x + cm : x));
        const r = maxRatio(axleLoads(v, res.placed, o));
        if (r < best.r - 0.002) best = { r, k, cm };
        if (r <= 0.985) break; // primer desplazamiento suficiente: el menor posible
      }
    });
    if (best.k < 0) break;
    off[best.k] += best.cm;
    cur = best.r;
  }
  const shifted = off.map((cm, comp) => ({ comp, cm })).filter((x) => x.cm > 0);
  if (!shifted.length) return;
  for (const p of res.placed) p.x += off[p.comp];
  res.usedLen = res.usedLen.map((u, k) => u + off[k]);
  res.shifted = shifted;
}

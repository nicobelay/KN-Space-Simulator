// Análisis del plan: pesos, ejes, centro de gravedad, ocupación, ADR, frío, sujeción y avisos.
import type { LoadLine, PackResult, Settings, VehicleDef, Placed } from '../types';
import { payloadOf, gvwOf, tareOf, volumeOf, floorOf, VEHICLES } from '../data/vehicles';
import { pack } from './pack';
import { t, locale } from '../i18n';
import { regimeFor } from '../data/regimes';
import { axleLoads, maxRatio } from './axles';
export { axleLoads } from './axles';

export type Level = 'ok' | 'info' | 'warn' | 'error';
export interface Alert { level: Level; title: string; detail?: string }
import type { AxleLoad } from './axles';
export type { AxleLoad } from './axles';

export interface Analysis {
  weight: number; payload: number; gvw: number | null; gross: number; tare: number;
  volume: number; volumeCap: number;
  floorArea: number; floorCap: number;
  ldm: number; ldmCap: number; usedLen: number; eurEq: number;
  placedCount: number; totalPieces: number;
  cog: { x: number; y: number; z: number; xPct: number; yOff: number };
  axles: AxleLoad[];
  shift: { comp: number; cm: number; before: number; after: number } | null;
  straps: { needed: number; perRow: number; rows: number; mu: number };
  adr: { points: number; exempt: boolean; classes: string[]; conflicts: string[]; hasAdr: boolean };
  temps: string[];
  alerts: Alert[];
  status: Level;
}

const g = 9.81;

function adrCheck(lines: LoadLine[]) {
  const adr = lines.filter((l) => l.adrClass && l.qty > 0);
  const classes = [...new Set(adr.map((l) => l.adrClass))].sort();
  const mult = [Infinity, 50, 3, 1, 0];
  let points = 0;
  let cat0 = false;
  for (const l of adr) {
    const kg = l.weight * l.qty;
    if (l.adrCat === 0) cat0 = true;
    else points += kg * mult[l.adrCat];
  }
  const conflicts: string[] = [];
  if (classes.includes('1') && classes.some((c) => c !== '1')) conflicts.push(t('Clase 1 (explosivos) no puede cargarse en común con otras clases (ADR 7.5.2.1).'));
  const toxic = adr.some((l) => l.adrClass === '6.1' || l.adrClass === '6.2');
  if (toxic && lines.some((l) => l.food && l.qty > 0)) conflicts.push(t('Clases 6.1/6.2 junto a alimentos: requiere separación (ADR 7.5.4).'));
  const exempt = adr.length > 0 && !cat0 && points <= 1000;
  return { points: Math.round(points), exempt, classes, conflicts, hasAdr: adr.length > 0, cat0 };
}

export function analyze(lines: LoadLine[], res: PackResult, s: Settings): Analysis {
  const v = res.vehicle;
  const alerts: Alert[] = [];
  const placed = res.placed;
  const weight = placed.reduce((n, p) => n + p.weight, 0);
  const totalWeightAll = lines.reduce((n, l) => n + l.weight * Math.max(0, l.qty), 0);
  const payload = payloadOf(v, s.regime);
  const gvw = gvwOf(v, s.regime);
  const tare = tareOf(v);
  const volume = placed.reduce((n, p) => n + (p.l * p.w * p.h) / 1e6, 0);
  const volumeCap = volumeOf(v);
  const floorArea = placed.filter((p) => p.layer === 1).reduce((n, p) => n + (p.l * p.w) / 1e4, 0);
  const floorCap = floorOf(v);
  const avgW = v.comps[0].W;
  const ldm = floorArea / 2.4;
  const ldmCap = v.comps.reduce((n, c) => n + Math.min(c.L / 100, (c.L * c.W) / 1e4 / 2.4), 0);
  const usedLen = res.usedLen.reduce((a, b) => a + b, 0) / 100;

  // centro de gravedad (global)
  let cx = 0, cy = 0, cz = 0;
  for (const p of placed) {
    const c = v.comps[p.comp];
    cx += p.weight * (c.gx + p.x + p.l / 2);
    cy += p.weight * (p.y + p.w / 2);
    cz += p.weight * (p.z + p.h / 2);
  }
  const W = weight || 1;
  cx /= W; cy /= W; cz /= W;
  const totalLen = v.comps[v.comps.length - 1].gx + v.comps[v.comps.length - 1].L;
  const cog = { x: cx, y: cy, z: cz, xPct: weight ? cx / totalLen : 0, yOff: weight ? cy - avgW / 2 : 0 };

  const axles = axleLoads(v, placed);

  // propuesta de desplazamiento longitudinal (si sobra espacio y mejora ejes)
  let shift: Analysis['shift'] = null;
  const r0 = maxRatio(axles);
  if (placed.length && r0 > 1) {
    let bestR = r0, bestCm = 0, bestComp = 0;
    v.comps.forEach((c, k) => {
      const free = c.L - res.usedLen[k];
      for (let cm = 10; cm <= free; cm += 10) {
        const off = v.comps.map((_, j) => (j === k ? cm : 0));
        const r = maxRatio(axleLoads(v, placed, off));
        if (r < bestR - 0.005) { bestR = r; bestCm = cm; bestComp = k; }
      }
    });
    if (bestCm) shift = { comp: bestComp, cm: bestCm, before: r0, after: bestR };
  }

  // sujeción orientativa (EN 12195-1, amarre por fricción top-over, α = 90°)
  const mu = Math.max(0.05, s.friction);
  const sideways = 0.5;
  const fPerStrap = 2 * mu * (s.strapSTF * 10); // N
  const rowsSet = new Set(placed.filter((p) => p.layer === 1).map((p) => `${p.comp}-${Math.round(p.x / 20)}`));
  const rows = rowsSet.size;
  let needed = 0;
  if (mu < sideways && weight > 0) needed = Math.ceil((weight * g * (sideways - mu)) / fPerStrap);
  const perRow = rows ? Math.max(1, Math.ceil(needed / rows)) : 0;
  needed = Math.max(needed, rows ? Math.ceil(rows / 2) : 0);
  const straps = { needed, perRow, rows, mu };

  const adr = adrCheck(lines);
  const temps = [...new Set(lines.filter((l) => l.qty > 0).map((l) => l.temp))];

  // ——— avisos
  if (!lines.some((l) => l.qty > 0)) alerts.push({ level: 'info', title: t('Añade carga para empezar'), detail: t('Pestaña Carga → Añadir.') });
  const noWeight = lines.filter((l) => l.qty > 0 && !(l.weight > 0));
  if (noWeight.length) alerts.push({ level: 'warn', title: t('Sin peso: {c}', { c: noWeight.map((l) => l.code).join(', ') }), detail: t('Indica el peso para calcular carga útil, ejes y sujeción.') });
  const unplacedN = res.unplaced.reduce((n, u) => n + u.count, 0);
  if (unplacedN) alerts.push({ level: 'error', title: t('{n} bultos no caben', { n: unplacedN }), detail: res.unplaced.map((u) => `${u.code} ${u.name}: ${u.count} (${u.reason})`).join(' · ') });
  if (gvw === null) alerts.push({ level: 'error', title: t('Conjunto no permitido con la normativa de {p}', { p: t(regimeFor(s.regime).name) }), detail: t(regimeFor(s.regime).note) });
  if (weight > payload) alerts.push({ level: 'error', title: t('Sobrepeso: {w} por encima de la carga útil', { w: fmtKg(weight - payload) }), detail: t('Carga útil {p} con MMA {g}.', { p: fmtKg(payload), g: fmtKg(gvw ?? v.gvwES) }) });
  else if (weight > payload * 0.95) alerts.push({ level: 'warn', title: t('Al límite de carga útil'), detail: t('{n} % de {p}.', { n: Math.round((weight / payload) * 100), p: fmtKg(payload) }) });
  for (const a of axles) {
    if (a.ratio > 1) alerts.push({ level: 'error', title: `${t(a.name)}: ${fmtKg(a.load)} (${t('máx.')} ${fmtKg(a.limit)})`, detail: shift ? t('Desplaza la carga {n} cm hacia atrás para corregirlo.', { n: shift.cm }) : t('Redistribuye la carga.') });
    else if (a.ratio > 0.95) alerts.push({ level: 'warn', title: t('{a} al {n} %', { a: t(a.name), n: Math.round(a.ratio * 100) }) });
  }
  const driven = v.groups.filter((gr) => gr.driven).map((gr) => axles.find((a) => a.id === gr.id)!);
  const gross = weight + tare;
  if (driven.length && weight > payload * 0.3) {
    const dl = driven.reduce((n, a) => n + a.load, 0);
    if (dl < gross * 0.25) alerts.push({ level: 'warn', title: t('Poca carga sobre el eje motriz'), detail: t('{n} % del total (mín. 25 %): riesgo de pérdida de tracción.', { n: Math.round((dl / gross) * 100) }) });
  }
  if (weight && Math.abs(cog.yOff) > avgW * 0.08) alerts.push({ level: 'warn', title: t('Carga descompensada lateralmente'), detail: (cog.yOff < 0 ? t('Centro de gravedad desplazado {n} cm hacia la izquierda.', { n: Math.round(Math.abs(cog.yOff)) }) : t('Centro de gravedad desplazado {n} cm hacia la derecha.', { n: Math.round(Math.abs(cog.yOff)) })) });
  const hRef = v.comps[0].H;
  if (weight > payload * 0.4 && cog.z > hRef * 0.55) alerts.push({ level: 'warn', title: t('Centro de gravedad alto'), detail: t('{n} cm sobre el suelo de carga: precaución en curvas y rotondas.', { n: Math.round(cog.z) }) });
  if (temps.length > 1) alerts.push({ level: 'warn', title: t('Mercancía con temperaturas distintas'), detail: t('Necesitas un frigorífico multitemperatura o separar envíos.') });
  if (temps.some((x) => x !== 'ambient') && !v.reefer) alerts.push({ level: 'error', title: t('La carga necesita frío y el vehículo no es frigorífico') });
  if (adr.conflicts.length) adr.conflicts.forEach((c) => alerts.push({ level: 'error', title: t('Incompatibilidad ADR'), detail: c }));
  if (adr.hasAdr) {
    if (adr.exempt) alerts.push({ level: 'info', title: t('ADR exento por 1.1.3.6 ({n} puntos ≤ 1000)', { n: adr.points }), detail: t('Llevar extintor 2 kg y documentación de transporte.') });
    else alerts.push({ level: 'warn', title: `${t('ADR completo')} (${adr.cat0 ? t('categoría 0') : adr.points + ' ' + t('puntos')})`, detail: t('Paneles naranja, conductor con carné ADR y equipamiento completo.') });
  }
  for (const sh of res.shifted ?? []) alerts.push({ level: 'info', title: t('Carga separada {n} cm del frontal', { n: sh.cm }) + (v.comps.length > 1 ? ' (' + t(v.comps[sh.comp].name) + ')' : ''), detail: t('Así se equilibra el peso por ejes. Bloquea el hueco delantero con barras o calzos.') });
  const fragileUnder = placed.some((p) => p.layer > 1 && lines.find((l) => l.id === p.lineId)?.fragile);
  if (fragileUnder) alerts.push({ level: 'warn', title: t('Hay carga frágil apilada') });
  if (v.reefer && placed.some((p) => p.z + p.h > v.comps[p.comp].H - 10)) alerts.push({ level: 'info', title: t('Frío: deja ≥ 10 cm libres bajo el techo'), detail: t('Para que circule el aire del equipo frigorífico.') });
  if (totalWeightAll > 0 && !alerts.some((a) => a.level === 'error' || a.level === 'warn')) alerts.unshift({ level: 'ok', title: t('Plan de carga válido'), detail: t('Peso, ejes y espacio dentro de límites.') });

  const status: Level = alerts.some((a) => a.level === 'error') ? 'error' : alerts.some((a) => a.level === 'warn') ? 'warn' : 'ok';
  return {
    weight, payload, gvw, gross, tare, volume, volumeCap, floorArea, floorCap, ldm, ldmCap, usedLen,
    eurEq: ldm / 0.4, placedCount: placed.length, totalPieces: res.totalPieces,
    cog, axles, shift, straps, adr, temps, alerts, status,
  };
}

export interface Recommendation { vehicle: VehicleDef; fits: boolean; fill: number; weightPct: number; reason?: string }

export function recommend(lines: LoadLine[], s: Settings): Recommendation[] {
  const active = lines.filter((l) => l.qty > 0);
  if (!active.length) return [];
  const needsCold = active.some((l) => l.temp !== 'ambient');
  const out: Recommendation[] = [];
  for (const v of VEHICLES) {
    if (gvwOf(v, s.regime) === null) continue;
    if (needsCold && !v.reefer) continue;
    const res = pack(active, v, s, true);
    const a = analyze(active, res, s);
    const unplaced = res.unplaced.reduce((n, u) => n + u.count, 0);
    const axOk = a.axles.every((x) => x.ratio <= 1) || !!a.shift && a.shift.after <= 1;
    const fits = unplaced === 0 && a.weight <= a.payload && axOk;
    out.push({
      vehicle: v, fits, fill: a.floorArea / a.floorCap, weightPct: a.weight / a.payload,
      reason: unplaced ? t('{n} bultos no caben', { n: unplaced }) : a.weight > a.payload ? t('Sobrepeso') : !axOk ? t('Ejes sobrecargados') : undefined,
    });
  }
  const odd = (v: VehicleDef) => (v.reefer && !needsCold ? 2 : 0) + (v.category === 'container' || v.category === 'combo' ? 1 : 0);
  return out.sort((a, b) => Number(b.fits) - Number(a.fits) ||
    (a.fits ? odd(a.vehicle) - odd(b.vehicle) || payloadOf(a.vehicle, s.regime) - payloadOf(b.vehicle, s.regime) || floorOf(a.vehicle) - floorOf(b.vehicle) : b.fill - a.fill));
}

export function fmtKg(kg: number): string {
  if (Math.abs(kg) >= 1000) return `${(kg / 1000).toLocaleString(locale(), { maximumFractionDigits: 2, minimumFractionDigits: kg % 1000 ? 1 : 0 })} t`;
  return `${Math.round(kg).toLocaleString(locale())} kg`;
}

// Catálogo de vehículos de transporte por carretera.
// Medidas interiores aproximadas de mercado (cm). Taras, posiciones de ejes y límites
// son valores típicos para estimar; cada vehículo real tiene su ficha técnica (ITV).
import type { VehicleDef, Body, Compartment, AxleGroup, Carrier, Geom } from '../types';
import { regimeFor } from './regimes';

const TRACTOR_FRONT = 8000; // eje delantero tractora (técnico típico)
const DRIVE = 11500; // eje motriz (límite legal)
const TRI = 24000; // grupo triple semirremolque (separación 1,30-1,40 m)
const TANDEM = 18000; // grupo doble (separación 1,30-1,80 m)
const FW_FRONT = 0.135; // reparto de la quinta rueda sobre el eje delantero

interface SemiOpts {
  id: string; name: string; short: string; body: Body;
  L: number; W: number; H: number; deck: number;
  tareTrailer: number; tareTractor?: number;
  eur: number; reefer?: boolean; sideLoad: boolean; topLoad?: boolean;
  doorW?: number; doorH?: number; maxPayloadTech?: number;
  category?: 'semi' | 'container'; notes?: string; wheelR?: number;
}

function semi(o: SemiOpts): VehicleDef {
  const kp = 110;
  const ax = Math.max(kp + 380, o.L - 450);
  const tt = o.tareTractor ?? 7500;
  const comps: Compartment[] = [{ name: 'Semirremolque', L: o.L, W: o.W, H: o.H, gx: 0, deck: o.deck, doorW: o.doorW, doorH: o.doorH }];
  const groups: AxleGroup[] = [
    { id: 'tf', name: 'Eje delantero tractora', limit: TRACTOR_FRONT, tare: Math.round(tt * 0.69) },
    { id: 'td', name: 'Eje motriz tractora', limit: DRIVE, tare: Math.round(tt * 0.31), driven: true },
    { id: 'tr', name: o.L < 900 ? 'Ejes semirremolque (2)' : 'Ejes semirremolque (3)', limit: o.L < 900 ? TANDEM : TRI, tare: 0 },
  ];
  const carriers: Carrier[] = [{
    comp: 0,
    front: { x: kp, to: [{ g: 'tf', f: FW_FRONT }, { g: 'td', f: 1 - FW_FRONT }] },
    rear: { x: ax, to: [{ g: 'tr', f: 1 }] },
    tareFront: Math.round(o.tareTrailer * 0.36), tareRear: Math.round(o.tareTrailer * 0.64),
  }];
  const r = o.wheelR ?? 50;
  const drive = kp + 50;
  const front = drive - 370;
  const trailerAxles = o.L < 900 ? [ax - 65, ax + 65] : [ax - 131, ax, ax + 131];
  const geom: Geom = {
    wheels: [front, drive, ...trailerAxles].map((x) => ({ x, r })),
    cab: { x0: front - 145, x1: -95, top: 395, kind: 'tractor' },
    chassis: [{ x0: front - 150, x1: drive + 90, z: 105 }, { x0: 40, x1: o.L - 30, z: o.deck - 14 }],
  };
  return {
    id: o.id, name: o.name, short: o.short, category: o.category ?? 'semi', body: o.body,
    comps, groups, carriers, gvwES: 44000, gvwEU: 40000, maxPayloadTech: o.maxPayloadTech,
    reefer: o.reefer, sideLoad: o.sideLoad, topLoad: o.topLoad, eurNominal: o.eur, notes: o.notes, geom,
  };
}

interface RigidOpts {
  id: string; name: string; short: string; body: Body; category?: 'van' | 'rigid';
  L: number; W: number; H: number; deck: number;
  fa: number; ra: number; rearAxles?: 1 | 2;
  tareF: number; tareR: number; limF: number; limR: number; gvw: number;
  eur: number; sideLoad: boolean; doorW?: number; doorH?: number; reefer?: boolean; notes?: string; wheelR?: number;
}

function rigid(o: RigidOpts): VehicleDef {
  const comps: Compartment[] = [{ name: 'Caja', L: o.L, W: o.W, H: o.H, gx: 0, deck: o.deck, doorW: o.doorW, doorH: o.doorH }];
  const two = o.rearAxles === 2;
  const groups: AxleGroup[] = [
    { id: 'f', name: 'Eje delantero', limit: o.limF, tare: 0 },
    { id: 'r', name: two ? 'Ejes traseros (2)' : 'Eje trasero', limit: o.limR, tare: 0, driven: true },
  ];
  const carriers: Carrier[] = [{
    comp: 0, front: { x: o.fa, to: [{ g: 'f', f: 1 }] }, rear: { x: o.ra, to: [{ g: 'r', f: 1 }] },
    tareFront: o.tareF, tareRear: o.tareR,
  }];
  const r = o.wheelR ?? (o.category === 'van' ? 34 : 48);
  const van = o.category === 'van';
  const geom: Geom = {
    wheels: [o.fa, ...(two ? [o.ra - 68, o.ra + 68] : [o.ra])].map((x) => ({ x, r })),
    cab: van
      ? { x0: o.fa - 95, x1: 0, top: o.deck + o.H + 6, kind: 'van' }
      : { x0: o.fa - 140, x1: -14, top: Math.min(o.deck + o.H + 25, 380), kind: 'rigid' },
    chassis: [{ x0: o.fa - 120, x1: o.L - 40, z: o.deck - 12 }],
  };
  return {
    id: o.id, name: o.name, short: o.short, category: o.category ?? 'rigid', body: o.body,
    comps, groups, carriers, gvwES: o.gvw, gvwEU: o.gvw, reefer: o.reefer,
    sideLoad: o.sideLoad, eurNominal: o.eur, notes: o.notes, geom,
  };
}

export const VEHICLES: VehicleDef[] = [
  // ——— Furgonetas
  rigid({
    id: 'van-l3h2', name: 'Furgoneta 3,5 t (L3H2)', short: 'Furgoneta', body: 'furgon', category: 'van',
    L: 430, W: 178, H: 194, deck: 62, fa: -140, ra: 290, tareF: 1350, tareR: 950, limF: 1850, limR: 2250, gvw: 3500,
    eur: 5, sideLoad: false, doorW: 156, doorH: 184, notes: 'Pasos de rueda interiores: ancho útil entre ellos ≈ 135 cm.',
  }),
  rigid({
    id: 'van-box', name: 'Furgón carrozado 3,5 t + trampilla', short: 'Furgón 3,5 t', body: 'caja', category: 'van',
    L: 450, W: 210, H: 220, deck: 75, fa: -120, ra: 300, tareF: 1400, tareR: 1200, limF: 1850, limR: 2300, gvw: 3500,
    eur: 8, sideLoad: false, doorW: 200, doorH: 210, notes: 'Trampilla elevadora: máx. habitual 500-750 kg por maniobra.',
  }),
  // ——— Rígidos
  rigid({
    id: 'rig-7', name: 'Camión rígido 7,5 t', short: 'Rígido 7,5 t', body: 'caja',
    L: 620, W: 245, H: 240, deck: 95, fa: -100, ra: 330, tareF: 2500, tareR: 2100, limF: 3300, limR: 5300, gvw: 7500,
    eur: 15, sideLoad: false, doorW: 240, doorH: 230,
  }),
  rigid({
    id: 'rig-12', name: 'Camión rígido 12 t', short: 'Rígido 12 t', body: 'lona',
    L: 720, W: 248, H: 250, deck: 105, fa: -100, ra: 440, tareF: 3600, tareR: 3200, limF: 4700, limR: 8500, gvw: 12000,
    eur: 18, sideLoad: true,
  }),
  rigid({
    id: 'rig-18', name: 'Camión rígido 18 t (2 ejes)', short: 'Rígido 18 t', body: 'lona',
    L: 750, W: 248, H: 270, deck: 115, fa: -100, ra: 490, tareF: 5000, tareR: 3500, limF: 7100, limR: 11500, gvw: 18000,
    eur: 18, sideLoad: true,
  }),
  rigid({
    id: 'rig-26', name: 'Camión rígido 26 t (3 ejes)', short: 'Rígido 26 t', body: 'lona',
    L: 950, W: 248, H: 270, deck: 120, fa: -110, ra: 580, rearAxles: 2, tareF: 5400, tareR: 5600, limF: 8000, limR: 19000, gvw: 26000,
    eur: 23, sideLoad: true,
  }),
  rigid({
    id: 'rig-frigo', name: 'Rígido frigorífico 18 t', short: 'Rígido frigo', body: 'frigo',
    L: 730, W: 246, H: 245, deck: 120, fa: -100, ra: 490, tareF: 5600, tareR: 3900, limF: 7100, limR: 11500, gvw: 18000,
    eur: 18, sideLoad: false, reefer: true, doorW: 240, doorH: 240,
  }),
  // ——— Semirremolques
  semi({ id: 'semi-lona', name: 'Tráiler lona (tautliner) 13,6 m', short: 'Tráiler lona', body: 'lona', L: 1360, W: 248, H: 270, deck: 125, tareTrailer: 6800, eur: 33, sideLoad: true, topLoad: true }),
  semi({ id: 'semi-mega', name: 'Megatráiler 13,6 m (3 m interior)', short: 'Mega', body: 'mega', L: 1360, W: 248, H: 300, deck: 95, tareTrailer: 7300, eur: 33, sideLoad: true, topLoad: true, wheelR: 40, notes: 'Requiere tractora de quinta rueda baja.' }),
  semi({ id: 'semi-caja', name: 'Semirremolque caja cerrada 13,6 m', short: 'Caja cerrada', body: 'caja', L: 1360, W: 248, H: 265, deck: 125, tareTrailer: 7600, eur: 33, sideLoad: false, doorW: 244, doorH: 260 }),
  semi({ id: 'semi-frigo', name: 'Semirremolque frigorífico 13,4 m', short: 'Frigorífico', body: 'frigo', L: 1340, W: 246, H: 260, deck: 125, tareTrailer: 9000, eur: 33, reefer: true, sideLoad: false, doorW: 244, doorH: 255, notes: 'Rango −25 °C a +25 °C. Dejar circulación de aire: no cargar pegado al techo ni a las puertas.' }),
  semi({ id: 'semi-plataforma', name: 'Plataforma 13,6 m', short: 'Plataforma', body: 'plataforma', L: 1360, W: 248, H: 270, deck: 130, tareTrailer: 6000, eur: 33, sideLoad: true, topLoad: true, notes: 'Altura libre calculada hasta 4,00 m de gálibo total.' }),
  // ——— Contenedores sobre chasis
  semi({ id: 'cont-20', name: "Contenedor 20' Dry Van", short: "20' DV", body: 'contenedor', category: 'container', L: 589, W: 235, H: 239, deck: 125, tareTrailer: 4300 + 2200, eur: 11, sideLoad: false, doorW: 234, doorH: 228, maxPayloadTech: 28200 }),
  semi({ id: 'cont-40', name: "Contenedor 40' Dry Van", short: "40' DV", body: 'contenedor', category: 'container', L: 1203, W: 235, H: 239, deck: 125, tareTrailer: 4800 + 3750, eur: 24, sideLoad: false, doorW: 234, doorH: 228, maxPayloadTech: 26700 }),
  semi({ id: 'cont-40hc', name: "Contenedor 40' High Cube", short: "40' HC", body: 'contenedor', category: 'container', L: 1203, W: 235, H: 269, deck: 125, tareTrailer: 4800 + 3900, eur: 24, sideLoad: false, doorW: 234, doorH: 258, maxPayloadTech: 26500 }),
  semi({ id: 'cont-45pw', name: "Contenedor 45' HC Pallet-wide", short: "45' PW", body: 'contenedor', category: 'container', L: 1355, W: 244, H: 269, deck: 125, tareTrailer: 5000 + 4800, eur: 33, sideLoad: false, doorW: 240, doorH: 258, maxPayloadTech: 27700 }),
  semi({ id: 'cont-40rf', name: "Contenedor 40' Reefer HC", short: "40' Reefer", body: 'contenedor', category: 'container', L: 1158, W: 229, H: 255, deck: 125, tareTrailer: 4800 + 4600, eur: 23, reefer: true, sideLoad: false, doorW: 229, doorH: 250, maxPayloadTech: 29000 }),
];

// ——— Conjuntos largos (definidos a mano)
function roadTrain(): VehicleDef {
  const truck: Compartment = { name: 'Camión', L: 770, W: 248, H: 300, gx: 0, deck: 95 };
  const trailer: Compartment = { name: 'Remolque', L: 770, W: 248, H: 300, gx: 770 + 90, deck: 95 };
  return {
    id: 'road-train', name: 'Tren de carretera volumen 2 × 7,7 m', short: 'Tren carretera', category: 'combo', body: 'mega',
    comps: [truck, trailer],
    groups: [
      { id: 'f', name: 'Eje delantero camión', limit: 9000, tare: 0 },
      { id: 'r', name: 'Ejes traseros camión (2)', limit: 19000, tare: 0, driven: true },
      { id: 'a1', name: 'Eje delantero remolque', limit: 10000, tare: 0 },
      { id: 'a2', name: 'Eje trasero remolque', limit: 10000, tare: 0 },
    ],
    carriers: [
      { comp: 0, front: { x: -110, to: [{ g: 'f', f: 1 }] }, rear: { x: 540, to: [{ g: 'r', f: 1 }] }, tareFront: 5000, tareRear: 5600 },
      { comp: 1, front: { x: 150, to: [{ g: 'a1', f: 1 }] }, rear: { x: 620, to: [{ g: 'a2', f: 1 }] }, tareFront: 2700, tareRear: 2700 },
    ],
    gvwES: 44000, gvwEU: 40000, sideLoad: true, eurNominal: 38,
    notes: 'Remolque de dos ejes con lanza. Carga lateral por lonas.',
    geom: {
      wheels: [-110, 540 - 68, 540 + 68, 860 + 150, 860 + 620].map((x) => ({ x, r: 40 })),
      cab: { x0: -250, x1: -14, top: 380, kind: 'rigid' },
      chassis: [{ x0: -240, x1: 740, z: 80 }, { x0: 880, x1: 1610, z: 80 }],
    },
  };
}

function euromodular(): VehicleDef {
  const truck: Compartment = { name: 'Camión 7,8 m', L: 782, W: 248, H: 270, gx: 0, deck: 120 };
  const semiC: Compartment = { name: 'Semirremolque 13,6 m', L: 1360, W: 248, H: 270, gx: 782 + 260, deck: 125 };
  return {
    id: 'euromodular', name: 'Euromodular 25,25 m (camión + dolly + semi)', short: 'Euromodular', category: 'combo', body: 'lona',
    comps: [truck, semiC],
    groups: [
      { id: 'f', name: 'Eje delantero camión', limit: 9000, tare: 0 },
      { id: 'r', name: 'Ejes traseros camión (2)', limit: 19000, tare: 0, driven: true },
      { id: 'd', name: 'Dolly (2 ejes)', limit: TANDEM, tare: 2500 },
      { id: 's', name: 'Ejes semirremolque (3)', limit: TRI, tare: 0 },
    ],
    carriers: [
      { comp: 0, front: { x: -110, to: [{ g: 'f', f: 1 }] }, rear: { x: 540, to: [{ g: 'r', f: 1 }] }, tareFront: 5000, tareRear: 5600 },
      { comp: 1, front: { x: 110, to: [{ g: 'd', f: 1 }] }, rear: { x: 910, to: [{ g: 's', f: 1 }] }, tareFront: 2450, tareRear: 4350 },
    ],
    gvwES: 60000, gvwEU: null, sideLoad: true, eurNominal: 51,
    notes: 'Solo tráfico nacional (o países que lo admitan). 25,25 m y hasta 60 t.',
    geom: {
      wheels: [-110, 540 - 68, 540 + 68, 1042 + 110 - 60, 1042 + 110 + 60, 1042 + 779, 1042 + 910, 1042 + 1041].map((x) => ({ x, r: 48 })),
      cab: { x0: -250, x1: -14, top: 390, kind: 'rigid' },
      chassis: [{ x0: -240, x1: 1000, z: 105 }, { x0: 1042 + 40, x1: 1042 + 1330, z: 110 }],
    },
  };
}

function duotrailer(): VehicleDef {
  const s1: Compartment = { name: 'Semirremolque 1', L: 1360, W: 248, H: 270, gx: 0, deck: 125 };
  const s2: Compartment = { name: 'Semirremolque 2', L: 1360, W: 248, H: 270, gx: 1360 + 260, deck: 125 };
  return {
    id: 'duotrailer', name: 'Duotráiler 2 × 13,6 m (hasta 32 m)', short: 'Duotráiler', category: 'combo', body: 'lona',
    comps: [s1, s2],
    groups: [
      { id: 'tf', name: 'Eje delantero tractora', limit: TRACTOR_FRONT, tare: 5200 },
      { id: 'td', name: 'Eje motriz tractora', limit: DRIVE, tare: 2300, driven: true },
      { id: 's1', name: 'Ejes semirremolque 1 (3)', limit: TRI, tare: 0 },
      { id: 'd', name: 'Dolly (2 ejes)', limit: TANDEM, tare: 2500 },
      { id: 's2', name: 'Ejes semirremolque 2 (3)', limit: TRI, tare: 0 },
    ],
    carriers: [
      { comp: 0, front: { x: 110, to: [{ g: 'tf', f: FW_FRONT }, { g: 'td', f: 1 - FW_FRONT }] }, rear: { x: 910, to: [{ g: 's1', f: 1 }] }, tareFront: 2450, tareRear: 4350 },
      { comp: 1, front: { x: 110, to: [{ g: 'd', f: 1 }] }, rear: { x: 910, to: [{ g: 's2', f: 1 }] }, tareFront: 2450, tareRear: 4350 },
    ],
    gvwES: 72000, gvwEU: null, sideLoad: true, eurNominal: 66,
    notes: 'Requiere autorización especial de la DGT y rutas autorizadas. Solo nacional.',
    geom: {
      wheels: [-210, 160, 779, 910, 1041, 1620 + 50, 1620 + 170, 1620 + 779, 1620 + 910, 1620 + 1041].map((x) => ({ x, r: 50 })),
      cab: { x0: -355, x1: -95, top: 395, kind: 'tractor' },
      chassis: [{ x0: -360, x1: 250, z: 105 }, { x0: 40, x1: 1330, z: 111 }, { x0: 1620 + 40, x1: 1620 + 1330, z: 111 }],
    },
  };
}

VEHICLES.push(roadTrain(), euromodular(), duotrailer());

export const CATEGORY_LABEL: Record<string, string> = {
  van: 'Furgonetas', rigid: 'Rígidos', semi: 'Semirremolques', container: 'Contenedores', combo: 'Conjuntos largos',
};

export const BODY_LABEL: Record<string, string> = {
  furgon: 'Furgón', caja: 'Caja cerrada', lona: 'Lona', mega: 'Mega / volumen', frigo: 'Frigorífico', plataforma: 'Plataforma', contenedor: 'Contenedor',
};

export function vehicleById(id: string): VehicleDef {
  return VEHICLES.find((v) => v.id === id) ?? VEHICLES.find((v) => v.id === 'semi-lona')!;
}

export function tareOf(v: VehicleDef): number {
  return v.groups.reduce((s, g) => s + g.tare, 0) + v.carriers.reduce((s, c) => s + c.tareFront + c.tareRear, 0);
}

// MMA según la normativa del país elegido (null = conjunto no permitido allí)
export function gvwOf(v: VehicleDef, regime: string): number | null {
  const r = regimeFor(regime);
  if (v.category === 'van' || v.category === 'rigid') return v.gvwES; // MMA técnica
  if (v.id === 'road-train') return r.roadTrain;
  if (v.id === 'euromodular') return r.ems;
  if (v.id === 'duotrailer') return r.duo;
  return r.artic;
}

export function payloadOf(v: VehicleDef, regime: string): number {
  const gvw = gvwOf(v, regime) ?? v.gvwES;
  const p = gvw - tareOf(v);
  return Math.max(0, v.maxPayloadTech ? Math.min(p, v.maxPayloadTech) : p);
}

export function volumeOf(v: VehicleDef): number {
  return v.comps.reduce((s, c) => s + (c.L * c.W * c.H) / 1e6, 0);
}

export function floorOf(v: VehicleDef): number {
  return v.comps.reduce((s, c) => s + (c.L * c.W) / 1e4, 0);
}

export function lengthOf(v: VehicleDef): number {
  return v.comps.reduce((s, c) => s + c.L, 0);
}

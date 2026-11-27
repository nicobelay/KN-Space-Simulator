// KN Space Simulator — tipos compartidos

export type Shape = 'box' | 'pallet' | 'cyl';
export type TempMode = 'ambient' | 'chilled' | 'frozen';
export type Regime = string; // código de país de data/regimes.ts
export type Category = 'van' | 'rigid' | 'semi' | 'container' | 'combo';
export type Body = 'furgon' | 'caja' | 'lona' | 'mega' | 'frigo' | 'plataforma' | 'contenedor';

export interface LoadLine {
  id: string;
  code: string; // A, B, C… identificador corto que se ve en el 3D
  name: string;
  unit: string; // clave del tipo de unidad
  shape: Shape;
  palletH: number; // altura de la base de palé (cm), 0 si no tiene
  L: number; W: number; H: number; // cm (H total, incluida la base)
  weight: number; // kg por unidad
  qty: number;
  stackable: boolean; // admite carga encima
  maxLayers: number; // alturas máximas de la misma referencia
  maxTopLoad: number; // kg máx. encima de una unidad (0 = sin límite)
  canTop: boolean; // puede ir encima de otra carga
  rotatable: boolean; // se puede girar 90º en planta
  fragile: boolean;
  stop: number; // parada de descarga (1 = primera)
  adrClass: string; // '' = no ADR
  adrCat: number; // categoría de transporte ADR 0-4
  temp: TempMode;
  food: boolean;
  color: string;
}

export interface Compartment {
  name: string;
  L: number; W: number; H: number; // interior, cm
  gx: number; // posición global del frontal del compartimento (cm)
  deck: number; // altura del suelo de carga respecto al suelo (cm)
  doorW?: number; doorH?: number; // puertas traseras (si limitan)
}

export interface AxleGroup { id: string; name: string; limit: number; tare: number; driven?: boolean }
export interface Support { x: number; to: { g: string; f: number }[] }
export interface Carrier { comp: number; front: Support; rear: Support; tareFront: number; tareRear: number }

export interface Geom {
  wheels: { x: number; r: number }[]; // x global
  cab?: { x0: number; x1: number; top: number; kind: 'tractor' | 'rigid' | 'van' };
  chassis: { x0: number; x1: number; z: number }[]; // z = altura superior del chasis respecto al suelo
}

export interface VehicleDef {
  id: string;
  name: string;
  short: string;
  category: Category;
  body: Body;
  comps: Compartment[];
  groups: AxleGroup[];
  carriers: Carrier[];
  gvwES: number;
  gvwEU: number | null; // (heredado) la normativa por país está en data/regimes.ts
  maxPayloadTech?: number;
  reefer?: boolean;
  sideLoad: boolean;
  topLoad?: boolean;
  eurNominal: number;
  notes?: string;
  geom: Geom;
}

export interface Settings {
  regime: Regime;
  regimeManual?: boolean; // el usuario eligió el país a mano
  gap: number; // holgura entre bultos (cm)
  mixedStacking: boolean;
  friction: number; // coeficiente μ para sujeción
  strapSTF: number; // daN
}

export interface Placed {
  i: number; // índice de pieza
  seq: number; // orden de carga
  lineId: string;
  code: string;
  comp: number;
  x: number; y: number; z: number; // local al compartimento (cm)
  l: number; w: number; h: number; // dimensiones orientadas
  weight: number;
  stop: number;
  shape: Shape;
  palletH: number;
  color: string;
  rotated: boolean;
  layer: number; // 1 = suelo
}

export interface Unplaced { lineId: string; code: string; name: string; count: number; reason: string }

export interface PackResult {
  vehicle: VehicleDef;
  placed: Placed[];
  unplaced: Unplaced[];
  totalPieces: number;
  strategy: string;
  usedLen: number[]; // longitud ocupada por compartimento
  shifted?: { comp: number; cm: number }[]; // desplazamiento aplicado para equilibrar ejes
}

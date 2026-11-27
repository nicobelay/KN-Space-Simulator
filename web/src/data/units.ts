// Tipos de unidad de carga con valores por defecto editables.
import type { Shape } from '../types';

export interface UnitPreset {
  key: string;
  name: string;
  short: string;
  shape: Shape;
  palletH: number;
  L: number; W: number; H: number;
  weight: number;
  stackable: boolean;
  maxLayers: number;
  maxTopLoad: number;
  rotatable: boolean;
  hint: string;
}

export const UNITS: UnitPreset[] = [
  { key: 'eur', name: 'Europalé (EUR / EPAL)', short: 'EUR', shape: 'pallet', palletH: 14.4, L: 120, W: 80, H: 150, weight: 400, stackable: false, maxLayers: 2, maxTopLoad: 1000, rotatable: true, hint: '120 × 80 cm · tara 25 kg · 0,4 LDM' },
  { key: 'uni', name: 'Palé universal (ISO 1)', short: 'Universal', shape: 'pallet', palletH: 14.4, L: 120, W: 100, H: 150, weight: 500, stackable: false, maxLayers: 2, maxTopLoad: 1000, rotatable: true, hint: '120 × 100 cm · 0,5 LDM' },
  { key: 'half', name: 'Medio palé', short: '½ EUR', shape: 'pallet', palletH: 14.4, L: 80, W: 60, H: 120, weight: 200, stackable: false, maxLayers: 2, maxTopLoad: 300, rotatable: true, hint: '80 × 60 cm' },
  { key: 'quarter', name: 'Cuarto de palé', short: '¼ EUR', shape: 'pallet', palletH: 14.4, L: 60, W: 40, H: 100, weight: 100, stackable: false, maxLayers: 2, maxTopLoad: 150, rotatable: true, hint: '60 × 40 cm · display' },
  { key: 'us', name: 'Palé americano (GMA)', short: 'Americano', shape: 'pallet', palletH: 14, L: 122, W: 102, H: 150, weight: 500, stackable: false, maxLayers: 2, maxTopLoad: 1000, rotatable: true, hint: '48″ × 40″ (121,9 × 101,6 cm)' },
  { key: 'cp3', name: 'Palé químico CP3', short: 'CP3', shape: 'pallet', palletH: 15.6, L: 114, W: 114, H: 150, weight: 800, stackable: false, maxLayers: 2, maxTopLoad: 1000, rotatable: true, hint: '114 × 114 cm · industria química' },
  { key: 'box', name: 'Caja / bulto suelto', short: 'Caja', shape: 'box', palletH: 0, L: 60, W: 40, H: 40, weight: 15, stackable: true, maxLayers: 6, maxTopLoad: 120, rotatable: true, hint: 'Bulto sin palé' },
  { key: 'ibc', name: 'IBC / GRG 1000 L', short: 'IBC', shape: 'pallet', palletH: 15, L: 120, W: 100, H: 116, weight: 1060, stackable: true, maxLayers: 2, maxTopLoad: 1100, rotatable: true, hint: 'Contenedor intermedio · lleno ≈ 1.060 kg' },
  { key: 'drum', name: 'Bidón 200 L', short: 'Bidón', shape: 'cyl', palletH: 0, L: 60, W: 60, H: 90, weight: 220, stackable: false, maxLayers: 2, maxTopLoad: 250, rotatable: false, hint: 'Ø 58,5 cm × 88 cm' },
  { key: 'bigbag', name: 'Big bag (FIBC)', short: 'Big bag', shape: 'box', palletH: 0, L: 95, W: 95, H: 110, weight: 1000, stackable: false, maxLayers: 2, maxTopLoad: 1000, rotatable: true, hint: 'Saco a granel 1 m³' },
  { key: 'coil', name: 'Bobina (eje vertical)', short: 'Bobina', shape: 'cyl', palletH: 0, L: 120, W: 120, H: 100, weight: 2500, stackable: false, maxLayers: 1, maxTopLoad: 0, rotatable: false, hint: 'Papel, film o acero en posición vertical' },
  { key: 'roll', name: 'Roll container (jaula)', short: 'Jaula', shape: 'box', palletH: 0, L: 80, W: 72, H: 180, weight: 250, stackable: false, maxLayers: 1, maxTopLoad: 0, rotatable: true, hint: 'Distribución / retail' },
  { key: 'custom', name: 'Personalizado', short: 'Libre', shape: 'box', palletH: 0, L: 100, W: 100, H: 100, weight: 100, stackable: false, maxLayers: 2, maxTopLoad: 0, rotatable: true, hint: 'Medidas libres' },
];

export function unitByKey(k: string): UnitPreset {
  return UNITS.find((u) => u.key === k) ?? UNITS[UNITS.length - 1];
}

export const PALETTE = ['#3D8BFF', '#F5A524', '#17C3B2', '#F25F5C', '#9B7BFF', '#56CCF2', '#FF8A3D', '#8BD450', '#FF6FB5', '#2EC4B6', '#E9C46A', '#7C8CFF'];

export const ADR_CLASSES = ['', '1', '2.1', '2.2', '2.3', '3', '4.1', '4.2', '4.3', '5.1', '5.2', '6.1', '6.2', '7', '8', '9'];

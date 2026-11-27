// Normativa de pesos por país (masa máxima autorizada de conjuntos de 5 ejes o más, en kg).
// Fuentes: códigos de circulación nacionales, ITF/OCDE «Permissible maximum weights of lorries in Europe»
// y Directiva 96/53/CE. null = conjunto no permitido con esa normativa.
// Los rígidos y furgonetas usan su MMA técnica en todos los países.

export interface RegimeRule {
  code: string;
  name: string; // en español (clave de traducción)
  artic: number; // tractora + semirremolque (y contenedor sobre chasis)
  roadTrain: number; // camión + remolque
  ems: number | null; // euromodular 25,25 m
  duo: number | null; // duotráiler 32 m
  note: string; // en español (clave de traducción)
}

export const REGIMES: RegimeRule[] = [
  { code: 'ES', name: 'España', artic: 44000, roadTrain: 44000, ems: 60000, duo: 72000,
    note: '44 t con 5 ejes o más. Euromodular hasta 60 t y duotráiler hasta 72 t con autorización.' },
  { code: 'FR', name: 'Francia', artic: 44000, roadTrain: 44000, ems: null, duo: null,
    note: '44 t con 5 ejes o más en transporte nacional. Sin conjuntos largos.' },
  { code: 'DE', name: 'Alemania', artic: 40000, roadTrain: 40000, ems: 40000, duo: null,
    note: '40 t (44 t solo en transporte combinado). Lang-LKW de 25,25 m en la red autorizada, también limitado a 40 t.' },
  { code: 'IT', name: 'Italia', artic: 44000, roadTrain: 44000, ems: null, duo: null,
    note: '44 t con 5 ejes o más. Sin conjuntos largos.' },
  { code: 'PT', name: 'Portugal', artic: 44000, roadTrain: 44000, ems: 60000, duo: null,
    note: '44 t con 5 ejes o más, con condiciones de ejes y suspensión. Euromodular solo con autorización.' },
  { code: 'UK', name: 'Reino Unido', artic: 40000, roadTrain: 40000, ems: null, duo: null,
    note: '40 t con 5 ejes; 44 t solo con 6 ejes (tractora de 3 ejes). Sin conjuntos largos.' },
  { code: 'NL', name: 'Países Bajos', artic: 50000, roadTrain: 50000, ems: 60000, duo: null,
    note: 'Hasta 50 t según los límites por eje. LZV de 25,25 m hasta 60 t con permiso.' },
  { code: 'BE', name: 'Bélgica', artic: 44000, roadTrain: 44000, ems: 60000, duo: null,
    note: '44 t con 5 ejes o más. Ecocombi de 25,25 m hasta 60 t en el proyecto piloto de Flandes y Valonia.' },
  { code: 'EU', name: 'Internacional (UE)', artic: 40000, roadTrain: 40000, ems: null, duo: null,
    note: 'Transporte entre países (Directiva 96/53/CE): 40 t. Sin conjuntos largos.' },
];

export function regimeFor(code: string): RegimeRule {
  return REGIMES.find((r) => r.code === code) ?? REGIMES[0];
}

const BY_LANG: Record<string, string> = { es: 'ES', fr: 'FR', de: 'DE', it: 'IT', en: 'EU' };
export function defaultRegimeFor(lang: string): string {
  return BY_LANG[lang] ?? 'EU';
}

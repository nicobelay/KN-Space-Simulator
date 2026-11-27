// Lector de texto pegado (emails, pedidos): detecta cantidad, medidas, peso, tipo y descripción
// en cada línea. Funciona sin conexión y sin IA, con reglas.

export interface ParsedItem {
  raw: string;
  qty: number;
  L: number; W: number; H: number; // cm
  weight: number; // kg por unidad (0 = desconocido)
  name: string;
  unit: string; // clave de tipo de unidad
  missingH: boolean;
  stackable: boolean;
  fragile: boolean;
}

const WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20, treinta: 30,
  // inglés, francés, alemán, italiano
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10,
  ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10,
  due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10,
};

const NOUNS = 'uds?|unidades?|cajas?|cajones?|palets?|pal[eé]s?|pallets?|europal[eé]s?|europalets?|bultos?|piezas?|bobinas?|bidones?|ibcs?|big ?bags?|jaulas?|rollos?|sacos?|crates?|boxes|box|pcs|pz|x|units?|cases?|cartons?|packages?|coils?|drums?|palettes?|paletten|colis|caisses?|f[uû]ts?|kisten?|kartons?|st[uü]ck|fässer|fass|colli|casse|cartoni|bancali|fusti|pezzi';
const NUM = '(\\d+(?:[.,]\\d+)?)';
const UNIT = '\\s*(?:cm|mm|mts?|m)?\\.?\\s*';
const SEP = '\\s*[x×*X]\\s*';
const END = '(?=$|[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ])';
const DIM3 = new RegExp(`${NUM}${UNIT}${SEP}${NUM}${UNIT}${SEP}${NUM}(?:\\s*(cms?|mm|mts?|m)${END})?\\.?`, 'i');
const DIM2 = new RegExp(`${NUM}${UNIT}${SEP}${NUM}(?:\\s*(cms?|mm|mts?|m)${END})?\\.?`, 'i');
const WEIGHT = /(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\s*(kgs?|kilos?|kilogramos?|kilogrammes?|tn|t|tons?|tonnes?|tonnen|tonnellate|toneladas?)\b\.?/i;

function num(s: string): number {
  return parseFloat(s.replace(',', '.'));
}

function toCm(vals: number[], unit: string | undefined, text: string): number[] {
  const u = (unit ?? '').toLowerCase();
  if (u === 'mm' || /\bmm\b/i.test(text)) return vals.map((v) => v / 10);
  if (u.startsWith('m') && u !== 'mm') return vals.map((v) => v * 100);
  if (/\b(mts?|metros?)\b/i.test(text)) return vals.map((v) => v * 100);
  // sin unidad: si todo es pequeño y con decimales, son metros (p. ej. 1,20 x 0,80 x 1,50)
  if (Math.max(...vals) <= 20 && vals.some((v) => v % 1 !== 0)) return vals.map((v) => v * 100);
  if (Math.max(...vals) > 2000) return vals.map((v) => v / 10); // probablemente mm
  return vals;
}

function detectUnit(text: string, L: number, W: number): string {
  const t = text.toLowerCase();
  const is = (a: number, b: number) => (Math.abs(L - a) <= 2 && Math.abs(W - b) <= 2) || (Math.abs(L - b) <= 2 && Math.abs(W - a) <= 2);
  if (/\bibc|grg\b/.test(t)) return 'ibc';
  if (/bid[oó]n|bidones|\bdrums?\b|\bf[uû]ts?\b|\bfass\b|fässer|\bfust[oi]\b/.test(t)) return 'drum';
  if (/\bbobinas?\b|\bbobines?\b|\bcoils?\b/.test(t)) return 'coil';
  if (/big ?bag/.test(t)) return 'bigbag';
  if (/jaula|roll ?cont/.test(t)) return 'roll';
  if (/pal[eé]|pallet|palet|bancal|eur\b|epal/.test(t)) {
    if (is(120, 80)) return 'eur';
    if (is(120, 100)) return 'uni';
    if (is(80, 60)) return 'half';
    if (is(60, 40)) return 'quarter';
    if (is(114, 114)) return 'cp3';
    return 'pallet';
  }
  return 'box';
}

function cleanName(s: string): string {
  return s
    .replace(WEIGHT, ' ')
    .replace(/\b(cada uno|cada una|por unidad|c\/u|each|per unit|chacun|chacune|je|pro stück|ciascuno|cadauno)\b/gi, ' ')
    .replace(/\b(cms?|mm|mts?|metros?|aprox\.?|aproximadamente|medidas?|dimensiones?|peso|bruto|neto|total|de|del|con|y)\b\s*$/gi, ' ')
    .replace(/^[\s:;,.\-–—()]+|[\s:;,.\-–—()]+$/g, '')
    .replace(/^(de|del|con)\s+/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function parseLine(raw: string): ParsedItem | null {
  let t = raw.replace(/ /g, ' ').trim();
  if (!t) return null;
  // viñetas y enumeraciones: "1.", "2)", "-", "•"
  t = t.replace(/^\s*(?:[-•*·–]\s*|\d{1,3}\s*[.)]\s+)/, '');

  let m = t.match(DIM3);
  let dims: number[];
  let missingH = false;
  if (m) {
    dims = toCm([num(m[1]), num(m[2]), num(m[3])], m[4], t);
  } else {
    m = t.match(DIM2);
    if (!m) return null;
    dims = toCm([num(m[1]), num(m[2])], m[3], t);
    missingH = true;
  }
  const before = t.slice(0, m.index!);
  const after = t.slice(m.index! + m[0].length);

  // cantidad
  let qty = 1;
  const qm = before.match(new RegExp(`(?:^|\\s)(\\d+)\\s*(?:${NOUNS})\\b`, 'i')) || before.match(/^\s*(\d+)\s+/);
  const wm = before.match(new RegExp(`(?:^|\\s)(${Object.keys(WORDS).join('|')})(?=\\s|$)`, 'i'));
  const xm = t.match(/(?:^|\s)[x×](\d+)\b|\b(\d+)\s*[x×]\s*(?=[a-záéíóú])/i);
  if (qm) qty = parseInt(qm[1], 10);
  else if (wm) qty = WORDS[wm[1].toLowerCase()];
  else if (xm) qty = parseInt(xm[1] ?? xm[2], 10);

  // peso
  let weight = 0;
  const wt = t.match(WEIGHT);
  if (wt) {
    const n = /^\d{1,3}(?:\.\d{3})+$/.test(wt[1]) ? parseFloat(wt[1].replace(/\./g, '')) : num(wt[1]);
    weight = /^(t|tn|tons?|tonnes?|tonnen|tonnellate|toneladas?)$/i.test(wt[2]) ? n * 1000 : n;
    if (/\btotal\b/i.test(t) && qty > 1) weight = weight / qty;
  }

  const [a, b, c] = dims;
  const L = Math.round(Math.max(a, b) * 10) / 10;
  const W = Math.round(Math.min(a, b) * 10) / 10;
  const H = missingH ? 0 : Math.round(c * 10) / 10;
  const unit = detectUnit(t, L, W);

  // descripción: lo que va detrás de las medidas; si no hay, lo de delante sin la cantidad
  let name = cleanName(after);
  if (!name || name.length < 2) {
    name = cleanName(before
      .replace(new RegExp(`(?:^|\\s)(\\d+\\s*[x×]?|${Object.keys(WORDS).join('|')})\\s+`, 'i'), ' ')
      .replace(/\bpeso\s+total\b/i, ' ')
      .replace(/\b(de|medidas?|dimensiones?)\s*$/i, ''));
  }
  if (!name) name = '';
  name = name.charAt(0).toUpperCase() + name.slice(1);

  return {
    raw, qty: Math.max(1, qty), L, W, H, weight: Math.round(weight * 10) / 10, name, unit, missingH,
    stackable: /\bapilable\b/i.test(t) && !/\bno\s+apilable\b/i.test(t),
    fragile: /fr[aá]gil/i.test(t),
  };
}

export function parseText(text: string): { items: ParsedItem[]; ignored: number } {
  const lines = text.split(/\r?\n|;(?=\s*\S)/).map((l) => l.trim()).filter(Boolean);
  const items: ParsedItem[] = [];
  let ignored = 0;
  for (const l of lines) {
    const it = parseLine(l);
    if (it) items.push(it); else ignored++;
  }
  return { items, ignored };
}

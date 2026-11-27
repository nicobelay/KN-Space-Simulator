import { pack } from '../src/engine/pack';
import { analyze, recommend } from '../src/engine/analysis';
import { vehicleById, VEHICLES, payloadOf, tareOf } from '../src/data/vehicles';
import type { LoadLine, Settings } from '../src/types';

const S: Settings = { regime: 'EU', gap: 1, mixedStacking: true, friction: 0.3, strapSTF: 400 };
let n = 0;
function line(p: Partial<LoadLine>): LoadLine {
  n++;
  return { id: 'l' + n, code: String.fromCharCode(64 + n), name: 'L' + n, unit: 'eur', shape: 'pallet', palletH: 14.4, L: 120, W: 80, H: 150, weight: 500, qty: 1,
    stackable: false, maxLayers: 2, maxTopLoad: 0, canTop: true, rotatable: true, fragile: false, stop: 1, adrClass: '', adrCat: 3, temp: 'ambient', food: false, color: '#3D8BFF', ...p };
}
function assert(c: any, m: string) { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); }
function overlaps(ps: any[]) {
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const a = ps[i], b = ps[j];
    if (a.comp !== b.comp) continue;
    if (a.x < b.x + b.l - 0.01 && b.x < a.x + a.l - 0.01 && a.y < b.y + b.w - 0.01 && b.y < a.y + a.w - 0.01 && a.z < b.z + b.h - 0.01 && b.z < a.z + a.h - 0.01) return true;
  }
  return false;
}
const lona = vehicleById('semi-lona');
console.log('tara lona', tareOf(lona), 'útil EU', payloadOf(lona, 'EU'), 'ES', payloadOf(lona, 'ES'));

let r = pack([line({ qty: 34, weight: 700 })], lona, S);
assert(r.placed.length === 33, `33 EUR en tráiler (holgura 1 cm): ${r.placed.length} [${r.strategy}]`);
assert(!overlaps(r.placed), 'sin solapes EUR');
let a = analyze([line({ qty: 33, weight: 700 })], r, S);
console.log('  LDM', a.ldm.toFixed(2), '/', a.ldmCap, 'ejes', a.axles.map(x => `${x.name}=${x.load}`).join(' | '));
assert(a.axles.every(x => x.ratio <= 1), 'carga uniforme 23 t dentro de límites de ejes');

r = pack([line({ qty: 26, unit: 'uni', L: 120, W: 100, weight: 500 })], lona, S);
assert(r.placed.length === 26, `26 palés 120x100: ${r.placed.length}`);

r = pack([line({ qty: 66, H: 120, stackable: true, maxLayers: 2, weight: 300 })], lona, S);
assert(r.placed.length === 66 && !overlaps(r.placed), `66 EUR apilados x2: ${r.placed.length}`);

// paradas: parada 1 detrás (x mayor)
n = 0;
const l1 = line({ qty: 10, stop: 1 }), l2 = line({ qty: 10, stop: 2 });
r = pack([l1, l2], lona, S);
const maxX2 = Math.max(...r.placed.filter(p => p.stop === 2).map(p => p.x));
const minX1 = Math.min(...r.placed.filter(p => p.stop === 1).map(p => p.x));
assert(minX1 >= maxX2, `orden de descarga respetado (${minX1} >= ${maxX2})`);

// demasiado alto para contenedor
r = pack([line({ qty: 2, H: 240 })], vehicleById('cont-40'), S);
assert(r.unplaced.length === 1 && r.placed.length === 0, 'palé 240 cm no entra por puerta 40 DV: ' + r.unplaced[0]?.reason);

// mezcla apilado
n = 0;
r = pack([line({ qty: 5, H: 100, stackable: true, maxLayers: 3, weight: 400 }), line({ qty: 5, H: 100, canTop: true, weight: 200 })], lona, S);
assert(r.placed.some(p => p.layer > 1) && !overlaps(r.placed), 'apilado mixto activo');

// sobrecarga delantera: palé pesado delante
n = 0;
r = pack([line({ qty: 6, weight: 1900, L: 120, W: 80 })], lona, S);
a = analyze([line({ qty: 6, weight: 1900 })], r, S);
console.log('  ejes carga delantera', a.axles.map(x => `${x.id}=${x.load}(${Math.round(x.ratio*100)}%)`).join(' '), 'shift', a.shift);

// cajas sueltas
n = 0;
r = pack([line({ qty: 300, unit: 'box', shape: 'box', L: 60, W: 40, H: 40, weight: 15, stackable: true, maxLayers: 6 })], vehicleById('rig-12'), S);
assert(r.placed.length === 300 && !overlaps(r.placed), `300 cajas en rígido 12 t: ${r.placed.length}`);

// conjunto con 2 compartimentos
n = 0;
r = pack([line({ qty: 40, weight: 500 })], vehicleById('road-train'), S);
console.log('  tren carretera EUR:', r.placed.length, r.usedLen);
assert(!overlaps(r.placed), 'sin solapes tren');

// furgoneta
n = 0;
r = pack([line({ qty: 8, weight: 100, H: 120 })], vehicleById('van-l3h2'), S);
console.log('  furgoneta EUR:', r.placed.length);

n = 0;
const t0 = Date.now();
const rec = recommend([line({ qty: 12, weight: 400 }), line({ qty: 40, unit: 'box', shape: 'box', L: 60, W: 40, H: 40, weight: 12, stackable: true, maxLayers: 5 })], S);
console.log('  recomendación', rec.slice(0, 4).map(x => `${x.vehicle.short}:${x.fits ? 'OK' : x.reason}`).join(' | '), Date.now() - t0, 'ms');

// perf
n = 0;
const t1 = Date.now();
r = pack([line({ qty: 200, L: 80, W: 60, H: 60, stackable: true, maxLayers: 4, weight: 50 }), line({ qty: 300, L: 60, W: 40, H: 50, stackable: true, maxLayers: 5, weight: 20 }), line({ qty: 10, weight: 700 })], VEHICLES[7], S);
console.log('  perf 510 piezas', Date.now() - t1, 'ms placed', r.placed.length, 'overlap', overlaps(r.placed));

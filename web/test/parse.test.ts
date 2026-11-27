import { parseText } from '../src/engine/parseText';
const txt = `Una caja de 600 x 220 x 265 Máquina

1. Una caja de 340 x 220 x 240 Desbobinador
2. Una caja de 320 x 90 x 240 Armario eléctrico
3. Una caja de 200 x 140 x 240 MIF + Cubo retales
4.  Una caja de 170 x 140 x 210 cm
- 4 palets 120x80x150 cm 520 kg
3 europalés de 1,20 x 0,80 x 1,60 m, 1.250 kg cada uno
2x bobina 1200x1200x1000 mm 3,5 t
Peso total 2 bultos 100x100x100 800 kg total
Hola Nico, te paso la carga:
6 cajas 60x40 15kg`;
const r = parseText(txt);
for (const i of r.items) console.log(i.qty, `${i.L}x${i.W}x${i.H}`, i.weight + 'kg', i.unit, JSON.stringify(i.name), i.missingH ? '(sin alto)' : '');
console.log('ignoradas', r.ignored);

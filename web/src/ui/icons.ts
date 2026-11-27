// Iconos SVG propios (trazo, currentColor)
import type { VehicleDef } from '../types';

const s = (d: string, size = 22, sw = 1.8) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export const I = {
  cube: (z = 22) => s('<path d="M12 2.8 20.5 7.5v9L12 21.2 3.5 16.5v-9z"/><path d="M3.8 7.6 12 12.2l8.2-4.6M12 12.2v8.8"/>', z),
  boxes: (z = 22) => s('<rect x="3" y="11" width="8" height="9" rx="1.2"/><rect x="13" y="11" width="8" height="9" rx="1.2"/><rect x="8" y="3" width="8" height="8" rx="1.2"/>', z),
  truck: (z = 22) => s('<path d="M2.5 6.5h11v9.5h-11z"/><path d="M13.5 9.5h4l3.5 3.6V16h-7.5"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>', z),
  report: (z = 22) => s('<rect x="5" y="3.5" width="14" height="17.5" rx="2.2"/><path d="M9 3.5V2.5h6v1M8.5 10h7M8.5 13.5h7M8.5 17h4"/>', z),
  folder: (z = 20) => s('<path d="M3.5 7.2c0-1 .8-1.7 1.7-1.7h4.2l2 2.2h7.4c.9 0 1.7.8 1.7 1.7v8.4c0 1-.8 1.7-1.7 1.7H5.2c-.9 0-1.7-.8-1.7-1.7z"/>', z),
  plus: (z = 22) => s('<path d="M12 5v14M5 12h14"/>', z, 2.2),
  play: (z = 16) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="#fff"><path d="M8 5.5v13l10.5-6.5z"/></svg>`,
  pause: (z = 16) => `<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="#fff"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>`,
  chevron: (z = 18) => s('<path d="m9 6 6 6-6 6"/>', z, 2),
  close: (z = 20) => s('<path d="M6 6l12 12M18 6 6 18"/>', z, 2),
  check: (z = 14) => s('<path d="m5 12.5 4.5 4.5L19 7.5"/>', z, 3),
  ok: (z = 16) => s('<path d="m5 12.5 4.5 4.5L19 7.5"/>', z, 2.4),
  warn: (z = 16) => s('<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.2M12 17h.01"/>', z, 2),
  error: (z = 16) => s('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.8v5M12 16h.01"/>', z, 2),
  info: (z = 16) => s('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>', z, 2),
  palette: (z = 16) => s('<circle cx="12" cy="12" r="8.5"/><circle cx="8.5" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="15.5" cy="10" r="1.2"/><path d="M12 20.5c-1.5 0-1.8-1.2-1.2-2.2.9-1.4.2-2.8 1.6-3.3h2.6"/>', z),
  share: (z = 18) => s('<path d="M12 3.5v11M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5v6.2c0 .9.8 1.8 1.8 1.8h10.4c1 0 1.8-.9 1.8-1.8v-6.2"/>', z),
  copy: (z = 18) => s('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.8c0-1-.8-1.8-1.8-1.8H5.8C4.8 4 4 4.8 4 5.8v8.4c0 1 .8 1.8 1.8 1.8H8"/>', z),
  trash: (z = 18) => s('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>', z),
  dup: (z = 18) => s('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M14 11v6M11 14h6"/><path d="M16 8V5.8c0-1-.8-1.8-1.8-1.8H5.8C4.8 4 4 4.8 4 5.8v8.4c0 1 .8 1.8 1.8 1.8H8"/>', z),
  spark: (z = 18) => s('<path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.9L12 18.5l-1.8-5.8-5.7-1.9L10.2 9z"/>', z),
  edit: (z = 16) => s('<path d="M4 20h4L19 9l-4-4L4 16z"/>', z),
  scale: (z = 18) => s('<path d="M12 4v16M5 20h14M6 8h12M6 8l-3 6h6zM18 8l-3 6h6z"/>', z),
  strap: (z = 18) => s('<path d="M4 6h16v12H4z"/><path d="M9 6v12M15 6v12"/>', z),
  flame: (z = 18) => s('<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 .8 1.5 1.8 2 1.8 2S10.5 6.5 12 3z"/>', z),
  paste: (z = 22) => s('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 13.5h6M9 17h3.5"/>', z),
  snow: (z = 18) => s('<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>', z),
};

// Icono de tipo de unidad (para el selector)
export function unitIcon(key: string): string {
  const pal = '<rect x="3" y="17" width="18" height="3" rx=".6" fill="currentColor" opacity=".55"/>';
  const box = (y: number, h: number) => `<rect x="4" y="${y}" width="16" height="${h}" rx="1.5" fill="currentColor" opacity=".9"/>`;
  const wrap = (inner: string) => `<svg width="30" height="30" viewBox="0 0 24 24">${inner}</svg>`;
  switch (key) {
    case 'eur': case 'uni': case 'us': case 'cp3': return wrap(pal + box(6, 10.5));
    case 'half': return wrap('<rect x="6" y="17" width="12" height="3" rx=".6" fill="currentColor" opacity=".55"/><rect x="7" y="9" width="10" height="7.5" rx="1.4" fill="currentColor" opacity=".9"/>');
    case 'quarter': return wrap('<rect x="8" y="17" width="8" height="3" rx=".6" fill="currentColor" opacity=".55"/><rect x="8.8" y="11" width="6.4" height="5.5" rx="1.2" fill="currentColor" opacity=".9"/>');
    case 'box': return wrap('<rect x="4" y="11" width="9" height="9" rx="1.2" fill="currentColor" opacity=".9"/><rect x="13.5" y="13" width="7" height="7" rx="1.2" fill="currentColor" opacity=".6"/><rect x="6" y="4" width="8" height="6.5" rx="1.2" fill="currentColor" opacity=".7"/>');
    case 'ibc': return wrap(pal + '<rect x="4.5" y="5" width="15" height="11.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="6" y="9" width="12" height="6" rx="1" fill="currentColor" opacity=".6"/>');
    case 'drum': case 'coil': return wrap('<ellipse cx="12" cy="6" rx="6.5" ry="2.2" fill="currentColor"/><path d="M5.5 6v12c0 1.2 2.9 2.2 6.5 2.2s6.5-1 6.5-2.2V6" fill="currentColor" opacity=".7"/>');
    case 'bigbag': return wrap('<path d="M5 8c0-2 2-3 7-3s7 1 7 3v10c0 1.5-2 2.5-7 2.5S5 19.5 5 18z" fill="currentColor" opacity=".85"/><path d="M8 5V3M16 5V3" stroke="currentColor" stroke-width="1.6"/>');
    case 'roll': return wrap('<rect x="5" y="3" width="14" height="16" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8h14M5 13h14M9.5 3v16M14.5 3v16" stroke="currentColor" stroke-width="1"/><circle cx="7" cy="21" r="1.4" fill="currentColor"/><circle cx="17" cy="21" r="1.4" fill="currentColor"/>');
    default: return wrap('<rect x="4.5" y="4.5" width="15" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/>');
  }
}

// Silueta lateral del vehículo, generada a partir de su geometría
export function vehicleIcon(v: VehicleDef, width = 104): string {
  const last = v.comps[v.comps.length - 1];
  const x0 = Math.min(v.geom.cab?.x0 ?? 0, 0) - 10;
  const x1 = last.gx + last.L + 10;
  const deck = v.comps[0].deck;
  const top = Math.max(v.geom.cab?.top ?? 0, ...v.comps.map((c) => c.deck + c.H));
  const sc = width / (x1 - x0);
  const H = (top + 10) * sc;
  const X = (x: number) => ((x - x0) * sc).toFixed(1);
  const Y = (z: number) => (H - z * sc).toFixed(1);
  let out = `<svg width="${width}" height="${H.toFixed(0)}" viewBox="0 0 ${width} ${H.toFixed(1)}">`;
  for (const ch of v.geom.chassis) out += `<rect x="${X(ch.x0)}" y="${Y(ch.z)}" width="${((ch.x1 - ch.x0) * sc).toFixed(1)}" height="${(22 * sc).toFixed(1)}" fill="#33405A"/>`;
  for (const c of v.comps) {
    const body = v.body === 'contenedor' ? '#3D6EAD' : v.body === 'frigo' ? '#F2F6FC' : v.body === 'plataforma' ? '#55637C' : '#DDE5F1';
    const h = v.body === 'plataforma' ? 12 : c.H;
    out += `<rect x="${X(c.gx)}" y="${Y(c.deck + h)}" width="${(c.L * sc).toFixed(1)}" height="${(h * sc).toFixed(1)}" rx="${(10 * sc).toFixed(1)}" fill="${body}"/>`;
    if (v.body !== 'plataforma') out += `<rect x="${X(c.gx)}" y="${Y(c.deck + c.H * 0.18)}" width="${(c.L * sc).toFixed(1)}" height="${Math.max(1.2, 9 * sc).toFixed(1)}" fill="#2F7BFF" opacity=".85"/>`;
  }
  if (v.geom.cab) {
    const c = v.geom.cab;
    out += `<rect x="${X(c.x0)}" y="${Y(c.top)}" width="${((c.x1 - c.x0) * sc).toFixed(1)}" height="${((c.top - 60) * sc).toFixed(1)}" rx="${(18 * sc).toFixed(1)}" fill="#1D5BB8"/>`;
    out += `<rect x="${X(c.x0 + 12)}" y="${Y(c.top - 25)}" width="${((c.x1 - c.x0) * 0.42 * sc).toFixed(1)}" height="${((c.top - 60) * 0.32 * sc).toFixed(1)}" rx="${(6 * sc).toFixed(1)}" fill="#9CC3FF" opacity=".75"/>`;
  }
  for (const w of v.geom.wheels) {
    const r = Math.min(w.r, (deck - 18) / 2);
    out += `<circle cx="${X(w.x)}" cy="${Y(r)}" r="${(r * sc).toFixed(1)}" fill="#0E131C" stroke="#7E8CA3" stroke-width="${Math.max(0.8, 6 * sc).toFixed(1)}"/>`;
  }
  return out + '</svg>';
}

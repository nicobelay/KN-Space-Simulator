// KN Space Simulator — interfaz
import type { LoadLine, Settings, PackResult, TempMode } from '../types';
import { VEHICLES, vehicleById, payloadOf, volumeOf, tareOf, gvwOf, CATEGORY_LABEL, BODY_LABEL } from '../data/vehicles';
import { UNITS, unitByKey, PALETTE, ADR_CLASSES } from '../data/units';
import { pack } from '../engine/pack';
import { analyze, recommend, fmtKg, type Analysis, type Recommendation, type Level } from '../engine/analysis';
import { Viewer, type ColorMode, type ViewPreset } from '../render/viewer3d';
import { parseText, type ParsedItem } from '../engine/parseText';
import { I, unitIcon, vehicleIcon } from './icons';
import { t, getLang, setLang, locale, LANGS, type Lang } from '../i18n';
import { REGIMES, regimeFor, defaultRegimeFor } from '../data/regimes';
import knLogo from '../../assets/kn-logo.png';

// ——— estado
interface Plan { id: string; name: string; vehicleId: string; lines: LoadLine[]; updated: number }
type Tab = 'sim' | 'cargo' | 'vehicle' | 'report';

const LS_PLANS = 'knspace.plans.v1';
const LS_CUR = 'knspace.current.v1';
const LS_SET = 'knspace.settings.v1';

const DEFAULT_SETTINGS: Settings = { regime: defaultRegimeFor(getLang()), regimeManual: false, gap: 1, mixedStacking: true, friction: 0.3, strapSTF: 400 };
const regimeLabel = (code = settings.regime) => { const r = regimeFor(code); return `${t(r.name)} · ${nf(r.artic / 1000)} t`; };

let plans: Plan[] = [];
let plan: Plan;
let settings: Settings = { ...DEFAULT_SETTINGS };
let tab: Tab = 'sim';
let colorMode: ColorMode = 'line';
let result: PackResult;
let analysis: Analysis;
let recs: Recommendation[] | null = null;
let vehCat = 'all';
let selected: number | null = null;
let seqVisible = Infinity;
let playing = false;
let playTimer = 0;
let viewer: Viewer;
let sheetOpen: { close: () => void } | null = null;

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const nf = (n: number, d = 0) => n.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
const m = (cm: number, d = 2) => nf(cm / 100, d);

function store<T>(k: string, v?: T): T | null {
  try {
    if (v === undefined) { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; }
    localStorage.setItem(k, JSON.stringify(v));
  } catch { /* almacenamiento no disponible */ }
  return null;
}

function nextCode(lines: LoadLine[]): string {
  const used = new Set(lines.map((l) => l.code));
  for (let i = 0; i < 702; i++) {
    const c = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26));
    if (!used.has(c)) return c;
  }
  return '?';
}

function newLine(unitKey: string, over: Partial<LoadLine> = {}, lines: LoadLine[] = plan?.lines ?? []): LoadLine {
  const u = unitByKey(unitKey);
  const code = nextCode(lines);
  return {
    id: uid(), code, name: t(u.name), unit: u.key, shape: u.shape, palletH: u.palletH,
    L: u.L, W: u.W, H: u.H, weight: u.weight, qty: 1,
    stackable: u.stackable, maxLayers: u.maxLayers, maxTopLoad: u.maxTopLoad, canTop: true,
    rotatable: u.rotatable, fragile: false, stop: 1, adrClass: '', adrCat: 3, temp: 'ambient', food: false,
    color: PALETTE[lines.length % PALETTE.length], ...over,
  };
}

// ——— ejemplos
interface Example { name: string; desc: string; vehicleId: string; build: () => LoadLine[] }
const EXAMPLES = (): Example[] => [
  { name: t('Tráiler completo · 33 europalés'), desc: t('Bebidas, 720 kg/palé, carga uniforme'), vehicleId: 'semi-lona', build: () => mk([['eur', { name: t('Bebidas'), qty: 33, H: 160, weight: 720, food: true }]]) },
  { name: t('Grupaje con 3 descargas'), desc: t('Palés, medios palés y cajas sueltas'), vehicleId: 'semi-lona', build: () => mk([
    ['eur', { name: t('Electrodomésticos'), qty: 10, H: 185, weight: 420, stop: 3 }],
    ['box', { name: t('Textil en cajas'), qty: 96, weight: 14, stop: 2, maxLayers: 5 }],
    ['uni', { name: t('Recambios'), qty: 6, H: 120, weight: 780, stop: 2, stackable: true, maxLayers: 2, maxTopLoad: 800 }],
    ['half', { name: t('Expositores'), qty: 8, H: 110, weight: 140, stop: 1, stackable: true, fragile: false }],
  ]) },
  { name: t('Química ADR en rígido'), desc: t('IBC clase 8 y bidones clase 3'), vehicleId: 'rig-18', build: () => mk([
    ['ibc', { name: t('Ácido (UN 1789)'), qty: 4, adrClass: '8', adrCat: 3, stackable: false }],
    ['drum', { name: t('Disolvente (UN 1993)'), qty: 16, adrClass: '3', adrCat: 3 }],
    ['eur', { name: t('Envases vacíos'), qty: 4, H: 200, weight: 120 }],
  ]) },
  { name: t('Frío · refrigerado'), desc: t('Lácteos a +4 °C en frigorífico'), vehicleId: 'semi-frigo', build: () => mk([
    ['eur', { name: t('Lácteos'), qty: 30, H: 165, weight: 690, temp: 'chilled', food: true }],
  ]) },
  { name: t('Contenedor 40\' HC exportación'), desc: t('Palés y cajas apiladas'), vehicleId: 'cont-40hc', build: () => mk([
    ['eur', { name: t('Maquinaria ligera'), qty: 12, H: 140, weight: 650, stackable: true, maxLayers: 2, maxTopLoad: 700 }],
    ['box', { name: t('Accesorios'), qty: 160, L: 60, W: 40, H: 45, weight: 18, maxLayers: 5 }],
  ]) },
  { name: t('Reparto urbano en furgón'), desc: t('Jaulas y cajas con 2 paradas'), vehicleId: 'van-box', build: () => mk([
    ['roll', { name: t('Supermercado'), qty: 3, weight: 180, stop: 2 }],
    ['box', { name: t('Farmacia'), qty: 30, weight: 9, stop: 1, maxLayers: 5 }],
  ]) },
];

function mk(defs: [string, Partial<LoadLine>][]): LoadLine[] {
  const out: LoadLine[] = [];
  for (const [k, o] of defs) out.push(newLine(k, o, out));
  return out;
}

// ——— recalcular
let recalcTimer = 0;
function schedule(delay = 40) {
  clearTimeout(recalcTimer);
  recalcTimer = window.setTimeout(recalc, delay);
}

function recalc() {
  const v = vehicleById(plan.vehicleId);
  result = pack(plan.lines, v, settings);
  analysis = analyze(plan.lines, result, settings);
  recs = null;
  stopPlay();
  seqVisible = Infinity;
  selected = null;
  viewer.setScene({ vehicle: v, placed: result.placed, colorMode });
  viewer.setVisible(Infinity);
  viewer.setSelected(null);
  plan.updated = Date.now();
  save();
  renderAll();
}

function save() {
  const i = plans.findIndex((p) => p.id === plan.id);
  if (i >= 0) plans[i] = plan; else plans.unshift(plan);
  store(LS_PLANS, plans);
  store(LS_CUR, plan.id);
  store(LS_SET, settings);
}

// ——— render
function renderAll() {
  renderHeader();
  renderSim();
  renderCargo();
  if (tab === 'vehicle') renderVehicle();
  if (tab === 'report') renderReport();
  renderTabs();
}

function statusDot(): string { return analysis.status === 'ok' ? '' : analysis.status; }

function renderHeader() {
  $('#plan-name').innerHTML = `<span class="dot ${statusDot()}"></span>${esc(plan.name)}`;
}

function renderTabs() {
  const errs = analysis.alerts.filter((a) => a.level === 'error').length;
  const warns = analysis.alerts.filter((a) => a.level === 'warn').length;
  const tabs: [Tab, string, string][] = [['sim', t('Simulador'), I.cube()], ['cargo', t('Carga'), I.boxes()], ['vehicle', t('Vehículo'), I.truck()], ['report', t('Informe'), I.report()]];
  $('#tabs').innerHTML = tabs.map(([k, label, icon]) => {
    let badge = '';
    if (k === 'report' && (errs || warns)) badge = `<span class="count ${errs ? '' : 'warn'}">${errs || warns}</span>`;
    if (k === 'cargo' && plan.lines.length) badge = '';
    return `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${icon}<span>${label}</span>${badge}</button>`;
  }).join('');
  $('#fab').classList.toggle('show', tab === 'cargo');
}

function pctClass(p: number) { return p > 1 ? 'error' : p > 0.95 ? 'warn' : ''; }
function bar(p: number, cls = pctClass(p)) { return `<div class="bar"><i class="${cls}" style="width:${Math.min(100, Math.max(0, p * 100)).toFixed(1)}%"></i></div>`; }

function vehicleSummary() {
  const v = result.vehicle;
  const c = v.comps;
  const dims = c.length > 1 ? c.map((x) => m(x.L, 1)).join(' + ') + ' m' : `${m(c[0].L)} × ${m(c[0].W)} × ${m(c[0].H)} m`;
  return { v, dims };
}

function renderSim() {
  const { v, dims } = vehicleSummary();
  const a = analysis;
  $('#sim-vehicle').innerHTML = `
    <span class="vi">${vehicleIcon(v, 74)}</span>
    <span class="vt"><div class="vn">${esc(t(v.name))}</div><div class="vd">${dims} · ${t('útil')} ${fmtKg(a.payload)}</div></span>
    <span class="chev">${I.chevron()}</span>`;
  $('#ov-ldm').innerHTML = `<b>${nf(a.ldm, 2)}</b> / ${nf(a.ldmCap, 1)} LDM<br>${nf(a.placedCount)} / ${nf(a.totalPieces)} ${t('bultos')}`;
  $('#ov-ldm').style.display = a.totalPieces ? '' : 'none';
  $('#sim-hint').style.display = a.totalPieces ? 'none' : '';
  updateSeqUI();
  const wP = a.payload ? a.weight / a.payload : 0;
  const vP = a.volume / a.volumeCap;
  const fP = a.floorArea / a.floorCap;
  const lP = a.ldmCap ? a.ldm / a.ldmCap : 0;
  $('#sim-kpis').innerHTML = `
    <div class="kpi"><div class="kl"><span>${t('Peso')}</span><span>${nf(wP * 100)} %</span></div><div class="kv">${nf(a.weight / 1000, 2)}<small>/ ${nf(a.payload / 1000, 1)} t</small></div>${bar(wP)}</div>
    <div class="kpi"><div class="kl"><span>${t('Metros lineales')}</span><span>${nf(lP * 100)} %</span></div><div class="kv">${nf(a.ldm, 2)}<small>LDM</small></div>${bar(lP)}<div class="kl" style="margin-top:6px"><span>${t('Suelo ocupado')}</span><span>${nf(a.usedLen, 2)} m</span></div></div>
    <div class="kpi"><div class="kl"><span>${t('Volumen')}</span><span>${nf(vP * 100)} %</span></div><div class="kv">${nf(a.volume, 1)}<small>/ ${nf(a.volumeCap, 0)} m³</small></div>${bar(vP)}</div>
    <div class="kpi"><div class="kl"><span>${t('Superficie')}</span><span>${nf(fP * 100)} %</span></div><div class="kv">${nf(a.floorArea, 1)}<small>/ ${nf(a.floorCap, 1)} m²</small></div>${bar(fP)}</div>
    <div class="kpi"><div class="kl"><span>${t('Equivalente')}</span></div><div class="kv">${nf(a.eurEq, 1)}<small>${t('palés EUR')}</small></div></div>
    <div class="kpi"><div class="kl"><span>${t('Peso bruto')}</span></div><div class="kv">${nf(a.gross / 1000, 1)}<small>/ ${nf((a.gvw ?? v.gvwES) / 1000, 0)} t ${t('MMA')}</small></div></div>`;
  const top = a.alerts.slice(0, 3);
  $('#sim-alerts').innerHTML = top.map(alertHtml).join('') + (a.alerts.length > 3 ? `<button class="btn sm block" style="margin-top:10px" data-tab="report">${t('Ver informe completo ({n})', { n: a.alerts.length })}</button>` : '');
  const lines = plan.lines.filter((l) => l.qty > 0);
  $('#sim-legend-wrap').style.display = lines.length ? '' : 'none';
  $('#sim-legend').innerHTML = colorMode === 'stop'
    ? [...new Set(lines.map((l) => l.stop))].sort((x, y) => x - y).map((s) => `<div class="lg"><span class="sw" style="background:${stopColor(s)}">${s}</span>${t('Parada {n}', { n: s })}</div>`).join('')
    : colorMode === 'weight'
      ? `<div class="lg" style="flex:1"><span class="muted small">${t('Ligero')}</span><span style="flex:1;height:8px;border-radius:6px;background:linear-gradient(90deg,#2E70FF,#17C3B2,#F5C524,#F24C4C)"></span><span class="muted small">${t('Pesado')}</span></div>`
      : lines.map((l) => `<div class="lg"><span class="sw" style="background:${l.color}">${esc(l.code)}</span>${esc(l.name)} · ${placedOf(l)}/${l.qty}</div>`).join('');
  $('#color-mode').innerHTML = `${I.palette()}${colorMode === 'line' ? t('Referencia') : colorMode === 'stop' ? t('Descarga') : t('Peso')}`;
  document.querySelectorAll<HTMLButtonElement>('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === viewer.getView()));
}

const STOPC = ['#3D8BFF', '#F5A524', '#17C3B2', '#F25F5C', '#9B7BFF', '#56CCF2', '#FF8A3D', '#8BD450', '#FF6FB5', '#E9C46A'];
function stopColor(s: number) { return STOPC[(s - 1) % STOPC.length]; }
function placedOf(l: LoadLine) { return result.placed.filter((p) => p.lineId === l.id).length; }

function alertHtml(a: { level: Level; title: string; detail?: string }) {
  const icon = a.level === 'ok' ? I.ok() : a.level === 'info' ? I.info() : a.level === 'warn' ? I.warn() : I.error();
  return `<div class="alert ${a.level}"><span class="ai">${icon}</span><div><div class="at">${esc(a.title)}</div>${a.detail ? `<div class="ad">${esc(a.detail)}</div>` : ''}</div></div>`;
}

function updateSeqUI() {
  const n = result.placed.length;
  const vis = Math.min(seqVisible, n);
  const r = $<HTMLInputElement>('#seq');
  r.max = String(n);
  r.value = String(vis);
  $('#seq-count').textContent = `${vis} / ${n}`;
  $('#play').innerHTML = playing ? I.pause() : I.play();
  $('#seq-bar').style.display = n ? '' : 'none';
}

function renderPick() {
  const card = $('#pick');
  if (selected === null) { card.classList.remove('show'); return; }
  const p = result.placed.find((x) => x.seq === selected);
  const line = p && plan.lines.find((l) => l.id === p.lineId);
  if (!p || !line) { card.classList.remove('show'); return; }
  const comp = result.vehicle.comps[p.comp];
  const rows = [...new Set(result.placed.filter((q) => q.comp === p.comp && q.layer === 1).map((q) => Math.round(q.x / 10)))].sort((a, b) => a - b);
  const row = rows.indexOf(Math.round(p.x / 10)) + 1;
  const side = p.y + p.w / 2 < comp.W / 2 - 15 ? t('izquierda') : p.y + p.w / 2 > comp.W / 2 + 15 ? t('derecha') : t('centro');
  card.innerHTML = `<span class="sw" style="background:${line.color}">${esc(line.code)}</span>
    <div class="pt"><b>${esc(line.name)}</b>${p.l}×${p.w}×${p.h} cm · ${fmtKg(p.weight)} · ${p.rotated ? t('girado') + ' · ' : ''}${t('parada {n}', { n: p.stop })}<br>
    ${result.vehicle.comps.length > 1 ? esc(t(comp.name)) + ' · ' : ''}${t('Fila {n}', { n: row > 0 ? row : '—' })} · ${side} · ${t('altura {n}', { n: p.layer })} · ${t('a {m} m del frontal', { m: m(p.x) })}</div>
    <button class="icon-btn" data-edit="${line.id}">${I.edit()}</button>`;
  card.classList.add('show');
}

// ——— pestaña Carga
function renderCargo() {
  const lines = plan.lines;
  const pieces = lines.reduce((n, l) => n + l.qty, 0);
  const weight = lines.reduce((n, l) => n + l.qty * l.weight, 0);
  const missing = new Map(result.unplaced.map((u) => [u.lineId, u.count]));
  $('#tab-cargo').innerHTML = `
    <div class="h1">${t('Carga')}</div>
    <p class="sub">${esc(t(result.vehicle.short))} · ${t('toca una referencia para editarla')}</p>
    <button class="paste-cta" data-action="paste"><span class="pi">${I.paste()}</span><span><b>${t('Pegar desde email')}</b><span>${t('Copia las líneas del correo y se convierten en carga')}</span></span><span class="chev">${I.chevron()}</span></button>
    <div class="totals">
      <div><b>${lines.length}</b><span>${t('referencias')}</span></div>
      <div><b>${nf(pieces)}</b><span>${t('bultos')}</span></div>
      <div><b>${fmtKg(weight)}</b><span>${t('peso total')}</span></div>
    </div>
    ${lines.length ? lines.map((l) => {
      const miss = missing.get(l.id) ?? 0;
      const badges = [
        l.stackable ? `<span class="badge">${t('Apilable')} ×${l.maxLayers}</span>` : `<span class="badge">${t('No apilable')}</span>`,
        !l.rotatable ? `<span class="badge">${t('No girar')}</span>` : '',
        !l.canTop ? `<span class="badge">${t('Solo suelo')}</span>` : '',
        l.fragile ? `<span class="badge b-frag">${t('Frágil')}</span>` : '',
        l.adrClass ? `<span class="badge b-adr">ADR ${esc(l.adrClass)}</span>` : '',
        l.temp !== 'ambient' ? `<span class="badge b-cold">${l.temp === 'chilled' ? t('Refrigerado') : t('Congelado')}</span>` : '',
        l.food ? `<span class="badge">${t('Alimentario')}</span>` : '',
        `<span class="badge b-stop">${t('Parada {n}', { n: l.stop })}</span>`,
        miss ? `<span class="badge b-miss">${t('{n} no caben', { n: miss })}</span>` : '',
      ].join('');
      return `<div class="line" data-edit="${l.id}">
        <span class="sw" style="background:${l.color}">${esc(l.code)}</span>
        <div class="lt"><div class="ln">${esc(l.name)}</div>
          <div class="ld">${nf(l.L)}×${nf(l.W)}×${nf(l.H)} cm · ${fmtKg(l.weight)}/${t('ud')} · ${fmtKg(l.weight * l.qty)}</div>
          <div class="badges">${badges}</div></div>
        <div class="qty" data-stop-prop><button data-qty="${l.id}" data-d="-1">−</button><span>${l.qty}</span><button data-qty="${l.id}" data-d="1">+</button></div>
      </div>`;
    }).join('') : `<div class="empty"><div class="ei">${I.boxes(30)}</div><b>${t('Sin carga todavía')}</b>${t('Añade palés, cajas o cualquier bulto, o carga un ejemplo para ver el simulador en acción.')}</div>`}
    <div class="section-title">${t('Plantillas')} <span></span></div>
    ${EXAMPLES().map((e, i) => `<button class="example" data-example="${i}"><span class="ei">${I.spark()}</span><span><b>${esc(e.name)}</b><span>${esc(e.desc)}</span></span></button>`).join('')}
    ${lines.length ? `<button class="btn sm block danger" style="margin-top:16px" data-action="clear">${I.trash(16)} ${t('Vaciar carga')}</button>` : ''}
  `;
}

// ——— pestaña Vehículo
function renderVehicle() {
  if (!recs) recs = recommend(plan.lines, settings);
  const cur = plan.vehicleId;
  const cats = ['all', 'van', 'rigid', 'semi', 'container', 'combo'];
  const list = VEHICLES.filter((v) => vehCat === 'all' || v.category === vehCat);
  const best = recs.find((r) => r.fits);
  const recHtml = !plan.lines.some((l) => l.qty > 0) ? '' : `
    <div class="card" style="margin-bottom:14px">
      <div class="card-title">${I.spark(18)} ${t('Vehículo recomendado')}</div>
      ${best ? `<div class="rec"><span class="vi">${vehicleIcon(best.vehicle, 92)}</span><div style="flex:1;min-width:0"><b>${esc(t(best.vehicle.name))}</b><div class="muted small">${t('Ocupa {a} % del suelo · {b} % del peso', { a: nf(best.fill * 100), b: nf(best.weightPct * 100) })}</div></div></div>
      ${best.vehicle.id !== cur ? `<button class="btn primary sm block" style="margin-top:12px" data-vehicle="${best.vehicle.id}">${t('Usar este vehículo')}</button>` : `<div class="muted small" style="margin-top:10px">${t('Ya estás usando el vehículo óptimo.')}</div>`}`
      : `<div class="muted small">${t('Ningún vehículo individual carga todo. Divide el envío o revisa pesos.')}</div>`}
      <div class="rec-list">${recs.slice(0, 6).map((r) => `<button class="rec-item" data-vehicle="${r.vehicle.id}"><span>${esc(t(r.vehicle.short))}</span>${r.fits ? `<span class="ok">${t('Entra')} · ${nf(r.fill * 100)} %</span>` : `<span class="no">${esc(r.reason ?? '')}</span>`}</button>`).join('')}</div>
    </div>`;
  $('#tab-vehicle').innerHTML = `
    <div class="h1">${t('Vehículo')}</div>
    <p class="sub">${t('Normativa de pesos y tipo de vehículo')}</p>
    <div class="card regime-card" style="margin-bottom:14px">
      <div class="field" style="margin-bottom:8px"><label>${t('Normativa de pesos (país)')}</label>
        <select class="input" id="regime-sel">${REGIMES.map((r) => `<option value="${r.code}" ${r.code === settings.regime ? 'selected' : ''}>${esc(regimeLabel(r.code))}</option>`).join('')}</select></div>
      <div class="muted small">${esc(t(regimeFor(settings.regime).note))}</div>
      ${settings.regime !== 'EU' ? `<div class="muted small" style="margin-top:6px">${t('Para un transporte entre dos países, elige «Internacional (UE)».')}</div>` : ''}
    </div>
    ${recHtml}
    <div class="chips" style="margin-bottom:12px">${cats.map((c) => `<button class="chip ${vehCat === c ? 'on' : ''}" data-cat="${c}">${c === 'all' ? t('Todos') : t(CATEGORY_LABEL[c])}</button>`).join('')}</div>
    ${list.map((v) => {
      const c = v.comps;
      const dims = c.map((x) => `${m(x.L)}×${m(x.W)}×${m(x.H)}`).join(' + ');
      const gvw = gvwOf(v, settings.regime);
      const tags = [t(BODY_LABEL[v.body]), v.sideLoad ? t('Carga lateral') : t('Carga trasera'), v.reefer ? t('Frío') : '', c[0].doorH ? `${t('Puerta')} ${m(c[0].doorW ?? c[0].W)}×${m(c[0].doorH)} m` : '', gvw === null ? t('No permitido en {p}', { p: t(regimeFor(settings.regime).name) }) : ''].filter(Boolean);
      return `<button class="veh ${v.id === cur ? 'on' : ''}" data-vehicle="${v.id}">
        <span class="check">${I.check()}</span>
        <div class="vh"><span class="vi">${vehicleIcon(v, 104)}</span><div><div class="vn">${esc(t(v.name))}</div><div class="vs">${dims} m</div></div></div>
        <div class="specs">
          <div><b>${nf(payloadOf(v, settings.regime) / 1000, 1)} t</b><span>${t('Carga útil')}</span></div>
          <div><b>${v.eurNominal}</b><span>${t('Palés EUR')}</span></div>
          <div><b>${nf(volumeOf(v), 0)} m³</b><span>${t('Volumen')}</span></div>
          <div><b>${nf((gvw ?? v.gvwES) / 1000, 0)} t</b><span>${t('MMA')}</span></div>
        </div>
        <div class="badges" style="margin-top:10px">${tags.map((x) => `<span class="badge">${esc(x)}</span>`).join('')}</div>
        ${v.notes ? `<div class="muted small" style="margin-top:8px">${esc(t(v.notes))}</div>` : ''}
      </button>`;
    }).join('')}
    <div class="section-title">${t('Parámetros de cálculo')}</div>
    <div class="card">
      <div class="grid2">
        <div class="field"><label>${t('Holgura entre bultos')}</label><div class="unit-wrap"><input class="input" inputmode="decimal" data-setting="gap" value="${settings.gap}"><span class="u">cm</span></div></div>
        <div class="field"><label>${t('Fricción μ (sujeción)')}</label><input class="input" inputmode="decimal" data-setting="friction" value="${settings.friction}"></div>
        <div class="field"><label>${t('Cincha STF')}</label><div class="unit-wrap"><input class="input" inputmode="decimal" data-setting="strapSTF" value="${settings.strapSTF}"><span class="u">daN</span></div></div>
        <div class="field"><label>${t('Tara del vehículo')}</label><div class="input" style="display:flex;align-items:center;color:var(--muted)">${fmtKg(tareOf(result.vehicle))}</div></div>
      </div>
      <div class="toggle"><div><div class="tt">${t('Apilar referencias distintas')}</div><div class="td">${t('Combina bultos de igual base y misma descarga')}</div></div><button class="switch ${settings.mixedStacking ? 'on' : ''}" data-toggle-setting="mixedStacking"></button></div>
      <div class="muted small" style="margin-top:6px">${t('μ orientativo: madera/aluminio 0,3 · con alfombrilla antideslizante 0,6.')}</div>
    </div>`;
}

// ——— pestaña Informe
function renderReport() {
  const a = analysis;
  const v = result.vehicle;
  const st = a.status;
  const heroTitle = !a.totalPieces ? t('Sin carga') : st === 'ok' ? t('Carga válida') : st === 'warn' ? t('Válida con avisos') : t('Revisar el plan');
  const heroText = !a.totalPieces ? t('Añade referencias en la pestaña Carga.') : `${t('{a} de {b} bultos', { a: nf(a.placedCount), b: nf(a.totalPieces) })} · ${fmtKg(a.weight)} · ${nf(a.ldm, 2)} LDM`;
  const heroIcon = st === 'ok' ? I.ok(24) : st === 'warn' ? I.warn(24) : I.error(24);
  const lines = plan.lines.filter((l) => l.qty > 0);
  const totalLen = v.comps[v.comps.length - 1].gx + v.comps[v.comps.length - 1].L;
  $('#tab-report').innerHTML = `
    <div class="h1">${t('Informe')}</div>
    <p class="sub">${esc(plan.name)} · ${esc(t(v.short))} · ${esc(regimeLabel())}</p>
    <div class="hero ${a.totalPieces ? st : 'info'}" style="${a.totalPieces ? '' : 'background:rgba(255,255,255,.04);border:1px solid var(--line)'}"><span class="hi" style="color:var(--${st === 'ok' ? 'ok' : st === 'warn' ? 'warn' : 'err'})">${heroIcon}</span><div><b>${heroTitle}</b><span>${heroText}</span></div></div>
    ${a.alerts.map(alertHtml).join('')}

    <div class="section-title">${t('Peso por ejes')}</div>
    <div class="card">
      ${a.axles.map((x) => `<div class="axle"><div class="ax-h"><span>${esc(t(x.name))}</span><b>${fmtKg(x.load)} <span class="muted">/ ${fmtKg(x.limit)}</span></b></div>${bar(x.ratio, x.ratio > 1 ? 'error' : x.ratio > 0.95 ? 'warn' : 'ok')}</div>`).join('')}
      ${a.shift ? `<div class="alert info" style="margin-top:12px"><span class="ai">${I.info()}</span><div><div class="at">${t('Desplaza la carga {n} cm hacia atrás', { n: a.shift.cm })}</div><div class="ad">${t('El eje más cargado pasa del {a} % al {b} %.', { a: nf(a.shift.before * 100), b: nf(a.shift.after * 100) })}</div></div></div>` : ''}
      <div class="muted small" style="margin-top:12px">${t('Estimación con taras y geometría típicas. Verifica con la ficha técnica del vehículo.')}</div>
    </div>

    <div class="section-title">${t('Centro de gravedad')}</div>
    <div class="card">
      ${cogSvg(totalLen)}
      <div class="kv-grid" style="margin-top:10px">
        <div><span>${t('Longitudinal')}</span><b>${m(a.cog.x)} m</b></div>
        <div><span>${t('Lateral')}</span><b>${a.weight ? (Math.abs(a.cog.yOff) < 1 ? t('centrado') : `${nf(Math.abs(a.cog.yOff))} cm ${a.cog.yOff < 0 ? t('izq.') : t('dcha.')}`) : '—'}</b></div>
        <div><span>${t('Altura sobre el suelo de carga')}</span><b>${m(a.cog.z)} m</b></div>
        <div><span>${t('Peso bruto del conjunto')}</span><b>${fmtKg(a.gross)}</b></div>
      </div>
    </div>

    <div class="section-title">${t('Sujeción de la carga')}</div>
    <div class="card">
      <div class="kv-grid">
        <div><span>${t('Cinchas recomendadas')}</span><b>${a.straps.needed}</b></div>
        <div><span>${t('Filas en el suelo')}</span><b>${a.straps.rows}</b></div>
      </div>
      <div class="muted small" style="margin-top:10px">${t('Amarre por fricción (top-over) según EN 12195-1, μ = {mu}, STF {stf} daN, aceleración lateral 0,5 g. Carga apoyada contra el testero frontal. Valor orientativo.', { mu: nf(a.straps.mu, 2), stf: settings.strapSTF })}</div>
    </div>

    ${a.adr.hasAdr ? `<div class="section-title">${t('Mercancías peligrosas')}</div>
    <div class="card"><div class="kv-grid">
      <div><span>${t('Clases')}</span><b>${a.adr.classes.join(', ')}</b></div>
      <div><span>${t('Puntos 1.1.3.6')}</span><b>${nf(a.adr.points)} ${a.adr.exempt ? '· ' + t('exento') : ''}</b></div>
    </div></div>` : ''}

    <div class="section-title">${t('Detalle por referencia')}</div>
    <div class="card" style="padding:10px 8px">
      <table class="t"><thead><tr><th></th><th>${t('Referencia')}</th><th class="r">${t('Cargados')}</th><th class="r">${t('Peso')}</th><th class="r">LDM</th></tr></thead><tbody>
      ${lines.map((l) => {
        const ps = result.placed.filter((p) => p.lineId === l.id);
        const ldm = ps.filter((p) => p.layer === 1).reduce((n, p) => n + (p.l * p.w) / 1e4, 0) / 2.4;
        return `<tr><td><span class="lg" style="padding:0;border:0;background:none"><span class="sw" style="background:${l.color}">${esc(l.code)}</span></span></td><td>${esc(l.name)}</td><td class="r">${ps.length}/${l.qty}</td><td class="r">${fmtKg(ps.length * l.weight)}</td><td class="r">${nf(ldm, 2)}</td></tr>`;
      }).join('') || `<tr><td colspan="5" class="muted">${t('Sin carga')}</td></tr>`}
      </tbody></table>
    </div>

    <div class="section-title">${t('Compartir')}</div>
    <div class="row">
      <button class="btn" data-action="share">${I.share()} ${t('Compartir')}</button>
      <button class="btn" data-action="copy">${I.copy()} ${t('Copiar')}</button>
    </div>
    <div class="muted small" style="margin-top:16px;text-align:center">KN Space Simulator · ${t('cálculo orientativo para planificación')}</div>`;
}

function cogSvg(totalLen: number): string {
  const v = result.vehicle;
  const a = analysis;
  const W = 320, pad = 10;
  const sc = (W - pad * 2) / totalLen;
  const maxW = Math.max(...v.comps.map((c) => c.W));
  const H = maxW * sc + pad * 2 + 18;
  let s = `<svg class="cog-svg" viewBox="0 0 ${W} ${H.toFixed(0)}">`;
  for (const c of v.comps) s += `<rect x="${pad + c.gx * sc}" y="${pad}" width="${c.L * sc}" height="${c.W * sc}" rx="4" fill="rgba(255,255,255,0.04)" stroke="rgba(160,190,255,0.35)"/>`;
  for (const p of result.placed) {
    if (p.layer !== 1) continue;
    const c = v.comps[p.comp];
    s += `<rect x="${(pad + (c.gx + p.x) * sc).toFixed(1)}" y="${(pad + p.y * sc).toFixed(1)}" width="${(p.l * sc).toFixed(1)}" height="${(p.w * sc).toFixed(1)}" rx="1.5" fill="${p.color}" opacity=".55"/>`;
  }
  // ejes
  for (const w of v.geom.wheels) if (w.x >= 0) s += `<line x1="${pad + w.x * sc}" x2="${pad + w.x * sc}" y1="${pad - 4}" y2="${pad + maxW * sc + 4}" stroke="rgba(255,255,255,0.25)" stroke-dasharray="2 3"/>`;
  if (a.weight) {
    const x = pad + a.cog.x * sc, y = pad + a.cog.y * sc;
    s += `<circle cx="${x}" cy="${y}" r="9" fill="rgba(255,255,255,.15)"/><circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#2F7BFF" stroke-width="2.5"/>`;
  }
  s += `<text x="${pad}" y="${H - 4}" fill="#8EA2C6" font-size="10">${t('Frontal')}</text><text x="${W - pad}" y="${H - 4}" fill="#8EA2C6" font-size="10" text-anchor="end">${t('Puertas')}</text>`;
  return s + '</svg>';
}

// ——— resumen de texto
function summaryText(): string {
  const a = analysis, v = result.vehicle;
  const L: string[] = [];
  L.push(`KN Space Simulator · ${plan.name}`);
  L.push(`${t('Vehículo')}: ${t(v.name)} (${t('Normativa')}: ${regimeLabel()})`);
  L.push(`${t('Carga')}: ${a.placedCount}/${a.totalPieces} ${t('bultos')} · ${fmtKg(a.weight)} / ${fmtKg(a.payload)} · ${nf(a.ldm, 2)} LDM · ${nf(a.volume, 1)} m³`);
  L.push('');
  for (const l of plan.lines.filter((x) => x.qty > 0)) {
    const n = placedOf(l);
    L.push(`${l.code} · ${l.name}: ${n}/${l.qty} × ${l.L}×${l.W}×${l.H} cm · ${fmtKg(l.weight)}/${t('ud')} · ${t('parada {n}', { n: l.stop })}${l.adrClass ? ` · ADR ${l.adrClass}` : ''}`);
  }
  L.push('');
  L.push(t('Ejes') + ': ' + a.axles.map((x) => `${t(x.name)} ${fmtKg(x.load)}/${fmtKg(x.limit)}`).join(' · '));
  L.push(`${t('Cinchas recomendadas')}: ${a.straps.needed}`);
  const al = a.alerts.filter((x) => x.level === 'error' || x.level === 'warn');
  if (al.length) { L.push(''); L.push(t('Avisos') + ':'); al.forEach((x) => L.push(`- ${x.title}`)); }
  return L.join('\n');
}

function share(text: string) {
  const rn = (window as any).ReactNativeWebView;
  if (rn) { rn.postMessage(JSON.stringify({ type: 'share', text })); return; }
  if (navigator.share) { navigator.share({ text }).catch(() => {}); return; }
  copy(text);
}
function copy(text: string) {
  const rn = (window as any).ReactNativeWebView;
  if (rn) { rn.postMessage(JSON.stringify({ type: 'copy', text })); toast(t('Resumen copiado')); return; }
  navigator.clipboard?.writeText(text).then(() => toast(t('Resumen copiado')), () => toast(t('No se pudo copiar')));
}

let toastTimer = 0;
function toast(msg: string) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 1800);
}

// ——— hojas inferiores
function openSheet(title: string, body: string, footer: string, onMount?: (el: HTMLElement) => void) {
  closeSheet();
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-bg" data-close></div>
    <div class="sheet" role="dialog"><div class="grab"></div><div class="sh"><h3>${esc(title)}</h3><button class="icon-btn" data-close>${I.close()}</button></div>
    <div class="sb">${body}</div>${footer ? `<div class="sf">${footer}</div>` : ''}</div>`;
  const sheet = $('.sheet', root);
  sheetOpen = { close: () => { root.innerHTML = ''; sheetOpen = null; } };
  root.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheet));
  onMount?.(sheet);
}
function closeSheet() { sheetOpen?.close(); }

function sw(on: boolean, key: string) { return `<button type="button" class="switch ${on ? 'on' : ''}" data-sw="${key}"></button>`; }

function openLineEditor(id: string | null) {
  const existing = id ? plan.lines.find((l) => l.id === id) : null;
  const d: LoadLine = existing ? { ...existing } : newLine('eur', { qty: 1 });
  const unitsHtml = UNITS.map((u) => `<button type="button" class="type ${u.key === d.unit ? 'on' : ''}" data-unit="${u.key}">${unitIcon(u.key)}${esc(t(u.short))}</button>`).join('');
  const body = () => `
    <div class="types">${unitsHtml}</div>
    <div class="muted small" id="unit-hint" style="margin:-6px 0 12px">${esc(t(unitByKey(d.unit).hint))}</div>
    <div class="field"><label>${t('Referencia / descripción')}</label><input class="input" data-f="name" value="${esc(d.name)}" maxlength="60"></div>
    <div class="grid2">
      <div class="field"><label>${t('Cantidad')}</label><div class="stepper"><button type="button" data-step="qty" data-d="-1">−</button><input data-f="qty" inputmode="numeric" value="${d.qty}"><button type="button" data-step="qty" data-d="1">+</button></div></div>
      <div class="field"><label>${t('Peso por unidad')}</label><div class="unit-wrap"><input class="input" data-f="weight" inputmode="decimal" value="${d.weight}"><span class="u">kg</span></div></div>
    </div>
    <div class="total-line" id="total-line"></div>
    <div class="grid3">
      <div class="field"><label>${t('Largo')}</label><div class="unit-wrap"><input class="input" data-f="L" inputmode="decimal" value="${d.L}"><span class="u">cm</span></div></div>
      <div class="field"><label>${t('Ancho')}</label><div class="unit-wrap"><input class="input" data-f="W" inputmode="decimal" value="${d.W}"><span class="u">cm</span></div></div>
      <div class="field"><label>${t('Alto total')}</label><div class="unit-wrap"><input class="input" data-f="H" inputmode="decimal" value="${d.H}"><span class="u">cm</span></div></div>
    </div>
    <div class="grid2">
      <div class="field"><label>${t('Parada de descarga')}</label><div class="stepper"><button type="button" data-step="stop" data-d="-1">−</button><input data-f="stop" inputmode="numeric" value="${d.stop}"><button type="button" data-step="stop" data-d="1">+</button></div></div>
      <div class="field"><label>${t('Temperatura')}</label><select class="input" data-f="temp">
        <option value="ambient" ${d.temp === 'ambient' ? 'selected' : ''}>${t('Ambiente')}</option>
        <option value="chilled" ${d.temp === 'chilled' ? 'selected' : ''}>${t('Refrigerado (0/+8 °C)')}</option>
        <option value="frozen" ${d.temp === 'frozen' ? 'selected' : ''}>${t('Congelado (−18 °C)')}</option></select></div>
    </div>
    <div class="toggle"><div><div class="tt">${t('Admite carga encima')}</div><div class="td">${t('Se puede apilar sobre esta unidad')}</div></div>${sw(d.stackable, 'stackable')}</div>
    <div class="sub-fields" id="stack-fields" style="${d.stackable ? '' : 'display:none'}">
      <div class="grid2">
        <div class="field"><label>${t('Alturas máximas')}</label><div class="stepper"><button type="button" data-step="maxLayers" data-d="-1">−</button><input data-f="maxLayers" inputmode="numeric" value="${d.maxLayers}"><button type="button" data-step="maxLayers" data-d="1">+</button></div></div>
        <div class="field"><label>${t('Peso máx. encima')}</label><div class="unit-wrap"><input class="input" data-f="maxTopLoad" inputmode="decimal" value="${d.maxTopLoad}" placeholder="${t('sin límite')}"><span class="u">kg</span></div></div>
      </div>
    </div>
    <div class="toggle"><div><div class="tt">${t('Puede ir encima de otra carga')}</div><div class="td">${t('Si se desactiva, siempre irá en el suelo')}</div></div>${sw(d.canTop, 'canTop')}</div>
    <div class="toggle"><div><div class="tt">${t('Se puede girar 90°')}</div><div class="td">${t('Permite cargar a lo largo o a lo ancho')}</div></div>${sw(d.rotatable, 'rotatable')}</div>
    <div class="toggle"><div><div class="tt">${t('Frágil')}</div><div class="td">${t('Nada encima')}</div></div>${sw(d.fragile, 'fragile')}</div>
    <div class="toggle"><div><div class="tt">${t('Producto alimentario')}</div><div class="td">${t('Comprueba separación con tóxicos')}</div></div>${sw(d.food, 'food')}</div>
    <div class="toggle" style="padding-bottom:6px"><div><div class="tt">${t('Mercancía peligrosa (ADR)')}</div></div></div>
    <div class="grid2">
      <div class="field"><label>${t('Clase ADR')}</label><select class="input" data-f="adrClass">${ADR_CLASSES.map((c) => `<option value="${c}" ${d.adrClass === c ? 'selected' : ''}>${c ? t('Clase') + ' ' + c : t('No peligrosa')}</option>`).join('')}</select></div>
      <div class="field"><label>${t('Categoría transporte')}</label><select class="input" data-f="adrCat" ${d.adrClass ? '' : 'disabled'}>${[0, 1, 2, 3, 4].map((c) => `<option value="${c}" ${d.adrCat === c ? 'selected' : ''}>${t('Categoría')} ${c}</option>`).join('')}</select></div>
    </div>
    <div class="field"><label>${t('Color en el 3D')}</label><div class="colors">${PALETTE.map((c) => `<button type="button" data-color="${c}" class="${c === d.color ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div></div>`;
  const footer = existing
    ? `<button class="btn icon danger" data-act="del" aria-label="${t('Eliminar')}">${I.trash()}</button><button class="btn icon" data-act="dup" aria-label="${t('Duplicar')}">${I.dup()}</button><button class="btn primary" data-act="save">${t('Guardar')}</button>`
    : `<button class="btn primary" data-act="save">${t('Añadir a la carga')}</button>`;

  openSheet(existing ? `${t('Editar')} ${d.code}` : t('Añadir carga'), body(), footer, (el) => {
    const num = (f: string, min = 0) => { const n = parseFloat((el.querySelector<HTMLInputElement>(`[data-f="${f}"]`)!.value || '0').replace(',', '.')); return isFinite(n) ? Math.max(min, n) : min; };
    const read = () => {
      d.name = el.querySelector<HTMLInputElement>('[data-f="name"]')!.value.trim() || t(unitByKey(d.unit).name);
      d.qty = Math.round(num('qty', 0));
      d.weight = num('weight', 0);
      d.L = num('L', 1); d.W = num('W', 1); d.H = num('H', 1);
      d.stop = Math.max(1, Math.round(num('stop', 1)));
      d.maxLayers = Math.max(1, Math.round(num('maxLayers', 1)));
      d.maxTopLoad = num('maxTopLoad', 0);
      d.temp = el.querySelector<HTMLSelectElement>('[data-f="temp"]')!.value as TempMode;
      d.adrClass = el.querySelector<HTMLSelectElement>('[data-f="adrClass"]')!.value;
      d.adrCat = parseInt(el.querySelector<HTMLSelectElement>('[data-f="adrCat"]')!.value, 10);
    };
    const total = () => { read(); $('#total-line', el).textContent = `${t('Total')}: ${nf(d.qty)} ${t('uds')} · ${fmtKg(d.qty * d.weight)} · ${nf((d.L * d.W) / 1e4 / 2.4 * d.qty, 2)} ${t('LDM sin apilar')}`; };
    total();
    el.addEventListener('input', total);
    el.addEventListener('change', (e) => {
      const tg = e.target as HTMLElement;
      if (tg.dataset.f === 'adrClass') (el.querySelector('[data-f="adrCat"]') as HTMLSelectElement).disabled = !(tg as HTMLSelectElement).value;
    });
    el.addEventListener('click', (e) => {
      const tg = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!tg) return;
      if (tg.dataset.unit) {
        read();
        const u = unitByKey(tg.dataset.unit);
        const wasDefaultName = UNITS.some((x) => x.name === d.name || t(x.name) === d.name);
        Object.assign(d, { unit: u.key, shape: u.shape, palletH: u.palletH, L: u.L, W: u.W, H: u.H, weight: u.weight, stackable: u.stackable, maxLayers: u.maxLayers, maxTopLoad: u.maxTopLoad, rotatable: u.rotatable });
        if (wasDefaultName) d.name = t(u.name);
        el.querySelectorAll('.type').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.unit === u.key));
        $('#unit-hint', el).textContent = t(u.hint);
        const set = (f: string, v: string | number) => { const i = el.querySelector<HTMLInputElement>(`[data-f="${f}"]`); if (i) i.value = String(v); };
        set('name', d.name); set('L', d.L); set('W', d.W); set('H', d.H); set('weight', d.weight); set('maxLayers', d.maxLayers); set('maxTopLoad', d.maxTopLoad);
        const setSw = (k: string, v: boolean) => el.querySelector(`[data-sw="${k}"]`)!.classList.toggle('on', v);
        setSw('stackable', d.stackable); setSw('rotatable', d.rotatable);
        ($('#stack-fields', el)).style.display = d.stackable ? '' : 'none';
        total();
      } else if (tg.dataset.step) {
        const f = tg.dataset.step;
        const inp = el.querySelector<HTMLInputElement>(`[data-f="${f}"]`)!;
        const min = f === 'qty' ? 0 : 1;
        inp.value = String(Math.max(min, Math.round(parseFloat(inp.value || '0') || 0) + Number(tg.dataset.d)));
        total();
      } else if (tg.dataset.sw) {
        const k = tg.dataset.sw as 'stackable' | 'canTop' | 'rotatable' | 'fragile' | 'food';
        d[k] = !d[k];
        tg.classList.toggle('on', d[k]);
        if (k === 'stackable') ($('#stack-fields', el)).style.display = d.stackable ? '' : 'none';
        if (k === 'fragile' && d.fragile) { d.stackable = false; el.querySelector('[data-sw="stackable"]')!.classList.remove('on'); ($('#stack-fields', el)).style.display = 'none'; }
      } else if (tg.dataset.color) {
        d.color = tg.dataset.color;
        el.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('on', b === tg));
      } else if (tg.dataset.act === 'save') {
        read();
        if (existing) Object.assign(existing, d); else plan.lines.push(d);
        closeSheet();
        toast(existing ? t('Referencia actualizada') : t('{c} añadida a la carga', { c: d.code }));
        recalc();
      } else if (tg.dataset.act === 'dup') {
        read();
        const copyL = { ...d, id: uid(), code: nextCode(plan.lines), color: PALETTE[plan.lines.length % PALETTE.length] };
        plan.lines.push(copyL);
        closeSheet();
        toast(t('Duplicada como {c}', { c: copyL.code }));
        recalc();
      } else if (tg.dataset.act === 'del') {
        plan.lines = plan.lines.filter((l) => l.id !== existing!.id);
        closeSheet();
        toast(t('Referencia eliminada'));
        recalc();
      }
    });
  });
}

function openPlans() {
  const list = [...plans].sort((a, b) => b.updated - a.updated);
  const body = `
    <div class="field"><label>${t('Nombre del plan actual')}</label><input class="input" id="plan-rename" value="${esc(plan.name)}" maxlength="60"></div>
    <div class="row" style="margin-bottom:16px">
      <button class="btn sm" data-p="new">${I.plus(18)} ${t('Nuevo')}</button>
      <button class="btn sm" data-p="dup">${I.dup(16)} ${t('Duplicar')}</button>
    </div>
    <div class="section-title" style="margin-top:4px">${t('Planes guardados')}</div>
    ${list.map((p) => {
      const v = vehicleById(p.vehicleId);
      const n = p.lines.reduce((s, l) => s + l.qty, 0);
      return `<div class="plan-item ${p.id === plan.id ? 'on' : ''}">
        <button class="pt" style="text-align:left" data-p="open" data-id="${p.id}"><b>${esc(p.name)}</b><span>${esc(t(v.short))} · ${n} ${t('bultos')} · ${new Date(p.updated).toLocaleDateString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></button>
        ${plans.length > 1 ? `<button class="icon-btn" data-p="del" data-id="${p.id}">${I.trash(16)}</button>` : ''}
      </div>`;
    }).join('')}`;
  openSheet(t('Planes de carga'), body, `<button class="btn primary" data-close>${t('Listo')}</button>`, (el) => {
    const rn = $<HTMLInputElement>('#plan-rename', el);
    rn.addEventListener('input', () => { plan.name = rn.value.trim() || t('Plan sin nombre'); save(); renderHeader(); });
    el.addEventListener('click', (e) => {
      const tg = (e.target as HTMLElement).closest<HTMLElement>('[data-p]');
      if (!tg) return;
      const act = tg.dataset.p;
      if (act === 'new') {
        plan = { id: uid(), name: `Plan ${plans.length + 1}`, vehicleId: plan.vehicleId, lines: [], updated: Date.now() };
        plans.unshift(plan);
      } else if (act === 'dup') {
        plan = { ...JSON.parse(JSON.stringify(plan)), id: uid(), name: plan.name + ' (' + t('copia') + ')', updated: Date.now() };
        plans.unshift(plan);
      } else if (act === 'open') {
        plan = plans.find((p) => p.id === tg.dataset.id) ?? plan;
      } else if (act === 'del') {
        plans = plans.filter((p) => p.id !== tg.dataset.id);
        if (plan.id === tg.dataset.id) plan = plans[0];
        store(LS_PLANS, plans);
        openPlans();
        recalc();
        return;
      }
      closeSheet();
      recalc();
      toast(act === 'open' ? `${t('Abierto')}: ${plan.name}` : act === 'new' ? t('Plan nuevo creado') : t('Plan duplicado'));
    });
  });
}

// ——— pegar texto (email, pedido)
function openPasteSheet() {
  let items: ParsedItem[] = [];
  let replace = false;
  let stackable = false;
  let stop = 1;
  const body = `
    <textarea class="input paste-area" id="paste-text" placeholder="${t('Pega aquí el texto del correo. Por ejemplo:')}&#10;${t('Una caja de 600 x 220 x 265 Máquina')}&#10;${t('2 palets 120x80x150 cm 450 kg')}&#10;${t('3 europalés 1,20 x 0,80 x 1,60 m')}"></textarea>
    <div class="muted small" style="margin:8px 2px 14px">${t('Detecta cantidad, medidas (cm, mm o m), peso (kg o t), tipo (palé, caja, bobina, IBC…) y descripción. Revisa y completa lo que falte.')}</div>
    <div id="paste-preview"></div>
    <div class="toggle"><div><div class="tt">${t('Sustituir la carga actual')}</div><div class="td">${t('Si no, se añade a lo que ya hay')}</div></div><button type="button" class="switch" data-psw="replace"></button></div>
    <div class="toggle"><div><div class="tt">${t('Admite carga encima')}</div><div class="td">${t('Aplicar a todas las líneas pegadas')}</div></div><button type="button" class="switch" data-psw="stackable"></button></div>
    <div class="field" style="margin-top:6px"><label>${t('Parada de descarga')}</label><div class="stepper" style="max-width:180px"><button type="button" data-pstop="-1">−</button><input id="paste-stop" inputmode="numeric" value="1"><button type="button" data-pstop="1">+</button></div></div>`;
  openSheet(t('Pegar desde email'), body, `<button class="btn primary" id="paste-add" disabled>${t('Añadir a la carga')}</button>`, (el) => {
    const ta = $<HTMLTextAreaElement>('#paste-text', el);
    const prev = $('#paste-preview', el);
    const btn = $<HTMLButtonElement>('#paste-add', el);
    const draw = () => {
      if (!items.length) {
        prev.innerHTML = ta.value.trim() ? `<div class="alert warn"><span class="ai">${I.warn()}</span><div><div class="at">${t('No encuentro medidas')}</div><div class="ad">${t('Cada línea necesita al menos largo × ancho (ej. 120 x 80 x 150).')}</div></div></div>` : '';
        btn.disabled = true; btn.textContent = t('Añadir a la carga');
        return;
      }
      const tot = items.reduce((a, i) => ({ n: a.n + i.qty, w: a.w + i.qty * i.weight, l: a.l + (i.L * i.W) / 1e4 / 2.4 * i.qty }), { n: 0, w: 0, l: 0 });
      prev.innerHTML = `
        <div class="paste-sum"><div><b>${items.length}</b><span>${t('líneas')}</span></div><div><b>${nf(tot.n)}</b><span>${t('bultos')}</span></div><div><b>${nf(tot.l, 2)}</b><span>LDM</span></div><div><b>${tot.w ? fmtKg(tot.w) : '—'}</b><span>${t('peso')}</span></div></div>
        ${items.map((it, i) => `<div class="prow">
          <div class="prow-h"><span class="pn">${i + 1}</span><input class="input pin" data-pi="${i}" data-pf="name" value="${esc(it.name)}" placeholder="${t('Descripción')}"></div>
          <div class="prow-g">
            <div><label>${t('Cant.')}</label><input class="input" data-pi="${i}" data-pf="qty" inputmode="numeric" value="${it.qty}"></div>
            <div><label>${t('Largo')}</label><input class="input" data-pi="${i}" data-pf="L" inputmode="decimal" value="${it.L}"></div>
            <div><label>${t('Ancho')}</label><input class="input" data-pi="${i}" data-pf="W" inputmode="decimal" value="${it.W}"></div>
            <div><label>${t('Alto')}</label><input class="input ${it.H ? '' : 'need'}" data-pi="${i}" data-pf="H" inputmode="decimal" value="${it.H || ''}" placeholder="?"></div>
            <div><label>${t('Kg/ud')}</label><input class="input ${it.weight ? '' : 'need'}" data-pi="${i}" data-pf="weight" inputmode="decimal" value="${it.weight || ''}" placeholder="?"></div>
          </div>
          <div class="prow-f">${esc(t(unitByKey(it.unit === 'pallet' ? 'custom' : it.unit === 'box' ? 'box' : it.unit).short))}${it.unit === 'pallet' ? ' (' + t('palé') + ')' : ''} · ${nf((it.L * it.W) / 1e4 / 2.4 * it.qty, 2)} LDM${!it.H ? ' · <span class="needt">' + t('falta alto') + '</span>' : ''}${!it.weight ? ' · <span class="needt">' + t('falta peso') + '</span>' : ''}</div>
        </div>`).join('')}`;
      btn.disabled = false;
      btn.textContent = items.length === 1 ? t('Añadir 1 referencia') : t('Añadir {n} referencias', { n: items.length });
    };
    let tmr = 0;
    ta.addEventListener('input', () => { clearTimeout(tmr); tmr = window.setTimeout(() => { items = parseText(ta.value).items; draw(); }, 150); });
    prev.addEventListener('change', (e) => {
      const inp = e.target as HTMLInputElement;
      const i = Number(inp.dataset.pi), f = inp.dataset.pf as keyof ParsedItem;
      if (!items[i] || !f) return;
      if (f === 'name') items[i].name = inp.value.trim();
      else (items[i] as any)[f] = Math.max(0, parseFloat(inp.value.replace(',', '.')) || 0);
      draw();
    });
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      if (b.dataset.psw) {
        if (b.dataset.psw === 'replace') replace = !replace; else stackable = !stackable;
        b.classList.toggle('on');
      } else if (b.dataset.pstop) {
        const inp = $<HTMLInputElement>('#paste-stop', el);
        stop = Math.max(1, (parseInt(inp.value, 10) || 1) + Number(b.dataset.pstop));
        inp.value = String(stop);
      } else if (b.id === 'paste-add' && items.length) {
        stop = Math.max(1, parseInt($<HTMLInputElement>('#paste-stop', el).value, 10) || 1);
        const base = replace ? [] : [...plan.lines];
        const added: LoadLine[] = [];
        for (const it of items) {
          const key = it.unit === 'pallet' || it.unit === 'box' ? (it.unit === 'box' ? 'box' : 'custom') : it.unit;
          const u = unitByKey(key);
          const over: Partial<LoadLine> = {
            name: it.name || t(u.name), qty: Math.max(1, Math.round(it.qty)), L: it.L, W: it.W, H: it.H || u.H, weight: it.weight,
            stop, rotatable: true, fragile: it.fragile,
            stackable: (stackable || it.stackable) && !it.fragile, maxLayers: stackable || it.stackable ? Math.max(2, u.maxLayers) : u.maxLayers,
            maxTopLoad: stackable || it.stackable ? 0 : u.maxTopLoad,
          };
          if (it.unit === 'pallet') Object.assign(over, { shape: 'pallet', palletH: 14.4 });
          if (it.unit === 'box') Object.assign(over, { maxLayers: stackable || it.stackable ? 3 : 1 });
          const line = newLine(key, over, [...base, ...added]);
          added.push(line);
        }
        plan.lines = [...base, ...added];
        closeSheet();
        recalc();
        const l = added.reduce((n, x) => n + (x.L * x.W) / 1e4 / 2.4 * x.qty, 0);
        toast(t('{n} referencias añadidas · {l} LDM', { n: added.length, l: nf(l, 2) }));
      }
    });
    setTimeout(() => ta.focus(), 250);
  });
}

// ——— reproducción de la secuencia de carga
function stopPlay() {
  playing = false;
  clearInterval(playTimer);
}
function togglePlay() {
  const n = result.placed.length;
  if (!n) return;
  if (playing) { stopPlay(); updateSeqUI(); return; }
  playing = true;
  selected = null; viewer.setSelected(null); renderPick();
  if (seqVisible >= n) seqVisible = 0;
  viewer.setVisible(seqVisible);
  const step = Math.max(35, Math.min(220, 7000 / n));
  playTimer = window.setInterval(() => {
    seqVisible++;
    viewer.setVisible(seqVisible, true);
    if (seqVisible >= n) { stopPlay(); seqVisible = Infinity; }
    updateSeqUI();
  }, step);
  updateSeqUI();
}

// ——— eventos globales
function bind() {
  document.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const tg = el.closest<HTMLElement>('[data-tab],[data-edit],[data-qty],[data-vehicle],[data-cat],[data-example],[data-action],[data-view],[data-toggle-setting]');
    if (!tg || tg.closest('.sheet')) return;
    if (tg.dataset.tab) return setTab(tg.dataset.tab as Tab);
    if (tg.dataset.qty) {
      const l = plan.lines.find((x) => x.id === tg.dataset.qty)!;
      l.qty = Math.max(0, l.qty + Number(tg.dataset.d));
      tg.parentElement!.querySelector('span')!.textContent = String(l.qty);
      schedule(250);
      return;
    }
    if (tg.dataset.edit) return openLineEditor(tg.dataset.edit);
    if (tg.dataset.vehicle) {
      plan.vehicleId = tg.dataset.vehicle;
      recalc();
      toast(t('{v} seleccionado', { v: t(vehicleById(plan.vehicleId).short) }));
      return;
    }
    if (tg.dataset.cat) { vehCat = tg.dataset.cat; renderVehicle(); return; }
    if (tg.dataset.toggleSetting) { settings.mixedStacking = !settings.mixedStacking; recalc(); return; }
    if (tg.dataset.view) { viewer.setView(tg.dataset.view as ViewPreset); renderSim(); return; }
    if (tg.dataset.example) {
      const ex = EXAMPLES()[Number(tg.dataset.example)];
      plan.lines = ex.build();
      plan.vehicleId = ex.vehicleId;
      if (/^Plan \d+$/.test(plan.name) || plan.name === t('Plan sin nombre')) plan.name = ex.name;
      recalc();
      setTab('sim');
      toast(t('Plantilla cargada'));
      return;
    }
    switch (tg.dataset.action) {
      case 'add': return openLineEditor(null);
      case 'paste': return openPasteSheet();
      case 'plans': return openPlans();
      case 'go-vehicle': return setTab('vehicle');
      case 'color': colorMode = colorMode === 'line' ? 'stop' : colorMode === 'stop' ? 'weight' : 'line'; viewer.setScene({ vehicle: result.vehicle, placed: result.placed, colorMode }); renderSim(); return;
      case 'play': return togglePlay();
      case 'share': return share(summaryText());
      case 'copy': return copy(summaryText());
      case 'clear':
        if (confirmInline(tg)) { plan.lines = []; recalc(); toast(t('Carga vaciada')); }
        return;
    }
  });
  document.addEventListener('change', (e) => {
    const inp = e.target as HTMLInputElement;
    if (inp.id === 'regime-sel') { settings.regime = inp.value; settings.regimeManual = true; recalc(); renderVehicle(); return; }
    if (inp.dataset.setting) {
      const v = parseFloat(inp.value.replace(',', '.'));
      if (isFinite(v) && v >= 0) { (settings as any)[inp.dataset.setting] = v; recalc(); }
    }
  });
  const seq = $<HTMLInputElement>('#seq');
  seq.addEventListener('input', () => {
    stopPlay();
    const n = Number(seq.value);
    seqVisible = n >= result.placed.length ? Infinity : n;
    viewer.setVisible(seqVisible);
    updateSeqUI();
  });
  viewer.onPick = (s) => {
    selected = s === selected ? null : s;
    viewer.setSelected(selected);
    renderPick();
  };
  (window as any).__knBack = () => {
    if (sheetOpen) { closeSheet(); return true; }
    if (selected !== null) { selected = null; viewer.setSelected(null); renderPick(); return true; }
    if (tab !== 'sim') { setTab('sim'); return true; }
    return false;
  };
  // botón «atrás» de Android: la app nativa llama aquí; si no hay nada que cerrar, sale
  (window as any).__knBackFromNative = () => {
    if (!(window as any).__knBack()) (window as any).ReactNativeWebView?.postMessage(JSON.stringify({ type: 'exit' }));
  };
  (window as any).__knSetInsets = (top: number, bottom: number) => {
    document.documentElement.style.setProperty('--sat', top + 'px');
    document.documentElement.style.setProperty('--sab', bottom + 'px');
    viewer.resize();
  };
}

function confirmInline(btn: HTMLElement): boolean {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = '1';
  btn.innerHTML = `${I.trash(16)} ${t('Toca otra vez para confirmar')}`;
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.innerHTML = `${I.trash(16)} ${t('Vaciar carga')}`; } }, 2500);
  return false;
}

function setTab(tb: Tab) {
  tab = tb;
  document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${tb}`));
  if (tb === 'vehicle') renderVehicle();
  if (tb === 'report') renderReport();
  if (tb === 'sim') viewer.resize();
  renderTabs();
  $(`#tab-${tb}`).scrollTop = 0;
}

// ——— arranque
// ——— carga recibida por enlace (p. ej. «Ver en 3D» de KN Autopilot):
// ?nombre=Oss → Lliçà&vehiculo=semi-lona&n=16&unidad=eur&kg=4110&L=120&W=80&H=150&remontable=0
// o ?carga=16 europalets 120x80x150 4110 kg (texto libre, como «Pegar texto»)
function fromLink() {
  let q: URLSearchParams;
  try { q = new URLSearchParams(location.search); } catch { return; }
  const num = (k: string) => { const v = parseFloat(String(q.get(k) || '').replace(',', '.')); return isFinite(v) && v > 0 ? v : 0; };
  const stack = q.get('remontable') === '1';
  const lines: LoadLine[] = [];
  const n = Math.round(num('n'));
  if (n) {
    const key = UNITS.some((u) => u.key === q.get('unidad')) ? q.get('unidad')! : 'eur';
    const u = unitByKey(key), kg = num('kg');
    lines.push(newLine(key, {
      name: q.get('mercancia') || t(u.name), qty: n, L: num('L') || u.L, W: num('W') || u.W, H: num('H') || u.H,
      weight: kg ? Math.round((kg / n) * 10) / 10 : u.weight, stackable: stack, maxLayers: stack ? Math.max(2, u.maxLayers) : 1,
      maxTopLoad: stack ? u.maxTopLoad : 0,
    }, lines));
  } else if (q.get('carga')) {
    for (const it of parseText(q.get('carga')!).items) {
      const key = it.unit === 'pallet' || it.unit === 'box' ? (it.unit === 'box' ? 'box' : 'custom') : it.unit;
      const u = unitByKey(key);
      const over: Partial<LoadLine> = { name: it.name || t(u.name), qty: Math.max(1, Math.round(it.qty)), L: it.L, W: it.W, H: it.H || u.H,
        weight: it.weight, stackable: stack || it.stackable, maxLayers: stack || it.stackable ? Math.max(2, u.maxLayers) : u.maxLayers };
      if (it.unit === 'pallet') Object.assign(over, { shape: 'pallet', palletH: 14.4 });
      lines.push(newLine(key, over, lines));
    }
  }
  if (!lines.length) return;
  const veh = q.get('vehiculo') || '';
  const name = q.get('nombre') || t('Carga recibida');
  plan = { id: uid(), name, vehicleId: VEHICLES.some((v) => v.id === veh) ? veh : 'semi-lona', lines, updated: Date.now() };
  plans = [plan, ...plans.filter((p) => p.name !== name)];  // la misma carga abierta otra vez: no se duplica en Planes
  store(LS_PLANS, plans); store(LS_CUR, plan.id);
  try { history.replaceState(null, '', location.pathname); } catch { /* sin historial (archivo local) */ }
}

export function start() {
  const sat = (window as any).__knInsets;
  if (sat) {
    document.documentElement.style.setProperty('--sat', sat.top + 'px');
    document.documentElement.style.setProperty('--sab', sat.bottom + 'px');
  }
  document.body.innerHTML = `
  <div id="app">
    <header class="top">
      <div class="brand-mark"><img src="${knLogo}" alt="Kuehne+Nagel"></div>
      <div class="brand"><div class="brand-name"><b>KN</b> Space Simulator</div><div class="plan-name" id="plan-name"></div></div>
      <select class="lang-sel" id="lang-sel" aria-label="Idioma">${LANGS.map((l) => `<option value="${l.code}" ${l.code === getLang() ? 'selected' : ''}>${l.label}</option>`).join('')}</select>
      <button class="icon-btn" data-action="plans" aria-label="${t('Planes')}">${I.folder()}</button>
    </header>
    <main>
      <section class="tab active" id="tab-sim">
        <div class="sim-left">
          <button class="veh-bar" id="sim-vehicle" data-action="go-vehicle"></button>
          <div class="viewer">
            <canvas id="cv"></canvas>
            <div class="hint" id="sim-hint">${t('Añade carga para ver la simulación')}</div>
            <div class="ov ov-top">
              <div class="glass seg" id="views">
                <button data-view="3d">3D</button><button data-view="top">${t('Planta')}</button><button data-view="side">${t('Lateral')}</button><button data-view="rear">${t('Trasera')}</button>
              </div>
              <button class="glass chip-btn" id="color-mode" data-action="color"></button>
            </div>
            <div class="glass ov-ldm" id="ov-ldm"></div>
            <div class="glass pick-card" id="pick"></div>
            <div class="glass ov ov-bottom" id="seq-bar">
              <button class="play" id="play" data-action="play" aria-label="${t('Reproducir carga')}"></button>
              <input type="range" id="seq" min="0" max="0" step="1" value="0">
              <span class="seq-count" id="seq-count"></span>
            </div>
          </div>
        </div>
        <div class="sim-right">
          <div class="kpis" id="sim-kpis"></div>
          <div class="section-title">${t('Estado')}</div>
          <div id="sim-alerts"></div>
          <div id="sim-legend-wrap"><div class="section-title">${t('Leyenda')}</div><div class="legend" id="sim-legend"></div></div>
        </div>
      </section>
      <section class="tab" id="tab-cargo"></section>
      <section class="tab" id="tab-vehicle"></section>
      <section class="tab" id="tab-report"></section>
    </main>
    <button class="fab" id="fab" data-action="add">${I.plus()} ${t('Añadir carga')}</button>
    <nav class="tabs" id="tabs"></nav>
    <div id="sheet-root"></div>
    <div class="toast" id="toast"></div>
  </div>
  <div class="splash" id="splash"><div class="sm"><div class="brand-mark"><img src="${knLogo}" alt="Kuehne+Nagel"></div><b><span style="color:var(--primary2)">KN</span> Space Simulator</b><span>${t('Simulador de carga por carretera')}</span></div></div>`;

  settings = { ...DEFAULT_SETTINGS, ...(store<Settings>(LS_SET) ?? {}) };
  plans = store<Plan[]>(LS_PLANS) ?? [];
  const curId = store<string>(LS_CUR);
  plan = plans.find((p) => p.id === curId) ?? plans[0];
  if (!plan) {
    const ex = EXAMPLES()[1];
    plan = { id: uid(), name: ex.name, vehicleId: ex.vehicleId, lines: [], updated: Date.now() };
    plan.lines = ex.build();
    plans = [plan];
  }
  fromLink();
  document.documentElement.lang = getLang();
  viewer = new Viewer($<HTMLCanvasElement>('#cv'));
  bind();
  $<HTMLSelectElement>('#lang-sel').addEventListener('change', (e) => {
    const nl = (e.target as HTMLSelectElement).value as Lang;
    setLang(nl);
    // si el usuario no ha elegido país a mano, la normativa sigue al idioma
    if (!settings.regimeManual) { settings.regime = defaultRegimeFor(nl); store(LS_SET, settings); }
    location.reload();
  });
  recalc();
  setTimeout(() => $('#splash').classList.add('hide'), 450);
  setTimeout(() => $('#splash')?.remove(), 1000);
}

// acceso para pruebas automáticas
(window as any).__kn = { get result() { return result; }, get analysis() { return analysis; }, get viewer() { return viewer; } };

// Dessine chaque carte deux fois (clair / sombre) dans profile/cards/, puis écrit README.md et profile/preview.html.
// Tout est fait de carrés. Animations en CSS (keyframes) dans chaque SVG : pas de JavaScript, pas de fichier externe.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import * as si from 'simple-icons';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(dir);
const config = JSON.parse(await readFile(path.join(dir, 'config.json'), 'utf8'));
const dataFile = path.join(dir, 'data', 'github.json');
const real = existsSync(dataFile);
const data = real ? JSON.parse(await readFile(dataFile, 'utf8')) : sampleData();

// ---------- Couleurs (encre, papier, jaune Enkode, cyan, magenta) ----------
const THEMES = {
  light: {
    card: '#F4F1E8', border: '#E0D9C5', text: '#0D0C0A', dim: '#6B6559',
    sq: ['#E6E0CD', '#FFEFA0', '#FFDD3C', '#D9B400', '#0D0C0A'],
    lang: ['#0D0C0A', '#00B7EB', '#E6007E', '#FFD500', '#A39D8F', '#CFC8B5'],
    sweep: '#FFFFFF',
  },
  dark: {
    card: '#0D0C0A', border: '#2B2922', text: '#F4F1E8', dim: '#A39D8F',
    sq: ['#1D1C18', '#4D4200', '#8C7700', '#E0BC00', '#FFD500'],
    lang: ['#FFD500', '#00B7EB', '#E6007E', '#F4F1E8', '#A39D8F', '#5C584E'],
    sweep: '#FFFFFF',
  },
};
const FONT = `'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace`;
const CW = 0.6; // largeur d'un caractère monospace, en em

// ---------- Utilitaires ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (n) => Math.round(n * 100) / 100;
const d = (s) => `style="animation-delay:${r2(s)}s"`;
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function wrap(text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    if ((line + ' ' + word).trim().length > max) { lines.push(line); line = word; } else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

function svg(w, h, t, body, { dur = 12, sample = false, title = '' } = {}) {
  const css = `
text{font-family:${FONT}}
.p,.f,.dr,.fl,.ln,.sw{animation-duration:${dur}s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:cubic-bezier(.2,.7,.3,1)}
.p{animation-name:pop;transform-box:fill-box;transform-origin:center}
.f{animation-name:fade}
.dr{animation-name:drop;transform-box:fill-box}
.fl{animation-name:flip;transform-box:fill-box;transform-origin:center}
.ln{animation-name:line;animation-timing-function:linear}
.sw{animation-name:sweep;animation-timing-function:ease-in-out}
@keyframes pop{0%{opacity:0;transform:scale(.2)}5%{opacity:1;transform:scale(1)}86%{opacity:1;transform:scale(1)}93%,100%{opacity:0;transform:scale(.2)}}
@keyframes fade{0%{opacity:0}6%{opacity:1}86%{opacity:1}93%,100%{opacity:0}}
@keyframes drop{0%{opacity:0;transform:translateY(-70px)}6%{opacity:1;transform:translateY(0)}86%{opacity:1;transform:translateY(0)}93%,100%{opacity:0;transform:translateY(0)}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}6%{opacity:1;transform:scaleX(1)}86%{opacity:1;transform:scaleX(1)}93%,100%{opacity:0;transform:scaleX(0)}}
@keyframes line{0%{stroke-dashoffset:var(--l)}22%{stroke-dashoffset:0;opacity:1}86%{stroke-dashoffset:0;opacity:1}93%,100%{stroke-dashoffset:0;opacity:0}}
@keyframes sweep{0%,30%{transform:translateX(-260px);opacity:0}33%{opacity:.55}45%{transform:translateX(900px);opacity:0}100%{transform:translateX(900px);opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.sw{opacity:0}}`;
  const label = sample
    ? `<text x="${w - 24}" y="28" font-size="12" fill="${t.dim}" text-anchor="end">Données d'exemple</text>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"${title ? ` aria-label="${esc(title)}"` : ''}>
${title ? `<title>${esc(title)}</title>` : ''}<style>${css}</style>
<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="14" fill="${t.card}" stroke="${t.border}" stroke-width="2"/>
${body}
${label}
</svg>
`;
}
const sq = (x, y, s, fill, cls = 'p', delay = 0, rx = 2) =>
  `<rect class="${cls}" x="${r2(x)}" y="${r2(y)}" width="${s}" height="${s}" rx="${rx}" fill="${fill}" ${d(delay)}/>`;

// ---------- Police 5x7 ----------
const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

// ---------- Icônes ----------
const LINE_ICONS = {
  pen: '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/>',
  layers: '<path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
};
function icon(name, x, y, size, color) {
  const s = size / 24;
  if (si[name]) return `<g transform="translate(${x} ${y}) scale(${r2(s)})"><path d="${si[name].path}" fill="${color}"/></g>`;
  const body = LINE_ICONS[name] ?? LINE_ICONS.grid;
  return `<g transform="translate(${x} ${y}) scale(${r2(s)})" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
}

// ---------- Données d'exemple ----------
function sampleData() {
  const rand = rng(42);
  const calendar = [];
  const end = new Date();
  for (let i = 370; i >= 0; i--) {
    const day = new Date(end); day.setUTCDate(end.getUTCDate() - i);
    const r = rand();
    calendar.push({ date: day.toISOString().slice(0, 10), count: r < 0.35 ? 0 : Math.floor(r * r * 14) });
  }
  return {
    sample: true, commits: 640, pullRequests: 18, issues: 9, stars: 12, repos: 17, private: 0,
    languages: { TypeScript: { size: 70 }, JavaScript: { size: 10 }, Python: { size: 8 }, Java: { size: 7 }, 'C++': { size: 5 } },
    calendar, totalContributions: calendar.reduce((n, c) => n + c.count, 0),
  };
}
const isSample = !real;

// ---------- Cartes ----------
async function logoLevels() {
  const { data: px } = await sharp(path.join(dir, 'logo.svg'), { density: 300 }).resize(40, 40).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = [];
  for (let i = 0; i < 1600; i++) {
    const [r, g, b, a] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2], px[i * 4 + 3]];
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (a < 110) out.push('empty');
    else if (lum < 0.35) out.push('glyph');
    else if (b > 150) out.push('white');
    else out.push('bg');
  }
  return out;
}
const LOGO_MAP = { light: { empty: 0, bg: 2, glyph: 4, white: 0 }, dark: { empty: 0, bg: 1, glyph: 4, white: 2 } };

function header(t, mode, logo) {
  const W = 1280, H = 420;
  let body = '';
  // Logo Enkode redessiné en 40x40 carrés
  const ox = 48, oy = 50, p = 8;
  logo.forEach((kind, i) => {
    const x = i % 40, y = Math.floor(i / 40);
    body += sq(ox + x * p, oy + y * p, 7, t.sq[LOGO_MAP[mode][kind]], 'p', ((x + y) / 78) * 1.4, 1.5);
  });
  // Nom en police 5x7 sur une grille de contributions
  const name = config.headerName.toUpperCase().slice(0, 8);
  const cols = 47, rows = 11, gx = 430, gy = 46, gp = 17, gs = 14;
  const nameCols = name.length * 6 - 1;
  const c0 = Math.floor((cols - nameCols) / 2), r0 = 2;
  const on = new Set();
  [...name].forEach((ch, k) => (GLYPHS[ch] ?? GLYPHS[' ']).forEach((row, ry) => [...row].forEach((bit, rx) => { if (bit === '1') on.add(`${c0 + k * 6 + rx},${r0 + ry}`); })));
  const rand = rng(7);
  let bg = '', lit = '', clip = '';
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const x = gx + c * gp, y = gy + r * gp;
    const lv = rand() < 0.72 ? 0 : 1;
    bg += sq(x, y, gs, t.sq[lv], 'p', rand() * 0.9);
    if (on.has(`${c},${r}`)) {
      lit += sq(x, y, gs, t.sq[4], 'p', 1.3 + (c - c0) * 0.035);
      clip += `<rect x="${x}" y="${y}" width="${gs}" height="${gs}" rx="2"/>`;
    }
  }
  body += bg + lit;
  body += `<defs><clipPath id="nm">${clip}</clipPath><linearGradient id="sw" x1="0" x2="1"><stop offset="0" stop-color="${t.sweep}" stop-opacity="0"/><stop offset=".5" stop-color="${t.sweep}" stop-opacity=".9"/><stop offset="1" stop-color="${t.sweep}" stop-opacity="0"/></linearGradient></defs>`;
  body += `<g clip-path="url(#nm)"><rect class="sw" x="${gx}" y="${gy}" width="220" height="${rows * gp}" fill="url(#sw)" opacity="0" style="animation-delay:0s"/></g>`;
  const ty = gy + rows * gp + 52;
  body += `<text class="f" x="${gx}" y="${ty}" font-size="21" font-weight="700" fill="${t.text}" ${d(2.2)}>${esc(config.role)}</text>`;
  body += `<text class="f" x="${gx}" y="${ty + 40}" font-size="20" fill="${t.dim}" ${d(2.4)}>${esc(config.company)}</text>`;
  body += `${sq(gx, ty + 66, 12, t.sq[3], 'p', 2.5)}<text class="f" x="${gx + 22}" y="${ty + 77}" font-size="18" fill="${t.dim}" ${d(2.6)}>${esc(config.location)}</text>`;
  return svg(W, H, t, body, { dur: 13, title: `${config.headerName} · ${config.role}` });
}

function about(t) {
  const W = 1280, lh = 54, top = 92;
  const items = config.about;
  const H = top + items.length * lh + 20;
  let body = `<text class="f" x="48" y="54" font-size="18" fill="${t.dim}" ${d(0)}>$ git log --graph --oneline</text>`;
  const x = 66, y0 = top, y1 = top + (items.length - 1) * lh, L = y1 - y0;
  body += `<line class="ln" x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="${t.sq[3]}" stroke-width="4" stroke-dasharray="${L}" style="--l:${L};animation-delay:.3s"/>`;
  items.forEach((it, i) => {
    const y = top + i * lh, dl = 0.4 + i * 0.45;
    const hash = createHash('sha1').update(it.message).digest('hex').slice(0, 7);
    body += sq(x - 9, y - 9, 18, t.sq[4], 'p', dl, 3);
    const head = i === 0 ? `<tspan fill="${t.sq[3]}" font-weight="700">(HEAD -&gt; main)</tspan>` : '';
    body += `<text class="f" x="${x + 34}" y="${y + 7}" font-size="20" fill="${t.text}" ${d(dl + 0.1)}><tspan fill="${t.dim}">${hash}</tspan>${head ? head.replace('<tspan', `<tspan x="${x + 34 + 100}"`) : ''}<tspan x="${x + 34 + 100 + (head ? 14 * 12 : 0)}">${esc(it.message)}</tspan></text>`;
    body += `<text class="f" x="${W - 48}" y="${y + 7}" font-size="17" fill="${t.dim}" text-anchor="end" ${d(dl + 0.2)}>${esc(it.date)}</text>`;
  });
  return svg(W, H, t, body, { dur: 12, title: 'À propos : ' + items.map((i) => i.message).join(' / ') });
}

function stack(t) {
  const W = 1280, per = 8, pitch = 148, tile = 134, top = 76;
  const rows = Math.ceil(config.stack.length / per);
  const H = top + rows * pitch + 22;
  let body = `<text class="f" x="48" y="50" font-size="18" fill="${t.dim}" ${d(0)}>$ cat stack.txt</text>`;
  config.stack.forEach((s, i) => {
    const x = 48 + (i % per) * pitch, y = top + Math.floor(i / per) * pitch, dl = 0.2 + i * 0.12;
    body += `<g class="fl" ${d(dl)}><rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="10" fill="${t.sq[0]}"/>`;
    body += icon(s.icon, x + tile / 2 - 22, y + 26, 44, t.text);
    body += `<text x="${x + tile / 2}" y="${y + 104}" font-size="15" fill="${t.text}" text-anchor="middle">${esc(s.name)}</text></g>`;
  });
  return svg(W, H, t, body, { dur: 12, title: 'Outils : ' + config.stack.map((s) => s.name).join(', ') });
}

function stats(t) {
  const W = 630, H = 360;
  const items = [
    ['commits', data.commits], ['PR', data.pullRequests], ['issues', data.issues], ['étoiles', data.stars], ['dépôts', data.repos],
  ];
  const max = Math.max(...items.map((i) => i[1]), 1);
  let body = `<text class="f" x="32" y="48" font-size="18" fill="${t.dim}" ${d(0)}>Activité · 12 derniers mois</text>`;
  const base = 290, bs = 24, gap = 4, slot = 114;
  items.forEach(([label, v], k) => {
    const levels = Math.max(1, Math.round((Math.log10(v + 1) / Math.log10(max + 1)) * 6));
    const cx = 32 + k * slot + slot / 2 - 8;
    for (let lv = 0; lv < levels; lv++) for (let c = 0; c < 2; c++) {
      const x = cx - bs - gap / 2 + c * (bs + gap), y = base - (lv + 1) * (bs + gap);
      body += sq(x, y, bs, t.sq[Math.min(4, 1 + Math.floor((lv / 6) * 4))], 'dr', 0.2 + k * 0.25 + lv * 0.12 + c * 0.05, 3);
    }
    const ty = base - levels * (bs + gap) - 14;
    body += `<text class="f" x="${cx}" y="${ty}" font-size="22" font-weight="700" fill="${t.text}" text-anchor="middle" ${d(0.4 + k * 0.25 + levels * 0.12)}>${v}</text>`;
    body += `<text class="f" x="${cx}" y="${base + 30}" font-size="15" fill="${t.dim}" text-anchor="middle" ${d(0.2 + k * 0.25)}>${label}</text>`;
  });
  return svg(W, H, t, body, { dur: 12, sample: isSample, title: 'Statistiques : ' + items.map(([l, v]) => `${v} ${l}`).join(', ') });
}

function languages(t) {
  const W = 630, H = 360;
  const entries = Object.entries(data.languages).map(([name, v]) => [name, v.size]).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((n, e) => n + e[1], 0) || 1;
  let top = entries.slice(0, 5);
  const rest = entries.slice(5).reduce((n, e) => n + e[1], 0);
  if (rest > 0) top.push(['Autres', rest]);
  // Arrondi au plus fort reste pour tomber sur 100 carrés
  const raw = top.map(([n, s]) => [n, (s / total) * 100]);
  const pct = raw.map(([n, v]) => [n, Math.floor(v), v - Math.floor(v)]);
  let missing = 100 - pct.reduce((n, p) => n + p[1], 0);
  [...pct].sort((a, b) => b[2] - a[2]).forEach((p) => { if (missing > 0) { p[1]++; missing--; } });
  const final = pct.filter((p) => p[1] > 0);
  let body = `<text class="f" x="32" y="48" font-size="18" fill="${t.dim}" ${d(0)}>Langages</text>`;
  const gx = 32, gy = 74, p = 25, s = 22;
  let i = 0;
  final.forEach(([, n], li) => { for (let k = 0; k < n; k++, i++) body += sq(gx + (i % 10) * p, gy + Math.floor(i / 10) * p, s, t.lang[li % t.lang.length], 'p', 0.2 + i * 0.022, 3); });
  final.forEach(([name, n], li) => {
    const y = 96 + li * 38, dl = 0.3 + li * 0.2;
    body += sq(320, y - 15, 18, t.lang[li % t.lang.length], 'p', dl, 3);
    body += `<text class="f" x="350" y="${y}" font-size="18" fill="${t.text}" ${d(dl)}>${esc(name)}</text>`;
    body += `<text class="f" x="${W - 32}" y="${y}" font-size="18" fill="${t.dim}" text-anchor="end" ${d(dl)}>${n} %</text>`;
  });
  return svg(W, H, t, body, { dur: 12, sample: isSample, title: 'Langages : ' + final.map(([n, v]) => `${n} ${v} %`).join(', ') });
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const fmt = (iso) => { const [y, m, dd] = iso.split('-').map(Number); return `${dd} ${MONTHS[m - 1]} ${y}`; };

function streak(t) {
  const W = 1280, H = 290;
  const days = data.calendar.slice(-371);
  // Séries
  let longest = { len: 0, start: null, end: null }, run = 0, runStart = 0;
  days.forEach((dd, i) => {
    if (dd.count > 0) { if (run === 0) runStart = i; run++; if (run > longest.len) longest = { len: run, start: runStart, end: i }; } else run = 0;
  });
  let cur = 0, ci = days.length - 1;
  if (days[ci] && days[ci].count === 0) ci--; // aujourd'hui pas encore commencé
  let curStart = ci;
  for (; ci >= 0 && days[ci].count > 0; ci--) { cur++; curStart = ci; }
  // Niveaux par quartiles des jours actifs
  const counts = days.map((x) => x.count).filter((c) => c > 0).sort((a, b) => a - b);
  const q = (f) => counts[Math.floor(f * (counts.length - 1))] ?? 1;
  const lvl = (c) => (c === 0 ? 0 : c <= q(0.25) ? 1 : c <= q(0.5) ? 2 : c <= q(0.75) ? 3 : 4);
  const firstDow = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const gx = 40, gy = 74, p = 15, s = 12;
  let body = `<text class="f" x="40" y="44" font-size="18" fill="${t.dim}" ${d(0)}>Contributions · 12 derniers mois</text>`;
  let lastMonth = -1;
  const inLongest = new Set();
  if (longest.len) for (let i = longest.start; i <= longest.end; i++) inLongest.add(i);
  const step = longest.len ? Math.min(0.08, 2.2 / longest.len) : 0;
  let over = '';
  days.forEach((dd, i) => {
    const pos = i + firstDow, col = Math.floor(pos / 7), row = pos % 7;
    const x = gx + col * p, y = gy + row * p;
    const m = Number(dd.date.slice(5, 7)) - 1;
    if (row === 0 && m !== lastMonth && col < 52) { body += `<text class="f" x="${x}" y="${gy - 10}" font-size="12" fill="${t.dim}" ${d(0.1)}>${MONTHS[m]}</text>`; lastMonth = m; }
    const L = lvl(dd.count);
    body += sq(x, y, s, t.sq[inLongest.has(i) ? Math.min(L, 2) || 1 : L], 'p', col * 0.018, 2);
    if (inLongest.has(i)) over += sq(x, y, s, t.sq[4], 'p', 1.4 + (i - longest.start) * step, 2);
  });
  body += over;
  const px = 880;
  const block = (y, big, label, sub, dl) =>
    `<text class="f" x="${px}" y="${y}" font-size="30" font-weight="700" fill="${t.text}" ${d(dl)}>${big}</text>` +
    `<text class="f" x="${px}" y="${y + 24}" font-size="15" fill="${t.dim}" ${d(dl)}>${esc(label)}${sub ? ' · ' + esc(sub) : ''}</text>`;
  body += block(96, data.totalContributions, 'contributions sur un an', '', 0.6);
  body += block(166, `${cur} j`, 'série en cours', cur ? `depuis le ${fmt(days[curStart].date)}` : '', 0.9);
  body += block(236, `${longest.len} j`, 'plus longue série', longest.len ? `${fmt(days[longest.start].date)} → ${fmt(days[longest.end].date)}` : '', 1.2);
  return svg(W, H, t, body, { dur: 13, sample: isSample, title: `${data.totalContributions} contributions sur un an, plus longue série ${longest.len} jours` });
}

function projectsHeading(t) {
  const W = 1280, H = 96;
  let body = `<text class="f" x="48" y="58" font-size="28" font-weight="700" fill="${t.text}" ${d(0)}>${esc(config.projectsTitle)}</text>`;
  for (let i = 0; i < 24; i++) body += sq(W - 48 - (24 - i) * 18, 40, 14, t.sq[1 + (i % 4)], 'p', 0.1 + i * 0.04);
  return svg(W, H, t, body, { dur: 12, title: config.projectsTitle });
}

function project(t, pr, idx) {
  const W = 630, H = 200;
  let body = `<text class="f" x="32" y="52" font-size="24" font-weight="700" fill="${t.text}" ${d(0.1)}>${esc(pr.name)}</text>`;
  body += `<text class="f" x="${W - 32}" y="52" font-size="22" fill="${t.dim}" text-anchor="end" ${d(0.1)}>↗</text>`;
  wrap(pr.description, 54).slice(0, 3).forEach((line, i) => {
    body += `<text class="f" x="32" y="${88 + i * 24}" font-size="16" fill="${t.dim}" ${d(0.3 + i * 0.1)}>${esc(line)}</text>`;
  });
  const by = 168;
  body += sq(32, by - 13, 14, t.lang[idx % 3], 'p', 0.6, 3);
  body += `<text class="f" x="54" y="${by}" font-size="15" fill="${t.text}" ${d(0.6)}>${esc(pr.language)}</text>`;
  let x = 54 + pr.language.length * 15 * CW + 24;
  pr.tags.forEach((tag, i) => {
    const w = tag.length * 14 * CW + 20;
    body += `<g class="f" ${d(0.7 + i * 0.1)}><rect x="${r2(x)}" y="${by - 18}" width="${r2(w)}" height="26" rx="6" fill="${t.sq[0]}"/><text x="${r2(x + 10)}" y="${by}" font-size="14" fill="${t.text}">${esc(tag)}</text></g>`;
    x += w + 8;
  });
  return svg(W, H, t, body, { dur: 12, title: `${pr.name} : ${pr.description}` });
}

function linkButton(t, l) {
  const W = 300, H = 88;
  let body = `<g class="fl" ${d(0.1)}>${icon(l.icon, 34, 30, 28, t.text)}</g>`;
  body += `<text class="f" x="80" y="52" font-size="19" fill="${t.text}" ${d(0.3)}>${esc(l.label)}</text>`;
  body += `<text class="f" x="${W - 28}" y="52" font-size="18" fill="${t.dim}" text-anchor="end" ${d(0.4)}>↗</text>`;
  return svg(W, H, t, body, { dur: 12, title: l.label });
}

function footer(t) {
  const W = 1280, H = 160, n = 50;
  let body = `<text class="f" x="48" y="54" font-size="19" fill="${t.text}" ${d(0)}><tspan fill="${t.dim}">$</tspan> git push origin main</text>`;
  for (let i = 0; i < n; i++) body += sq(48 + i * 23.7, 76, 19, t.sq[1 + Math.floor((i / n) * 4)], 'p', 0.6 + i * 0.04, 3);
  body += `<text class="f" x="48" y="134" font-size="17" fill="${t.dim}" ${d(0.6 + n * 0.04 + 0.2)}>Everything up-to-date</text>`;
  return svg(W, H, t, body, { dur: 12, title: 'git push origin main : Everything up-to-date' });
}

// ---------- Rendu ----------
const cardsDir = path.join(dir, 'cards');
await rm(cardsDir, { recursive: true, force: true });
await mkdir(cardsDir, { recursive: true });
const logo = await logoLevels();
const cards = [];
const put = async (name, fn) => {
  for (const mode of ['light', 'dark']) await writeFile(path.join(cardsDir, `${name}-${mode}.svg`), fn(THEMES[mode], mode));
  cards.push(name);
};
await put('header', (t, m) => header(t, m, logo));
await put('about', about);
await put('stack', stack);
await put('stats', stats);
await put('languages', languages);
await put('streak', streak);
await put('projects', projectsHeading);
for (const [i, pr] of config.projects.entries()) await put(`project-${i + 1}`, (t) => project(t, pr, i));
for (const [i, l] of config.links.entries()) await put(`link-${i + 1}`, (t) => linkButton(t, l));
await put('footer', footer);

// ---------- README ----------
function pic(name, alt, width, src = (m) => `profile/cards/${name}-${m}.svg`) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="${src('dark')}"><source media="(prefers-color-scheme: light)" srcset="${src('light')}"><img alt="${esc(alt)}" src="${src('light')}" width="${width}"></picture>`;
}
const link = (url, inner) => `<a href="${esc(url)}">${inner}</a>`;
function page(src) {
  const P = (n, alt, w) => pic(n, alt, w, src ? (m) => src(n, m) : undefined);
  const lines = [];
  lines.push(`<p align="center">${link('https://enkode.fr', P('header', `${config.headerName}, ${config.role}`, '100%'))}</p>`);
  lines.push(`<p align="center">${P('about', 'À propos : ' + config.about.map((a) => a.message).join(' / '), '100%')}</p>`);
  lines.push(`<p align="center">${P('stack', 'Outils : ' + config.stack.map((s) => s.name).join(', '), '100%')}</p>`);
  if (config.showActivity !== false) {
    lines.push(`<p align="center">${P('stats', 'Statistiques GitHub', '49%')} ${P('languages', 'Langages les plus utilisés', '49%')}</p>`);
    lines.push(`<p align="center">${P('streak', 'Contributions sur un an et séries', '100%')}</p>`);
  } else if (config.showLanguages !== false) {
    lines.push(`<p align="center">${P('languages', 'Langages les plus utilisés', '49%')}</p>`);
  }
  lines.push(`<p align="center">${P('projects', config.projectsTitle, '100%')}</p>`);
  for (let i = 0; i < config.projects.length; i += 2) {
    const pair = config.projects.slice(i, i + 2).map((pr, k) => link(pr.link, P(`project-${i + k + 1}`, `${pr.name} : ${pr.description}`, '49%')));
    lines.push(`<p align="center">${pair.join(' ')}</p>`);
  }
  lines.push(`<p align="center">${config.links.map((l, i) => link(l.url, P(`link-${i + 1}`, l.label, '23%'))).join(' ')}</p>`);
  lines.push(`<p align="center">${P('footer', 'git push origin main : Everything up-to-date', '100%')}</p>`);
  return lines;
}
const readme = [
  `<!-- Généré par profile/render.mjs : modifier profile/config.json puis relancer. -->`,
  ...page(),
  '',
  `<p align="center">Je développe des logiciels sur mesure pour l'imprimerie, l'enseigne et les arts graphiques : boutiques web-to-print, ERP de production, panneaux et scripts Adobe, automatisations d'atelier. Retrouvez mon travail sur <a href="https://enkode.fr">enkode.fr</a> ou écrivez-moi à <a href="mailto:contact@enkode.fr">contact@enkode.fr</a>.</p>`,
  '',
].join('\n\n');
await writeFile(path.join(root, 'README.md'), readme);

// ---------- Aperçu local (clair et sombre, largeur d'un README GitHub) ----------
const col = (mode, bg) => `<div style="background:${bg};padding:24px;border-radius:8px"><div style="width:830px">${page((n) => `cards/${n}-${mode}.svg`)
  .map((l) => l.replace(/<source[^>]*>/g, '').replace(/src="cards\/([a-z0-9-]+)-light\.svg"/g, `src="cards/$1-${mode}.svg"`))
  .join('\n')}</div></div>`;
const preview = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Aperçu profil</title>
<style>body{margin:0;padding:24px;display:flex;gap:24px;align-items:flex-start;background:#888;font-family:sans-serif}p{margin:0 0 8px}img{vertical-align:top}</style>
${col('light', '#ffffff')}
${col('dark', '#0d1117')}
</html>`;
await writeFile(path.join(dir, 'preview.html'), preview);
console.log(`${cards.length} cartes x 2 thèmes${isSample ? ' (données d\'exemple)' : ''}, README.md et profile/preview.html écrits.`);

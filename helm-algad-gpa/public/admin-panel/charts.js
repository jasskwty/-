// رسوم بسيطة بـ SVG، مشتركة بين لوحة الشباب ولوحة المالك
export const NS = 'http://www.w3.org/2000/svg';
export const PALETTE = ['#35185f', '#ef8b6c', '#4f9fd9', '#4caa52', '#b8447e', '#e0a03a', '#7a5bc4'];

export function el(tag, attrs = {}, text) {
  const e = tag.startsWith('svg:') ? document.createElementNS(NS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
export const nf = new Intl.NumberFormat('en-US');
export const empty = (box) => box.replaceChildren(el('p', { class: 'empty' }, 'ما فيه بيانات للحين'));

// أعمدة أفقية
export function hbars(box, rows, { value = (r) => r.n, label = (r) => r.label, max, suffix = '', color = (r, i) => PALETTE[i % PALETTE.length], note, pctOf } = {}) {
  if (!rows.length || rows.every((r) => !value(r))) return empty(box);
  const m = max ?? Math.max(...rows.map(value), 1);
  const total = rows.reduce((a, r) => a + value(r), 0);
  const list = el('div', { class: 'hbars' });
  rows.forEach((r, i) => {
    const row = el('div', { class: 'hbar' });
    row.append(el('span', { class: 'hl' }, label(r)));
    const track = el('div', { class: 'ht' });
    const fill = el('div', { class: 'hf' });
    fill.style.width = `${(value(r) / m) * 100}%`;
    fill.style.background = color(r, i);
    track.append(fill);
    row.append(track);
    const base = pctOf ?? total;
    const pct = suffix ? '' : base ? ` (${((value(r) / base) * 100).toFixed(0)}%)` : '';
    row.append(el('span', { class: 'hv' }, `${nf.format(value(r))}${suffix}${pct}`));
    if (note) row.title = note(r);
    list.append(row);
  });
  box.replaceChildren(list);
}

// دونات
export function donut(box, rows, unit = 'طالب') {
  const total = rows.reduce((a, r) => a + r.n, 0);
  if (!total) return empty(box);
  const wrap = el('div', { class: 'donut' });
  const svg = el('svg:svg', { viewBox: '0 0 120 120', role: 'img', 'aria-label': rows.map((r) => `${r.label}: ${r.n}`).join('، ') });
  const R = 46, Cc = 2 * Math.PI * R;
  let off = 0;
  rows.forEach((r, i) => {
    const len = (r.n / total) * Cc;
    svg.append(el('svg:circle', {
      cx: 60, cy: 60, r: R, fill: 'none', stroke: PALETTE[i % PALETTE.length], 'stroke-width': 20,
      'stroke-dasharray': `${len} ${Cc - len}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 60 60)',
    }));
    off += len;
  });
  svg.append(el('svg:text', { x: 60, y: 58, 'text-anchor': 'middle', class: 'dt' }, nf.format(total)));
  svg.append(el('svg:text', { x: 60, y: 74, 'text-anchor': 'middle', class: 'ds' }, unit));
  const legend = el('ul', { class: 'legend' });
  rows.forEach((r, i) => {
    const li = el('li');
    const dot = el('i');
    dot.style.background = PALETTE[i % PALETTE.length];
    li.append(dot, el('span', {}, r.label), el('b', {}, `${((r.n / total) * 100).toFixed(1)}% · ${nf.format(r.n)}`));
    legend.append(li);
  });
  wrap.append(svg, legend);
  box.replaceChildren(wrap);
}

// أعمدة عمودية (الساعات/الأيام)
export function columns(box, values, labels, { highlight = true } = {}) {
  const max = Math.max(...values, 0);
  if (!max) return empty(box);
  const W = 1000, H = 170, pad = 26;
  const bw = Math.min((W - 10) / values.length, 90);
  const svg = el('svg:svg', { viewBox: `0 0 ${Math.max(bw * values.length + 10, 300)} ${H + pad}`, class: 'cols', role: 'img' });
  const top = values.indexOf(max);
  values.forEach((v, i) => {
    const h = (v / max) * (H - 20);
    const x = 5 + i * bw;
    const rect = el('svg:rect', {
      x: x + 3, y: H - h, width: Math.max(bw - 6, 2), height: h, rx: 5,
      fill: highlight && i === top ? '#ef8b6c' : '#4b2a86',
    });
    rect.append(el('svg:title', {}, `${labels[i]}: ${v}`));
    svg.append(rect);
    if (v && (values.length <= 14 || i === top)) svg.append(el('svg:text', { x: x + bw / 2, y: H - h - 5, 'text-anchor': 'middle', class: 'cv' }, v));
    if (values.length <= 14 || i % 3 === 0) svg.append(el('svg:text', { x: x + bw / 2, y: H + 18, 'text-anchor': 'middle', class: 'cl' }, labels[i]));
  });
  const wrap = el('div');
  wrap.append(svg);
  if (highlight) wrap.append(el('p', { class: 'peak' }, `الذروة: ${labels[top]} (${max})`));
  box.replaceChildren(wrap);
}


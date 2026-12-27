// نقشة الدرجات: كل مادة خيط. وزنها سماكته ودرجتها لونه واتساعه. الرسم canvas عادي عشان يمشي على التلفونات الضعيفة.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;
const WAVES = 9, LAYERS = 6;

const fmt = (n) => String(Math.round(n * 100) / 100);
const pct = (n) => `\u2066${fmt(n)}%\u2069`;
const mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));
const rgb = (c) => `rgb(${c.join(',')})`;
const threadColor = (v) => v >= 97 ? [255, 208, 170] : v >= 90 ? [246, 150, 120] : v >= 80 ? [205, 160, 255] : v >= 50 ? [140, 100, 220] : [225, 85, 95];

export function createWeave({ subjects, scoreOf, compute, canSlide = () => true }) {
  const list = document.querySelector('#subjectList');
  const root = document.createElement('div');
  root.className = 'weave';
  root.innerHTML = `
    <div class="weave-art">
      <canvas aria-hidden="true"></canvas>
      <div class="weave-center"><strong></strong><span></span></div>
    </div>
    <div class="weave-panel">
      <div class="weave-row">
        <div class="weave-name"><b></b><small></small></div>
        <output></output>
      </div>
      <input type="range" min="0" max="100" step="0.5" dir="rtl">
      <p class="weave-hint" hidden>بالوضع التفصيلي اكتب الأعمال والقصير والنهائي تحت</p>
      <p class="weave-trial" aria-live="polite" hidden></p>
      <div class="weave-actions">
        <button type="button" data-act="trial" aria-pressed="false">شنو لو؟</button>
        <button type="button" data-act="prev">السابقة</button>
        <button type="button" data-act="next">التالية</button>
      </div>
    </div>`;
  list.before(root);
  const $ = (s) => root.querySelector(s);
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  const percentEl = $('.weave-center strong'), countEl = $('.weave-center span');
  const nameEl = $('.weave-name b'), gainEl = $('.weave-name small'), out = $('output');
  const range = $('input'), hint = $('.weave-hint'), trialEl = $('.weave-trial'), trialBtn = $('[data-act="trial"]');

  let subs = [], sig = '', active = null;
  let drag = null;   // درجة المادة أثناء السحب، قبل ما تنحفظ
  let trial = null;  // درجات «شنو لو؟»: ما تنحفظ ولا تنرسل
  const threads = new Map();
  let shake = 0, tiltX = 0.42, tiltY = -0.3, goalX = 0.42, goalY = -0.3;
  let raf = 0, last = 0, size = 0, dpr = 1;
  let slow = 0, lite = false; // تلفون بطيء: رسم أخف وقت الحركة بس

  const realScores = () => Object.fromEntries(subs.map((s) => [s.key, scoreOf(s.key)]).filter(([, v]) => v != null));
  const shownScores = () => ({ ...realScores(), ...(trial || {}), ...(drag != null ? { [active]: drag } : {}) });

  function refresh() {
    subs = subjects();
    const next = subs.map((s) => s.key + s.weight).join();
    if (next !== sig) {
      sig = next;
      threads.clear();
      trial = null; drag = null;
      if (!subs.some((s) => s.key === active)) active = (subs.find((s) => scoreOf(s.key) == null) || subs[0]).key;
      addWeights();
    } else if (!list.querySelector('.pips')) addWeights();
    render();
  }

  // وزن كل مادة جنب اسمها، إذا الأوزان تختلف
  function addWeights() {
    const max = Math.max(...subs.map((s) => s.weight));
    if (subs.every((s) => s.weight === max)) return;
    for (const li of list.children) {
      const s = subs.find((x) => x.key === li.dataset.key);
      if (!s || li.querySelector('.pips')) continue;
      const pips = document.createElement('span');
      pips.className = 'pips';
      pips.setAttribute('role', 'img');
      pips.setAttribute('aria-label', `وزنها ${s.weight} من ${max}`);
      const on = Math.max(1, Math.round((s.weight / max) * 5));
      for (let i = 0; i < 5; i++) pips.append(Object.assign(document.createElement('i'), { className: i < on ? 'on' : '' }));
      li.querySelector('.sname').append(pips);
    }
  }

  function render() {
    const scores = shownScores();
    const r = compute(subs, scores);
    const s = subs.find((x) => x.key === active);
    percentEl.textContent = r ? `${fmt(r.percent)}%` : '—';
    countEl.textContent = `${Object.keys(scores).length} من ${subs.length} مادة`;
    nameEl.textContent = s.name;
    const total = subs.reduce((a, x) => a + x.weight, 0);
    gainEl.textContent = `كل 10 درجات فيها ترفع نسبتك ${pct((s.weight * 10) / total)}`;
    const v = scores[active];
    out.textContent = v == null ? '—' : fmt(v);
    const slide = !!trial || canSlide();
    range.hidden = !slide;
    hint.hidden = slide;
    if (drag == null) range.value = v ?? 75;
    range.classList.toggle('empty', v == null);
    range.setAttribute('aria-label', `درجة ${s.name}`);
    range.style.setProperty('--fill', `${range.value}%`);
    root.classList.toggle('trial', !!trial);
    trialBtn.setAttribute('aria-pressed', String(!!trial));
    trialBtn.textContent = trial ? 'ارجع لدرجاتي' : 'شنو لو؟';
    trialEl.hidden = !trial;
    if (trial) {
      const base = compute(subs, realScores());
      trialEl.textContent = base && r && Math.abs(base.percent - r.percent) > 0.004
        ? `كانت ${pct(base.percent)}، وتصير ${pct(r.percent)}`
        : 'اسحب أي درجة وشوف نسبتك شلون تصير. درجاتك ما تتغير.';
    }
    for (const li of list.children) li.classList.toggle('active', li.dataset.key === active);

    for (const x of subs) {
      const val = scores[x.key];
      const t = threads.get(x.key);
      if (val == null) threads.delete(x.key);
      else if (!t) threads.set(x.key, { value: val, goal: val, drawn: reduce ? 1 : 0 });
      else t.goal = val;
    }
    wake();
  }

  function pick(key) { if (drag == null && key !== active) { active = key; render(); } }

  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function frame(now) {
    raf = 0;
    const gap = now - last;
    const dt = Math.min(0.05, gap / 1000);
    slow = gap > 34 ? slow + 1 : Math.max(0, slow - 1);
    if (slow >= 5) lite = true;
    last = now;
    let busy = false;
    const ease = (from, to, rate, eps) => {
      if (reduce || Math.abs(to - from) < eps) return to;
      busy = true;
      return from + (to - from) * (1 - Math.exp(-dt * rate));
    };
    for (const t of threads.values()) {
      t.value = ease(t.value, t.goal, 14, 0.05);
      if (t.drawn < 1) { t.drawn = Math.min(1, t.drawn + dt / 0.9); busy = true; }
    }
    shake = ease(shake, 0, 5, 0.004);
    tiltX = ease(tiltX, goalX, 9, 0.002);
    tiltY = ease(tiltY, goalY, 9, 0.002);
    draw(now, lite && busy);
    if (busy) raf = requestAnimationFrame(frame);
  }

  function draw(now, light = false) {
    if (!size) return;
    const scale = light ? 1 : dpr, STEPS = light ? 126 : 234;
    const px = Math.round(size * scale);
    if (canvas.width !== px) canvas.width = canvas.height = px;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.translate(size / 2, size / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const R = size * 0.385;
    const cx = Math.cos(tiltX), sx = Math.sin(tiltX), cy = Math.cos(tiltY), sy = Math.sin(tiltY);
    const project = (x, y, z) => {
      const x1 = x * cy + z * sy, z1 = z * cy - x * sy;
      const y1 = y * cx - z1 * sx, z2 = z1 * cx + y * sx;
      const k = 1 / (1 - z2 / (size * 3.2));
      return [x1 * k, y1 * k, z2];
    };
    const circle = (from, to) => {
      ctx.beginPath();
      for (let i = 0; i <= 90; i++) {
        const t = from + ((to - from) * i) / 90;
        const [x, y] = project(R * Math.cos(t), R * Math.sin(t), 0);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    ctx.strokeStyle = 'rgba(120, 80, 190, .28)';
    ctx.lineWidth = size * 0.1;
    circle(0, TAU);

    const maxW = Math.max(...subs.map((s) => s.weight));
    const back = Array.from({ length: LAYERS }, () => []);
    subs.forEach((s, i) => {
      const t = threads.get(s.key);
      if (!t) return;
      const amp = size * (0.03 + 0.034 * Math.max(0, t.value) / 100) * (1 + shake * Math.sin(now / 45 + i));
      const dir = i % 2 ? WAVES : -WAVES;
      const phase = ((i >> 1) / Math.ceil(subs.length / 2)) * TAU;
      const steps = Math.round(STEPS * t.drawn);
      const runs = Array.from({ length: LAYERS }, () => []);
      let prev = null, layer = -1;
      for (let k = 0; k <= steps; k++) {
        const a = -Math.PI / 2 + (k / STEPS) * TAU, q = dir * a + phase;
        const rr = R + amp * Math.cos(q), depth = Math.sin(q);
        const p = project(rr * Math.cos(a), rr * Math.sin(a), amp * depth);
        const l = Math.min(LAYERS - 1, Math.floor(((depth + 1) / 2) * LAYERS));
        if (l !== layer) { runs[l].push(prev ? [prev, p] : [p]); layer = l; } else runs[l].at(-1).push(p);
        prev = p;
      }
      const w = size * (0.0048 + 0.0075 * (s.weight / maxW)) * (s.key === active ? 1.35 : 1);
      const c = threadColor(t.value);
      runs.forEach((r, l) => { if (r.length) back[l].push([r, w, c]); });
    });
    const trace = (runs, dx = 0, dy = 0) => {
      ctx.beginPath();
      for (const run of runs) run.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
      ctx.stroke();
    };
    back.forEach((items, l) => {
      if (l === LAYERS / 2 && threads.size) {
        // القلب المضوي يبين كم مادة خلصت
        const end = -Math.PI / 2 + (TAU * threads.size) / subs.length;
        ctx.save();
        ctx.strokeStyle = '#ffdcc2';
        ctx.shadowColor = '#ff8a55';
        ctx.shadowBlur = light ? 0 : 16 * dpr;
        ctx.lineWidth = size * 0.011;
        circle(-Math.PI / 2, end);
        ctx.restore();
      }
      const lit = l / (LAYERS - 1);
      for (const [runs, w, c] of items) {
        ctx.strokeStyle = 'rgba(24, 8, 52, .75)';
        ctx.lineWidth = w + 2.2;
        trace(runs);
        ctx.strokeStyle = rgb(mix([62, 26, 110], c, 0.35 + 0.65 * lit));
        ctx.lineWidth = w;
        trace(runs);
        if (!light && lit > 0.55) {
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.6 * lit})`;
          ctx.lineWidth = w * 0.28;
          trace(runs, -w * 0.18, -w * 0.22);
        }
      }
    });
  }

  range.addEventListener('input', () => {
    drag = Number(range.value);
    const s = subs.find((x) => x.key === active);
    shake = reduce ? 0 : 0.22 * (s.weight / Math.max(...subs.map((x) => x.weight)));
    render();
  });
  // الحفظ بعد ما يرفع صبعه، عشان ما تنحسب كل حركة نتيجة جديدة
  range.addEventListener('change', () => {
    const v = Number(range.value);
    drag = null;
    if (trial) { trial[active] = v; render(); return; }
    const inp = [...list.children].find((li) => li.dataset.key === active)?.querySelector('input');
    if (!inp) return;
    inp.value = String(v);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'trial') { trial = trial ? null : {}; render(); return; }
    const i = subs.findIndex((s) => s.key === active);
    pick(subs[(i + (act === 'next' ? 1 : -1) + subs.length) % subs.length].key);
  });
  list.addEventListener('focusin', (e) => { const li = e.target.closest('.subject'); if (li) pick(li.dataset.key); });
  list.addEventListener('click', (e) => { const li = e.target.closest('.subject'); if (li) pick(li.dataset.key); });

  // لف النقشة بالصبع
  let from = null;
  canvas.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY]; });
  addEventListener('pointermove', (e) => {
    if (!from) return;
    const lim = (n) => Math.max(-1, Math.min(1, n));
    goalY = -0.3 + lim((e.clientX - from[0]) / 130) * 0.9;
    goalX = 0.42 + lim((from[1] - e.clientY) / 130) * 0.7;
    wake();
  });
  const release = () => { if (!from) return; from = null; goalX = 0.42; goalY = -0.3; wake(); };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  new ResizeObserver(() => {
    size = canvas.clientWidth;
    dpr = Math.min(2, devicePixelRatio || 1);
    draw(performance.now());
  }).observe(canvas);

  return { refresh };
}

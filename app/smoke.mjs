// «Дым» потоков и линии влияния на холсте поверх карты. Иллюстрация, не замер.
import { buildPaths, spawnWeights, positionAt, particleBudget, slowerBudget, bezier } from './smoke-math.mjs';

const TRAIL = 7;
const SPEED_SCALE = 12;
const MAX_LINES = 40;
const HUB = 30;
const SMOKE = '255, 214, 150';
const PLUS = '127, 214, 171';
const MINUS = '232, 128, 96';
const NEUTRAL = '207, 216, 210';

export function createSmoke(map, canvas, { segments, points, center, reducedMotion, motion = false }) {
  const ctx = canvas.getContext('2d');
  const paths = buildPaths(segments);
  const lines = points.slice(0, MAX_LINES).map((p, i) => ({ ...p, phase: (i * 0.137) % 1 }));
  let period = 'morning';
  let weights = spawnWeights(paths, segments, period);
  let fromWeights = weights;
  let blendStart = 0;
  let cumulative = cumulate(weights);
  let hotKinds = [];
  let hiddenKinds = [];
  let alive = true;
  let moving = motion && !reducedMotion; // бегущие частицы по желанию; улицы цветом видны всегда
  let raf = 0;
  let last = performance.now();
  let slow = 0;
  const mean = (p) => {
    const fs = segments?.features ?? [];
    return fs.length ? fs.reduce((s, f) => s + (f.properties[p] ?? 0), 0) / fs.length : 0;
  };
  const softBudget = (p) => Math.round(particleBudget(mean(p)) * 0.8);
  let budget = paths.length ? softBudget(period) : 0;
  const particles = [];

  function cumulate(w) {
    const out = new Float64Array(w.length);
    let acc = 0;
    for (let i = 0; i < w.length; i++) { acc += w[i]; out[i] = acc; }
    return out;
  }

  function pick() {
    const r = Math.random() * (cumulative.at(-1) || 1);
    let lo = 0;
    let hi = cumulative.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cumulative[mid] < r) lo = mid + 1; else hi = mid; }
    return lo;
  }

  function spawn(p = {}) {
    p.path = pick();
    const path = paths[p.path];
    p.dir = Math.random() < 0.5 ? 1 : -1;
    p.s = Math.random() * path.length_m;
    p.speed = (1.1 + Math.random() * 0.5) * SPEED_SCALE;
    p.trail = [];
    p.alpha = 0.28 + Math.random() * 0.3;
    return p;
  }

  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Линии влияния гаснут, не доходя до точки: вокруг неё остаётся тихое кольцо, а не яркая «звезда».
  function drawLines(now, animated) {
    const c = map.project([center.lon, center.lat]);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255, 230, 168, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, HUB, 0, Math.PI * 2);
    ctx.stroke();
    for (const line of lines) {
      if (hiddenKinds.includes(line.kind)) continue;
      const a = map.project([line.lon, line.lat]);
      const len = Math.hypot(a.x - c.x, a.y - c.y);
      if (len < HUB * 1.6) continue;
      const lift = Math.min(80, len * 0.3);
      const ctrl = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 - lift };
      const tEnd = Math.max(0.2, 1 - (HUB * 1.25) / len);
      const end = bezier(a, ctrl, c, tEnd);
      const color = line.effect === 'minus' ? MINUS : line.effect === 'plus' ? PLUS : NEUTRAL;
      const hot = hotKinds.length === 0 || hotKinds.includes(line.kind);
      const base = hotKinds.length === 0 ? 0.4 : hot ? 0.85 : 0.06;
      const g = ctx.createLinearGradient(a.x, a.y, end.x, end.y);
      g.addColorStop(0, `rgba(${color}, ${base})`);
      g.addColorStop(1, `rgba(${color}, ${base * 0.25})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 0.9 + 2.2 * line.strength;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      for (let k = 1; k <= 16; k++) { const q = bezier(a, ctrl, c, (k / 16) * tEnd); ctx.lineTo(q.x, q.y); }
      ctx.stroke();
      if (animated && hot) {
        const t = (((now / 2800) + line.phase) % 1) * tEnd;
        const q = bezier(a, ctrl, c, t);
        const fade = Math.sqrt(1 - t / tEnd);
        ctx.fillStyle = `rgba(${color}, ${0.75 * fade})`;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 2.4 + 1.8 * line.strength, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Улицы цветом по людности: слой карты (видеокарта). Светлее и тоньше - людей меньше, ярче и толще - больше.
  // Свечение под ними мягкое, чтобы линии читались и на тёмной подложке.
  const glowWidth = (p) => ['interpolate', ['linear'], ['get', p], 0, 0, 1, 16];
  const lineWidth = (p) => ['interpolate', ['linear'], ['get', p], 0, 2, 1, 9];
  const casingWidth = (p) => ['interpolate', ['linear'], ['get', p], 0, 4, 1, 12];
  // фиолетовый -> малиновый -> оранжевый -> жёлтый: не сливается с жёлтыми дорогами ночной подложки
  const lineColor = (p) => ['interpolate', ['linear'], ['get', p], 0, '#5a62c9', 0.3, '#a54bc4', 0.55, '#ee4f86', 0.8, '#ff7d3a', 1, '#ffd23f'];
  if (segments?.features?.length && !map.getSource('flow-glow')) {
    // поверх 3D-домов, но под подписями улиц: иначе дома закрывают поток
    const above = map.getLayer('street-names') ? 'street-names' : undefined;
    map.addSource('flow-glow', { type: 'geojson', data: segments });
    map.addLayer({ id: 'flow-glow', type: 'line', source: 'flow-glow', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ff9ac0', 'line-width': glowWidth(period), 'line-blur': 9, 'line-opacity': 0.2,
        'line-width-transition': { duration: 600 } } }, above);
    map.addLayer({ id: 'flow-casing', type: 'line', source: 'flow-glow',
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', period] },
      paint: { 'line-color': '#0b1613', 'line-width': casingWidth(period), 'line-opacity': 0.55,
        'line-width-transition': { duration: 600 } } }, above);
    map.addLayer({ id: 'flow-lines', type: 'line', source: 'flow-glow',
      layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', period] },
      paint: { 'line-color': lineColor(period), 'line-width': lineWidth(period), 'line-opacity': 0.96,
        'line-color-transition': { duration: 600 }, 'line-width-transition': { duration: 600 } } }, above);
  }
  const paintPeriod = () => {
    if (map.getLayer('flow-glow')) map.setPaintProperty('flow-glow', 'line-width', glowWidth(period));
    if (map.getLayer('flow-casing')) {
      map.setPaintProperty('flow-casing', 'line-width', casingWidth(period));
      map.setLayoutProperty('flow-casing', 'line-sort-key', ['get', period]);
    }
    if (map.getLayer('flow-lines')) {
      map.setPaintProperty('flow-lines', 'line-color', lineColor(period));
      map.setPaintProperty('flow-lines', 'line-width', lineWidth(period));
      map.setLayoutProperty('flow-lines', 'line-sort-key', ['get', period]);
    }
  };

  function drawStatic() {
    const { width, height } = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    drawLines(0, false);
    ctx.globalCompositeOperation = 'source-over';
  }

  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (dt > 1 / 38) { slow++; if (slow > 30) { budget = slowerBudget(budget); slow = 0; } } else slow = Math.max(0, slow - 1);

    if (blendStart) {
      const t = Math.min(1, (now - blendStart) / 600);
      const target = spawnWeights(paths, segments, period);
      weights = target.map((v, i) => fromWeights[i] + (v - fromWeights[i]) * t);
      cumulative = cumulate(weights);
      if (t >= 1) blendStart = 0;
    }
    const want = moving ? budget : 0;
    while (particles.length < want) particles.push(spawn());
    if (particles.length > want) particles.length = want;

    const { width, height } = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of particles) {
      const path = paths[p.path];
      p.s += p.dir * p.speed * dt;
      if (p.s < 0 || p.s > path.length_m) { spawn(p); continue; }
      p.trail.push(map.project(positionAt(path, p.s)));
      if (p.trail.length > TRAIL) p.trail.shift();
      let prev = null;
      for (let k = 0; k < p.trail.length; k++) {
        const q = p.trail[k];
        if (prev) {
          const f = k / p.trail.length;
          ctx.strokeStyle = `rgba(${SMOKE}, ${p.alpha * f * 0.75})`;
          ctx.lineWidth = 1 + 2.2 * f;
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
        prev = q;
      }
      if (prev) {
        ctx.fillStyle = `rgba(${SMOKE}, ${p.alpha * 0.5})`;
        ctx.beginPath();
        ctx.arc(prev.x, prev.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawLines(now, true);
    ctx.globalCompositeOperation = 'source-over';
  }

  canvas.classList.add('is-on');
  resize();
  const onResize = () => { resize(); if (reducedMotion) drawStatic(); };
  window.addEventListener('resize', onResize);
  if (reducedMotion) {
    map.on('render', drawStatic);
    drawStatic();
  } else {
    raf = requestAnimationFrame(frame);
  }

  return {
    setPeriod(next) {
      if (next === period) return;
      fromWeights = weights;
      period = next;
      budget = paths.length ? softBudget(period) : 0;
      blendStart = performance.now();
      paintPeriod();
      if (reducedMotion) drawStatic();
    },
    setMotion(on) {
      moving = Boolean(on) && !reducedMotion;
      if (!moving) particles.length = 0;
    },
    hide(kinds) {
      hiddenKinds = kinds ?? [];
      if (reducedMotion) drawStatic();
    },
    highlight(kinds) {
      hotKinds = kinds ?? [];
      if (reducedMotion) drawStatic();
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      map.off('render', drawStatic);
      if (map.getLayer('flow-lines')) map.removeLayer('flow-lines');
      if (map.getLayer('flow-casing')) map.removeLayer('flow-casing');
      if (map.getLayer('flow-glow')) map.removeLayer('flow-glow');
      if (map.getSource('flow-glow')) map.removeSource('flow-glow');
      window.removeEventListener('resize', onResize);
      const { width, height } = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, width, height);
      canvas.classList.remove('is-on');
    },
  };
}

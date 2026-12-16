// Самые людные улицы рядом: к каждому отрезку потока подбирается ближайшая названная дорога карты. Без DOM.
const ATTACH_M = 15;     // отрезок дальше этого от дороги к ней не относится
const MIN_LEVEL = 0.05;  // совсем тихие улицы не называем
const FRONT_M = 40;      // улица не дальше этого от точки - «улица у точки»

const metresPerDegree = (lat) => ({ x: 111195 * Math.cos(lat * Math.PI / 180), y: 111195 });

function lines(geometry) {
  if (geometry?.type === 'LineString') return [geometry.coordinates];
  if (geometry?.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

// Расстояние от точки до ломаной, метры (плоская проекция около точки)
function distance(point, line, scale) {
  let best = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    const ax = (line[i - 1][0] - point[0]) * scale.x;
    const ay = (line[i - 1][1] - point[1]) * scale.y;
    const dx = (line[i][0] - line[i - 1][0]) * scale.x;
    const dy = (line[i][1] - line[i - 1][1]) * scale.y;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / ((dx * dx + dy * dy) || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

const middle = (coordinates) => coordinates[Math.floor((coordinates.length - 1) / 2)].map((v, k) => (v + coordinates[Math.ceil((coordinates.length - 1) / 2)][k]) / 2);

// [{ name, level, front? }] - level: интенсивность самого людного куска улицы (0..1 относительно всей карточки).
// near: { point, radius } - называть только улицы с отрезками не дальше radius метров от точки; front - улица у самой точки.
export function busiestStreets(segments, roads, period, n = 3, near = null) {
  const named = (roads ?? []).filter((r) => r.properties?.name);
  const pieces = segments?.features ?? [];
  if (!named.length || !pieces.length) return [];
  const level = new Map();
  for (const piece of pieces) {
    const value = piece.properties?.[period] ?? 0;
    if (value < MIN_LEVEL) continue;
    const point = middle(piece.geometry.coordinates);
    const scale = metresPerDegree(point[1]);
    if (near && Math.hypot((point[0] - near.point.lon) * scale.x, (point[1] - near.point.lat) * scale.y) > near.radius) continue;
    let name = null;
    let nearest = ATTACH_M;
    for (const r of named) {
      for (const l of lines(r.geometry)) {
        const d = distance(point, l, scale);
        if (d <= nearest) { nearest = d; name = r.properties.name; }
      }
    }
    if (name !== null) level.set(name, Math.max(level.get(name) ?? 0, value));
  }
  const front = near ? frontStreet(named, near.point) : null;
  return [...level].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru')).slice(0, n)
    .map(([name, value]) => ({ name, level: Math.round(value * 100) / 100, ...(name === front ? { front: true } : {}) }));
}

// Название ближайшей к точке дороги, если она не дальше FRONT_M
function frontStreet(named, point) {
  const scale = metresPerDegree(point.lat);
  let name = null;
  let nearest = FRONT_M;
  for (const r of named) {
    for (const l of lines(r.geometry)) {
      const d = distance([point.lon, point.lat], l, scale);
      if (d <= nearest) { nearest = d; name = r.properties.name; }
    }
  }
  return name;
}

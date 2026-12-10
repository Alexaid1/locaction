// Насколько улица у точки оживлённее проходов вокруг: по периодам, какая доля длины всех проходов
// карточки (800 м) тише неё. Без DOM.
import { haversine } from './search.mjs';

const FRONT_M = 40;      // «перед домом»; дальше уже может быть другая улица
const SETBACK_M = 15;    // дом в глубине: берём ближайший проход и то, что рядом с ним
const MAX_M = 100;       // дальше улицы у точки нет - блок не показываем
const PERIOD_IDS = ['morning', 'day', 'evening'];

// расстояние от точки до ломаной, метры (на таких расстояниях плоскости достаточно)
function distanceTo(coords, point) {
  const mx = haversine(point.lon, point.lat, point.lon + 0.001, point.lat) * 1000;
  const my = haversine(point.lon, point.lat, point.lon, point.lat + 0.001) * 1000;
  let best = Infinity;
  for (let i = 1; i < coords.length; i++) {
    const ax = (coords[i - 1][0] - point.lon) * mx;
    const ay = (coords[i - 1][1] - point.lat) * my;
    const dx = (coords[i][0] - point.lon) * mx - ax;
    const dy = (coords[i][1] - point.lat) * my - ay;
    const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}

const lengthOf = (coords) => coords.slice(1).reduce((sum, [x, y], i) => sum + haversine(coords[i][0], coords[i][1], x, y), 0);

export function quieterShare(segments, point) {
  const ways = (segments?.features ?? []).map(({ geometry, properties }) => ({
    far: distanceTo(geometry.coordinates, point), length: lengthOf(geometry.coordinates), properties,
  }));
  const nearest = ways.reduce((min, w) => Math.min(min, w.far), Infinity);
  if (nearest > MAX_M) return null;
  const front = ways.filter((w) => w.far <= Math.max(FRONT_M, nearest + SETBACK_M));
  const total = ways.reduce((sum, w) => sum + w.length, 0) || 1;
  return Object.fromEntries(PERIOD_IDS.map((id) => {
    const level = Math.max(...front.map((w) => w.properties[id]));
    return [id, ways.reduce((sum, w) => sum + (w.properties[id] < level ? w.length : 0), 0) / total];
  }));
}

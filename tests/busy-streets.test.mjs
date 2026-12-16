import test from 'node:test';
import assert from 'node:assert/strict';
import { busiestStreets } from '../app/busy-streets.mjs';

const LAT = 55.76;
const M_LAT = 1 / 111195;
const M_LON = 1 / (111195 * Math.cos(LAT * Math.PI / 180));
const LON = 37.63;

// Линия с запада на восток на north метров севернее точки, длиной length метров
const line = (north, length = 100, shift = 0) => [[LON + (shift - length / 2) * M_LON, LAT + north * M_LAT], [LON + (shift + length / 2) * M_LON, LAT + north * M_LAT]];
const road = (name, north, length = 400) => ({ type: 'Feature', properties: { kind: 'street', ...(name ? { name } : {}) }, geometry: { type: 'LineString', coordinates: line(north, length) } });
const piece = (north, level, shift = 0) => ({ type: 'Feature', properties: { morning: level, day: level, evening: level }, geometry: { type: 'LineString', coordinates: line(north, 100, shift) } });
const collection = (...features) => ({ type: 'FeatureCollection', features });

test('streets are ranked by their busiest piece and capped at n', () => {
  const roads = [road('Мясницкая улица', 0), road('Милютинский переулок', 100), road('Кривоколенный переулок', 200), road('Армянский переулок', 300)];
  const segments = collection(piece(2, 1), piece(101, 0.6), piece(199, 0.3), piece(302, 0.1));
  assert.deepEqual(busiestStreets(segments, roads, 'day', 3), [
    { name: 'Мясницкая улица', level: 1 }, { name: 'Милютинский переулок', level: 0.6 }, { name: 'Кривоколенный переулок', level: 0.3 }]);
});

test('one street with many pieces counts once, by its busiest piece', () => {
  const segments = collection(piece(1, 0.2, -100), piece(-1, 0.9, 0), piece(0, 0.4, 100));
  assert.deepEqual(busiestStreets(segments, [road('Мясницкая улица', 0, 600)], 'day', 3), [{ name: 'Мясницкая улица', level: 0.9 }]);
});

test('a passage far from any named road, and unnamed roads, give no street', () => {
  const segments = collection(piece(1, 0.8), piece(60, 0.9));
  assert.deepEqual(busiestStreets(segments, [road(null, 0), road('Далёкая улица', 200)], 'day', 3), []);
});

test('the period decides the ranking', () => {
  const a = { ...piece(1, 0), properties: { morning: 0.9, day: 0.1, evening: 0.1 } };
  const b = { ...piece(101, 0), properties: { morning: 0.2, day: 0.8, evening: 0.8 } };
  const roads = [road('Утренняя улица', 0), road('Вечерняя улица', 100)];
  assert.equal(busiestStreets(collection(a, b), roads, 'morning', 1)[0].name, 'Утренняя улица');
  assert.equal(busiestStreets(collection(a, b), roads, 'evening', 1)[0].name, 'Вечерняя улица');
});

test('multi-line roads work, barely used streets are skipped', () => {
  const multi = { type: 'Feature', properties: { name: 'Составная улица' }, geometry: { type: 'MultiLineString', coordinates: [line(0, 100, -300), line(0, 100, 0)] } };
  assert.deepEqual(busiestStreets(collection(piece(1, 0.5)), [multi], 'day', 3), [{ name: 'Составная улица', level: 0.5 }]);
  assert.deepEqual(busiestStreets(collection(piece(1, 0.02)), [multi], 'day', 3), []);
});

test('no segments or no roads: no streets, no crash', () => {
  assert.deepEqual(busiestStreets(null, [], 'day'), []);
  assert.deepEqual(busiestStreets(collection(piece(1, 1)), undefined, 'day'), []);
  assert.deepEqual(busiestStreets(collection(), [road('А', 0)], 'day'), []);
});

// --- улицы рядом с точкой, а не во всём круге 800 м ---
const POINT = { lat: LAT, lon: LON };

test('only streets within the radius of the point are named', () => {
  const roads = [road('Ближняя улица', 100), road('Дальняя улица', 600)];
  const segments = collection(piece(101, 0.5), piece(601, 1));
  assert.deepEqual(busiestStreets(segments, roads, 'day', 3, { point: POINT, radius: 300 }), [{ name: 'Ближняя улица', level: 0.5 }]);
  assert.equal(busiestStreets(segments, roads, 'day', 3).length, 2);
});

test('the street in front of the point is marked', () => {
  const roads = [road('Своя улица', 10), road('Соседняя улица', 150)];
  const segments = collection(piece(11, 0.4), piece(151, 0.9));
  const [first, second] = busiestStreets(segments, roads, 'day', 3, { point: POINT, radius: 300 });
  assert.deepEqual(first, { name: 'Соседняя улица', level: 0.9 });
  assert.deepEqual(second, { name: 'Своя улица', level: 0.4, front: true });
});

test('a street far from the point is never marked as in front', () => {
  const [only] = busiestStreets(collection(piece(151, 0.9)), [road('Соседняя улица', 150)], 'day', 3, { point: POINT, radius: 300 });
  assert.equal('front' in only, false);
});

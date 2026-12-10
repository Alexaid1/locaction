// Полоски «Поток мимо»: какая доля проходов вокруг тише, чем улица у точки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { quieterShare } from '../app/flow-share.mjs';
import { panelModel } from '../app/panel-model.mjs';

const POINT = { lat: 55.76, lon: 37.6 };
const LAT_M = 1 / 111195;
const LON_M = 1 / (111195 * Math.cos((POINT.lat * Math.PI) / 180));

// отрезок восток-запад: north метров от точки, длиной length метров
const way = (north, length, morning, day = morning, evening = morning) => ({
  type: 'Feature',
  geometry: { type: 'LineString', coordinates: [
    [POINT.lon - (length / 2) * LON_M, POINT.lat + north * LAT_M],
    [POINT.lon + (length / 2) * LON_M, POINT.lat + north * LAT_M],
  ] },
  properties: { morning, day, evening },
});
const collection = (...features) => ({ type: 'FeatureCollection', features });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual} вместо ${expected}`);

test('share of passage length quieter than the street in front, per period', () => {
  const share = quieterShare(collection(way(10, 100, 0.5, 0.9, 0.05), way(300, 100, 0.8), way(400, 300, 0.1)), POINT);
  near(share.morning, 0.6);
  near(share.day, 0.8);
  near(share.evening, 0);
});

test('a busier street further than 40 m does not count as the one in front', () => {
  const share = quieterShare(collection(way(10, 100, 0.2), way(60, 100, 0.9), way(300, 200, 0.1)), POINT);
  near(share.morning, 0.5);
});

test('a point set back from the street takes the nearest one, but not from further than 100 m', () => {
  near(quieterShare(collection(way(55, 100, 0.5), way(400, 100, 0.1)), POINT).morning, 0.5);
  assert.equal(quieterShare(collection(way(150, 100, 0.5), way(400, 100, 0.1)), POINT), null);
  assert.equal(quieterShare(null, POINT), null);
});

test('the side of a long segment counts, not only its ends or middle', () => {
  const long = way(5, 600, 0.7);
  long.geometry.coordinates = long.geometry.coordinates.map(([lon, lat]) => [lon + 280 * LON_M, lat]);
  near(quieterShare(collection(long, way(300, 600, 0.1)), POINT).morning, 0.5);
});

const myasnitskaya = () => JSON.parse(readFileSync('examples/myasnitskaya-40.json', 'utf8'));

test('place card panel shows the share as a number and says what it means', () => {
  const f = panelModel(myasnitskaya()).flows;
  assert.deepEqual(f.bars.map((b) => b.text), ['94%', '95%', '88%']);
  assert.deepEqual(f.bars.map((b) => Math.floor(b.rel * 100)), [94, 95, 88]);
  assert.match(f.note, /проходов в 800 м вокруг тише/);
});

test('no street near the point: the flows block is hidden rather than showing zero', () => {
  const card = myasnitskaya();
  card.flows.segments = collection(way(300, 100, 0.5));
  assert.equal(panelModel(card).flows, null);
});

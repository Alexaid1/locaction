// Тепловая карта на главной: где в Москве больше заведений (по данным OSM, ячейки около 450 м).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { densityGeoJSON, densityLayer, DENSITY_FADE } from '../map/density.mjs';

const file = JSON.parse(readFileSync(new URL('../map/density.json', import.meta.url), 'utf8'));

test('cells become weighted points, the busiest cell weighs 1', () => {
  const geo = densityGeoJSON({ cells: [[37.6, 55.75, 10], [37.7, 55.8, 40], [37.8, 55.9, 1]] });
  assert.equal(geo.type, 'FeatureCollection');
  assert.deepEqual(geo.features.map((f) => f.geometry.coordinates), [[37.6, 55.75], [37.7, 55.8], [37.8, 55.9]]);
  assert.deepEqual(geo.features.map((f) => f.properties.w), [0.25, 1, 0.025]);
});

test('weights are square-rooted so that quiet outskirts stay visible', () => {
  const geo = densityGeoJSON({ cells: [[37.6, 55.75, 4], [37.7, 55.8, 100]] }, { root: true });
  assert.deepEqual(geo.features.map((f) => f.properties.w), [0.2, 1]);
});

test('an empty file gives an empty collection', () => {
  assert.deepEqual(densityGeoJSON({ cells: [] }).features, []);
  assert.deepEqual(densityGeoJSON(null).features, []);
});

test('the heat layer is under the labels, hides before buildings appear', () => {
  const layer = densityLayer('density');
  assert.equal(layer.type, 'heatmap');
  assert.equal(layer.source, 'density');
  const [from, to] = DENSITY_FADE;
  assert.ok(from < to && to <= 14, 'heat disappears no later than the first buildings (z14)');
  const opacity = layer.paint['heatmap-opacity'];
  assert.equal(opacity[0], 'interpolate');
  assert.deepEqual(opacity.slice(-2), [to, 0]);
});

test('the shipped file has Moscow cells only, positive counts, no personal data', () => {
  assert.ok(file.cells.length > 3000 && file.cells.length < 20000, `cells: ${file.cells.length}`);
  for (const [lon, lat, n] of file.cells) {
    assert.ok(lon > 36.8 && lon < 38.0 && lat > 55.1 && lat < 56.1, `${lon},${lat}`);
    assert.ok(Number.isInteger(n) && n > 0);
  }
  assert.ok(file.cells.some(([, , n]) => n > 100), 'the centre is busy');
  assert.equal(typeof file.source, 'string');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPoints, legendItems, outsideBuilding } from '../app/poi-model.mjs';

const KY = 111320;
const at = (n, kind, effect = 'plus', strength = 0.5, name = null) => ({
  id: `osm:node/${n}-${kind}`, kind, name, lat: 55.8 + n / KY, lon: 37.4, distance_m: n, effect, strength, source: 'osm' });

test('close points of the same kind merge into one marker with a count', () => {
  const pts = [at(0, 'office', 'plus', 0.9, 'БЦ'), at(20, 'office'), at(30, 'office'), at(200, 'office'), at(10, 'competitor', 'minus')];
  const { shown } = groupPoints(pts);
  const offices = shown.filter((p) => p.kind === 'office');
  assert.equal(offices.length, 2);
  assert.equal(offices[0].count, 3);
  assert.equal(offices[0].name, 'БЦ');
  assert.equal(shown.find((p) => p.kind === 'competitor').count, 1);
});

test('markers are capped per kind; the rest become dots', () => {
  const pts = Array.from({ length: 30 }, (_, i) => at(i * 100, 'office', 'plus', 1 - i / 30));
  const { shown, rest } = groupPoints(pts);
  assert.equal(shown.length, 8);
  assert.equal(rest.length, 22);
});

test('legend lists kinds present with counts, metro first', () => {
  const items = legendItems([at(0, 'office'), at(500, 'metro'), at(900, 'office'), at(10, 'competitor', 'minus')]);
  assert.deepEqual(items.map((i) => [i.kind, i.count]), [['metro', 1], ['competitor', 1], ['office', 2]]);
  assert.equal(items[1].label, 'Конкуренты');
});

test('the closest objects get markers whatever order the server sends', () => {
  const pts = Array.from({ length: 30 }, (_, i) => at(i * 100, 'office', 'neutral', 1 - i / 30));
  const strongest = pts.slice(0, 8).map((p) => p.id).sort();
  const reversed = [...pts].reverse();
  const before = reversed.map((p) => p.id);
  assert.deepEqual(groupPoints(reversed).shown.map((p) => p.id).sort(), strongest);
  assert.deepEqual(reversed.map((p) => p.id), before, 'входной список не меняется');
});

test('objects inside the building are found in a straight line, not by walking distance', () => {
  const center = { lat: 55.8, lon: 37.4 };
  const inside = { ...at(10, 'competitor'), distance_m: 90 };
  const outside = { ...at(60, 'competitor'), distance_m: 20 };
  assert.deepEqual(outsideBuilding([inside, outside], center), [outside]);
});

test('150 neutral objects without names keep the map readable', () => {
  const kinds = ['metro', 'stop', 'competitor', 'anchor', 'office', 'university'];
  const pts = Array.from({ length: 150 }, (_, i) => ({ ...at(40 + i * 5, kinds[i % 6], 'neutral', 1 - i / 150), name: null, source: i % 2 ? 'osm' : 'mos_data' }));
  const { shown, rest } = groupPoints(pts);
  assert.ok(shown.length <= 44);
  assert.equal(shown.reduce((n, p) => n + p.count, 0) + rest.length, 150);
  assert.equal(legendItems(pts).reduce((n, i) => n + i.count, 0), 150);
});

test('place cards show no counts in the legend: the server caps markers per kind', () => {
  const pts = [at(0, 'office', 'neutral'), at(500, 'metro', 'neutral')];
  assert.deepEqual(legendItems(pts, { counts: false }).map((i) => i.count), [null, null]);
  assert.deepEqual(legendItems(pts).map((i) => i.count), [1, 1]);
});

// «Откуда идут люди» и «Самые людные улицы»: что панель берёт из карточки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { panelModel } from '../app/panel-model.mjs';

const card = () => JSON.parse(readFileSync(new URL('../examples/myasnitskaya-40.json', import.meta.url), 'utf8'));
const withOrigins = (origins) => { const c = card(); c.flows.origins = origins; return c; };
const share = (morning, day, evening) => ({ morning, day, evening });

test('origins become percentages per period, biggest first, without empty rows', () => {
  const m = panelModel(withOrigins([
    { id: 'residents_transit', label: 'Жители идут к метро и остановкам', shares: share(0.7, 0.2, 0.4) },
    { id: 'residents_shops', label: 'Жители идут в магазины и услуги', shares: share(0.004, 0.3, 0.55) },
    { id: 'metro_passengers', label: 'Пассажиры метро идут в офисы и заведения', shares: share(0.3, 0.5, 0.05) },
  ])).flows;
  assert.deepEqual(m.origins.morning.map((o) => [o.id, o.pct]), [['residents_transit', 70], ['metro_passengers', 30]]);
  assert.deepEqual(m.origins.day.map((o) => [o.id, o.pct]), [['metro_passengers', 50], ['residents_shops', 30], ['residents_transit', 20]]);
  assert.deepEqual(m.origins.evening.map((o) => [o.id, o.pct]), [['residents_shops', 55], ['residents_transit', 40], ['metro_passengers', 5]]);
  assert.ok(m.origins.morning.every((o) => o.label.length > 0));
});

test('no origins in the card - no block', () => {
  assert.equal(panelModel(withOrigins(undefined)).flows.origins, null);
  assert.equal(panelModel(withOrigins(null)).flows.origins, null);
  assert.equal(panelModel(withOrigins([])).flows.origins, null);
});

test('streets appear only when the map gave named roads', () => {
  assert.equal(panelModel(card()).flows.streets, null);
  assert.equal(panelModel(card(), { roads: [] }).flows.streets, null);
  const c = card();
  // кусок потока не дальше 200 м от точки карточки
  const a = c.flows.segments.features.find((f) => Math.hypot((f.geometry.coordinates[0][0] - c.point.lon) * 62000, (f.geometry.coordinates[0][1] - c.point.lat) * 111195) < 200);
  const [lon, lat] = a.geometry.coordinates[0];
  const road = { type: 'Feature', properties: { name: 'Мясницкая улица' }, geometry: { type: 'LineString', coordinates: [[lon - 0.0005, lat], [lon + 0.0005, lat]] } };
  const streets = panelModel(c, { roads: [road] }).flows.streets;
  assert.deepEqual(Object.keys(streets), ['morning', 'day', 'evening']);
  assert.ok(Object.values(streets).some((list) => list.some((s) => s.name === 'Мясницкая улица')));
});

test('the card of the example already carries origins that add up to about 100%', () => {
  const origins = card().flows.origins;
  assert.ok(origins.length >= 1);
  for (const period of ['morning', 'day', 'evening']) {
    const total = origins.reduce((sum, o) => sum + o.shares[period], 0);
    assert.ok(Math.abs(total - 1) <= 0.03, `${period}: ${total}`);
  }
});

// Дороги на экране приходят позже карточки: ждём их, а потом достраиваем блок улиц.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waitForRoads } from '../app/late-roads.mjs';
import { streetsHtml } from '../app/result-panel.mjs';

const road = { type: 'Feature', properties: { name: 'Мясницкая улица' }, geometry: { type: 'LineString', coordinates: [[37.6, 55.7], [37.61, 55.7]] } };
const instantly = () => Promise.resolve();

test('roads that appear later are handed over as soon as they are there', async () => {
  let calls = 0;
  const got = await waitForRoads(() => (++calls < 4 ? [] : [road]), { tries: 10, pause: instantly });
  assert.deepEqual(got, [road]);
  assert.equal(calls, 4);
});

test('roads already there are returned at once, without waiting', async () => {
  let paused = 0;
  const got = await waitForRoads(() => [road], { tries: 5, pause: () => { paused += 1; return Promise.resolve(); } });
  assert.deepEqual(got, [road]);
  assert.equal(paused, 0);
});

test('no roads after all tries: empty list, no crash', async () => {
  assert.deepEqual(await waitForRoads(() => [], { tries: 3, pause: instantly }), []);
});

test('a stop signal ends the wait (the user left the card)', async () => {
  let calls = 0;
  const got = await waitForRoads(() => { calls += 1; return []; }, { tries: 50, pause: instantly, stopped: () => calls >= 2 });
  assert.deepEqual(got, []);
  assert.equal(calls, 2);
});

test('the street block shows the chosen period', () => {
  const streets = { morning: [{ name: 'А', level: 1 }], day: [{ name: 'Б', level: 0.5 }], evening: [] };
  const html = streetsHtml(streets, 'day');
  assert.match(html, /data-streets="morning" hidden/);
  assert.doesNotMatch(html, /data-streets="day" hidden/);
  assert.match(html, /data-streets="evening" hidden/);
  assert.match(streetsHtml(streets), /data-streets="morning" >/);
});

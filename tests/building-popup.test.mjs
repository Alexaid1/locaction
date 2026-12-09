import test from 'node:test';
import assert from 'node:assert/strict';
import { popupModel } from '../app/building-popup.mjs';

const stations = [{ name: 'Митино', lon: 37.3618, lat: 55.8461 }, { name: 'Волоколамская', lon: 37.3825, lat: 55.8352 }];
const pick = {
  lngLat: { lat: 55.8477563, lon: 37.359936 },
  building: { osm: 'way/370920606', unom: null, address: 'Митинская улица, 40', kind: 'residential', footprint: 1000 },
};

test('popup names the nearest metro without a distance: the card gives the walking one', () => {
  const { rows, metro } = popupModel(pick, stations);
  const text = rows.map((r) => r.text).join(' | ');
  assert.equal(metro.name, 'Митино');
  assert.match(text, /Митино/);
  assert.doesNotMatch(text, /\d\s*(м|км)(\s|$)/, 'по прямой расстояние спорит с пешим из карточки');
});

test('popup without stations says nothing about metro distance', () => {
  const { rows } = popupModel(pick, []);
  assert.ok(rows.every((r) => !/\d\s*(м|км)(\s|$)/.test(r.text)));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EXAMPLE, loadExample, exampleAt, pickOf } from '../app/example.mjs';
import { encode, decode } from '../app/state.mjs';
import { compareModel } from '../app/compare-model.mjs';

const fsFetch = async (url) => ({ ok: true, json: async () => JSON.parse(await readFile(new URL(url), 'utf8')) });

test('example: three place cards on Myasnitskaya with addresses and buildings filled in', async () => {
  const cards = await loadExample(fsFetch);
  assert.equal(cards.length, 3);
  for (const [i, card] of cards.entries()) {
    assert.equal(card.engine.kind, 'place_v1');
    assert.equal(card.params.category_id, 'food.coffee');
    assert.match(card.point.address, /^Мясницкая улица, /);
    assert.equal(card.point.building.osm, EXAMPLE.places[i].building.osm);
  }
  assert.deepEqual(compareModel(cards).map((r) => r.score), [null, null, null], 'в примере нет оценок');
});

test('example: a point picks its card, a point elsewhere does not', async () => {
  const cards = await loadExample(fsFetch);
  assert.equal(exampleAt(cards, { lat: 55.76678, lon: 37.64136 }).point.address, 'Мясницкая улица, 40 с1');
  assert.equal(exampleAt(cards, { lat: 55.8477563, lon: 37.359936 }), null);
  const pick = pickOf(cards[0]);
  assert.equal(pick.building.address, cards[0].point.address);
  assert.deepEqual(exampleAt(cards, pick.lngLat), cards[0]);
});

test('example flag survives the link for compare and result screens only', () => {
  const point = { lat: 55.7621, lon: 37.63312 };
  const params = { schema: 'locaction.params/1', category_id: 'food.coffee', source: 'form' };
  assert.equal(decode(encode({ screen: 'compare', example: true })).example, true);
  assert.equal(decode(encode({ screen: 'result', point, params, example: true })).example, true);
  assert.equal(decode(encode({ screen: 'result', point, params, example: 'yes' })).example, undefined);
  assert.equal(decode(encode({ screen: 'map', point, example: true })).example, undefined);
  assert.equal(decode(encode({ screen: 'compare' })).example, undefined);
});

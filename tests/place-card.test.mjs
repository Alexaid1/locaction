// Нейтральная карточка (engine.kind = place_v1): показатели места без балла, прогноза и оценок «хорошо/плохо».
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { panelModel, kindsFor } from '../app/panel-model.mjs';
import { compareModel } from '../app/compare-model.mjs';
import { indicatorValue, shareBelowText } from '../app/format.mjs';
import { toneOf } from '../app/poi-model.mjs';
import { fillPoint } from '../app/card-point.mjs';
import { ICONS } from '../app/icons.mjs';
import { assertValid, example } from './contract.mjs';

// Настоящие карточки сборщика (Дубравная, 36 и 40к2), без правок.
const place = () => example('card-place.json');
const zeroes = () => JSON.parse(readFileSync('tests/fixtures/place-dubravnaya-40k2.json', 'utf8'));
const set = (card, id, patch) => { Object.assign(card.place.indicators.find((i) => i.id === id), patch); return card; };
const dir = mkdtempSync(join(tmpdir(), 'locaction-place-'));
function rejected(card) {
  const file = join(dir, 'bad.json');
  writeFileSync(file, JSON.stringify(card));
  try {
    execFileSync('python', ['tools/check_contract.py', 'card', file], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    return null;
  } catch (error) {
    return error.stdout;
  }
}

const IDS = ['metro_walk_m', 'competitors_5min', 'competitors_10min', 'retail_5min', 'residents_5min', 'residents_10min',
  'offices_10min', 'anchors_10min', 'university_10min', 'stops_5min', 'street_class', 'street_dist_m'];

test('place example is valid and carries all twelve ids; older examples stay valid', () => {
  assertValid('card', place());
  assert.deepEqual(place().place.indicators.map((i) => i.id), IDS);
  for (const name of ['card-validated.json', 'card-not-validated.json']) assertValid('card', example(name));
});

test('checker rejects any judgement in a place card', () => {
  const first = (c) => c.place.indicators[0];
  const cases = {
    'place.score': (c) => { c.place.score = { value: 50, percentile_city: null, method: 'demo_index_v2' }; },
    effect: (c) => { first(c).effect = 'plus'; },
    weight: (c) => { first(c).weight = 0.2; },
    percentile_city: (c) => { first(c).percentile_city = 80; },
    'forecast.status': (c) => { c.forecast.status = 'not_validated'; },
    'map.points': (c) => {
      c.map.points = [{ id: 'a', kind: 'stop', name: null, lat: 55.8, lon: 37.4, distance_m: 9, effect: 'minus', strength: 0.5, source: 'osm' }];
    },
    text: (c) => { c.place.indicators.find((i) => i.id === 'street_class').value = 3; },
    share_below_city: (c) => { first(c).share_below_city = 101; },
    note: (c) => { first(c).note = 'а'.repeat(121); },
  };
  assert.equal(rejected(place()), null);
  for (const [field, spoil] of Object.entries(cases)) {
    const card = place();
    spoil(card);
    const output = rejected(card);
    assert.ok(output, `${field} должен быть отклонён`);
    assert.ok(output.includes(field.split('.').at(-1)), `${field}: ${output}`);
  }
});

test('place panel has no score and no forecast; no flows when they are unavailable', () => {
  assert.equal(panelModel(zeroes()).flows, null);
  const m = panelModel(place());
  assert.equal(m.score, null);
  assert.equal(m.forecast, null);
  assert.equal(m.banner, null);
  assert.doesNotMatch(m.footnote, /демо-индекс|мешает|помогает/);
  assert.match(m.footnote, /без оценки/);
});

test('demo cards keep score, pending forecast, flows and their footnote', () => {
  const m = panelModel(example('card-not-validated.json'));
  assert.equal(m.score.value, 72);
  assert.equal(m.forecast.kind, 'pending');
  assert.equal(m.flows.bars.length, 3);
  assert.equal(m.footnote, 'Красное мешает, зелёное помогает. Расчёт: демо-индекс v2.');
});

test('rows show text instead of number, note when there is no data, share without judgement', () => {
  const note = 'Нет проверенного источника по этому району';
  const card = set(place(), 'university_10min', { value: null, share_below_city: null, note });
  const rows = Object.fromEntries(panelModel(card).rows.map((r) => [r.id, r]));
  const src = Object.fromEntries(card.place.indicators.map((i) => [i.id, i]));
  assert.equal(rows.street_class.value, src.street_class.text);
  assert.equal(rows.street_class.note, null);
  assert.equal(rows.university_10min.value, 'нет данных');
  assert.equal(rows.university_10min.note, src.university_10min.note);
  assert.equal(rows.university_10min.share, null);
  assert.match(rows.competitors_5min.share, /^больше, чем у \d+% мест Москвы$/);
  for (const r of Object.values(rows)) {
    assert.equal(r.effect, 'neutral', r.id);
    assert.equal(r.bar, null, r.id);
    assert.doesNotMatch(`${r.share} ${r.note} ${r.value}`, /лучше|хуже/i);
  }
});

test('share text never overstates and handles the edges', () => {
  assert.equal(shareBelowText(68.9), 'больше, чем у 68% мест Москвы');
  assert.equal(shareBelowText(99.97), 'больше, чем у 99% мест Москвы');
  assert.equal(shareBelowText(28.999999999999), 'больше, чем у 29% мест Москвы');
  assert.equal(shareBelowText(0.4), 'меньше почти ни у одного места Москвы');
  for (const v of [0, null, undefined]) assert.equal(shareBelowText(v), null);
});

test('indicators without the new fields still format (cards saved earlier)', () => {
  assert.equal(indicatorValue({ value: null, unit: 'count' }), 'нет данных');
  assert.equal(indicatorValue({ value: null, unit: 'text', text: 'пешеходная' }), 'пешеходная');
  for (const r of panelModel(example('card-validated.json')).rows) {
    assert.equal(r.share, null);
    assert.equal(r.note, null);
  }
});

test('zero is data, and nothing is claimed about places with less than zero', () => {
  const rows = panelModel(zeroes()).rows.filter((r) => ['competitors_5min', 'university_10min'].includes(r.id));
  assert.deepEqual(rows.map((r) => [r.value, r.share, r.note]), [['0', null, null], ['0', null, null]]);
});

test('the zone is not repeated when the label already says it', () => {
  const rows = Object.fromEntries(panelModel(place()).rows.map((r) => [r.id, r]));
  assert.equal(rows.competitors_5min.label, 'Конкуренты, 5 минут пешком');
  assert.equal(rows.competitors_5min.zone, '');
  assert.equal(rows.residents_10min.zone, '');
  assert.equal(rows.retail_5min.zone, '5 мин пешком');
  assert.equal(rows.offices_10min.zone, '10 мин пешком');
});

test('address and building come from the search when the server does not know them', () => {
  const pick = { lngLat: { lat: 1, lon: 2 }, street: null,
    building: { osm: 'way/31543627', unom: null, address: 'Дубравная улица, 36', kind: 'residential', footprint: 3131 } };
  const card = place();
  const filled = fillPoint(card, pick);
  assert.equal(panelModel(filled).title, 'Дубравная улица, 36');
  assert.deepEqual(filled.point.building, { osm: 'way/31543627', unom: null, kind: 'residential', levels: null, year: null });
  assert.equal(filled.point.lat, card.point.lat);
  assert.equal(card.point.address, null, 'исходная карточка не меняется');
  assertValid('card', filled);
});

test('what the server knows is never overwritten', () => {
  const card = example('card-validated.json');
  const other = { lngLat: { lat: 1, lon: 2 }, street: 'Другая улица', building: { osm: 'way/1', unom: null, address: 'Другая улица, 1', kind: 'other', footprint: null } };
  assert.deepEqual(fillPoint(card, other).point, card.point);
});

test('a point without a building keeps the street, and nothing at all stays honest', () => {
  assert.equal(fillPoint(place(), { lngLat: {}, street: 'Митинская улица', building: null }).point.address, 'Митинская улица, рядом');
  const bare = fillPoint(place(), { lngLat: {}, street: null, building: null });
  assert.equal(panelModel(bare).title, 'Точка на карте');
  assert.equal(bare.point.building, null);
});

test('kindsFor knows every new id', () => {
  const expected = {
    metro_walk_m: ['metro'], competitors_5min: ['competitor'], competitors_10min: ['competitor'], retail_5min: [],
    residents_5min: [], residents_10min: [], offices_10min: ['office'], anchors_10min: ['anchor'], university_10min: ['university'],
    stops_5min: ['stop'], street_class: [], street_dist_m: [],
  };
  assert.deepEqual(Object.keys(expected), IDS);
  for (const [id, kinds] of Object.entries(expected)) assert.deepEqual(kindsFor(id), kinds, id);
});

test('comparison lists the same place indicators whatever order the server sends', () => {
  const a = place();
  const b = { ...place(), card_id: 'c_other1' };
  b.place.indicators.reverse();
  const [ra, rb] = compareModel([a, b]);
  assert.deepEqual(ra.top.map((t) => t.id), ['metro_walk_m', 'competitors_5min', 'residents_5min']);
  assert.deepEqual(rb.top.map((t) => t.id), ra.top.map((t) => t.id));
  assert.equal(ra.score, null);
  assert.equal(ra.showForecast, false);
  assert.equal(compareModel([example('card-not-validated.json')])[0].showForecast, true);
});

test('explanation button follows explain.available', () => {
  assert.equal(panelModel({ ...place(), explain: { available: false, price_rub: null } }).explain, false);
  assert.equal(panelModel(example('card-validated.json')).explain, true);
});

test('map tone is neutral for neutral points', () => {
  assert.equal(toneOf([{ kind: 'competitor', effect: 'neutral' }], 'competitor'), 'neutral');
  assert.equal(toneOf([{ kind: 'competitor', effect: 'minus' }], 'competitor'), 'minus');
  assert.equal(toneOf([{ kind: 'metro', effect: 'plus' }], 'metro'), 'plus');
});

test('street icon exists', () => assert.ok(ICONS.includes('street')));

test('contract examples name the real building, not an invented one', () => {
  for (const name of ['card-validated.json', 'card-not-validated.json', 'card-place.json']) {
    const { point } = example(name);
    assert.ok(Math.abs(point.lat - 55.8455882) < 1e-4 && Math.abs(point.lon - 37.3556392) < 1e-4, name);
    if (name === 'card-place.json') continue; // сервер здания не знает
    assert.equal(point.building.osm, 'way/31543627', name);
    assert.equal(point.building.unom, '51504', name);
  }
});

test('estimated flows without people per hour: relative bars, no numbers, the label always on', () => {
  const card = place();
  assert.equal(card.flows.status, 'estimate');
  assert.ok(card.flows.periods.every((p) => p.value === null && p.low === null && p.high === null));
  const f = panelModel(card).flows;
  assert.equal(f.label, 'оценка по окружению, не замер');
  assert.equal(f.numbers, null);
  assert.deepEqual(f.bars.map((b) => [b.id, b.hours]), [['morning', '07-10'], ['day', '12-15'], ['evening', '17-20']]);
  assert.ok(f.bars.every((b) => b.rel > 0 && b.rel < 1), JSON.stringify(f.bars.map((b) => b.rel)));
});

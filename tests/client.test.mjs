import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient, ApiError } from '../api/client.mjs';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { example } from './contract.mjs';

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });

test('real API: card posts to base/v1/card without hints', async () => {
  const calls = [];
  const client = createClient('https://api.example/', async (url, init) => { calls.push([url, init]); return reply(200, example('card-validated.json')); });
  const request = { point: { lat: 55.8, lon: 37.4 }, building: null, params: example('parse-response.json').params };
  const card = await client.card(request, { roads: [1, 2, 3] });
  assert.equal(card.schema, 'locaction.card/1');
  assert.equal(calls[0][0], 'https://api.example/v1/card');
  assert.equal(calls[0][1].method, 'POST');
  assert.deepEqual(JSON.parse(calls[0][1].body), request);
});

test('real API: server error becomes ApiError with code and message', async () => {
  const client = createClient('https://api.example', async () => reply(422, { error: { code: 'out_of_area', message: 'Пока считаем только Москву' } }));
  await assert.rejects(client.card({}), (e) => e instanceof ApiError && e.code === 'out_of_area' && e.message === 'Пока считаем только Москву');
});

test('real API: network failure becomes ApiError network', async () => {
  const client = createClient('https://api.example', async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(client.parse('кофейня'), (e) => e instanceof ApiError && e.code === 'network');
});

test('real API: explain sends card_id and rejects invented numbers', async () => {
  const card = example('card-validated.json');
  const bad = example('explain-response.json');
  bad.strengths[0].text += ' Выручка 900 000 ₽.';
  let sent;
  const client = createClient('https://api.example', async (url, init) => { sent = JSON.parse(init.body); return reply(200, bad); });
  await assert.rejects(client.explain(card), (e) => e.code === 'llm_failed');
  assert.deepEqual(sent, { card_id: card.card_id });
});

test('stub base uses the built-in stub', async () => {
  const client = createClient('stub', async () => assert.fail('fetch must not be called'));
  const { params } = await client.parse('аптека');
  assert.equal(params.category_id, 'retail.pharmacy');
});

test('real API: hanging server times out as network error', async () => {
  const client = createClient('https://api.example', () => new Promise(() => {}), { timeoutMs: 50 });
  const t0 = Date.now();
  await assert.rejects(client.card({}), (e) => e.code === 'network');
  assert.ok(Date.now() - t0 < 1000);
});

// --- CARD_BASE: карточка с настоящего сервера, остальное решает API_BASE ---
const request = () => ({ point: { lat: 55.8455882, lon: 37.3556392 }, building: { osm: 'way/31543627', unom: null }, params: example('parse-response.json').params });

test('CARD_BASE sends only the card to its server; parse and explain stay in the stub', async () => {
  const calls = [];
  const client = createClient('stub', async (url, init) => { calls.push([url, init]); return reply(200, example('card-place.json')); }, { cardBase: '/api' });
  const card = await client.card({ ...request(), extra: 1 }, { roads: [1], address: 'секрет', startedAt: 1 });
  assert.equal(card.engine.kind, 'place_v1');
  assert.equal((await client.parse('аптека')).params.category_id, 'retail.pharmacy');
  assert.equal((await client.explain(example('card-not-validated.json'))).schema, 'locaction.explain/1');
  assert.deepEqual(calls.map(([url]) => url), ['/api/v1/card']);
  assert.equal(calls[0][1].method, 'POST');
  assert.equal(calls[0][1].headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0][1].body), request());
});

test('CARD_BASE beats API_BASE for the card in server mode, the rest goes to API_BASE', async () => {
  const urls = [];
  const client = createClient('https://api.example', async (url) => {
    urls.push(url);
    return reply(200, url.endsWith('/card') ? example('card-place.json') : url.endsWith('/parse') ? example('parse-response.json') : example('explain-response.json'));
  }, { cardBase: 'http://127.0.0.1:8765/api/' });
  await client.card(request());
  await client.parse('аптека');
  await client.explain(example('card-validated.json'));
  assert.deepEqual(urls, ['http://127.0.0.1:8765/api/v1/card', 'https://api.example/v1/parse', 'https://api.example/v1/explain']);
});

for (const [status, code, message] of [[422, 'out_of_area', 'Пока считаем только Москву'], [400, 'bad_params', 'Выберите тип бизнеса'], [500, 'internal', 'Не получилось посчитать']]) {
  test(`CARD_BASE passes server error ${code}`, async () => {
    const client = createClient('stub', async () => reply(status, { error: { code, message } }), { cardBase: '/api' });
    await assert.rejects(client.card(request()), (e) => e instanceof ApiError && e.code === code && e.message === message);
  });
}

test('CARD_BASE: no JSON, no network and a hanging server end in a readable error', async () => {
  const html = async () => ({ ok: false, status: 502, json: async () => { throw new SyntaxError('<html>'); } });
  const cases = [[html, 'internal'], [async () => { throw new TypeError('Failed to fetch'); }, 'network'], [() => new Promise(() => {}), 'network'],
    [async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } }), 'internal']];
  for (const [fetchImpl, code] of cases) {
    const client = createClient('stub', fetchImpl, { cardBase: '/api', timeoutMs: 50 });
    await assert.rejects(client.card(request()), (e) => e instanceof ApiError && e.code === code && /[а-я]/.test(e.message));
  }
});

test('without CARD_BASE the stub counts the card itself', async () => {
  const client = createClient('stub', async () => assert.fail('fetch must not be called'), { cardBase: null });
  await assert.rejects(client.card({ ...request(), point: { lat: 59.93, lon: 30.31 } }, {}), (e) => e.code === 'out_of_area');
});

// Локальный сервер (ch place serve) заменяет эту строку текстом: она должна стоять ровно один раз и ровно так.
const LINE = 'export const CARD_BASE = null;';
test('config keeps the exact CARD_BASE line and stays on the stub', () => {
  const lines = readFileSync('config.mjs', 'utf8').split(/\r?\n/);
  assert.equal(lines.filter((l) => l === LINE).length, 1);
  assert.equal(readFileSync('config.mjs', 'utf8').split(LINE).length, 2);
  assert.ok(lines.includes("export const API_BASE = 'stub';"));
});

test('the page client really uses the replaced line', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locaction-cardbase-'));
  mkdirSync(join(dir, 'api'));
  cpSync('api', join(dir, 'api'), { recursive: true });
  writeFileSync(join(dir, 'config.mjs'), readFileSync('config.mjs', 'utf8').replace(LINE, "export const CARD_BASE = '/api';"));
  const urls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => { urls.push(url); return reply(200, example('card-place.json')); };
  try {
    const page = await import(pathToFileURL(join(dir, 'api/client.mjs')).href);
    assert.equal((await page.card(request(), {})).engine.kind, 'place_v1');
  } finally {
    globalThis.fetch = original;
  }
  assert.deepEqual(urls, ['/api/v1/card']);
});

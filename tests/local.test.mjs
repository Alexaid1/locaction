import test from 'node:test';
import assert from 'node:assert/strict';
import { localWanted, probeLocal, LOCAL_FLAG } from '../api/local.mjs';
import { createClient, ApiError } from '../api/client.mjs';
import { heroNote, LOCAL_NOTE, LOCAL_MISSING_NOTE, OPEN_NOTE } from '../app/unavailable.mjs';

const memory = (start = {}) => {
  const data = { ...start };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; } };
};
const reply = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });

// --- кто просит расчёт на этом компьютере: только тот, кто сам написал ?local ---
test('local calculation is off for ordinary visitors: no probe, no prompt about the local network', () => {
  assert.equal(localWanted('', memory()), false);
  assert.equal(localWanted('?x=1', memory()), false);
});

test('?local turns it on and remembers it; ?local=0 turns it off', () => {
  const storage = memory();
  assert.equal(localWanted('?local', storage), true);
  assert.equal(storage.data[LOCAL_FLAG], '1');
  assert.equal(localWanted('', storage), true);
  assert.equal(localWanted('?local=0', storage), false);
  assert.equal(LOCAL_FLAG in storage.data, false);
  assert.equal(localWanted('', storage), false);
});

test('a browser without storage still honours ?local for this visit', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  assert.equal(localWanted('?local', broken), true);
  assert.equal(localWanted('', broken), false);
});

// --- сервер на ноутбуке отвечает на health ---
test('probe asks /api/v1/health and accepts only our engine', async () => {
  const urls = [];
  const ok = async (url) => { urls.push(url); return reply(200, { ok: true, engine: 'locaction.place' }); };
  assert.equal(await probeLocal('http://127.0.0.1:8765', ok), true);
  assert.deepEqual(urls, ['http://127.0.0.1:8765/api/v1/health']);
  assert.equal(await probeLocal('http://127.0.0.1:8765', async () => reply(200, { ok: true, engine: 'other' })), false);
  assert.equal(await probeLocal('http://127.0.0.1:8765', async () => reply(200, { ok: false })), false);
  assert.equal(await probeLocal('http://127.0.0.1:8765', async () => reply(403, { error: {} })), false);
  assert.equal(await probeLocal('http://127.0.0.1:8765', async () => { throw new TypeError('Failed to fetch'); }), false);
});

test('probe gives up on a silent port quickly', async () => {
  const t0 = Date.now();
  assert.equal(await probeLocal('http://127.0.0.1:8765', () => new Promise(() => {}), 50), false);
  assert.ok(Date.now() - t0 < 1000);
});

// --- карточка и отчёт идут на локальный сервер ---
const request = () => ({ point: { lat: 55.76, lon: 37.64 }, building: null, params: { schema: 'locaction.params/1', category_id: 'food.coffee', source: 'form', missing: [] } });

test('report posts the point, the params and the address to cardBase/v1/report and returns the page text', async () => {
  const calls = [];
  const client = createClient('stub', async (url, init) => { calls.push([url, JSON.parse(init.body)]); return reply(200, '<h1>Отчёт</h1>'); }, { cardBase: 'http://127.0.0.1:8765/api' });
  assert.equal(await client.report(request(), 'Мясницкая улица, 40 с1'), '<h1>Отчёт</h1>');
  assert.equal(calls[0][0], 'http://127.0.0.1:8765/api/v1/report');
  assert.deepEqual(calls[0][1], { point: request().point, params: request().params, address: 'Мясницкая улица, 40 с1' });
});

test('report: server error keeps its code, no server is a readable network error', async () => {
  const failing = createClient('stub', async () => reply(500, { error: { code: 'internal', message: 'Не получилось собрать отчёт' } }), { cardBase: '/api' });
  await assert.rejects(failing.report(request(), 'а'), (e) => e instanceof ApiError && e.code === 'internal' && e.message === 'Не получилось собрать отчёт');
  const silent = createClient('stub', async () => { throw new TypeError('Failed to fetch'); }, { cardBase: '/api' });
  await assert.rejects(silent.report(request(), 'а'), (e) => e.code === 'network' && /[а-я]/.test(e.message));
});

test('without a calculation server there is no report', () => {
  assert.equal(createClient('stub', undefined, { cardBase: null }).report, undefined);
});

test('a lost local server is explained with the command to start it', async () => {
  const client = createClient('stub', async () => { throw new TypeError('Failed to fetch'); }, { cardBase: 'http://127.0.0.1:8765/api', localHint: true });
  await assert.rejects(client.card(request()), (e) => e.code === 'network' && /ch place serve --api-only/.test(e.message));
  const plain = createClient('stub', async () => { throw new TypeError('Failed to fetch'); }, { cardBase: '/api' });
  await assert.rejects(plain.card(request()), (e) => !/ch place/.test(e.message));
});

// --- подпись на главной ---
test('hero note says which mode the visitor is in', () => {
  assert.equal(heroNote({ canCalculate: false, localWanted: false }), OPEN_NOTE);
  assert.equal(heroNote({ canCalculate: false, localWanted: true }), LOCAL_MISSING_NOTE);
  assert.equal(heroNote({ canCalculate: true, localFound: true }), LOCAL_NOTE);
  assert.equal(heroNote({ canCalculate: true, localFound: false }), null);
  assert.match(LOCAL_MISSING_NOTE, /ch place serve --api-only/);
});

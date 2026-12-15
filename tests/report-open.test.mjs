import test from 'node:test';
import assert from 'node:assert/strict';
import { openReport } from '../app/report-open.mjs';

const request = { point: { lat: 55.76, lon: 37.64 }, params: { category_id: 'food.coffee' } };
const fakes = () => {
  const win = { location: { href: 'about:blank' }, closed: false, close() { this.closed = true; } };
  const log = [];
  return { win, log, open: (url) => { log.push(['open', url]); return win; }, blobUrl: (html) => { log.push(['blob', html]); return 'blob:report-1'; } };
};

test('the window is opened at once (before the wait) and then shows the report page', async () => {
  const { win, log, open, blobUrl } = fakes();
  const report = async (req, address) => { log.push(['report', address]); return '<h1>Отчёт</h1>'; };
  await openReport({ report, request, address: 'Мясницкая улица, 40 с1', open, blobUrl });
  assert.deepEqual(log.map((x) => x[0]), ['open', 'report', 'blob']);
  assert.equal(win.location.href, 'blob:report-1');
  assert.equal(win.closed, false);
});

test('a failed report closes the empty window and passes the error on', async () => {
  const { win, open, blobUrl } = fakes();
  const boom = new Error('Сервер расчёта на этом компьютере не отвечает');
  await assert.rejects(openReport({ report: async () => { throw boom; }, request, address: 'а', open, blobUrl }), (e) => e === boom);
  assert.equal(win.closed, true);
});

test('a blocked pop-up is explained, nothing is calculated', async () => {
  let asked = false;
  await assert.rejects(openReport({ report: async () => { asked = true; return ''; }, request, address: 'а', open: () => null, blobUrl: () => '' }),
    (e) => /окн/.test(e.message));
  assert.equal(asked, false);
});

test('no address - the report says so instead of an empty title', async () => {
  const { open, blobUrl } = fakes();
  let sent;
  await openReport({ report: async (req, address) => { sent = address; return 'x'; }, request, address: null, open, blobUrl });
  assert.equal(sent, 'Точка на карте');
});

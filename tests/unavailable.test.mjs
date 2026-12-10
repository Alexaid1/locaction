// Открытая версия без сервера расчёта: вместо выдуманной оценки - честное «пока недоступно».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canCalculate } from '../api/client.mjs';
import { OPEN_NOTE, unavailableHtml } from '../app/unavailable.mjs';

test('without a calculation server the site does not calculate', () => {
  assert.equal(canCalculate('stub', null), false);
  assert.equal(canCalculate('stub', '/api'), true);
  assert.equal(canCalculate('https://api.example.test', null), true);
});

test('the panel says the address is not available and leads to the example or another point', () => {
  const html = unavailableHtml('Мясницкая улица, 1');
  assert.match(html, /Мясницкая улица, 1/);
  assert.match(html, /пока недоступен/);
  assert.match(html, /data-action="example"/);
  assert.match(html, /data-action="step-map"/);
  assert.doesNotMatch(html, /из 100|Оценка/);
});

test('address from the map cannot inject markup', () => {
  const html = unavailableHtml('<img src=x onerror=alert(1)>');
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img/);
});

test('the home page note says what the open version can do', () => {
  assert.match(OPEN_NOTE, /только для примера на Мясницкой/);
});

// Источники и оговорки видны в карточке: лицензии требуют назвать, откуда данные.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { panelModel } from '../app/panel-model.mjs';

const card = () => JSON.parse(readFileSync('examples/myasnitskaya-40.json', 'utf8'));

test('every source of the card is named with its date and licence when known', () => {
  const { sources } = panelModel(card());
  assert.equal(sources.length, card().sources.length);
  assert.equal(sources[0], '© участники OpenStreetMap - данные на 27.11.2026, лицензия ODbL 1.0');
  assert.ok(sources.some((s) => s.startsWith('data.mos.ru: пассажиропоток') && !s.includes('лицензия')), sources.join(' | '));
  assert.equal(sources.at(-1), 'GHS-POP R2023A (JRC), эпоха 2025 - данные на 2025, лицензия CC BY 4.0');
});

test('limits of the card are passed through as they are', () => {
  assert.deepEqual(panelModel(card()).limits, card().limits);
});

test('a card without sources or limits does not break the panel', () => {
  const bare = card();
  delete bare.sources;
  delete bare.limits;
  const m = panelModel(bare);
  assert.deepEqual([m.sources, m.limits], [[], []]);
});

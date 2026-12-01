import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// Страница открывает десятки соединений разом; с очередью по умолчанию (5) часть из них получала отказ.
// От PreviewHandler наследует локальный сервер карточки (ch place serve).
test('local preview server accepts a burst of connections and keeps its handler name', () => {
  const code = "import sys; sys.path.insert(0, 'tools'); import preview; print(preview.PreviewServer.request_queue_size, preview.PreviewHandler.__name__)";
  const [queue, handler] = execFileSync('python', ['-c', code], { encoding: 'utf8' }).trim().split(' ');
  assert.ok(Number(queue) >= 128, queue);
  assert.equal(handler, 'PreviewHandler');
});

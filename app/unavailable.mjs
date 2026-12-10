// Открытая версия без сервера расчёта: что показать вместо анкеты и карточки. Без DOM.
import { icon } from './icons.mjs';

export const OPEN_NOTE = 'Это открытая версия: готовый расчёт есть только для примера на Мясницкой.';

const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);

export function unavailableHtml(address) {
  return `
    <div class="q">
      <h2 class="q-title">Этот адрес<br>пока не считаем</h2>
      <p class="meta q-address">${icon('pin', 16)}<span>${esc(address)}</span></p>
      <p>Расчёт для него в открытой версии пока недоступен. Готовый расчёт можно посмотреть на трёх адресах на Мясницкой.</p>
      <div class="q-submit">
        <button type="button" class="button secondary" data-action="step-map"><span>Другая точка</span></button>
        <button type="button" class="button primary" data-action="example">${icon('arrow', 20)}<span>Открыть пример</span></button>
      </div>
    </div>`;
}

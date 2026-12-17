// Панель карточки поверх 3D-карты: оценка, прогноз, потоки, показатели, действия.
import { icon } from './icons.mjs';
import { panelModel } from './panel-model.mjs';
import { animate } from './map-view.mjs';

const esc = (text) => String(text ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const RING = 2 * Math.PI * 52;

function forecastHtml(f) {
  if (!f) return '';
  if (f.kind === 'validated') {
    return `
      <div class="fc">
        <p class="fc-label">${icon('clock', 18)}Проработает год</p>
        <p class="fc-value"><strong data-count="${f.pct}">0</strong><span>%</span></p>
        <div class="fc-bar" role="img" aria-label="Интервал ${f.low}-${f.high}%, в среднем по городу ${f.city ?? '-'}%">
          <span class="fc-band" style="--a:${f.low}%; --b:${f.high}%"></span>
          <span class="fc-mark" style="--p:${f.pct}%"></span>
          ${f.city === null ? '' : `<span class="fc-city" style="--p:${f.city}%"><em>город ${f.city}%</em></span>`}
        </div>
        <p class="fc-note">${f.low}-${f.high}% - интервал</p>
      </div>`;
  }
  return `
    <div class="fc fc-pending">
      <p class="fc-label">${icon('clock', 18)}Прогноз на год</p>
      <p class="fc-wait">Пока недоступен</p>
      <p class="fc-note">${esc(f.message)}</p>
    </div>`;
}

const ORIGIN_TONES = { residents_transit: 'a', residents_shops: 'b', metro_passengers: 'c' };

// «Откуда идут люди»: цветная полоса долей и список. По блоку на период, показывается выбранный.
function originsHtml(origins, label) {
  return `<div class="flow-origins" aria-label="${esc(label)}">
    <h4>Откуда идут люди</h4>
    ${Object.entries(origins).map(([period, list], i) => `
      <div class="origins-period" data-origins="${period}" ${i ? 'hidden' : ''}>
        <div class="origins-bar" role="img" aria-label="${esc(list.map((o) => `${o.label} ${o.pct}%`).join(', '))}">
          ${list.map((o) => `<span data-tone="${ORIGIN_TONES[o.id] ?? 'a'}" style="--w:${o.pct}%"></span>`).join('')}
        </div>
        <ul>${list.map((o) => `<li><i data-tone="${ORIGIN_TONES[o.id] ?? 'a'}"></i><span>${esc(o.label)}</span><b>${o.pct}%</b></li>`).join('')}</ul>
      </div>`).join('')}
    <p class="fc-note">Доли на самой людной улице перед точкой. Расчёт по допущениям о маршрутах, не замер.</p>
  </div>`;
}

// «Самые людные улицы рядом»: названия из карты, полоска - людность относительно самого людного места карточки.
export function streetsHtml(streets, current = Object.keys(streets)[0]) {
  return `<div class="flow-streets">
    <h4>Самые людные улицы в 5 минутах</h4>
    ${Object.entries(streets).map(([period, list]) => `
      <ol class="streets-period" data-streets="${period}" ${period === current ? '' : 'hidden'}>
        ${list.length ? list.map((s) => `<li><span>${esc(s.name)}${s.front ? ' <small>у вашей точки</small>' : ''}</span><i class="street-bar"><b style="--w:${Math.round(s.level * 100)}%"></b></i></li>`).join('')
    : '<li class="street-none">В это время названных улиц с заметным потоком нет</li>'}
      </ol>`).join('')}
  </div>`;
}

export function mountResultPanel(root, card, handlers, extra = {}) {
  const m = panelModel(card, extra);
  root.innerHTML = `
    <div class="rp" data-sheet="peek">
      <button class="rp-handle" type="button" data-action="sheet" aria-label="Свернуть или развернуть карточку"><span></span></button>
      ${m.banner ? `<p class="rp-banner">${icon('warning', 16)}${esc(m.banner)}</p>` : ''}
      <header class="rp-head">
        <h2 class="rp-title">${esc(m.title)}</h2>
        <p class="meta">${esc(m.subtitle)}</p>
      </header>
      ${!m.score && !m.forecast ? '' : `<section class="rp-top ${m.score ? '' : 'rp-top-single'}">
        ${!m.score ? '' : `<div class="score" role="img" aria-label="Оценка места ${m.score.value} из 100">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle class="score-track" cx="60" cy="60" r="52"/>
            <circle class="score-fill" cx="60" cy="60" r="52" stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/>
          </svg>
          <p class="score-num"><strong data-count="${Math.round(m.score.value)}">0</strong><span>из 100</span></p>
          <p class="score-label">Оценка места</p>
        </div>`}
        ${forecastHtml(m.forecast)}
      </section>`}
      ${!m.flows ? '' : `<section class="rp-flows">
        <div class="rp-h">
          <h3>${icon('flow', 18)}Поток мимо</h3>
          <span class="tag-estimate">${esc(m.flows.label)}</span>
        </div>
        <div class="periods" role="radiogroup" aria-label="Время суток">
          ${m.flows.bars.map((b, i) => `
            <button type="button" class="period" role="radio" aria-checked="${i === 0}" data-period="${b.id}">
              ${icon(b.icon, 20)}<span class="period-name">${b.label}</span><span class="period-hours">${b.hours}</span>
              <span class="period-bar"><span style="--w:${Math.round(b.rel * 100)}%"></span></span>
              ${b.text ? `<span class="period-share">${b.text}</span>` : ''}
            </button>`).join('')}
        </div>
        <div class="flow-legend" aria-hidden="true"><span>людей меньше</span><i></i><span>больше</span></div>
        <p class="fc-note">${esc(m.flows.note)}</p>
        ${m.flows.origins ? originsHtml(m.flows.origins, m.flows.label) : ''}
        ${m.flows.streets ? streetsHtml(m.flows.streets) : ''}
        ${handlers.onMotion ? `<button type="button" class="chip flow-motion" data-action="motion" aria-pressed="false">Показать движение людей</button>` : ''}
        ${m.flows.numbers ? `<p class="fc-note">${esc(m.flows.numbers)}</p>` : ''}
      </section>`}
      <section class="rp-rows">
        <h3>${icon('pin', 18)}Что вокруг</h3>
        <ul>
          ${m.rows.map((r, i) => `
            <li class="row" tabindex="0" style="--i:${i}" data-indicator="${r.id}" data-effect="${r.effect}">
              <span class="row-icon">${icon(r.icon, 20)}</span>
              <span class="row-label">${esc(r.label)}${r.zone ? `<small>${esc(r.zone)}</small>` : ''}</span>
              <span class="row-value">${esc(r.value)}</span>
              ${r.share || r.note ? `<span class="row-more">${esc(r.share ?? r.note)}</span>` : ''}
              ${r.bar === null ? '' : `<span class="row-bar" title="Лучше, чем у ${Math.round(r.bar * 100)}% точек Москвы"><span style="--w:${Math.round(r.bar * 100)}%"></span></span>`}
            </li>`).join('')}
        </ul>
        <p class="fc-note">${esc(m.footnote)}</p>
        <p class="fc-note rp-credit"><a href="https://www.openstreetmap.org/copyright">© участники OpenStreetMap</a></p>
      </section>
      ${!m.limits.length && !m.sources.length ? '' : `<section class="rp-sources">
        ${!m.limits.length ? '' : `<h3>Чего эти числа не говорят</h3><ul>${m.limits.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`}
        ${!m.sources.length ? '' : `<h3>Откуда данные</h3><ul>${m.sources.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`}
      </section>`}
      <section class="rp-explain" hidden></section>
      <footer class="rp-actions">
        ${m.explain ? `<button type="button" class="button primary" data-action="explain">${icon('ai', 20)}<span>Разбор от ИИ</span></button>` : ''}
        <button type="button" class="button ${m.explain ? 'secondary' : 'primary'}" data-action="add-compare" title="Добавить к сравнению">${icon('compare', 20)}<span>Сравнить</span></button>
        ${handlers.onReport ? `<button type="button" class="icon-button" data-action="report" aria-label="Отчёт для отправки" title="Отчёт для отправки: страница, из неё можно сохранить PDF">${icon('report', 20)}</button>` : ''}
        <button type="button" class="icon-button" data-action="print" aria-label="Сохранить PDF" title="Сохранить PDF">${icon('print', 20)}</button>
        <button type="button" class="icon-button" data-action="new-point" aria-label="Выбрать другую точку" title="Выбрать другую точку">${icon('pin', 20)}</button>
      </footer>
    </div>`;

  const panel = root.querySelector('.rp');
  const fill = root.querySelector('.score-fill');
  animate(900, (t) => {
    const e = 1 - (1 - t) ** 3;
    fill?.setAttribute('stroke-dashoffset', String(RING * (1 - m.score.ring * e)));
    root.querySelectorAll('[data-count]').forEach((el) => { el.textContent = String(Math.round(Number(el.dataset.count) * e)); });
  });

  root.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.period) {
      root.querySelectorAll('.period').forEach((p) => p.setAttribute('aria-checked', String(p === button)));
      handlers.onPeriod?.(button.dataset.period);
      root.querySelectorAll('[data-origins], [data-streets]').forEach((block) => { block.hidden = (block.dataset.origins ?? block.dataset.streets) !== button.dataset.period; });
    }
    const action = button.dataset.action;
    if (action === 'sheet') panel.dataset.sheet = panel.dataset.sheet === 'full' ? 'peek' : 'full';
    if (action === 'explain') handlers.onExplain?.(root.querySelector('.rp-explain'), button);
    if (action === 'add-compare') handlers.onCompare?.(button);
    if (action === 'print') handlers.onPrint?.();
    if (action === 'motion') {
      const on = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(on));
      button.textContent = on ? 'Скрыть движение людей' : 'Показать движение людей';
      handlers.onMotion?.(on);
    }
    if (action === 'report') handlers.onReport?.(button);
    if (action === 'new-point') handlers.onNew?.();
  });
  const hover = (event) => {
    const row = event.target.closest('[data-indicator]');
    handlers.onHighlight?.(row?.dataset.indicator ?? null);
  };
  root.addEventListener('pointerover', hover);
  root.addEventListener('focusin', hover);
  root.addEventListener('pointerleave', () => handlers.onHighlight?.(null));
  // Дороги карты пришли позже карточки: достраиваем блок улиц на месте.
  const setRoads = (roads) => {
    const streets = panelModel(card, { roads }).flows.streets;
    if (!streets || !root.isConnected) return;
    const current = root.querySelector('.period[aria-checked="true"]')?.dataset.period;
    const holder = document.createElement('div');
    holder.innerHTML = streetsHtml(streets, current);
    const block = holder.firstElementChild;
    const old = root.querySelector('.flow-streets');
    if (old) old.replaceWith(block);
    else (root.querySelector('.flow-motion') ?? root.querySelector('.rp-flows'))?.before(block);
  };
  return { model: m, setRoads };
}

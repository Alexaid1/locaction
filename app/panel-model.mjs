// Карточка → то, что показывает панель результата. Без DOM.
import { categoryById } from '../api/stub/osm-categories.mjs';
import { localIntensity } from '../api/stub/flows.mjs';
import { quieterShare } from './flow-share.mjs';
import { busiestStreets } from './busy-streets.mjs';
import { FORMATS } from './form-model.mjs';
import { formatInt, indicatorValue, shareBelowText, ZONE_LABEL } from './format.mjs';

const pct = (share) => Math.round(share * 100);

export const PERIODS = [
  { id: 'morning', label: 'Утро', icon: 'morning' },
  { id: 'day', label: 'День', icon: 'day' },
  { id: 'evening', label: 'Вечер', icon: 'evening' },
];

const KINDS = [
  [/^metro/, ['metro']],
  [/^(competitors|osm_same|mos_food_same)/, ['competitor']],
  [/^stops/, ['stop']],
  [/^(offices|office)/, ['office']],
  [/^(attractors|anchor)/, ['anchor']],
  [/^university/, ['university']],
];

export function kindsFor(indicatorId) {
  return KINDS.find(([pattern]) => pattern.test(indicatorId))?.[1] ?? [];
}

// unavailable - прогноза в этой карточке нет совсем, блок не показываем; not_validated - модель ещё проверяется.
function forecastModel(forecast) {
  if (forecast.status === 'unavailable') return null;
  if (forecast.status === 'validated' && forecast.probability !== null) {
    const base = forecast.baseline?.category ?? forecast.baseline?.city ?? null;
    return { kind: 'validated', pct: pct(forecast.probability), low: pct(forecast.interval?.low ?? forecast.probability),
      high: pct(forecast.interval?.high ?? forecast.probability), city: base === null ? null : pct(base) };
  }
  return { kind: 'pending', message: forecast.message ?? 'Прогноз появится, когда модель пройдёт проверку' };
}

const BAR_NOTE = 'Полоска - поток у точки по сравнению с улицами рядом. Время суток меняет цвет улиц на карте.';
const SHARE_NOTE = 'Процент - сколько проходов в 800 м вокруг тише, чем улица у точки. Время суток меняет цвет улиц на карте.';

// Доли источников по периодам: проценты, крупные первыми, меньше 1% не показываем.
function originsModel(origins) {
  if (!origins?.length) return null;
  return Object.fromEntries(PERIODS.map(({ id }) => [id, origins
    .map((o) => ({ id: o.id, label: o.label, pct: pct(o.shares[id] ?? 0) }))
    .filter((o) => o.pct >= 1)
    .sort((a, b) => b.pct - a.pct)]));
}

const STREET_RADIUS_M = 300; // пять минут пешком: дальше улицы владельцу точки уже ни о чём не говорят

function streetsModel(flows, roads, point) {
  if (!roads?.length || !flows.segments?.features?.length) return null;
  const streets = Object.fromEntries(PERIODS.map(({ id }) => [id, busiestStreets(flows.segments, roads, id, 3, { point, radius: STREET_RADIUS_M })]));
  return Object.values(streets).some((list) => list.length) ? streets : null;
}

function flowsModel(card, { roads } = {}) {
  const { flows } = card;
  if (flows.status === 'unavailable') return null;
  let rel;
  let numbers = null;
  let share = false;
  if (flows.status === 'estimate' && flows.periods.some((p) => p.value !== null)) {
    const top = Math.max(...flows.periods.map((p) => p.value ?? 0)) || 1;
    rel = Object.fromEntries(flows.periods.map((p) => [p.id, (p.value ?? 0) / top]));
    const morning = flows.periods.find((p) => p.id === 'morning');
    if (morning?.low !== null && morning?.high !== null) numbers = `≈ ${formatInt(morning.low)}-${formatInt(morning.high)} чел./ч утром`;
  } else if (flows.status === 'estimate') {
    rel = quieterShare(flows.segments, card.point);
    if (!rel) return null;
    share = true;
  } else {
    rel = localIntensity(flows.segments, card.point);
  }
  return {
    status: flows.status,
    label: flows.label,
    numbers,
    note: share ? SHARE_NOTE : BAR_NOTE,
    origins: flows.status === 'estimate' ? originsModel(flows.origins) : null,
    streets: flows.status === 'estimate' ? streetsModel(flows, roads, card.point) : null,
    bars: PERIODS.map((p) => {
      const value = Math.max(0, Math.min(1, rel[p.id] ?? 0));
      return { ...p, hours: flows.periods.find((x) => x.id === p.id)?.hours ?? '', rel: value, text: share ? `${Math.floor(value * 100)}%` : null };
    }),
  };
}

// Сервер может назвать зону прямо в подписи («Конкуренты, 5 минут пешком») - второй раз её не пишем.
const zoneOf = (i) => (/минут/.test(i.label) ? '' : ZONE_LABEL[i.zone] ?? '');
const hasData = (i) => Boolean(i.text) || (i.value !== null && i.value !== undefined);

function footnoteOf(card, method) {
  if (card.engine.kind === 'place_v1') return 'Показатели описывают место на сегодня, без оценки, хорошо это или плохо.';
  return `Красное мешает, зелёное помогает. Расчёт: ${method}.`;
}

const dayOf = (asOf) => String(asOf).replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3.$2.$1');

// «Название - данные на дату, лицензия X»: чего не знаем, то не пишем.
function sourceLine({ name, as_of: asOf, license }) {
  const facts = [asOf ? `данные на ${dayOf(asOf)}` : null, license ? `лицензия ${license}` : null].filter(Boolean);
  return facts.length ? `${name} - ${facts.join(', ')}` : name;
}

export function panelModel(card, extra = {}) {
  const category = categoryById.get(card.params.category_id);
  const format = FORMATS.find(([id]) => id === card.params.format)?.[1];
  const banner = card.engine.version === 'preview-validated' ? 'Пример состояния: прогноз не настоящий'
    : card.engine.kind === 'stub' ? 'Примерные данные' : null;
  const score = card.place.score;
  const method = score?.method === 'model_v1' ? 'модель LOCACTION' : 'демо-индекс v2';
  return {
    title: card.point.address ?? 'Точка на карте',
    subtitle: [category?.label, format?.toLowerCase()].filter(Boolean).join(', '),
    banner,
    score: score ? { value: score.value, ring: score.value / 100, percentile: score.percentile_city } : null,
    footnote: footnoteOf(card, method),
    explain: card.explain.available,
    forecast: forecastModel(card.forecast),
    flows: flowsModel(card, extra),
    sources: (card.sources ?? []).map(sourceLine),
    limits: card.limits ?? [],
    rows:card.place.indicators.map((i) => ({
      id: i.id, icon: i.icon, label: i.label, value: indicatorValue(i), zone: zoneOf(i),
      bar: i.percentile_city === null ? null : i.percentile_city / 100, effect: i.effect, kinds: kindsFor(i.id),
      share: hasData(i) ? shareBelowText(i.share_below_city) : null, note: hasData(i) ? null : i.note ?? null,
    })),
  };
}

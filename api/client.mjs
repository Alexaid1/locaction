// Единственная граница интерфейса с сервером расчёта. Контракт: contract/README.md.
import { API_BASE, CARD_BASE, LOCAL_BASE } from '../config.mjs';
import { localWanted, probeLocal } from './local.mjs';
import { unknownNumbers } from './numbers.mjs';
import { ApiError } from './errors.mjs';

export { ApiError };

const MESSAGES = {
  network: 'Сервер недоступен. Проверьте интернет и попробуйте ещё раз.',
  internal: 'Не получилось посчитать. Попробуйте ещё раз.',
  llm_failed: 'Разбор сейчас недоступен.',
  localLost: 'Сервер расчёта на этом компьютере не отвечает. Запустите: ch place serve --api-only',
};

// Запрос к серверу расчёта: одна обработка ошибок и тайм-аута для всех адресов.
function poster(base, fetchImpl, timeoutMs, { text = false, networkMessage = MESSAGES.network } = {}) {
  const root = base.replace(/\/+$/, '');
  return async function post(path, body) {
    let response;
    let data;
    const controller = new AbortController();
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('timeout')); }, timeoutMs); });
    try {
      response = await Promise.race([fetchImpl(`${root}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      }), timeout]);
      data = await Promise.race([response.ok && text ? response.text() : response.json().catch(() => null), timeout]);
    } catch {
      throw new ApiError('network', networkMessage);
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      const { code = 'internal', message = MESSAGES.internal } = data?.error ?? {};
      throw new ApiError(code, message);
    }
    if (!data) throw new ApiError('internal', MESSAGES.internal);
    return data;
  };
}

// base - сервер или 'stub'; cardBase - отдельный адрес только для карточки (null - её считает base).
export function createClient(base, fetchImpl = (...args) => fetch(...args), { timeoutMs = 20000, cardBase = null, localHint = false } = {}) {
  let own;
  if (base === 'stub') {
    let stub;
    const load = () => (stub ??= import('./stub/index.mjs'));
    own = {
      parse: async (text) => (await load()).parse(text),
      card: async (request, hints) => (await load()).card(request, hints),
      explain: async (card) => (await load()).explain(card),
    };
  } else {
    const post = poster(base, fetchImpl, timeoutMs);
    own = {
      parse: (text) => post('/v1/parse', { text }),
      card: (request) => post('/v1/card', request),
      async explain(card) {
        const result = await post('/v1/explain', { card_id: card.card_id });
        if (unknownNumbers(result, card).length) throw new ApiError('llm_failed', MESSAGES.llm_failed);
        return result;
      },
    };
  }
  if (cardBase === null) return own;
  const networkMessage = localHint ? MESSAGES.localLost : MESSAGES.network;
  const post = poster(cardBase, fetchImpl, timeoutMs, { networkMessage });
  const postPage = poster(cardBase, fetchImpl, timeoutMs, { text: true, networkMessage });
  return {
    ...own,
    card: ({ point, building, params }) => post('/v1/card', { point, building, params }),
    // Страница отчёта: считает тот же сервер, что и карточку; без него отчёта нет.
    report: ({ point, params }, address) => postPage('/v1/report', { point, params, address }),
  };
}

// Настоящую карточку считает только сервер. Заглушка остаётся для разработки и тестов: её оценку не показываем.
export const canCalculate = (base, cardBase) => base !== 'stub' || cardBase !== null;

// Опубликованный сайт и сервер на ноутбуке автора: только если в адресе (или в памяти браузера) есть ?local.
const inPage = typeof location !== 'undefined';
export const LOCAL_WANTED = CARD_BASE === null && inPage && localWanted(location.search, (() => { try { return globalThis.localStorage; } catch { return null; } })());
export const LOCAL_FOUND = LOCAL_WANTED && await probeLocal(LOCAL_BASE);
const cardBase = LOCAL_FOUND ? `${LOCAL_BASE.replace(/\/+$/, '')}/api` : CARD_BASE;

export const CAN_CALCULATE = canCalculate(API_BASE, cardBase);

// Ноутбук считает карточку несколько секунд, а при занятом процессоре заметно дольше: ждём минуту, не 20 секунд.
const client = createClient(API_BASE, undefined, { cardBase, localHint: LOCAL_FOUND, ...(LOCAL_FOUND ? { timeoutMs: 60000 } : {}) });
export const { parse, card, explain, report } = client;

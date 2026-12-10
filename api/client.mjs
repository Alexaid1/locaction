// Единственная граница интерфейса с сервером расчёта. Контракт: contract/README.md.
import { API_BASE, CARD_BASE } from '../config.mjs';
import { unknownNumbers } from './numbers.mjs';
import { ApiError } from './errors.mjs';

export { ApiError };

const MESSAGES = {
  network: 'Сервер недоступен. Проверьте интернет и попробуйте ещё раз.',
  internal: 'Не получилось посчитать. Попробуйте ещё раз.',
  llm_failed: 'Разбор сейчас недоступен.',
};

// Запрос к серверу расчёта: одна обработка ошибок и тайм-аута для всех адресов.
function poster(base, fetchImpl, timeoutMs) {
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
      data = await Promise.race([response.json().catch(() => null), timeout]);
    } catch {
      throw new ApiError('network', MESSAGES.network);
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
export function createClient(base, fetchImpl = (...args) => fetch(...args), { timeoutMs = 20000, cardBase = null } = {}) {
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
  const post = poster(cardBase, fetchImpl, timeoutMs);
  return { ...own, card: ({ point, building, params }) => post('/v1/card', { point, building, params }) };
}

// Настоящую карточку считает только сервер. Заглушка остаётся для разработки и тестов: её оценку не показываем.
export const canCalculate = (base, cardBase) => base !== 'stub' || cardBase !== null;
export const CAN_CALCULATE = canCalculate(API_BASE, CARD_BASE);

const client = createClient(API_BASE, undefined, { cardBase: CARD_BASE });
export const { parse, card, explain } = client;

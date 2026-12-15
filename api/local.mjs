// Расчёт на этом компьютере для опубликованного сайта: страница с ?local ищет сервер `ch place serve --api-only`.
// Обычный посетитель ничего не ищет: иначе браузер спрашивал бы его про доступ к «устройствам в локальной сети».
export const LOCAL_FLAG = 'locaction.local';
export const LOCAL_ENGINE = 'locaction.place';

// ?local - включить и запомнить, ?local=0 - выключить и забыть. Нет хранилища - решает только адрес этого раза.
export function localWanted(search, storage) {
  const param = new URLSearchParams(search).get('local');
  const keep = (fn) => { try { return fn(); } catch { return null; } };
  if (param === '0') { keep(() => storage.removeItem(LOCAL_FLAG)); return false; }
  if (param !== null) { keep(() => storage.setItem(LOCAL_FLAG, '1')); return true; }
  return keep(() => storage.getItem(LOCAL_FLAG)) === '1';
}

// Отвечает ли по этому адресу наш сервер расчёта. Любая ошибка и молчание - «нет».
export async function probeLocal(base, fetchImpl = (...args) => fetch(...args), timeoutMs = 1500) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => { controller.abort(); resolve(null); }, timeoutMs); });
  try {
    const answer = await Promise.race([
      fetchImpl(`${base.replace(/\/+$/, '')}/api/v1/health`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null)).catch(() => null),
      timeout,
    ]);
    return answer?.ok === true && answer.engine === LOCAL_ENGINE;
  } finally {
    clearTimeout(timer);
  }
}

// Адрес сервера расчёта LOCACTION. 'stub' - встроенная заглушка (свой слой OSM map/poi/, демо-индекс v2).
// Для настоящего сервера впишите его адрес, например 'https://api.locaction.ru'. Контракт: contract/README.md.
export const API_BASE = 'stub';

// Отдельный адрес только для карточки. null - карточку считает API_BASE. Строку ниже подменяет локальный сервер
// (ch place serve из commercial-history), отдавая этот файл: не менять её вид, в репозитории всегда null.
export const CARD_BASE = null;

// Сервер расчёта на этом компьютере (ch place serve --api-only). Опубликованный сайт ищет его только по ?local в адресе.
export const LOCAL_BASE = 'http://127.0.0.1:8765';

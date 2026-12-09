// Пример с главной: три готовые карточки кофейни на Мясницкой (examples/, выгрузка сервера расчёта как есть).
// Работает без сервера: карточки берутся из файлов, адрес и здание дописываются отсюда (в выгрузке их нет).
import { fillPoint } from './card-point.mjs';
import { haversine } from './search.mjs';

export const EXAMPLE = {
  title: 'Пример: кофейня на Мясницкой',
  places: [
    { file: 'myasnitskaya-13.json', building: { osm: 'relation/10842713', unom: null, address: 'Мясницкая улица, 13 с1', kind: 'commercial' } },
    { file: 'myasnitskaya-24.json', building: { osm: 'relation/9240930', unom: null, address: 'Мясницкая улица, 24/7 с1', kind: 'residential' } },
    { file: 'myasnitskaya-40.json', building: { osm: 'way/31724125', unom: null, address: 'Мясницкая улица, 40 с1', kind: 'unknown' } },
  ],
};

const BASE = new URL('../examples/', import.meta.url);
let loaded = null;

export function loadExample(fetchImpl = (...args) => fetch(...args)) {
  loaded ??= Promise.all(EXAMPLE.places.map(async ({ file, building }) => {
    const response = await fetchImpl(new URL(file, BASE).href);
    if (!response.ok) throw new Error('Пример не загрузился. Попробуйте ещё раз.');
    return fillPoint(await response.json(), { building });
  })).catch((error) => { loaded = null; throw error; });
  return loaded;
}

// Карточка примера для точки (из ссылки или с экрана сравнения): в пределах 25 м от её координат.
export function exampleAt(cards, point, radius = 25) {
  return cards.find((card) => haversine(card.point.lon, card.point.lat, point.lon, point.lat) <= radius) ?? null;
}

export function pickOf(card) {
  const { lat, lon, address, building } = card.point;
  return { lngLat: { lat, lon }, building: building ? { ...building, address, footprint: null } : null, street: null, address };
}

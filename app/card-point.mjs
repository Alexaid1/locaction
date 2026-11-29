// Сервер расчёта знает координаты, но может не знать адрес и здание: дополняем тем, что выбрал пользователь.
// То, что сервер прислал сам, не перезаписываем.
const KINDS = ['residential', 'commercial', 'mixed', 'other', 'unknown'];

export function fillPoint(card, pick) {
  const picked = pick?.building ?? null;
  const address = card.point.address
    ?? picked?.address ?? pick?.address ?? (pick?.street ? `${pick.street}, рядом` : null);
  const building = card.point.building ?? (picked?.osm ? {
    osm: picked.osm, unom: picked.unom ?? null, kind: KINDS.includes(picked.kind) ? picked.kind : 'unknown', levels: null, year: null,
  } : null);
  return { ...card, point: { ...card.point, address, building } };
}

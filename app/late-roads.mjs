// Названные дороги берутся из уже нарисованных тайлов карты, а на медленном устройстве они подгружаются
// позже карточки. Ждём их небольшими паузами; user ушёл с карточки (stopped) - перестаём.
const PAUSE_MS = 500;
export const TRIES = 40; // около 20 секунд

export async function waitForRoads(getRoads, { tries = TRIES, pause = (ms) => new Promise((r) => setTimeout(r, ms)), stopped = () => false } = {}) {
  for (let i = 0; i < tries; i += 1) {
    if (stopped()) return [];
    const roads = getRoads();
    if (roads.some((r) => r.properties?.name)) return roads;
    if (i < tries - 1) await pause(PAUSE_MS);
  }
  return [];
}

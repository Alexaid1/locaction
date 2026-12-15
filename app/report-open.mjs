// Кнопка «Отчёт»: страницу собирает локальный сервер, открываем её в новой вкладке. Без DOM, окно и ссылку даёт вызывающий.
export const NO_ADDRESS = 'Точка на карте';

// Вкладку открываем сразу, пока идёт щелчок: после ожидания браузер считает её всплывающим окном и блокирует.
export async function openReport({ report, request, address, open, blobUrl }) {
  const win = open('about:blank');
  if (!win) throw new Error('Браузер заблокировал новое окно. Разрешите его для этого сайта и нажмите «Отчёт» ещё раз.');
  try {
    const html = await report(request, address || NO_ADDRESS);
    win.location.href = blobUrl(html);
  } catch (error) {
    win.close();
    throw error;
  }
}

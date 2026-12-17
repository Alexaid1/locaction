// Тепловая карта заведений для главной: чтобы на обзорном масштабе, где домов ещё не видно, карта не была пустой.

// Тепло гаснет к z14: там уже рисуются дома.
export const DENSITY_FADE = [11.5, 13.6];

export function densityGeoJSON(file, { root = false } = {}) {
  const cells = file?.cells ?? [];
  const top = Math.max(1, ...cells.map(([, , n]) => n));
  const weight = (n) => (root ? Math.sqrt(n / top) : n / top);
  return {
    type: 'FeatureCollection',
    features: cells.map(([lon, lat, n]) => ({ type: 'Feature', properties: { w: Math.round(weight(n) * 1000) / 1000 }, geometry: { type: 'Point', coordinates: [lon, lat] } })),
  };
}

export function densityLayer(source) {
  return {
    id: 'density-heat', type: 'heatmap', source, maxzoom: DENSITY_FADE[1] + 0.4,
    paint: {
      'heatmap-weight': ['get', 'w'],
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 8, 0.9, 12, 1.8],
      // радиус удваивается с каждым уровнем масштаба, иначе вблизи ячейки (около 450 м) разваливаются на пятна
      'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 8, 3, 11, 22, 13.6, 130],
      'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'],
        0, 'rgba(120, 190, 150, 0)', 0.12, 'rgba(120, 190, 150, 0.35)', 0.35, 'rgba(70, 160, 120, 0.6)',
        0.6, 'rgba(226, 170, 70, 0.78)', 1, 'rgba(214, 100, 60, 0.9)'],
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], DENSITY_FADE[0], 0.95, DENSITY_FADE[1], 0],
    },
  };
}

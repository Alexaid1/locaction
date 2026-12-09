const source = 'buildings';
const sourceLayer = 'buildings';
const fill = 'building-fill';
// Тайлы домов есть с 13-го уровня (tools/add_building_zoom.py). Тот же порог у слоя PICK в app/map-view.mjs.
export const minZoom = 13;
const archive = new URL('./buildings.pmtiles', import.meta.url).href;
const categories = [
  ['residential', 'Жилое', '#8fad99'],
  ['commercial', 'Коммерческое', '#d6ab69'],
  ['mixed', 'Смешанное', '#ac9bbe'],
  ['other', 'Другое', '#a2b6c0'],
  ['unknown', 'Неизвестно', '#d5cebc'],
];
const neutral = '#d3cbb5';
const selected = ['boolean', ['feature-state', 'selected'], false];

const colorByType = ['match', ['get', 'kind'],
  ...categories.filter(([key]) => key !== 'unknown').flatMap(([key, , color]) => [key, color]),
  categories.at(-1)[2]];
const fillColor = (showTypes) => ['case', selected, '#3b7561', showTypes ? colorByType : neutral];

export function addBuildingStyle(style) {
  style.sources[source] = { type: 'vector', url: `pmtiles://${archive}`, promoteId: 'osm' };
  const common = { source, 'source-layer': sourceLayer, minzoom: minZoom };
  const firstLabel = style.layers.findIndex(({ type }) => type === 'symbol');
  style.layers.splice(firstLabel, 0,
    { ...common, id: fill, type: 'fill', paint: {
      'fill-color': fillColor(false),
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], minZoom, 0.72, minZoom + 1, 0.82],
    } },
    { ...common, id: 'building-outlines', type: 'line', paint: {
      'line-color': ['case', selected, '#214c3c', '#a49d8a'],
      'line-width': ['case', selected, 2.7, 0.6],
      // На 13-м уровне дома мелкие: тонкий контур сливался бы в серую кашу.
      'line-opacity': ['interpolate', ['linear'], ['zoom'], minZoom, 0, minZoom + 0.8, 1],
    } });
  return style;
}

"""Добавляет в map/buildings.pmtiles уровень на один меньше самого мелкого: склеивает четыре соседних тайла в один.

    .venv-tools/Scripts/python tools/add_building_zoom.py [--min-footprint 0] [--simplify 0] [--out map/buildings.pmtiles]

Исходный PBF не нужен: тайлы z14 берутся как есть, z13 собирается из них. Нужны pmtiles, mapbox-vector-tile, shapely.
Дома меньше --min-footprint м² на новом уровне пропускаются (на экране они меньше пикселя).
"""
import argparse
import gzip
import time
from collections import defaultdict
from pathlib import Path

import mapbox_vector_tile
from pmtiles.reader import MmapSource, Reader, all_tiles
from pmtiles.tile import Compression, zxy_to_tileid
from pmtiles.writer import Writer
from shapely.affinity import affine_transform
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
EXTENT = 4096
LAYER = 'buildings'


def decode(data):
    return mapbox_vector_tile.decode(gzip.decompress(data), default_options={'y_coord_down': True}).get(LAYER, {'features': []})


def merge(children, min_footprint, simplify):
    """children: {(dx, dy): bytes} -> один тайл уровнем выше."""
    features = []
    for (dx, dy), data in children.items():
        for f in decode(data)['features']:
            props = f['properties']
            if (props.get('footprint') or 0) < min_footprint:
                continue
            geom = affine_transform(shape(f['geometry']), [0.5, 0, 0, 0.5, dx * EXTENT / 2, dy * EXTENT / 2])
            if simplify:
                geom = geom.simplify(simplify, preserve_topology=True)
            if not geom.is_empty:
                features.append({'geometry': geom, 'properties': props})
    if not features:
        return None
    raw = mapbox_vector_tile.encode([{'name': LAYER, 'features': features}],
                                    default_options={'y_coord_down': True, 'extents': EXTENT})
    return gzip.compress(raw, mtime=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--src', type=Path, default=ROOT / 'map' / 'buildings.pmtiles')
    parser.add_argument('--out', type=Path, default=ROOT / 'map' / 'buildings.pmtiles')
    parser.add_argument('--min-footprint', type=float, default=0)
    parser.add_argument('--simplify', type=float, default=0, help='допуск упрощения контура, в единицах тайла (4096 на тайл)')
    args = parser.parse_args()
    started = time.time()
    with args.src.open('rb') as f:
        reader = Reader(MmapSource(f))
        header, metadata = reader.header(), reader.metadata()
        assert header['tile_compression'] == Compression.GZIP
        z0 = header['min_zoom']
        tiles = {}
        for (z, x, y), data in all_tiles(reader.get_bytes):
            tiles[(z, x, y)] = data
    parents = defaultdict(dict)
    for (z, x, y), data in tiles.items():
        if z == z0:
            parents[(z - 1, x // 2, y // 2)][(x % 2, y % 2)] = data
    for key, children in parents.items():
        merged = merge(children, args.min_footprint, args.simplify)
        if merged:
            tiles[key] = merged
    tmp = args.out.with_suffix('.pmtiles.tmp')
    with tmp.open('wb') as f:
        writer = Writer(f)
        for (z, x, y) in sorted(tiles, key=lambda k: zxy_to_tileid(*k)):
            writer.write_tile(zxy_to_tileid(z, x, y), tiles[(z, x, y)])
        header = {**header, 'min_zoom': z0 - 1, 'center_zoom': max(z0 - 1, header.get('center_zoom', z0 - 1))}
        for layer in metadata.get('vector_layers', []):
            layer['minzoom'] = z0 - 1
        writer.finalize(header, metadata)
    tmp.replace(args.out)
    print(f'z{z0 - 1}: {len(parents)} тайлов из {sum(1 for k in tiles if k[0] == z0)} z{z0}; '
          f'{args.out.stat().st_size / 1e6:.1f} МБ; {time.time() - started:.0f} с')


if __name__ == '__main__':
    main()

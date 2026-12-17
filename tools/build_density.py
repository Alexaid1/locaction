"""Собирает map/density.json - заведения Москвы по ячейкам для тепловой карты на главной.

    python tools/build_density.py

Берёт map/poi/ (объекты OSM, см. build_poi.py): кафе, магазины, услуги, фитнес. Входы метро, остановки, офисы
не считаются. Ячейка 0,004° × 0,007° (около 450 м), в файле центр ячейки и число объектов. Только публичные данные OSM (ODbL).
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CELL_LAT, CELL_LON = 0.004, 0.007
KEEP = ('amenity=', 'shop=', 'leisure=')


def build(poi_dir: Path) -> list[list]:
    counts: dict[tuple[int, int], int] = {}
    for part in sorted(poi_dir.glob('*.json')):
        for lon, lat, key, *_ in json.loads(part.read_text(encoding='utf-8')):
            if key.startswith(KEEP):
                cell = (math.floor(lat / CELL_LAT), math.floor(lon / CELL_LON))
                counts[cell] = counts.get(cell, 0) + 1
    return [[round((ix + 0.5) * CELL_LON, 4), round((iy + 0.5) * CELL_LAT, 4), n] for (iy, ix), n in sorted(counts.items())]


if __name__ == '__main__':
    cells = build(ROOT / 'map' / 'poi')
    out = {'source': 'OpenStreetMap, срез 23.11.2026, ODbL; кафе, магазины, услуги, фитнес по ячейкам 0,004 x 0,007 градуса', 'cells': cells}
    (ROOT / 'map' / 'density.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(cells)} ячеек, максимум {max(n for *_, n in cells)}')

#!/usr/bin/env python3
"""Stáhne přístřešky, vodu a horskou službu pro Beskydy z Overpass API
do data/beskydy-poi.geojson (+ data/beskydy-poi.meta.json).

Spuštění z kořene projektu:  python3 scripts/fetch_poi.py
Potřebuje jen knihovnu requests.

Data: © přispěvatelé OpenStreetMap, licence ODbL (https://www.openstreetmap.org/copyright).
"""
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

# Oblast (jih, západ, sever, východ). Pokrývá Moravskoslezské a Slezské Beskydy,
# Radhošťský hřbet, Vsetínské vrchy a hřeben Javorníků (proto jih 49.25 a západ 17.85).
BBOX = (49.25, 17.85, 49.80, 18.95)

# Hlavní server a veřejná zrcadla; při chybě se zkouší další v pořadí.
OVERPASS_URLS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://overpass-api.de/api/interpreter',
]
TIMEOUT_S = 120          # HTTP timeout; Overpass bývá pomalý
SERVER_TIMEOUT_S = 90    # [timeout:…] v dotazu
ATTEMPTS = len(OVERPASS_URLS)
RETRY_WAIT_S = 15        # první pauza, každá další je 3× delší (15, 45 s)

ROOT = Path(__file__).resolve().parent.parent
OUT_GEOJSON = ROOT / 'data' / 'beskydy-poi.geojson'
OUT_META = ROOT / 'data' / 'beskydy-poi.meta.json'

# Stejné tagy, jaké používá js/map.js. Aplikace se ptá jen na body (node);
# tady se ptáme i na plochy (nwr + out center), aby se nepřišlo o přístřešky
# zakreslené jako budova.
TAG_FILTERS = {
    'pristresek': [
        '["tourism"="lean_to"]',
        '["tourism"="wilderness_hut"]',
        '["tourism"="alpine_hut"]',
        '["amenity"="shelter"]["shelter_type"="lean_to"]',
        '["amenity"="shelter"]["shelter_type"="basic_hut"]',
        '["amenity"="shelter"]["shelter_type"="weather_shelter"]',
        '["amenity"="shelter"]["shelter_type"="picnic_shelter"]',
        '["amenity"="shelter"][!"shelter_type"]',
    ],
    'voda': [
        '["natural"="spring"]',
        '["amenity"="drinking_water"]["drinking_water"!="no"]',
    ],
    'horska_sluzba': [
        '["emergency"="mountain_rescue"]',
        '["emergency"="rescue_station"]',
    ],
    # Kempy: aplikace pro ně zatím žádný dotaz nemá, proto se nestahují.
    'kemp': [],
}

# Další tagy z OSM, které se uloží do properties (pokud je bod má).
EXTRA_TAGS = [
    'tourism', 'amenity', 'natural', 'emergency', 'shelter_type', 'drinking_water',
    'ele', 'description', 'note', 'operator', 'access', 'fee', 'capacity',
    'opening_hours', 'seasonal', 'fireplace', 'bench', 'covered', 'bed', 'reservation',
    'intermittent', 'drinking_water:legal', 'phone', 'website', 'wikidata',
]


def build_query():
    s, w, n, e = BBOX
    lines = [f'nwr{tag}({s},{w},{n},{e});' for tags in TAG_FILTERS.values() for tag in tags]
    return f'[out:json][timeout:{SERVER_TIMEOUT_S}];\n(\n' + '\n'.join(lines) + '\n);\nout center tags;'


def classify(tags):
    """Stejné rozdělení jako poiCategory() v js/map.js."""
    if tags.get('natural') == 'spring' or tags.get('amenity') == 'drinking_water':
        return 'voda'
    if tags.get('emergency') in ('mountain_rescue', 'rescue_station'):
        return 'horska_sluzba'
    if tags.get('tourism') == 'camp_site':
        return 'kemp'
    return 'pristresek'


def fetch(query):
    last_error = None
    for attempt, url in enumerate(OVERPASS_URLS, start=1):
        try:
            print(f'Overpass: pokus {attempt}/{ATTEMPTS} ({url.split("/")[2]})…', flush=True)
            r = requests.post(url, data={'data': query}, timeout=TIMEOUT_S,
                              headers={'User-Agent': 'BivouacHunter-fetch-poi/1.0'})
            if r.status_code == 200:
                try:
                    data = r.json()
                except ValueError:
                    raise RuntimeError(f'odpověď není JSON (Content-Type: {r.headers.get("Content-Type", "?")})')
                remark = data.get('remark', '')
                if 'runtime error' in remark or 'timed out' in remark:
                    raise RuntimeError(f'Overpass vrátil neúplná data: {remark}')
                return data
            text = re.sub(r'<[^>]+>', ' ', r.text)  # bez HTML/XML značek
            first_line = next((l.strip('# ').strip() for l in text.splitlines() if l.strip(' #')), '')
            last_error = f'HTTP {r.status_code}: {first_line[:120]}'
        except (requests.RequestException, RuntimeError) as err:
            last_error = f'{type(err).__name__}: {err}'
        print(f'  selhalo ({last_error})', file=sys.stderr, flush=True)
        if attempt < ATTEMPTS:
            wait = RETRY_WAIT_S * 3 ** (attempt - 1)
            print(f'  čekám {wait} s a zkusím to znovu…', file=sys.stderr, flush=True)
            time.sleep(wait)
    sys.exit(f'CHYBA: Overpass API ani po {ATTEMPTS} pokusech neodpověděl ({last_error}).\n'
             'Stávající soubor data/beskydy-poi.geojson zůstal beze změny. Zkus to později.')


def to_features(elements):
    features = []
    seen = set()
    for el in elements:
        if el['type'] == 'node':
            lat, lon = el.get('lat'), el.get('lon')
        else:
            center = el.get('center') or {}
            lat, lon = center.get('lat'), center.get('lon')
        if lat is None or lon is None:
            continue
        osm_id = f"{el['type']}/{el['id']}"
        if osm_id in seen:
            continue
        seen.add(osm_id)
        tags = el.get('tags', {})
        props = {'type': classify(tags), 'osm_id': osm_id}
        if tags.get('name'):
            props['name'] = tags['name']
        props.update({k: tags[k] for k in EXTRA_TAGS if k in tags})
        features.append({
            'type': 'Feature',
            'geometry': {'type': 'Point', 'coordinates': [round(lon, 7), round(lat, 7)]},
            'properties': props,
        })
    features.sort(key=lambda f: f['properties']['osm_id'])
    return features


def main():
    data = fetch(build_query())
    features = to_features(data.get('elements', []))
    counts = {t: 0 for t in TAG_FILTERS}
    for f in features:
        counts[f['properties']['type']] += 1

    downloaded = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    meta = {
        'downloaded_at': downloaded,
        'osm_base': data.get('osm3s', {}).get('timestamp_osm_base'),
        'bbox': {'south': BBOX[0], 'west': BBOX[1], 'north': BBOX[2], 'east': BBOX[3]},
        'counts': counts,
        'total': len(features),
        'note': 'kemp: aplikace pro kempy zatím nemá žádný dotaz, proto se nestahují.',
        'attribution': '© přispěvatelé OpenStreetMap (ODbL), https://www.openstreetmap.org/copyright',
    }

    OUT_GEOJSON.parent.mkdir(parents=True, exist_ok=True)
    geojson = {'type': 'FeatureCollection', 'metadata': meta, 'features': features}
    OUT_GEOJSON.write_text(json.dumps(geojson, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    OUT_META.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    size_kb = OUT_GEOJSON.stat().st_size / 1024
    print(f'Hotovo: {len(features)} bodů ({size_kb:.0f} kB) → {OUT_GEOJSON.relative_to(ROOT)}')
    for t, c in counts.items():
        print(f'  {t}: {c}')


if __name__ == '__main__':
    main()

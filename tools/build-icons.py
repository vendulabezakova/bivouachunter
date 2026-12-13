#!/usr/bin/env python3
"""Vygeneruje js/icons.js z SVG ikon v img/icons/ (Tabler Icons, MIT).

Ikony se tak vkládají přímo do stránky (inline) a appka nezávisí na CDN.
Po přidání nebo změně ikony v img/icons/ spusť:  python3 tools/build-icons.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
icons = {}
for svg in sorted((ROOT / 'img' / 'icons').glob('*.svg')):
    text = svg.read_text(encoding='utf-8')
    text = re.sub(r'<path stroke="none" d="M0 0h24v24H0z" fill="none" */>', '', text)  # průhledný rámeček
    text = re.sub(r'\s+(width|height|class)="[^"]*"', '', text)
    text = re.sub(r'\s+', ' ', text).replace(' >', '>').replace('> <', '><').replace(' />', '/>').strip()
    text = text.replace('<svg ', '<svg aria-hidden="true" focusable="false" ', 1)
    icons[svg.stem] = text

lines = [
    '// Vygenerováno z img/icons/*.svg skriptem tools/build-icons.py – needituj ručně.',
    '// Ikony: Tabler Icons (https://tabler.io/icons), licence MIT, viz img/icons/LICENSE.',
    '',
    'const ICONS = {',
]
lines += [f'    {json.dumps(name)}: {json.dumps(svg, ensure_ascii=False)},' for name, svg in icons.items()]
lines += [
    '};',
    '',
    '// SVG ikony jako HTML řetězec; extraClass přidá třídu (velikost řeší CSS).',
    'function icon(name, extraClass) {',
    "    const svg = ICONS[name] || '';",
    "    return svg.replace('<svg ', `<svg class=\"icon${extraClass ? ' ' + extraClass : ''}\" `);",
    '}',
    '',
]
(ROOT / 'js' / 'icons.js').write_text('\n'.join(lines), encoding='utf-8')
print(f'js/icons.js: {len(icons)} ikon')

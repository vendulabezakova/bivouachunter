#!/usr/bin/env python3
"""Vygeneruje logotyp BivouacHunter a ikonu aplikace.

Logotyp: "bivouachunter" písmem Young Serif (SIL OFL, viz img/logo/OFL.txt),
písmeno "t" je nahrazené smrkem. Písmena se převádí na křivky, výsledné SVG
tedy na fontu nezávisí.

Výstup:
    img/logo/logo-dark.svg     na tmavé pozadí
    img/logo/logo-light.svg    na světlé pozadí
    img/logo/logo-mono.svg     jednobarevné (currentColor, v <img> černé)
    img/icons-app/favicon.svg  smrk v zaobleném čtverci
    img/icons-app/icon-32.png, icon-180.png, icon-512.png

Potřebuje fonttools (pip install fonttools). PNG kreslí headless Chrome/Chromium;
když ho skript nenajde, PNG přeskočí (cestu lze zadat proměnnou CHROME).

Spuštění:  python3 scripts/build_logo.py
"""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'img' / 'logo' / 'YoungSerif-Regular.ttf'
LOGO_DIR = ROOT / 'img' / 'logo'
ICON_DIR = ROOT / 'img' / 'icons-app'

COLORS = {
    'dark': ('#f2efe6', '#7fb59c'),   # (bivouac, hunter + smrk)
    'light': ('#14241f', '#1f6f58'),
}
ICON_BG, ICON_TREE = '#14241f', '#7fb59c'

# --- Smrk -----------------------------------------------------------------
# Rozměry v jednotkách fontu (1000 na em). Odvozeno z Young Serif:
#   výška "h" = 800 (vrchol smrku má malý přesah, špička opticky působí nižší),
#   kmen "u" = 140 široký -> kmen smrku stejně tlustý.
STEM = 140
TREE_TOP = 815
TRUNK_TOP = 175
# patra zdola nahoru: (y základny, poloviční šířka základny, y špičky)
TIERS = [
    (130, 255, 500),
    (345, 205, 670),
    (535, 150, TREE_TOP),
]
TREE_HALF = max(t[1] for t in TIERS)

# Mezery kolem smrku (jednotky fontu, vůči původním šířkám písmen):
# o kolik se smrk přiblíží k "n" a k "e". Smrk je dole široký a nahoře
# prázdný, takže snese těsnější sazbu než obdélníkové písmeno.
TREE_SB = 30          # boční přetah smrku (jako u kulatých písmen o, e)
KERN_BEFORE_TREE = 20
KERN_AFTER_TREE = 25


def tree_polygons(cx):
    """Smrk jako seznam mnohoúhelníků (y nahoru, základna 0), středem v cx."""
    polys = [[(cx - STEM / 2, 0), (cx + STEM / 2, 0),
              (cx + STEM / 2, TRUNK_TOP), (cx - STEM / 2, TRUNK_TOP)]]
    for base, half, apex in TIERS:
        polys.append([(cx - half, base), (cx + half, base), (cx, apex)])
    return polys


def draw_polys(pen, polys):
    # všechny proti směru hodinových ručiček -> překryvy se při nonzero sjednotí
    for poly in polys:
        pen.moveTo(poly[0])
        for pt in poly[1:]:
            pen.lineTo(pt)
        pen.closePath()


def fmt(n):
    n = round(n, 1)
    return str(int(n)) if n == int(n) else str(n)


class Logo:
    def __init__(self):
        font = TTFont(FONT)
        self.gs = font.getGlyphSet()
        self.cmap = font.getBestCmap()
        self.parts = {'bivouac': [], 'hunter': []}  # (kreslicí funkce)
        x = 0
        x = self.text('bivouac', x, 'bivouac')
        x = self.text('hun', x, 'hunter')
        # smrk jako "písmeno" s bočními přetahy TREE_SB, plus kerning
        x -= KERN_BEFORE_TREE
        cx = x + TREE_SB + TREE_HALF
        self.parts['hunter'].append(lambda pen, cx=cx: draw_polys(pen, tree_polygons(cx)))
        x = cx + TREE_HALF + TREE_SB - KERN_AFTER_TREE
        x = self.text('er', x, 'hunter')

    def text(self, s, x, part):
        for ch in s:
            g = self.gs[self.cmap[ord(ch)]]
            self.parts[part].append(
                lambda pen, g=g, x=x: g.draw(TransformPen(pen, (1, 0, 0, 1, x, 0))))
            x += g.width
        return x

    def bounds(self):
        p = BoundsPen(self.gs)
        for fns in self.parts.values():
            for fn in fns:
                fn(p)
        return p.bounds

    def path(self, part, origin):
        """SVG path s y dolů, posunutý tak, aby (xmin, ymax) byl v (0, 0)."""
        xmin, ymax = origin
        pen = SVGPathPen(self.gs, ntos=fmt)
        flip = TransformPen(pen, (1, 0, 0, -1, -xmin, ymax))
        for fn in self.parts[part]:
            fn(flip)
        return pen.getCommands()

    def svg(self, fill_bivouac, fill_hunter):
        xmin, ymin, xmax, ymax = self.bounds()
        w, h = fmt(xmax - xmin), fmt(ymax - ymin)
        o = (xmin, ymax)
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
            f'role="img" aria-label="BivouacHunter">'
            f'<path fill="{fill_bivouac}" d="{self.path("bivouac", o)}"/>'
            f'<path fill="{fill_hunter}" d="{self.path("hunter", o)}"/>'
            f'</svg>\n')


def icon_svg():
    """Smrk v zaobleném čtverci 512×512."""
    size, radius = 512, 112
    tree_h = TREE_TOP
    scale = 390 / tree_h                     # smrk ~76 % výšky ikony
    tx = size / 2
    ty = size / 2 + tree_h * scale / 2      # základna smrku
    pen = SVGPathPen(None, ntos=fmt)
    draw_polys(TransformPen(pen, (scale, 0, 0, -scale, tx, ty)), tree_polygons(0))
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">'
        f'<rect width="{size}" height="{size}" rx="{radius}" fill="{ICON_BG}"/>'
        f'<path fill="{ICON_TREE}" d="{pen.getCommands()}"/>'
        f'</svg>\n')


def find_chrome():
    for name in (os.environ.get('CHROME'), 'google-chrome', 'chromium', 'chromium-browser'):
        if name and shutil.which(name):
            return shutil.which(name)
    return None


def render_png(chrome, svg_path, out, px):
    with tempfile.TemporaryDirectory() as tmp:
        html = Path(tmp) / 'r.html'
        html.write_text(
            f'<html><body style="margin:0;background:transparent">'
            f'<img src="{svg_path.as_uri()}" width="{px}" height="{px}" style="display:block">'
            f'</body></html>')
        subprocess.run(
            [chrome, '--headless', '--disable-gpu', '--hide-scrollbars',
             '--default-background-color=00000000', f'--window-size={px},{px}',
             f'--user-data-dir={tmp}/profile', f'--screenshot={out}', html.as_uri()],
            check=True, capture_output=True)


def main():
    logo = Logo()
    LOGO_DIR.mkdir(parents=True, exist_ok=True)
    for name, (a, b) in COLORS.items():
        (LOGO_DIR / f'logo-{name}.svg').write_text(logo.svg(a, b))
    (LOGO_DIR / 'logo-mono.svg').write_text(logo.svg('currentColor', 'currentColor'))

    ICON_DIR.mkdir(parents=True, exist_ok=True)
    fav = ICON_DIR / 'favicon.svg'
    fav.write_text(icon_svg())
    chrome = find_chrome()
    if not chrome:
        print('Chrome/Chromium nenalezen – PNG ikony přeskočeny.')
        return
    for px in (32, 180, 512):
        render_png(chrome, fav, ICON_DIR / f'icon-{px}.png', px)
    print('Hotovo.')


if __name__ == '__main__':
    main()

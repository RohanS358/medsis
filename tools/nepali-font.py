#!/usr/bin/env python3
"""
Turns an old Nepali font (Preeti layout: Nepali shapes on English keys) into one for real Nepali text. The shapes stay the maker's own.
    python3 tools/nepali-font.py old.ttf resources/nepali/Name.ttf "Name" --larger 1.45 --thicker 45 --apart 170
    python3 tools/nepali-font.py old.ttf resources/nepali/Name-Bold.ttf "Name" --larger 1.45 --thicker 130 --apart 170 --bold
Old fonts are often drawn small and thin. --larger 1, --thicker 0 and --apart 0 leave them as the maker drew them.
--apart puts space between the letters and carries the line above them across it, which letter-spacing in CSS would break.
Then name the new file in resources/nepali/font.json. A modern (Unicode) font needs none of this: put it there and name it.
Needs fontTools (pip install fonttools).
"""
import argparse
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables._c_m_a_p import CmapSubtable

ask = argparse.ArgumentParser(); ask.add_argument('old'); ask.add_argument('new'); ask.add_argument('name'); ask.add_argument('--larger', type=float, default=1); ask.add_argument('--thicker', type=int, default=0); ask.add_argument('--apart', type=int, default=0); ask.add_argument('--bold', action='store_true')
ask = ask.parse_args(); old, new, name, thicker, bold = ask.old, ask.new, ask.name, ask.thicker, ask.bold
font = TTFont(old)
key, shapes, width, glyf = font.getBestCmap(), font.getGlyphSet(), font['hmtx'], font['glyf']

ys = sorted({y for _, y in glyf[key[ord('f')]].getCoordinates(glyf)[0]}, reverse=True)
LINE = (next(y for y in ys if ys[0] - y > 40), ys[0])  # the line above the letters, lower and upper edge
UNDER_NO_LINE = set('0123456789.Mç ')

def draw(glyph, *keys):
    """One glyph out of what was typed as several keys."""
    pen, x = TTGlyphPen(None), 0
    for k in keys:
        if ord(k) not in key: return False
        if ask.apart and width[key[ord(k)]][0]:  # before the letter, so the marks after it stay where they belong
            if k not in UNDER_NO_LINE:
                a, b, low, high = x - 20, x + ask.apart + 20 + thicker, LINE[0], LINE[1] + thicker
                pen.moveTo((a, low)); pen.lineTo((a, high)); pen.lineTo((b, high)); pen.lineTo((b, low)); pen.closePath()
            x += ask.apart
        # Thicker: the same outline again, a little beside and above itself.
        for dx, dy in [(0, 0), (thicker, 0), (0, thicker), (thicker, thicker)] if thicker else [(0, 0)]: glyf[key[ord(k)]].draw(Moved(pen, x + dx, dy, glyf), glyf)
        x += width[key[ord(k)]][0]
    ready[glyph] = (pen.glyph(), x)
    return True

class Moved:
    """Copies outlines, with parts of parts taken apart."""
    def __init__(self, pen, dx, dy, glyf): self.pen, self.dx, self.dy, self.glyf = pen, dx, dy, glyf
    def _p(self, p): return None if p is None else (p[0] + self.dx, p[1] + self.dy)
    def moveTo(self, p): self.pen.moveTo(self._p(p))
    def lineTo(self, p): self.pen.lineTo(self._p(p))
    def qCurveTo(self, *p): self.pen.qCurveTo(*map(self._p, p))
    def closePath(self): self.pen.closePath()
    def endPath(self): self.pen.endPath()
    def addComponent(self, g, t): shapes[g].draw(Moved(self.pen, self.dx + t[4], self.dy + t[5], self.glyf))

ready = {}
LETTERS = {  # name: (codepoint, full letter, half letter)
    'ka': ('क', 's', 'S'), 'kha': ('ख', 'v', 'V'), 'ga': ('ग', 'u', 'U'), 'gha': ('घ', '#', '£'), 'nga': ('ङ', 'ª', None), 'ca': ('च', 'r', 'R'), 'cha': ('छ', '%', None), 'ja': ('ज', 'h', 'H'), 'jha': ('झ', '´', '‰'), 'nya': ('ञ', '`', '~'),
    'tta': ('ट', '^', None), 'ttha': ('ठ', '&', None), 'dda': ('ड', '*', None), 'ddha': ('ढ', '(', None), 'nna': ('ण', '™', ')'), 'ta': ('त', 't', 'T'), 'tha': ('थ', 'y', 'Y'), 'da': ('द', 'b', None), 'dha': ('ध', 'w', 'W'), 'na': ('न', 'g', 'G'),
    'pa': ('प', 'k', 'K'), 'pha': ('फ', 'ˆ', 'Km'), 'ba': ('ब', 'a', 'A'), 'bha': ('भ', 'e', 'E'), 'ma': ('म', 'd', 'D'), 'ya': ('य', 'o', None), 'ra': ('र', '/', '¥'), 'la': ('ल', 'n', 'N'), 'va': ('व', 'j', 'J'),
    'sha': ('श', 'z', 'Z'), 'ssa': ('ष', '¬', 'i'), 'sa': ('स', ';', ':'), 'ha': ('ह', 'x', None),
}
OTHERS = {
    'a': ('अ', 'c'), 'aa': ('आ', 'cf'), 'i': ('इ', 'O'), 'ii': ('ई', 'O{'), 'u': ('उ', 'p'), 'uu': ('ऊ', 'Ð'), 'r': ('ऋ', 'C'), 'e': ('ए', 'P'), 'ai': ('ऐ', 'P]'), 'o': ('ओ', 'cf]'), 'au': ('औ', 'cf}'),
    'mAa': ('ा', 'f'), 'mI': ('ि', 'l'), 'mIi': ('ी', 'L'), 'mU': ('ु', "'"), 'mUu': ('ू', '"'), 'mR': ('ृ', '['), 'mE': ('े', ']'), 'mAi': ('ै', '}'), 'mO': ('ो', 'f]'), 'mAu': ('ौ', 'f}'),
    'anusvara': ('ं', '+'), 'candrabindu': ('ँ', 'F'), 'visarga': ('ः', 'M'), 'virama': ('्', '\\'), 'danda': ('।', '.'), 'om': ('ॐ', 'ç'), **{f'digit{n}': (chr(0x966 + n), str(n)) for n in range(10)},
}
MARKS = ['mU', 'mUu', 'mR', 'mE', 'mAi', 'anusvara', 'candrabindu', 'virama', 'reph']
cmap, half, rakar, joined = {}, [], [], []
for n, (c, full, h) in LETTERS.items():
    draw(n, full); cmap[ord(c)] = n
    if h and draw(n + '.half', *h): half.append(n)
for n, (c, keys) in OTHERS.items(): draw(n, *keys); cmap[ord(c)] = n
draw('danda2', '.', '.'); cmap[0x965] = 'danda2'
# य has no half letter of its own; its stem is cut by writing the mark instead, as for ट, ठ, ड, ढ, द, ह.
draw('reph', '{')
SPECIAL = {'ka': 'qm', 'ta': 'q', 'sha': '>', 'da': '›', 'pha': 'k|m'}
for n, (_, full, _h) in LETTERS.items():
    if n in ('ra', 'nga', 'nya'): continue
    keys = SPECIAL.get(n) or full + ('«' if n in ('tta', 'ttha', 'dda', 'ddha', 'cha') else '|')
    if draw(n + '.ra', *keys): rakar.append(n)
for parts, keys in {('ka', 'ssa'): 'If', ('ja', 'nya'): '!', ('ta', 'ta'): 'Q', ('da', 'da'): '@', ('da', 'dha'): '$', ('da', 'va'): 'å', ('da', 'ma'): 'ß', ('nga', 'ka'): 'Í', ('nga', 'ga'): 'é', ('nga', 'gha'): '‹', ('dda', 'dda'): '•'}.items():
    if draw('_'.join(parts), *keys): joined.append(parts)
draw('ka_ssa.half', 'I'); draw('ja_nya.half', '¡'); draw('ra_u', '?'); draw('ra_uu', '¿'); draw('ha_r', 'Å')
ready['space'] = (TTGlyphPen(None).glyph(), width[key[32]][0] if 32 in key else font['head'].unitsPerEm // 4); cmap[32] = 'space'
ready['joiner'] = (TTGlyphPen(None).glyph(), 0); cmap[0x200C] = cmap[0x200D] = 'joiner'

# A clean font with only these glyphs.
for t in ('hdmx', 'fpgm', 'cvt ', 'prep', 'PCLT', 'VDMX', 'LTSH', 'kern', 'GSUB', 'GPOS', 'GDEF', 'gasp', 'DSIG'):
    if t in font: del font[t]
glyf.glyphs = {'.notdef': glyf['.notdef'], **{n: g for n, (g, _) in ready.items()}}
glyf['.notdef'].removeHinting()
order = ['.notdef', *ready]; font.setGlyphOrder(order); glyf.glyphOrder = order
width.metrics = {'.notdef': width['.notdef'], **{n: (w, 0) for n, (_, w) in ready.items()}}
for n in order: glyf[n].recalcBounds(glyf); width.metrics[n] = (width.metrics[n][0], getattr(glyf[n], 'xMin', 0) or 0)
sub = CmapSubtable.newSubtable(4); sub.platformID, sub.platEncID, sub.language, sub.cmap = 3, 1, 0, cmap
font['cmap'] = newTable('cmap'); font['cmap'].tableVersion, font['cmap'].tables = 0, [sub]
font['post'].formatType = 3.0
font['OS/2'].ulUnicodeRange1 = 1 << 15; font['OS/2'].fsType = 0; font['OS/2'].usFirstCharIndex, font['OS/2'].usLastCharIndex = 0x20, 0x200D
if bold: font['OS/2'].usWeightClass, font['OS/2'].fsSelection, font['head'].macStyle = 700, 0x20, 1
file = name.replace(' ', '')
maker = next((n.toUnicode() for n in font['name'].names if n.nameID == 0), '')
font['name'].names = []
for i, text in {0: maker, 1: name, 2: 'Bold' if bold else 'Regular', 3: file + '-unicode', 4: name, 5: 'Version 1.0; made from ' + old.split('/')[-1], 6: file + ('-Bold' if bold else '-Regular')}.items(): font['name'].setName(text, i, 3, 1, 0x409)

# Fewer units to the em makes every letter larger. The line stays as high as it was.
font['head'].unitsPerEm = em = round(font['head'].unitsPerEm / ask.larger)
for table, up, down in (('hhea', 'ascent', 'descent'), ('OS/2', 'sTypoAscender', 'sTypoDescender')): setattr(font[table], up, round(em * .95)); setattr(font[table], down, -round(em * .35))
font['hhea'].lineGap = font['OS/2'].sTypoLineGap = 0; font['OS/2'].usWinAscent, font['OS/2'].usWinDescent = round(em * .95), round(em * .45)

# How letters join. The order in which a syllable is written is the shaping engine's work (script dev2).
features = f"""
languagesystem DFLT dflt; languagesystem dev2 dflt; languagesystem dev2 NEP; languagesystem deva dflt; languagesystem deva NEP;
@MARKS = [{' '.join(MARKS)}];
table GDEF {{ GlyphClassDef , , @MARKS, ; }} GDEF;
feature akhn {{ sub ka virama ssa by ka_ssa; sub ja virama nya by ja_nya; }} akhn;
feature rphf {{ sub ra virama by reph; }} rphf;
feature rkrf {{ {' '.join(f'sub {n} virama ra by {n}.ra;' for n in rakar)} }} rkrf;
feature half {{ {' '.join(f'sub {n} virama by {n}.half;' for n in half)} sub ka_ssa virama by ka_ssa.half; sub ja_nya virama by ja_nya.half; }} half;
feature pres {{ {' '.join(f"sub {a}{'.half' if a in half else ' virama'} {b} by {a}_{b};" for a, b in joined if (a, b) not in (('ka', 'ssa'), ('ja', 'nya')))} }} pres;
feature blws {{ sub ra mU by ra_u; sub ra mUu by ra_uu; sub ha mR by ha_r; }} blws;
"""
addOpenTypeFeaturesFromString(font, features)
font.save(new)
print(f'{new}: {len(cmap)} characters, {len(half)} half letters, {len(joined)} joined forms')

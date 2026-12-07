"""Gera o logo horizontal do Cuidado Origem - Clínica com o texto em curvas (Sora)."""
# Uso: python3 scripts/gerar-logo-horizontal.py <caminho do Sora-Bold.ttf> <pasta de saída>
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONTE = sys.argv[1]
SAIDA = sys.argv[2]
ICONE = '''<rect width="100" height="100" rx="22" fill="#0B3672"/><path d="M50 88 C24 73 14 61 14 48 C14 37 22 28 33 28 C40 28 46 32 50 38 C54 32 60 28 67 28 C78 28 86 37 86 48 C86 61 76 73 50 88 Z" fill="#20C9BD"/><circle cx="50" cy="55" r="17" fill="#FF7461"/><path d="M50 46 V64 M41 55 H59" stroke="#FFFFFF" stroke-width="6.5" stroke-linecap="round"/>'''

f = TTFont(FONTE)
upm = f['head'].unitsPerEm
cmap = f.getBestCmap()
gs = f.getGlyphSet()
hmtx = f['hmtx']


def texto(t, x, base, tam, espaco=0.0):
    """Devolve (path d, largura) do texto t com o tamanho tam (px) e espaçamento extra (px)."""
    esc = tam / upm
    pen = SVGPathPen(gs)
    cx = x
    for i, ch in enumerate(t):
        g = cmap[ord(ch)]
        tp = TransformPen(pen, (esc, 0, 0, -esc, cx, base))
        gs[g].draw(tp)
        cx += hmtx[g][0] * esc + (espaco if i < len(t) - 1 else 0)
    return pen.getCommands(), cx - x


def logo(cor1, cor2, fundo=None):
    x0 = 124
    d1, w1 = texto('Cuidado Origem', x0, 60, 46)
    _, w0 = texto('CLÍNICA · HOME CARE', 0, 0, 21)
    esp = (w1 - 4 - w0) / (len('CLÍNICA · HOME CARE') - 1)   # o subtítulo vai até o fim do nome
    d2, w2 = texto('CLÍNICA · HOME CARE', x0 + 2, 95, 21, espaco=esp)
    larg = round(x0 + max(w1, w2 + 2) + 16)
    bg = f'<rect width="{larg}" height="110" fill="{fundo}"/>' if fundo else ''
    return larg, (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {larg} 110" width="{larg}" height="110" '
                  f'role="img" aria-label="Cuidado Origem - Clínica · Home Care">{bg}'
                  f'<g transform="translate(0 5)">{ICONE}</g>'
                  f'<path d="{d1}" fill="{cor1}"/><path d="{d2}" fill="{cor2}"/></svg>\n')


for nome, c1, c2, fundo in [('logo-horizontal', '#0B3672', '#0E9C96', None),
                            ('logo-horizontal-negativo', '#FFFFFF', '#20C9BD', None)]:
    larg, svg = logo(c1, c2, fundo)
    open(f'{SAIDA}/{nome}.svg', 'w', encoding='utf-8').write(svg)
    print(nome, larg)

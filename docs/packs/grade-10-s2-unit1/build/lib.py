"""Small RTL Word / PowerPoint writer for the pack.
Text markup: $...$ is maths or chemistry (left to right), ^{..} _{..} super/subscript,
\\f{a}{b} a real fraction (Word) or a slash (slides), **bold**."""
import re, os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement, parse_xml
FONT = 'Arial'
TEAL, NAVY, AMBER, GREY = '0F6E6E', '12304A', 'B45309', '5B6B78'
LRM, RLM = '\u200e', '\u200f'
NB = '\u00a0'
# LibreOffice can split a formula at a line end (Word does not). A | before it is a line break in the PDF copy only.
PDF = bool(os.environ.get('PACK_PDF'))
M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'

def segs(text):
    """-> list of (kind, text, bold)   kind: ar | math"""
    text = text.replace('|', '\n' if PDF else '')
    # a number and its unit stay one left-to-right piece, or right-to-left order prints "g 12"
    U = r'(g/mol|mol|amu|g|%)(?![A-Za-z])'; ps = re.split(r'\$', text)
    for i in range(1, len(ps) - 1, 2):
        u = re.match(' ?' + U, ps[i + 1])
        if u: ps[i] += ('' if u[1] == '%' else NB) + u[1]; ps[i + 1] = ps[i + 1][u.end():]
    text = '$'.join(p if i % 2 else re.sub(r'(?<![\w.])(\d[\d.]*) ' + U, lambda m: f'${m[1]}{NB}{m[2]}$', p) for i, p in enumerate(ps))
    out, bold = [], False
    for i, part in enumerate(re.split(r'\$', text)):
        if i % 2: out.append(('math', tidy(part), bold)); continue
        if i: part = RLM + part
        for j, b in enumerate(re.split(r'\*\*', part)):
            if j: bold = not bold
            if b: out.append(('ar', b, bold))
    return out

def tidy(m):
    """real minus sign, and spaces round binary operators outside ^{..} and _{..}"""
    m = m.replace('-', '\u2212'); out, i, depth = '', 0, 0
    while i < len(m):
        ch = m[i]
        if ch in '^_' and i + 1 < len(m):
            j = i + 2
            if m[i + 1] == '{':
                d = 1
                while d: d += {'{': 1, '}': -1}.get(m[j], 0); j += 1
            out += m[i:j]; i = j; continue
        prev = out.rstrip()[-1:]
        if ch in '=<>\u2260\u2264\u2265\u2192': out = out.rstrip(' ' + NB) + NB + ch + ' '
        elif ch in '+\u2212\u00f7\u00d7' and prev and (prev.isalnum() or prev in ')}]'): out = out.rstrip(' ' + NB) + NB + ch + NB
        elif ch == ' ' and out.endswith((' ', NB)): pass
        else: out += ch
        i += 1
    return out.replace(' ', NB) if len(out) < 30 else out

def atoms(m):
    """maths string -> list of (style, text)   style: n | sup | sub | frac"""
    out, i = [], 0
    def grp(i):
        d, j = 0, i
        while True:
            if m[j] == '{': d += 1
            if m[j] == '}':
                d -= 1
                if d == 0: return m[i + 1:j], j + 1
            j += 1
    while i < len(m):
        if m[i] in '^_':
            st = 'sup' if m[i] == '^' else 'sub'
            if m[i + 1] == '{': s, i = grp(i + 1)
            else: s, i = m[i + 1], i + 2
            out.append((st, s))
        elif m.startswith('\\r{', i):
            a, i = grp(i + 2); out.append(('rad', a))
        elif m.startswith('\\f', i):
            a, j = grp(i + 2); b, i = grp(j); out.append(('frac', (a, b)))
        else:
            if out and out[-1][0] == 'n': out[-1] = ('n', out[-1][1] + m[i])
            else: out.append(('n', m[i]))
            i += 1
    return out

# ------------------------------------------------------------------ Word
def _omml(m):
    def run(t): return f'<m:r><m:rPr><m:sty m:val="p"/></m:rPr><w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">{t.replace("&","&amp;").replace("<","&lt;")}</m:t></m:r>'
    def conv(m):
        x = ''
        for st, v in atoms(m):
            if st == 'n': x += run(v)
            elif st == 'frac': x += f'<m:f><m:num>{conv(v[0])}</m:num><m:den>{conv(v[1])}</m:den></m:f>'
            elif st == 'rad': x += f'<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>{conv(v)}</m:e></m:rad>'
            else:
                # attach to the last character of the previous run
                mm = re.search(r'<m:r>(?:(?!<m:r>).)*?<m:t xml:space="preserve">([^<]*)</m:t></m:r>$', x)
                base = mm[1]; x = x[:mm.start()] + (run(base[:-1]) if base[:-1] else '')
                tag, el = ('sSup', 'sup') if st == 'sup' else ('sSub', 'sub')
                x += f'<m:{tag}><m:e>{run(base[-1])}</m:e><m:{el}>{conv(v)}</m:{el}></m:{tag}>'
        return x
    W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    return parse_xml(f'<m:oMath xmlns:m="{M_NS}" xmlns:w="{W}">{conv(m)}</m:oMath>')

def _run(p, text, size, bold, color, rtl, vert=None):
    r = p.add_run(text); f = r.font
    f.name = FONT; f.size = Pt(size); f.bold = bold
    if color: f.color.rgb = RGBColor.from_string(color)
    pr = r._r.get_or_add_rPr()
    pr.rFonts.set(qn('w:cs'), FONT); pr.rFonts.set(qn('w:hAnsi'), FONT)
    cs = OxmlElement('w:szCs'); cs.set(qn('w:val'), str(int(size * 2)))
    pr.find(qn('w:sz')).addnext(cs)
    if bold:
        b = OxmlElement('w:bCs'); pr.find(qn('w:b')).addnext(b)
    if vert == 'sup': f.superscript = True
    if vert == 'sub': f.subscript = True
    if rtl: pr.append(OxmlElement('w:rtl'))
    return r

class Doc:
    def __init__(self, head, landscape=False, size=11.5):
        self.d = Document(); self.size = size
        s = self.d.sections[0]
        s.page_width, s.page_height = Cm(21), Cm(29.7)
        s.left_margin = s.right_margin = Cm(1.8); s.top_margin = Cm(1.7); s.bottom_margin = Cm(1.5)
        st = self.d.styles['Normal']; st.font.name = FONT; st.font.size = Pt(size)
        st.element.rPr.rFonts.set(qn('w:cs'), FONT)
        bd = OxmlElement('w:bidi'); s._sectPr.append(bd)
        for part, text in ((s.header, head), (s.footer, 'إقرأ · Iqrra · iqrra.com')):
            self.fill(part.paragraphs[0], text, 8.5, color=GREY)
        s.header_distance = Cm(.8); s.footer_distance = Cm(.7)
    def fill(self, p, text, size=None, bold=False, color=None, align=None, after=4, before=0, keep=False):
        size = size or self.size
        pr = p._p.get_or_add_pPr(); b = OxmlElement('w:bidi'); pr.append(b)
        p.alignment = {'c': WD_ALIGN_PARAGRAPH.CENTER, 'l': WD_ALIGN_PARAGRAPH.RIGHT}.get(align, WD_ALIGN_PARAGRAPH.LEFT)
        pf = p.paragraph_format; pf.space_after = Pt(after); pf.space_before = Pt(before); pf.line_spacing = 1.2; pf.keep_with_next = keep
        for kind, s, bb in segs(text):
            bb = bb or bold
            if kind == 'ar': _run(p, s, size, bb, color, True); continue
            if '\\f' in s or '\\r' in s: p._p.append(_omml(s)); continue
            ats = atoms(s)
            for k, (st, v) in enumerate(ats):
                _run(p, (LRM if k == 0 else '') + v + (LRM if k == len(ats) - 1 else ''), size, bb, color, False, None if st == 'n' else st)
        return p
    def p(self, text='', **k): return self.fill(self.d.add_paragraph(), text, **k)
    def title(self, t, sub=''):
        self.p(t, size=20, bold=True, color=NAVY, after=2)
        if sub: self.p(sub, size=11, color=GREY, after=8)
    def h(self, t): self.p(t, size=14, bold=True, color=TEAL, before=10, after=4, keep=True)
    def h2(self, t): self.p(t, size=12, bold=True, color=NAVY, before=6, after=3, keep=True)
    def li(self, items, mark='•'):
        for i, t in enumerate(items, 1):
            q = self.p(f'{mark if mark != "n" else str(i) + "."} {t}', after=2)
            q.paragraph_format.left_indent = Cm(.5); q.paragraph_format.first_line_indent = Cm(-.4)
    def lines(self, n):
        for _ in range(n):
            q = self.p('', after=0); pr = q._p.get_or_add_pPr()
            q.paragraph_format.line_spacing = 1.55
            bd = parse_xml('<w:pBdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:bottom w:val="dotted" w:sz="4" w:space="1" w:color="A9B5BD"/><w:between w:val="dotted" w:sz="4" w:space="1" w:color="A9B5BD"/></w:pBdr>')
            pr.insert_element_before(bd, 'w:shd', 'w:tabs', 'w:suppressAutoHyphens', 'w:bidi', 'w:spacing', 'w:ind', 'w:jc')
    def table(self, rows, widths, head=True, size=None, fill=None, center=()):
        size = size or self.size - 1
        t = self.d.add_table(rows=0, cols=len(widths)); t.style = 'Table Grid'; t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = False
        pr = t._tbl.tblPr; pr.append(OxmlElement('w:bidiVisual'))
        for ci, w in enumerate(widths): t.columns[ci].width = Cm(w)
        for ri, row in enumerate(rows):
            cells = t.add_row().cells
            tr = t.rows[-1]._tr.get_or_add_trPr(); tr.append(OxmlElement('w:cantSplit'))
            if head and ri == 0: tr.append(OxmlElement('w:tblHeader'))
            for ci, (c, v) in enumerate(zip(cells, row)):
                c.width = Cm(widths[ci])
                hd = head and ri == 0
                bg = NAVY if hd else (fill if fill and ci == 0 else None)
                if bg:
                    c._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" w:val="clear" w:color="auto" w:fill="{bg}"/>'))
                parts = v.split('\n')
                for k, line in enumerate(parts):
                    q = c.paragraphs[0] if k == 0 else c.add_paragraph()
                    self.fill(q, line, size, bold=hd, color='FFFFFF' if hd else None, after=2, before=2, align='c' if ci in center else None)
        self.p('', size=5, after=2)
        return t
    def img(self, path, w):
        q = self.d.add_paragraph(); q.alignment = WD_ALIGN_PARAGRAPH.CENTER; q.add_run().add_picture(path, width=Cm(w))
    def br(self): self.d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
    def save(self, path): self.d.save(path); print(path)

# ------------------------------------------------------------------ PowerPoint
from pptx import Presentation
from pptx.util import Inches, Pt as PPt, Emu
from pptx.dml.color import RGBColor as PRGB
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.oxml.ns import qn as pqn

class Deck:
    def __init__(self, foot):
        self.d = Presentation(); self.d.slide_width, self.d.slide_height = Inches(13.333), Inches(7.5); self.foot = foot; self.n = 0
    def slide(self, title, notes, kicker='', dark=False):
        s = self.d.slides.add_slide(self.d.slide_layouts[6]); self.s = s; self.n += 1
        s.background.fill.solid(); s.background.fill.fore_color.rgb = PRGB.from_string(NAVY if dark else 'FBFAF6')
        if not dark:
            self.box(12.98, 0, .353, 7.5, TEAL)
            if kicker: self.text(kicker, .7, .32, 11.9, .4, 15, color=TEAL, bold=True)
            self.text(title, .7, .66, 11.9, .8, 31, color=NAVY, bold=True)
            self.text(f'{self.foot}  ·  {self.n}', .7, 7.02, 11.9, .3, 11, color=GREY)
        s.notes_slide.notes_text_frame.text = re.sub(r'[$*]|\^|_', '', notes)
        for p in s.notes_slide.notes_text_frame.paragraphs:
            pr = p._p.get_or_add_pPr(); pr.set('rtl', '1'); pr.set('algn', 'r')
        return s
    def box(self, x, y, w, h, fill, line=None, shape=MSO_SHAPE.RECTANGLE, lw=1.25):
        b = self.s.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h)); b.shadow.inherit = False
        if fill: b.fill.solid(); b.fill.fore_color.rgb = PRGB.from_string(fill)
        else: b.fill.background()
        if line: b.line.color.rgb = PRGB.from_string(line); b.line.width = PPt(lw)
        else: b.line.fill.background()
        if shape == MSO_SHAPE.ROUNDED_RECTANGLE: b.adjustments[0] = .08
        return b
    def text(self, text, x, y, w, h, size=22, color='1B2A36', bold=False, align='r', anchor='t', gap=6, tight=False):
        """text: string or list of lines; align r (right, reading start), c, l"""
        b = self.s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)); tf = b.text_frame; tf.word_wrap = True
        tf.margin_left = tf.margin_right = Inches(.05); tf.margin_top = tf.margin_bottom = Inches(.02)
        tf.vertical_anchor = {'t': MSO_ANCHOR.TOP, 'm': MSO_ANCHOR.MIDDLE}[anchor]
        for i, line in enumerate([text] if isinstance(text, str) else text):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            pr = p._p.get_or_add_pPr(); pr.set('rtl', '1')
            p.alignment = {'r': PP_ALIGN.RIGHT, 'c': PP_ALIGN.CENTER, 'l': PP_ALIGN.LEFT}[align]
            p.space_after = PPt(gap); p.line_spacing = 1.0 if tight else 1.12
            for kind, s, bb in segs(line):
                bb = bb or bold
                if kind == 'ar': self._r(p, s, size, bb, color, 'ar-JO'); continue
                self._r(p, LRM, size, bb, color, 'en-US')
                for st, v in self._flat(s): self._r(p, v, size, bb, color, 'en-US', {'sup': 30000, 'sub': -25000}.get(st))
                self._r(p, LRM, size, bb, color, 'en-US')
        return b
    def _flat(self, m):
        for st, v in atoms(m):
            if st == 'frac':
                for k, q in enumerate(v):
                    if k: yield 'n', '/'
                    wrap = bool(re.search('[ +\u2212\u00a0]', q))
                    if wrap: yield 'n', '('
                    yield from self._flat(q)
                    if wrap: yield 'n', ')'
            elif st == 'rad':
                yield from [('n', '\u221a' + v + ' ')] if len(v) == 1 else [('n', '\u221a(' + v + ')')]
            else: yield st, v
    def _r(self, p, t, size, bold, color, lang, base=None):
        r = p.add_run(); r.text = t; f = r.font; f.size = PPt(size); f.bold = bold; f.name = FONT; f.color.rgb = PRGB.from_string(color)
        pr = r._r.get_or_add_rPr(); pr.set('lang', lang)
        if base: pr.set('baseline', str(base))
        from lxml import etree
        cs = etree.SubElement(pr, pqn('a:cs')); cs.set('typeface', FONT)
    def card(self, x, y, w, h, text, size=22, fill='FFFFFF', line='D5DDE2', color='1B2A36', bold=False, align='r', anchor='m', gap=6):
        self.box(x, y, w, h, fill, line, MSO_SHAPE.ROUNDED_RECTANGLE)
        return self.text(text, x + .15, y + .08, w - .3, h - .16, size, color, bold, align, anchor, gap)
    def table(self, rows, x, y, w, rh, widths, size=20, center=True, ar=False):
        # ar: Arabic table, first column on the right. Columns are reversed here, not by the rtl flag, so every viewer agrees.
        if ar: rows, widths = [r[::-1] for r in rows], widths[::-1]
        t = self.s.shapes.add_table(len(rows), len(widths), Inches(x), Inches(y), Inches(w), Inches(rh * len(rows))).table
        t._tbl.tblPr.set('firstRow', '0'); t._tbl.tblPr.set('bandRow', '0')
        for i, v in enumerate(widths): t.columns[i].width = Inches(v)
        for ri, row in enumerate(rows):
            t.rows[ri].height = Inches(rh)
            for ci, v in enumerate(row):
                c = t.cell(ri, ci); c.vertical_anchor = MSO_ANCHOR.MIDDLE; c.fill.solid()
                c.fill.fore_color.rgb = PRGB.from_string(NAVY if ri == 0 else ('FFFFFF' if ri % 2 else 'F1F5F6'))
                p = c.text_frame.paragraphs[0]; p._p.get_or_add_pPr().set('rtl', '1'); p.alignment = PP_ALIGN.CENTER if center else PP_ALIGN.RIGHT
                col = 'FFFFFF' if ri == 0 else '1B2A36'
                for kind, s, bb in segs(v):
                    if kind == 'ar': self._r(p, s, size, bb or ri == 0, col, 'ar-JO'); continue
                    self._r(p, LRM, size, bb, col, 'en-US')
                    for st, q in self._flat(s): self._r(p, q, size, bb or ri == 0, col, 'en-US', {'sup': 30000, 'sub': -25000}.get(st))
                    self._r(p, LRM, size, bb, col, 'en-US')
    def img(self, path, x, y, w): self.s.shapes.add_picture(path, Inches(x), Inches(y), width=Inches(w))
    def save(self, path): self.d.save(path); print(path)

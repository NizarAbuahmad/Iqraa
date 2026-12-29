import os, numpy as np, matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_figs'); os.makedirs(D, exist_ok=True)
def grid(name, xr, yr, curves=(), pts=(), xl='x', yl='y', ys=1, size=(5, 4), closed=(), vl=(), hl=(), lab=()):
    fig, a = plt.subplots(figsize=size, dpi=200)
    a.set_xlim(*xr); a.set_ylim(*yr); a.grid(True, color='#d5dde2', lw=.7); a.set_axisbelow(True)
    for s in ('top', 'right'): a.spines[s].set_visible(False)
    a.spines['left'].set_position('zero'); a.spines['bottom'].set_position('zero')
    a.set_xticks([k for k in range(int(np.ceil(xr[0])), int(xr[1]) + 1) if k]); a.set_yticks([k for k in range(int(yr[0]), int(yr[1]) + 1, ys) if k])
    a.tick_params(labelsize=9)
    a.annotate(xl, (1.015, a.transData.transform((0, 0))[1]), xycoords=('axes fraction', 'data'), xytext=(xr[1], 0), textcoords='data', fontsize=13, style='italic', va='bottom', ha='right')
    a.text(0, yr[1], ' ' + yl, fontsize=13, style='italic', va='top', ha='left')
    for f, lo, hi in curves:
        X = np.linspace(lo, hi, 500); a.plot(X, f(X), color='#0F6E6E', lw=2.6)
    for x in vl: a.axvline(x, color='#B45309', ls='--', lw=1.8)
    for y in hl: a.axhline(y, color='#B45309', ls='--', lw=1.8)
    for x, y in pts: a.plot([x], [y], 'o', color='#B45309', ms=7, zorder=5)
    for x, y, t, dx, dy in lab: a.annotate(t, (x, y), xytext=(dx, dy), textcoords='offset points', fontsize=11, color='#12304A')
    fig.tight_layout(pad=.4); p = f'{D}/{name}.png'; fig.savefig(p); plt.close(fig); return p
def all_figs():
    f = lambda x: x**3 - 4*x**2 + 3*x
    P = [(k, f(k)) for k in range(-1, 5)]
    r = {}
    r['cubic'] = grid('cubic', (-2, 5), (-10, 14), [(f, -1, 4)], P, ys=2, size=(5.4, 4.6))
    r['blank'] = grid('blank', (-4, 4), (-16, 16), ys=4, size=(5.2, 3.7))
    g = lambda x: x**3 - 4*x
    r['w2'] = grid('w2', (-4, 4), (-16, 16), [(g, -3, 3)], [(k, g(k)) for k in range(-3, 4)], ys=4, size=(5.2, 3.7))
    h = lambda x: 3/(x - 2) + 1
    r['w9'] = grid('w9', (-5, 8), (-6, 8), [(h, -5, 1.55), (h, 2.4, 8)], [(-1, 0), (1, -2), (3, 4), (5, 2)], ys=2, size=(5.2, 3.7), vl=[2], hl=[1])
    s = lambda t: t**2 - 6*t + 5
    r['pos'] = grid('pos', (-.5, 7), (-6, 7), [(s, 0, 6)], [(0, 5), (1, 0), (3, -4), (5, 0), (6, 5)], xl='t', yl='s(t)', ys=2, size=(5.4, 4.4),
                    lab=[(0, 5, '(0, 5)', 8, 2), (3, -4, '(3, -4)', 6, -14), (6, 5, '(6, 5)', -46, 4)])
    return r

"""Checks every numeric answer printed in the pack. Run: python3 verify.py  (needs sympy)"""
from sympy import *
from sympy import Rational as R
x, t, n = symbols('x t n')
N = [0]
def ok(name, cond):
    N[0] += 1
    assert bool(cond), 'WRONG: ' + name
eq = lambda a, b: simplify(a - b) == 0

# ---------------------------------------------------------------- maths worksheet
f = x**3 - 4*x
ok('w2 table', [f.subs(x, k) for k in range(-3, 4)] == [-15, 0, 3, 0, -3, 0, 15])
ok('w2 zeros', set(solve(f)) == {-2, 0, 2})
ok('w2 range', (minimum(f, x, Interval(-3, 3)), maximum(f, x, Interval(-3, 3))) == (-15, 15))
f, g = 3*x**3 - 2*x**2 + 5, x**3 + 4*x**2 - 6*x - 1
ok('w3 sum', eq(f + g, 4*x**3 + 2*x**2 - 6*x + 4)); ok('w3 diff', eq(f - g, 2*x**3 - 6*x**2 + 6*x + 6))
ok('w4', eq((2*x - 3)*(x**2 + 4*x - 5), 2*x**3 + 5*x**2 - 22*x + 15))
s = 2*t**2 - 14*t + 20
ok('w5', s.subs(t, 0) == 20 and s.subs(t, 3) == -4 and set(solve(s)) == {2, 5} and set(solve(s - 20)) == {0, 7})
ok('w6', div(2*x**3 + x**2 - 5*x + 8, x + 2, x) == (2*x**2 - 3*x + 1, 6))
ok('w7', div(x**3 - 7*x + 3, x - 2, x) == (x**2 + 2*x - 3, -3))
ok('w8', set(solve(x**2 - 9)) == {-3, 3} and solveset(x**2 + 1, x, S.Reals) == S.EmptySet)
f = 3/(x - 2) + 1
ok('w9 asym', limit(f, x, oo) == 1 and limit(f, x, 2, '+') == oo and [f.subs(x, k) for k in (-1, 1, 3, 5)] == [0, -2, 4, 2])
g = (5*x + 1)/(x + 1)
ok('w10', eq(g, 5 - 4/(x + 1)) and limit(g, x, oo) == 5)
f, g = 2*x - 5, x**2 + 1
C = lambda p, q: expand(p.subs(x, q))
ok('w11', C(f, g).subs(x, 3) == 15 and C(g, f).subs(x, 3) == 2)
ok('w12', eq(C(f, g), 2*x**2 - 3) and eq(C(g, f), 4*x**2 - 20*x + 26))
ok('w13', solve(Eq(6/(x + 2), 1)) == [4])
ok('w14', R(8, 10)*(60 - 5) == 44 and R(8, 10)*60 - 5 == 43)
ok('w15', eq(4*((x + 7)/4) - 7, x))
ok('w16', eq((sqrt(x + 3))**2 - 3, x))
f, h = (2*x + 1)/(x - 3), (3*x + 1)/(x - 2)
ok('w17', eq(f.subs(x, h), x) and eq(h.subs(x, f), x))
ok('w18', eq(C(5*x + 10, x/5 - 2), x) and eq(C(x/5 - 2, 5*x + 10), x))
T = lambda e, k=4: [e.subs(n, i) for i in range(1, k + 1)]
ok('w19', T(n**2 + 2*n) == [3, 8, 15, 24])
ok('w20', T(5*n + 6) == [11, 16, 21, 26] and T(n**2 - 2) == [-1, 2, 7, 14] and T(n**3 + 2) == [3, 10, 29, 66])
ok('w21', T(2*n + 2, 3) == [4, 6, 8] and solve(2*n + 2 - 30) == [14])
f = 3*x + 2
ok('w22', eq(C(f, f), 9*x + 8) and solve(f - 11) == [3])
# ---------------------------------------------------------------- maths quiz
ok('q2', degree(expand((4 - x**3)*(2*x**2 + 1)), x) == 5)
ok('q3', limit(-4/(x + 3) + 2, x, oo) == 2)
f, g = x**2 - 1, x + 3
ok('q4', C(f, g).subs(x, 1) == 15 and C(g, f).subs(x, 1) == 3 and f.subs(x, 1)*g.subs(x, 1) == 0 and f.subs(x, 1) + g.subs(x, 1) == 4)
ok('q5', eq(((3*x + 4) - 4)/3, x))
ok('q6', T(3*n + 4) == [7, 10, 13, 16])
s = t**2 - 9*t + 14
ok('qB', s.subs(t, 0) == 14 and s.subs(t, 4) == -6 and set(solve(s)) == {2, 7})
ok('qC', div(3*x**3 - x**2 - 3*x + 5, x + 1, x) == (3*x**2 - 4*x + 1, 4))
ok('qD', eq(sqrt(x**2 + 5 - 5)**2, x**2))
ok('qE', C(2*x + 1, x**2) == 2*x**2 + 1 and C(x**2, 2*x + 1) == expand((2*x + 1)**2))
# ---------------------------------------------------------------- maths slides / plan
f = x**3 - 4*x**2 + 3*x
ok('s graph', [f.subs(x, k) for k in range(-1, 5)] == [-8, 0, 0, -2, 0, 12] and set(solve(f)) == {0, 1, 3}
   and minimum(f, x, Interval(-1, 4)) == -8 and maximum(f, x, Interval(-1, 4)) == 12)
f, g = 4*x**3 - x + 6, x**3 + 2*x**2 - 5*x + 1
ok('s add', eq(f + g, 5*x**3 + 2*x**2 - 6*x + 7) and eq(f - g, 3*x**3 - 2*x**2 + 4*x + 5))
ok('s mul', eq((x**2 - 3*x + 2)*(2*x + 5), 2*x**3 - x**2 - 11*x + 10))
s = t**2 - 6*t + 5
ok('s pos', s.subs(t, 0) == 5 and set(solve(s)) == {1, 5} and s.subs(t, 3) == -4 and set(solve(s - 5)) == {0, 6} and s.subs(t, 4) == -3)
ok('s hinge', eq(expand((x + 4)*(x - 4)), x**2 - 16) and eq((x**2 + 2*x) - (3*x - 5), x**2 - x + 5))
ok('exit5', eq((x**2 - 2)*(3*x + 1), 3*x**3 + x**2 - 6*x - 2))
ok('exit2', [(x**2 - 2*x - 3).subs(x, k) for k in range(-2, 5)] == [5, 0, -3, -4, -3, 0, 5])
s = t**2 - 5*t + 4
ok('exit pos', s.subs(t, 0) == 4 and set(solve(s)) == {1, 4} and s.subs(t, 2) == -2)

# ---------------------------------------------------------------- chemistry
A = dict(H=1, C=12, N=14, O=16, Na=23, Mg=24, Al=27, S=32, Cl=35.5, K=39, Ca=40, Fe=56, Cu=64, Zn=65, Ag=108, Hg=201)
import re
from collections import Counter
def parse(fm):
    fm = fm.replace(' ', '')
    def go(i):
        c = Counter()
        while i < len(fm) and fm[i] != ')':
            if fm[i] == '(':
                sub, i = go(i + 1); i += 1
            else:
                m = re.match(r'[A-Z][a-z]?', fm[i:]); sub = Counter({m[0]: 1}); i += len(m[0])
            m = re.match(r'\d+', fm[i:]); k = int(m[0]) if m else 1; i += len(m[0]) if m else 0
            for e in sub: c[e] += sub[e]*k
        return c, i
    return go(0)[0]
M = lambda fm: sum(A[e]*k for e, k in parse(fm).items())
def bal(s):
    L, Rr = s.split('->')
    def side(p):
        c = Counter()
        for term in p.split('+'):
            m = re.match(r'\s*(\d*)\s*(\S+)', term); k = int(m[1] or 1)
            for e, q in parse(m[2]).items(): c[e] += q*k
        return c
    ok('balance ' + s, side(L) == side(Rr))
for s in ['4Al + 3O2 -> 2Al2O3', 'C3H8 + 5O2 -> 3CO2 + 4H2O', '2KClO3 -> 2KCl + 3O2', '2Al + 3CuSO4 -> Al2(SO4)3 + 3Cu',
          'CaO + CO2 -> CaCO3', 'Zn + CuSO4 -> ZnSO4 + Cu', '2C4H10 + 13O2 -> 8CO2 + 10H2O', '2Na + Cl2 -> 2NaCl', '2Mg + O2 -> 2MgO',
          'N2 + 3H2 -> 2NH3', '2Al + 3Cl2 -> 2AlCl3', 'CaCO3 -> CaO + CO2', 'C2H4 + 3O2 -> 2CO2 + 2H2O', '2H2O2 -> 2H2O + O2',
          '2Fe + 3Cl2 -> 2FeCl3', 'Zn + 2AgNO3 -> Zn(NO3)2 + 2Ag', '2HgO -> 2Hg + O2', 'H2 + Cl2 -> 2HCl', '2H2 + O2 -> 2H2O',
          'CH4 + 2O2 -> CO2 + 2H2O', '4Na + O2 -> 2Na2O', '2Fe2O3 + 3C -> 4Fe + 3CO2', 'Fe + CuSO4 -> FeSO4 + Cu', 'Cu + S -> CuS',
          'CuCO3 -> CuO + CO2', 'C + O2 -> CO2', '2H2O -> 2H2 + O2', 'Mg + 2HCl -> MgCl2 + H2', '2K + Cl2 -> 2KCl', '2C2H6 + 7O2 -> 4CO2 + 6H2O',
          'Mg + CuSO4 -> MgSO4 + Cu', 'Pb(NO3)2 + 2KI -> PbI2 + 2KNO3', 'Cu(OH)2 -> CuO + H2O', '4K + O2 -> 2K2O', '3Fe + 2O2 -> Fe3O4', 'Fe + S -> FeS']:
    bal(s)
near = lambda a, b, e=0.06: abs(a - b) < e
ok('c4', near(12/24*40, 20) and 20 - 12 == 8)
ok('c6', near(.75*35 + .25*37, 35.5, 1e-9))
ok('c7', (M('NH3'), M('H2SO4'), M('CaCO3'), M('Al2(SO4)3')) == (17, 98, 100, 342))
ok('c8', near(22/M('CO2'), .5, 1e-9) and near(.25*M('NaOH'), 10, 1e-9))
ok('c9', near(36/M('H2O')*6.02, 12.04, 1e-9)); ok('c10', .5*2*6.02 == 6.02)
ok('c11', near(28/M('NH4NO3')*100, 35, 1e-9) and near(28/M('CO(NH2)2')*100, 46.7))
ok('c12', near((60/16)/(40/32), 3, 1e-9)); ok('c13', M('CH2O') == 30 and M('C2H4O2') == 60)
ok('c14', near(4.5*2/3, 3, 1e-9)); ok('c15', near(5.4/27*M('AlCl3'), 26.7, 1e-6))
ok('c16', near(11/M('C3H8')*3*M('CO2'), 33, 1e-9))
ok('c17', near(25/100*M('CaO'), 14, 1e-9) and 10.5/14 == .75); ok('c18', near(7.04/44*100, 16, 1e-9) and 16/20 == .8)
ok('cq3', M('Ca(NO3)2') == 164); ok('cq4', near(8/40, .2, 1e-9))
ok('cq5', max(['H2', 'O2', 'N2', 'CO2'], key=lambda q: 1/M(q)) == 'H2')
ok('cqC', near(112/M('Fe2O3')*100, 70, 1e-9) and near(.7*40, 28, 1e-9))
ok('cqD', M('KClO3') == 122.5 and near(24.5/122.5, .2, 1e-9) and near(.3*32, 9.6, 1e-9) and near(8.16/9.6*100, 85, 1e-9))
ok('cqE', 64/32 == 2); ok('book HgO', near(92.61 + 7.39, 100, 1e-9))
ok('plan c', 6 + 3 == 9 and near(48 + 32, 80, 1e-9))
print(N[0], 'checks passed')

# ---- every equation printed anywhere in the chemistry files: balanced, or on the list of ones meant to be unbalanced
def scan():
    import re, os
    here = os.path.dirname(os.path.abspath(__file__)); seen = set()
    def side(s):
        tot = {}
        for sp in re.sub(r'\((s|l|g|aq)\)', '', s).split('+'):
            m = re.match(r'(\d*)(.*)', sp.strip()); k = int(m[1] or 1)
            def cnt(f, k):
                for g, gn, e, n in re.findall(r'\(([^)]*)\)(\d*)|([A-Z][a-z]?)(\d*)', f):
                    if g: cnt(g, k * int(gn or 1))
                    else: tot[e] = tot.get(e, 0) + k * int(n or 1)
            cnt(m[2], k)
        return tot
    for f in ('chem_docs.py', 'chem_deck.py'):
        for eq in re.findall(r'\$([^$]*→[^$]*)\$', open(os.path.join(here, f), encoding='utf8').read()):
            q = re.sub(r'[_{}]', '', eq)
            if 'B' in re.sub('Br|Ba', '', q) or not re.search('[A-Z]', q): continue   # A + B patterns, blanks
            a, b = q.split('→')
            if side(a) != side(b): seen.add(re.sub(r'\((s|l|g|aq)\)', '', q))
    return seen
UNBALANCED = {'H2+O2→H2O', 'Fe2O3+C→Fe+CO2', 'Na+O2→Na2O', 'Mg+O2→MgO', 'Mg+O2→MgO2', 'C2H4+O2→CO2+H2O', 'Fe+Cl2→FeCl3', 'Zn+AgNO3→Zn(NO3)2+Ag',
              'C3H8+O2→CO2+H2O', 'C3H8+O2→3CO2+H2O', 'C3H8+O2→3CO2+4H2O', 'K+Cl2→KCl', 'C2H6+O2→CO2+H2O'}
got = scan()
print('unexpected unbalanced:', got - UNBALANCED or 'none')
assert got <= UNBALANCED

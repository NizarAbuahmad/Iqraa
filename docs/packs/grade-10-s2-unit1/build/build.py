import os, sys, subprocess
H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import verify, figs, maths_docs
OUT = os.environ.get('PACK_PDF') or os.path.dirname(H); F = figs.all_figs()
maths_docs.build(OUT, F)
for m in ('maths_deck', 'chem_docs', 'chem_deck'):
    if os.path.exists(f'{H}/{m}.py'): __import__(m).build(OUT, F)

# PDFs for printing: build a second copy with PDF-safe spaces, then convert it
if not os.environ.get('PACK_PDF') and '--pdf' in sys.argv:
    import glob, tempfile
    T = tempfile.mkdtemp(); subprocess.run([sys.executable, __file__], env={**os.environ, 'PACK_PDF': T}, check=True, stdout=subprocess.DEVNULL)
    subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', OUT + '/pdf', *glob.glob(T + '/*.*x')], check=True, stdout=subprocess.DEVNULL)

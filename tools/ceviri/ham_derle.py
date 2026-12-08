"""Tek seferlik: ham/*.txt içindeki çevirileri diller/<dil>.json dosyalarına döker (anahtar: Türkçe metin)."""
import json, glob, os, sys, re
sys.path.insert(0, os.path.dirname(__file__))
from html_parca import kimlik
kaynak = dict(l.split('\t', 1) for l in open('/tmp/kaynak.tsv', encoding='utf8').read().split('\n') if l)
diller = {d: {} for d in ('en', 'sv', 'de', 'fr')}
kid = None
for dosya in sorted(glob.glob(os.path.join(os.path.dirname(__file__), 'ham', '*.txt'))):
    for satir in open(dosya, encoding='utf8').read().split('\n'):
        if not satir.strip():
            continue
        if satir.startswith('#'):
            p = satir[1:].split()
            kid = p[0]
            assert kid in kaynak, (dosya, kid)
            if len(p) > 1 and p[1] == '=':
                for d in diller:
                    diller[d][kaynak[kid]] = kaynak[kid]
            continue
        d, metin = satir.split(': ', 1)
        assert d in diller, satir
        diller[d][kaynak[kid]] = metin
os.makedirs(os.path.join(os.path.dirname(__file__), 'diller'), exist_ok=True)
for d, m in diller.items():
    eksik = [k for k in kaynak.values() if k not in m]
    print(d, len(m), 'eksik', len(eksik))
    for e in eksik[:400]:
        print('   ', kimlik(e), e[:90])
    # yer tutucu denetimi
    for tr, c in m.items():
        if sorted(re.findall(r'</?\d+/?>', tr)) != sorted(re.findall(r'</?\d+/?>', c)):
            print('  YER TUTUCU', d, tr[:60], '=>', c[:60])
    json.dump(m, open(os.path.join(os.path.dirname(__file__), 'diller', d + '.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)

# ek metinler (betikler, WhatsApp mesajları, dil seçici) ve galeri kalıbı
sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'ham'))
from ek import EK
KALIP = {'en': 'Plate {n}, enlarge photo: {x}', 'sv': 'Plansch {n}, förstora bilden: {x}', 'de': 'Tafel {n}, Foto vergrößern: {x}', 'fr': 'Planche {n}, agrandir la photo : {x}'}
for i, d in enumerate(('en', 'sv', 'de', 'fr')):
    yol = os.path.join(os.path.dirname(__file__), 'diller', d + '.json')
    m = json.load(open(yol, encoding='utf8'))
    for satir in EK:
        m[satir[0]] = satir[i + 1]
    for tr in kaynak.values():
        mm = re.match(r'^Levha (\d\d), fotoğrafı büyüt: (.+)$', tr)
        if mm:
            m[tr] = KALIP[d].format(n=mm.group(1), x=m[mm.group(2)])
    json.dump(m, open(yol, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(d, 'toplam', len(m), 'eksik', len([k for k in kaynak.values() if k not in m]))

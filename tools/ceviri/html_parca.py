"""Türkçe sayfaları çevrilebilir parçalara ayırır ve çevirileri aynı yere geri yazar.

Sayfa, etiketler ve metinler olarak okunur; kaynağın kendisi korunur, yalnız metin parçaları
ve seçili öznitelikler değişir. Bir parça, satır içi etiketleriyle (a, span, strong...) bir
cümle ya da başlıktır; içindeki etiketler <1>...</1> gibi numaralı yer tutuculara çevrilir ki
çeviri dosyasında sınıf adları ve adresler dolaşmasın.
"""
import hashlib
import re

SATIR_ICI = {'a', 'span', 'strong', 'em', 'b', 'i', 'br', 'small', 'sup', 'sub', 'abbr', 'cite', 'q',
             'time', 'textpath', 'tspan', 'wbr', 'u', 's', 'mark', 'label'}
BOS_ETIKET = {'br', 'wbr', 'img', 'input', 'meta', 'link', 'hr', 'source', 'use', 'path', 'circle', 'rect', 'stop'}
ATLA = {'script', 'style', 'code', 'pre'}
OZNITELIK = ('alt', 'aria-label', 'title', 'placeholder', 'data-cap', 'data-alt', 'aria-roledescription',
             'aria-valuetext')
META_AD = {'description', 'twitter:title', 'twitter:description'}
META_OZELLIK = {'og:title', 'og:description', 'og:site_name', 'og:image:alt'}

PARCA_RE = re.compile(r'<!--.*?-->|<!doctype[^>]*>|</?[a-zA-Z][^<>]*>|[^<]+|<', re.S | re.I)
ETIKET_RE = re.compile(r'<(/?)([a-zA-Z][a-zA-Z0-9-]*)')
HARF_RE = re.compile(r'[A-Za-zÀ-ɏ]')


def kimlik(metin):
    return hashlib.sha1(metin.encode('utf8')).hexdigest()[:8]


def harf_var(metin):
    return bool(HARF_RE.search(re.sub(r'&[a-zA-Z#0-9]+;', '', metin)))


class Parca:
    """Sayfanın bir dilimi: tur 'ham' (olduğu gibi), 'metin' (çevrilir), 'oznitelik' değeri."""
    __slots__ = ('tur', 'ham', 'kaynak', 'etiketler', 'on', 'arka')

    def __init__(self, tur, ham, kaynak=None, etiketler=None, on='', arka=''):
        self.tur, self.ham, self.kaynak, self.etiketler, self.on, self.arka = tur, ham, kaynak, etiketler, on, arka


def _etiket(t):
    m = ETIKET_RE.match(t)
    if not m:
        return None
    ad = m.group(2).lower()
    if m.group(1):
        return ('kapa', ad)
    if ad in BOS_ETIKET or t.endswith('/>'):
        return ('bos', ad)
    return ('ac', ad)


def _agac(belirtecler):
    """Satır içi belirteç dizisini ağaca çevirir. Eşi olmayan etiketler sınır sayılır (None döner)."""
    kok, yigin = [], []
    hedef = kok
    for b in belirtecler:
        e = _etiket(b) if b.startswith('<') else None
        if e is None:
            hedef.append(b)
        elif e[0] == 'bos':
            hedef.append({'ac': b, 'kapa': '', 'ad': e[1], 'cocuk': None})
        elif e[0] == 'ac':
            d = {'ac': b, 'kapa': None, 'ad': e[1], 'cocuk': []}
            hedef.append(d)
            yigin.append((d, hedef))
            hedef = d['cocuk']
        else:
            if not yigin or yigin[-1][0]['ad'] != e[1]:
                return None
            d, hedef = yigin.pop()
            d['kapa'] = b
    if yigin:
        return None
    return kok


def _ust_metin_var(dugumler):
    return any(isinstance(d, str) and harf_var(d) for d in dugumler)


def _ic_metin_var(dugumler):
    for d in dugumler:
        if isinstance(d, str):
            if harf_var(d):
                return True
        elif d['cocuk'] and _ic_metin_var(d['cocuk']):
            return True
    return False


def _yaz(dugumler, cikti):
    """Ağacı parçalara döker: üst düzeyde metni olan dizi tek parça olur, yoksa çocuklara inilir."""
    if not _ic_metin_var(dugumler):
        cikti.append(Parca('ham', _duz(dugumler)))
        return
    if not _ust_metin_var(dugumler):
        for d in dugumler:
            if isinstance(d, str):
                cikti.append(Parca('ham', d))
            elif d['cocuk'] is None:
                cikti.append(Parca('ham', d['ac']))
            else:
                cikti.append(Parca('ham', d['ac']))
                _yaz(d['cocuk'], cikti)
                cikti.append(Parca('ham', d['kapa']))
        return
    # baştaki ve sondaki boşluklar ile metinsiz düğümler parçanın dışında kalır
    bas, son = 0, len(dugumler)
    def metinsiz(d):
        return (isinstance(d, str) and not d.strip()) or (not isinstance(d, str) and not (d['cocuk'] and _ic_metin_var(d['cocuk'])) and d['ad'] != 'br' and False)
    while bas < son and metinsiz(dugumler[bas]):
        bas += 1
    while son > bas and metinsiz(dugumler[son - 1]):
        son -= 1
    on = _duz(dugumler[:bas])
    arka = _duz(dugumler[son:])
    etiketler = []
    kaynak = _yer_tutucu(dugumler[bas:son], etiketler)
    m = re.match(r'^(\s*)(.*?)(\s*)$', kaynak, re.S)
    on += m.group(1)
    arka = m.group(3) + arka
    cikti.append(Parca('metin', None, re.sub(r'\s+', ' ', m.group(2)), etiketler, on, arka))


def _duz(dugumler):
    s = []
    for d in dugumler:
        if isinstance(d, str):
            s.append(d)
        elif d['cocuk'] is None:
            s.append(d['ac'])
        else:
            s.append(d['ac'] + _duz(d['cocuk']) + d['kapa'])
    return ''.join(s)


def _yer_tutucu(dugumler, etiketler):
    s = []
    for d in dugumler:
        if isinstance(d, str):
            s.append(d)
            continue
        etiketler.append((d['ac'], d['kapa']))
        n = len(etiketler)
        if d['cocuk'] is None:
            s.append(f'<{n}/>')
        else:
            s.append(f'<{n}>' + _yer_tutucu(d['cocuk'], etiketler) + f'</{n}>')
    return ''.join(s)


def _dizi_isle(dizi, cikti):
    """Blok etiketleri arasındaki satır içi diziyi işler; eşleşmeyen etiketlerde böler."""
    if not dizi:
        return
    agac = _agac(dizi)
    if agac is not None:
        _yaz(agac, cikti)
        return
    # eşleşmeyen etiket var: etiketleri tek tek sınır say, aradaki dengeli dilimleri işle
    # en uzun dengeli önekleri bul
    i = 0
    while i < len(dizi):
        en_iyi = None
        for j in range(len(dizi), i, -1):
            if _agac(dizi[i:j]) is not None:
                en_iyi = j
                break
        if en_iyi is None:
            cikti.append(Parca('ham', dizi[i]))
            i += 1
        else:
            _yaz(_agac(dizi[i:en_iyi]), cikti)
            i = en_iyi


OZN_RE = re.compile(r'(\s)([a-zA-Z:-]+)="([^"]*)"')


def _etiket_oznitelikleri(b, cikti):
    """Açılış etiketindeki çevrilecek öznitelikleri ayrı parçalara böler."""
    m = ETIKET_RE.match(b)
    ad = m.group(2).lower()
    ozn = dict((k.lower(), v) for _, k, v in OZN_RE.findall(b))
    cevrilecek = set()
    for k in OZNITELIK:
        if k in ozn and harf_var(ozn[k]):
            cevrilecek.add(k)
    if ad == 'meta' and 'content' in ozn and (ozn.get('name') in META_AD or ozn.get('property') in META_OZELLIK):
        cevrilecek.add('content')
    if ad == 'input' and ozn.get('type') in ('submit', 'button') and 'value' in ozn:
        cevrilecek.add('value')
    if not cevrilecek:
        cikti.append(Parca('ham', b))
        return
    son = 0
    for mm in OZN_RE.finditer(b):
        if mm.group(2).lower() in cevrilecek:
            cikti.append(Parca('ham', b[son:mm.start(3)]))
            cikti.append(Parca('oznitelik', None, mm.group(3), []))
            son = mm.end(3)
    cikti.append(Parca('ham', b[son:]))


def ayir(html):
    belirtecler = PARCA_RE.findall(html)
    cikti, dizi = [], []
    atla = None
    i = 0
    while i < len(belirtecler):
        b = belirtecler[i]
        i += 1
        if atla:
            cikti.append(Parca('ham', b))
            e = _etiket(b) if b.startswith('<') else None
            if e and e[0] == 'kapa' and e[1] == atla:
                atla = None
            continue
        e = _etiket(b) if b.startswith('<') and len(b) > 1 and not b.startswith('<!') else None
        if b.startswith('<!'):
            _dizi_isle(dizi, cikti); dizi = []
            cikti.append(Parca('ham', b))
            continue
        if e is None:
            dizi.append(b)
            continue
        if e[1] in SATIR_ICI and not re.search(r'\s(' + '|'.join(OZNITELIK) + r')="', b):
            dizi.append(b)
            continue
        if e[1] in SATIR_ICI:
            # çevrilecek özniteliği olan satır içi etiket: yalın tut, sınır say
            pass
        _dizi_isle(dizi, cikti); dizi = []
        if e[0] in ('ac', 'bos'):
            _etiket_oznitelikleri(b, cikti)
        else:
            cikti.append(Parca('ham', b))
        if e[0] == 'ac' and e[1] in ATLA:
            atla = e[1]
    _dizi_isle(dizi, cikti)
    return cikti


def birlestir(parcalar, cevir):
    """cevir(kaynak, tur) -> çeviri (yer tutuculu). Parçaları yeniden sayfaya dizer."""
    s = []
    for p in parcalar:
        if p.tur == 'ham':
            s.append(p.ham)
            continue
        c = cevir(p.kaynak, p.tur)
        if p.tur == 'metin':
            def koy(m):
                kapa, n, bos = m.group(1), int(m.group(2)), m.group(3)
                ac, kp = p.etiketler[n - 1]
                return kp if kapa else ac
            c = re.sub(r'<(/?)(\d+)(/?)>', koy, c)
            s.append(p.on + c + p.arka)
        else:
            s.append(c.replace('"', '&quot;'))
    return ''.join(s)

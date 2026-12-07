#!/usr/bin/env python3
"""Dil sürümlerini üretir: Türkçe sayfalardan /en/, /sv/, /de/, /fr/ klasörlerini yazar.

    python3 tools/ceviri/uret.py            sayfaları, betik sözlüklerini ve site haritasını üretir
    python3 tools/ceviri/uret.py --denetle  yazmadan denetler; çevirisi eksik metin varsa 1 ile çıkar

Kaynak her zaman kökteki Türkçe sayfalardır. Çeviriler tools/ceviri/diller/<dil>.json dosyalarında,
anahtarı Türkçe metin olan sözlüklerdir (satır içi etiketler <1>...</1> yer tutucularıyla).
Türkçe bir metin değişince betik onu "eksik" diye bildirir ve o parça Türkçe kalır: dört dil
dosyasına yeni metnin çevirisi eklenip betik yeniden çalıştırılır.

Betiğin yazdıkları elle düzenlenmez:
  - en/ sv/ de/ fr/ altındaki sayfalar,
  - assets/js/dil/<dil>.js (betiklerin kullandığı metinler),
  - sitemap.xml,
  - Türkçe sayfalarda <!-- hreflang --> ve <!-- dil --> işaretleri arasındaki bloklar.
"""
import json
import os
import re
import sys
import urllib.parse

BURASI = os.path.dirname(os.path.abspath(__file__))
KOK = os.path.dirname(os.path.dirname(BURASI))
sys.path.insert(0, BURASI)
from html_parca import ayir, birlestir  # noqa: E402

ALAN = 'https://volan.com.tr'
DILLER = ['en', 'sv', 'de', 'fr']
DIL_ADI = {'tr': 'Türkçe', 'en': 'English', 'sv': 'Svenska', 'de': 'Deutsch', 'fr': 'Français'}
YEREL = {'tr': 'tr_TR', 'en': 'en_GB', 'sv': 'sv_SE', 'de': 'de_DE', 'fr': 'fr_FR'}

# Türkçe sayfa adı -> o dildeki sayfa adı. Listede olmayan sayfa çevrilmez.
SAYFALAR = {
    'index':              {'en': 'index',          'sv': 'index',          'de': 'index',             'fr': 'index'},
    'hizmetlerimiz':      {'en': 'services',       'sv': 'tjanster',       'de': 'leistungen',        'fr': 'services'},
    'hakkimizda':         {'en': 'about',          'sv': 'om-oss',         'de': 'ueber-uns',         'fr': 'a-propos'},
    'miras':              {'en': 'heritage',       'sv': 'historia',       'de': 'tradition',         'fr': 'histoire'},
    'tesisimiz':          {'en': 'facility',       'sv': 'anlaggning',     'de': 'werkstatt',         'fr': 'atelier'},
    'iletisim':           {'en': 'contact',        'sv': 'kontakt',        'de': 'kontakt',           'fr': 'contact'},
    'yorumlar':           {'en': 'reviews',        'sv': 'omdomen',        'de': 'bewertungen',       'fr': 'avis'},
    'galeri':             {'en': 'gallery',        'sv': 'galleri',        'de': 'galerie',           'fr': 'galerie'},
    'vizyon-misyon':      {'en': 'vision-mission', 'sv': 'vision-mission', 'de': 'vision-mission',    'fr': 'vision-mission'},
    'degerlerimiz':       {'en': 'values',         'sv': 'varderingar',    'de': 'werte',             'fr': 'valeurs'},
    'kalite-politikamiz': {'en': 'quality-policy', 'sv': 'kvalitetspolicy', 'de': 'qualitaetspolitik', 'fr': 'politique-qualite'},
    'surdurulebilirlik':  {'en': 'sustainability', 'sv': 'hallbarhet',     'de': 'nachhaltigkeit',    'fr': 'developpement-durable'},
    'markalara-ozel':     {'en': 'brand-specific', 'sv': 'markesspecifikt', 'de': 'markenspezifisch',  'fr': 'par-marque'},
    'kvkk-aydinlatma-metni': {'en': 'privacy-notice', 'sv': 'personuppgifter', 'de': 'datenschutzhinweis', 'fr': 'donnees-personnelles'},
    'cerez-politikasi':   {'en': 'cookie-policy',  'sv': 'cookiepolicy',   'de': 'cookie-richtlinie', 'fr': 'politique-cookies'},
}

TELEFON_RE = re.compile(r'(?<!\+90 )\b0(533 765 33 78|312 278 69 90)\b')
ISARET_RE = re.compile(r'[ \t]*<!-- (hreflang|dil|dil-liste) -->.*?<!-- /\1 -->\n?', re.S)
KURE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.8 3.9 5.8 3.9 9s-1.3 6.2-3.9 9c-2.6-2.8-3.9-5.8-3.9-9S9.4 5.8 12 3z"/></svg>'
OK_ISARETI = '<svg class="menu__chev" viewBox="0 0 10 7" aria-hidden="true"><path d="M1 1.2l4 4 4-4"/></svg>'


def oku(yol):
    with open(yol, encoding='utf8') as f:
        return f.read()


def yaz(yol, icerik):
    os.makedirs(os.path.dirname(yol), exist_ok=True)
    if os.path.exists(yol) and oku(yol) == icerik:
        return False
    with open(yol, 'w', encoding='utf8') as f:
        f.write(icerik)
    return True


def kanonik(html):
    m = re.search(r'<link rel="canonical" href="([^"]*)"', html)
    return m.group(1) if m else None


class Adresler:
    """Sayfa adreslerini Türkçe sayfaların kendi kanonik adresindeki düzene göre kurar
    (sonunda .html olsun ya da olmasın)."""

    def __init__(self, uzanti):
        self.uzanti = uzanti

    def yol(self, sayfa, dil):
        ad = sayfa if dil == 'tr' else SAYFALAR[sayfa][dil]
        on = '' if dil == 'tr' else dil + '/'
        return '/' + on + ('' if ad == 'index' else ad + self.uzanti)

    def tam(self, sayfa, dil):
        return ALAN + self.yol(sayfa, dil)

    def goreli(self, sayfa, dil, bulundugu):
        """Sayfanın, `bulundugu` dildeki bir sayfadan verilen göreli adresi."""
        ad = sayfa if dil == 'tr' else SAYFALAR[sayfa][dil]
        dosya = './' if ad == 'index' else ad + self.uzanti
        if dil == bulundugu:
            return dosya
        if bulundugu == 'tr':
            return dil + '/' + ('' if ad == 'index' else dosya)
        if dil == 'tr':
            return '../' + ('' if ad == 'index' else dosya)
        return '../' + dil + '/' + ('' if ad == 'index' else dosya)


SAYFA_BAGI = re.compile(r'^(\./|/)?([a-z0-9-]*?)(\.html)?([?#].*)?$')


def adres_cevir(deger, dil):
    """Bir href/src değerini dil klasöründeki sayfa için yeniden yazar."""
    d = deger.strip()
    if not d or d.startswith(('#', 'http:', 'https:', '//', 'mailto:', 'tel:', 'data:', 'javascript:', '../')):
        return deger
    m = SAYFA_BAGI.match(d)
    if m and (m.group(2) in SAYFALAR or (m.group(2) == '' and (m.group(1) or m.group(4)))):
        on, ad, uz, son = m.group(1) or '', m.group(2) or 'index', m.group(3) or '', m.group(4) or ''
        hedef = SAYFALAR[ad][dil]
        if on == '/':
            return '/' + dil + '/' + ('' if hedef == 'index' and not uz else hedef + uz) + son
        if hedef == 'index' and not uz:
            return './' + son
        return hedef + uz + son
    if d.startswith('/'):
        return deger
    return '../' + (d[2:] if d.startswith('./') else d)


def liste_cevir(deger, dil):
    parcalar = []
    for p in deger.split(','):
        bas = len(p) - len(p.lstrip())
        govde = p.strip().split(' ', 1)
        govde[0] = adres_cevir(govde[0], dil)
        parcalar.append(p[:bas] + ' '.join(govde))
    return ','.join(parcalar)


def hreflang_blogu(sayfa, adresler):
    satirlar = ['<!-- hreflang -->']
    for d in ['tr'] + DILLER:
        satirlar.append(f'<link rel="alternate" hreflang="{d}" href="{adresler.tam(sayfa, d)}">')
    satirlar.append(f'<link rel="alternate" hreflang="x-default" href="{adresler.tam(sayfa, "tr")}">')
    satirlar.append('<!-- /hreflang -->')
    return '\n'.join(satirlar) + '\n'


def dil_bloklari(sayfa, dil, adresler, m):
    """Menüdeki dil seçici: çubukta açılır liste, dar ekranda içindekiler sayfasında satır."""
    etiket = m.get('Dil seçimi', 'Dil seçimi')
    baslik = m.get('Dil', 'Dil')
    maddeler = []
    for d in ['tr'] + DILLER:
        simdiki = ' aria-current="true"' if d == dil else ''
        maddeler.append(f'<li><a href="{adresler.goreli(sayfa, d, dil)}" lang="{d}" hreflang="{d}"{simdiki}>{DIL_ADI[d]}</a></li>')
    liste = ''.join(maddeler)
    cubuk = (f'    <!-- dil -->\n    <details class="menu__dil" data-dil>\n'
             f'      <summary aria-label="{etiket}: {DIL_ADI[dil]}">{KURE}<span>{dil.upper()}</span>{OK_ISARETI}</summary>\n'
             f'      <ul>{liste}</ul>\n    </details>\n    <!-- /dil -->\n')
    satir = (f'      <!-- dil-liste -->\n      <div class="menu__diller">\n        <p id="menu-diller">{baslik}</p>\n'
             f'        <ul aria-labelledby="menu-diller">{liste}</ul>\n      </div>\n      <!-- /dil-liste -->\n')
    return cubuk, satir


def ortak_ekle(html, sayfa, dil, adresler, m):
    """hreflang bloğunu ve dil seçiciyi sayfaya yerleştirir (Türkçe sayfalar dahil)."""
    html = ISARET_RE.sub('', html)
    blok = hreflang_blogu(sayfa, adresler)
    html, n = re.subn(r'(<link rel="canonical"[^>]*>\n?)', lambda mm: mm.group(1) + blok, html, count=1)
    if not n:
        html = html.replace('</head>', blok + '</head>', 1)
    cubuk, satir = dil_bloklari(sayfa, dil, adresler, m)
    html, n1 = re.subn(r'[ \t]*<div class="menu__actions"', lambda mm: cubuk + mm.group(0), html, count=1)
    html, n2 = re.subn(r'[ \t]*<div class="menu__contact">', lambda mm: satir + mm.group(0), html, count=1)
    if not (n1 and n2):
        print(f'  UYARI {sayfa} ({dil}): menü bulunamadı, dil seçici eklenmedi')
    return html


def jsonld_cevir(html, m, eksik):
    duz = {re.sub(r'</?\d+/?>', '', k): v for k, v in m.items()}

    def degis(mm):
        try:
            veri = json.loads(mm.group(2))
        except ValueError:
            return mm.group(0)

        def gez(v):
            if isinstance(v, dict):
                return {k: (gez(x) if k not in ('@type', '@context', 'url', 'image', 'logo', 'sameAs', 'telephone', 'email') else x) for k, x in v.items()}
            if isinstance(v, list):
                return [gez(x) for x in v]
            if isinstance(v, str) and ' ' in v:
                if v in duz:
                    return re.sub(r'</?\d+/?>', '', duz[v])
                if re.search(r'[çğıöşüÇĞİÖŞÜ]', v) and not v.startswith('Bahçekapı'):
                    eksik.add(v)
            return v
        return mm.group(1) + json.dumps(gez(veri), ensure_ascii=False) + mm.group(3)
    return re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', degis, html, flags=re.S)


def sayfa_uret(sayfa, dil, kaynak_html, adresler, m, eksik):
    html = ISARET_RE.sub('', kaynak_html)
    parcalar = ayir(html)

    def cevir(kaynak, tur):
        if kaynak in m:
            return m[kaynak]
        eksik.add(kaynak)
        return kaynak
    html = birlestir(parcalar, cevir)

    # dil ve adres bilgileri
    html = html.replace('<html lang="tr">', f'<html lang="{dil}">', 1)
    html = re.sub(r'(<meta property="og:locale" content=")[^"]*', lambda mm: mm.group(1) + YEREL[dil], html)
    tam = adresler.tam(sayfa, dil)
    html = re.sub(r'(<link rel="canonical" href=")[^"]*', lambda mm: mm.group(1) + tam, html)
    html = re.sub(r'(<meta property="og:url" content=")[^"]*', lambda mm: mm.group(1) + tam, html)

    # yerel dosyalar bir üst klasörde, sayfalar bu klasörde
    html = re.sub(r'(?<=[\s"])(href|src|poster|data-src)="([^"]*)"', lambda mm: f'{mm.group(1)}="{adres_cevir(mm.group(2), dil)}"', html)
    html = re.sub(r'(?<=[\s"])(srcset|imagesrcset|data-srcset)="([^"]*)"', lambda mm: f'{mm.group(1)}="{liste_cevir(mm.group(2), dil)}"', html)
    html = re.sub(r'url\((?![\'"]?(?:#|/|\.\./|https?:|data:))', 'url(../', html)
    html = html.replace('"./assets/', '"../assets/')
    html = re.sub(r'href="\.\./blog"', 'href="/blog"', html)

    # WhatsApp hazır mesajı ziyaretçinin dilinde
    def mesaj(mm):
        tr = urllib.parse.unquote(mm.group(1))
        if tr not in m:
            eksik.add(tr)
            return mm.group(0)
        return '?text=' + urllib.parse.quote(m[tr], safe='')
    html = re.sub(r'\?text=([^"&]*)', mesaj, html)

    html = jsonld_cevir(html, m, eksik)

    # telefonlar uluslararası biçimde
    html = TELEFON_RE.sub(r'+90 \1', html)

    # betiklerin metinleri: sayfadaki ilk betikten önce yüklenir
    sozluk = f'<script src="../assets/js/dil/{dil}.js"></script>\n'
    html, n = re.subn(r'(<script (?:type="module" )?src=")', lambda mm: sozluk + mm.group(1), html, count=1)
    if not n:
        html = html.replace('</head>', sozluk + '</head>', 1)

    return ortak_ekle(html, sayfa, dil, adresler, m)


def betik_anahtarlari():
    """Betiklerde t('...') ya da VOLAN_T('...') ile sarılmış metinler ve ana sayfadaki yorum metinleri."""
    anahtarlar = []
    for kok, _, dosyalar in os.walk(os.path.join(KOK, 'assets', 'js')):
        if os.path.basename(kok) == 'dil':
            continue
        for d in sorted(dosyalar):
            if not d.endswith('.js'):
                continue
            s = oku(os.path.join(kok, d))
            for mm in re.finditer(r"(?<![\w.])(?:t|VOLAN_T)\('((?:[^'\\]|\\.)*)'\)", s):
                anahtarlar.append(mm.group(1).replace("\\'", "'"))
            if d == 'yorumlar.js':
                anahtarlar += [mm.group(1).replace("\\'", "'") for mm in re.finditer(r"^\s*text: '((?:[^'\\]|\\.)*)'", s, re.M)]
            if d == 'galeri.js':
                anahtarlar.append('Levha')
    return list(dict.fromkeys(anahtarlar))


def site_haritasi(adresler):
    s = ['<?xml version="1.0" encoding="UTF-8"?>',
         '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for dil in ['tr'] + DILLER:
        for sayfa in SAYFALAR:
            s.append('  <url>')
            s.append(f'    <loc>{adresler.tam(sayfa, dil)}</loc>')
            for d in ['tr'] + DILLER:
                s.append(f'    <xhtml:link rel="alternate" hreflang="{d}" href="{adresler.tam(sayfa, d)}"/>')
            s.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{adresler.tam(sayfa, "tr")}"/>')
            s.append('  </url>')
    s.append('</urlset>')
    return '\n'.join(s) + '\n'


def main():
    denetle = '--denetle' in sys.argv
    kaynaklar = {s: oku(os.path.join(KOK, s + '.html')) for s in SAYFALAR}
    ornek = kanonik(kaynaklar['hizmetlerimiz']) or ''
    adresler = Adresler('.html' if ornek.endswith('.html') else '')
    sozlukler = {d: json.load(open(os.path.join(BURASI, 'diller', d + '.json'), encoding='utf8')) for d in DILLER}
    anahtarlar = betik_anahtarlari()
    yazilan, toplam_eksik = 0, 0

    for dil in DILLER:
        m = sozlukler[dil]
        eksik = set()
        for sayfa, html in kaynaklar.items():
            cikti = sayfa_uret(sayfa, dil, html, adresler, m, eksik)
            ad = SAYFALAR[sayfa][dil]
            if not denetle:
                yazilan += yaz(os.path.join(KOK, dil, ad + '.html'), cikti)
        betik = {}
        for a in anahtarlar:
            if a in m:
                betik[a] = m[a]
            else:
                eksik.add(a)
        if not denetle:
            govde = json.dumps({'kod': dil, 'm': betik}, ensure_ascii=False, separators=(',', ':'))
            yazilan += yaz(os.path.join(KOK, 'assets', 'js', 'dil', dil + '.js'),
                           '// tools/ceviri/uret.py üretir; elle düzenlenmez.\nwindow.VOLAN_DIL=' + govde + ';\n')
        toplam_eksik += len(eksik)
        print(f'{dil}: {len(kaynaklar)} sayfa, çevirisi eksik {len(eksik)} metin')
        for e in sorted(eksik):
            print('   eksik:', e[:140])

    if not denetle:
        for sayfa, html in kaynaklar.items():
            yazilan += yaz(os.path.join(KOK, sayfa + '.html'), ortak_ekle(html, sayfa, 'tr', adresler, {}))
        yazilan += yaz(os.path.join(KOK, 'sitemap.xml'), site_haritasi(adresler))
        print(f'{yazilan} dosya yazıldı.')
    return 1 if (denetle and toplam_eksik) else 0


if __name__ == '__main__':
    sys.exit(main())

#!/usr/bin/env python3
"""Sayfalardaki fotoğraflara srcset ve sizes ekler, gereken küçük kopyaları üretir.

Telefon masaüstü boyutundaki fotoğrafı indirmesin diye: her <img> (ve <picture> içindeki <source>)
için sayfa farklı ekran genişliklerinde açılır, görselin kapladığı genişlik ölçülür, buna göre
`sizes` yazılır ve asıl dosyanın yanına `ad-640w.webp` gibi küçük kopyalar konur.

    python3 tools/gorsel-srcset.py            # bütün sayfalar
    python3 tools/gorsel-srcset.py index.html # tek sayfa

Yeniden çalıştırılabilir: var olan srcset/sizes silinip yeniden ölçülür. Yeni fotoğraf eklenince
ya da bir bölümün düzeni değişince çalıştırın. Gerekenler: Pillow, Node + Playwright.
`data-srcset-yok` taşıyan görsellere dokunulmaz (kaynağı betikle değiştirilenler).
Ölçülemeyen görsele (betiğin sonradan açtığı pencere gibi) `data-sizes="..."` ile elle değer verilir.
"""
import functools
import http.server
import json
import re
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from PIL import Image

KOK = Path(__file__).resolve().parent.parent
SAYFALAR = ['index.html', 'hakkimizda.html', 'miras.html', 'hizmetlerimiz.html', 'tesisimiz.html', 'galeri.html',
            'iletisim.html', 'yorumlar.html', 'vizyon-misyon.html', 'degerlerimiz.html', 'kalite-politikamiz.html',
            'surdurulebilirlik.html', 'markalara-ozel.html']
ADAYLAR = [400, 640, 960, 1280, 1600, 2000]   # üretilebilecek genişlikler
DILIMLER = [(0, 599), (600, 899), (900, 1439), (1440, 10 ** 6)]
KALITE = 80
ETIKET = re.compile(r'<(img|source)\b[^>]*>', re.I)
EK = re.compile(r'-\d+w(?=\.\w+$)')


def oz(etiket, ad):
    m = re.search(rf'\s{ad}="([^"]*)"', etiket)
    return m.group(1) if m else None


def sil(etiket, ad):
    return re.sub(rf'\s{ad}="[^"]*"', '', etiket)


def asil(etiket):
    """Etiketin asıl (en büyük) dosyası: img'de src, source'ta srcset'in son adayı."""
    if etiket.lower().startswith('<img'):
        return oz(etiket, 'src')
    ss = oz(etiket, 'srcset')
    if not ss:
        return None
    return EK.sub('', ss.split(',')[-1].strip().split(' ')[0])


def temizle(html):
    """Önceki çalıştırmanın eklediklerini geri alır."""
    def f(m):
        t = m.group(0)
        if 'data-srcset-yok' in t:
            return t
        if t.lower().startswith('<img'):
            return sil(sil(t, 'srcset'), 'sizes')
        yol = asil(t)
        if yol and oz(t, 'sizes') is not None:
            t = sil(t, 'sizes')
            t = re.sub(r'\ssrcset="[^"]*"', f' srcset="{yol}"', t)
        return t
    return ETIKET.sub(f, html)


def numarala(html):
    say = [0]

    def f(m):
        t = m.group(0)
        yol = asil(t)
        if 'data-srcset-yok' in t or not yol or not re.search(r'\.(webp|jpe?g|png)$', yol, re.I):
            return t
        say[0] += 1
        return t[:-1].rstrip('/') + f' data-si="{say[0]}">'
    return ETIKET.sub(f, html)


def sizes(olcum):
    parca = []
    for alt, ust in DILIMLER:
        oran = [px / int(w) for w, px in olcum.items() if alt <= int(w) <= ust]
        if not oran:
            continue
        vw = min(-(-max(oran) * 100 // 1), 300)
        vw = 100 if 96 <= vw <= 100 else int(vw)
        parca.append((ust, vw))
    if not parca:
        return None
    # Aynı değerdeki komşu dilimler birleşir.
    sade = []
    for ust, vw in parca:
        if sade and sade[-1][1] == vw:
            sade[-1] = (ust, vw)
        else:
            sade.append((ust, vw))
    return ', '.join(f'(max-width: {ust}px) {vw}vw' if i < len(sade) - 1 else f'{vw}vw' for i, (ust, vw) in enumerate(sade))


def kopyalar(yol, olcum):
    """Asıl dosyadan küçük genişlikleri üretir; (genişlik, yol) listesi döner, en sonda asıl dosya."""
    dosya = KOK / yol
    if not dosya.exists():
        return None
    with Image.open(dosya) as im:
        gen = im.width
        en_az = min(olcum.values())
        en_cok = max(olcum.values()) * 3            # 3x ekranlı telefon
        liste = []
        for w in ADAYLAR:
            if w > gen * 0.8 or w < en_az * 0.9:
                continue
            hedef = dosya.with_name(f'{dosya.stem}-{w}w.webp')
            if not hedef.exists() or hedef.stat().st_mtime < dosya.stat().st_mtime:
                kucuk = im.resize((w, round(im.height * w / gen)), Image.LANCZOS)
                kucuk.save(hedef, 'WEBP', quality=KALITE, method=6)
            liste.append((w, str(Path(yol).with_name(hedef.name))))
            if w >= en_cok:
                break
    if not liste:
        return None
    return liste + [(gen, yol)]


def onyukleme(html):
    """<link rel="preload" as="image"> satırları, aynı dosyayı gösteren görselin srcset/sizes değerini alır;
    yoksa tarayıcı ön yüklemede büyük dosyayı, sayfada küçüğünü indirir."""
    bul = {}
    for m in ETIKET.finditer(html):
        t = m.group(0)
        if oz(t, 'sizes') and oz(t, 'srcset') and 'data-srcset-yok' not in t:
            bul.setdefault(asil(t), (oz(t, 'srcset'), oz(t, 'sizes')))

    def f(m):
        t = sil(sil(m.group(0), 'imagesrcset'), 'imagesizes')
        if 'as="image"' not in t or oz(t, 'href') not in bul:
            return t
        ss, boy = bul[oz(t, 'href')]
        return re.sub(r'(\shref="[^"]*")', rf'\1 imagesrcset="{ss}" imagesizes="{boy}"', t, count=1)
    return re.sub(r'<link rel="preload"[^>]*>', f, html)


def main():
    sayfalar = [s for s in (sys.argv[1:] or SAYFALAR) if (KOK / s).exists()]
    asli = {s: temizle((KOK / s).read_text()) for s in sayfalar}
    with tempfile.TemporaryDirectory() as gecici:
        g = Path(gecici)
        for ad in ('assets', 'brand'):
            (g / ad).symlink_to(KOK / ad)
        for s in sayfalar:
            (g / s).write_text(numarala(asli[s]))
        class Sessiz(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a):
                pass

        isleyici = functools.partial(Sessiz, directory=gecici)
        sunucu = http.server.ThreadingHTTPServer(('127.0.0.1', 0), isleyici)
        threading.Thread(target=sunucu.serve_forever, daemon=True).start()
        cikti = subprocess.run(['node', str(KOK / 'tools/gorsel-olc.mjs'), f'http://127.0.0.1:{sunucu.server_port}', *sayfalar],
                               check=True, capture_output=True, text=True).stdout
        sunucu.shutdown()
    olcumler = json.loads(cikti)

    for s in sayfalar:
        say = [0]
        eklenen = [0]

        def f(m):
            t = m.group(0)
            yol = asil(t)
            if 'data-srcset-yok' in t or not yol or not re.search(r'\.(webp|jpe?g|png)$', yol, re.I):
                return t
            say[0] += 1
            olcum = olcumler[s].get(str(say[0]))
            if not olcum:
                return t
            boy = oz(t, 'data-sizes')
            if boy:
                olcum = {'360': 150, '1920': 700}     # ölçüm geçersiz: küçük kopyaların hepsi üretilir
            else:
                boy = sizes(olcum)
            liste = kopyalar(yol, olcum)
            if not liste or not boy:
                return t
            eklenen[0] += 1
            ss = ', '.join(f'{p} {w}w' for w, p in liste)
            if t.lower().startswith('<img'):
                return re.sub(r'(\ssrc="[^"]*")', rf'\1 srcset="{ss}" sizes="{boy}"', t, count=1)
            return re.sub(r'\ssrcset="[^"]*"', f' srcset="{ss}" sizes="{boy}"', t, count=1)

        (KOK / s).write_text(onyukleme(ETIKET.sub(f, asli[s])))
        print(f'{s}: {eklenen[0]} / {say[0]} görsele srcset')

    # Artık hiçbir sayfanın istemediği küçük kopyalar silinir (yalnız bütün sayfalar işlendiğinde).
    if len(sys.argv) == 1:
        hepsi = ''.join(p.read_text() for p in KOK.glob('*.html'))
        for kopya in (KOK / 'assets/img').rglob('*-*w.webp'):
            if re.search(r'-\d+w\.webp$', kopya.name) and kopya.name not in hepsi:
                kopya.unlink()


if __name__ == '__main__':
    main()

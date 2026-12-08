# Dil sürümleri (en, sv, de, fr)

Kaynak her zaman kökteki Türkçe sayfalardır. `en/`, `sv/`, `de/`, `fr/` klasörleri, `assets/js/dil/*.js`,
`sitemap.xml` ve Türkçe sayfalardaki `<!-- hreflang -->` / `<!-- dil -->` blokları üretilir; elle düzenlenmez.

    python3 tools/ceviri/uret.py            # üret
    python3 tools/ceviri/uret.py --denetle  # yalnız denetle (çevirisi eksik metin varsa 1 ile çıkar)

Türkçe bir sayfada metin değişince:

1. `uret.py` çalıştırılır; değişen metin "eksik" diye listelenir ve o parça Türkçe kalır.
2. Dört dosyaya (`diller/en.json`, `sv.json`, `de.json`, `fr.json`) yeni Türkçe metin anahtar, çevirisi değer
   olarak eklenir. Satır içi etiketler `<1>…</1>`, `<2/>` yer tutucularıyla yazılır; çeviride aynı numaralar kalmalıdır.
3. `uret.py` yeniden çalıştırılır.

Betiklerdeki metinler `t('…')` (modüller) ya da `VOLAN_T('…')` ile sarılır; çevirileri aynı sözlüklerdedir.
Sayfa adları `uret.py` içindeki `SAYFALAR` tablosundadır. `ham/` ve `ham_derle.py` ilk çevirinin çalışma
dosyalarıdır; sözlükler artık doğrudan `diller/*.json` üzerinden güncellenir.

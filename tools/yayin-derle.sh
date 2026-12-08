#!/bin/sh
# Yayın çıktısı: sitenin canlıya giden hâlini `yayin/canli` dalına yazar.
#
#   tools/yayin-derle.sh [kaynak]        kaynak: bir dal ya da commit (verilmezse HEAD)
#   git push origin yayin/canli          sunucu bu dalı dakikada bir çeker
#
# Kaynaktaki her şey değil, yalnız yayınlanacaklar alınır (izin listesi): kökteki sayfalar,
# dil klasörleri (en/ sv/ de/ fr/, tools/ceviri/uret.py üretir), robots.txt, sitemap.xml, assets/ ve brand/. Sonra:
#   - inceleme aracı ("Yorum bırak") çıkarılır: assets/js/yorum.js silinir, sayfalardaki satırı kalkar;
#   - tasarım denemeleri (hizmetlerimiz-hero-*, *-taslak) ve bağlantısı olmayan yakinda.html alınmaz;
#   - görsellerin yanındaki üretim notları (*.webp.json) alınmaz.
# Çıktı denetlenir (aşağıda "Denetim"); bir denetim tutmazsa dal yazılmaz.
# Çalışma klasörüne ve bulunduğunuz dala dokunmaz. Elle düzenlenmez: her çalıştırmada kaynaktan yeniden üretilir.
set -eu

KAYNAK=${1:-HEAD}
DAL=yayin/canli
cd "$(git rev-parse --show-toplevel)"
KAYNAK_COMMIT=$(git rev-parse --verify "$KAYNAK^{commit}")
GECICI=$(mktemp -d)
trap 'rm -rf "$GECICI"' EXIT
CIKTI="$GECICI/site"
mkdir -p "$CIKTI"

# 1. İzin listesi: yalnız bunlar çıktıya girer.
# shellcheck disable=SC2046
DILLER=$(git ls-tree -d --name-only "$KAYNAK_COMMIT" | grep -x 'en\|sv\|de\|fr' || true)
git archive "$KAYNAK_COMMIT" -- assets brand robots.txt sitemap.xml $DILLER $(git ls-tree --name-only "$KAYNAK_COMMIT" | grep '\.html$') | tar -x -C "$CIKTI"
# Kökteki sayfalar ve dil klasörlerindeki sayfalar.
sayfalar() { find "$CIKTI" -maxdepth 2 -name '*.html' -not -path "$CIKTI/assets/*" -not -path "$CIKTI/brand/*" | sort; }

# 2. Yayınlanmayacaklar.
rm -f "$CIKTI"/hizmetlerimiz-hero-*.html "$CIKTI"/*-taslak.html "$CIKTI"/yakinda.html
rm -f "$CIKTI"/assets/js/yorum.js
find "$CIKTI" -name '*.webp.json' -delete

# 3. İnceleme aracının satırı sayfalardan kalkar.
sayfalar | while read -r sayfa; do
  grep -v '<script src="\(\.\./\)\?assets/js/yorum\.js"' "$sayfa" > "$sayfa.yeni" || true
  mv "$sayfa.yeni" "$sayfa"
done

# 3a. Tek adres: her sayfanın tek adresi uzantısızdır (/iletisim, /en/about; ana sayfalar / ve /en/).
# Kaynakta bağlantılar .html'li kalır (yerel önizleme dosya adlarıyla çalışır); çıktıda kanonik adresler,
# hreflang, paylaşım etiketleri, site haritası ve sayfa içi bağlantılar uzantısız yazılır.
# Sunucu .html'li adresi uzantısıza yönlendirir (deploy: volan_tek_adres).
{ sayfalar; echo "$CIKTI/sitemap.xml"; } | while read -r dosya; do
  [ -f "$dosya" ] || continue
  sed -i -E \
    -e 's#(https://volan\.com\.tr/([a-z]{2}/)?)index\.html#\1#g' \
    -e 's#(https://volan\.com\.tr/[^"<[:space:]]*)\.html#\1#g' \
    -e 's#href="index\.html#href="./#g' \
    -e 's#href="((/|\.\./)?([a-z]{2}/)?)index\.html#href="\1#g' \
    -e 's#href="([^":]*[^":/])\.html(["\#?])#href="\1\2#g' \
    "$dosya"
done

# 3b. Yayın adresi. Sayfalardaki kanonik adresler, paylaşım etiketleri, site haritası ve robots.txt
# https://volan.com.tr yazar. Site başka bir adreste yayınlanıyorsa (YAYIN_ADRESI) çıktıda o adres yazılır:
#   YAYIN_ADRESI=https://volanauto.com tools/yayin-derle.sh
ASIL_ADRES=https://volan.com.tr
if [ -n "${YAYIN_ADRESI:-}" ] && [ "$YAYIN_ADRESI" != "$ASIL_ADRES" ]; then
  { sayfalar; echo "$CIKTI/sitemap.xml"; echo "$CIKTI/robots.txt"; } | while read -r dosya; do
    [ -f "$dosya" ] && sed -i "s#$ASIL_ADRES#${YAYIN_ADRESI%/}#g" "$dosya"
  done
fi

# 4. Denetim.
HATA=0
if grep -rl 'yorum\.js\|script\.google\.com/macros' "$CIKTI" >/dev/null 2>&1; then
  echo "DENETİM: çıktıda inceleme aracından iz kaldı:" >&2
  grep -rl 'yorum\.js\|script\.google\.com/macros' "$CIKTI" | sed "s#^$CIKTI/#  #" >&2
  HATA=1
fi
[ -f "$CIKTI/index.html" ] || { echo "DENETİM: index.html yok" >&2; HATA=1; }
# Sayfaların istediği yerel dosyalar çıktıda var mı (src, href, srcset; dış adresler ve çapalar hariç).
# /blog ve blog motorun sayfasıdır, dosya değildir.
sayfalar | while read -r sayfa; do
  grep -o '\(src\|href\|srcset\)="[^"]*"' "$sayfa" | sed 's/^[a-z]*="//; s/"$//' | tr ',' '\n' | sed 's/^ *//; s/ [0-9.]*[wx]$//' \
    | grep -v '^\(https\?:\|//\|#\|mailto:\|tel:\|data:\|blog\(/\|$\)\|/blog\)' | sed 's/[?#].*$//' | grep -v '^$' | sort -u \
    | while read -r yol; do
        case "$yol" in /*) hedef="$CIKTI$yol" ;; *) hedef="$(dirname "$sayfa")/$yol" ;; esac
        [ -e "$hedef" ] || [ -e "$hedef.html" ] || echo "${sayfa#"$CIKTI"/}: $yol"
      done
done > "$GECICI/eksik.txt"
if [ -s "$GECICI/eksik.txt" ]; then
  echo "DENETİM: sayfaların istediği ama çıktıda olmayan dosyalar:" >&2
  sed 's/^/  /' "$GECICI/eksik.txt" >&2
  HATA=1
fi
if grep -l 'href="[^":]*\.html["#?]\|volan\.com\.tr/[^"<]*\.html' $(sayfalar) "$CIKTI/sitemap.xml" >/dev/null 2>&1; then
  echo "DENETİM: çıktıda .html'li adres kaldı:" >&2
  grep -l 'href="[^":]*\.html["#?]\|volan\.com\.tr/[^"<]*\.html' $(sayfalar) "$CIKTI/sitemap.xml" | sed "s#^$CIKTI/#  #" >&2
  HATA=1
fi
[ -f "$CIKTI/404.html" ] || { echo "DENETİM: 404.html yok" >&2; HATA=1; }
[ "$HATA" = 0 ] || { echo "Dal yazılmadı." >&2; exit 1; }

# 5. Çıktıyı dalın yeni commit'i olarak yaz (çalışma klasörüne dokunmadan).
export GIT_INDEX_FILE="$GECICI/index"
git --work-tree="$CIKTI" add -A -f .
AGAC=$(git write-tree)
unset GIT_INDEX_FILE
ONCEKI=$(git rev-parse --verify -q "refs/heads/$DAL" || git rev-parse --verify -q "refs/remotes/origin/$DAL" || true)
if [ -n "$ONCEKI" ] && [ "$(git rev-parse "$ONCEKI^{tree}")" = "$AGAC" ]; then
  git update-ref "refs/heads/$DAL" "$ONCEKI"
  echo "Değişiklik yok: $DAL zaten $(git rev-parse --short "$KAYNAK_COMMIT") ile aynı çıktıda."
  exit 0
fi
MESAJ="Yayın çıktısı: $(git rev-parse --short "$KAYNAK_COMMIT") ($(git log -1 --format=%s "$KAYNAK_COMMIT")), adres ${YAYIN_ADRESI:-https://volan.com.tr}

tools/yayin-derle.sh ile üretildi; elle düzenlenmez. Kaynak: $KAYNAK_COMMIT"
YENI=$(git commit-tree "$AGAC" ${ONCEKI:+-p "$ONCEKI"} -m "$MESAJ")
git update-ref "refs/heads/$DAL" "$YENI"
echo "$DAL yazıldı: $(git rev-parse --short "$YENI")"
echo "  kaynak:  $(git rev-parse --short "$KAYNAK_COMMIT")"
echo "  adres:   ${YAYIN_ADRESI:-$ASIL_ADRES}"
echo "  sayfa:   $(ls "$CIKTI"/*.html | wc -l)"
echo "  dosya:   $(find "$CIKTI" -type f | wc -l), $(du -sh "$CIKTI" | cut -f1)"
echo "Göndermek için: git push origin $DAL"

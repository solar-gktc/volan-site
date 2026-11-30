#!/bin/sh
# Yayın çıktısı: sitenin canlıya giden hâlini `yayin/canli` dalına yazar.
#
#   tools/yayin-derle.sh [kaynak]        kaynak: bir dal ya da commit (verilmezse HEAD)
#   git push origin yayin/canli          sunucu bu dalı dakikada bir çeker
#
# Kaynaktaki her şey değil, yalnız yayınlanacaklar alınır (izin listesi): kökteki sayfalar,
# robots.txt, sitemap.xml, assets/ ve brand/. Sonra:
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
git archive "$KAYNAK_COMMIT" -- assets brand robots.txt sitemap.xml $(git ls-tree --name-only "$KAYNAK_COMMIT" | grep '\.html$') | tar -x -C "$CIKTI"

# 2. Yayınlanmayacaklar.
rm -f "$CIKTI"/hizmetlerimiz-hero-*.html "$CIKTI"/*-taslak.html "$CIKTI"/yakinda.html
rm -f "$CIKTI"/assets/js/yorum.js
find "$CIKTI" -name '*.webp.json' -delete

# 3. İnceleme aracının satırı sayfalardan kalkar.
for sayfa in "$CIKTI"/*.html; do
  grep -v '<script src="assets/js/yorum\.js"' "$sayfa" > "$sayfa.yeni" || true
  mv "$sayfa.yeni" "$sayfa"
done

# 3b. Yayın adresi. Sayfalardaki kanonik adresler, paylaşım etiketleri, site haritası ve robots.txt
# https://volan.com.tr yazar. Site başka bir adreste yayınlanıyorsa (YAYIN_ADRESI) çıktıda o adres yazılır:
#   YAYIN_ADRESI=https://volanauto.com tools/yayin-derle.sh
ASIL_ADRES=https://volan.com.tr
if [ -n "${YAYIN_ADRESI:-}" ] && [ "$YAYIN_ADRESI" != "$ASIL_ADRES" ]; then
  for dosya in "$CIKTI"/*.html "$CIKTI"/sitemap.xml "$CIKTI"/robots.txt; do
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
for sayfa in "$CIKTI"/*.html; do
  grep -o '\(src\|href\|srcset\)="[^"]*"' "$sayfa" | sed 's/^[a-z]*="//; s/"$//' | tr ',' '\n' | sed 's/^ *//; s/ [0-9.]*[wx]$//' \
    | grep -v '^\(https\?:\|//\|#\|mailto:\|tel:\|data:\|blog\(/\|$\)\|/blog\)' | sed 's/[?#].*$//' | grep -v '^$' | sort -u \
    | while read -r yol; do
        [ -e "$CIKTI/$yol" ] || echo "$(basename "$sayfa"): $yol"
      done
done > "$GECICI/eksik.txt"
if [ -s "$GECICI/eksik.txt" ]; then
  echo "DENETİM: sayfaların istediği ama çıktıda olmayan dosyalar:" >&2
  sed 's/^/  /' "$GECICI/eksik.txt" >&2
  HATA=1
fi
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

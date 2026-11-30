// gorsel-srcset.py'nin yardımcısı: numaralanmış sayfaları farklı ekran genişliklerinde açar ve her
// görselin o genişlikte kaç piksel genişliğe ihtiyaç duyduğunu JSON olarak yazar.
//   node tools/gorsel-olc.mjs http://127.0.0.1:PORT sayfa1.html sayfa2.html ...
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const GENISLIKLER = [360, 414, 599, 600, 768, 899, 900, 1024, 1280, 1439, 1440, 1920];
const [taban, ...sayfalar] = process.argv.slice(2);

const browser = await chromium.launch();
const sonuc = {};
for (const sayfa of sayfalar) {
  sonuc[sayfa] = {};
  for (const w of GENISLIKLER) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
    // Düzen ölçülüyor; 3B sahneler ve modeller gerekmez.
    await page.route(/\.(glb|mp4|webm)$|three\.bundle/, (r) => r.abort());
    await page.goto(`${taban}/${sayfa}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);
    const olcum = await page.evaluate(() => {
      const out = {};
      const box = (img) => {
        let w = img.offsetWidth;
        let h = img.offsetHeight;
        if (!w) {
          // Hâlâ gizli: görünen ilk atanın genişliği üst sınırdır.
          h = 0;
          for (let p = img.parentElement; p; p = p.parentElement) if (p.offsetWidth) { w = p.offsetWidth; break; }
        }
        const nw = Number(img.getAttribute('width'));
        const nh = Number(img.getAttribute('height'));
        const fit = getComputedStyle(img).objectFit;
        if (h && nw && nh && (fit === 'cover' || fit === 'none')) w = Math.max(w, h * (nw / nh));
        return Math.ceil(w);
      };
      const need = (img) => {
        if (img.offsetWidth) return box(img);
        // Kapalı pencere ya da gizli sekme: ölçmek için bir an açılır.
        const pencere = img.closest('dialog:not([open])');
        const gizli = [];
        for (let p = img.parentElement; p; p = p.parentElement) if (p.hidden) { p.hidden = false; gizli.push(p); }
        try { pencere?.showModal(); } catch { /* bağlı değil */ }
        const w = box(img);
        try { pencere?.close(); } catch { /* açılmadı */ }
        for (const p of gizli) p.hidden = true;
        return w;
      };
      for (const img of document.querySelectorAll('img[data-si]')) {
        const pic = img.parentElement?.tagName === 'PICTURE' ? img.parentElement : null;
        let aktif = img;
        if (pic) {
          for (const s of pic.querySelectorAll('source[data-si]')) {
            if (!s.media || matchMedia(s.media).matches) { aktif = s; break; }
          }
        }
        out[aktif.dataset.si] = need(img);
      }
      return out;
    });
    for (const [si, px] of Object.entries(olcum)) (sonuc[sayfa][si] ??= {})[w] = px;
    await page.close();
  }
}
await browser.close();
process.stdout.write(JSON.stringify(sonuc));

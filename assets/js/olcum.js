/*
 * Volan Otomotiv: çerez izni bandı + Google Analytics 4 ve Google Ads (KVKK, Consent Mode v2, "basic" kip).
 * İzin verilmeden Google'dan hiçbir şey yüklenmez, çerez yazılmaz.
 * "Kabul et" ile "Reddet" eş düğmelerdir. Seçim bu tarayıcıda 1 yıl saklanır.
 * data-cerez-ayar taşıyan her öğe (alt bilgideki "Çerez tercihleri") bandı yeniden açar.
 * Banttaki "Çerez Politikası" bağlantısının adresi, sayfanın alt bilgisindeki data-cerez-politika
 * bağlantısından okunur (dil ve adres biçimi oradan gelir).
 * Olaylar (yalnız izin verilmişse): telefon_tikla, whatsapp_tikla, form_gonder.
 * form_gonder için sayfa, başarılı gönderimde document üzerinde 'lumen:form-gonderildi' olayını atar.
 * İletişim sayfasındaki harita ([data-harita]) ziyaretçi "Haritayı göster" deyince yüklenir.
 * Ziyaretçi sayacı (Umami, kendi sunucumuzda): çerez yazmaz, IP adresi saklamaz, veriyi sunucumuzdan
 * çıkarmaz; bu yüzden çerez iznine bağlı değildir ve yalnız canlı alan adında yüklenir. Ona giden olaylar:
 * telefon_tikla, whatsapp_tikla, yol_tarifi_tikla, form_gonder. SAYAC boşken hiçbir şey yüklenmez.
 * Kaynak: Lumen ekibinin talimatındaki betik; seçim anahtarı (lumen-cerez) blogla ortaktır, değiştirilmez.
 */
(function () {
  var ID = 'G-0PSFWLFR7N';
  var ADS = 'AW-10845649996'; // Google Ads dönüşüm kimliği; Ads etiketi de yalnız izin verildikten sonra kurulur.
  // Umami'deki Website ID (istatistik ekranında Settings > Websites). Boşken sayaç kapalıdır.
  var SAYAC = 'c6b70a57-c26e-4291-87c0-84bc1d8079f0';
  var SAYAC_ALAN = 'volan.com.tr';
  var DIL = {
    tr: { title: 'Çerez izni', text: 'Sitenin nasıl kullanıldığını ve Google reklamlarından gelenlerin bize ulaşıp ulaşmadığını ölçmek için Google Analytics ve Google Ads çerezlerini kullanmak istiyoruz. Kabul ederseniz bu veriler Google’ın yurt dışındaki sunucularına aktarılır. Reddederseniz hiçbir çerez yazılmaz, site aynı şekilde çalışır. Seçiminizi sayfa altındaki “Çerez tercihleri” bağlantısından her zaman değiştirebilirsiniz.', accept: 'Kabul et', refuse: 'Reddet', more: 'Çerez Politikası', policy: '/cerez-politikasi' },
    en: { title: 'Cookie consent', text: 'We would like to use Google Analytics and Google Ads cookies to measure how the site is used and whether visitors from Google ads reach us. If you accept, this data is transferred to Google’s servers outside Türkiye. If you reject, no cookies are set and the site works just the same. You can change your choice at any time via “Cookie settings” at the bottom of the page.', accept: 'Accept', refuse: 'Reject', more: 'Cookie policy', policy: '/en/cookie-policy' },
    de: { title: 'Cookie-Einwilligung', text: 'Wir möchten Cookies von Google Analytics und Google Ads verwenden, um zu messen, wie die Website genutzt wird und ob Besucher aus Google-Anzeigen uns erreichen. Wenn Sie zustimmen, werden diese Daten an Server von Google außerhalb der Türkei übermittelt. Wenn Sie ablehnen, werden keine Cookies gesetzt und die Website funktioniert genauso. Ihre Wahl können Sie jederzeit über „Cookie-Einstellungen“ am Seitenende ändern.', accept: 'Akzeptieren', refuse: 'Ablehnen', more: 'Cookie-Richtlinie', policy: '/de/cookie-richtlinie' },
    fr: { title: 'Consentement aux cookies', text: 'Nous souhaitons utiliser les cookies de Google Analytics et de Google Ads pour mesurer l’utilisation du site et savoir si les visiteurs venus des annonces Google nous contactent. Si vous acceptez, ces données sont transférées vers des serveurs de Google situés hors de Turquie. Si vous refusez, aucun cookie n’est déposé et le site fonctionne de la même façon. Vous pouvez modifier votre choix à tout moment via « Paramètres des cookies » en bas de page.', accept: 'Accepter', refuse: 'Refuser', more: 'Politique de cookies', policy: '/fr/politique-cookies' },
    sv: { title: 'Samtycke till cookies', text: 'Vi vill använda cookies från Google Analytics och Google Ads för att mäta hur webbplatsen används och om besökare från Google-annonser når oss. Om du godkänner överförs dessa uppgifter till Googles servrar utanför Turkiet. Om du avvisar sparas inga cookies och webbplatsen fungerar precis som vanligt. Du kan när som helst ändra ditt val via ”Cookie-inställningar” längst ner på sidan.', accept: 'Godkänn', refuse: 'Avvisa', more: 'Cookiepolicy', policy: '/sv/cookiepolicy' }
  };
  var lang = (document.documentElement.getAttribute('lang') || 'tr').slice(0, 2).toLowerCase();
  var W = DIL[lang] || DIL.tr;
  var KEY = 'lumen-cerez', YEAR = 365 * 864e5, BOX = 'lumen-cerez-bandi';
  if (window.__lumenOlcum) return;
  window.__lumenOlcum = true;
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  if (!window.gtag) window.gtag = gtag;
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });

  // Ekip içi tarayıcılar (#lumen-ic işaretli) ölçülmez.
  function own() { if (location.hash === '#lumen-ic') return true; try { return localStorage.getItem('lumen-ic') === '1'; } catch (e) { return false; } }
  function read() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (v && (v.c === 'evet' || v.c === 'hayir') && Date.now() - v.t < YEAR) return v.c;
    } catch (e) {}
    return null;
  }
  function write(c) { try { localStorage.setItem(KEY, JSON.stringify({ c: c, t: Date.now() })); } catch (e) {} }

  // Kişiselleştirilmiş reklam (ad_personalization) hiçbir durumda açılmaz.
  var GRANT = { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted' };
  var DENY = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied' };
  var loaded = false;
  function load() {
    gtag('consent', 'update', GRANT);
    if (loaded || own()) return;
    loaded = true;
    gtag('js', new Date());
    gtag('config', ID);
    if (ADS) gtag('config', ADS);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ID);
    document.head.appendChild(s);
  }
  function clear() {
    gtag('consent', 'update', DENY);
    var parts = location.hostname.split('.');
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^_(ga(_|$)|gcl|gac_)/.test(name)) return;
      document.cookie = name + '=; Max-Age=0; path=/';
      for (var i = 0; i < parts.length - 1; i++) document.cookie = name + '=; Max-Age=0; path=/; domain=.' + parts.slice(i).join('.');
    });
  }

  // Bandın görünümü sitenin kendi yazı tipleri ve renkleriyle (assets/css/site.css değişkenleri).
  // Dar ekranda sağ alttaki hızlı iletişim düğmesinin üstünde durur.
  var CSS =
    '#' + BOX + '{position:fixed;z-index:2147483000;left:24px;bottom:24px;width:min(520px,calc(100vw - 48px));box-sizing:border-box;' +
    'padding:20px 22px 18px;background:var(--paper,#fbfbfd);color:var(--ink,#2b2a29);border:1px solid var(--rule-strong,rgba(50,50,119,.32));' +
    'border-top:4px double var(--navy,#323277);box-shadow:0 14px 40px rgba(20,20,60,.22);font:400 .9375rem/1.55 var(--font-text,Besley,Georgia,serif);text-align:left}' +
    '#' + BOX + ' h2{margin:0 0 6px;color:var(--navy,#323277);font:600 1.125rem/1.25 var(--font-title,Besley,Georgia,serif);letter-spacing:0}' +
    '#' + BOX + ' p{margin:0 0 14px;max-width:none;font:inherit;color:inherit}' +
    '#' + BOX + ' a{color:var(--navy,#323277);text-decoration:underline;text-underline-offset:3px}' +
    '#' + BOX + ' div{display:flex;gap:10px}' +
    '#' + BOX + ' button{flex:1 1 0;min-height:46px;padding:10px 16px;border:1.5px solid var(--navy,#323277);border-radius:0;background:transparent;color:var(--navy,#323277);' +
    'font:600 .875rem/1.2 var(--font-label,"Archivo Narrow","Arial Narrow",sans-serif);letter-spacing:.12em;text-transform:uppercase;cursor:pointer}' +
    '#' + BOX + ' button:hover{background:var(--navy,#323277);color:#fff}' +
    '#' + BOX + ' button:focus-visible,#' + BOX + ' a:focus-visible{outline:2px solid var(--navy,#323277);outline-offset:3px}' +
    '@media (max-width:640px){#' + BOX + '{left:12px;right:12px;width:auto;bottom:calc(max(16px,env(safe-area-inset-bottom)) + 70px);padding:16px 16px 14px;font-size:.875rem;max-height:calc(100vh - 110px);overflow:auto}}' +
    '.harita__izin{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center}' +
    '.harita__izin p{margin:0;max-width:34ch;color:var(--ink-soft,#4d4c5c);font:400 .9375rem/1.5 var(--font-text,Besley,Georgia,serif)}';
  function style() {
    if (document.getElementById(BOX + '-stil')) return;
    var s = document.createElement('style');
    s.id = BOX + '-stil';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function close() { var b = document.getElementById(BOX); if (b) b.remove(); }
  function button(label, choice) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('data-secim', choice);
    b.addEventListener('click', function () {
      write(choice);
      if (choice === 'evet') load(); else clear();
      close();
    });
    return b;
  }
  function policy() {
    var a = document.querySelector('a[data-cerez-politika]');
    return (a && a.getAttribute('href')) || W.policy;
  }
  function banner() {
    if (document.getElementById(BOX)) return;
    style();
    var box = document.createElement('div');
    box.id = BOX;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-labelledby', BOX + '-baslik');
    var h = document.createElement('h2');
    h.id = BOX + '-baslik';
    h.textContent = W.title;
    var p = document.createElement('p');
    p.textContent = W.text + ' ';
    var a = document.createElement('a');
    a.href = policy();
    a.textContent = W.more;
    p.appendChild(a);
    var row = document.createElement('div');
    row.appendChild(button(W.refuse, 'hayir'));
    row.appendChild(button(W.accept, 'evet'));
    box.appendChild(h);
    box.appendChild(p);
    box.appendChild(row);
    document.body.appendChild(box);
  }

  window.lumenCerez = banner;
  // Sayaç: canlı alan adında, ekip içi tarayıcılar dışında, çerez seçiminden bağımsız yüklenir.
  function counter() {
    // www'lu ad henüz www'suza yönlenmiyor: ikisinde de sayılır.
    if (!SAYAC || own() || location.hostname.replace(/^www\./, '') !== SAYAC_ALAN || document.getElementById('volan-sayac')) return;
    var s = document.createElement('script');
    s.id = 'volan-sayac';
    s.defer = true;
    s.src = '/sayac/script.js';
    s.setAttribute('data-website-id', SAYAC);
    s.setAttribute('data-domains', SAYAC_ALAN + ',www.' + SAYAC_ALAN);
    document.head.appendChild(s);
  }
  function count(name, data) { try { if (window.umami && window.umami.track) window.umami.track(name, data || {}); } catch (e) {} }
  // GA4'e yalnız izin verilmişse; sayaca her zaman. yol_tarifi_tikla yalnız sayaca gider.
  function send(name, params, data) {
    if (loaded && name !== 'yol_tarifi_tikla') gtag('event', name, params || {});
    count(name, data);
  }
  function kind(href) {
    if (/^tel:/i.test(href)) return 'telefon_tikla';
    if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|(www\.)?whatsapp\.com\/send)/i.test(href)) return 'whatsapp_tikla';
    if (/^https?:\/\/((www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(href)) return 'yol_tarifi_tikla';
    return null;
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-cerez-ayar]')) { e.preventDefault(); banner(); return; }
    var h = t.closest('[data-harita-goster]');
    if (h) { map(h.closest('[data-harita]')); return; }
    var a = t.closest('a[href]');
    var k = a && kind(a.getAttribute('href') || '');
    if (k) send(k, { link_url: a.href, page_path: location.pathname }, { hedef: a.href.slice(0, 200) });
  }, true);
  document.addEventListener('lumen:form-gonderildi', function (e) {
    var d = (e && e.detail) || {};
    var konu = typeof d.konu === 'string' ? d.konu.slice(0, 60) : undefined;
    send('form_gonder', { form_konu: konu, page_path: location.pathname }, konu ? { konu: konu } : {});
  });

  // Harita: Google'a ancak ziyaretçi isteyince bağlanılır.
  function map(kutu) {
    var f = kutu && kutu.querySelector('iframe[data-src]');
    if (!f) return;
    f.src = f.getAttribute('data-src');
    f.removeAttribute('data-src');
    f.hidden = false;
    var izin = kutu.querySelector('.harita__izin');
    if (izin) izin.remove();
  }

  function start() {
    style();
    counter();
    if (own()) return;
    var c = read();
    if (c === 'evet') load(); else if (c === null) banner();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

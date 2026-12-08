// Review comments, stored as rows in a Google Sheet through a Google Apps Script web app
// (see tools/yorum-apps-script.gs).
//   "Yorum bırak" → click anywhere on the page → write → saved; a numbered pin marks the spot.
//   Click a pin → read the comment, edit it, or delete it.
// A new comment shows at once and is sent in the background (the server takes 2-4 s). Until the
// server confirms it, a copy stays in localStorage: a failed send is retried, then shown as failed
// (red pin + a bar with "Tekrar dene"), and anything still waiting is sent again on the next page load.
// The UI lives in a shadow root so the site's CSS and this file's CSS never touch each other.

// The Apps Script web app URL (Deploy → Manage deployments → Web app URL).
const ENDPOINT = 'https://script.google.com/macros/s/AKfycby7PTVPKz8B07NAuSEJUCpw3twI7tlEYODcU11L7aLxCDdhyfU1N7Mg0ytpHMfPkxuD/exec';

(() => {
  // Comments belong to a page: file name plus query (yakinda.html?s=haberler is its own page).
  const PAGE = (location.pathname.split('/').pop() || 'index.html') + location.search;

  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147483000';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .btn {
    position: fixed; left: max(24px, env(safe-area-inset-left)); bottom: max(24px, env(safe-area-inset-bottom));
    display: flex; align-items: center; gap: 8px; padding: 12px 18px; border: 0; border-radius: 999px;
    background: #e8590c; color: #fff; font-size: 15px; font-weight: 600; cursor: pointer;
    box-shadow: 0 4px 16px rgba(0,0,0,.25);
  }
  .btn[aria-pressed="true"] { background: #222; }
  .btn svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; }
  .hint {
    position: fixed; top: 16px; left: 50%; transform: translateX(-50%); max-width: calc(100vw - 32px);
    padding: 10px 16px; border-radius: 8px; background: #222; color: #fff; font-size: 14px; text-align: center;
  }
  .pin {
    position: absolute; width: 26px; height: 26px; margin: -13px 0 0 -13px; padding: 0; border-radius: 50%;
    display: grid; place-items: center; background: #e8590c; color: #fff; border: 3px solid #fff;
    font-size: 11px; font-weight: 700; line-height: 1; box-shadow: 0 1px 6px rgba(0,0,0,.4); cursor: pointer;
  }
  .pin.draft { pointer-events: none; }
  .pin.active { background: #222; }
  .pin.pending { background: #f08c4a; }
  .pin.pending::after {
    content: ""; position: absolute; inset: -7px; border-radius: 50%;
    border: 2px solid rgba(232,89,12,.3); border-top-color: #e8590c; animation: spin .9s linear infinite;
  }
  .pin.failed { background: #c92a2a; box-shadow: 0 0 0 4px rgba(201,42,42,.4), 0 1px 6px rgba(0,0,0,.4); }
  .pin.failed::after {
    content: "!"; position: absolute; top: -11px; right: -11px; width: 16px; height: 16px; border-radius: 50%;
    display: grid; place-items: center; background: #fff; color: #c92a2a; border: 1px solid #c92a2a;
    font-size: 11px; font-weight: 800;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .pin.pending::after { animation: none; } }
  .alert {
    position: fixed; top: 64px; left: 50%; transform: translateX(-50%); max-width: calc(100vw - 32px);
    display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 16px; border-radius: 8px;
    background: #c92a2a; color: #fff; font-size: 14px; box-shadow: 0 4px 16px rgba(0,0,0,.25);
  }
  .alert button {
    flex: none; padding: 6px 12px; border: 0; border-radius: 6px; background: #fff; color: #c92a2a;
    font-size: 14px; font-weight: 600; cursor: pointer;
  }
  .box {
    position: absolute; width: 300px; max-width: calc(100vw - 32px); padding: 12px; border-radius: 10px;
    background: #fff; color: #222; box-shadow: 0 8px 30px rgba(0,0,0,.3); font-size: 15px;
  }
  .meta { margin-bottom: 6px; font-size: 12px; color: #666; }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 240px; overflow: auto; }
  textarea {
    display: block; width: 100%; min-height: 96px; padding: 8px; border: 1px solid #bbb; border-radius: 6px;
    font-size: 15px; color: #222; background: #fff; resize: vertical;
  }
  textarea:focus { outline: 2px solid #e8590c; border-color: transparent; }
  .row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; }
  .row button { padding: 8px 14px; border-radius: 6px; font-size: 14px; font-weight: 600; cursor: pointer; }
  .plain { border: 1px solid #bbb; background: #fff; color: #222; }
  .main { border: 0; background: #e8590c; color: #fff; }
  .danger { border: 0; background: #c92a2a; color: #fff; }
  .row button:disabled { opacity: .6; cursor: default; }
  .msg { margin-top: 8px; font-size: 13px; color: #c92a2a; }
  .ask { margin-top: 10px; font-weight: 600; }
  .toast {
    position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); padding: 10px 16px; border-radius: 8px;
    background: #2b8a3e; color: #fff; font-size: 14px;
  }
  .toast.error { background: #c92a2a; }
  [hidden] { display: none !important; }
</style>
<button class="btn" type="button" aria-pressed="false">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
  <span>Yorum bırak</span>
</button>
<div class="hint" hidden>Yorum bırakmak istediğiniz yere tıklayın · Esc ile vazgeçin</div>
<div class="layer"></div>
<div class="toast" hidden></div>
<div class="alert" role="alert" hidden><span></span><button type="button">Tekrar dene</button></div>`;

  const btn = root.querySelector('.btn');
  const label = btn.querySelector('span');
  const hint = root.querySelector('.hint');
  const layer = root.querySelector('.layer');
  const toastEl = root.querySelector('.toast');
  const alertEl = root.querySelector('.alert');
  // { id, comment, time, updated, selector, ox, oy, x, y, xPct, pin } + state while not confirmed
  const comments = [];
  let placing = false;
  let draft = null; // a new comment not saved yet
  let box = null; // { el, c } the open box and the comment it belongs to

  // ---- server -------------------------------------------------------------------------------
  const timeout = () => (AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : {});

  async function api(payload) {
    // A plain-text body keeps this a "simple" request, so the browser sends no CORS preflight.
    const res = await fetch(ENDPOINT, { method: 'POST', body: JSON.stringify(payload), ...timeout() });
    const out = await res.json();
    if (!out.ok) throw new Error(out.error || 'not ok');
    return out;
  }

  async function list(page) {
    const res = await fetch(ENDPOINT + '?page=' + encodeURIComponent(page), timeout());
    const out = await res.json();
    if (!out.ok) throw new Error(out.error || 'not ok');
    return out.comments;
  }

  async function load() {
    try {
      const rows = await list(PAGE);
      for (const row of rows) {
        // A waiting comment that is already on the server was saved by an earlier, unanswered send.
        const mine = queue.find((q) => q.page === PAGE && sameComment(row, q));
        if (mine) settle(mine, row);
        else addSaved(row);
      }
      for (const q of queue) if (q.page === PAGE) q.resumed = false; // just checked against the server
      comments.sort((a, b) => String(a.time).localeCompare(String(b.time)));
      renumber();
      placeAll();
    } catch (err) {
      console.error('[yorum] load', err);
      toast('Kayıtlı yorumlar yüklenemedi.', true);
    }
  }

  // ---- sending new comments in the background -----------------------------------------------
  // queue: new comments the server has not confirmed yet, for every page (state 'pending' or
  // 'failed'). The ones for this page are also in `comments` and have a pin.
  const STORE = 'volan-yorum-bekleyen';
  const FIELDS = ['element', 'selector', 'ox', 'oy', 'x', 'y', 'xPct', 'viewport'];
  const RETRY_AFTER = [2000, 5000, 10000]; // waits before the 2nd, 3rd and 4th try
  const queue = [];
  let unstored = false; // localStorage refused a write: the only copy is in this tab

  function stored() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE));
      return Array.isArray(v) ? v : [];
    } catch { return []; }
  }

  // Adds (keep = true) or removes one comment in localStorage; other tabs' entries are kept.
  function store(q, keep) {
    try {
      const rest = stored().filter((s) => s.id !== q.localId);
      if (keep) {
        const s = { id: q.localId, page: q.page, comment: q.comment, time: q.time };
        for (const f of FIELDS) s[f] = q[f];
        rest.push(s);
      }
      if (rest.length) localStorage.setItem(STORE, JSON.stringify(rest));
      else localStorage.removeItem(STORE);
    } catch (err) {
      console.error('[yorum] store', err);
      if (keep) unstored = true;
    }
  }

  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
  }

  // Is this server row the waiting comment q? The current server keeps the id the browser made;
  // the first version made its own, so the same text on the same spot counts too.
  function sameComment(row, q) {
    if (row.id === q.localId) return true;
    return row.selector === q.selector && Number(row.ox) === q.ox && Number(row.oy) === q.oy
      && Number(row.x) === q.x && String(row.comment) === q.comment.slice(0, 5000);
  }

  // One sender at a time across tabs, so two tabs never send the same waiting comment together.
  const alone = (work) => (navigator.locks ? navigator.locks.request('volan-yorum-gonder', work) : work());
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  async function send(q) {
    for (let attempt = 0; ; attempt++) {
      try {
        const saved = await alone(async () => {
          // After a failed try or a reload the comment may already be saved: look before sending again.
          if (attempt > 0 || q.resumed) {
            const found = (await list(q.page)).find((row) => sameComment(row, q));
            if (found) return found;
          }
          const payload = { action: 'create', id: q.localId, page: q.page, comment: q.comment };
          for (const f of FIELDS) payload[f] = q[f];
          return api(payload);
        });
        settle(q, saved);
        if (q.pin) toast('Yorumunuz kaydedildi.');
        return;
      } catch (err) {
        console.error('[yorum] send', attempt + 1, err);
        if (attempt >= RETRY_AFTER.length) { q.state = 'failed'; paint(q); showAlert(); return; }
        await sleep(RETRY_AFTER[attempt]);
      }
    }
  }

  let pumping = false;
  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      for (let q; (q = queue.find((x) => x.state === 'pending'));) await send(q);
    } finally { pumping = false; }
  }

  // The server has the comment: drop the local copy and make the pin a normal one.
  function settle(q, saved) {
    q.id = saved.id;
    q.time = saved.time || q.time;
    delete q.state;
    queue.splice(queue.indexOf(q), 1);
    store(q, false);
    paint(q);
    showAlert();
    if (box && box.c === q) openBox(q, 'view');
  }

  function discard(q) {
    queue.splice(queue.indexOf(q), 1);
    store(q, false);
    showAlert();
  }

  function retryFailed() {
    for (const q of queue) if (q.state === 'failed') { q.state = 'pending'; paint(q); }
    showAlert();
    if (box && box.c.state) openBox(box.c, 'view');
    pump();
  }

  function paint(q) {
    if (!q.pin) return;
    q.pin.classList.toggle('pending', q.state === 'pending');
    q.pin.classList.toggle('failed', q.state === 'failed');
    q.pin.title = q.state === 'pending' ? 'Kaydediliyor…' : q.state === 'failed' ? 'Kaydedilemedi, tekrar dene' : '';
  }

  function showAlert() {
    const n = queue.filter((q) => q.state === 'failed').length;
    alertEl.hidden = !n;
    if (!n) return;
    const elsewhere = queue.some((q) => q.state === 'failed' && q.page !== PAGE);
    alertEl.firstElementChild.textContent = (n === 1 ? 'Yorum' : n + ' yorum') + ' kaydedilemedi'
      + (elsewhere ? ' (başka sayfada bırakılanlar dahil)' : '') + '. Yorumunuz bu tarayıcıda saklanıyor.';
  }

  alertEl.querySelector('button').addEventListener('click', retryFailed);
  addEventListener('online', retryFailed);
  addEventListener('beforeunload', (e) => { if (unstored && queue.length) e.preventDefault(); });

  // Comments left waiting by an earlier visit: show this page's pins and send them all again.
  function resume() {
    for (const s of stored()) {
      const q = { ...s, localId: s.id, state: 'pending', resumed: true };
      queue.push(q);
      if (q.page === PAGE) { addSaved(q); paint(q); }
    }
    renumber();
    placeAll();
  }

  // ---- positions ----------------------------------------------------------------------------
  // Host-relative position for a viewport (client) point.
  function pos(clientX, clientY) {
    const r = host.getBoundingClientRect();
    return { left: clientX - r.left, top: clientY - r.top };
  }

  // A selector that finds this exact element again: an id, or tag:nth-of-type steps from body.
  function selectorFor(el) {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.id) { parts.unshift('#' + CSS.escape(n.id)); return parts.join(' > '); }
      let i = 1;
      for (let s = n.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === n.tagName) i++;
      parts.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
    }
    return ['body', ...parts].join(' > ');
  }

  function elementText(el) {
    const t = el.innerText || el.getAttribute('alt') || el.getAttribute('aria-label') || '';
    return t.replace(/\s+/g, ' ').trim().slice(0, 150);
  }

  // Client point of a comment: the same spot inside the element it was left on, so the pin
  // follows that element when the layout changes. Falls back to the saved page coordinates.
  function clientPoint(c) {
    let el = null;
    try { el = c.selector ? document.querySelector(c.selector) : null; } catch { /* bad selector */ }
    const r = el && el.getBoundingClientRect();
    if (r && (r.width || r.height)) return { x: r.left + c.ox * r.width, y: r.top + c.oy * r.height };
    const x = c.xPct ? (c.xPct / 100) * document.documentElement.scrollWidth : c.x;
    return { x: x - scrollX, y: c.y - scrollY };
  }

  function placePin(c) {
    const p = clientPoint(c);
    const h = pos(p.x, p.y);
    c.pin.style.left = h.left + 'px';
    c.pin.style.top = h.top + 'px';
    return p;
  }

  function placeBox() {
    if (!box) return;
    const p = placePin(box.c);
    const width = Math.min(300, innerWidth - 32);
    const height = box.el.offsetHeight || 180;
    const x = Math.min(Math.max(p.x + 18, 16), innerWidth - width - 16);
    const y = p.y + 18 + height > innerHeight ? Math.max(16, p.y - 18 - height) : p.y + 18;
    const h = pos(x, y);
    box.el.style.left = h.left + 'px';
    box.el.style.top = h.top + 'px';
  }

  function placeAll() {
    for (const c of comments) placePin(c);
    if (draft) placePin(draft);
    placeBox();
  }

  let frame = 0;
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(placeAll); };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  addEventListener('load', schedule);
  new ResizeObserver(schedule).observe(document.body);

  // ---- pins ---------------------------------------------------------------------------------
  function makePin(c, isDraft) {
    const pin = document.createElement(isDraft ? 'div' : 'button');
    pin.className = 'pin' + (isDraft ? ' draft' : '');
    if (!isDraft) {
      pin.type = 'button';
      pin.addEventListener('click', () => (box && box.c === c ? closeBox() : openBox(c, 'view')));
    }
    c.pin = pin;
    layer.prepend(pin);
  }

  function addSaved(c) {
    makePin(c, false);
    comments.push(c);
  }

  function renumber() {
    comments.forEach((c, i) => {
      c.pin.textContent = String(i + 1);
      c.pin.setAttribute('aria-label', 'Yorum ' + (i + 1));
    });
  }

  // ---- box ----------------------------------------------------------------------------------
  function closeBox() {
    if (!box) return;
    box.el.remove();
    box.c.pin.classList.remove('active');
    box = null;
    if (draft) { draft.pin.remove(); draft = null; }
  }

  function button(text, cls, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  function stamp(c) {
    const fmt = (t) => new Date(t).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
    if (c.state === 'pending') return fmt(c.time) + ' · kaydediliyor…';
    if (c.state === 'failed') return fmt(c.time) + ' · kaydedilmedi';
    return fmt(c.time) + (c.updated ? ' · düzenlendi ' + fmt(c.updated) : '');
  }

  // Runs a server call with the box's buttons disabled; shows the error in the box on failure.
  async function busy(el, buttons, work) {
    const msg = el.querySelector('.msg');
    msg.hidden = true;
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await work();
    } catch (err) {
      console.error('[yorum]', err);
      msg.textContent = 'İşlem yapılamadı. Tekrar deneyin.';
      msg.hidden = false;
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  // mode: 'new' | 'view' | 'edit' | 'delete'
  function openBox(c, mode) {
    if (box && box.c !== c) closeBox();
    if (box) box.el.remove();
    const el = document.createElement('div');
    el.className = 'box';
    const msg = document.createElement('div');
    msg.className = 'msg';
    msg.hidden = true;
    const row = document.createElement('div');
    row.className = 'row';

    if (mode === 'new' || mode === 'edit') {
      const ta = document.createElement('textarea');
      ta.placeholder = 'Yorumunuzu yazın';
      ta.setAttribute('aria-label', 'Yorum');
      ta.value = mode === 'edit' ? c.comment : '';
      const save = button(mode === 'new' ? 'Gönder' : 'Kaydet', 'main', () => {
        const text = ta.value.trim();
        if (!text) { ta.focus(); return; }
        if (mode === 'new') {
          // Shown at once; the copy in localStorage stays until the server confirms the save.
          Object.assign(c, { localId: newId(), page: PAGE, comment: text, time: new Date().toISOString(), state: 'pending' });
          c.pin.remove();
          draft = null;
          box = null;
          el.remove();
          addSaved(c);
          paint(c);
          queue.push(c);
          store(c, true);
          renumber();
          placePin(c);
          pump();
          return;
        }
        save.textContent = 'Kaydediliyor…';
        busy(el, [save, cancel], async () => {
          const out = await api({ action: 'update', id: c.id, comment: text });
          c.comment = text;
          c.updated = out.updated;
          openBox(c, 'view');
          toast('Yorum güncellendi.');
        }).finally(() => { save.textContent = 'Kaydet'; });
      });
      const cancel = button('Vazgeç', 'plain', () => (mode === 'new' ? closeBox() : openBox(c, 'view')));
      ta.addEventListener('keydown', (k) => {
        if (k.key === 'Enter' && (k.ctrlKey || k.metaKey)) save.click();
      });
      row.append(cancel, save);
      el.append(ta, msg, row);
      setTimeout(() => ta.focus({ preventScroll: true }));
    } else {
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = stamp(c);
      const text = document.createElement('div');
      text.className = 'text';
      text.textContent = c.comment;
      el.append(meta, text);
      if (mode === 'view' && c.state === 'pending') {
        row.append(button('Kapat', 'main', closeBox));
      } else if (mode === 'view' && c.state === 'failed') {
        msg.textContent = 'Kaydedilemedi. Yorumunuz bu tarayıcıda saklanıyor; bağlantınızı kontrol edip tekrar deneyin.';
        msg.hidden = false;
        row.append(
          button('Sil', 'plain', () => openBox(c, 'delete')),
          button('Tekrar dene', 'main', retryFailed),
        );
      } else if (mode === 'view') {
        row.append(
          button('Sil', 'plain', () => openBox(c, 'delete')),
          button('Düzenle', 'plain', () => openBox(c, 'edit')),
          button('Kapat', 'main', closeBox),
        );
      } else {
        const q = document.createElement('div');
        q.className = 'ask';
        q.textContent = 'Bu yorum silinsin mi?';
        el.append(q);
        const del = button('Sil', 'danger', () => {
          del.textContent = 'Siliniyor…';
          busy(el, [del, keep], async () => {
            if (c.state) discard(c); // never reached the server: only the local copy goes
            else await api({ action: 'delete', id: c.id });
            closeBox();
            c.pin.remove();
            comments.splice(comments.indexOf(c), 1);
            renumber();
            toast('Yorum silindi.');
          }).finally(() => { del.textContent = 'Sil'; });
        });
        const keep = button('Vazgeç', 'plain', () => openBox(c, 'view'));
        row.append(keep, del);
      }
      el.append(msg, row);
    }

    layer.append(el);
    box = { el, c };
    c.pin.classList.add('active');
    placeBox();
  }

  let toastTimer = 0;
  function toast(text, isError) {
    toastEl.textContent = text;
    toastEl.classList.toggle('error', !!isError);
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2500);
  }

  // ---- placing a new comment ----------------------------------------------------------------
  function setPlacing(on) {
    placing = on;
    btn.setAttribute('aria-pressed', String(on));
    label.textContent = on ? 'Vazgeç' : 'Yorum bırak';
    hint.hidden = !on;
    document.documentElement.style.cursor = on ? 'crosshair' : '';
  }

  btn.addEventListener('click', () => {
    if (placing) { setPlacing(false); return; }
    closeBox();
    setPlacing(true);
  });

  // Capture phase, so the page's own links and buttons don't react to the placing click.
  document.addEventListener('click', (e) => {
    if (!placing || e.composedPath().includes(host)) return;
    e.preventDefault();
    e.stopPropagation();
    setPlacing(false);
    const t = e.target;
    const r = t.getBoundingClientRect();
    const data = {
      element: elementText(t),
      selector: selectorFor(t),
      ox: r.width ? Math.round(((e.clientX - r.left) / r.width) * 10000) / 10000 : 0,
      oy: r.height ? Math.round(((e.clientY - r.top) / r.height) * 10000) / 10000 : 0,
      x: Math.round(e.pageX),
      y: Math.round(e.pageY),
      xPct: Math.round((e.pageX / document.documentElement.scrollWidth) * 1000) / 10,
      viewport: innerWidth + '×' + innerHeight,
    };
    draft = { ...data };
    makePin(draft, true);
    openBox(draft, 'new');
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (placing) setPlacing(false);
    else closeBox();
  });

  document.body.append(host);
  resume();
  load().then(pump);
})();

// Marka uzmanlığı: the brand picker swaps the engine drawing, its caption and the brand note.
// (The stage script listens to the same fieldset to swap the 3D car.)
const t = (s) => window.VOLAN_DIL?.m?.[s] ?? s; // çeviri: assets/js/dil/<dil>.js (tools/ceviri/uret.py üretir)
const sec = document.querySelector('.s-marka');
const picker = sec?.querySelector('[data-brands]');

if (picker) {
  const names = { volvo: 'Volvo', mercedes: 'Mercedes-Benz', vw: 'Volkswagen' };
  const engines = { volvo: 'Drive-E', mercedes: 'OM654', vw: 'EA888 TSI' };
  const cap = sec.querySelector('[data-marka-cap]');
  const block = sec.querySelector('[data-marka-block]');

  picker.addEventListener('change', (ev) => {
    const b = ev.target.value;
    if (!names[b]) return;
    sec.querySelectorAll('[data-marka-note]').forEach((n) => n.classList.toggle('is-current', n.dataset.markaNote === b));
    sec.querySelectorAll('[data-marka-b]').forEach((i) => i.classList.toggle('is-current', i.dataset.markaB === b));
    if (cap) cap.textContent = t('{marka} · {motor} tipi motor, çizim').replace('{marka}', names[b]).replace('{motor}', engines[b]);
    if (block) block.textContent = `${names[b]} · ${engines[b]}`;
  });
}

// On wide screens the brand note has a column of its own, so its longer text stands open.
// Both columns are then fitted to the screen, so that all of the section can be read while the
// car stands on the stage: the drawing is made smaller and the side column is scaled down (its
// text wraps again, so it stays as wide as its column). On screens too short for that the
// heading is scaled too and the longer text folds back under "Devamını oku".
const wide = matchMedia('(min-width: 900px)');
// The section may take FIT of the screen height, which leaves the stage script (main.js) a
// stretch of scrolling in which all of it is in view and the car stands on the stage. A short
// screen gives it more: up to SHORT px, as long as EDGE px stay free.
const FIT = 0.8;
const SHORT = 720, EDGE = 36;
const K_MIN = 0.76;
const SHEET_MIN = 320, SHEET_MAX = 600;
// The stamp hangs below the form by about this much.
const STAMP_DROP = 34;

function fitMarka() {
  const head = sec.querySelector('.head'), sheet = sec.querySelector('.sheet'), side = sec.querySelector('.side');
  const more = [...sec.querySelectorAll('.note__more')];
  for (const name of ['--marka-k', '--marka-kh', '--marka-sheet']) sec.style.removeProperty(name);
  if (!wide.matches) return;
  if (!fitMarka.touched) more.forEach((d) => { d.open = true; });
  const room = Math.max(FIT * innerHeight, Math.min(innerHeight - EDGE, SHORT));
  const height = (el) => el.getBoundingClientRect().height;
  // The smallest scale (down to K_MIN) at which what measure() returns fits into `limit`.
  // (From `top` down: the heading starts halfway to the side column's scale, to go with it.)
  const scale = (name, measure, limit, top = 1) => {
    sec.style.setProperty(name, top);
    if (measure() <= limit) return true;
    let lo = K_MIN, hi = top;
    sec.style.setProperty(name, lo);
    if (measure() > limit) return false;
    for (let i = 0; i < 6; i++) {
      const k = (lo + hi) / 2;
      sec.style.setProperty(name, k.toFixed(3));
      if (measure() <= limit) lo = k; else hi = k;
    }
    sec.style.setProperty(name, lo.toFixed(3));
    return true;
  };

  // Side column: scale; if that is not enough, fold the longer text and scale again.
  if (!scale('--marka-k', () => height(side), room - STAMP_DROP) && !fitMarka.touched) {
    more.forEach((d) => { d.open = false; });
    scale('--marka-k', () => height(side), room - STAMP_DROP);
  }
  // Heading and drawing: the drawing takes what the heading leaves, down to SHEET_MIN.
  const sized = () => {
    sec.style.setProperty('--marka-sheet', `${SHEET_MAX}px`);
    const ratio = height(sheet) / sheet.offsetWidth;
    const w = Math.floor((room - height(head)) / ratio) - 6;
    sec.style.setProperty('--marka-sheet', `${Math.max(SHEET_MIN, Math.min(SHEET_MAX, w))}px`);
    return height(head) + height(sheet);
  };
  const k = parseFloat(sec.style.getPropertyValue('--marka-k')) || 1;
  scale('--marka-kh', sized, room, Math.max(K_MIN, (1 + k) / 2));
}

if (sec) {
  // A reader who opens or folds the text has it their way from then on.
  sec.querySelectorAll('.note__more summary').forEach((el) => el.addEventListener('click', () => { fitMarka.touched = true; }));
  let pending = 0;
  const refit = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(fitMarka); };
  fitMarka();
  addEventListener('resize', refit);
  addEventListener('load', refit);
  document.fonts?.ready.then(refit);
}

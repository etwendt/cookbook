document.documentElement.classList.add('js');

// Reveal on scroll
const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { rootMargin: '0px 0px -8% 0px' }) : null;
document.querySelectorAll('.reveal').forEach((el, i) => {
  if (!io) return el.classList.add('in');
  el.style.transitionDelay = `${Math.min(i % 6, 5) * 60}ms`;
  io.observe(el);
});

// Search + category filter
const q = document.getElementById('q');
const grid = document.getElementById('grid');
if (q && grid) {
  let cat = 'all';
  const cards = [...grid.querySelectorAll('.recipe-card')];
  const empty = document.getElementById('empty');
  const apply = () => {
    const terms = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let shown = 0;
    cards.forEach((c) => {
      const ok = (cat === 'all' || c.dataset.category === cat) && terms.every((t) => c.dataset.search.includes(t));
      c.classList.toggle('is-hidden', !ok);
      if (ok) { shown++; c.classList.add('in'); }
    });
    empty.hidden = shown > 0;
  };
  q.addEventListener('input', apply);
  document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach((x) => x.classList.toggle('is-on', x === b));
    cat = b.dataset.cat; apply();
  }));
}

// Tap a step to mark it done
document.querySelectorAll('.steps li').forEach((li) => {
  const toggle = () => li.classList.toggle('done');
  li.addEventListener('click', toggle);
  li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
});

// Keep the screen on while cooking
const wake = document.getElementById('wake');
if (wake && 'wakeLock' in navigator) {
  wake.hidden = false;
  let lock = null;
  const set = (on) => { wake.setAttribute('aria-pressed', on); wake.querySelector('span').textContent = on ? 'Screen stays on' : 'Keep screen on'; };
  wake.addEventListener('click', async () => {
    try {
      if (lock) { await lock.release(); lock = null; set(false); return; }
      lock = await navigator.wakeLock.request('screen'); set(true);
      lock.addEventListener('release', () => { lock = null; set(false); });
    } catch (e) { set(false); }
  });
}

// Share form: preview photos and shrink big phone photos so the upload stays small
const form = document.getElementById('share-form');
if (form) {
  const MAX = 1800;
  const shrink = (file) => new Promise((resolve) => {
    if (!file.type.startsWith('image/') || file.size < 900000) return resolve(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, MAX / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => resolve(b ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => resolve(file);
    img.src = URL.createObjectURL(file);
  });
  form.querySelectorAll('.slot input').forEach((input) => {
    input.addEventListener('change', async () => {
      const slot = input.closest('.slot');
      const prev = slot.querySelector('.slot-preview');
      const f = input.files[0];
      if (!f) { slot.classList.remove('has-photo'); prev.hidden = true; return; }
      prev.src = URL.createObjectURL(f); prev.hidden = false; slot.classList.add('has-photo');
      try {
        const small = await shrink(f);
        if (small !== f && window.DataTransfer) { const dt = new DataTransfer(); dt.items.add(small); input.files = dt.files; }
      } catch (e) {}
    });
  });
  form.addEventListener('submit', () => {
    const b = document.getElementById('share-submit');
    b.disabled = true; b.textContent = 'Sending…';
  });
}

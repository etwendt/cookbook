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

document.documentElement.classList.add('js');

function initPage() {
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
    const moreWrap = document.getElementById('more');
    const moreBtn = moreWrap && moreWrap.querySelector('button');
    // Show three rows to start; "Show more" adds three rows at a time.
    const perRow = () => Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    let limit = 0;
    const apply = () => {
      const terms = q.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const filtering = terms.length || cat !== 'all';
      const step = Math.max(perRow() * 3, 6);
      if (!limit) limit = step;
      let shown = 0, matches = 0;
      cards.forEach((c) => {
        const ok = (cat === 'all' || c.dataset.category === cat) && terms.every((t) => c.dataset.search.includes(t));
        c.classList.toggle('is-hidden', !ok);
        if (!ok) return c.classList.remove('is-more');
        matches++;
        const over = !filtering && matches > limit;
        c.classList.toggle('is-more', over);
        if (!over) { shown++; c.classList.add('in'); }
      });
      empty.hidden = matches > 0;
      if (moreWrap) {
        const left = filtering ? 0 : matches - shown;
        moreWrap.hidden = left <= 0;
        moreBtn.querySelector('.more-count').textContent = `(${left} more)`;
      }
    };
    q.addEventListener('input', apply);
    document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('.chip').forEach((x) => x.classList.toggle('is-on', x === b));
      cat = b.dataset.cat; apply();
    }));
    if (moreBtn) moreBtn.addEventListener('click', () => { limit += Math.max(perRow() * 3, 6); apply(); });
    let rw; window.addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(apply, 150); });
    apply();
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
    // Photo / paste toggle
    form.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => {
      form.querySelectorAll('.mode-btn').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', on); });
      form.querySelectorAll('.mode-panel').forEach((p) => { p.hidden = p.dataset.panel !== b.dataset.mode; });
      if (b.dataset.mode === 'paste') form.querySelector('textarea[name="recipeText"]').focus();
    }));

    const status = document.getElementById('share-status');
    const btn = document.getElementById('share-submit');
    const fail = (msg) => { status.textContent = msg; status.hidden = false; status.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.hidden = true;
      const fd = new FormData(form);
      const hasPhoto = ['photo1', 'photo2', 'photo3'].some((n) => { const f = fd.get(n); return f && f.size; });
      const hasText = String(fd.get('recipeText') || '').trim().length > 0;
      if (!String(fd.get('name') || '').trim()) return fail('Add your name so Eric knows who sent it.');
      if (!String(fd.get('recipe') || '').trim()) return fail('Tell us what the recipe is called.');
      if (!hasPhoto && !hasText) return fail('Add a photo of the recipe or paste it in.');
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        for (const n of ['photo1', 'photo2', 'photo3']) {
          const f = fd.get(n); fd.delete(n);
          if (f && f.size) { const small = await shrink(f); fd.append(n, small, small.name); }
        }
        // Styled email to Eric (Resend) plus a backup copy in Netlify Forms.
        // Either one landing counts, so a submission is never lost.
        const [mail, backup] = await Promise.allSettled([
          fetch('/.netlify/functions/share-recipe', { method: 'POST', body: fd }),
          fetch('/', { method: 'POST', body: fd }),
        ]);
        const ok = (x) => x.status === 'fulfilled' && x.value.ok;
        if (!ok(mail) && !ok(backup)) throw new Error('both failed');
        window.goTo ? window.goTo('/share/thanks/') : (window.location.href = '/share/thanks/');
      } catch (err) {
        fail('That didn’t send. Check your connection and try again.');
        btn.disabled = false; btn.textContent = 'Send it to Eric';
      }
    });
  }

  // Scale ingredients: 1/2x, 1x, 2x
  const scaleBox = document.querySelector('.scale');
  if (scaleBox) {
    const FR = [[0, ''], [1 / 8, '1/8'], [1 / 4, '1/4'], [1 / 3, '1/3'], [3 / 8, '3/8'], [1 / 2, '1/2'], [5 / 8, '5/8'], [2 / 3, '2/3'], [3 / 4, '3/4'], [7 / 8, '7/8'], [1, '']];
    const fmt = (n) => {
      let whole = Math.floor(n + 1e-9), rest = n - whole, best = FR[0];
      for (const f of FR) if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
      if (best[0] === 1) { whole += 1; best = FR[0]; }
      if (!whole) return best[1] || '0';
      return best[1] ? `${whole} ${best[1]}` : String(whole);
    };
    const note = document.getElementById('scale-note');
    // Turn big spoon counts into friendlier units (12 tablespoons -> 3/4 cup, 6 teaspoons -> 2 tablespoons)
    const friendly = (v, unit) => {
      if (unit === 'tablespoon' && v >= 4 && Math.abs(v * 4 - Math.round(v * 4)) < 1e-9 && Math.abs((v / 16) * 8 - Math.round((v / 16) * 8)) < 1e-9) return [v / 16, 'cup'];
      if (unit === 'teaspoon' && v >= 3 && Math.abs(v / 3 - Math.round(v / 3)) < 1e-9) return [v / 3, 'tablespoon'];
      return [v, unit];
    };
    const PL = { cup: 'cups', tablespoon: 'tablespoons', teaspoon: 'teaspoons' };
    const rows = [...document.querySelectorAll('.ingredients .txt')];
    rows.forEach((li) => { li.dataset.orig = li.innerHTML; });
    const setScale = (k) => {
      rows.forEach((li) => {
        li.innerHTML = li.dataset.orig; // 1x always shows her exact wording
        if (k === 1) return;
        const qs = [...li.querySelectorAll('.qty')]; if (!qs.length) return;
        const u = li.querySelector('.unit');
        let unit = u ? u.dataset.one : null;
        let vals = qs.map((el) => +el.dataset.q * k);
        if (u && qs.length === 1) { const [nv, nu] = friendly(vals[0], unit); if (nu !== unit) { vals = [nv]; unit = nu; } }
        qs.forEach((el, n) => { el.textContent = fmt(vals[n]); el.classList.toggle('scaled', k !== 1); });
        if (u) {
          const many = PL[unit] || u.dataset.many;
          u.textContent = vals[vals.length - 1] > 1 ? many : unit;
          u.classList.toggle('scaled', k !== 1 && unit !== u.dataset.one);
        }
      });
      scaleBox.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.scale === k));
      if (note) { note.hidden = k === 1; document.getElementById('scale-word').textContent = k === 2 ? 'doubled' : 'halved'; }
      document.body.classList.toggle('is-scaled', k !== 1);
    };
    scaleBox.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setScale(+b.dataset.scale)));
  }

  // Photo reel: copy the photos once so it can loop, then drift slowly right to left.
  // Touch, drag, wheel or keys pause it so people can look around; it picks back up a few seconds later.
  (() => {
    const reel = document.querySelector('.photo-reel');
    if (!reel || reel.__reel) return;
    reel.__reel = true;
    const track = reel.querySelector('.reel-track');
    const originals = [...track.children];
    originals.forEach((fig, i) => {
      const c = fig.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      c.querySelectorAll('a').forEach((a) => { a.removeAttribute('data-lightbox'); a.dataset.lbRef = i; a.tabIndex = -1; });
      track.appendChild(c);
    });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let paused = reduce, resumeAt = 0, last = 0, pos = 0;
    const loopW = () => track.scrollWidth / 2;
    const hold = () => { paused = true; resumeAt = performance.now() + 4000; };
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach((ev) => reel.addEventListener(ev, hold, { passive: true }));
    reel.addEventListener('mouseenter', () => { paused = true; resumeAt = Infinity; });
    reel.addEventListener('mouseleave', () => { resumeAt = performance.now() + 800; });
    reel.addEventListener('scroll', () => { if (paused) pos = reel.scrollLeft; });
    let visible = true;
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(reel);
    const tick = (now) => {
      if (!document.body.contains(reel)) return;
      const dt = Math.min(64, now - (last || now)); last = now;
      if (paused && !reduce && now > resumeAt) { paused = false; pos = reel.scrollLeft; }
      if (!paused && visible) {
        pos += dt * 0.035;
        const w = loopW();
        if (pos >= w) pos -= w;
        reel.scrollLeft = pos;
      } else if (reel.scrollLeft >= loopW() * 1.5) { reel.scrollLeft -= loopW(); pos = reel.scrollLeft; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })();

  // Lightbox for recipe photos and the photo wall
  (() => {
    const links = [...document.querySelectorAll('a[data-lightbox]')];
    if (!links.length) return;
    document.querySelectorAll('.lightbox').forEach((n) => n.remove());
    if (window.__lbKey) document.removeEventListener('keydown', window.__lbKey);
    const box = document.createElement('div');
    box.className = 'lightbox'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Photo');
    box.innerHTML = `<button class="lb-close" aria-label="Close">&times;</button>
      <button class="lb-prev" aria-label="Previous photo">&lsaquo;</button>
      <figure class="lb-frame"><img alt=""><figcaption></figcaption></figure>
      <button class="lb-next" aria-label="Next photo">&rsaquo;</button>`;
    document.body.appendChild(box);
    const img = box.querySelector('img'), cap = box.querySelector('figcaption');
    let i = 0, opener = null;
    const show = (n) => {
      i = (n + links.length) % links.length;
      const a = links[i];
      img.src = a.getAttribute('href'); img.alt = a.querySelector('img')?.alt || '';
      cap.textContent = a.dataset.lightbox || '';
      box.querySelectorAll('.lb-prev,.lb-next').forEach((b) => { b.hidden = links.length < 2; });
    };
    const open = (n) => { opener = document.activeElement; show(n); box.hidden = false; document.body.classList.add('lb-open'); requestAnimationFrame(() => box.classList.add('on')); box.querySelector('.lb-close').focus(); };
    const close = () => { box.classList.remove('on'); document.body.classList.remove('lb-open'); setTimeout(() => { box.hidden = true; img.src = ''; }, 200); opener && opener.focus(); };
    links.forEach((a, n) => a.addEventListener('click', (e) => { e.preventDefault(); open(n); }));
    document.querySelectorAll('a[data-lb-ref]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const orig = document.querySelectorAll('.reel-track a[data-lightbox]')[+a.dataset.lbRef];
      const n = links.indexOf(orig);
      if (n > -1) open(n);
    }));
    box.querySelector('.lb-close').addEventListener('click', close);
    box.querySelector('.lb-prev').addEventListener('click', (e) => { e.stopPropagation(); show(i - 1); });
    box.querySelector('.lb-next').addEventListener('click', (e) => { e.stopPropagation(); show(i + 1); });
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    window.__lbKey = (e) => {
      if (box.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') show(i + 1);
      if (e.key === 'ArrowLeft') show(i - 1);
    };
    document.addEventListener('keydown', window.__lbKey);
    // swipe on phones
    let x0 = null;
    box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50 && links.length > 1) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
  })();

}

// ---------- Loretta's radio ----------
// One hidden SoundCloud widget lives outside the page content. Links inside the site swap only <main>,
// so the music never stops when you move between recipes.
const Radio = (() => {
  const dock = document.querySelector('[data-dock]');
  if (!dock) return { bind() {} };
  const tracks = window.LORETTA_TRACKS || [];
  const frame = dock.querySelector('.sc-frame');
  const KEY = 'loretta-radio';
  const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = (s) => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...load(), ...s })); } catch (e) {} };
  const state = { i: 0, pos: 0, playing: false, ...load() };
  let widget = null, ready = null, playing = false, started = false;

  const setNow = (i) => {
    document.querySelectorAll('[data-now]').forEach((el) => { el.textContent = tracks[i] || ''; });
    document.querySelectorAll('.tracklist button').forEach((b) => b.classList.toggle('is-now', +b.dataset.track === i));
    document.querySelectorAll('[data-radio]').forEach((r) => r.style.setProperty('--needle', tracks.length > 1 ? i / (tracks.length - 1) : 0));
  };
  const showDock = () => { dock.hidden = false; };
  const setPlaying = (on) => {
    playing = on;
    document.body.classList.toggle('radio-on', on);
    document.querySelectorAll('[data-play]').forEach((b) => b.setAttribute('aria-label', on ? 'Pause' : 'Play'));
    dock.classList.toggle('is-playing', on);
    if (on) dock.classList.remove('needs-tap');
    showDock();
  };
  const boot = () => ready || (ready = new Promise((resolve) => {
    const go = () => {
      frame.src = frame.dataset.src;
      widget = window.SC.Widget(frame);
      const E = window.SC.Widget.Events;
      widget.bind(E.READY, () => resolve(widget));
      widget.bind(E.PLAY, () => { setPlaying(true); widget.getCurrentSoundIndex((i) => { state.i = i; setNow(i); save({ i, playing: true }); }); });
      widget.bind(E.PAUSE, () => { setPlaying(false); save({ playing: false }); });
      widget.bind(E.PLAY_PROGRESS, (e) => { state.pos = e.currentPosition; save({ pos: e.currentPosition }); });
      widget.bind(E.FINISH, () => { widget.getCurrentSoundIndex((i) => { if (i >= tracks.length - 1) { setPlaying(false); save({ i: 0, pos: 0, playing: false }); } }); });
    };
    if (window.SC && window.SC.Widget) return go();
    const s = document.createElement('script');
    s.src = 'https://w.soundcloud.com/player/api.js';
    s.onload = go;
    document.head.appendChild(s);
  }));
  const playTrack = async (i, pos = 0) => {
    const w = await boot();
    started = true;
    state.i = i; setNow(i);
    w.getCurrentSoundIndex((cur) => {
      // skip() to the song that's already loaded restarts it and can leave it paused, so only skip when changing songs
      if (cur !== i) w.skip(i);
      if (pos) setTimeout(() => w.seekTo(pos), 400);
      w.play();
    });
  };
  const toggle = async () => {
    const w = await boot();
    if (playing) return w.pause();
    if (!started) return playTrack(state.i, state.pos);
    w.play();
  };
  const step = (d) => { state.pos = 0; save({ pos: 0 }); playTrack((state.i + d + tracks.length) % tracks.length); };
  const warm = () => boot();

  // Wire up whatever radio controls are on the current page. Safe to call after every page swap.
  const bind = (root = document) => {
    root.querySelectorAll('[data-play]').forEach((b) => {
      if (b.__radio) return; b.__radio = true;
      b.addEventListener('click', toggle);
      b.addEventListener('pointerenter', warm, { once: true });
      b.addEventListener('touchstart', warm, { once: true, passive: true });
    });
    root.querySelectorAll('.knob-next').forEach((b) => { if (!b.__radio) { b.__radio = true; b.addEventListener('click', () => step(1)); } });
    root.querySelectorAll('.knob-prev').forEach((b) => { if (!b.__radio) { b.__radio = true; b.addEventListener('click', () => step(-1)); } });
    root.querySelectorAll('.tracklist button').forEach((b) => { if (!b.__radio) { b.__radio = true; b.addEventListener('click', () => playTrack(+b.dataset.track)); } });
    setNow(state.i || 0);
    setPlaying(playing);
  };

  // A real reload (or opening a new tab) with music on: pick back up where it left off.
  if (state.playing) {
    dock.hidden = false;
    dock.classList.add('needs-tap', 'is-playing');
    boot().then((w) => {
      started = true;
      w.skip(state.i);
      setTimeout(() => { w.seekTo(state.pos || 0); w.play(); }, 500);
    });
  }
  return { bind };
})();

// ---------- Smooth jumps that clear the sticky header ----------
const jumpTo = (el, smooth = true) => {
  if (!el) return;
  const bar = document.querySelector('.topbar');
  const y = el.getBoundingClientRect().top + window.scrollY - (bar ? bar.offsetHeight + 12 : 0);
  const start = window.scrollY, dist = y - start, t0 = performance.now();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!smooth || reduce || Math.abs(dist) < 4) return window.scrollTo(0, y);
  const dur = Math.min(900, 300 + Math.abs(dist) / 6);
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    window.scrollTo(0, start + dist * ease(t));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

// ---------- Page swaps ----------
// Internal links load the next page's <main> in place so the radio keeps playing.
const swapIn = (html, url, push) => {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const next = doc.querySelector('main'), cur = document.querySelector('main');
  if (!next || !cur) return false;
  cur.replaceWith(next);
  document.title = doc.title;
  const keep = document.body.classList.contains('radio-on');
  document.body.className = doc.body.className;
  if (keep) document.body.classList.add('radio-on');
  if (push) history.pushState({}, '', url);
  const hash = new URL(url, location.href).hash;
  const target = hash && document.getElementById(hash.slice(1));
  window.scrollTo(0, 0);
  if (target) requestAnimationFrame(() => jumpTo(target, false));
  initPage();
  Radio.bind(document);
  return true;
};
const goTo = async (url, push = true) => {
  try {
    document.documentElement.classList.add('is-loading');
    const r = await fetch(url, { headers: { 'X-Requested-With': 'swap' } });
    if (!r.ok) throw new Error(r.status);
    if (!swapIn(await r.text(), url, push)) throw new Error('no main');
  } catch (e) {
    location.href = url;
  } finally {
    document.documentElement.classList.remove('is-loading');
  }
};
window.goTo = goTo;
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target === '_blank' || a.hasAttribute('download') || a.hasAttribute('data-lightbox')) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin) return;
  if (/\.(jpe?g|png|gif|webp|pdf|xml|txt)$/i.test(u.pathname)) return;
  e.preventDefault();
  // Same page, just a #jump: scroll there ourselves.
  if (u.pathname === location.pathname && u.hash) {
    const t = document.getElementById(u.hash.slice(1));
    if (t) { history.pushState({}, '', u.pathname + u.search + u.hash); jumpTo(t); return; }
  }
  goTo(u.href);
});
window.addEventListener('popstate', () => goTo(location.href, false));

initPage();
Radio.bind(document);

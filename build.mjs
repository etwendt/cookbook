// Builds the static site into dist/ from content/*.json. No dependencies.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const DIST = path.join(ROOT, 'dist');
const SITE_URL = 'https://cookbook.ericwendt.com';
const CATEGORY_ORDER = ['Breakfast', 'Breads', 'Main Dishes', 'Sides', 'Soups', 'Salads', 'Desserts', 'Snacks', 'Drinks', 'Canning', 'Holidays', 'Other'];

const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const site = read('content/site.json');
const hen = fs.readFileSync(path.join(ROOT, 'assets/hen.svg'), 'utf8');

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Keep the last two words together so headings and paragraphs never end on an orphan.
// (Skipped when the last two words are too long to fit together on a phone.)
// Joins the last two words so a line never ends on one orphan word. Skipped for two-word text, where it would make the whole title unbreakable on phones.
const widont = (s = '') => esc(s).replace(/(\S+)\s+(\S+)\s*$/, (m, a, b, i) => (i > 0 && a.length + b.length <= 16 ? `${a}&nbsp;${b}` : `${a} ${b}`));
// Inline formatting for editors: **bold** and [text](url). Off-site links open in a new tab.
const inline = (s = '') => widont(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[(.+?)\]\((.+?)\)/g, (m, t, u) => {
    const ext = /^https?:\/\//.test(u) && !u.startsWith(SITE_URL);
    return `<a href="${u}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`;
  });
// Wrap the leading amount of an ingredient so the page can scale it (1/2x, 1x, 2x).
const NUM = String.raw`(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)`;
const toNum = (t) => { const m = t.trim().match(/^(\d+)\s+(\d+)\/(\d+)$/); if (m) return +m[1] + m[2] / m[3]; const f = t.match(/^(\d+)\/(\d+)$/); if (f) return f[1] / f[2]; return parseFloat(t); };
const UNITS = { cup: 'cups', tablespoon: 'tablespoons', teaspoon: 'teaspoons', stick: 'sticks', can: 'cans', egg: 'eggs', quart: 'quarts' };
const scalable = (ing) => {
  const re = new RegExp(`^${NUM}(?:\\s*(to|-)\\s*${NUM})?(\\s+)(.*)$`);
  const m = ing.match(re);
  if (!m) return inline(ing);
  const [, a, sep, b, sp, rest] = m;
  const q = (t) => `<span class="qty" data-q="${toNum(t)}">${esc(t)}</span>`;
  let tail = inline(rest);
  const u = rest.match(/^((?:large|medium|small)\s+)?(cups?|tablespoons?|teaspoons?|sticks?|cans?|eggs?|quarts?)\b/i);
  if (u) {
    const pre = u[1] || ''; const w = u[2].toLowerCase(); const sing = w.replace(/s$/, ''); const plur = UNITS[sing];
    tail = esc(pre) + `<span class="unit" data-one="${sing}" data-many="${plur}">${esc(u[2])}</span>` + inline(rest.slice(u[0].length));
  }
  return `${q(a)}${sep ? ` ${esc(sep)} ${q(b)}` : ''}${sp}${tail}`;
};
const slugify = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const recipes = fs.readdirSync(path.join(ROOT, 'content/recipes'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ slug: f.replace(/\.json$/, ''), ...read(`content/recipes/${f}`) }))
  .map((r) => ({ ...r, sections: (r.sections || []).filter((s) => (s.ingredients || []).length || (s.steps || []).length), originals: (r.originals || []).filter((o) => o && o.image), category: r.category || 'Other' }))
  .sort((a, b) => a.title.localeCompare(b.title));

const categories = [...new Set(recipes.map((r) => r.category))]
  .sort((a, b) => (CATEGORY_ORDER.indexOf(a) + 99) % 99 - (CATEGORY_ORDER.indexOf(b) + 99) % 99 || a.localeCompare(b));

// Read a JPEG's pixel size so photos get width/height and landscape shots get more room.
const jpegSize = (src) => {
  try {
    const b = fs.readFileSync(path.join(ROOT, src.replace(/^\//, '')));
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  } catch (e) {}
  return null;
};
const dims = (src) => { const d = jpegSize(src); return d ? ` width="${d.w}" height="${d.h}"` : ''; };
const isWide = (src) => { const d = jpegSize(src); return d && d.w > d.h * 1.15; };

const icons = {
  Desserts: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 28h36l-3 10H9z" fill="#d9a441" stroke="#3b2614" stroke-width="2.5" stroke-linejoin="round"/><path d="M6 28c2-10 10-16 18-16s16 6 18 16z" fill="#f1c27d" stroke="#3b2614" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 22l4 3M22 18l2 4M30 20l-2 4M36 24l-4 2" stroke="#b5532a" stroke-width="2.5" stroke-linecap="round"/></svg>',
  Breads: '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="30" rx="17" ry="9" fill="#e7b46a" stroke="#3b2614" stroke-width="2.5"/><path d="M8 26c0-8 7-13 16-13s16 5 16 13" fill="#f1c27d" stroke="#3b2614" stroke-width="2.5"/><path d="M15 20c3 2 5 2 8 0M25 19c3 2 5 2 8 0" stroke="#b5532a" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
  Drinks: '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="steam" d="M18 6c-3 3 3 5 0 8M26 6c-3 3 3 5 0 8" stroke="#8a5a1c" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M9 18h26v14a8 8 0 0 1-8 8H17a8 8 0 0 1-8-8z" fill="#b5532a" stroke="#3b2614" stroke-width="2.5" stroke-linejoin="round"/><path d="M35 22h3a5 5 0 0 1 0 10h-3" fill="none" stroke="#3b2614" stroke-width="2.5"/><path d="M13 24h18" stroke="#f6ecd6" stroke-width="2" stroke-dasharray="3 3"/></svg>',
  'Main Dishes': '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 20h32v12a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="#b5532a" stroke="#3b2614" stroke-width="2.5" stroke-linejoin="round"/><path d="M5 20h38" stroke="#3b2614" stroke-width="2.5" stroke-linecap="round"/><path d="M12 20c0-6 5-10 12-10s12 4 12 10" fill="#e7b46a" stroke="#3b2614" stroke-width="2.5"/><circle cx="24" cy="9" r="2.5" fill="#3b2614"/><path d="M17 15c2-2 4-2 6 0M26 14c2-2 4-2 6 0" stroke="#fff6dc" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
  Salads: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 20c2-5 6-7 9-5 2-4 8-4 10 0 3-2 7 0 7 5" fill="#7da35a" stroke="#3b2614" stroke-width="2.5" stroke-linejoin="round"/><circle cx="19" cy="20" r="3" fill="#c0392b" stroke="#3b2614" stroke-width="2"/><path d="M6 22h36c0 10-8 17-18 17S6 32 6 22z" fill="#f1c27d" stroke="#3b2614" stroke-width="2.5" stroke-linejoin="round"/></svg>',
  Sides: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="17" width="34" height="20" rx="4" fill="#e7b46a" stroke="#3b2614" stroke-width="2.5"/><path d="M11 21c4 2 8-2 13 0s9-2 13 0" stroke="#b5532a" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M4 22h4M40 22h4" stroke="#3b2614" stroke-width="2.5" stroke-linecap="round"/></svg>',
  default: '<svg viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="27" rx="12" ry="15" fill="#fbf5e6" stroke="#3b2614" stroke-width="2.5"/><ellipse cx="20" cy="22" rx="3" ry="5" fill="#fff" opacity=".8"/></svg>',
};
const icon = (c) => icons[c] || icons.default;

const fonts = '<link rel="preload" href="/assets/fonts/rye-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/assets/fonts.css">';

const head = ({ title, description, url, image }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE_URL}${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE_URL}${url}">
<meta property="og:image" content="${SITE_URL}/images/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Loretta's Kitchen, the Wendt family cookbook">
<meta property="og:site_name" content="${esc(site.siteTitle)}">
<meta name="twitter:image" content="${SITE_URL}/images/og.jpg">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#3b2614">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/images/icons/icon-180.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="apple-mobile-web-app-title" content="Loretta's Kitchen">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
${fonts}
<link rel="stylesheet" href="/assets/styles.css?v=${Date.now()}">
</head>`;

const header = (home) => `
<header class="topbar">
  <div class="gingham" aria-hidden="true"></div>
  <nav class="nav wrap">
    <a class="brand" href="/"><span class="brand-hen" aria-hidden="true">${hen}</span><span>${esc(site.siteTitle)}</span></a>
    <div class="nav-links">
      <a href="/#recipes">Recipes</a>
      <a href="/#radio">Her Music</a>
      <a href="/#loretta">About Loretta</a>
      <a class="nav-share" href="/share/">Share a recipe</a>
    </div>
  </nav>
</header>`;


// ---- Loretta's radio (plays her album through the SoundCloud widget) ----
const album = site.album || null;
const radioKnob = (cls, label) => `<button type="button" class="knob ${cls}" aria-label="${label}"><span class="knob-grip" aria-hidden="true"></span></button>`;
const radioBig = () => !album ? '' : `
  <section id="radio" class="radio-section">
    <div class="wrap radio-grid">
      <div class="radio-copy">
        <p class="eyebrow reveal">On the radio</p>
        <h2 class="reveal">${widont(album.title)}</h2>
        <p class="radio-intro reveal">${inline(album.intro)} <span class="radio-year">(${esc(album.year)})</span></p>
        <ol class="tracklist reveal">
          ${album.tracks.map((t, i) => `<li><button type="button" data-track="${i}"><span class="tn">${i + 1}</span><span class="tt">${esc(t)}</span><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span></button></li>`).join('')}
        </ol>
        <a class="sc-credit" href="${esc(album.soundcloud)}" target="_blank" rel="noopener">Listen on SoundCloud</a>
      </div>
      <div class="radio-art reveal">
        <div class="radio" data-radio>
          <div class="radio-body">
            <div class="grille" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
            <div class="dial" aria-hidden="true">
              <div class="dial-ticks">${album.tracks.map((t, i) => `<b>${i + 1}</b>`).join('')}</div>
              <div class="needle"></div>
            </div>
            <div class="radio-label" aria-live="polite"><span data-now>${esc(album.tracks[0])}</span></div>
            <div class="knobs">
              ${radioKnob('knob-prev', 'Previous song')}
              <button type="button" class="radio-play" data-play aria-label="Play"><span class="tri" aria-hidden="true"></span></button>
              ${radioKnob('knob-next', 'Next song')}
            </div>
            <div class="tubes" aria-hidden="true"><i></i><i></i><i></i></div>
          </div>
          <div class="radio-feet" aria-hidden="true"></div>
        </div>
        ${album.cover ? `<img class="album-cover" src="${esc(album.cover)}" alt="Album cover for ${esc(album.title)}" loading="lazy" decoding="async" width="500" height="500">` : ''}
      </div>
    </div>
  </section>`;
const radioDock = () => !album ? '' : `
<div class="radio-dock" data-dock>
  <button type="button" class="dock-btn" data-play aria-label="Play Loretta's album">
    <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="11" width="30" height="22" rx="5" fill="#8e5a2b" stroke="#3b2614" stroke-width="2.2"/><path d="M12 11 26 4" stroke="#3b2614" stroke-width="2.2" stroke-linecap="round"/><circle cx="15" cy="22" r="6" fill="#e9d9b6" stroke="#3b2614" stroke-width="2"/><path d="M11 19h8M11 22h8M11 25h8" stroke="#8e5a2b" stroke-width="1.4"/><rect x="24" y="16" width="7" height="5" rx="1" fill="#f3c46b" stroke="#3b2614" stroke-width="1.6"/><circle cx="27.5" cy="27" r="2.4" fill="#3b2614"/></svg>
    <span class="dock-state" aria-hidden="true"></span>
  </button>
  <div class="dock-info">
    <span class="dock-kicker">Loretta on the radio</span>
    <span class="dock-now" data-now>${esc(album.tracks[0])}</span>
  </div>
  <button type="button" class="dock-next knob-next" aria-label="Next song"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6.5v11l7-5.5zM12.5 6.5v11l7-5.5z" fill="currentColor"/></svg></button>
  <iframe class="sc-frame" title="Loretta Wendt album player" allow="autoplay" data-src="https://w.soundcloud.com/player/?url=${encodeURIComponent(album.soundcloud)}&amp;auto_play=false&amp;visual=false&amp;show_artwork=false&amp;hide_related=true&amp;show_comments=false&amp;show_user=false&amp;show_reposts=false&amp;show_teaser=false"></iframe>
</div>
<script>window.LORETTA_TRACKS=${JSON.stringify(album.tracks)};</script>`;

const footer = () => `
<footer class="footer">
  <div class="gingham" aria-hidden="true"></div>
  <div class="wrap footer-inner">
    <div class="footer-hen" aria-hidden="true">${hen}</div>
    <p class="footer-note">${widont(site.footerNote)}</p>
    <p class="footer-small">${esc(site.siteTitle)} &middot; ${esc(site.tagline)}</p>
  </div>
</footer>
${radioDock()}
<script src="/assets/app.js?v=${Date.now()}" defer></script>
</body>
</html>`;

const ingredientCount = (r) => r.sections.reduce((n, s) => n + (s.ingredients || []).length, 0);

const card = (r, i) => {
  const parts = r.sections.map((s) => s.name).filter(Boolean);
  const search = [r.title, r.category, ...r.sections.flatMap((s) => s.ingredients || [])].join(' ').toLowerCase();
  return `
  <a class="recipe-card reveal" style="--tilt:${[-1.4, 1.1, -0.6, 1.6, -1.1, 0.7][i % 6]}deg" href="/recipes/${r.slug}/" data-category="${esc(r.category)}" data-search="${esc(search)}">
    <span class="card-pin" aria-hidden="true"></span>
    ${r.photo?.image ? `<span class="card-photo"><img src="${esc(r.photo.image)}" alt="" loading="lazy" decoding="async"${dims(r.photo.image)}></span>` : `<span class="card-icon">${icon(r.category)}</span>`}
    <span class="card-cat">${esc(r.category)}</span>
    <h3>${widont(r.title)}</h3>
    <span class="card-meta">${ingredientCount(r)} ingredients${parts.length > 1 ? ` &middot; ${parts.map(esc).join(' + ')}` : ''}</span>
    <span class="card-from">from ${esc((r.from || 'Loretta').split(' ')[0])}’s kitchen</span>
  </a>`;
};

const photos = (site.photos || []).filter((p) => p && p.image);
const tilts = [-4, 3, -2, 5, -3, 2, -5, 3];

const home = `${head({ title: `${site.siteTitle} | ${site.tagline}`, description: site.intro, url: '/' })}
<body class="home">
${header(true)}
<main>
  <section class="hero">
    <div class="wrap hero-grid">
      <div class="hero-copy">
        <p class="eyebrow reveal">${esc(site.tagline)}</p>
        <h1 class="reveal"><span class="h1-small">Recipes from</span> ${esc(site.siteTitle)}</h1>
        <p class="hero-intro reveal">${inline(site.intro)}</p>
        <a class="btn reveal" href="#recipes">Open the recipe box</a>
      </div>
      <div class="hero-art reveal">
        <figure class="polaroid hero-polaroid" style="--tilt:3deg">
          <span class="tape" aria-hidden="true"></span>
          <img src="/images/loretta/birthday-cake.jpg" alt="Loretta holding a birthday cake with her name on it" width="728" height="1000" fetchpriority="high" decoding="async">
        </figure>
        <div class="hero-hen" aria-hidden="true">${hen}</div>
      </div>
    </div>
  </section>

  <section id="recipes" class="recipes">
    <div class="wrap">
      <div class="section-head">
        <h2 class="reveal">The Recipe&nbsp;Box</h2>
        <p class="reveal">${recipes.length} of her recipes so far. More coming as the family finds&nbsp;them.</p>
      </div>
      <div class="tools reveal">
        <label class="search"><span class="sr">Search recipes</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>
          <input id="q" type="search" placeholder="Search by name or ingredient" autocomplete="off">
        </label>
        <div class="chips" role="group" aria-label="Filter by category">
          <button class="chip is-on" data-cat="all">All</button>
          ${categories.map((c) => `<button class="chip" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>
      </div>
      <div class="card-grid" id="grid">
        ${recipes.map(card).join('')}
      </div>
      <div class="more-wrap" id="more" hidden><button type="button" class="btn more-btn">Show more recipes<span class="more-count"></span></button></div>
      <p class="empty" id="empty" hidden>Nothing in the box by that name yet. Try another&nbsp;ingredient.</p>
      <div class="share-cta reveal">
        <div class="share-cta-hen" aria-hidden="true">${hen}</div>
        <div>
          <h3>Got one of her recipes tucked in a drawer?</h3>
          <p>Snap a photo of the card, the email, or the page with her notes on it. We’ll type it up and add it to the&nbsp;box.</p>
        </div>
        <a class="btn" href="/share/">Share a recipe</a>
      </div>
    </div>
  </section>

  ${radioBig()}

  <section id="loretta" class="loretta">
    <div class="wrap">
      <div class="section-head">
        <h2 class="reveal">Loretta Through the&nbsp;Years</h2>
      </div>
    </div>
    <div class="photo-reel" tabindex="0" aria-label="Photos of Loretta. Scroll sideways to see more.">
      <div class="reel-track">
        ${photos.map((p, i) => `
        <figure class="polaroid" style="--tilt:${tilts[i % tilts.length] * 0.6}deg">
          <span class="tape" aria-hidden="true"></span>
          <a href="${esc(p.image)}" data-lightbox="${esc(p.caption || 'Loretta Wendt')}"><img src="${esc(p.image)}" alt="${esc(p.caption || 'Loretta Wendt')}" loading="lazy" decoding="async"${dims(p.image)}></a>
          ${p.caption ? `<figcaption>${widont(p.caption)}</figcaption>` : ''}
        </figure>`).join('')}
      </div>
    </div>
  </section>
</main>
${footer()}`;

const recipePage = (r) => {
  const sections = r.sections.map((s, si) => `
    <div class="part reveal">
      ${s.name ? `<h2 class="part-name"><span>${widont(s.name)}</span></h2>` : ''}
      <div class="part-grid${(s.steps || []).length ? '' : ' no-steps'}">
        <div class="ingredients">
          <h3>Ingredients</h3>
          <ul>
            ${(s.ingredients || []).map((ing, i) => `<li><label><input type="checkbox"><span class="box" aria-hidden="true"></span><span class="txt">${scalable(ing)}</span></label></li>`).join('')}
          </ul>
        </div>
        ${(s.steps || []).length ? `<div class="steps">
          <h3>Directions</h3>
          <ol>
            ${(s.steps || []).map((st) => `<li tabindex="0">${inline(st)}</li>`).join('')}
          </ol>
        </div>` : ''}
      </div>
    </div>`).join('');

  const ld = {
    '@context': 'https://schema.org', '@type': 'Recipe', name: r.title,
    author: { '@type': 'Person', name: r.from || 'Loretta Wendt' },
    recipeCategory: r.category,
    recipeIngredient: r.sections.flatMap((s) => s.ingredients || []),
    recipeInstructions: r.sections.flatMap((s) => (s.steps || []).map((t) => ({ '@type': 'HowToStep', text: (s.name ? `${s.name}: ` : '') + t }))),
    ...(r.photo?.image ? { image: SITE_URL + r.photo.image } : r.originals[0] ? { image: SITE_URL + r.originals[0].image } : {}),
  };

  return `${head({ title: `${r.title} | ${site.siteTitle}`, description: `${r.from || 'Loretta Wendt'}’s ${r.title.toLowerCase()} recipe, from the Wendt family cookbook.`, url: `/recipes/${r.slug}/`, image: r.originals[0]?.image })}
<body class="recipe">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
${header(false)}
<main class="wrap recipe-main">
  <a class="back" href="/#recipes">&larr; Back to the recipe box</a>
  <article class="recipe-card-big">
    <div class="rc-head">
      <span class="rc-icon">${icon(r.category)}</span>
      <div>
        <p class="eyebrow">${esc(r.category)}</p>
        <h1>${widont(r.title)}</h1>
        <p class="rc-from">${widont(`From the kitchen of ${r.from || 'Loretta Wendt'}`)}</p>
        ${r.source ? `<p class="rc-source">${inline(r.source)}</p>` : ''}
      </div>
      <div class="rc-tools">
        <div class="scale" role="group" aria-label="Recipe size">
          <span class="scale-label">Make</span>
          <button type="button" data-scale="0.5" aria-pressed="false">½×</button>
          <button type="button" data-scale="1" aria-pressed="true">1×</button>
          <button type="button" data-scale="2" aria-pressed="false">2×</button>
        </div>
        <button class="tool" id="wake" aria-pressed="false" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          <span>Keep screen on</span>
        </button>
        <button class="tool" onclick="window.print()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
          <span>Print</span>
        </button>
      </div>
    </div>
    <p class="scale-note" id="scale-note" hidden>Ingredients are <b id="scale-word">doubled</b>. Directions, pan sizes, and bake times still show her original amounts.</p>
    ${r.photo?.image ? `
    <figure class="polaroid dish-photo reveal" style="--tilt:-1.5deg">
      <span class="tape" aria-hidden="true"></span>
      <a href="${esc(r.photo.image)}" data-lightbox="${esc(r.photo.caption || r.title)}"><img src="${esc(r.photo.image)}" alt="${esc(r.title)}"${dims(r.photo.image)}></a>
      ${r.photo.caption ? `<figcaption>${widont(r.photo.caption)}</figcaption>` : ''}
    </figure>` : ''}
    ${sections}
    ${r.notes ? `<aside class="notes reveal"><h3>Notes</h3>${r.notes.split(/\n\s*\n/).map((n) => `<p>${inline(n.trim())}</p>`).join('')}</aside>` : ''}
  </article>
  ${r.originals.length ? `
  <section class="originals">
    <h2 class="reveal">In Her&nbsp;Words</h2>
    <div class="originals-grid">
      ${r.originals.map((o, i) => `
      <figure class="polaroid reveal" style="--tilt:${i % 2 ? 2 : -2}deg">
        <span class="tape" aria-hidden="true"></span>
        <a href="${esc(o.image)}" data-lightbox="${esc(o.caption || 'Her original recipe')}"><img src="${esc(o.image)}" alt="${esc(o.caption || 'Original recipe')}" loading="lazy" decoding="async"${dims(o.image)}></a>
        ${o.caption ? `<figcaption>${widont(o.caption)}</figcaption>` : ''}
      </figure>`).join('')}
    </div>
  </section>` : ''}
</main>
${footer()}`;
};


const sharePage = `${head({ title: `Share a recipe | ${site.siteTitle}`, description: 'Send in one of Loretta’s recipes for the family cookbook.', url: '/share/' })}
<body class="recipe">
${header(false)}
<main class="wrap recipe-main">
  <a class="back" href="/#recipes">&larr; Back to the recipe box</a>
  <article class="recipe-card-big share-card">
    <div class="share-head">
      <div>
        <p class="eyebrow">Add to the box</p>
        <h1>Share a&nbsp;Recipe</h1>
        <p class="share-intro">Found one of her recipes? Take a photo of it and send it in. It comes to Eric first, and he’ll add it to the cookbook. Nothing posts&nbsp;automatically.</p>
      </div>
    </div>
    <form name="share-recipe" method="POST" action="/share/thanks/" enctype="multipart/form-data" data-netlify="true" netlify-honeypot="company" id="share-form" novalidate>
      <input type="hidden" name="form-name" value="share-recipe">
      <p class="hp"><label>Leave this empty <input name="company" tabindex="-1" autocomplete="off"></label></p>
      <div class="field-grid">
        <label class="field"><span>Your name</span><input name="name" required autocomplete="name"></label>
        <label class="field"><span>Your email <em>(optional)</em></span><input name="email" type="email" autocomplete="email"></label>
        <label class="field full"><span>What’s the recipe?</span><input name="recipe" required placeholder="Like “Mom’s potato salad”"></label>
      </div>
      <fieldset class="photos">
        <legend>The recipe</legend>
        <p class="hint">Add photos, paste the recipe, or both. Whatever’s easiest.</p>
        <div class="mode" role="tablist" aria-label="How to share it">
          <button type="button" class="mode-btn is-on" data-mode="photo" role="tab" aria-selected="true">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 7l2-3h4l2 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13.5" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>
            Snap a photo</button>
          <button type="button" class="mode-btn" data-mode="paste" role="tab" aria-selected="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 4V3h6v1M8.5 10h7M8.5 14h7M8.5 18h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            Type or paste it</button>
        </div>
        <div class="mode-panel" data-panel="photo">
          <p class="hint">Up to three. The card, the back of the card, a cookbook page with her notes. Big photos get shrunk automatically.</p>
          <div class="photo-slots">
            ${[1, 2, 3].map((n) => `
            <label class="slot">
              <input type="file" name="photo${n}" accept="image/*">
              <span class="slot-empty"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="13" width="36" height="26" rx="4" fill="#fffaf0" stroke="#3b2614" stroke-width="2.5"/><path d="M17 13l3-5h8l3 5" fill="none" stroke="#3b2614" stroke-width="2.5" stroke-linejoin="round"/><circle cx="24" cy="26" r="7" fill="#d9a441" stroke="#3b2614" stroke-width="2.5"/></svg><b>${n === 1 ? 'Add a photo' : 'Add another'}</b></span>
              <img class="slot-preview" alt="" hidden>
            </label>`).join('')}
          </div>
        </div>
        <div class="mode-panel" data-panel="paste" hidden>
          <label class="field full"><span class="sr">Recipe text</span>
            <textarea name="recipeText" rows="12" class="lined" placeholder="2 cups sugar&#10;2 cups flour&#10;2 eggs&#10;&#10;Put drained peaches in 9x13 pan..."></textarea>
          </label>
          <p class="hint">Ingredients and directions, just like she wrote them. Typos and all is fine.</p>
        </div>
      </fieldset>
      <label class="field full"><span>Anything else? <em>(optional)</em></span><textarea name="notes" rows="4" placeholder="Where you found it, when she made it, what you remember about it"></textarea></label>
      <p class="form-status" id="share-status" role="alert" hidden></p>
      <button class="btn" type="submit" id="share-submit">Send it to Eric</button>
    </form>
  </article>
</main>
${footer()}`;

const thanksPage = `${head({ title: `Thank you | ${site.siteTitle}`, description: site.intro, url: '/share/thanks/' })}
<body class="recipe">${header(false)}<main class="wrap recipe-main notfound"><div class="nf-hen" aria-hidden="true">${hen}</div><h1>Got it. Thank&nbsp;you.</h1><p>Eric will type it up and add it to the recipe box.</p><p><a class="btn" href="/share/">Share another</a></p><p><a href="/#recipes">Back to the recipes</a></p></main>${footer()}`;

// ---- write output ----
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), { recursive: true });
fs.cpSync(path.join(ROOT, 'images'), path.join(DIST, 'images'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'manifest.webmanifest'), path.join(DIST, 'manifest.webmanifest'));
fs.writeFileSync(path.join(DIST, 'index.html'), home);
for (const r of recipes) {
  const dir = path.join(DIST, 'recipes', r.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), recipePage(r));
}
fs.mkdirSync(path.join(DIST, 'share/thanks'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'share/index.html'), sharePage);
fs.writeFileSync(path.join(DIST, 'share/thanks/index.html'), thanksPage);
fs.writeFileSync(path.join(DIST, '404.html'), `${head({ title: `Not found | ${site.siteTitle}`, description: site.intro, url: '/404' })}
<body class="recipe">${header(false)}<main class="wrap recipe-main notfound"><div class="nf-hen" aria-hidden="true">${hen}</div><h1>This hen came up&nbsp;empty.</h1><p>That page isn’t in the recipe box.</p><a class="btn" href="/#recipes">Back to the recipes</a></main>${footer()}`);
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE_URL}/</loc></url>${recipes.map((r) => `<url><loc>${SITE_URL}/recipes/${r.slug}/</loc></url>`).join('')}</urlset>`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
console.log(`Built ${recipes.length} recipes into dist/`);

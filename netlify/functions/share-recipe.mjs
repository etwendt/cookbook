// Emails Eric every "Share a recipe" submission through Resend, styled like the cookbook.
// Needs two Netlify environment variables: RESEND_API_KEY, and NOTIFY_TO (the inbox submissions go to).
// Optional: GITHUB_TOKEN (fine-grained, etwendt/cookbook only, Contents read/write). With it, photos are
// committed to a submissions/<id> branch so the "Send to Claude" session opens with them already on disk.
// Bypasses Netlify's spam filter, so real family recipes are never silently dropped.

const TO = process.env.NOTIFY_TO; // Eric's inbox, set in Netlify so it stays out of this public repo
const FROM = "Loretta's Kitchen <onboarding@resend.dev>";
const MAX_PHOTO = 8 * 1024 * 1024;
const REPO = 'etwendt/cookbook';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Cookbook palette: wood header, gingham trim, index card with a red top rule.
const DISPLAY = "Rye,'Rockwell Extra Bold',Rockwell,Georgia,serif";
const SLAB = "'Zilla Slab',Rockwell,Georgia,serif";
const BODY = "Lora,Georgia,'Times New Roman',serif";
const HAND = "Caveat,'Bradley Hand','Segoe Print','Comic Sans MS',cursive";
const BROWN = '#3b2614', WOOD = '#5a3a1f', RED = '#9b2d20', RED2 = '#c0392b', CREAM = '#f4e8cf', CARD = '#fffdf6', MUTE = '#6f5640', LINE = '#cddbe6', BLUE = '#2b5b8a';

// Opens a Claude Code session on the cookbook repo with the recipe prefilled (not sent).
function claudeLink({ name, email: addr, recipe, text, notes, photos, inbox }) {
  const photoLine = inbox
    ? `\n${photos} photo(s) of the original came with it. They're already in this checkout (branch ${inbox.branch}): ${inbox.paths.join(', ')}. Read them, save them to images/recipes/ with names that match the recipe, and attach them under "In Her Words." Commit to main without the inbox/ folder, push, then delete the ${inbox.branch} branch.\n`
    : photos ? `\n${photos} photo(s) of the original came with it. I'll add them here so you can read them and save them under "In Her Words."\n` : '';
  const prompt = `Add this recipe to Loretta's Kitchen (cookbook.ericwendt.com, repo etwendt/cookbook). Create content/recipes/<slug>.json in the same format as the other recipes, keep her wording as written, pick the right category, then push to main so it deploys.

Submitted through the site's Share a recipe form:
Recipe: ${recipe}
From: ${name}${addr ? ` <${addr}>` : ''}
${text ? `\nRecipe as they sent it:\n${text.slice(0, 4000)}\n` : ''}${notes ? `\nTheir note:\n${notes.slice(0, 1000)}\n` : ''}${photoLine}
If anything is unclear (amounts, steps, what belongs with what), ask me before guessing.${addr ? `

Once it's live (check with the Netlify connector that the production deploy finished), email ${name} at ${addr} from my Gmail. Subject: "Your ${recipe} is in Loretta's Kitchen". A short, warm note in my voice: it's up, thanks for sending it, and the link to the recipe page. Sign it Eric. No em dashes.` : ''}`;
  const u = new URL('https://claude.ai/code/new');
  u.searchParams.set('repo', 'etwendt/cookbook');
  u.searchParams.set('branch', inbox ? inbox.branch : 'main');
  u.searchParams.set('q', prompt);
  return esc(u.toString());
}

function gingham() {
  // Email-safe gingham: a row of alternating cells.
  const cells = Array.from({ length: 40 }, (_, i) => `<td width="13" height="10" style="background:${i % 2 ? '#ffffff' : '#c97b70'};font-size:0;line-height:0">&nbsp;</td>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed"><tr>${cells}</tr></table>`;
}

// Commits the photos to a new submissions/<id> branch off main. Returns { branch, paths } or null.
async function stashPhotos({ recipe, attachments }) {
  const token = process.env.GITHUB_TOKEN;
  if (!token || !attachments.length) return null;
  const gh = async (path, body) => {
    const r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'lorettas-kitchen', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!r.ok) throw new Error(`GitHub ${path} ${r.status}: ${await r.text()}`);
    return r.json();
  };
  try {
    const slug = recipe.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'recipe';
    const id = `${slug}-${Date.now()}`;
    const branch = `submissions/${id}`;
    const head = await gh('git/ref/heads/main');
    const base = await gh(`git/commits/${head.object.sha}`);
    const paths = [];
    const tree = [];
    for (const [i, a] of attachments.entries()) {
      const ext = (a.filename.match(/\.(jpe?g|png|webp|heic|gif)$/i)?.[1] || 'jpg').toLowerCase();
      const path = `inbox/${id}/photo${i + 1}.${ext}`;
      const blob = await gh('git/blobs', { content: a.content, encoding: 'base64' });
      tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
      paths.push(path);
    }
    const t = await gh('git/trees', { base_tree: base.tree.sha, tree });
    const c = await gh('git/commits', { message: `Inbox: photos for ${recipe}`, tree: t.sha, parents: [head.object.sha] });
    await gh('git/refs', { ref: `refs/heads/${branch}`, sha: c.sha });
    return { branch, paths };
  } catch (e) {
    console.error('Could not stash photos on GitHub', e);
    return null;
  }
}

function email({ name, email: addr, recipe, text, notes, photos, inbox }) {
  const label = (t) => `<div style="font:700 12px/1.3 ${SLAB};letter-spacing:2px;text-transform:uppercase;color:${MUTE};margin:0 0 6px">${t}</div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Rye&family=Zilla+Slab:wght@700&family=Lora:wght@400;600&family=Caveat:wght@500&display=swap" rel="stylesheet">
<meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:${CREAM}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
  <tr><td style="border-radius:10px 10px 0 0;overflow:hidden">${gingham()}</td></tr>
  <tr><td style="background:${WOOD};padding:16px 22px">
    <div style="font:400 24px/1.1 ${DISPLAY};color:#fbe9c4">Loretta&rsquo;s Kitchen</div>
    <div style="font:700 12px/1.4 ${SLAB};letter-spacing:2px;text-transform:uppercase;color:#e7c98f;margin-top:4px">A recipe came in for the box</div>
  </td></tr>
  <tr><td style="background:${CARD};border-top:6px solid ${RED2};padding:24px 22px 8px">
    <div style="font:400 34px/1.1 ${DISPLAY};color:${BROWN}">${esc(recipe)}</div>
    <div style="font:500 24px/1.2 ${HAND};color:${BLUE};margin-top:8px">Sent by ${esc(name)}</div>
    ${addr ? `<div style="font:400 14px/1.4 ${BODY};color:${MUTE};margin-top:4px"><a href="mailto:${esc(addr)}" style="color:${RED}">${esc(addr)}</a></div>` : ''}
  </td></tr>
  ${text ? `<tr><td style="background:${CARD};padding:16px 22px 4px">
    ${label('The recipe')}
    <div style="background:#ffffff;border:1px solid #eadfca;border-left:3px solid rgba(192,57,43,.55);border-radius:4px;padding:12px 16px;font:400 17px/1.6 ${BODY};color:#2e2015;white-space:pre-wrap">${esc(text)}</div>
  </td></tr>` : ''}
  ${notes ? `<tr><td style="background:${CARD};padding:16px 22px 4px">
    ${label('Their note')}
    <div style="background:#fff6dc;border-left:5px solid #d9a441;padding:12px 16px;font:500 22px/1.3 ${HAND};color:#43301d;white-space:pre-wrap">${esc(notes)}</div>
  </td></tr>` : ''}
  ${photos ? `<tr><td style="background:${CARD};padding:16px 22px 4px">
    ${label('Photos')}
    <div style="font:400 16px/1.5 ${BODY};color:#2e2015">${photos} photo${photos > 1 ? 's' : ''} of the original attached to this email</div>
  </td></tr>` : ''}
  <tr><td style="background:${CARD};padding:22px 22px 26px">
    <a href="${claudeLink({ name, email: addr, recipe, text, notes, photos, inbox })}" style="display:inline-block;background:${RED};color:#fff8e8;font:700 16px/1 ${SLAB};letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:15px 22px;border:2px solid ${BROWN};border-radius:6px;box-shadow:0 4px 0 ${BROWN};margin:0 8px 12px 0">Send to Claude</a>
    <a href="https://cookbook.ericwendt.com/" style="display:inline-block;background:${CARD};color:${BROWN};font:700 16px/1 ${SLAB};letter-spacing:1px;text-transform:uppercase;text-decoration:none;padding:13px 18px;border:2px solid ${BROWN};border-radius:6px;margin:0 0 12px">Open the cookbook</a>
    ${photos && !inbox ? `<div style="font:400 13px/1.5 ${BODY};color:${MUTE};margin-top:4px">Photos don&rsquo;t carry over to Claude. Drop them into the chat after it opens.</div>` : ''}
  </td></tr>
  <tr><td style="border-radius:0 0 10px 10px;overflow:hidden">${gingham()}</td></tr>
  <tr><td style="padding:14px 4px 0;font:400 13px/1.5 ${BODY};color:${MUTE}">Sent from the Share a recipe form on cookbook.ericwendt.com. Nothing posts until you add it.</td></tr>
</table>
</td></tr></table></body></html>`;
}

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  let fd;
  try { fd = await req.formData(); } catch { return new Response('Bad form', { status: 400 }); }

  // Honeypot: real people never fill this in. Pretend it worked.
  if (fd.get('company')) return new Response('ok');

  const name = String(fd.get('name') || '').trim().slice(0, 200);
  const addr = String(fd.get('email') || '').trim().slice(0, 200);
  const recipe = String(fd.get('recipe') || '').trim().slice(0, 200);
  const text = String(fd.get('recipeText') || '').trim().slice(0, 15000);
  const notes = String(fd.get('notes') || '').trim().slice(0, 5000);

  const attachments = [];
  for (const n of ['photo1', 'photo2', 'photo3']) {
    const f = fd.get(n);
    if (f && typeof f === 'object' && f.size && f.size <= MAX_PHOTO) {
      attachments.push({ filename: f.name || `${n}.jpg`, content: Buffer.from(await f.arrayBuffer()).toString('base64') });
    }
  }
  if (!name || !recipe || (!text && !attachments.length)) return new Response('Missing fields', { status: 400 });

  const key = process.env.RESEND_API_KEY;
  if (!key || !TO) {
    console.error('RESEND_API_KEY or NOTIFY_TO is not set');
    return new Response('Email not configured', { status: 500 });
  }

  const subject = `New recipe: ${recipe} (from ${name})`;
  const plain = `Recipe: ${recipe}\nFrom: ${name}${addr ? ` <${addr}>` : ''}\n\n${text || '(no text, see photos)'}\n\n${notes ? `Note: ${notes}\n\n` : ''}Photos attached: ${attachments.length}`;
  const inbox = await stashPhotos({ recipe, attachments });
  const html = email({ name, email: addr, recipe, text, notes, photos: attachments.length, inbox });

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [TO], subject, text: plain, html, attachments, ...(addr ? { reply_to: addr } : {}) }),
  });

  if (!r.ok) {
    console.error('Resend error', r.status, await r.text());
    return new Response('Email failed', { status: 502 });
  }
  return new Response('ok');
};

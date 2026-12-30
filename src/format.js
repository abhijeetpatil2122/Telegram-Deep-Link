// Simple, smart posts like @DeepLink:
//   <b>Auction</b>
//
//   tg:stargift_auction
//   tg://stargift_auction
//   t.me/auction/
//
//   <blockquote expandable>slug</blockquote>          (params, one per row)
//
//   <blockquote expandable>ready-to-use links</blockquote>
const MAX_LEN = 3900;

export function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
const unique = values => [...new Set((values || []).filter(Boolean))];
const titleOf = family => family.title.replace(/\s+links?$/i, '').trim();

function chunkItems(items, limit = MAX_LEN) {
  const chunks = [];
  let current = [], length = 0;
  for (const item of items) {
    const len = item.line.length + 2;
    if (current.length && length + len > limit) { chunks.push(current); current = []; length = 0; }
    current.push(item); length += len;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

// Derive the simple display lines from a set of templates.
function displayLines(title, templates, options = []) {
  const lines = [];
  let hosts = unique(templates.map(t => t.match(/^tg:\/\/([A-Za-z0-9_]+)/)?.[1]));
  // Prefer the real host over resolve/settings aliases (passport, oauth, stars...).
  if (hosts.length > 1 && /^(telegram passport|oauth|my stars|my grams|ton connect)$/i.test(title)) {
    hosts = hosts.filter(h => h !== 'resolve' && h !== 'settings');
  }
  for (const host of hosts) lines.push(`tg:${host}`, `tg://${host}`);
  if (!hosts.length && templates.some(t => t.startsWith('tonsite://'))) lines.push('tonsite://');

  // Literal t.me prefixes only: t.me/auction/, t.me/addstyle/, t.me/share/url/
  const prefixes = [];
  for (const t of templates) {
    const m = t.match(/^(?:https?:\/\/)?t\.me\/([^/?<]+)(?:\/([^/?<]+))?/);
    if (!m) continue;
    let prefix = m[1];
    if ((prefix === 'share' || prefix === 'msg') && m[2]) prefix += '/' + m[2];
    if (prefix !== 'oauth' || !hosts.includes('oauth')) prefixes.push(`t.me/${prefix}/`);
    else prefixes.push('t.me/oauth/');
  }
  lines.push(...unique(prefixes).filter(p =>
    (p !== 't.me/+/' || /^chat invite$/i.test(title)) &&
    !(p === 't.me/share/' && prefixes.includes('t.me/share/url/'))));

  // Params: query keys + path placeholders, like @DeepLink lists them.
  const params = [];
  for (const t of templates) {
    const query = t.split('?')[1] || '';
    for (const pair of query.split('&')) {
      const key = pair.split('=')[0].trim();
      if (key && key !== 'domain' && key !== 'phone') params.push(key);
      if (key === 'domain' || key === 'phone') {
        const placeholder = pair.match(/<([^>]+)>/)?.[1];
        if (placeholder) params.push(placeholder);
      }
      for (const ph of pair.matchAll(/<([^>]+)>/g)) {
        if (!['username','bot_username'].includes(ph[1]) || key === 'domain') params.push(ph[1]);
      }
    }
    const path = t.split('?')[0];
    for (const placeholder of path.matchAll(/<([^>]+)>/g)) params.push(placeholder[1]);
    // Literal sub-paths of tg hosts: tg://new/channel, tg://chats/edit, tg://post/photo
    const sub = t.match(/^tg:\/\/[A-Za-z0-9_]+\/([A-Za-z0-9_-]+)$/)?.[1];
    if (sub && !/^(settings|contacts)$/.test(hosts[0] || '')) params.push(sub);
  }
  const aliases = { draft_text:'text', free_token:'free', invite:'hash', set:'slug', lang:'slug',
    parameter:'start', start_parameter:'startapp', permissions:'admin', media_timestamp:'t',
    base64encodedtoken:'token', star_count:'balance', receiver:'to', manager:'manager_bot_username',
    username:'manager_bot_username' };
  const deduped = unique(params).filter(p =>
    !(p.endsWith('_id') && params.includes(p.slice(0, -3))) &&
    !(aliases[p] && params.includes(aliases[p])) &&
    !(p === 'name' && params.includes('slug') && /^theme$/i.test(title)) &&
    !(p === 'username' && params.includes('bot_username')) &&
    !(/^(my stars|my grams)$/i.test(title) && ['stars','ton'].includes(p)) &&
    p !== 'query#hash');
  // Plain options (admin permissions, wallpaper modes, story types...).
  const plain = unique(options).filter(o => !lines.some(l => l.endsWith('/' + o)));
  return { lines: unique(lines), params: [...deduped, ...plain], ready: unique(templates) };
}

export function buildPosts(families) {
  const posts = [];
  const seenTemplates = new Set();

  for (const family of families) {
    const title = titleOf(family);

    if (/^settings$/i.test(title)) {
      const paths = unique(family.options).sort();
      const groups = new Map();
      for (const path of paths) {
        const top = path.split('/')[0];
        if (!groups.has(top)) groups.set(top, []);
        groups.get(top).push(path);
      }
      posts.push({
        key: 'settings', title: 'Settings', kind: 'settings-main',
        items: [
          { key: 'tg://settings', line: 'tg://settings' },
          ...[...groups.keys()].sort().map(top => ({ key: 'settings-group:' + top, line: top }))
        ]
      });
      const small = [];
      for (const [top, groupPaths] of [...groups.entries()].sort()) {
        const items = groupPaths.map(path => ({ key: 'tg://settings/' + path, line: path }));
        if (items.length > 8) {
          for (const [i, part] of chunkItems(items, 1600).entries()) {
            posts.push({ key: `settings:${top}:${i}`, title: `Settings — ${top}`, kind: 'settings-section', top, items: part });
          }
        } else small.push(...items.map(item => ({ ...item, line: 'tg://settings/' + item.line })));
      }
      for (const [i, part] of chunkItems(small, 1600).entries()) {
        posts.push({ key: `settings:more:${i}`, title: 'Settings — more', kind: 'lines', items: part });
      }
      continue;
    }

    const templates = unique(family.templates).filter(t => {
      const key = t.toLowerCase();
      if (seenTemplates.has(key)) return false;
      seenTemplates.add(key);
      return true;
    });
    if (!templates.length) continue;

    const items = templates.map(t => ({ key: t, line: t }));
    for (const ready of unique(family.ready)) {
      if (!templates.includes(ready)) items.push({ key: ready, line: ready });
    }
    posts.push({
      key: family.key, title, kind: 'family',
      options: /^(contacts|post story)$/i.test(title) ? [] : unique(family.options),
      readyOptions: /^(contacts|post story)$/i.test(title) ? unique(family.options) : [],
      items
    });
  }
  return posts;
}

export function renderPost(post, items = post.items) {
  let lines, params = [], ready = [];
  if (post.kind === 'settings-main') {
    lines = ['tg:settings', 'tg://settings'];
    params = items.filter(i => i.key !== 'tg://settings').map(i => i.line);
    ready = params.map(top => 'tg://settings/' + top);
  } else if (post.kind === 'settings-section') {
    params = items.map(i => i.line.replace(new RegExp('^' + post.top + '/?'), '')).filter(Boolean);
    lines = [`tg://settings/${post.top}/`];
    ready = items.map(i => 'tg://settings/' + i.line);
  } else if (post.kind === 'source') {
    lines = [`tg:${post.host}`, `tg://${post.host}`];
    params = post.params || [];
    ready = [`tg://${post.host}`];
    if (params.length) ready.push(`tg://${post.host}?` + params.map(p => `${p}=<${p}>`).join('&'));
  } else if (post.kind === 'lines') {
    lines = ['tg:settings', 'tg://settings'];
    params = items.map(i => i.line.replace('tg://settings/', ''));
    ready = items.map(i => i.line);
  } else {
    const templates = items.map(i => i.key);
    ({ lines, params, ready } = displayLines(post.title, templates, post.options));
    if (post.readyOptions?.length && items.length === post.items.length) {
      params = [...params, ...post.readyOptions];
    }
  }
  const parts = [`<b>${escapeHtml(post.title)}</b>`];
  if (lines.length) parts.push(lines.map(escapeHtml).join('\n'));
  if (params.length) parts.push(`<blockquote expandable>${escapeHtml(params.join('\n'))}</blockquote>`);
  if (ready.length) parts.push(`<blockquote expandable>${escapeHtml(ready.join('\n'))}</blockquote>`);
  parts.push('@TDeepLink');
  return parts.join('\n\n');
}

// Representative sample for private verification — not the full backlog.
export function pickSample(posts) {
  const wanted = ['Referral', 'Auction', 'Wallpaper', 'Emoji', 'Settings',
    'Settings — privacy', 'Contacts', 'Stars topup', 'Chat invite', 'TON Sites'];
  const picked = wanted.map(t => posts.find(p => p.title === t)).filter(Boolean);
  const rest = posts.filter(p => !picked.includes(p));
  for (let i = 0; i < 2 && rest.length; i++) {
    picked.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
  }
  return picked;
}

export const INTRO = [
  '<b>Telegram deep links</b>',
  'Every documented tg:// and t.me link format, in one place.\nNew links are posted automatically as Telegram adds them.',
  'Source: corefork.telegram.org/api/links',
  '@TDeepLink'
].join('\n\n');

// Clean, simple posts in the spirit of @DeepLink:
//   <b>AI compose tone</b>
//   tg:addstyle
//   tg://addstyle?slug=<slug>
//   t.me/addstyle/<slug>
//   slug
const MAX_LEN = 3900;

export function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
const unique = values => [...new Set((values || []).filter(Boolean))];
const titleOf = family => family.title.replace(/\s+links?$/i, '').trim();
const hostOf = template => template.match(/^tg:\/\/([A-Za-z0-9_]+)/)?.[1] || null;

function chunkLines(lines, limit = MAX_LEN) {
  const chunks = [];
  let current = [];
  let length = 0;
  for (const line of lines) {
    if (current.length && length + line.length + 1 > limit) {
      chunks.push(current); current = []; length = 0;
    }
    current.push(line); length += line.length + 1;
  }
  if (current.length) chunks.push(current);
  return chunks;
}

// A post = { key, title, items: [{ key, line }], params: [names] }
// items are the unit of new-link detection; a watcher post renders only new items.
export function buildPosts(families) {
  const posts = [];
  const seenTemplates = new Set();

  for (const family of families) {
    const title = titleOf(family);
    const params = unique((family.parameters || []).map(p => p.name));

    if (/^settings$/i.test(title)) {
      const paths = unique(family.options).sort();
      const groups = new Map();
      for (const path of paths) {
        const top = path.split('/')[0];
        if (!groups.has(top)) groups.set(top, []);
        groups.get(top).push(path);
      }
      posts.push({
        key: 'settings', title: 'Settings', params: ['path'],
        items: [
          { key: 'tg:settings', line: 'tg:settings' },
          { key: 'tg://settings', line: 'tg://settings' },
          { key: 'tg://settings/<path>', line: 'tg://settings/<path>' },
          ...[...groups.keys()].sort().map(top => ({ key: 'settings-group:' + top, line: top }))
        ]
      });
      const small = [];
      for (const [top, groupPaths] of [...groups.entries()].sort()) {
        const items = groupPaths.map(path => ({ key: 'tg://settings/' + path, line: 'tg://settings/' + path }));
        if (items.length > 8) {
          for (const [i, part] of chunkLines(items.map(x => x.line)).entries()) {
            const partItems = items.filter(x => part.includes(x.line));
            posts.push({ key: `settings:${top}:${i}`, title: `Settings — ${top}`, params: [], items: partItems });
          }
        } else small.push(...items);
      }
      for (const [i, part] of chunkLines(small.map(x => x.line)).entries()) {
        posts.push({
          key: `settings:more:${i}`, title: 'Settings — more', params: [],
          items: small.filter(x => part.includes(x.line))
        });
      }
      continue;
    }

    let templates = unique(family.templates).filter(t => {
      const key = t.toLowerCase();
      if (seenTemplates.has(key)) return false;
      seenTemplates.add(key);
      return true;
    });
    if (!templates.length) continue;

    const items = [];
    const hosts = unique(templates.map(hostOf));
    // Bare host lines first, like @DeepLink (tg:stars / tg://stars) — clickable to try.
    if (hosts.length === 1 && hosts[0] !== 'resolve') {
      for (const bare of [`tg:${hosts[0]}`, `tg://${hosts[0]}`]) {
        if (!templates.includes(bare)) items.push({ key: bare, line: bare });
      }
    }
    for (const template of templates) items.push({ key: template, line: template });

    // Ready-to-use option links (contacts sections, story types, ...).
    for (const ready of unique(family.ready)) {
      if (!templates.includes(ready) && !items.some(x => x.key === ready)) {
        items.push({ key: ready, line: ready });
      }
    }
    // Plain option values (admin permissions, wallpaper modes) as one comma line.
    const plainOptions = unique(family.options).filter(o => !items.some(x => x.line.endsWith('/' + o)));
    if (plainOptions.length && !/^(contacts|post story)$/i.test(title)) {
      items.push({ key: 'options:' + family.key, line: plainOptions.join(', ') });
    }

    for (const [i, part] of chunkLines(items.map(x => x.line)).entries()) {
      posts.push({
        key: family.key + ':' + i, title, params: i === 0 ? params : [],
        items: items.filter(x => part.includes(x.line))
      });
    }
  }
  return posts;
}

export function renderPost(post, items = post.items) {
  const lines = [`<b>${escapeHtml(post.title)}</b>`, ...items.map(x => escapeHtml(x.line))];
  if (post.params.length) lines.push(escapeHtml(post.params.join(', ')));
  return lines.join('\n');
}

export const INTRO = [
  '<b>Telegram deep links</b>',
  'Every documented tg:// and t.me link format, in one place.',
  'New links are posted automatically as Telegram adds them.',
  'Source: corefork.telegram.org/api/links'
].join('\n');

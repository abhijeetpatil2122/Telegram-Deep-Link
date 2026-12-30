// Source-code deeplinks: tg: hosts handled by Telegram Android's
// LaunchActivity but not (yet) documented on the links site.
// Example: tg://gifts opens the resale gift market.
const BASE = 'https://github.com/TelegramMessenger/Telegram-Android/raw/refs/heads/master/TMessagesProj/src/main/java/org/telegram/ui/';
const LAUNCH = BASE + 'LaunchActivity.java';
// Handlers whose params are parsed in a fragment, not in LaunchActivity.
const PARAM_FILES = {
  gifts: BASE + 'Gifts/ResaleGiftsFragment.java'
};
// Aliases of documented links — not separate posts.
const ALIASES = new Set(['secureid', 'share', 'msg']);
const TITLES = {
  gifts: 'Gift market',
  send_gift: 'Send gift',
  webproxy: 'Web proxy',
  search: 'Search',
  calllog: 'Call log',
  scanqr: 'Scan QR',
  addcontact: 'Add contact',
  openmessage: 'Open message'
};

async function fetchText(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Source fetch failed (${response.status}): ${url}`);
  const body = await response.text();
  if (body.length < 1000) throw new Error('Source response unexpectedly short: ' + url);
  return body;
}

const unique = values => [...new Set(values.filter(Boolean))];
const paramsIn = text => unique([...text.matchAll(/getQueryParameter\("([A-Za-z0-9_]+)"\)/g)].map(m => m[1]));
const titleOf = host => TITLES[host] ||
  host.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

// documentedHosts: Set of tg:// hosts already covered by the docs catalog.
// Returns posts in the same shape buildPosts produces (kind: 'source').
export async function sourcePosts(documentedHosts) {
  const java = await fetchText(LAUNCH);
  const handlers = [...java.matchAll(/url\.startsWith\("tg:([a-z][a-z0-9_]*)"\)/g)];
  if (handlers.length < 20) throw new Error('LaunchActivity parse found too few tg: handlers.');
  const byHost = new Map();
  handlers.forEach((match, i) => {
    const host = match[1];
    if (documentedHosts.has(host) || ALIASES.has(host) || byHost.has(host)) return;
    const end = handlers[i + 1]?.index ?? match.index + 6000;
    byHost.set(host, paramsIn(java.slice(match.index, Math.min(end, match.index + 6000))));
  });
  for (const [host, url] of Object.entries(PARAM_FILES)) {
    if (!byHost.has(host)) continue;
    try {
      const fragment = await fetchText(url);
      byHost.set(host, unique([...byHost.get(host), ...paramsIn(fragment)]));
    } catch (error) {
      console.log(`Param file for ${host} skipped: ${error.message}`);
    }
  }
  return [...byHost.entries()].sort().map(([host, params]) => ({
    key: 'source:' + host,
    title: titleOf(host),
    kind: 'source',
    host,
    params,
    items: [{ key: 'source:tg://' + host, line: 'tg://' + host }]
  }));
}

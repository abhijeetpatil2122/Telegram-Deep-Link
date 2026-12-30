import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { crawl } from './crawl.js';
import { buildPosts, renderPost, pickSample, INTRO } from './format.js';
import { sendMessage } from './publish.js';
import { notifyAdmin } from './bot.js';
import { sourcePosts } from './source.js';

const exec = promisify(execFile);
const DATA = new URL('../data/', import.meta.url);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function readJson(name, fallback) {
  try { return JSON.parse(await readFile(new URL(name, DATA), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}
async function saveState(state) {
  await mkdir(DATA, { recursive: true });
  await writeFile(new URL('state.json', DATA), JSON.stringify(state, null, 2) + '\n', 'utf8');
}

// Commit state mid-run so a long backlog drop resumes instead of repeating.
async function commitState() {
  if (!process.env.GITHUB_ACTIONS) return;
  try {
    await exec('git', ['config', 'user.name', 'github-actions[bot]']);
    await exec('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
    await exec('git', ['add', 'data/state.json', 'data/catalog.json', 'data/summary.json']);
    const { stdout } = await exec('git', ['status', '--porcelain', 'data/']);
    if (!stdout.trim()) return;
    await exec('git', ['commit', '-m', 'chore: update deep-link watcher state']);
    await exec('git', ['push', 'origin', 'HEAD:main']);
  } catch (error) {
    console.log('Mid-run state commit skipped: ' + error.message.split('\n')[0]);
  }
}

async function main() {
  const config = await readJson('config.json', { phase: 'private', channel: '@TDeepLink' });
  const phase = config.phase === 'channel' ? 'channel' : 'private';
  const chatId = phase === 'channel' ? config.channel : process.env.TELEGRAM_CHAT_ID;
  if (!chatId) throw new Error('No destination: set TELEGRAM_CHAT_ID or config.channel.');

  const result = await crawl();
  const posts = buildPosts(result.families || []);
  // Undocumented tg: hosts from Telegram Android source (e.g. tg://gifts).
  let extras = [];
  try {
    const documented = new Set();
    for (const family of result.families || []) {
      for (const t of family.templates || []) {
        const host = t.match(/^tg:\/\/([A-Za-z0-9_]+)/)?.[1];
        if (host) documented.add(host);
      }
    }
    extras = await sourcePosts(documented);
    posts.push(...extras);
    console.log(`Source-code extras: ${extras.map(p => p.host).join(', ') || 'none'}`);
  } catch (error) {
    console.log('Source-code check skipped: ' + error.message);
  }
  const allKeys = posts.flatMap(post => post.items.map(item => item.key));

  let state = await readJson('state.json', null);
  if (!state || state.version !== 2) {
    state = { version: 2, posted: { private: {}, channel: {} }, baseline: {}, checkedAt: null };
  }
  state.posted[phase] ||= {};
  const posted = state.posted[phase];
  const firstRun = !state.baseline[phase];
  if (firstRun) state.baseline[phase] = allKeys;
  const baseline = new Set(state.baseline[phase]);

  // Param-change detection for source links: a known host whose handler
  // gains/loses params counts as new and re-posts with the full param list.
  state.sourceParams ||= {};
  for (const extra of extras) {
    const key = extra.items[0].key;
    const sig = [...extra.params].sort().join(',');
    if (!(key in posted)) continue;
    if (state.sourceParams[extra.host] === undefined) {
      state.sourceParams[extra.host] = sig; // first record, no re-post
    } else if (state.sourceParams[extra.host] !== sig) {
      console.log(`Source params changed: ${extra.host} [${state.sourceParams[extra.host]}] -> [${sig}]`);
      delete posted[key];
      baseline.delete(key);
    }
  }

  let sent = 0;
  const newPosts = [];
  const deliver = async (text, keys, silent) => {
    const message = await sendMessage({ chatId, text, silent });
    for (const key of keys) posted[key] = message.message_id;
    sent++;
    await saveState(state);
    if (sent % 15 === 0) await commitState();
    await sleep(2500);
  };

  if (config.sample && phase === 'private') {
    if (state.sampleDone) {
      console.log('Sample already sent; waiting for verification.');
      await notifyAdmin(`🔍 Watcher run: checked ${result.total} formats, no changes posted (sample waiting for verification).`);
      return;
    }
    for (const post of pickSample(posts)) {
      await deliver(renderPost(post), post.items.map(item => item.key), true);
      console.log(`Sample posted: ${post.title}`);
    }
    state.sampleDone = true;
    await saveState(state);
    await commitState();
    console.log('Sample done. Full backlog held until verification.');
    await notifyAdmin(`🧪 Sample sent: ${sent} sections to private chat for verification. Full backlog held.`);
    return;
  }

  if (!posted.__intro__) {
    await deliver(INTRO, ['__intro__'], true);
    console.log(`Intro posted to ${phase}.`);
  }

  for (const post of posts) {
    const pending = post.items.filter(item => !(item.key in posted));
    if (!pending.length) continue;
    const isNew = pending.some(item => !baseline.has(item.key));
    if (isNew) newPosts.push(post.title);
    // Backlog drops silently; genuinely new links notify.
    await deliver(renderPost(post, pending), pending.map(item => item.key), !isNew);
    if (post.kind === 'source') state.sourceParams[post.host] = [...post.params].sort().join(',');
    console.log(`Posted (${phase}${isNew ? ', new' : ''}): ${post.title} — ${pending.length} link(s).`);
  }

  // Everything current is now baseline; future additions count as new.
  state.baseline[phase] = allKeys;
  state.checkedAt = new Date().toISOString();
  state.source = result.sources;
  await saveState(state);
  console.log(`Done. Phase=${phase}, posts sent this run=${sent}, total formats=${result.total}, posts in catalogue=${posts.length}.`);
  await notifyAdmin(sent
    ? `✅ Watcher run (${phase}): posted ${sent} post(s)${newPosts.length ? ' — new: ' + newPosts.join(', ') : ''}. Total formats: ${result.total}.`
    : `🔍 Watcher run (${phase}): checked ${result.total} formats, nothing new.`);
}

main().catch(async error => {
  console.error(error.stack || error);
  await notifyAdmin('⚠️ Watcher run failed: ' + String(error.message || error).slice(0, 300));
  console.log('::error::Watcher failed: ' + String(error.message || error).replace(/\n/g, ' '));
  process.exitCode = 1;
});

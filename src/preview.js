import { crawl } from './crawl.js';
import { buildPosts, renderPost, INTRO } from './format.js';
import { sourcePosts } from './source.js';

const result = await crawl();
const posts = buildPosts(result.families || []);
const documented = new Set();
for (const family of result.families || []) {
  for (const t of family.templates || []) {
    const host = t.match(/^tg:\/\/([A-Za-z0-9_]+)/)?.[1];
    if (host) documented.add(host);
  }
}
posts.push(...await sourcePosts(documented));
console.log(INTRO.replace(/<[^>]+>/g, '') + '\n---');
let max = 0;
for (const post of posts) {
  const text = renderPost(post).replace(/<\/?b>/g, '').replace(/<blockquote expandable>/g, '▸ ').replace(/<\/blockquote>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  max = Math.max(max, text.length);
  console.log(text + '\n---');
}
console.log(`POSTS: ${posts.length + 1} (incl. intro), longest: ${max} chars`);

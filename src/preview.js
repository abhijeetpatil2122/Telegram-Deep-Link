import { readFile } from 'node:fs/promises';
import { buildPosts, renderPost, INTRO } from './format.js';

const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
const posts = buildPosts(catalog.families || []);
console.log(INTRO.replace(/<[^>]+>/g, '') + '\n---');
let max = 0;
for (const post of posts) {
  const text = renderPost(post).replace(/<\/?b>/g, '').replace(/<blockquote expandable>/g, '▸ ').replace(/<\/blockquote>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  max = Math.max(max, text.length);
  console.log(text + '\n---');
}
console.log(`POSTS: ${posts.length + 1} (incl. intro), longest: ${max} chars`);

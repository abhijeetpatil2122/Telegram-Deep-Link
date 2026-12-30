// Bot side: /db command (admin only) + run notifications to admin private chat.
// Runs inside the GitHub Actions watcher: each run polls getUpdates once,
// so a command is answered on the next run (cron every 15 min, or trigger).
import { sendMessage } from './publish.js';
import { escapeHtml } from './format.js';

const API = 'https://api.telegram.org';

async function getUpdates(offset) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return [];
  const url = `${API}/bot${token}/getUpdates?timeout=0&limit=100` +
    (offset ? `&offset=${offset}` : '');
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  const data = await response.json().catch(() => ({}));
  if (!data.ok) {
    console.log('getUpdates failed: ' + (data.description || response.status));
    return [];
  }
  return data.result || [];
}

export async function handleCommands({ state, adminChatId, stats, save }) {
  if (!adminChatId) return 0;
  const updates = await getUpdates(state.updateOffset || 0);
  let answered = 0;
  for (const update of updates) {
    state.updateOffset = update.update_id + 1;
    const message = update.message;
    if (!message?.text) continue;
    if (String(message.chat.id) !== String(adminChatId)) continue;
    const command = message.text.trim().split(/\s+/)[0].split('@')[0].toLowerCase();
    if (command === '/db' || command === '/start' || command === '/help') {
      await sendMessage({ chatId: adminChatId, text: stats() });
      answered++;
      console.log(`Answered ${command}.`);
    }
  }
  if (updates.length) await save();
  return answered;
}

export async function notifyAdmin(text) {
  const adminChatId = process.env.TELEGRAM_CHAT_ID;
  if (!adminChatId || !process.env.TELEGRAM_BOT_TOKEN) return;
  try {
    await sendMessage({ chatId: adminChatId, text });
  } catch (error) {
    console.log('Admin notification failed: ' + error.message);
  }
}

export { escapeHtml };

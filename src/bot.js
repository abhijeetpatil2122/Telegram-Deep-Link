// Run notifications to the admin's private chat after every watcher run.
import { sendMessage } from './publish.js';

export async function notifyAdmin(text) {
  const adminChatId = process.env.TELEGRAM_CHAT_ID;
  if (!adminChatId || !process.env.TELEGRAM_BOT_TOKEN) return;
  try {
    await sendMessage({ chatId: adminChatId, text });
  } catch (error) {
    console.log('Admin notification failed: ' + error.message);
  }
}

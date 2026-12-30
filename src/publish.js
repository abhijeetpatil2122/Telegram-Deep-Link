const API = 'https://api.telegram.org';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function sendMessage({ chatId, text, silent = false }) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set.');
  for (let attempt = 1; attempt <= 5; attempt++) {
    const response = await fetch(`${API}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_notification: silent,
        link_preview_options: { is_disabled: true }
      }),
      signal: AbortSignal.timeout(30000)
    });
    const data = await response.json().catch(() => ({}));
    if (data.ok) return data.result;
    const retryAfter = data.parameters?.retry_after;
    if (response.status === 429 && retryAfter && attempt < 5) {
      console.log(`Rate limited, waiting ${retryAfter}s...`);
      await sleep((retryAfter + 1) * 1000);
      continue;
    }
    throw new Error(`Telegram sendMessage failed (${response.status}): ${data.description || 'unknown error'}`);
  }
  throw new Error('Telegram sendMessage failed after retries.');
}

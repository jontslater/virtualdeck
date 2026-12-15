/**
 * Send a short test message through a Discord incoming webhook URL.
 */
function isDiscordWebhookUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+/i.test(trimmed);
}

async function sendDiscordWebhookTest(webhookUrl, fetchImpl, options = {}) {
  const fetchFn = fetchImpl || (typeof fetch !== 'undefined' ? fetch : require('node-fetch'));
  const url = String(webhookUrl || '').trim();
  if (!isDiscordWebhookUrl(url)) {
    return { success: false, error: 'Enter a valid Discord webhook URL (https://discord.com/api/webhooks/…).' };
  }

  const username = options.username || 'VirtualDeck';
  const payload = {
    content: options.content || '✅ VirtualDeck test — your Discord webhook is working!',
    username,
  };

  try {
    const response = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      return {
        success: false,
        error: `Discord returned ${response.status}${body ? `: ${body.slice(0, 200)}` : ''}`,
      };
    }

    return { success: true, message: 'Test message sent. Check your Discord channel.' };
  } catch (err) {
    return { success: false, error: err && err.message ? err.message : 'Network error while contacting Discord.' };
  }
}

module.exports = {
  isDiscordWebhookUrl,
  sendDiscordWebhookTest,
};
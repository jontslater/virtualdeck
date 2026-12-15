/**
 * In-app how-to copy for LLM API keys (subscription ≠ API key).
 */

const AI_LLM_API_KEY_GUIDES = Object.freeze({
  openai: {
    title: 'OpenAI API key',
    subscriptionNote:
      'A ChatGPT Plus or Team subscription is not an API key. You need a separate key from OpenAI\'s API platform (usage is billed per token).',
    steps: [
      'Open platform.openai.com and sign in (you can use the same account as ChatGPT).',
      'Go to API keys in the sidebar (or Settings → API keys).',
      'Click Create new secret key, name it (for example "VirtualDeck"), and copy the key once — it will not be shown again.',
      'Paste the key into VirtualDeck below and click Test connection, then Save.',
      'If requests fail with a billing error, add a payment method under Billing on the OpenAI platform.',
    ],
    link: { label: 'Open OpenAI API keys', url: 'https://platform.openai.com/api-keys' },
  },
  anthropic: {
    title: 'Anthropic API key',
    subscriptionNote:
      'A Claude Pro or Max subscription in claude.ai is not an API key. API access uses console.anthropic.com with separate billing.',
    steps: [
      'Open console.anthropic.com and sign in.',
      'Open Settings → API keys (or Keys in the left menu).',
      'Create a key, copy it immediately, and store it somewhere safe.',
      'Paste the key into VirtualDeck, test the connection, then save.',
      'Ensure your Anthropic account has API access enabled and billing set up if required.',
    ],
    link: { label: 'Open Anthropic Console keys', url: 'https://console.anthropic.com/settings/keys' },
  },
  xai: {
    title: 'xAI API key',
    subscriptionNote:
      'A SuperGrok or X Premium subscription is not the same as an xAI API key. API keys are created in the xAI console with developer billing.',
    steps: [
      'Go to console.x.ai and sign in with your xAI developer account.',
      'Open API keys (or Developer settings) and create a new key.',
      'Copy the key (often starts with xai-) and paste it into VirtualDeck.',
      'Click Test connection, then Save. Pick a Grok model that supports vision if you use image setup.',
    ],
    link: { label: 'Open xAI Console', url: 'https://console.x.ai/' },
  },
  together: {
    title: 'Together AI API key',
    subscriptionNote:
      'Together AI is pay-as-you-go via API keys at api.together.ai — there is no separate chat subscription for VirtualDeck.',
    steps: [
      'Sign in at api.together.ai.',
      'Open Settings → API keys and create a key.',
      'Copy the key and paste it into VirtualDeck, then test and save.',
      'For image-based setup, choose a vision-capable model in the model dropdown.',
    ],
    link: { label: 'Together API keys', url: 'https://api.together.ai/settings/api-keys' },
  },
});

function getLlmApiKeyGuide(providerId) {
  const id = String(providerId || 'openai').toLowerCase();
  return AI_LLM_API_KEY_GUIDES[id] || AI_LLM_API_KEY_GUIDES.openai;
}

module.exports = { AI_LLM_API_KEY_GUIDES, getLlmApiKeyGuide };
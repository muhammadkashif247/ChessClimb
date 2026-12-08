// BYOK settings in localStorage. The key lives only in this browser and goes only to the provider.

export type Provider = 'groq' | 'openrouter';

export type AiSettings = { provider: Provider; key: string; model: string };

export const SETTINGS_KEY = 'ccai:settings';

export const PROVIDERS: Record<Provider, { label: string; baseUrl: string; defaultModel: string }> = {
  groq: {
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-20b',
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-oss-20b:free',
  },
};

export function getSettings(): AiSettings | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    if (parsed.provider !== 'groq' && parsed.provider !== 'openrouter') return null;
    if (typeof parsed.key !== 'string' || parsed.key === '') return null;
    const model = typeof parsed.model === 'string' && parsed.model ? parsed.model : PROVIDERS[parsed.provider].defaultModel;
    return { provider: parsed.provider, key: parsed.key, model };
  } catch {
    return null;
  }
}

export function saveSettings(settings: AiSettings): void {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function removeSettings(): void {
  window.localStorage.removeItem(SETTINGS_KEY);
}

// The test override only applies in the web test build (spec 09). Read at call time, not module load.
export function baseUrlFor(provider: Provider): string {
  const override = process.env.NEXT_PUBLIC_AI_BASE_URL_OVERRIDE;
  if (process.env.NEXT_PUBLIC_APP_ENV === 'test' && override) return override;
  return PROVIDERS[provider].baseUrl;
}

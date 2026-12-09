'use client';

import { useEffect, useState } from 'react';
import { AiError, listModels } from '@/lib/ai/client';
import { PROVIDERS, getSettings, removeSettings, saveSettings, type AiSettings, type Provider } from '@/lib/ai/settings';
import { KeyNotice } from './KeyNotice';

function describe(err: unknown, label: string): string {
  if (!(err instanceof AiError)) return 'Something went wrong. Try again.';
  if (err.code === 'http' && (err.status === 401 || err.status === 403)) return 'The provider rejected this key.';
  if (err.code === 'timeout') return `${label} took too long to answer. Try again.`;
  if (err.code === 'http') return `${label} answered with an error (${err.status}).`;
  return `Could not reach ${label}. Check your connection.`;
}

export default function AiSettingsPage() {
  const [provider, setProvider] = useState<Provider>('groq');
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [hasKey, setHasKey] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Tagged with its provider so a late reply for a previous provider is never shown.
  const [models, setModels] = useState<{ provider: Provider; ids: string[] } | null>(null);

  useEffect(() => {
    const saved = getSettings();
    if (!saved) return;
    setProvider(saved.provider);
    setKey(saved.key);
    setModel(saved.model);
    setHasKey(true);
    listModels(saved)
      .then((ids) => {
        setModels({ provider: saved.provider, ids });
        setMessage(`Key works. ${ids.length} models available.`);
      })
      .catch(() => {
        // Listing is optional: the Model text input stays.
      });
  }, []);

  const label = PROVIDERS[provider].label;
  const current = (): AiSettings => ({
    provider,
    key: key.trim(),
    model: model.trim() || PROVIDERS[provider].defaultModel,
  });
  const selectedModel = model.trim() || PROVIDERS[provider].defaultModel;
  const recommended = PROVIDERS[provider].defaultModel;
  const list = models?.provider === provider ? models.ids : null;
  // A saved model, or the recommended default, still shows when the provider does not list it.
  const missing = [selectedModel, recommended].filter((id, i, all) => all.indexOf(id) === i && !list?.includes(id));
  const options = list && [...missing, ...list];

  function save() {
    if (!key.trim()) {
      setMessage('Paste your key first.');
      return;
    }
    saveSettings(current());
    setHasKey(true);
    setMessage('Saved on this device.');
  }

  async function test() {
    if (!key.trim()) {
      setMessage('Paste your key first.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const ids = await listModels(current());
      setModels({ provider, ids });
      setMessage(`Key works. ${ids.length} models available.`);
    } catch (err) {
      setMessage(describe(err, label));
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    removeSettings();
    setKey('');
    setModel('');
    setModels(null);
    setHasKey(false);
    setMessage('Key removed from this device.');
  }

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">AI coach key</h1>
      <p className="text-subtle">
        Bring your own free {label} key to get AI explanations. Without a key you still get the built-in
        explanations.
      </p>

      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label className="flex flex-col gap-1 font-semibold">
          Provider
          <select
            name="provider"
            value={provider}
            onChange={(e) => {
              // A key is only ever sent to the provider it was pasted for: switching provider clears it.
              const next = e.target.value as Provider;
              setProvider(next);
              setKey('');
              setModel(PROVIDERS[next].defaultModel);
              setModels(null);
              setMessage(null);
            }}
            className="min-h-11 rounded-xl border border-line bg-surface px-3 font-normal text-ink"
          >
            {(Object.keys(PROVIDERS) as Provider[]).map((p) => (
              <option key={p} value={p}>
                {PROVIDERS[p].label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 font-semibold">
          API key
          <input
            name="ai-key"
            type="password"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="min-h-11 rounded-xl border border-line bg-surface px-3 font-normal text-ink"
          />
        </label>

        <KeyNotice label={label} />

        <label className="flex flex-col gap-1 font-semibold">
          Model
          {options ? (
            <select
              name="ai-model"
              value={selectedModel}
              onChange={(e) => setModel(e.target.value)}
              className="min-h-11 rounded-xl border border-line bg-surface px-3 font-normal text-ink"
            >
              {options.map((id) => (
                <option key={id} value={id}>
                  {id === recommended ? `${id} (Recommended)` : id}
                </option>
              ))}
            </select>
          ) : (
            <input
              name="ai-model"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={PROVIDERS[provider].defaultModel}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="min-h-11 rounded-xl border border-line bg-surface px-3 font-normal text-ink"
            />
          )}
        </label>

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            Save
          </button>
          <button type="button" className="btn" disabled={busy} onClick={test}>
            {busy ? 'Testing…' : 'Test key'}
          </button>
          {hasKey && (
            <button type="button" className="btn" disabled={busy} onClick={remove}>
              Remove key
            </button>
          )}
        </div>
      </form>

      {message && (
        <p role="status" className="text-ink">
          {message}
        </p>
      )}
    </div>
  );
}

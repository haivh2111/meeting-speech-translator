/**
 * The BYOK build as it ships: no backend, no cloud sign-in, no telemetry, and only OpenAI's and Gemini's realtime
 * services, run with the user's own key. `src/setupTests.ts` puts the rest of the suite in the full configuration it
 * was written for; this file clears that for itself, so what it pins is the build's own defaults.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getApiUrl,
  getBackendUrl,
  isBackendConfigured,
  isByokOnly,
  isCloudAuthEnabled,
  isKizunaAIEnabled,
  requireApiUrl,
} from './environment';
import { ANALYTICS_CONFIG, isAnalyticsEnabled } from '../config/analytics';
import { DEV_ONLY, presentProviders } from '../providers/registry';
import type { PresenceEnv } from '../lib/provider/presence';
import useSettingsStore from '../stores/settingsStore';
import { fetchMobileBeta } from '../lib/prompts/mobileBeta';
import { refreshPrompts } from '../lib/notes/promptSource';
import { fetchNotesPricing } from '../lib/notes/notesPricing';

const GATES = ['VITE_BACKEND_URL', 'VITE_ENABLE_KIZUNA_AI', 'VITE_ENABLE_ALL_PROVIDERS'] as const;
const env = import.meta.env as unknown as Record<string, string | undefined>;
let saved: Record<string, string | undefined> = {};

/** The build's own values: what `.env.example` documents and CI passes when no repository variable is set. */
function byokEnv(overrides: Partial<Record<(typeof GATES)[number], string>> = {}): void {
  Object.assign(env, { VITE_BACKEND_URL: '', VITE_ENABLE_KIZUNA_AI: '', VITE_ENABLE_ALL_PROVIDERS: '', ...overrides });
}

beforeEach(() => {
  saved = Object.fromEntries(GATES.map((k) => [k, env[k]]));
  byokEnv();
});

afterEach(() => {
  Object.assign(env, saved);
});

const DEV_IDS = new Set<string>(DEV_ONLY.map((p) => p.id));
const offered = (platform: PresenceEnv['platform']) =>
  presentProviders({ platform, dev: true, enabled: new Set(), kizuna: isKizunaAIEnabled(), switchOn: () => false })
    .map((p) => p.id)
    .filter((id) => !DEV_IDS.has(id));

describe('the backend', () => {
  it('is none when VITE_BACKEND_URL is empty: no fallback host, no API root', () => {
    expect(getBackendUrl()).toBe('');
    expect(isBackendConfigured()).toBe(false);
    expect(getApiUrl()).toBe('');
  });

  it('throws a readable error, never `Invalid URL`, when a request asks for the API root', () => {
    expect(() => requireApiUrl()).toThrow('No backend is configured (VITE_BACKEND_URL is empty).');
  });

  it('is none for a value that is not an absolute http(s) URL', () => {
    for (const value of ['sokuji.kizuna.ai', '/api', 'ftp://example.com', '   ']) {
      byokEnv({ VITE_BACKEND_URL: value });
      expect(isBackendConfigured()).toBe(false);
      expect(getApiUrl()).toBe('');
    }
  });

  it('is the configured one, without a trailing slash, when set', () => {
    byokEnv({ VITE_BACKEND_URL: 'https://backend.example.com/' });
    expect(isBackendConfigured()).toBe(true);
    expect(getApiUrl()).toBe('https://backend.example.com/api');
  });
});

describe('cloud sign-in (Kizuna AI)', () => {
  it('is off by default, in a development build too', () => {
    expect(import.meta.env.DEV).toBe(true);
    expect(isKizunaAIEnabled()).toBe(false);
    expect(isCloudAuthEnabled()).toBe(false);
  });

  it('stays off with the flag on but no backend', () => {
    byokEnv({ VITE_ENABLE_KIZUNA_AI: 'true' });
    expect(isKizunaAIEnabled()).toBe(false);
  });

  it('never opens the sign-in, sign-up or reset overlay', () => {
    useSettingsStore.setState({ authOverlay: null } as never);
    for (const kind of ['sign-in', 'sign-up', 'forgot-password'] as const) {
      useSettingsStore.getState().setAuthOverlay(kind);
      expect(useSettingsStore.getState().authOverlay).toBeNull();
    }
  });
});

describe('the providers offered', () => {
  it("are only OpenAI's and Gemini's realtime services, on the desktop and in the extension", () => {
    expect(isByokOnly()).toBe(true);
    expect(offered('electron')).toEqual(['gemini', 'openai', 'openai_translate', 'openai_live']);
    expect(offered('extension')).toEqual(['gemini', 'openai', 'openai_translate', 'openai_live']);
  });

  it('are the same three on the web, where OpenAI Live is not offered', () => {
    expect(offered('web')).toEqual(['gemini', 'openai', 'openai_translate']);
  });

  it('are every compiled one when VITE_ENABLE_ALL_PROVIDERS is true', () => {
    byokEnv({ VITE_ENABLE_ALL_PROVIDERS: 'true' });
    expect(isByokOnly()).toBe(false);
    expect(offered('electron')).toEqual(expect.arrayContaining(['soniox', 'local_inference', 'openai_compatible']));
  });
});

describe('telemetry', () => {
  it('is compiled off: no key, no host', () => {
    expect(isAnalyticsEnabled()).toBe(false);
    expect(ANALYTICS_CONFIG.POSTHOG_KEY).toBe('');
    expect(ANALYTICS_CONFIG.POSTHOG_HOST).toBe('');
  });
});

describe('with no backend, nothing is requested', () => {
  it('asks for no mobile beta file', async () => {
    const send = vi.fn();
    await expect(fetchMobileBeta(send)).resolves.toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it('asks for no notes prompts', async () => {
    const send = vi.fn();
    await refreshPrompts({ fetch: send });
    expect(send).not.toHaveBeenCalled();
  });

  it('asks for no pricing', async () => {
    const send = vi.fn();
    await expect(fetchNotesPricing(send)).resolves.toBeNull();
    expect(send).not.toHaveBeenCalled();
  });
});

import { useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import App from '../src/App';
import { AppProviders } from '../src/components/AppProviders';
import { installCustomizableSelectWarningMuffler } from '../src/utils/muffleCustomizableSelectWarnings';
import { installTheme } from '../src/lib/theme/theme';
import useSettingsStore from '../src/stores/settingsStore';

// Before anything renders: drop React's two dev-only false positives about
// customizable-select markup (valid in Chromium 135+, still flagged by
// validateDOMNesting as of react-dom 19.2.8 — see the muffler's doc comment).
installCustomizableSelectWarningMuffler();

// The appearance setting, applied to the document once the settings store has
// loaded and on every change after; until then the page wears the scheme
// public/theme-boot.js painted from the cache (spec 2026-10-22 §1).
installTheme({
  source: {
    getTheme: () => useSettingsStore.getState().theme,
    // A load that failed leaves the app on defaults; the appearance applies them rather than wait forever.
    isLoaded: () => { const s = useSettingsStore.getState(); return s.settingsLoaded || s.settingsLoadFailed; },
    subscribe: (listener) => useSettingsStore.subscribe(listener),
  },
  // Electron draws some chrome natively (menus, dialogs); keep it on the same scheme.
  onApply: (setting) => { (window as any).electron?.invoke?.('theme:set', setting); },
});

// Re-export PostHog context from its dedicated side-effect-free module.
// Keeping the named exports here preserves backward compatibility with
// existing call sites (e.g. `src/lib/analytics.ts`) that import them
// from `shared/index`.
export { PostHogProvider, usePostHog } from '../src/contexts/PostHogContext';


// Styles load after the first paint (public/theme-boot.js has already set the scheme). App.scss comes with App
// itself, statically.
const loadStyles = async () => {
  const startTime = performance.now();
  try {
    await import('../src/styles/scrollbar.scss' as any);
    await import('../src/index.scss' as any);
    console.log(`[Sokuji] Styles loaded in ${Math.round(performance.now() - startTime)}ms`);
  } catch (e) {
    console.warn('[Sokuji] Could not load styles:', e);
  }
};

// Telemetry is compiled off in this build (src/config/analytics.ts): no PostHog client is ever constructed, no error
// tracking is installed, and the providers below get a null client.
const UnifiedApp = () => {
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    const initializeApp = async () => {
      const startTime = performance.now();
      // Load styles (non-blocking)
      await loadStyles();
      console.log(`[Sokuji] Critical initialization completed in ${Math.round(performance.now() - startTime)}ms`);
      // Mark as loaded - UI can now render
      setIsLoaded(true);
    };

    initializeApp();
  }, []);

  if (!isLoaded) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}>
        Loading...
      </div>
    );
  }

  return (
    <AppProviders posthogClient={null}>
      <App />
    </AppProviders>
  );
};

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

root.render(<UnifiedApp />); 
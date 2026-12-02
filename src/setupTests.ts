import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach } from 'vitest'
import useLogStore from './stores/logStore'
import { resetReportThrottle } from './lib/diagnostics/report'
import { setRegionMeasure } from './lib/region/measure'
import { useRegionLatencyStore } from './stores/regionLatencyStore'

// The suite was written for the full build: a backend (fetch is mocked per test;
// nothing here reaches it), Kizuna AI's cloud sign-in, and every compiled
// provider. The shipped BYOK defaults — no backend, no cloud sign-in, only
// OpenAI's and Gemini's realtime services — are pinned by
// `src/utils/byokBuild.test.ts`, which clears these for itself. Assigned rather
// than stubbed: a test's own `vi.unstubAllEnvs()` restores the values seen
// before its first stub, which are these.
Object.assign(import.meta.env, {
  VITE_BACKEND_URL: 'https://sokuji.kizuna.ai',
  VITE_ENABLE_KIZUNA_AI: 'true',
  VITE_ENABLE_ALL_PROVIDERS: 'true',
})

// logStore and the report throttle are module-level singletons shared by every
// test in a file. Without this, entries written by one test are still present
// when the next one asserts on `allLogs`, and a message throttled by one test
// is silently suppressed in another — which reads as a broken implementation
// rather than as leaked state.
afterEach(() => {
  useLogStore.getState().clearLogs()
  resetReportThrottle()
})

// Rendering a region select in any test must never reach the network: the
// latency measurement never settles unless a test installs its own.
beforeEach(() => {
  setRegionMeasure(() => new Promise(() => {}))
  useRegionLatencyStore.setState({ families: {} })
})

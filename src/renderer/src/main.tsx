import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary, reportRendererFailure } from './components/ErrorBoundary';
// The brand kit's Struck M (branding/logo/mark), for the window icon and the
// loading screen. It replaced the old Michael portrait (owner, 2026-09-25).
import brandMark from '@brandkit/logo/mark/digiens-ai-ofis-mark-light.svg?url';
import brandMarkDark from '@brandkit/logo/mark/digiens-ai-ofis-mark-dark.svg?url';
import './design/global.css';
import './i18n';
import { APP_NAME } from '@shared/appName';

// The code arrived and runs: main's boot watchdog reads this flag from the
// page on screen, so a page already replaced cannot answer for a new one
// (bootWatchdog.ts).
(window as Window & { __cthStarted?: boolean }).__cthStarted = true;

const favicon = document.createElement('link');
favicon.rel = 'icon';
favicon.type = 'image/svg+xml';
favicon.href = brandMark;
document.head.appendChild(favicon);

const splashMark = document.querySelector('#cth-splash .mk');
if (splashMark) {
  const img = document.createElement('img');
  // The splash goes dark with the system (index.html), where the ink mark would not show.
  img.src = window.matchMedia('(prefers-color-scheme: dark)').matches ? brandMarkDark : brandMark;
  img.alt = APP_NAME;
  img.style.cssText = 'height:56px;width:auto;display:block';
  splashMark.replaceWith(img);
}

// Errors outside a render (an event handler, a timer, a promise) are failure
// reports too (docs/designs/auto-report-failures.md).
window.addEventListener('error', (e) => reportRendererFailure('renderer-error', e.error));
window.addEventListener('unhandledrejection', (e) => reportRendererFailure('renderer-error', e.reason));

const root = document.getElementById('root');
if (!root) throw new Error('No root element');

createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

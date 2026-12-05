import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// The app routes via the URL hash, but the admin console is also reached as a
// plain path (/admin/ on static hosting). Normalize it before first render.
if (/\/admin\/?$/.test(window.location.pathname) && !window.location.hash.includes('admin')) {
  history.replaceState(null, '', `${window.location.origin}/#/admin`);
}

const splash = document.getElementById('app-splash');
const SPLASH_MIN_MS = 600;
const SPLASH_FADE_MS = 250;

function removeSplash(): void {
  splash?.classList.add('is-hidden', 'is-removed');
  document.documentElement.classList.remove('launching');
}

async function hideSplash(): Promise<void> {
  const remaining = Math.max(0, SPLASH_MIN_MS - performance.now());
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }

  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!splash || reducedMotion) {
    removeSplash();
    return;
  }

  let removed = false;
  const finish = () => {
    if (removed) return;
    removed = true;
    removeSplash();
  };

  splash.addEventListener(
    'transitionend',
    (event) => {
      if (event.target === splash && event.propertyName === 'opacity') finish();
    },
    { once: true },
  );

  splash.classList.add('is-hidden');
  window.setTimeout(finish, SPLASH_FADE_MS + 100);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

void hideSplash();

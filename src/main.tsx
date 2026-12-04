import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// The app routes via the URL hash, but the admin console is also reached as a
// plain path (/admin/ on static hosting). Normalize it before first render.
if (/\/admin\/?$/.test(window.location.pathname) && !window.location.hash.includes('admin')) {
  history.replaceState(null, '', `${window.location.origin}/#/admin`);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

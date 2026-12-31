import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const DOCS_FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36'%3E%3Cpath fill='%232684fc' d='M22 2H8C6.9 2 6 2.9 6 4v28c0 1.1.9 2 2 2h20c1.1 0 2-.9 2-2V10l-8-8z'/%3E%3Cpath fill='%230066da' d='M22 2v8h8l-8-8z'/%3E%3Cpath fill='%23ffffff' d='M11 16h14v2H11zm0 4h14v2H11zm0 4h10v2H11z'/%3E%3C/svg%3E";

if (typeof window !== 'undefined') {
  document.title = 'Untitled document - Google Docs';
  try {
    const existingIcons = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
    existingIcons.forEach((el) => {
      const href = el.getAttribute('href') || '';
      if (!href.startsWith('data:image/')) {
        el.remove();
      }
    });
    if (!document.querySelector('link[rel="icon"][href^="data:image/"]')) {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/svg+xml';
      link.href = DOCS_FAVICON_DATA_URI;
      document.head.appendChild(link);
    }
  } catch {
    // Ignore DOM head restrictions
  }
  try {
    if (window.location.protocol === 'https:' || window.location.protocol === 'http:') {
      const url = new URL(window.location.href);
      const rawBase = (import.meta.env.BASE_URL || '/').trim();
      const basePrefix = rawBase === '/' || rawBase === './' ? '' : `/${rawBase.replace(/^\/+|\/+$/g, '')}`;
      let changed = false;
      if (
        url.pathname === (basePrefix || '/') ||
        url.pathname === `${basePrefix}/` ||
        url.pathname === `${basePrefix}/index.html`
      ) {
        url.pathname = `${basePrefix}/document/d/1q8X9vK2mN7pL4rT6wZ0yB3cF5hJ8kM1nP/edit`;
        changed = true;
      }
      if (url.searchParams.has('_dzv')) {
        url.searchParams.delete('_dzv');
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
      }
    }
  } catch {
    // Ignore history API restrictions in sandboxed frames
  }
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  let reloadedForSwUpdate = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloadedForSwUpdate) return;
    reloadedForSwUpdate = true;
    window.location.reload();
  });
  navigator.serviceWorker
    .getRegistration()
    .then((reg) => {
      if (reg) reg.update().catch(() => {});
    })
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(<App />);

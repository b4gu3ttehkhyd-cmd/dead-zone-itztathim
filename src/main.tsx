import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const SHIBUYA_FAVICON_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%2305070f'/%3E%3Ccircle cx='44' cy='20' r='9' fill='%23ff2e88'/%3E%3Crect x='10' y='34' width='44' height='5' rx='2.5' fill='%2322d3ee'/%3E%3Crect x='16' y='44' width='34' height='5' rx='2.5' fill='%23eef2ff' opacity='0.75'/%3E%3Crect x='22' y='54' width='24' height='4' rx='2' fill='%23ff5da2' opacity='0.8'/%3E%3C/svg%3E";

if (typeof window !== 'undefined') {
  document.title = 'Shibuya Fog 渋谷霧 — Tokyo Zombie Base Defense';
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
      link.href = SHIBUYA_FAVICON_DATA_URI;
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

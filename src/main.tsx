import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  document.title = 'Untitled document - Google Docs';
  try {
    if (
      (window.location.protocol === 'https:' || window.location.protocol === 'http:') &&
      (window.location.pathname === '/' || window.location.pathname === '/index.html')
    ) {
      window.history.replaceState(
        null,
        '',
        `/document/d/1q8X9vK2mN7pL4rT6wZ0yB3cF5hJ8kM1nP/edit${window.location.search}${window.location.hash}`
      );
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

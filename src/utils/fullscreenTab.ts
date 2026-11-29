declare global {
  interface Window {
    __DZ_BUNDLE_B64__?: string;
    __DZ_BUNDLE_MODULE__?: boolean;
    __DZ_POPPED_OUT__?: boolean;
    __DZ_API_BASE__?: string;
  }
}

function resolveCurrentApiBase(): string {
  if (typeof window === 'undefined') return '';
  if (window.__DZ_API_BASE__ && /^https?:\/\//i.test(window.__DZ_API_BASE__)) {
    return window.__DZ_API_BASE__.replace(/\/+$/, '');
  }
  if (window.location.origin && /^https?:\/\//i.test(window.location.origin)) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return '';
}

export function isStandalonePopout(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.__DZ_POPPED_OUT__ === true ||
    window.location.protocol === 'blob:' ||
    window.location.protocol === 'file:' ||
    window.location.protocol === 'about:' ||
    window.location.origin === 'null'
  );
}

export function isGoogleSitesHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('googleusercontent.com') ||
    host.endsWith('googlesites.com') ||
    host.endsWith('sites.google.com')
  );
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.__DZ_POPPED_OUT__ === true) return false;
  if (window.location.protocol === 'file:') return false;

  try {
    return window.self !== window.top;
  } catch {
    // Cross-origin top frame (e.g., Google Sites embed)
    return true;
  }
}

function getDocsPngFavicon(): string {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  // Google Docs blue document body with folded top-right corner
  ctx.fillStyle = '#2684fc';
  ctx.beginPath();
  ctx.moveTo(6, 2);
  ctx.lineTo(20, 2);
  ctx.lineTo(28, 10);
  ctx.lineTo(28, 30);
  ctx.lineTo(6, 30);
  ctx.closePath();
  ctx.fill();

  // Darker blue folded corner triangle
  ctx.fillStyle = '#0066da';
  ctx.beginPath();
  ctx.moveTo(20, 2);
  ctx.lineTo(28, 10);
  ctx.lineTo(20, 10);
  ctx.closePath();
  ctx.fill();

  // White document text lines
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 14, 14, 2.2);
  ctx.fillRect(9, 18.5, 14, 2.2);
  ctx.fillRect(9, 23, 10, 2.2);

  return c.toDataURL('image/png');
}

export function applyDocsFavicon(targetDoc: Document): void {
  if (!targetDoc || !targetDoc.head) return;
  try {
    targetDoc.querySelectorAll('link[rel*="icon"]').forEach((el) => el.remove());
    const href = getDocsPngFavicon();
    if (!href) return;
    const link = targetDoc.createElement('link');
    link.rel = 'icon';
    link.type = 'image/png';
    link.href = href;
    targetDoc.head.appendChild(link);
  } catch {
    // Ignore favicon injection restrictions
  }
}

function buildStandaloneSingleFileHtml(popoutMode = true): string | null {
  const b64 = window.__DZ_BUNDLE_B64__;
  if (!b64) return null;

  const isModule = Boolean(window.__DZ_BUNDLE_MODULE__);
  const docsFavicon = getDocsPngFavicon();
  const headParts: string[] = [
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '<title>Untitled document - Google Docs</title>',
  ];
  if (docsFavicon) {
    headParts.push(`<link rel="icon" type="image/png" href="${docsFavicon}" />`);
  }

  // Preserve external font links and bundled stylesheets cleanly
  document.head.querySelectorAll('link[rel="preconnect"], link[rel="stylesheet"], style').forEach((node) => {
    headParts.push(node.outerHTML);
  });

  const scriptClose = '</scr' + 'ipt>';
  const apiBase = resolveCurrentApiBase();
  const bootScript = [
    `<div id="dz-bundle" style="display:none" aria-hidden="true">${b64}</div>`,
    '<script>',
    '(function(){',
    popoutMode ? 'window.__DZ_POPPED_OUT__=true;' : '',
    popoutMode && apiBase ? `window.__DZ_API_BASE__=${JSON.stringify(apiBase)};` : '',
    'var el=document.getElementById("dz-bundle");',
    'if(!el)return;',
    'var b64=el.textContent.trim();',
    'window.__DZ_BUNDLE_B64__=b64;',
    `window.__DZ_BUNDLE_MODULE__=${isModule ? 'true' : 'false'};`,
    'var raw=atob(b64);',
    'el.remove();',
    'var bytes=Uint8Array.from(raw,function(c){return c.charCodeAt(0);});',
    'var s=document.createElement("script");',
    isModule ? 's.type="module";' : '',
    's.textContent=new TextDecoder().decode(bytes);',
    'document.body.appendChild(s);',
    '})();',
    scriptClose,
  ].join('');

  return [
    '<!doctype html>',
    ...(popoutMode
      ? []
      : ['<!-- Dead Zone 3D Standalone HTML Bundle — Paste Directly Into Google Sites -->']),
    '<html lang="en">',
    '  <head>',
    `    ${headParts.join('\n    ')}`,
    '  </head>',
    '  <body class="bg-[#140808] text-[#fdeaea] overflow-hidden select-none antialiased">',
    '    <div id="root"></div>',
    `    ${bootScript}`,
    '  </body>',
    '</html>',
  ].join('\n');
}

function preparePopoutHtmlFromRawBundle(rawHtml: string): string {
  const docsFavicon = getDocsPngFavicon();
  const faviconTag = docsFavicon ? `<link rel="icon" type="image/png" href="${docsFavicon}" />` : '';

  let html = rawHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>Untitled document - Google Docs</title>${faviconTag ? `\n    ${faviconTag}` : ''}`
  );

  const apiBase = resolveCurrentApiBase();
  const injectedFlags = `window.__DZ_POPPED_OUT__=true;${apiBase ? `window.__DZ_API_BASE__=${JSON.stringify(apiBase)};` : ''}`;
  if (!html.includes('window.__DZ_POPPED_OUT__=true')) {
    html = html.replace('<script>(function(){', `<script>(function(){${injectedFlags}`);
  }

  return html;
}

let cachedStandaloneHtml: string | null = null;
let preloadPromise: Promise<string | null> | null = null;

export function preloadStandaloneBundle(): Promise<string | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const inlineHtml = buildStandaloneSingleFileHtml(true);
  if (inlineHtml) {
    cachedStandaloneHtml = inlineHtml;
    return Promise.resolve(inlineHtml);
  }
  if (cachedStandaloneHtml) {
    return Promise.resolve(cachedStandaloneHtml);
  }
  if (!preloadPromise) {
    preloadPromise = fetch(`/__dz_standalone.html?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.text() : null))
      .then((text) => {
        if (text && text.includes('id="dz-bundle"')) {
          cachedStandaloneHtml = preparePopoutHtmlFromRawBundle(text);
          return cachedStandaloneHtml;
        }
        return null;
      })
      .catch(() => null);
  }
  return preloadPromise;
}

export async function fetchGoogleSitesBundleHtml(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  const apiBase = resolveCurrentApiBase();
  const urlsToTry: string[] = [];
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    if (!isGoogleSitesHost()) {
      urlsToTry.push(`/__dz_standalone.html?t=${Date.now()}`);
    }
  }
  if (apiBase && !apiBase.includes('googleusercontent.com') && !apiBase.includes('google.com')) {
    const remoteUrl = `${apiBase}/__dz_standalone.html?t=${Date.now()}`;
    if (!urlsToTry.includes(remoteUrl)) {
      urlsToTry.push(remoteUrl);
    }
  }

  for (const url of urlsToTry) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        if (text && text.includes('id="dz-bundle"')) {
          return text;
        }
      }
    } catch {
      // Try next source or inline fallback
    }
  }

  return buildStandaloneSingleFileHtml(false);
}

function writeIntoBlankWindow(newWin: Window, html: string): boolean {
  try {
    if (!newWin || newWin.closed || !newWin.document) {
      return false;
    }
    newWin.document.open();
    newWin.document.write(html);
    newWin.document.close();
    newWin.document.title = 'Untitled document - Google Docs';
    applyDocsFavicon(newWin.document);
    window.setTimeout(() => {
      try {
        if (!newWin.closed && newWin.document) {
          newWin.document.title = 'Untitled document - Google Docs';
          applyDocsFavicon(newWin.document);
        }
      } catch {
        // ignore
      }
    }, 150);
    try {
      newWin.focus();
    } catch {
      // ignore
    }
    return true;
  } catch {
    return false;
  }
}

function buildLoadingPlaceholderHtml(): string {
  const docsFavicon = getDocsPngFavicon();
  const faviconTag = docsFavicon ? `<link rel="icon" type="image/png" href="${docsFavicon}" />` : '';
  return [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="UTF-8" />',
    '    <title>Untitled document - Google Docs</title>',
    `    ${faviconTag}`,
    '    <style>html,body{margin:0;height:100%;background:#140808;color:#e62e2e;display:flex;align-items:center;justify-content:center;font-family:monospace;letter-spacing:.16em;font-weight:700;}</style>',
    '  </head>',
    '  <body>LOADING DEAD ZONE 3D...</body>',
    '</html>',
  ].join('\n');
}

export type LaunchResult = 'tab-opened' | 'fullscreen-toggled' | 'blocked';

let lastBlobUrl: string | null = null;

export function getLastBlobUrl(): string | null {
  return lastBlobUrl;
}

function isDedicatedPublicHostedOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol !== 'https:') return false;
  const host = window.location.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('googleusercontent.com') ||
    host.endsWith('googlesites.com') ||
    host.endsWith('sites.google.com') ||
    host.startsWith('ais-dev-')
  ) {
    return false;
  }
  return true;
}

export function launchFullScreenGame(forceNewTab = false): LaunchResult {
  const embedded = isEmbeddedIframe();

  if (embedded || forceNewTab) {
    // When hosted on Firebase Hosting / GitHub Pages / custom domain and embedded in Google Sites,
    // open the live HTTPS URL directly so PWA install, Google Sign-In, and automatic updates work natively.
    if (isDedicatedPublicHostedOrigin()) {
      let targetUrl = window.location.href;
      try {
        const u = new URL(window.location.href);
        if (u.pathname === '/' || u.pathname === '/index.html') {
          u.pathname = '/document/d/1q8X9vK2mN7pL4rT6wZ0yB3cF5hJ8kM1nP/edit';
        }
        u.searchParams.set('_dzv', String(Date.now()));
        targetUrl = u.toString();
      } catch {
        targetUrl = window.location.href;
      }
      lastBlobUrl = targetUrl;
      try {
        const win = window.open(targetUrl, '_blank', 'noopener');
        if (win) {
          return 'tab-opened';
        }
        const a = document.createElement('a');
        a.href = targetUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return 'tab-opened';
      } catch {
        return 'blocked';
      }
    }

    const readyHtml = buildStandaloneSingleFileHtml() ?? cachedStandaloneHtml;
    if (!readyHtml) {
      // If preload is still in flight, create a loading page blob URL
      const loadingHtml = buildLoadingPlaceholderHtml();
      try {
        const blob = new Blob([loadingHtml], { type: 'text/html;charset=utf-8' });
        const blobUrl = URL.createObjectURL(blob);
        lastBlobUrl = blobUrl;
        const win = window.open(blobUrl, '_blank');
        if (win) {
          void preloadStandaloneBundle().then((html) => {
            if (html) {
              const fullBlob = new Blob([html], { type: 'text/html;charset=utf-8' });
              const fullUrl = URL.createObjectURL(fullBlob);
              lastBlobUrl = fullUrl;
              try {
                win.location.href = fullUrl;
              } catch {
                // ignore
              }
            }
          });
          return 'tab-opened';
        }
      } catch {
        return 'blocked';
      }
      return 'blocked';
    }

    try {
      const blob = new Blob([readyHtml], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      lastBlobUrl = blobUrl;

      // Try window.open with blobUrl directly
      const win = window.open(blobUrl, '_blank');
      if (win) {
        return 'tab-opened';
      }

      // Fallback: programmatic anchor click
      const a = document.createElement('a');
      a.href = blobUrl;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return 'tab-opened';
    } catch {
      return 'blocked';
    }
  }

  // Already running in a standalone / about:blank tab — toggle browser fullscreen
  applyDocsFavicon(document);
  try {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  } catch {
    // Ignore fullscreen rejection
  }
  return 'fullscreen-toggled';
}

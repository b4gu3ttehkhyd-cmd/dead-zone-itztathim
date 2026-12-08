/**
 * Pure utilities for resolving the Express `/ws` Co-op Relay URL and
 * validating/serializing relay envelope frames across same-origin tabs,
 * FULL SCREEN `blob:` popout windows (via `window.__DZ_API_BASE__`),
 * and standalone/Google Sites deployments.
 */

export interface CoopRelayEnv {
  protocol?: string;
  host?: string;
  hostname?: string;
  origin?: string;
  apiBase?: string;
}

export type RelayEnvelope =
  | { type: 'relay:host'; code: string; hostId: string }
  | { type: 'relay:hosted'; code: string }
  | { type: 'relay:join'; code: string; guestId: string }
  | { type: 'relay:joined'; code: string; guestId: string }
  | { type: 'relay:guest_connected'; code: string; guestId: string }
  | { type: 'relay:guest_disconnected'; code: string; guestId: string }
  | { type: 'relay:to_host'; code: string; payload: unknown }
  | { type: 'relay:from_guest'; guestId: string; payload: unknown }
  | { type: 'relay:to_guest'; guestId: string; payload: unknown }
  | { type: 'relay:broadcast'; excludeGuestId?: string; payload: unknown }
  | { type: 'relay:from_host'; payload: unknown }
  | { type: 'relay:close_guest'; guestId: string }
  | { type: 'relay:closed'; reason: string }
  | { type: 'relay:error'; code?: string; reason: string; message: string };

export function sanitizeRelayRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function sanitizeRelayPeerId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function isGoogleSitesHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h.includes('googleusercontent.com') ||
    h.includes('gstatic.com') ||
    h.includes('sites.google.com') ||
    h.includes('script.google.com')
  );
}

export function isStaticHostingHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    isGoogleSitesHostname(h) ||
    h === 'github.io' ||
    h.endsWith('.github.io') ||
    h.endsWith('.web.app') ||
    h.endsWith('.firebaseapp.com')
  );
}

/**
 * Convert an HTTP(S) base URL (e.g. `https://example.run.app` or `http://localhost:3000/`)
 * into a `/ws` WebSocket URL (`wss://example.run.app/ws` or `ws://localhost:3000/ws`).
 */
export function httpBaseToWsUrl(baseUrl: string): string | null {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isStaticHostingHostname(parsed.hostname)) return null;
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}/ws`;
  } catch {
    return null;
  }
}

/**
 * Resolve the `/ws` Co-op Relay URL for the current runtime environment.
 * - Normal Cloud Run / localhost tab -> `ws(s)://<location.host>/ws`
 * - FULL SCREEN `blob:` / `data:` popout -> derives from `window.__DZ_API_BASE__`
 * - Google Sites / standalone offline HTML with no `__DZ_API_BASE__` -> `null` (pure PeerJS P2P)
 */
export function resolveCoopWsUrl(env?: CoopRelayEnv): string | null {
  let protocol = env?.protocol;
  let host = env?.host;
  let hostname = env?.hostname;
  let origin = env?.origin;
  let apiBase = env?.apiBase;

  if (!env && typeof window !== 'undefined') {
    protocol = window.location?.protocol ?? '';
    host = window.location?.host ?? '';
    hostname = window.location?.hostname ?? '';
    origin = window.location?.origin ?? '';
    apiBase = (window as unknown as { __DZ_API_BASE__?: string }).__DZ_API_BASE__ ?? '';
  }

  const proto = (protocol || '').toLowerCase();
  const hname = (hostname || '').toLowerCase();

  // Popout blob/data/file/about tabs: use injected __DZ_API_BASE__ when available
  if (
    proto === 'blob:' ||
    proto === 'data:' ||
    proto === 'file:' ||
    proto === 'about:' ||
    origin === 'null' ||
    !host
  ) {
    return apiBase ? httpBaseToWsUrl(apiBase) : null;
  }

  // Static hosts (Google Sites, GitHub Pages, Firebase Hosting) cannot host our Express /ws server, unless __DZ_API_BASE__ points to one
  if (isStaticHostingHostname(hname)) {
    return apiBase ? httpBaseToWsUrl(apiBase) : null;
  }

  if (proto === 'http:' || proto === 'https:') {
    const wsProto = proto === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${host}/ws`;
  }

  return apiBase ? httpBaseToWsUrl(apiBase) : null;
}

/**
 * Resolve the HTTP API base URL (empty string for same-origin, or `https://...` for
 * FULL SCREEN `blob:` popout windows that received `window.__DZ_API_BASE__`).
 * Returns `null` when no Express backend is reachable (e.g. Google Sites without API base).
 */
export function resolveExpressApiBase(env?: CoopRelayEnv): string | null {
  let protocol = env?.protocol;
  let host = env?.host;
  let hostname = env?.hostname;
  let origin = env?.origin;
  let apiBase = env?.apiBase;

  if (!env && typeof window !== 'undefined') {
    protocol = window.location?.protocol ?? '';
    host = window.location?.host ?? '';
    hostname = window.location?.hostname ?? '';
    origin = window.location?.origin ?? '';
    apiBase = (window as unknown as { __DZ_API_BASE__?: string }).__DZ_API_BASE__ ?? '';
  }

  const proto = (protocol || '').toLowerCase();
  const hname = (hostname || '').toLowerCase();

  if (
    proto === 'blob:' ||
    proto === 'data:' ||
    proto === 'file:' ||
    proto === 'about:' ||
    origin === 'null' ||
    !host
  ) {
    if (!apiBase) return null;
    try {
      const parsed = new URL(apiBase.trim().replace(/\/+$/, ''));
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !isStaticHostingHostname(parsed.hostname)) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      return null;
    }
    return null;
  }

  if (isStaticHostingHostname(hname)) {
    if (!apiBase) return null;
    try {
      const parsed = new URL(apiBase.trim().replace(/\/+$/, ''));
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !isStaticHostingHostname(parsed.hostname)) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      return null;
    }
    return null;
  }

  if (proto === 'http:' || proto === 'https:') {
    return '';
  }

  return null;
}

export function isRelayMessage(raw: unknown): raw is RelayEnvelope {
  return (
    Boolean(raw) &&
    typeof raw === 'object' &&
    typeof (raw as { type?: unknown }).type === 'string' &&
    ((raw as { type: string }).type.startsWith('relay:'))
  );
}

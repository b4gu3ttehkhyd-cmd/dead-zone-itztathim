import Peer, { type DataConnection } from 'peerjs';
import {
  MAX_GLOBAL_CHAT_HISTORY,
  mergeGlobalChatMessages,
  normalizeGlobalChatMessage,
  sanitizeGlobalChatId,
  type GlobalChatMessage,
} from './globalChatUtils';

const GLOBAL_CHAT_HUB_PEER_ID = 'dz3d-global-chat-hub-v1';
const GLOBAL_CHAT_LOCAL_CACHE_KEY = 'dz3d_global_chat_cache_v1';

const PEER_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export type GlobalChatRelayPacket =
  | { type: 'chat:sync'; messages: GlobalChatMessage[] }
  | { type: 'chat:post'; message: GlobalChatMessage }
  | { type: 'chat:delete'; id: string };

/**
 * Pure reducer for incoming Global Chat Peer Relay packets.
 * Exported for deterministic unit testing.
 */
export function applyGlobalChatRelayPacket(
  current: GlobalChatMessage[],
  packet: unknown,
  maxHistory = MAX_GLOBAL_CHAT_HISTORY
): { next: GlobalChatMessage[]; changed: boolean; forward?: GlobalChatRelayPacket } {
  if (!packet || typeof packet !== 'object') {
    return { next: current, changed: false };
  }
  const p = packet as Record<string, unknown>;
  if (p.type === 'chat:sync' && Array.isArray(p.messages)) {
    const incoming: GlobalChatMessage[] = [];
    for (const item of p.messages) {
      const norm = normalizeGlobalChatMessage(item);
      if (norm) incoming.push(norm);
    }
    const merged = mergeGlobalChatMessages([current, incoming], maxHistory);
    return { next: merged, changed: true };
  }
  if (p.type === 'chat:post' && p.message) {
    const norm = normalizeGlobalChatMessage(p.message);
    if (!norm) return { next: current, changed: false };
    const exists = current.some((m) => m.id === norm.id);
    const merged = mergeGlobalChatMessages([current, [norm]], maxHistory);
    return {
      next: merged,
      changed: !exists,
      forward: exists ? undefined : { type: 'chat:post', message: norm },
    };
  }
  if (p.type === 'chat:delete') {
    const cleanId = sanitizeGlobalChatId(p.id);
    if (!cleanId) return { next: current, changed: false };
    const filtered = current.filter((m) => m.id !== cleanId);
    const changed = filtered.length !== current.length;
    return {
      next: filtered,
      changed,
      forward: changed ? { type: 'chat:delete', id: cleanId } : undefined,
    };
  }
  return { next: current, changed: false };
}

export function loadLocalGlobalChatCache(): GlobalChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GLOBAL_CHAT_LOCAL_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: GlobalChatMessage[] = [];
    for (const item of parsed) {
      const norm = normalizeGlobalChatMessage(item);
      if (norm) out.push(norm);
    }
    return mergeGlobalChatMessages([out], MAX_GLOBAL_CHAT_HISTORY);
  } catch {
    return [];
  }
}

export function saveLocalGlobalChatCache(messages: GlobalChatMessage[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = mergeGlobalChatMessages([messages], MAX_GLOBAL_CHAT_HISTORY);
    window.localStorage.setItem(GLOBAL_CHAT_LOCAL_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

/**
 * Cross-network PeerJS Hub-Election relay for Global Menu Chat.
 * Enables live cross-player chat on Google Sites, standalone HTML, and FULL SCREEN
 * popout windows without requiring Firestore rules or an Express server.
 */
class GlobalChatPeerRelay {
  private listeners = new Set<(messages: GlobalChatMessage[]) => void>();
  private messages: GlobalChatMessage[] = [];
  private peer: Peer | null = null;
  private isHub = false;
  private hubClients = new Map<string, DataConnection>();
  private clientConn: DataConnection | null = null;
  private reconnectTimer: number | null = null;
  private started = false;
  private sessionSeq = 0;

  constructor() {
    this.messages = loadLocalGlobalChatCache();
  }

  public getMessages(): GlobalChatMessage[] {
    return [...this.messages];
  }

  public subscribe(listener: (messages: GlobalChatMessage[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.getMessages());
    if (!this.started) {
      this.start();
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.stop();
      }
    };
  }

  public publishMessage(message: GlobalChatMessage): void {
    const res = applyGlobalChatRelayPacket(this.messages, { type: 'chat:post', message });
    this.messages = res.next;
    saveLocalGlobalChatCache(this.messages);
    this.notifyListeners();

    const packet: GlobalChatRelayPacket = { type: 'chat:post', message };
    if (this.isHub) {
      this.broadcastFromHub(packet);
    } else if (this.clientConn?.open) {
      try {
        this.clientConn.send(packet);
      } catch {
        // Ignore transient disconnect
      }
    }
  }

  public deleteMessage(id: string): void {
    const cleanId = sanitizeGlobalChatId(id);
    if (!cleanId) return;
    const res = applyGlobalChatRelayPacket(this.messages, { type: 'chat:delete', id: cleanId });
    this.messages = res.next;
    saveLocalGlobalChatCache(this.messages);
    this.notifyListeners();

    const packet: GlobalChatRelayPacket = { type: 'chat:delete', id: cleanId };
    if (this.isHub) {
      this.broadcastFromHub(packet);
    } else if (this.clientConn?.open) {
      try {
        this.clientConn.send(packet);
      } catch {
        // Ignore transient disconnect
      }
    }
  }

  public seedMessages(incoming: GlobalChatMessage[]): void {
    if (incoming.length === 0) return;
    const merged = mergeGlobalChatMessages([this.messages, incoming], MAX_GLOBAL_CHAT_HISTORY);
    if (merged.length !== this.messages.length || merged[merged.length - 1]?.id !== this.messages[this.messages.length - 1]?.id) {
      this.messages = merged;
      saveLocalGlobalChatCache(this.messages);
    }
  }

  private notifyListeners(): void {
    const snapshot = this.getMessages();
    for (const listener of this.listeners) {
      try {
        listener(snapshot);
      } catch {
        // Ignore listener errors
      }
    }
  }

  private clearReconnect(): void {
    if (this.reconnectTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private teardownPeer(): void {
    this.clearReconnect();
    this.isHub = false;
    for (const c of this.hubClients.values()) {
      try {
        c.close();
      } catch {
        // ignore
      }
    }
    this.hubClients.clear();
    if (this.clientConn) {
      try {
        this.clientConn.close();
      } catch {
        // ignore
      }
      this.clientConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }

  private start(): void {
    if (typeof window === 'undefined') return;
    this.started = true;
    this.connectAsClientOrElectHub();
  }

  private stop(): void {
    this.started = false;
    this.sessionSeq++;
    this.teardownPeer();
  }

  private makePeer(id?: string): Peer {
    const opts = {
      debug: 0,
      secure: true,
      config: {
        iceServers: PEER_ICE_SERVERS,
        iceCandidatePoolSize: 4,
      },
    };
    return id ? new Peer(id, opts) : new Peer(opts);
  }

  private broadcastFromHub(packet: GlobalChatRelayPacket, excludePeerId?: string): void {
    for (const [peerId, conn] of this.hubClients) {
      if (excludePeerId && peerId === excludePeerId) continue;
      if (!conn.open) continue;
      try {
        conn.send(packet);
      } catch {
        // ignore
      }
    }
  }

  private scheduleRetry(delayMs: number, preferHub: boolean): void {
    if (!this.started || typeof window === 'undefined') return;
    this.clearReconnect();
    const seq = this.sessionSeq;
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.started || this.sessionSeq !== seq) return;
      if (preferHub) {
        this.tryBecomeHub();
      } else {
        this.connectAsClientOrElectHub();
      }
    }, delayMs);
  }

  private tryBecomeHub(): void {
    if (!this.started || typeof window === 'undefined') return;
    const seq = ++this.sessionSeq;
    this.teardownPeer();

    let peer: Peer;
    try {
      peer = this.makePeer(GLOBAL_CHAT_HUB_PEER_ID);
    } catch {
      return;
    }
    this.peer = peer;

    peer.on('open', () => {
      if (!this.started || this.sessionSeq !== seq) return;
      this.isHub = true;
    });

    peer.on('connection', (conn) => {
      if (!this.started || this.sessionSeq !== seq || !this.isHub) {
        try {
          conn.close();
        } catch {
          // ignore
        }
        return;
      }
      const clientId = conn.peer;
      this.hubClients.set(clientId, conn);

      conn.on('open', () => {
        if (!this.started || this.sessionSeq !== seq) return;
        try {
          conn.send({ type: 'chat:sync', messages: this.messages } satisfies GlobalChatRelayPacket);
        } catch {
          // ignore
        }
      });

      conn.on('data', (raw) => {
        if (!this.started || this.sessionSeq !== seq) return;
        const res = applyGlobalChatRelayPacket(this.messages, raw);
        if (res.changed) {
          this.messages = res.next;
          saveLocalGlobalChatCache(this.messages);
          this.notifyListeners();
        }
        if (res.forward) {
          this.broadcastFromHub(res.forward, clientId);
        }
      });

      const drop = () => {
        if (this.hubClients.get(clientId) === conn) {
          this.hubClients.delete(clientId);
        }
      };
      conn.on('close', drop);
      conn.on('error', drop);
    });

    peer.on('error', (err) => {
      if (!this.started || this.sessionSeq !== seq) return;
      const errType = (err as { type?: string } | null)?.type ?? '';
      if (errType === 'unavailable-id') {
        // Another client already claimed the hub — connect to it as a client
        this.connectAsClientOrElectHub();
        return;
      }
      this.scheduleRetry(8000 + Math.floor(Math.random() * 3000), false);
    });
  }

  private connectAsClientOrElectHub(): void {
    if (!this.started || typeof window === 'undefined') return;
    const seq = ++this.sessionSeq;
    this.teardownPeer();

    let peer: Peer;
    try {
      peer = this.makePeer();
    } catch {
      return;
    }
    this.peer = peer;

    peer.on('open', () => {
      if (!this.started || this.sessionSeq !== seq) return;
      let conn: DataConnection;
      try {
        conn = peer.connect(GLOBAL_CHAT_HUB_PEER_ID, {
          reliable: true,
          serialization: 'json',
        });
      } catch {
        return;
      }
      this.clientConn = conn;

      conn.on('open', () => {
        if (!this.started || this.sessionSeq !== seq || this.clientConn !== conn) return;
        // Sync our cached messages up to the hub so nothing is lost across hub handovers
        if (this.messages.length > 0) {
          try {
            conn.send({ type: 'chat:sync', messages: this.messages } satisfies GlobalChatRelayPacket);
          } catch {
            // ignore
          }
        }
      });

      conn.on('data', (raw) => {
        if (!this.started || this.sessionSeq !== seq || this.clientConn !== conn) return;
        const res = applyGlobalChatRelayPacket(this.messages, raw);
        if (res.changed) {
          this.messages = res.next;
          saveLocalGlobalChatCache(this.messages);
          this.notifyListeners();
        }
      });

      const onHubDrop = () => {
        if (!this.started || this.sessionSeq !== seq || this.clientConn !== conn) return;
        this.clientConn = null;
        // Hub left — jitter before attempting takeover
        this.scheduleRetry(1200 + Math.floor(Math.random() * 2500), true);
      };
      conn.on('close', onHubDrop);
      conn.on('error', onHubDrop);
    });

    peer.on('error', (err) => {
      if (!this.started || this.sessionSeq !== seq) return;
      const errType = (err as { type?: string } | null)?.type ?? '';
      if (errType === 'peer-unavailable') {
        // No hub currently active — become the Global Chat Hub!
        this.tryBecomeHub();
        return;
      }
      this.scheduleRetry(9000 + Math.floor(Math.random() * 3000), false);
    });
  }
}

export const globalChatPeerRelay = new GlobalChatPeerRelay();

import Peer, { type DataConnection } from 'peerjs';
import {
  GAME_UPDATE_NUMBER,
  GAME_VERSION_LABEL,
  isAdminDeveloper,
  RANDOM_EVENTS,
  sanitizePlayerTitles,
  ZOMBIE_TYPES,
  type CamoId,
  type PlayerTitleId,
  type RandomEventId,
  type WeaponId,
  type ZombieTypeKey,
} from './config';
import { reportVersionMismatchHint } from './versionService';
import {
  SWAT_BADGE_COLORS,
  type AdminPlayerGiftPayload,
  type AdminWorldActionPayload,
  type ClientToServerMsg,
  type CoopChatMessage,
  type MultiplayerLobbyState,
  type MultiplayerPauseInfo,
  type MultiplayerPlayerSummary,
  type ServerToClientMsg,
} from './multiplayerTypes';
import { sanitizeDeployableKind } from './coopSaveUtils';
import { appendChatMessageIdempotent, sanitizeChatText } from './coopChatUtils';
import { resolveCoopWsUrl, type RelayEnvelope } from './coopRelayUtils';
import { shouldDropFastFrameForBackpressure } from './netSyncUtils';

const CALLSIGN_STORAGE_KEY = 'dz3d_callsign_v1';
const PEER_ROOM_PREFIX = 'dz3d-swat-v1-';
const MAX_PLAYERS_PER_ROOM = 4;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CONNECT_TIMEOUT_MS = 18000;
const WEBRTC_HANDSHAKE_TIMEOUT_MS = 20000;
const GUEST_RETRY_DELAY_MS = 6500;
const GUEST_RELAY_HEADSTART_MS = 1200;
const HOST_RELAY_FALLBACK_GRACE_MS = 2500;

const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

const VALID_WEAPONS = new Set<string>([
  'p17',
  'deagle',
  'carbine',
  'smg',
  'shotgun',
  'rifle',
  'autoshotgun',
  'sniper',
  'lmg',
  'rpg',
  'railgun',
  'poopgun',
  'chickengun',
  'vineboom',
  'jupiter2011',
  'revolver',
  'mp5',
  'p90',
  'scar',
  'pump870',
  'awm',
  'minigun',
]);

const VALID_ARMORS = new Set<string>([
  'tier0',
  'tier1',
  'tier2',
  'tier3',
  'tier4',
  'tier5',
  'tier6',
  'tier7',
]);

const VALID_CAMOS = new Set<string>([
  'default',
  'urban_hex',
  'desert_viper',
  'crimson_carbon',
  'arctic_cryo',
  'bio_reactor',
  'neon_cyber',
  'molten_obsidian',
  'void_nebula',
  'prismatic_gold',
]);

const VALID_PICKUPS = new Set<string>(['medkit', 'rapid', 'instakill', 'double', 'nuke', 'ammo', 'loot']);

function loadSavedCallsign(): string {
  if (typeof window === 'undefined') return 'SWAT-1';
  try {
    const raw = window.localStorage.getItem(CALLSIGN_STORAGE_KEY);
    if (raw && raw.trim()) return raw.trim().slice(0, 16);
  } catch {
    // ignore storage errors
  }
  return 'SWAT-1';
}

function saveCallsign(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALLSIGN_STORAGE_KEY, name);
  } catch {
    // ignore
  }
}

function sanitizeName(raw: unknown, fallbackSlot: number): string {
  if (typeof raw !== 'string') return `SWAT-${fallbackSlot + 1}`;
  const cleaned = raw.replace(/[^\w \-_.#]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : `SWAT-${fallbackSlot + 1}`;
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function generateRoomCode(): string {
  let code = '';
  const bytes = new Uint8Array(5);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 5; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < 5; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

function parseIncoming<T>(raw: unknown): T | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }
  if (typeof raw === 'object') {
    return raw as T;
  }
  return null;
}

const FAST_MSG_TYPES = new Set<string>(['player:state', 'world:snapshot', 'combat:shoot_fx']);
const FAST_CHANNEL_MAX_BUFFERED_BYTES = 65536;

interface GuestTransportLink {
  open: boolean;
  send: (msg: ServerToClientMsg | ClientToServerMsg) => void;
  close: () => void;
  isRelay?: boolean;
  dataChannel?: RTCDataChannel;
  getBufferedAmount?: () => number;
}

interface HostGuestEntry {
  id: string;
  conn: GuestTransportLink;
  fastConn?: DataConnection;
  player: MultiplayerPlayerSummary;
  lastPlayerStateSeq?: number;
}

interface HostRoomState {
  code: string;
  hostId: string;
  hostPlayer: MultiplayerPlayerSummary;
  inGame: boolean;
  missionEnded: boolean;
  pausedBy: MultiplayerPauseInfo | null;
  objectiveClaimedWave: number;
  guests: Map<string, HostGuestEntry>;
  chatHistory: CoopChatMessage[];
}

export class CoopNetClient {
  private peer: Peer | null = null;
  private guestConn: GuestTransportLink | null = null;
  private guestFastConn: DataConnection | null = null;
  private hostRelayWs: WebSocket | null = null;
  private guestRelayWs: WebSocket | null = null;
  private hostRelayLinks = new Map<string, GuestTransportLink>();
  private relayFallbackTimer: number | null = null;
  private hostRelayFallbackTimer: number | null = null;
  private pendingGuestFastOpener: (() => void) | null = null;
  private directPeerConns = new Map<string, DataConnection>();
  private hostRoom: HostRoomState | null = null;
  private connectTimer: number | null = null;
  private retryConnectTimer: number | null = null;
  private hostWatchdogTimer: number | null = null;
  private pendingConnQueues = new WeakMap<GuestTransportLink, Array<ServerToClientMsg | ClientToServerMsg>>();
  private visibilityListener: (() => void) | null = null;
  private sessionSeq = 0;
  private playerStateSeq = 0;
  private shootFxSeq = 0;
  private worldSnapshotSeq = 0;
  private lastRemotePlayerSeq = new Map<string, number>();
  private recentShootFxSeqs = new Map<string, number[]>();
  private lastWorldSnapshotSeq = 0;
  private onLobbyChange: (state: MultiplayerLobbyState) => void;
  private onGameMsg: (msg: ServerToClientMsg) => void;
  private disposed = false;
  private selfTitleIds: PlayerTitleId[] = [];

  public state: MultiplayerLobbyState = {
    connected: false,
    connecting: false,
    error: null,
    roomCode: null,
    selfId: null,
    selfName: loadSavedCallsign(),
    isHost: false,
    inGame: false,
    pausedBy: null,
    players: [],
  };

  constructor(
    onLobbyChange: (state: MultiplayerLobbyState) => void,
    onGameMsg: (msg: ServerToClientMsg) => void
  ) {
    this.onLobbyChange = onLobbyChange;
    this.onGameMsg = onGameMsg;
    if (typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (document.visibilityState === 'visible') {
          this.ensureHostSignalingAlive();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }
  }

  public setCallsign(name: string): void {
    const cleaned = name.replace(/[^\w \-_.#]/g, '').slice(0, 16);
    this.state = { ...this.state, selfName: cleaned };
    if (cleaned.trim()) saveCallsign(cleaned.trim());
    this.emitLobby();
  }

  public setTitleIds(titleIds: PlayerTitleId[]): void {
    const clean = sanitizePlayerTitles(titleIds);
    this.selfTitleIds = clean;
    const primary = clean[0] ?? null;
    if (this.hostRoom) {
      this.hostRoom.hostPlayer.titleIds = clean;
      this.hostRoom.hostPlayer.titleId = primary;
      this.hostBroadcastRoomState(this.hostRoom);
    } else if (this.guestConn && this.guestConn.open) {
      this.send({ type: 'room:title', titleId: primary, titleIds: clean });
    }
  }

  public setTitleId(titleId: PlayerTitleId | null): void {
    this.setTitleIds(titleId ? [titleId] : []);
  }

  public clearError(): void {
    if (this.state.error) {
      this.state = { ...this.state, error: null };
      this.emitLobby();
    }
  }

  private emitLobby(): void {
    this.onLobbyChange({ ...this.state, players: [...this.state.players] });
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    if (this.retryConnectTimer !== null) {
      window.clearTimeout(this.retryConnectTimer);
      this.retryConnectTimer = null;
    }
    if (this.relayFallbackTimer !== null) {
      window.clearTimeout(this.relayFallbackTimer);
      this.relayFallbackTimer = null;
    }
    if (this.hostRelayFallbackTimer !== null) {
      window.clearTimeout(this.hostRelayFallbackTimer);
      this.hostRelayFallbackTimer = null;
    }
  }

  private clearHostWatchdog(): void {
    if (this.hostWatchdogTimer !== null) {
      window.clearInterval(this.hostWatchdogTimer);
      this.hostWatchdogTimer = null;
    }
  }

  private ensureHostSignalingAlive(): void {
    if (this.disposed || !this.hostRoom || !this.peer || this.peer.destroyed) return;
    if (this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        // ignore reconnect errors
      }
    }
  }

  private startHostWatchdog(): void {
    this.clearHostWatchdog();
    this.hostWatchdogTimer = window.setInterval(() => {
      this.ensureHostSignalingAlive();
    }, 2500);
  }

  private clearDirectPeerMesh(): void {
    for (const conn of this.directPeerConns.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.directPeerConns.clear();
  }

  private bindDirectPeerConn(peerId: string, conn: DataConnection, seq: number): void {
    const existing = this.directPeerConns.get(peerId);
    if (existing && existing !== conn) {
      try {
        existing.close();
      } catch {
        // ignore
      }
    }
    this.directPeerConns.set(peerId, conn);

    conn.on('data', (raw) => {
      if (this.disposed || this.sessionSeq !== seq || this.directPeerConns.get(peerId) !== conn) return;
      const msg = parseIncoming<ServerToClientMsg>(raw);
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === 'player:state' && msg.state && typeof msg.state === 'object') {
        const s = msg.state;
        this.handleServerMessage({
          type: 'player:state',
          state: {
            ...s,
            id: peerId,
            x: clampNum(s.x, -120, 120, 0),
            y: clampNum(s.y, -2, 80, 0),
            z: clampNum(s.z, -120, 120, 12),
            ...(typeof s.vx === 'number' && Number.isFinite(s.vx) ? { vx: clampNum(s.vx, -30, 30, 0) } : {}),
            ...(typeof s.vy === 'number' && Number.isFinite(s.vy) ? { vy: clampNum(s.vy, -30, 30, 0) } : {}),
            ...(typeof s.vz === 'number' && Number.isFinite(s.vz) ? { vz: clampNum(s.vz, -30, 30, 0) } : {}),
            yaw: clampNum(s.yaw, -100, 100, 0),
            pitch: clampNum(s.pitch, -2, 2, 0),
          },
        });
      } else if (msg.type === 'combat:shoot_fx' && msg.fx) {
        const seqVal =
          typeof msg.fx.seq === 'number' && Number.isFinite(msg.fx.seq) ? Math.floor(msg.fx.seq) : undefined;
        this.handleServerMessage({
          type: 'combat:shoot_fx',
          fromId: peerId,
          fx: { ...msg.fx, ...(seqVal !== undefined ? { seq: seqVal } : {}), fromId: peerId },
        });
      }
    });

    const drop = () => {
      if (this.directPeerConns.get(peerId) === conn) {
        this.directPeerConns.delete(peerId);
      }
    };
    conn.on('close', drop);
    conn.on('error', drop);
  }

  private syncDirectPeerMesh(players: MultiplayerPlayerSummary[], inGame: boolean): void {
    if (
      this.hostRoom ||
      !inGame ||
      !this.peer ||
      this.peer.destroyed ||
      !this.state.selfId ||
      this.guestConn?.isRelay
    ) {
      if (this.directPeerConns.size > 0) this.clearDirectPeerMesh();
      return;
    }
    const selfId = this.state.selfId;
    const validPeers = new Set<string>();
    for (const p of players) {
      if (p.id !== selfId && !p.isHost) validPeers.add(p.id);
    }
    for (const [peerId, conn] of this.directPeerConns) {
      if (!validPeers.has(peerId)) {
        try {
          conn.close();
        } catch {
          // ignore
        }
        this.directPeerConns.delete(peerId);
      }
    }
    const seq = this.sessionSeq;
    for (const peerId of validPeers) {
      if (selfId < peerId && !this.directPeerConns.has(peerId)) {
        try {
          const directConn = this.peer.connect(peerId, {
            reliable: false,
            serialization: 'json',
            metadata: { channel: 'p2p-mesh' },
          });
          this.bindDirectPeerConn(peerId, directConn, seq);
        } catch {
          // fallback seamlessly to Host relay
        }
      }
    }
  }

  private teardownTransport(): void {
    this.sessionSeq++;
    this.playerStateSeq = 0;
    this.shootFxSeq = 0;
    this.worldSnapshotSeq = 0;
    this.lastRemotePlayerSeq.clear();
    this.recentShootFxSeqs.clear();
    this.lastWorldSnapshotSeq = 0;
    this.clearConnectTimer();
    this.clearHostWatchdog();
    this.clearDirectPeerMesh();
    this.pendingGuestFastOpener = null;

    if (this.hostRoom) {
      for (const guest of this.hostRoom.guests.values()) {
        try {
          guest.conn.close();
        } catch {
          // ignore
        }
        if (guest.fastConn) {
          try {
            guest.fastConn.close();
          } catch {
            // ignore
          }
        }
      }
      this.hostRoom.guests.clear();
      this.hostRoom = null;
    }

    for (const link of this.hostRelayLinks.values()) {
      link.open = false;
    }
    this.hostRelayLinks.clear();

    if (this.hostRelayWs) {
      try {
        this.hostRelayWs.close();
      } catch {
        // ignore
      }
      this.hostRelayWs = null;
    }

    if (this.guestRelayWs) {
      try {
        this.guestRelayWs.close();
      } catch {
        // ignore
      }
      this.guestRelayWs = null;
    }

    if (this.guestFastConn) {
      try {
        this.guestFastConn.close();
      } catch {
        // ignore
      }
      this.guestFastConn = null;
    }

    if (this.guestConn) {
      try {
        this.guestConn.close();
      } catch {
        // ignore
      }
      this.guestConn = null;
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

  private makePeer(id?: string): Peer {
    const opts = {
      debug: 0,
      secure: true,
      config: {
        iceServers: RTC_ICE_SERVERS,
        iceCandidatePoolSize: 10,
      },
    };
    return id ? new Peer(id, opts) : new Peer(opts);
  }

  private flushConnQueue(conn: GuestTransportLink): void {
    const queued = this.pendingConnQueues.get(conn);
    if (!queued || queued.length === 0 || !conn.open) return;
    this.pendingConnQueues.delete(conn);
    for (const msg of queued) {
      try {
        conn.send(msg);
      } catch {
        // ignore closed data channel errors
      }
    }
  }

  private sendToConn(conn: GuestTransportLink, msg: ServerToClientMsg | ClientToServerMsg): void {
    if (!conn.open) {
      let q = this.pendingConnQueues.get(conn);
      if (!q) {
        q = [];
        this.pendingConnQueues.set(conn, q);
      }
      if (q.length < 64) {
        q.push(msg);
      }
      return;
    }
    this.flushConnQueue(conn);
    try {
      conn.send(msg);
    } catch {
      // ignore closed data channel errors
    }
  }

  private sendFastOrReliable(
    reliableConn: GuestTransportLink,
    fastConn: DataConnection | undefined | null,
    msg: ServerToClientMsg | ClientToServerMsg
  ): void {
    const isFastMsg = FAST_MSG_TYPES.has(msg.type);
    const targetConn: GuestTransportLink =
      isFastMsg && fastConn && fastConn.open ? fastConn : reliableConn;
    if (isFastMsg) {
      if (!targetConn.open) return;
      const dc = (targetConn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
      const buffered = dc ? dc.bufferedAmount : (targetConn.getBufferedAmount?.() ?? 0);
      if (shouldDropFastFrameForBackpressure(buffered, FAST_CHANNEL_MAX_BUFFERED_BYTES)) {
        return;
      }
      try {
        targetConn.send(msg);
      } catch {
        // ignore closed data channel errors
      }
      return;
    }
    this.sendToConn(reliableConn, msg);
  }

  public getTransportPressure(): { usingRelay: boolean; maxBufferedBytes: number } {
    let usingRelay = false;
    let maxBufferedBytes = 0;

    if (this.hostRoom) {
      for (const guest of this.hostRoom.guests.values()) {
        if (guest.conn.isRelay) {
          usingRelay = true;
        }
        const fastDc = (guest.fastConn as unknown as { dataChannel?: RTCDataChannel } | undefined)?.dataChannel;
        const reliableDc = (guest.conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
        const buffered =
          fastDc && guest.fastConn?.open
            ? fastDc.bufferedAmount
            : reliableDc
              ? reliableDc.bufferedAmount
              : (guest.conn.getBufferedAmount?.() ?? 0);
        if (buffered > maxBufferedBytes) maxBufferedBytes = buffered;
      }
      if (usingRelay && this.hostRelayWs && this.hostRelayWs.readyState === WebSocket.OPEN) {
        if (this.hostRelayWs.bufferedAmount > maxBufferedBytes) {
          maxBufferedBytes = this.hostRelayWs.bufferedAmount;
        }
      }
      return { usingRelay, maxBufferedBytes };
    }

    if (this.guestConn?.isRelay) {
      usingRelay = true;
    }
    const fastDc = (this.guestFastConn as unknown as { dataChannel?: RTCDataChannel } | undefined)?.dataChannel;
    const reliableDc = (this.guestConn as unknown as { dataChannel?: RTCDataChannel } | null)?.dataChannel;
    const guestBuffered =
      fastDc && this.guestFastConn?.open
        ? fastDc.bufferedAmount
        : reliableDc
          ? reliableDc.bufferedAmount
          : (this.guestConn?.getBufferedAmount?.() ?? this.guestRelayWs?.bufferedAmount ?? 0);
    if (guestBuffered > maxBufferedBytes) maxBufferedBytes = guestBuffered;
    return { usingRelay, maxBufferedBytes };
  }

  // ==================== HOST EMBEDDED ROOM ROUTER ====================

  private getHostRoomPlayers(room: HostRoomState): MultiplayerPlayerSummary[] {
    const list: MultiplayerPlayerSummary[] = [{ ...room.hostPlayer }];
    for (const guest of room.guests.values()) {
      list.push({ ...guest.player });
    }
    return list.sort((a, b) => a.slotIndex - b.slotIndex);
  }

  private assignNextHostSlot(room: HostRoomState): number {
    const used = new Set<number>([room.hostPlayer.slotIndex]);
    for (const g of room.guests.values()) {
      used.add(g.player.slotIndex);
    }
    for (let s = 0; s < MAX_PLAYERS_PER_ROOM; s++) {
      if (!used.has(s)) return s;
    }
    return used.size;
  }

  private hostBroadcastRoomState(room: HostRoomState): void {
    const players = this.getHostRoomPlayers(room);
    // Update local host lobby state directly
    this.handleServerMessage({
      type: 'room:state',
      roomCode: room.code,
      selfId: room.hostId,
      inGame: room.inGame,
      pausedBy: room.pausedBy,
      players,
      hostUpdate: GAME_UPDATE_NUMBER,
    });
    // Send tailored room:state to each guest with their own selfId
    for (const guest of room.guests.values()) {
      this.sendToConn(guest.conn, {
        type: 'room:state',
        roomCode: room.code,
        selfId: guest.id,
        inGame: room.inGame,
        pausedBy: room.pausedBy,
        players,
        hostUpdate: GAME_UPDATE_NUMBER,
      });
    }
  }

  private hostBroadcast(room: HostRoomState, msg: ServerToClientMsg, excludeId?: string): void {
    if (excludeId !== room.hostId) {
      this.handleServerMessage(msg);
    }
    let hasRelayTargets = false;
    for (const guest of room.guests.values()) {
      if (excludeId && guest.id === excludeId) continue;
      if (guest.conn.isRelay) {
        hasRelayTargets = true;
        continue;
      }
      this.sendFastOrReliable(guest.conn, guest.fastConn, msg);
    }
    if (hasRelayTargets && this.hostRelayWs && this.hostRelayWs.readyState === WebSocket.OPEN) {
      const isFastMsg = FAST_MSG_TYPES.has(msg.type);
      if (
        isFastMsg &&
        shouldDropFastFrameForBackpressure(this.hostRelayWs.bufferedAmount, FAST_CHANNEL_MAX_BUFFERED_BYTES)
      ) {
        return;
      }
      const frame: RelayEnvelope = {
        type: 'relay:broadcast',
        ...(excludeId ? { excludeGuestId: excludeId } : {}),
        payload: msg,
      };
      try {
        this.hostRelayWs.send(JSON.stringify(frame));
      } catch {
        // ignore closed socket errors
      }
    }
  }

  private hostCheckTeamMissionFailed(room: HostRoomState): void {
    if (!room.inGame || room.missionEnded) return;
    let hasAdminInRoom = isAdminDeveloper(room.hostPlayer.name);
    let anyStanding =
      room.hostPlayer.alive && !room.hostPlayer.downed && room.hostPlayer.hp > 0;
    for (const guest of room.guests.values()) {
      if (isAdminDeveloper(guest.player.name)) {
        hasAdminInRoom = true;
      }
      if (guest.player.alive && !guest.player.downed && guest.player.hp > 0) {
        anyStanding = true;
      }
    }
    if (!anyStanding) {
      // Give the Admin Developer a Last Stand option to revive or fail before ending the mission
      if (hasAdminInRoom) return;
      room.missionEnded = true;
      room.pausedBy = null;
      this.hostBroadcast(room, {
        type: 'match:mission_failed',
        reason: 'All SWAT officers are down!',
      });
      this.hostBroadcastRoomState(room);
    }
  }

  private hostRemoveGuest(room: HostRoomState, guestId: string): void {
    const existing = room.guests.get(guestId);
    if (!existing) return;
    if (existing.fastConn) {
      try {
        existing.fastConn.close();
      } catch {
        // ignore
      }
    }
    room.guests.delete(guestId);
    if (room.pausedBy?.id === guestId) {
      room.pausedBy = null;
      this.hostBroadcast(room, { type: 'match:pause', paused: false, pausedBy: null });
    }
    this.hostBroadcastRoomState(room);
    this.hostCheckTeamMissionFailed(room);
  }

  private hostHandleClientMessage(room: HostRoomState, senderId: string, msg: ClientToServerMsg): void {
    const isSenderHost = senderId === room.hostId;
    const senderPlayer = isSenderHost ? room.hostPlayer : room.guests.get(senderId)?.player;
    if (!senderPlayer) return;

    if (msg.type === 'room:leave') {
      if (!isSenderHost) {
        const guest = room.guests.get(senderId);
        this.hostRemoveGuest(room, senderId);
        try {
          guest?.conn.close();
        } catch {
          // ignore
        }
      }
      return;
    }

    if (msg.type === 'room:ready') {
      senderPlayer.ready = Boolean(msg.ready);
      this.hostBroadcastRoomState(room);
      return;
    }

    if (msg.type === 'room:title') {
      const cleanTitles = sanitizePlayerTitles(msg.titleIds, msg.titleId);
      senderPlayer.titleIds = cleanTitles;
      senderPlayer.titleId = cleanTitles[0] ?? null;
      this.hostBroadcastRoomState(room);
      return;
    }

    if (msg.type === 'match:start') {
      if (!isSenderHost) return;
      room.inGame = true;
      room.missionEnded = false;
      room.pausedBy = null;
      room.objectiveClaimedWave = 0;

      const resetSummary = (p: MultiplayerPlayerSummary) => {
        p.alive = true;
        p.downed = false;
        p.hp = 100;
        p.maxHp = 100;
        p.kills = 0;
        p.headshots = 0;
        p.credits = 200;
        p.score = 0;
      };
      resetSummary(room.hostPlayer);
      for (const g of room.guests.values()) {
        resetSummary(g.player);
      }

      const players = this.getHostRoomPlayers(room);
      this.hostBroadcast(room, {
        type: 'match:started',
        roomCode: room.code,
        pausedBy: null,
        players,
      });
      this.hostBroadcastRoomState(room);
      return;
    }

    if (msg.type === 'match:return_lobby') {
      if (!isSenderHost) return;
      room.inGame = false;
      room.missionEnded = false;
      room.pausedBy = null;
      const players = this.getHostRoomPlayers(room);
      this.hostBroadcast(room, {
        type: 'match:lobby',
        roomCode: room.code,
        pausedBy: null,
        players,
      });
      this.hostBroadcastRoomState(room);
      return;
    }

    if (msg.type === 'match:pause') {
      if (!room.inGame || room.missionEnded) return;
      if (msg.paused) {
        if (!room.pausedBy) {
          room.pausedBy = { id: senderId, name: senderPlayer.name };
        }
      } else if (room.pausedBy && (room.pausedBy.id === senderId || isSenderHost)) {
        room.pausedBy = null;
      }
      this.hostBroadcast(room, {
        type: 'match:pause',
        paused: Boolean(room.pausedBy),
        pausedBy: room.pausedBy,
      });
      this.hostBroadcastRoomState(room);
      return;
    }

    if (msg.type === 'player:state' && msg.state && typeof msg.state === 'object') {
      const s = msg.state;
      const incomingSeq = typeof s.seq === 'number' && Number.isFinite(s.seq) ? Math.floor(s.seq) : undefined;
      const senderGuest = !isSenderHost ? room.guests.get(senderId) : undefined;
      if (
        incomingSeq !== undefined &&
        senderGuest &&
        senderGuest.lastPlayerStateSeq !== undefined &&
        incomingSeq <= senderGuest.lastPlayerStateSeq &&
        senderGuest.lastPlayerStateSeq - incomingSeq < 5000
      ) {
        return;
      }
      if (incomingSeq !== undefined && senderGuest) {
        senderGuest.lastPlayerStateSeq = incomingSeq;
      }
      const weapon = (VALID_WEAPONS.has(s.weapon) ? s.weapon : 'p17') as WeaponId;
      const camoId = (
        typeof s.camoId === 'string' && VALID_CAMOS.has(s.camoId) ? s.camoId : 'default'
      ) as CamoId;
      const armorId = (VALID_ARMORS.has(s.armorId) ? s.armorId : 'tier0') as
        | 'tier0'
        | 'tier1'
        | 'tier2'
        | 'tier3'
        | 'tier4'
        | 'tier5'
        | 'tier6'
        | 'tier7';
      const hp = clampNum(s.hp, 0, 10000, 100);
      const maxHp = clampNum(s.maxHp, 1, 10000, 100);
      const downed = Boolean(s.downed);
      const kills = Math.floor(clampNum(s.kills, 0, 1_000_000, 0));
      const headshots = Math.floor(clampNum(s.headshots, 0, 1_000_000, 0));
      const credits = Math.floor(clampNum(s.credits, 0, 100_000_000, 0));
      const score = Math.floor(clampNum(s.score, 0, 1_000_000_000, 0));

      senderPlayer.hp = hp;
      senderPlayer.maxHp = maxHp;
      senderPlayer.downed = downed;
      senderPlayer.alive = hp > 0 && !downed;
      senderPlayer.weapon = weapon;
      senderPlayer.kills = kills;
      senderPlayer.headshots = headshots;
      senderPlayer.credits = credits;
      senderPlayer.score = score;

      this.hostBroadcast(
        room,
        {
          type: 'player:state',
          state: {
            id: senderId,
            ...(incomingSeq !== undefined ? { seq: incomingSeq } : {}),
            x: clampNum(s.x, -120, 120, 0),
            y: clampNum(s.y, -2, 80, 0),
            z: clampNum(s.z, -120, 120, 12),
            ...(typeof s.vx === 'number' && Number.isFinite(s.vx) ? { vx: clampNum(s.vx, -30, 30, 0) } : {}),
            ...(typeof s.vy === 'number' && Number.isFinite(s.vy) ? { vy: clampNum(s.vy, -30, 30, 0) } : {}),
            ...(typeof s.vz === 'number' && Number.isFinite(s.vz) ? { vz: clampNum(s.vz, -30, 30, 0) } : {}),
            yaw: clampNum(s.yaw, -100, 100, 0),
            pitch: clampNum(s.pitch, -2, 2, 0),
            weapon,
            camoId,
            armorId,
            hp,
            maxHp,
            downed,
            walking: Boolean(s.walking),
            reloading: Boolean(s.reloading),
            melee: Boolean(s.melee),
            gender: s.gender === 'female' ? 'female' : 'male',
            kills,
            headshots,
            credits,
            score,
          },
        },
        senderId
      );
      this.hostCheckTeamMissionFailed(room);
      return;
    }

    if (msg.type === 'combat:shoot_fx' && msg.fx) {
      const fx = msg.fx;
      if (!Array.isArray(fx.start) || !Array.isArray(fx.end)) return;
      const fxSeq = typeof fx.seq === 'number' && Number.isFinite(fx.seq) ? Math.floor(fx.seq) : undefined;
      this.hostBroadcast(
        room,
        {
          type: 'combat:shoot_fx',
          fromId: senderId,
          fx: {
            ...(fxSeq !== undefined ? { seq: fxSeq } : {}),
            fromId: senderId,
            kind: fx.kind,
            start: [
              clampNum(fx.start[0], -120, 120, 0),
              clampNum(fx.start[1], -10, 80, 1),
              clampNum(fx.start[2], -120, 120, 0),
            ],
            end: [
              clampNum(fx.end[0], -120, 120, 0),
              clampNum(fx.end[1], -10, 80, 1),
              clampNum(fx.end[2], -120, 120, 0),
            ],
            color: clampNum(fx.color, 0, 0xffffff, 0xfde047),
            radius: fx.radius !== undefined ? clampNum(fx.radius, 0.1, 30, 5) : undefined,
            charge: fx.charge !== undefined ? clampNum(fx.charge, 0, 1, 0.5) : undefined,
            turretId: typeof fx.turretId === 'string' ? fx.turretId.slice(0, 48) : undefined,
          },
        },
        senderId
      );
      return;
    }

    if (msg.type === 'combat:zombie_died') {
      if (!isSenderHost) return;
      this.hostBroadcast(
        room,
        {
          type: 'combat:zombie_died',
          zombieId: Math.floor(clampNum(msg.zombieId, 0, 1e9, 0)),
          isHeadshot: Boolean(msg.isHeadshot),
          isExplosion: Boolean(msg.isExplosion),
          fromX: clampNum(msg.fromX, -120, 120, 0),
          fromZ: clampNum(msg.fromZ, -120, 120, 0),
        },
        room.hostId
      );
      return;
    }

    if (msg.type === 'combat:hit_zombie') {
      if (isSenderHost || !Array.isArray(msg.hitPt)) return;
      const kb: [number, number] | undefined =
        Array.isArray(msg.knockback) && msg.knockback.length >= 2
          ? [clampNum(msg.knockback[0], -25, 25, 0), clampNum(msg.knockback[1], -25, 25, 0)]
          : undefined;
      this.handleServerMessage({
        type: 'combat:hit_zombie',
        fromId: senderId,
        zombieId: Math.floor(clampNum(msg.zombieId, 0, 1e9, 0)),
        dmg: Math.round(clampNum(msg.dmg, 1, 5_000_000, 10)),
        isHeadshot: Boolean(msg.isHeadshot),
        hitPt: [
          clampNum(msg.hitPt[0], -120, 120, 0),
          clampNum(msg.hitPt[1], -5, 80, 1),
          clampNum(msg.hitPt[2], -120, 120, 0),
        ],
        ammoMod: msg.ammoMod,
        knockback: kb,
      });
      return;
    }

    if (msg.type === 'combat:explosion_req') {
      if (isSenderHost || !Array.isArray(msg.pos)) return;
      this.handleServerMessage({
        type: 'combat:explosion_req',
        fromId: senderId,
        pos: [
          clampNum(msg.pos[0], -120, 120, 0),
          clampNum(msg.pos[1], -5, 80, 1),
          clampNum(msg.pos[2], -120, 120, 0),
        ],
        radius: clampNum(msg.radius, 1, 30, 8),
        maxDamage: Math.round(clampNum(msg.maxDamage, 1, 5_000_000, 300)),
        colorHex: clampNum(msg.colorHex, 0, 0xffffff, 0xf97316),
        empStun: Boolean(msg.empStun),
      });
      return;
    }

    if (msg.type === 'combat:reward') {
      if (!isSenderHost) return;
      const target = room.guests.get(msg.targetId);
      if (!target) return;
      this.sendToConn(target.conn, {
        type: 'combat:reward',
        credits: Math.round(clampNum(msg.credits, 0, 100000, 0)),
        score: Math.round(clampNum(msg.score, 0, 500000, 0)),
        isKill: Boolean(msg.isKill),
        isHeadshot: Boolean(msg.isHeadshot),
        isClose: Boolean(msg.isClose),
      });
      return;
    }

    if (msg.type === 'combat:team_credit') {
      if (!isSenderHost) return;
      const credits = Math.round(clampNum(msg.credits, 0, 100000, 0));
      if (credits <= 0) return;
      for (const guest of room.guests.values()) {
        if (msg.excludeId && guest.id === msg.excludeId) continue;
        this.sendToConn(guest.conn, {
          type: 'combat:team_credit',
          credits,
          fromKillerName: msg.fromKillerName,
          isBoss: msg.isBoss,
          bossName: msg.bossName,
        });
      }
      return;
    }

    if (msg.type === 'combat:acid_spit') {
      if (!isSenderHost) return;
      if (!Array.isArray(msg.start) || !Array.isArray(msg.vel)) return;
      this.hostBroadcast(
        room,
        {
          type: 'combat:acid_spit',
          start: [
            clampNum(msg.start[0], -150, 150, 0),
            clampNum(msg.start[1], -10, 80, 1.5),
            clampNum(msg.start[2], -150, 150, 0),
          ],
          vel: [
            clampNum(msg.vel[0], -80, 80, 0),
            clampNum(msg.vel[1], -80, 80, 0),
            clampNum(msg.vel[2], -80, 80, 0),
          ],
        },
        room.hostId
      );
      return;
    }

    if (msg.type === 'player:damage') {
      if (!isSenderHost) return;
      const target = room.guests.get(msg.targetId);
      if (!target) return;
      this.sendToConn(target.conn, {
        type: 'player:damage',
        dmg: Math.round(clampNum(msg.dmg, 1, 5000, 10)),
        sx: clampNum(msg.sx, -120, 120, 0),
        sz: clampNum(msg.sz, -120, 120, 0),
      });
      return;
    }

    if (msg.type === 'player:revive_tick') {
      if (msg.targetId === senderId) return;
      const payload: ServerToClientMsg = {
        type: 'player:revive_tick',
        fromId: senderId,
        fromName: senderPlayer.name,
        targetId: msg.targetId,
        progress: clampNum(msg.progress, 0, 1, 0),
        complete: Boolean(msg.complete),
      };
      if (msg.targetId === room.hostId) {
        this.handleServerMessage(payload);
      } else {
        const target = room.guests.get(msg.targetId);
        if (target) this.sendToConn(target.conn, payload);
      }
      return;
    }

    if (msg.type === 'door:action') {
      this.handleServerMessage({
        type: 'door:action',
        fromId: senderId,
        doorIdx: Math.floor(clampNum(msg.doorIdx, 0, 500, 0)),
        action: msg.action === 'upgrade' ? 'upgrade' : 'toggle',
      });
      return;
    }

    if (msg.type === 'wave:rush') {
      this.handleServerMessage({ type: 'wave:rush', fromId: senderId });
      return;
    }

    if (msg.type === 'pickup:claim') {
      this.handleServerMessage({
        type: 'pickup:claim',
        fromId: senderId,
        pickupId: Math.floor(clampNum(msg.pickupId, 0, 1e9, 0)),
      });
      return;
    }

    if (msg.type === 'pickup:granted') {
      if (!isSenderHost || !VALID_PICKUPS.has(msg.kind)) return;
      if (msg.targetId === 'all') {
        this.hostBroadcast(room, { type: 'pickup:granted', kind: msg.kind }, room.hostId);
      } else {
        const target = room.guests.get(msg.targetId);
        if (target) this.sendToConn(target.conn, { type: 'pickup:granted', kind: msg.kind });
      }
      return;
    }

    if (msg.type === 'admin:grant_player' && msg.gift && typeof msg.gift === 'object') {
      if (!isAdminDeveloper(senderPlayer.name)) return;
      const g = msg.gift;
      let sanitizedGift: AdminPlayerGiftPayload | null = null;
      if (g.kind === 'credits') {
        sanitizedGift = { kind: 'credits', amount: Math.round(clampNum(g.amount, -100_000_000, 100_000_000, 0)) };
      } else if (g.kind === 'score') {
        sanitizedGift = { kind: 'score', amount: Math.round(clampNum(g.amount, -100_000_000, 100_000_000, 0)) };
      } else if (g.kind === 'god_mode') {
        sanitizedGift = { kind: 'god_mode', enabled: Boolean(g.enabled) };
      } else if (g.kind === 'flight') {
        sanitizedGift = { kind: 'flight', enabled: Boolean(g.enabled) };
      } else if (g.kind === 'speed') {
        sanitizedGift = { kind: 'speed', mult: clampNum(g.mult, 1, 15, 1) };
      } else if (g.kind === 'zero_cooldowns') {
        sanitizedGift = { kind: 'zero_cooldowns', enabled: Boolean(g.enabled) };
      } else if (g.kind === 'infinite_ammo') {
        sanitizedGift = { kind: 'infinite_ammo', enabled: Boolean(g.enabled) };
      } else if (g.kind === 'one_hit_kill') {
        sanitizedGift = { kind: 'one_hit_kill', enabled: Boolean(g.enabled) };
      } else if (
        g.kind === 'heal_revive' ||
        g.kind === 'max_gear' ||
        g.kind === 'godlike_bundle' ||
        g.kind === 'revoke_powers'
      ) {
        sanitizedGift = { kind: g.kind };
      } else if (g.kind === 'powerup' && VALID_PICKUPS.has(g.powerup)) {
        sanitizedGift = { kind: 'powerup', powerup: g.powerup };
      }
      if (!sanitizedGift) return;

      const outMsg: ServerToClientMsg = {
        type: 'admin:grant_player',
        fromName: senderPlayer.name,
        gift: sanitizedGift,
      };
      const isReviveGift =
        sanitizedGift.kind === 'heal_revive' ||
        sanitizedGift.kind === 'godlike_bundle' ||
        (sanitizedGift.kind === 'god_mode' && sanitizedGift.enabled);
      const markRevived = (p: MultiplayerPlayerSummary) => {
        if (!isReviveGift) return;
        p.downed = false;
        p.alive = true;
        p.hp = Math.max(100, p.maxHp);
      };
      if (msg.targetId === 'all') {
        markRevived(room.hostPlayer);
        for (const g of room.guests.values()) markRevived(g.player);
        this.hostBroadcast(room, outMsg);
      } else if (msg.targetId === 'teammates') {
        if (senderId !== room.hostId) markRevived(room.hostPlayer);
        for (const g of room.guests.values()) {
          if (g.id !== senderId) markRevived(g.player);
        }
        this.hostBroadcast(room, outMsg, senderId);
      } else if (msg.targetId === room.hostId) {
        markRevived(room.hostPlayer);
        this.handleServerMessage(outMsg);
      } else {
        const target = room.guests.get(msg.targetId);
        if (target) {
          markRevived(target.player);
          this.sendToConn(target.conn, outMsg);
        }
      }
      if (isReviveGift) {
        this.hostBroadcastRoomState(room);
      }
      return;
    }

    if (msg.type === 'admin:world_action' && msg.action && typeof msg.action === 'object') {
      if (!isAdminDeveloper(senderPlayer.name)) return;
      const a = msg.action;
      let sanitizedAction: AdminWorldActionPayload | null = null;
      if (a.kind === 'jump_wave') {
        sanitizedAction = { kind: 'jump_wave', wave: Math.round(clampNum(a.wave, 1, 9999, 1)) };
      } else if (a.kind === 'switch_map') {
        sanitizedAction = {
          kind: 'switch_map',
          mapStage:
            a.mapStage === 7
              ? 7
              : a.mapStage === 6
                ? 6
                : a.mapStage === 5
                  ? 5
                  : a.mapStage === 4
                    ? 4
                    : a.mapStage === 3
                      ? 3
                      : a.mapStage === 2
                        ? 2
                        : 1,
        };
      } else if (a.kind === 'repair_doors' || a.kind === 'nuke') {
        sanitizedAction = { kind: a.kind };
      } else if (a.kind === 'fail_mission') {
        if (!room.inGame || room.missionEnded) return;
        room.missionEnded = true;
        room.pausedBy = null;
        this.hostBroadcast(room, {
          type: 'match:mission_failed',
          reason: `All SWAT officers are down! (${senderPlayer.name} ended the mission)`,
        });
        this.hostBroadcastRoomState(room);
        return;
      } else if (a.kind === 'kill_all') {
        sanitizedAction = { kind: 'kill_all', clearWaveQueue: Boolean(a.clearWaveQueue) };
      } else if (a.kind === 'freeze_zombies') {
        sanitizedAction = { kind: 'freeze_zombies', enabled: Boolean(a.enabled) };
      } else if (a.kind === 'random_event') {
        const cleanEventId =
          typeof a.eventId === 'string' && a.eventId in RANDOM_EVENTS ? (a.eventId as RandomEventId) : undefined;
        sanitizedAction = { kind: 'random_event', eventId: cleanEventId };
      } else if (a.kind === 'spawn_zombie' && typeof a.zombieType === 'string' && a.zombieType in ZOMBIE_TYPES) {
        sanitizedAction = {
          kind: 'spawn_zombie',
          zombieType: a.zombieType as ZombieTypeKey,
          count: Math.round(clampNum(a.count, 1, 20, 1)),
        };
      }
      if (!sanitizedAction) return;
      this.handleServerMessage({
        type: 'admin:world_action',
        fromName: senderPlayer.name,
        action: sanitizedAction,
      });
      return;
    }

    if (msg.type === 'coop:time_freeze') {
      if (!room.inGame || room.missionEnded) return;
      const duration = clampNum(msg.duration, 0.5, 20, 5);
      this.hostBroadcast(
        room,
        {
          type: 'coop:time_freeze',
          fromId: senderId,
          fromName: senderPlayer.name,
          duration,
        },
        senderId
      );
      return;
    }

    if (msg.type === 'deploy:placed') {
      const stage =
        msg.mapStage === 7
          ? 7
          : msg.mapStage === 6
            ? 6
            : msg.mapStage === 5
              ? 5
              : msg.mapStage === 4
                ? 4
                : msg.mapStage === 3
                  ? 3
                  : msg.mapStage === 2
                    ? 2
                    : 1;
      const cleanId =
        typeof msg.id === 'string' && msg.id.trim().length > 0
          ? msg.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
          : undefined;
      this.hostBroadcast(
        room,
        {
          type: 'deploy:placed',
          fromId: senderId,
          id: cleanId,
          kind: sanitizeDeployableKind(msg.kind),
          x: clampNum(msg.x, -120, 120, 0),
          z: clampNum(msg.z, -120, 120, 0),
          ry: clampNum(msg.ry, -Math.PI * 2, Math.PI * 2, 0),
          mapStage: stage,
        },
        senderId
      );
      return;
    }

    if (msg.type === 'deploy:removed') {
      const cleanId =
        typeof msg.id === 'string' ? msg.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
      if (!cleanId) return;
      this.hostBroadcast(
        room,
        {
          type: 'deploy:removed',
          fromId: senderId,
          id: cleanId,
          kind: sanitizeDeployableKind(msg.kind),
        },
        senderId
      );
      return;
    }

    if (msg.type === 'deploy:repair') {
      const cleanId = typeof msg.id === 'string' ? msg.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
      if (!cleanId) return;
      this.hostBroadcast(room, { type: 'deploy:repair', fromId: senderId, id: cleanId, kind: 'barricade' }, senderId);
      return;
    }

    if (msg.type === 'objective:claim') {
      if (!room.inGame || room.missionEnded) return;
      const wave = Math.floor(clampNum(msg.wave, 1, 100000, 0));
      if (wave <= room.objectiveClaimedWave) return;
      room.objectiveClaimedWave = wave;
      this.hostBroadcast(room, {
        type: 'objective:won',
        wave,
        winnerId: senderId,
        winnerName: senderPlayer.name,
      });
      return;
    }

    if (msg.type === 'coop:ammo_bought') {
      const buyerName =
        typeof msg.buyerName === 'string' && msg.buyerName.trim()
          ? msg.buyerName.trim().slice(0, 16)
          : senderPlayer.name;
      this.hostBroadcast(
        room,
        {
          type: 'coop:ammo_share',
          fromId: senderId,
          buyerName,
        },
        senderId
      );
      return;
    }

    if (msg.type === 'coop:player_loadout' && msg.loadout && typeof msg.loadout === 'object') {
      if (isSenderHost) return;
      this.handleServerMessage({
        type: 'coop:player_loadout',
        fromId: senderId,
        loadout: msg.loadout,
        restored: Boolean(msg.restored),
      });
      return;
    }

    if (msg.type === 'coop:restore_player' && msg.loadout && typeof msg.loadout === 'object') {
      if (!isSenderHost) return;
      const target = room.guests.get(msg.targetId);
      if (target) {
        this.sendToConn(target.conn, {
          type: 'coop:restore_player',
          loadout: msg.loadout,
        });
      }
      return;
    }

    if (msg.type === 'coop:chat') {
      const text = sanitizeChatText(msg.text);
      if (!text) return;
      const cleanClientId =
        typeof msg.clientMsgId === 'string' && msg.clientMsgId.trim()
          ? msg.clientMsgId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)
          : '';
      const chatMsg: CoopChatMessage = {
        id:
          cleanClientId ||
          `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        senderId,
        senderName: senderPlayer.name,
        badgeColor: senderPlayer.badgeColor,
        isHost: isSenderHost,
        text,
        timestamp: Date.now(),
      };
      room.chatHistory = appendChatMessageIdempotent(room.chatHistory, chatMsg);
      this.hostBroadcast(room, { type: 'coop:chat', message: chatMsg });
      return;
    }

    if (msg.type === 'world:snapshot' && msg.snapshot) {
      if (!isSenderHost) return;
      const snapWithSeq =
        typeof msg.snapshot.seq === 'number'
          ? msg.snapshot
          : { ...msg.snapshot, seq: ++this.worldSnapshotSeq };
      this.hostBroadcast(room, { type: 'world:snapshot', snapshot: snapWithSeq }, room.hostId);
    }
  }

  // ==================== SHARED MESSAGE HANDLER ====================

  private handleServerMessage(msg: ServerToClientMsg): void {
    if (msg.type === 'welcome') {
      this.lastRemotePlayerSeq.clear();
      this.recentShootFxSeqs.clear();
      this.lastWorldSnapshotSeq = 0;
      this.state = { ...this.state, selfId: msg.selfId, connected: true, connecting: false };
      this.emitLobby();
      return;
    }

    if (msg.type === 'room:error') {
      if (
        msg.reasonCode === 'version_mismatch' &&
        typeof msg.requiredUpdate === 'number' &&
        msg.requiredUpdate > GAME_UPDATE_NUMBER
      ) {
        reportVersionMismatchHint({
          requiredUpdate: msg.requiredUpdate,
          source: 'coop_host',
          customMessage: msg.message,
        });
      }
      this.state = { ...this.state, connecting: false, error: msg.message };
      this.emitLobby();
      return;
    }

    if (msg.type === 'room:state') {
      if (
        !this.hostRoom &&
        typeof msg.hostUpdate === 'number' &&
        msg.hostUpdate > GAME_UPDATE_NUMBER
      ) {
        reportVersionMismatchHint({
          requiredUpdate: msg.hostUpdate,
          source: 'coop_host',
        });
      }
      const me = msg.players.find((p) => p.id === msg.selfId);
      this.state = {
        ...this.state,
        connected: true,
        connecting: false,
        roomCode: msg.roomCode,
        selfId: msg.selfId,
        isHost: Boolean(me?.isHost),
        inGame: msg.inGame,
        pausedBy: msg.pausedBy ?? null,
        players: msg.players,
        error: null,
      };
      // Open secondary fast WebRTC channel only AFTER initial room:state confirms join
      if (!this.hostRoom && this.guestConn && !this.guestConn.isRelay && this.pendingGuestFastOpener) {
        const openFast = this.pendingGuestFastOpener;
        this.pendingGuestFastOpener = null;
        openFast();
      }
      this.syncDirectPeerMesh(msg.players, msg.inGame);
      this.emitLobby();
      return;
    }

    if (msg.type === 'match:started') {
      this.lastRemotePlayerSeq.clear();
      this.recentShootFxSeqs.clear();
      this.lastWorldSnapshotSeq = 0;
      const selfId = this.state.selfId;
      const me = msg.players.find((p) => p.id === selfId);
      this.state = {
        ...this.state,
        roomCode: msg.roomCode,
        isHost: Boolean(me?.isHost),
        inGame: true,
        pausedBy: msg.pausedBy ?? null,
        players: msg.players,
        error: null,
      };
      this.syncDirectPeerMesh(msg.players, true);
      this.emitLobby();
      this.onGameMsg(msg);
      return;
    }

    if (msg.type === 'match:lobby') {
      this.lastRemotePlayerSeq.clear();
      this.recentShootFxSeqs.clear();
      this.lastWorldSnapshotSeq = 0;
      this.clearDirectPeerMesh();
      const selfId = this.state.selfId;
      const me = msg.players.find((p) => p.id === selfId);
      this.state = {
        ...this.state,
        roomCode: msg.roomCode,
        isHost: Boolean(me?.isHost),
        inGame: false,
        pausedBy: null,
        players: msg.players,
      };
      this.emitLobby();
      this.onGameMsg(msg);
      return;
    }

    if (msg.type === 'match:pause') {
      this.state = {
        ...this.state,
        pausedBy: msg.paused ? msg.pausedBy : null,
      };
      this.emitLobby();
      this.onGameMsg(msg);
      return;
    }

    if (msg.type === 'player:state') {
      const incomingSeq = msg.state.seq;
      if (typeof incomingSeq === 'number' && Number.isFinite(incomingSeq)) {
        const prev = this.lastRemotePlayerSeq.get(msg.state.id);
        if (prev !== undefined && incomingSeq <= prev && prev - incomingSeq < 5000) {
          return;
        }
        this.lastRemotePlayerSeq.set(msg.state.id, incomingSeq);
      }
      this.onGameMsg(msg);
      return;
    }

    if (msg.type === 'world:snapshot') {
      const incomingSeq = msg.snapshot.seq;
      if (typeof incomingSeq === 'number' && Number.isFinite(incomingSeq)) {
        if (
          this.lastWorldSnapshotSeq > 0 &&
          incomingSeq <= this.lastWorldSnapshotSeq &&
          this.lastWorldSnapshotSeq - incomingSeq < 5000
        ) {
          return;
        }
        this.lastWorldSnapshotSeq = incomingSeq;
      }
      this.onGameMsg(msg);
      return;
    }

    if (msg.type === 'combat:shoot_fx' && msg.fx) {
      const fxSeq = msg.fx.seq;
      if (typeof fxSeq === 'number' && Number.isFinite(fxSeq)) {
        const sender = msg.fromId || msg.fx.fromId || '';
        if (sender) {
          let seen = this.recentShootFxSeqs.get(sender);
          if (!seen) {
            seen = [];
            this.recentShootFxSeqs.set(sender, seen);
          }
          if (seen.includes(fxSeq)) return;
          seen.push(fxSeq);
          if (seen.length > 24) seen.shift();
        }
      }
      this.onGameMsg(msg);
      return;
    }

    this.onGameMsg(msg);
  }

  // ==================== PUBLIC API ====================

  public send(msg: ClientToServerMsg): void {
    const outMsg: ClientToServerMsg =
      msg.type === 'player:state' && msg.state.seq === undefined
        ? { type: 'player:state', state: { ...msg.state, seq: ++this.playerStateSeq } }
        : msg.type === 'combat:shoot_fx' && msg.fx.seq === undefined
          ? { type: 'combat:shoot_fx', fx: { ...msg.fx, seq: ++this.shootFxSeq } }
          : msg;

    if (this.hostRoom) {
      this.hostHandleClientMessage(this.hostRoom, this.hostRoom.hostId, outMsg);
      return;
    }
    if (this.directPeerConns.size > 0 && this.state.selfId) {
      if (outMsg.type === 'player:state') {
        const directMsg: ServerToClientMsg = {
          type: 'player:state',
          state: { ...outMsg.state, id: this.state.selfId },
        };
        for (const conn of this.directPeerConns.values()) {
          if (!conn.open) continue;
          const dc = (conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
          if (dc && dc.bufferedAmount > FAST_CHANNEL_MAX_BUFFERED_BYTES) continue;
          try {
            conn.send(directMsg);
          } catch {
            // ignore
          }
        }
      } else if (outMsg.type === 'combat:shoot_fx') {
        const directFx: ServerToClientMsg = {
          type: 'combat:shoot_fx',
          fromId: this.state.selfId,
          fx: { ...outMsg.fx, fromId: this.state.selfId },
        };
        for (const conn of this.directPeerConns.values()) {
          if (!conn.open) continue;
          const dc = (conn as unknown as { dataChannel?: RTCDataChannel }).dataChannel;
          if (dc && dc.bufferedAmount > FAST_CHANNEL_MAX_BUFFERED_BYTES) continue;
          try {
            conn.send(directFx);
          } catch {
            // ignore
          }
        }
      }
    }
    if (this.guestConn && this.guestConn.open) {
      this.sendFastOrReliable(this.guestConn, this.guestFastConn, outMsg);
    }
  }

  private hostHandleGuestJoin(
    room: HostRoomState,
    guestId: string,
    conn: GuestTransportLink,
    msg: Extract<ClientToServerMsg, { type: 'room:join' }>
  ): void {
    if (room.inGame && room.missionEnded) {
      this.sendToConn(conn, {
        type: 'room:error',
        message: `Match in room "${room.code}" just ended. Wait for Host to return to lobby.`,
      });
      window.setTimeout(() => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }, 600);
      return;
    }
    if (room.guests.size + 1 >= MAX_PLAYERS_PER_ROOM && !room.guests.has(guestId)) {
      this.sendToConn(conn, {
        type: 'room:error',
        message: `Room "${room.code}" is full (4/4 SWAT players).`,
      });
      window.setTimeout(() => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }, 600);
      return;
    }

    const guestUpdate =
      typeof msg.gameUpdate === 'number' && Number.isFinite(msg.gameUpdate)
        ? Math.floor(msg.gameUpdate)
        : 0;
    if (guestUpdate !== GAME_UPDATE_NUMBER) {
      const guestLabel = guestUpdate > 0 ? `v.${guestUpdate}` : 'older build';
      const guestIsNewer = guestUpdate > GAME_UPDATE_NUMBER;
      const mismatchMessage = guestIsNewer
        ? `WRONG UPDATE — Host is on older Update #${GAME_UPDATE_NUMBER} (${GAME_VERSION_LABEL}), while you are on v.${guestUpdate}. Ask the Host to update their game.`
        : `WRONG UPDATE — You are not on the right update (${guestLabel}). This squad is running Update #${GAME_UPDATE_NUMBER} (${GAME_VERSION_LABEL}). Update or reload your game to join.`;
      this.sendToConn(conn, {
        type: 'room:error',
        reasonCode: 'version_mismatch',
        requiredUpdate: GAME_UPDATE_NUMBER,
        hostUpdate: GAME_UPDATE_NUMBER,
        message: mismatchMessage,
      });
      if (guestIsNewer) {
        reportVersionMismatchHint({
          requiredUpdate: guestUpdate,
          source: 'coop_guest',
          customMessage: `${sanitizeName(msg.name, 1)} tried to join on Update #${guestUpdate} (v.${guestUpdate}), which is newer than your Update #${GAME_UPDATE_NUMBER} (${GAME_VERSION_LABEL}). Update or reload your game so squadmates can join.`,
        });
      }
      window.setTimeout(() => {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }, 600);
      return;
    }

    const existing = room.guests.get(guestId);
    const slot = existing ? existing.player.slotIndex : this.assignNextHostSlot(room);
    const guestName = sanitizeName(msg.name, slot);
    const guestTitleIds = sanitizePlayerTitles(msg.titleIds, msg.titleId);
    const player: MultiplayerPlayerSummary = {
      id: guestId,
      name: guestName,
      titleId: guestTitleIds[0] ?? null,
      titleIds: guestTitleIds,
      slotIndex: slot,
      badgeColor: SWAT_BADGE_COLORS[slot % SWAT_BADGE_COLORS.length],
      isHost: false,
      ready: false,
      alive: true,
      downed: false,
      hp: 100,
      maxHp: 100,
      kills: 0,
      score: 0,
      weapon: 'p17',
    };
    room.guests.set(guestId, { id: guestId, conn, fastConn: existing?.fastConn, player });
    this.sendToConn(conn, { type: 'welcome', selfId: guestId });
    if (room.inGame) {
      const players = this.getHostRoomPlayers(room);
      // Guarantee guest receives room:state (inGame: true) and match:started BEFORE Host handleLobbyUpdate sends coop:restore_player & world:snapshot
      this.sendToConn(conn, {
        type: 'room:state',
        roomCode: room.code,
        selfId: guestId,
        inGame: true,
        pausedBy: room.pausedBy,
        players,
        hostUpdate: GAME_UPDATE_NUMBER,
      });
      this.sendToConn(conn, {
        type: 'match:started',
        roomCode: room.code,
        pausedBy: room.pausedBy,
        players,
      });
    }
    this.hostBroadcastRoomState(room);
    if (room.chatHistory.length > 0) {
      this.sendToConn(conn, {
        type: 'coop:chat_history',
        messages: room.chatHistory,
      });
    }
    const joinNotice: CoopChatMessage = {
      id: `sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: 'system',
      senderName: 'SYSTEM',
      badgeColor: 0x66bb6a,
      isSystem: true,
      text: `${player.name} joined the squad.`,
      timestamp: Date.now(),
    };
    room.chatHistory = appendChatMessageIdempotent(room.chatHistory, joinNotice);
    this.hostBroadcast(room, { type: 'coop:chat', message: joinNotice });
  }

  public createRoom(
    callsign: string,
    attempt = 0,
    options?: { startInGamePaused?: boolean; onRoomReady?: (roomCode: string) => void }
  ): void {
    if (this.disposed) return;
    const clean = sanitizeName(callsign, 0);
    this.setCallsign(clean);
    this.teardownTransport();

    const seq = this.sessionSeq;
    const code = generateRoomCode();
    const hostPeerId = `${PEER_ROOM_PREFIX}${code}`;
    const startInGamePaused = Boolean(options?.startInGamePaused);
    const wsUrl = resolveCoopWsUrl();
    let hostRelayReady = false;

    this.state = {
      ...this.state,
      connecting: true,
      connected: false,
      roomCode: null,
      isHost: false,
      inGame: false,
      pausedBy: null,
      players: [],
      error: null,
    };
    this.emitLobby();

    const ensureHostRoomInitialized = (resolvedHostId: string): HostRoomState => {
      if (this.hostRoom) return this.hostRoom;
      this.clearConnectTimer();
      const hostPlayer: MultiplayerPlayerSummary = {
        id: resolvedHostId,
        name: clean,
        titleId: this.selfTitleIds[0] ?? null,
        titleIds: [...this.selfTitleIds],
        slotIndex: 0,
        badgeColor: SWAT_BADGE_COLORS[0],
        isHost: true,
        ready: true,
        alive: true,
        downed: false,
        hp: 100,
        maxHp: 100,
        kills: 0,
        score: 0,
        weapon: 'p17',
      };
      const room: HostRoomState = {
        code,
        hostId: resolvedHostId,
        hostPlayer,
        inGame: startInGamePaused,
        missionEnded: false,
        pausedBy: startInGamePaused ? { id: resolvedHostId, name: clean } : null,
        objectiveClaimedWave: 0,
        guests: new Map(),
        chatHistory: [],
      };
      this.hostRoom = room;
      this.startHostWatchdog();
      this.hostBroadcastRoomState(room);
      options?.onRoomReady?.(code);
      return room;
    };

    // Open transparent /ws Relay Bridge alongside PeerJS so guests behind strict NAT / school firewalls join reliably
    if (wsUrl && typeof WebSocket !== 'undefined') {
      try {
        const ws = new WebSocket(wsUrl);
        this.hostRelayWs = ws;

        const sendRelay = (frame: RelayEnvelope) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          try {
            ws.send(JSON.stringify(frame));
          } catch {
            // ignore
          }
        };

        ws.addEventListener('open', () => {
          if (this.disposed || this.sessionSeq !== seq || this.hostRelayWs !== ws) {
            try {
              ws.close();
            } catch {
              // ignore
            }
            return;
          }
          sendRelay({ type: 'relay:host', code, hostId: hostPeerId });
        });

        ws.addEventListener('message', (ev) => {
          if (this.disposed || this.sessionSeq !== seq || this.hostRelayWs !== ws) return;
          const raw = parseIncoming<RelayEnvelope>(ev.data);
          if (!raw || typeof raw.type !== 'string') return;

          if (raw.type === 'relay:hosted') {
            hostRelayReady = true;
            if (!this.hostRoom && this.hostRelayFallbackTimer === null) {
              this.hostRelayFallbackTimer = window.setTimeout(() => {
                this.hostRelayFallbackTimer = null;
                if (this.disposed || this.sessionSeq !== seq || this.hostRoom) return;
                ensureHostRoomInitialized(hostPeerId);
              }, HOST_RELAY_FALLBACK_GRACE_MS);
            }
            return;
          }

          if (raw.type === 'relay:guest_connected') {
            const guestId = raw.guestId;
            const link: GuestTransportLink = {
              open: true,
              isRelay: true,
              getBufferedAmount: () => ws.bufferedAmount,
              send: (payload) => {
                if (!link.open || ws.readyState !== WebSocket.OPEN) return;
                sendRelay({ type: 'relay:to_guest', guestId, payload });
              },
              close: () => {
                if (!link.open) return;
                link.open = false;
                this.hostRelayLinks.delete(guestId);
                sendRelay({ type: 'relay:close_guest', guestId });
              },
            };
            this.hostRelayLinks.set(guestId, link);
            return;
          }

          if (raw.type === 'relay:from_guest') {
            const room = ensureHostRoomInitialized(hostPeerId);
            const guestId = raw.guestId;
            let link = this.hostRelayLinks.get(guestId);
            if (!link) {
              link = {
                open: true,
                isRelay: true,
                getBufferedAmount: () => ws.bufferedAmount,
                send: (payload) => {
                  if (!link?.open || ws.readyState !== WebSocket.OPEN) return;
                  sendRelay({ type: 'relay:to_guest', guestId, payload });
                },
                close: () => {
                  if (!link || !link.open) return;
                  link.open = false;
                  this.hostRelayLinks.delete(guestId);
                  sendRelay({ type: 'relay:close_guest', guestId });
                },
              };
              this.hostRelayLinks.set(guestId, link);
            }
            const msg = parseIncoming<ClientToServerMsg>(raw.payload);
            if (!msg || typeof msg.type !== 'string') return;
            if (msg.type === 'room:join') {
              this.hostHandleGuestJoin(room, guestId, link, msg);
              return;
            }
            if (!room.guests.has(guestId)) return;
            this.hostHandleClientMessage(room, guestId, msg);
            return;
          }

          if (raw.type === 'relay:guest_disconnected') {
            const guestId = raw.guestId;
            const link = this.hostRelayLinks.get(guestId);
            if (link) {
              link.open = false;
              this.hostRelayLinks.delete(guestId);
            }
            if (this.hostRoom) {
              const current = this.hostRoom.guests.get(guestId);
              if (current && (!link || current.conn === link)) {
                this.hostRemoveGuest(this.hostRoom, guestId);
              }
            }
          }
        });

        ws.addEventListener('close', () => {
          if (this.hostRelayWs === ws) {
            this.hostRelayWs = null;
          }
          hostRelayReady = false;
          for (const [guestId, link] of this.hostRelayLinks) {
            link.open = false;
            if (this.hostRoom && this.hostRoom.guests.get(guestId)?.conn === link) {
              this.hostRemoveGuest(this.hostRoom, guestId);
            }
          }
          this.hostRelayLinks.clear();
        });

        ws.addEventListener('error', () => {
          // Non-fatal: PeerJS direct P2P still operates cleanly
        });
      } catch {
        this.hostRelayWs = null;
      }
    }

    this.connectTimer = window.setTimeout(() => {
      if (this.disposed || this.sessionSeq !== seq) return;
      if (hostRelayReady && this.hostRelayWs && this.hostRelayWs.readyState === WebSocket.OPEN) {
        ensureHostRoomInitialized(hostPeerId);
        return;
      }
      this.teardownTransport();
      this.state = {
        ...this.state,
        connecting: false,
        connected: false,
        error:
          'Could not connect to matchmaking. Check your internet connection or try again.',
      };
      this.emitLobby();
    }, CONNECT_TIMEOUT_MS);

    let peer: Peer | null = null;
    try {
      peer = this.makePeer(hostPeerId);
    } catch {
      if (this.hostRelayWs) {
        // Relay can still host the room even if WebRTC is disabled
        return;
      }
      this.clearConnectTimer();
      this.state = {
        ...this.state,
        connecting: false,
        connected: false,
        error: 'WebRTC peer networking is not supported in this browser.',
      };
      this.emitLobby();
      return;
    }
    this.peer = peer;

    peer.on('open', (id) => {
      if (this.disposed || this.sessionSeq !== seq) return;
      ensureHostRoomInitialized(id);
    });

    peer.on('connection', (conn) => {
      if (this.disposed || this.sessionSeq !== seq || !this.hostRoom) {
        try {
          conn.close();
        } catch {
          // ignore
        }
        return;
      }

      const room = this.hostRoom;
      const guestId = conn.peer;
      const isFastChannel = (conn.metadata as { channel?: string } | undefined)?.channel === 'fast';

      if (isFastChannel) {
        const attachFastConn = () => {
          const existing = room.guests.get(guestId);
          if (!existing) return;
          if (existing.fastConn && existing.fastConn !== conn) {
            try {
              existing.fastConn.close();
            } catch {
              // ignore
            }
          }
          existing.fastConn = conn;
        };
        if (conn.open) attachFastConn();
        conn.on('open', () => {
          if (this.disposed || this.sessionSeq !== seq || this.hostRoom !== room) return;
          attachFastConn();
        });
        conn.on('data', (raw) => {
          if (this.disposed || this.sessionSeq !== seq || this.hostRoom !== room) return;
          const existing = room.guests.get(guestId);
          if (!existing) return;
          if (existing.fastConn !== conn) existing.fastConn = conn;
          const msg = parseIncoming<ClientToServerMsg>(raw);
          if (!msg || typeof msg.type !== 'string') return;
          this.hostHandleClientMessage(room, guestId, msg);
        });
        const dropFast = () => {
          if (this.disposed || this.sessionSeq !== seq || this.hostRoom !== room) return;
          const existing = room.guests.get(guestId);
          if (existing && existing.fastConn === conn) {
            existing.fastConn = undefined;
          }
        };
        conn.on('close', dropFast);
        conn.on('error', dropFast);
        return;
      }

      conn.on('open', () => {
        if (this.disposed || this.sessionSeq !== seq || this.hostRoom !== room) return;
        this.flushConnQueue(conn);
      });

      conn.on('data', (raw) => {
        if (this.disposed || this.sessionSeq !== seq || this.hostRoom !== room) return;
        const msg = parseIncoming<ClientToServerMsg>(raw);
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'room:join') {
          this.hostHandleGuestJoin(room, guestId, conn, msg);
          return;
        }

        if (!room.guests.has(guestId)) return;
        this.hostHandleClientMessage(room, guestId, msg);
      });

      const handleGuestDrop = () => {
        if (this.disposed || this.sessionSeq !== seq || this.hostRoom !== room) return;
        const current = room.guests.get(guestId);
        if (!current || current.conn !== conn) return;
        this.hostRemoveGuest(room, guestId);
      };

      conn.on('close', handleGuestDrop);
      conn.on('error', handleGuestDrop);
    });

    peer.on('disconnected', () => {
      if (this.disposed || this.sessionSeq !== seq || !this.peer || this.peer.destroyed) return;
      // Existing WebRTC DataChannels stay open; reconnect to broker so new players can still join
      window.setTimeout(() => {
        if (!this.disposed && this.sessionSeq === seq) {
          this.ensureHostSignalingAlive();
        }
      }, 900);
    });

    peer.on('error', (err) => {
      if (this.disposed || this.sessionSeq !== seq) return;
      const errType = (err as { type?: string } | null)?.type ?? '';
      if (errType === 'unavailable-id' && attempt < 4) {
        this.createRoom(clean, attempt + 1, options);
        return;
      }
      // Keep room alive if /ws relay is ready or connecting
      if (this.hostRelayWs && (this.hostRelayWs.readyState === WebSocket.OPEN || this.hostRelayWs.readyState === WebSocket.CONNECTING)) {
        if (hostRelayReady) {
          ensureHostRoomInitialized(hostPeerId);
        }
        return;
      }
      // If host room is already running and it's only a signaling hiccup, keep active match alive
      if (this.hostRoom && (errType === 'network' || errType === 'disconnected' || errType === 'server-error' || errType === 'socket-error')) {
        return;
      }
      this.teardownTransport();
      this.state = {
        ...this.state,
        connecting: false,
        connected: false,
        roomCode: null,
        isHost: false,
        inGame: false,
        pausedBy: null,
        players: [],
        error:
          errType === 'webrtc'
            ? 'Direct P2P WebRTC was blocked by this browser or network firewall.'
            : 'Could not open P2P room. Check your internet connection or try again.',
      };
      this.emitLobby();
    });
  }

  public joinRoom(code: string, callsign: string): void {
    if (this.disposed) return;
    const cleanName = sanitizeName(callsign, 1);
    const cleanCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    this.setCallsign(cleanName);
    const isAdmin = isAdminDeveloper(cleanName);
    if (cleanCode.length < 4 || cleanCode === 'ANY') {
      this.state = {
        ...this.state,
        error: isAdmin
          ? 'No active SWAT room found to join right now. Wait for a player to host a room.'
          : 'Enter a 5-character room code. Only Admin can join without codes.',
      };
      this.emitLobby();
      return;
    }

    this.teardownTransport();
    const seq = this.sessionSeq;
    const targetPeerId = `${PEER_ROOM_PREFIX}${cleanCode}`;
    const wsUrl = resolveCoopWsUrl();
    let peerUnavailableRetries = 0;
    let peerTerminalError: string | null = null;
    let relayAttempted = false;
    let relayFailed = !wsUrl || typeof WebSocket === 'undefined';
    let relayErrorMessage: string | null = null;

    this.state = {
      ...this.state,
      connecting: true,
      connected: false,
      roomCode: null,
      isHost: false,
      inGame: false,
      pausedBy: null,
      players: [],
      error: null,
    };
    this.emitLobby();

    const failJoinIfBothUnavailable = (fallbackMsg: string) => {
      if (this.disposed || this.sessionSeq !== seq || this.state.roomCode) return;
      if (this.guestConn?.open) return;
      this.teardownTransport();
      this.state = {
        ...this.state,
        connecting: false,
        connected: false,
        roomCode: null,
        isHost: false,
        inGame: false,
        pausedBy: null,
        players: [],
        error: fallbackMsg,
      };
      this.emitLobby();
    };

    const armTimeout = (ms: number) => {
      if (this.connectTimer !== null) {
        window.clearTimeout(this.connectTimer);
      }
      this.connectTimer = window.setTimeout(() => {
        if (this.disposed || this.sessionSeq !== seq || this.state.roomCode) return;
        failJoinIfBothUnavailable(
          peerTerminalError ||
            relayErrorMessage ||
            `Timed out joining "${cleanCode}". Verify the code is open or try again.`
        );
      }, ms);
    };

    armTimeout(CONNECT_TIMEOUT_MS);

    const closePendingRelay = () => {
      if (this.relayFallbackTimer !== null) {
        window.clearTimeout(this.relayFallbackTimer);
        this.relayFallbackTimer = null;
      }
      if (this.guestRelayWs && !this.guestConn?.isRelay) {
        try {
          this.guestRelayWs.close();
        } catch {
          // ignore
        }
        this.guestRelayWs = null;
      }
    };

    const startGuestRelayJoin = () => {
      if (
        this.disposed ||
        this.sessionSeq !== seq ||
        this.state.roomCode ||
        relayAttempted ||
        !wsUrl ||
        typeof WebSocket === 'undefined'
      ) {
        return;
      }
      if (this.guestConn && this.guestConn.open && !this.guestConn.isRelay) {
        return;
      }
      relayAttempted = true;
      const relayGuestId = `rg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        relayFailed = true;
        if (peerTerminalError) failJoinIfBothUnavailable(peerTerminalError);
        return;
      }
      this.guestRelayWs = ws;

      const sendRelay = (frame: RelayEnvelope) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        try {
          ws.send(JSON.stringify(frame));
        } catch {
          // ignore
        }
      };

      let relayLink: GuestTransportLink | null = null;

      ws.addEventListener('open', () => {
        if (this.disposed || this.sessionSeq !== seq || this.guestRelayWs !== ws) {
          try {
            ws.close();
          } catch {
            // ignore
          }
          return;
        }
        sendRelay({ type: 'relay:join', code: cleanCode, guestId: relayGuestId });
      });

      ws.addEventListener('message', (ev) => {
        if (this.disposed || this.sessionSeq !== seq || this.guestRelayWs !== ws) return;
        const raw = parseIncoming<RelayEnvelope>(ev.data);
        if (!raw || typeof raw.type !== 'string') return;

        if (raw.type === 'relay:joined') {
          // If direct PeerJS already opened and joined, drop relay cleanly
          if (this.guestConn && this.guestConn.open && !this.guestConn.isRelay) {
            try {
              ws.close();
            } catch {
              // ignore
            }
            this.guestRelayWs = null;
            return;
          }
          // Relay won the race — tear down stalled P2P attempts without resetting sessionSeq
          this.clearConnectTimer();
          this.pendingGuestFastOpener = null;
          if (this.guestFastConn) {
            try {
              this.guestFastConn.close();
            } catch {
              // ignore
            }
            this.guestFastConn = null;
          }
          if (this.guestConn && !this.guestConn.isRelay) {
            try {
              this.guestConn.close();
            } catch {
              // ignore
            }
            this.guestConn = null;
          }
          if (this.peer) {
            try {
              this.peer.destroy();
            } catch {
              // ignore
            }
            this.peer = null;
          }

          relayLink = {
            open: true,
            isRelay: true,
            getBufferedAmount: () => ws.bufferedAmount,
            send: (payload) => {
              if (!relayLink?.open || ws.readyState !== WebSocket.OPEN) return;
              sendRelay({ type: 'relay:to_host', code: cleanCode, payload });
            },
            close: () => {
              if (relayLink) relayLink.open = false;
              try {
                ws.close();
              } catch {
                // ignore
              }
            },
          };
          this.guestConn = relayLink;
          this.sendToConn(relayLink, {
            type: 'room:join',
            code: cleanCode,
            name: cleanName,
            titleId: this.selfTitleIds[0] ?? null,
            titleIds: [...this.selfTitleIds],
            gameUpdate: GAME_UPDATE_NUMBER,
          });
          return;
        }

        if (raw.type === 'relay:from_host') {
          if (!relayLink || this.guestConn !== relayLink) return;
          const msg = parseIncoming<ServerToClientMsg>(raw.payload);
          if (!msg || typeof msg.type !== 'string') return;
          this.handleServerMessage(msg);
          return;
        }

        if (raw.type === 'relay:error') {
          relayFailed = true;
          relayErrorMessage =
            raw.reason === 'not_found'
              ? `Room "${cleanCode}" was not found. Make sure the Host created it first.`
              : raw.message || `Could not join room "${cleanCode}".`;
          this.guestRelayWs = null;
          try {
            ws.close();
          } catch {
            // ignore
          }
          if (peerTerminalError || !this.peer || this.peer.destroyed) {
            failJoinIfBothUnavailable(peerTerminalError || relayErrorMessage);
          }
          return;
        }

        if (raw.type === 'relay:closed') {
          if (!relayLink || this.guestConn !== relayLink) return;
          relayLink.open = false;
          const wasInRoom = Boolean(this.state.roomCode);
          const existingErr = this.state.error;
          this.teardownTransport();
          this.state = {
            ...this.state,
            connected: false,
            connecting: false,
            roomCode: null,
            isHost: false,
            inGame: false,
            pausedBy: null,
            players: [],
            error:
              existingErr ??
              (wasInRoom
                ? 'Host closed the room or connection dropped.'
                : `Could not connect to room "${cleanCode}".`),
          };
          this.emitLobby();
        }
      });

      ws.addEventListener('close', () => {
        if (this.disposed || this.sessionSeq !== seq) return;
        if (this.guestRelayWs === ws) {
          this.guestRelayWs = null;
        }
        if (relayLink && this.guestConn === relayLink) {
          relayLink.open = false;
          const wasInRoom = Boolean(this.state.roomCode);
          const existingErr = this.state.error;
          this.teardownTransport();
          this.state = {
            ...this.state,
            connected: false,
            connecting: false,
            roomCode: null,
            isHost: false,
            inGame: false,
            pausedBy: null,
            players: [],
            error:
              existingErr ??
              (wasInRoom
                ? 'Host closed the room or connection dropped.'
                : `Could not connect to room "${cleanCode}".`),
          };
          this.emitLobby();
          return;
        }
        relayFailed = true;
        if (peerTerminalError || !this.peer || this.peer.destroyed) {
          failJoinIfBothUnavailable(
            peerTerminalError || relayErrorMessage || `Could not connect to room "${cleanCode}".`
          );
        }
      });

      ws.addEventListener('error', () => {
        relayFailed = true;
        if (this.guestRelayWs === ws) {
          this.guestRelayWs = null;
        }
        if (peerTerminalError || !this.peer || this.peer.destroyed) {
          failJoinIfBothUnavailable(
            peerTerminalError || relayErrorMessage || `Could not connect to room "${cleanCode}".`
          );
        }
      });
    };

    // Give direct P2P a brief head-start, then automatically engage the /ws relay if P2P hasn't opened yet
    if (wsUrl && typeof WebSocket !== 'undefined') {
      this.relayFallbackTimer = window.setTimeout(() => {
        this.relayFallbackTimer = null;
        startGuestRelayJoin();
      }, GUEST_RELAY_HEADSTART_MS);
    }

    let peer: Peer | null = null;
    try {
      peer = this.makePeer();
    } catch {
      if (wsUrl && typeof WebSocket !== 'undefined') {
        startGuestRelayJoin();
        return;
      }
      this.clearConnectTimer();
      this.state = {
        ...this.state,
        connecting: false,
        connected: false,
        error: 'WebRTC peer networking is not supported in this browser.',
      };
      this.emitLobby();
      return;
    }
    this.peer = peer;

    const openGuestFastConnection = () => {
      if (
        this.disposed ||
        this.sessionSeq !== seq ||
        this.peer !== peer ||
        !peer ||
        peer.destroyed ||
        this.guestConn?.isRelay
      ) {
        return;
      }
      if (this.guestFastConn) {
        try {
          this.guestFastConn.close();
        } catch {
          // ignore
        }
        this.guestFastConn = null;
      }
      let fastConn: DataConnection;
      try {
        fastConn = peer.connect(targetPeerId, {
          reliable: false,
          serialization: 'json',
          metadata: { channel: 'fast' },
        });
      } catch {
        return;
      }
      this.guestFastConn = fastConn;
      fastConn.on('data', (raw) => {
        if (this.disposed || this.sessionSeq !== seq || this.guestFastConn !== fastConn) return;
        const msg = parseIncoming<ServerToClientMsg>(raw);
        if (!msg || typeof msg.type !== 'string') return;
        this.handleServerMessage(msg);
      });
      const dropFast = () => {
        if (this.guestFastConn === fastConn) {
          this.guestFastConn = null;
        }
      };
      fastConn.on('close', dropFast);
      fastConn.on('error', dropFast);
    };

    const openGuestDataConnection = (attempt: number) => {
      if (
        this.disposed ||
        this.sessionSeq !== seq ||
        this.peer !== peer ||
        !peer ||
        peer.destroyed ||
        this.guestConn?.isRelay
      ) {
        return;
      }

      if (this.guestFastConn) {
        try {
          this.guestFastConn.close();
        } catch {
          // ignore
        }
        this.guestFastConn = null;
      }

      if (this.guestConn && !this.guestConn.isRelay) {
        try {
          this.guestConn.close();
        } catch {
          // ignore
        }
        this.guestConn = null;
      }

      // Always keep JSON serialization across retries so frames never break on BinaryPack
      const conn = peer.connect(targetPeerId, {
        reliable: true,
        serialization: 'json',
      });
      this.guestConn = conn;

      if (attempt === 0) {
        if (this.retryConnectTimer !== null) {
          window.clearTimeout(this.retryConnectTimer);
        }
        this.retryConnectTimer = window.setTimeout(() => {
          this.retryConnectTimer = null;
          if (this.disposed || this.sessionSeq !== seq || this.guestConn?.isRelay) return;
          if (this.guestConn === conn && !conn.open) {
            openGuestDataConnection(1);
          }
        }, GUEST_RETRY_DELAY_MS);
      }

      conn.on('open', () => {
        if (this.disposed || this.sessionSeq !== seq || this.guestConn !== conn) return;
        this.clearConnectTimer();
        closePendingRelay();
        // Wait for room:state confirmation before opening secondary fast channel (avoids simultaneous ICE race)
        this.pendingGuestFastOpener = openGuestFastConnection;
        this.sendToConn(conn, {
          type: 'room:join',
          code: cleanCode,
          name: cleanName,
          titleId: this.selfTitleIds[0] ?? null,
          titleIds: [...this.selfTitleIds],
          gameUpdate: GAME_UPDATE_NUMBER,
        });
      });

      conn.on('data', (raw) => {
        if (this.disposed || this.sessionSeq !== seq || this.guestConn !== conn) return;
        const msg = parseIncoming<ServerToClientMsg>(raw);
        if (!msg || typeof msg.type !== 'string') return;
        this.handleServerMessage(msg);
      });

      conn.on('close', () => {
        if (this.disposed || this.sessionSeq !== seq || this.guestConn !== conn) return;
        const wasInRoom = Boolean(this.state.roomCode);
        const existingErr = this.state.error;
        if (!wasInRoom && !existingErr && !relayFailed) {
          startGuestRelayJoin();
          return;
        }
        this.teardownTransport();
        this.state = {
          ...this.state,
          connected: false,
          connecting: false,
          roomCode: null,
          isHost: false,
          inGame: false,
          pausedBy: null,
          players: [],
          error:
            existingErr ??
            (wasInRoom
              ? 'Host closed the room or connection dropped.'
              : `Could not connect to room "${cleanCode}".`),
        };
        this.emitLobby();
      });

      conn.on('error', () => {
        if (this.disposed || this.sessionSeq !== seq || this.guestConn !== conn) return;
        if (!this.state.roomCode && !relayFailed) {
          peerTerminalError = `Connection to room "${cleanCode}" failed. A firewall may be blocking P2P.`;
          startGuestRelayJoin();
          return;
        }
        this.teardownTransport();
        this.state = {
          ...this.state,
          connected: false,
          connecting: false,
          roomCode: null,
          isHost: false,
          inGame: false,
          pausedBy: null,
          players: [],
          error: `Connection to room "${cleanCode}" failed. A firewall may be blocking P2P.`,
        };
        this.emitLobby();
      });
    };

    peer.on('open', () => {
      if (this.disposed || this.sessionSeq !== seq || this.guestConn?.isRelay) return;
      armTimeout(WEBRTC_HANDSHAKE_TIMEOUT_MS);
      openGuestDataConnection(0);
    });

    peer.on('connection', (incomingConn) => {
      if (this.disposed || this.sessionSeq !== seq || this.peer !== peer || this.guestConn?.isRelay) {
        try {
          incomingConn.close();
        } catch {
          // ignore
        }
        return;
      }
      const isMesh = (incomingConn.metadata as { channel?: string } | undefined)?.channel === 'p2p-mesh';
      const senderId = incomingConn.peer;
      const isSquadTeammate =
        isMesh &&
        senderId !== this.state.selfId &&
        this.state.players.some((p) => p.id === senderId && !p.isHost);
      if (!isSquadTeammate) {
        try {
          incomingConn.close();
        } catch {
          // ignore
        }
        return;
      }
      this.bindDirectPeerConn(senderId, incomingConn, seq);
    });

    peer.on('error', (err) => {
      if (this.disposed || this.sessionSeq !== seq) return;
      if (this.guestConn?.isRelay) return;
      const errType = (err as { type?: string } | null)?.type ?? '';
      // Ignore transient signaling errors once already connected via DataChannel
      if (this.guestConn?.open && (errType === 'network' || errType === 'disconnected')) {
        return;
      }
      // If Host is just finishing opening a saved Co-op room, retry once briefly
      if (errType === 'peer-unavailable' && peerUnavailableRetries < 1 && peer && !peer.destroyed) {
        peerUnavailableRetries++;
        if (!relayFailed) {
          startGuestRelayJoin();
        }
        window.setTimeout(() => {
          if (!this.disposed && this.sessionSeq === seq && peer && !peer.destroyed && !this.guestConn?.isRelay) {
            openGuestDataConnection(0);
          }
        }, 1800);
        return;
      }
      const message =
        errType === 'peer-unavailable'
          ? `Room "${cleanCode}" was not found. Make sure the Host created it first.`
          : errType === 'webrtc'
            ? 'Direct P2P WebRTC was blocked by this network firewall.'
            : 'Could not reach free P2P matchmaking server. Check your internet connection.';
      peerTerminalError = message;

      // Fall back to /ws server relay before giving up
      if (!relayFailed) {
        startGuestRelayJoin();
        if (this.guestRelayWs) {
          return;
        }
      }

      failJoinIfBothUnavailable(message);
    });
  }

  public leaveRoom(): void {
    if (this.guestConn && this.guestConn.open) {
      this.sendToConn(this.guestConn, { type: 'room:leave' });
    }
    this.teardownTransport();
    this.state = {
      ...this.state,
      connected: false,
      connecting: false,
      roomCode: null,
      isHost: false,
      inGame: false,
      pausedBy: null,
      players: [],
      error: null,
    };
    this.emitLobby();
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'room:ready', ready });
  }

  public startMatch(): void {
    this.send({ type: 'match:start' });
  }

  public returnToLobby(): void {
    this.send({ type: 'match:return_lobby' });
  }

  public sendPause(paused: boolean): void {
    this.send({ type: 'match:pause', paused });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    this.teardownTransport();
  }
}

import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  GAME_UPDATE_NUMBER,
  GAME_UPDATE_TITLE,
  GAME_VERSION_LABEL,
  isAdminDeveloper,
  RANDOM_EVENTS,
  sanitizePlayerTitles,
  ZOMBIE_TYPES,
  type CamoId,
  type OnlinePlayerEntry,
  type OnlinePlayerStatus,
  type RandomEventId,
  type ZombieTypeKey,
} from './src/game/config.ts';
import type {
  AdminPlayerGiftPayload,
  AdminWorldActionPayload,
  ClientToServerMsg,
  CoopChatMessage,
  MultiplayerPauseInfo,
  MultiplayerPlayerSummary,
  ServerToClientMsg,
} from './src/game/multiplayerTypes.ts';
import { sanitizeDeployableKind } from './src/game/coopSaveUtils.ts';
import { appendChatMessageIdempotent, sanitizeChatText } from './src/game/coopChatUtils.ts';
import {
  checkGlobalChatCooldown,
  createGlobalChatMessageId,
  GLOBAL_CHAT_COOLDOWN_MS,
  MAX_GLOBAL_CHAT_HISTORY,
  mergeGlobalChatMessages,
  normalizeGlobalChatMessage,
  sanitizeAccountChatName,
  sanitizeGlobalChatId,
  sanitizeGlobalChatText,
  type GlobalChatMessage,
} from './src/game/globalChatUtils.ts';
import { isRequestFromAdmin, registerProfileRoutes } from './src/server/profileRoutes.ts';
import {
  sanitizeRelayPeerId,
  sanitizeRelayRoomCode,
  type RelayEnvelope,
} from './src/game/coopRelayUtils.ts';
import {
  isVolatileFastPayload,
  shouldDropFastFrameForBackpressure,
} from './src/game/netSyncUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_PLAYERS_PER_ROOM = 4;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SWAT_BADGE_COLORS = [0x38bdf8, 0x34d399, 0xfbbf24, 0xf472b6];
const VALID_WEAPONS = new Set([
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
const VALID_ARMORS = new Set(['tier0', 'tier1', 'tier2', 'tier3', 'tier4', 'tier5', 'tier6', 'tier7']);
const VALID_CAMOS = new Set([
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
const VALID_PICKUPS = new Set(['medkit', 'rapid', 'instakill', 'double', 'nuke', 'ammo', 'loot']);

interface ClientConn {
  id: string;
  ws: WebSocket;
  isAlive: boolean;
  roomCode: string | null;
  player: MultiplayerPlayerSummary;
}

interface Room {
  code: string;
  hostId: string;
  hostUpdate: number;
  inGame: boolean;
  missionEnded: boolean;
  pausedBy: MultiplayerPauseInfo | null;
  objectiveClaimedWave: number;
  clients: Map<string, ClientConn>;
  chatHistory: CoopChatMessage[];
}

const rooms = new Map<string, Room>();

function sanitizeName(raw: unknown, fallbackSlot: number): string {
  if (typeof raw !== 'string') return `SWAT-${fallbackSlot + 1}`;
  const cleaned = raw.replace(/[^\w \-_.#]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : `SWAT-${fallbackSlot + 1}`;
}

function sanitizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 8) return null;
  return code;
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      const idx = crypto.randomInt(0, ROOM_ALPHABET.length);
      code += ROOM_ALPHABET[idx];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sendMsg(ws: WebSocket, msg: ServerToClientMsg): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function getRoomPlayers(room: Room): MultiplayerPlayerSummary[] {
  return Array.from(room.clients.values())
    .map((c) => c.player)
    .sort((a, b) => a.slotIndex - b.slotIndex);
}

function broadcastRoomState(room: Room): void {
  const players = getRoomPlayers(room);
  for (const client of room.clients.values()) {
    sendMsg(client.ws, {
      type: 'room:state',
      roomCode: room.code,
      selfId: client.id,
      inGame: room.inGame,
      pausedBy: room.pausedBy,
      players,
      hostUpdate: room.hostUpdate,
    });
  }
}

function broadcastToRoom(room: Room, msg: ServerToClientMsg, excludeId?: string): void {
  const raw = JSON.stringify(msg);
  for (const client of room.clients.values()) {
    if (excludeId && client.id === excludeId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(raw);
    }
  }
}

function pushAndBroadcastRoomChat(room: Room, message: CoopChatMessage): void {
  room.chatHistory = appendChatMessageIdempotent(room.chatHistory, message);
  broadcastToRoom(room, { type: 'coop:chat', message });
}

function checkTeamMissionFailed(room: Room): void {
  if (!room.inGame || room.missionEnded || room.clients.size === 0) return;
  let anyStanding = false;
  let hasAdminInRoom = false;
  for (const client of room.clients.values()) {
    if (isAdminDeveloper(client.player.name)) {
      hasAdminInRoom = true;
    }
    if (client.player.alive && !client.player.downed && client.player.hp > 0) {
      anyStanding = true;
    }
  }
  if (!anyStanding) {
    // Give the Admin Developer a Last Stand option to revive or fail before ending the mission
    if (hasAdminInRoom) return;
    room.missionEnded = true;
    room.pausedBy = null;
    broadcastToRoom(room, { type: 'match:mission_failed', reason: 'All SWAT officers are down!' });
    broadcastRoomState(room);
  }
}

function assignNextSlot(room: Room): number {
  const used = new Set(Array.from(room.clients.values()).map((c) => c.player.slotIndex));
  for (let s = 0; s < MAX_PLAYERS_PER_ROOM; s++) {
    if (!used.has(s)) return s;
  }
  return room.clients.size;
}

function leaveCurrentRoom(conn: ClientConn): void {
  if (!conn.roomCode) return;
  const room = rooms.get(conn.roomCode);
  conn.roomCode = null;
  if (!room) return;

  room.clients.delete(conn.id);
  if (room.clients.size === 0) {
    rooms.delete(room.code);
    return;
  }

  pushAndBroadcastRoomChat(room, {
    id: `sys_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
    senderId: 'system',
    senderName: 'SYSTEM',
    badgeColor: 0xe62e2e,
    isSystem: true,
    text: `${conn.player.name} left the squad.`,
    timestamp: Date.now(),
  });

  if (room.pausedBy?.id === conn.id) {
    room.pausedBy = null;
    broadcastToRoom(room, { type: 'match:pause', paused: false, pausedBy: null });
  }

  if (room.hostId === conn.id) {
    const nextHost = Array.from(room.clients.values()).sort(
      (a, b) => a.player.slotIndex - b.player.slotIndex
    )[0];
    if (nextHost) {
      room.hostId = nextHost.id;
      for (const c of room.clients.values()) {
        c.player.isHost = c.id === room.hostId;
      }
    }
  }
  broadcastRoomState(room);
  checkTeamMissionFailed(room);
}

async function startServer(): Promise<void> {
  const app = express();
  const server = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, update: GAME_UPDATE_NUMBER });
  });

  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({
      latestUpdate: GAME_UPDATE_NUMBER,
      minSupportedUpdate: GAME_UPDATE_NUMBER,
      versionLabel: GAME_VERSION_LABEL,
      headline: GAME_UPDATE_TITLE,
      updatedAtMs: Date.now(),
    });
  });

  const ONLINE_TTL_MS = 390_000;
  const onlinePresence = new Map<string, OnlinePlayerEntry>();
  const onlineJsonParser = express.json({ limit: '16kb' });
  const onlineSseClients = new Set<{
    res: express.Response;
    isAdmin: boolean;
    selfUid: string | null;
  }>();

  const pruneOnlinePresence = (): boolean => {
    const cutoff = Date.now() - ONLINE_TTL_MS;
    let removed = false;
    for (const [k, v] of onlinePresence.entries()) {
      if (v.updatedAtMs < cutoff) {
        onlinePresence.delete(k);
        removed = true;
      }
    }
    return removed;
  };

  const buildOnlinePayload = (isAdmin: boolean, selfUid: string | null) => {
    const sanitized = Array.from(onlinePresence.values()).map((p) => {
      const canViewCode = isAdmin || (selfUid !== null && selfUid === p.uid);
      return {
        ...p,
        coopRoomCode: canViewCode ? p.coopRoomCode : null,
      };
    });
    return { players: sanitized, isAdminViewer: isAdmin, serverNowMs: Date.now() };
  };

  const pushOnlineStreamUpdate = () => {
    if (onlineSseClients.size === 0) return;
    for (const client of onlineSseClients) {
      if (client.res.writableEnded || client.res.destroyed) {
        onlineSseClients.delete(client);
        continue;
      }
      try {
        const payload = buildOnlinePayload(client.isAdmin, client.selfUid);
        client.res.write(`data: ${JSON.stringify(payload)}\n\n`);
      } catch {
        onlineSseClients.delete(client);
      }
    }
  };

  const onlinePruneTimer = setInterval(() => {
    if (pruneOnlinePresence()) {
      pushOnlineStreamUpdate();
    }
  }, 5_000);

  app.get('/api/online/stream', async (req, res) => {
    const isAdmin = await isRequestFromAdmin(req);
    const selfUid = typeof req.query.selfUid === 'string' && req.query.selfUid ? req.query.selfUid : null;
    if (req.destroyed || res.writableEnded) return;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const client = { res, isAdmin, selfUid };
    onlineSseClients.add(client);

    pruneOnlinePresence();
    try {
      res.write(`data: ${JSON.stringify(buildOnlinePayload(isAdmin, selfUid))}\n\n`);
    } catch {
      onlineSseClients.delete(client);
      return;
    }

    const keepAlive = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        clearInterval(keepAlive);
        onlineSseClients.delete(client);
        return;
      }
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        onlineSseClients.delete(client);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      onlineSseClients.delete(client);
    });
  });

  app.get('/api/online', async (req, res) => {
    const expired = pruneOnlinePresence();
    const isAdmin = await isRequestFromAdmin(req);
    const selfUid = typeof req.query.selfUid === 'string' && req.query.selfUid ? req.query.selfUid : null;
    if (expired) pushOnlineStreamUpdate();
    res.json(buildOnlinePayload(isAdmin, selfUid));
  });

  app.post('/api/online', onlineJsonParser, (req, res) => {
    const expired = pruneOnlinePresence();
    const b = req.body as Record<string, unknown> | null;
    if (!b || typeof b !== 'object') {
      res.status(400).json({ error: 'Invalid payload' });
      return;
    }
    const rawUid = typeof b.uid === 'string' ? b.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
    if (rawUid.length < 3) {
      res.status(400).json({ error: 'Invalid uid' });
      return;
    }
    const rawName = typeof b.displayName === 'string'
      ? b.displayName.trim().replace(/\s+/g, ' ').replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 18)
      : '';
    const displayName = rawName.length >= 3 ? rawName : 'OPERATOR';
    const rawStatus = typeof b.status === 'string' ? b.status : 'menu';
    const validStatus: OnlinePlayerStatus =
      rawStatus === 'solo' || rawStatus === 'coop_lobby' || rawStatus === 'coop_playing' ? rawStatus : 'menu';
    const rawCode = typeof b.coopRoomCode === 'string' ? sanitizeRoomCode(b.coopRoomCode) : null;
    const isCoop = (validStatus === 'coop_lobby' || validStatus === 'coop_playing') && rawCode !== null;

    const prev = onlinePresence.get(rawUid);
    if (!prev && onlinePresence.size >= 250) {
      res.status(429).json({ error: 'Online roster full' });
      return;
    }

    const equippedTitles = sanitizePlayerTitles(b.equippedTitles, b.equippedTitle);
    const entry: OnlinePlayerEntry = {
      uid: rawUid,
      displayName,
      equippedTitle: equippedTitles[0] ?? null,
      equippedTitles,
      status: isCoop ? validStatus : validStatus === 'solo' ? 'solo' : 'menu',
      wave: Math.floor(clampNum(b.wave, 1, 10000, 1)),
      mapStage:
        b.mapStage === 7
          ? 7
          : b.mapStage === 6
            ? 6
            : b.mapStage === 5
              ? 5
              : b.mapStage === 4
                ? 4
                : b.mapStage === 3
                  ? 3
                  : b.mapStage === 2
                    ? 2
                    : 1,
      coopRoomCode: isCoop ? rawCode : null,
      coopPlayers: isCoop ? Math.floor(clampNum(b.coopPlayers, 1, 4, 1)) : 0,
      coopMaxPlayers: 4,
      coopIsHost: isCoop ? Boolean(b.coopIsHost) : false,
      updatedAtMs: Date.now(),
    };
    const changed =
      expired ||
      !prev ||
      prev.displayName !== entry.displayName ||
      prev.status !== entry.status ||
      prev.wave !== entry.wave ||
      prev.mapStage !== entry.mapStage ||
      prev.coopRoomCode !== entry.coopRoomCode ||
      prev.coopPlayers !== entry.coopPlayers ||
      prev.coopIsHost !== entry.coopIsHost ||
      prev.equippedTitle !== entry.equippedTitle ||
      (prev.equippedTitles ?? []).join(',') !== (entry.equippedTitles ?? []).join(',');
    onlinePresence.set(rawUid, entry);
    if (changed) pushOnlineStreamUpdate();
    res.json({ ok: true });
  });

  app.delete('/api/online/:uid', (req, res) => {
    const rawUid = typeof req.params.uid === 'string' ? req.params.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
    const deleted = rawUid ? onlinePresence.delete(rawUid) : false;
    if (deleted) pushOnlineStreamUpdate();
    res.json({ ok: true });
  });

  // =========================================================================
  // GLOBAL MENU CHAT (REAL-TIME SSE + PERSISTENT HISTORY)
  // =========================================================================
  const GLOBAL_CHAT_FILE = path.resolve(process.cwd(), 'data', 'global_chat.json');
  const globalChatSseClients = new Set<express.Response>();
  const globalChatLastSentByUid = new Map<string, number>();

  const loadGlobalChatFromDisk = (): GlobalChatMessage[] => {
    try {
      if (!fs.existsSync(GLOBAL_CHAT_FILE)) return [];
      const raw = JSON.parse(fs.readFileSync(GLOBAL_CHAT_FILE, 'utf8')) as unknown;
      if (!Array.isArray(raw)) return [];
      const clean: GlobalChatMessage[] = [];
      for (const item of raw) {
        const norm = normalizeGlobalChatMessage(item);
        if (norm) clean.push(norm);
      }
      return mergeGlobalChatMessages([clean], MAX_GLOBAL_CHAT_HISTORY);
    } catch {
      return [];
    }
  };

  let globalChatMessages: GlobalChatMessage[] = loadGlobalChatFromDisk();

  const saveGlobalChatToDisk = () => {
    try {
      const dir = path.dirname(GLOBAL_CHAT_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${GLOBAL_CHAT_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(globalChatMessages, null, 2), 'utf8');
      fs.renameSync(tmp, GLOBAL_CHAT_FILE);
    } catch {
      // Best-effort persistence on read-only or ephemeral disks
    }
  };

  const buildGlobalChatPayload = () => ({
    messages: globalChatMessages,
    serverNowMs: Date.now(),
  });

  const pushGlobalChatStreamUpdate = () => {
    if (globalChatSseClients.size === 0) return;
    const frame = `data: ${JSON.stringify(buildGlobalChatPayload())}\n\n`;
    for (const clientRes of globalChatSseClients) {
      if (clientRes.writableEnded || clientRes.destroyed) {
        globalChatSseClients.delete(clientRes);
        continue;
      }
      try {
        clientRes.write(frame);
      } catch {
        globalChatSseClients.delete(clientRes);
      }
    }
  };

  // Allow FULL SCREEN blob: popout tabs (via window.__DZ_API_BASE__) to use Global Chat API & SSE
  app.use('/api/global-chat', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/global-chat/stream', (req, res) => {
    if (req.destroyed || res.writableEnded) return;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    globalChatSseClients.add(res);
    try {
      res.write(`data: ${JSON.stringify(buildGlobalChatPayload())}\n\n`);
    } catch {
      globalChatSseClients.delete(res);
      return;
    }

    const keepAlive = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        clearInterval(keepAlive);
        globalChatSseClients.delete(res);
        return;
      }
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        globalChatSseClients.delete(res);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      globalChatSseClients.delete(res);
    });
  });

  app.get('/api/global-chat', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildGlobalChatPayload());
  });

  app.post('/api/global-chat', onlineJsonParser, (req, res) => {
    const b = req.body as Record<string, unknown> | null;
    if (!b || typeof b !== 'object') {
      res.status(400).json({ error: 'Invalid chat payload' });
      return;
    }
    const uid = sanitizeGlobalChatId(b.uid);
    const displayName = sanitizeAccountChatName(b.displayName);
    const text = sanitizeGlobalChatText(b.text);
    if (!uid || uid.length < 3) {
      res.status(400).json({ error: 'Account sign-in required to chat.' });
      return;
    }
    if (displayName.length < 3) {
      res.status(400).json({ error: 'Valid account name required to chat.' });
      return;
    }
    if (!text) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }

    const nowMs = Date.now();
    const requestedId = sanitizeGlobalChatId(b.id);
    const alreadyExists = requestedId
      ? globalChatMessages.find((m) => m.id === requestedId)
      : undefined;
    if (alreadyExists) {
      res.json({ ok: true, message: alreadyExists });
      return;
    }

    const lastSent = globalChatLastSentByUid.get(uid) ?? 0;
    const cooldown = checkGlobalChatCooldown(lastSent, nowMs, GLOBAL_CHAT_COOLDOWN_MS);
    if (!cooldown.allowed) {
      res.status(429).json({
        error: `Slow down — wait ${Math.ceil(cooldown.remainingMs / 100) / 10}s before sending again.`,
      });
      return;
    }

    const equippedTitles = sanitizePlayerTitles(b.equippedTitles, b.equippedTitle);
    const message: GlobalChatMessage = {
      id: requestedId || createGlobalChatMessageId(nowMs, crypto.randomBytes(4).toString('hex')),
      uid,
      displayName,
      equippedTitle: equippedTitles[0] ?? null,
      equippedTitles,
      text,
      createdAtMs: nowMs,
    };

    globalChatLastSentByUid.set(uid, nowMs);
    globalChatMessages = mergeGlobalChatMessages([globalChatMessages, [message]], MAX_GLOBAL_CHAT_HISTORY);
    saveGlobalChatToDisk();
    pushGlobalChatStreamUpdate();
    res.json({ ok: true, message });
  });

  app.delete('/api/global-chat/:id', async (req, res) => {
    const id = sanitizeGlobalChatId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid message id' });
      return;
    }
    const existingMsg = globalChatMessages.find((m) => m.id === id);
    if (!existingMsg) {
      res.json({ ok: true });
      return;
    }
    const isAdmin = await isRequestFromAdmin(req);
    const actorUid = sanitizeGlobalChatId(req.query.uid);
    if (!isAdmin && (!actorUid || actorUid !== existingMsg.uid)) {
      res.status(403).json({ error: 'Not authorized to delete this message.' });
      return;
    }
    globalChatMessages = globalChatMessages.filter((m) => m.id !== id);
    saveGlobalChatToDisk();
    pushGlobalChatStreamUpdate();
    res.json({ ok: true });
  });

  registerProfileRoutes(app);

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
    perMessageDeflate: false,
  });

  server.on('upgrade', (req, socket, head) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
      return;
    }
    if (!IS_PROD && reqPath === '/__vite_hmr') {
      // Handled by Vite's attached WebSocket listener on the same HTTP server.
      return;
    }
    socket.destroy();
  });

  interface RelayRoom {
    code: string;
    hostWs: WebSocket;
    hostId: string;
    guests: Map<string, WebSocket>;
  }
  const relayRooms = new Map<string, RelayRoom>();
  const sendRelay = (targetWs: WebSocket, frame: RelayEnvelope) => {
    if (targetWs.readyState !== WebSocket.OPEN) return;
    try {
      targetWs.send(JSON.stringify(frame));
    } catch {
      // ignore broken socket
    }
  };

  wss.on('connection', (ws) => {
    const id = crypto.randomUUID();
    let hostedRelayCode: string | null = null;
    let joinedRelayCode: string | null = null;
    let joinedRelayGuestId: string | null = null;

    const cleanupRelayMembership = () => {
      if (hostedRelayCode) {
        const rr = relayRooms.get(hostedRelayCode);
        if (rr && rr.hostWs === ws) {
          for (const guestWs of rr.guests.values()) {
            sendRelay(guestWs, { type: 'relay:closed', reason: 'host_disconnected' });
          }
          rr.guests.clear();
          relayRooms.delete(hostedRelayCode);
        }
        hostedRelayCode = null;
      }
      if (joinedRelayCode && joinedRelayGuestId) {
        const rr = relayRooms.get(joinedRelayCode);
        if (rr && rr.guests.get(joinedRelayGuestId) === ws) {
          rr.guests.delete(joinedRelayGuestId);
          sendRelay(rr.hostWs, {
            type: 'relay:guest_disconnected',
            code: rr.code,
            guestId: joinedRelayGuestId,
          });
        }
        joinedRelayCode = null;
        joinedRelayGuestId = null;
      }
    };

    const conn: ClientConn = {
      id,
      ws,
      isAlive: true,
      roomCode: null,
      player: {
        id,
        name: 'SWAT-1',
        slotIndex: 0,
        badgeColor: SWAT_BADGE_COLORS[0],
        isHost: false,
        ready: false,
        alive: true,
        downed: false,
        hp: 100,
        maxHp: 100,
        kills: 0,
        score: 0,
        weapon: 'p17',
      },
    };

    // Track liveness on the socket directly for heartbeat cleanup
    (ws as WebSocket & { _dzAlive?: boolean })._dzAlive = true;

    sendMsg(ws, { type: 'welcome', selfId: id });

    ws.on('pong', () => {
      conn.isAlive = true;
      (ws as WebSocket & { _dzAlive?: boolean })._dzAlive = true;
    });

    ws.on('message', (data) => {
      let msg: ClientToServerMsg;
      try {
        const text = typeof data === 'string' ? data : data.toString('utf8');
        msg = JSON.parse(text) as ClientToServerMsg;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      // ==================== TRANSPARENT CO-OP P2P FALLBACK RELAY ====================
      const rawType = (msg as unknown as { type: string }).type;
      if (rawType.startsWith('relay:')) {
        const r = msg as unknown as Record<string, unknown>;
        if (rawType === 'relay:host') {
          const code = sanitizeRelayRoomCode(r.code);
          const hostId = sanitizeRelayPeerId(r.hostId) || `relay-host-${id.slice(0, 8)}`;
          if (code.length < 4) {
            sendRelay(ws, { type: 'relay:error', reason: 'invalid_code', message: 'Invalid relay room code.' });
            return;
          }
          cleanupRelayMembership();
          const prev = relayRooms.get(code);
          if (prev && prev.hostWs !== ws && prev.hostWs.readyState === WebSocket.OPEN) {
            sendRelay(ws, { type: 'relay:error', code, reason: 'code_in_use', message: 'Room code already active.' });
            return;
          }
          relayRooms.set(code, { code, hostWs: ws, hostId, guests: new Map() });
          hostedRelayCode = code;
          sendRelay(ws, { type: 'relay:hosted', code });
          return;
        }

        if (rawType === 'relay:join') {
          const code = sanitizeRelayRoomCode(r.code);
          const guestId = sanitizeRelayPeerId(r.guestId) || `relay-guest-${id.slice(0, 10)}`;
          const rr = relayRooms.get(code);
          if (!rr || rr.hostWs.readyState !== WebSocket.OPEN) {
            sendRelay(ws, {
              type: 'relay:error',
              code,
              reason: 'not_found',
              message: `Room "${code}" was not found on server relay.`,
            });
            return;
          }
          cleanupRelayMembership();
          const existingGuestWs = rr.guests.get(guestId);
          if (existingGuestWs && existingGuestWs !== ws) {
            sendRelay(existingGuestWs, { type: 'relay:closed', reason: 'replaced' });
          }
          rr.guests.set(guestId, ws);
          joinedRelayCode = code;
          joinedRelayGuestId = guestId;
          sendRelay(ws, { type: 'relay:joined', code, guestId });
          sendRelay(rr.hostWs, { type: 'relay:guest_connected', code, guestId });
          return;
        }

        if (rawType === 'relay:to_host') {
          if (!joinedRelayCode || !joinedRelayGuestId) return;
          const rr = relayRooms.get(joinedRelayCode);
          if (!rr || rr.hostWs.readyState !== WebSocket.OPEN) {
            sendRelay(ws, { type: 'relay:closed', reason: 'host_disconnected' });
            return;
          }
          if (
            isVolatileFastPayload(r.payload) &&
            shouldDropFastFrameForBackpressure(rr.hostWs.bufferedAmount, 96 * 1024)
          ) {
            return;
          }
          sendRelay(rr.hostWs, {
            type: 'relay:from_guest',
            guestId: joinedRelayGuestId,
            payload: r.payload,
          });
          return;
        }

        if (rawType === 'relay:to_guest') {
          if (!hostedRelayCode) return;
          const rr = relayRooms.get(hostedRelayCode);
          if (!rr || rr.hostWs !== ws) return;
          const targetGuestId = sanitizeRelayPeerId(r.guestId);
          const targetWs = rr.guests.get(targetGuestId);
          if (!targetWs || targetWs.readyState !== WebSocket.OPEN) return;
          if (
            isVolatileFastPayload(r.payload) &&
            shouldDropFastFrameForBackpressure(targetWs.bufferedAmount, 96 * 1024)
          ) {
            return;
          }
          sendRelay(targetWs, {
            type: 'relay:from_host',
            payload: r.payload,
          });
          return;
        }

        if (rawType === 'relay:broadcast') {
          if (!hostedRelayCode) return;
          const rr = relayRooms.get(hostedRelayCode);
          if (!rr || rr.hostWs !== ws || rr.guests.size === 0) return;
          const excludeGuestId = sanitizeRelayPeerId(r.excludeGuestId);
          const isFast = isVolatileFastPayload(r.payload);
          // Serialize ONCE for all relay guests (saves 50-67% CPU & memory on 3-4 player squads)
          const frameStr = JSON.stringify({
            type: 'relay:from_host',
            payload: r.payload,
          } satisfies RelayEnvelope);
          for (const [gId, guestWs] of rr.guests) {
            if (excludeGuestId && gId === excludeGuestId) continue;
            if (guestWs.readyState !== WebSocket.OPEN) continue;
            if (isFast && shouldDropFastFrameForBackpressure(guestWs.bufferedAmount, 96 * 1024)) {
              continue;
            }
            try {
              guestWs.send(frameStr);
            } catch {
              // ignore broken socket
            }
          }
          return;
        }

        if (rawType === 'relay:close_guest') {
          if (!hostedRelayCode) return;
          const rr = relayRooms.get(hostedRelayCode);
          if (!rr || rr.hostWs !== ws) return;
          const targetGuestId = sanitizeRelayPeerId(r.guestId);
          const targetWs = rr.guests.get(targetGuestId);
          if (targetWs) {
            rr.guests.delete(targetGuestId);
            sendRelay(targetWs, { type: 'relay:closed', reason: 'host_closed' });
          }
          return;
        }
        return;
      }

      if (msg.type === 'room:create') {
        leaveCurrentRoom(conn);
        const code = generateRoomCode();
        const name = sanitizeName(msg.name, 0);
        const titleIds = sanitizePlayerTitles(msg.titleIds, msg.titleId);
        conn.roomCode = code;
        conn.player = {
          id: conn.id,
          name,
          titleId: titleIds[0] ?? null,
          titleIds,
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
        const hostUpdate =
          typeof msg.gameUpdate === 'number' && Number.isFinite(msg.gameUpdate) && msg.gameUpdate >= 1
            ? Math.floor(msg.gameUpdate)
            : GAME_UPDATE_NUMBER;
        const room: Room = {
          code,
          hostId: conn.id,
          hostUpdate,
          inGame: false,
          missionEnded: false,
          pausedBy: null,
          objectiveClaimedWave: 0,
          clients: new Map([[conn.id, conn]]),
          chatHistory: [],
        };
        rooms.set(code, room);
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:join') {
        const isAdmin =
          isAdminDeveloper(conn.player.name) ||
          (typeof msg.name === 'string' && isAdminDeveloper(msg.name));
        let code = sanitizeRoomCode(msg.code);
        if (!code) {
          if (!isAdmin) {
            sendMsg(ws, {
              type: 'room:error',
              message: 'Enter a valid 4-8 character room code. Only Admin can join without codes.',
            });
            return;
          }
          // Admin bypass without code: join the active open room
          const targetRoom =
            Array.from(rooms.values()).find(
              (r) => r.clients.size < MAX_PLAYERS_PER_ROOM && !r.clients.has(conn.id)
            ) || Array.from(rooms.values())[0];
          if (!targetRoom) {
            sendMsg(ws, {
              type: 'room:error',
              message: 'No active SWAT rooms found to join without codes.',
            });
            return;
          }
          code = targetRoom.code;
        }
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'room:error', message: `Room "${code}" was not found.` });
          return;
        }
        if (room.clients.size >= MAX_PLAYERS_PER_ROOM && !room.clients.has(conn.id)) {
          sendMsg(ws, { type: 'room:error', message: `Room "${code}" is full (4/4 SWAT players).` });
          return;
        }
        const guestUpdate =
          typeof msg.gameUpdate === 'number' && Number.isFinite(msg.gameUpdate) ? Math.floor(msg.gameUpdate) : 0;
        if (guestUpdate !== room.hostUpdate) {
          sendMsg(ws, {
            type: 'room:error',
            reasonCode: 'version_mismatch',
            requiredUpdate: room.hostUpdate,
            hostUpdate: room.hostUpdate,
            message:
              guestUpdate > room.hostUpdate
                ? `WRONG UPDATE — Room "${code}" Host is on older Update #${room.hostUpdate} (v.${room.hostUpdate}), while you are on v.${guestUpdate}.`
                : `WRONG UPDATE — You are not on the right update (${guestUpdate > 0 ? `v.${guestUpdate}` : 'older build'}). Room "${code}" requires Update #${room.hostUpdate} (v.${room.hostUpdate}).`,
          });
          return;
        }
        leaveCurrentRoom(conn);
        const slot = assignNextSlot(room);
        const name = sanitizeName(msg.name, slot);
        const titleIds = sanitizePlayerTitles(msg.titleIds, msg.titleId);
        conn.roomCode = room.code;
        conn.player = {
          id: conn.id,
          name,
          titleId: titleIds[0] ?? null,
          titleIds,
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
        room.clients.set(conn.id, conn);
        if (room.inGame) {
          const players = getRoomPlayers(room);
          sendMsg(conn.ws, {
            type: 'room:state',
            roomCode: room.code,
            selfId: conn.id,
            inGame: true,
            pausedBy: room.pausedBy,
            players,
          });
          sendMsg(conn.ws, {
            type: 'match:started',
            roomCode: room.code,
            pausedBy: room.pausedBy,
            players,
          });
        }
        broadcastRoomState(room);
        if (room.chatHistory.length > 0) {
          sendMsg(conn.ws, {
            type: 'coop:chat_history',
            messages: room.chatHistory,
          });
        }
        pushAndBroadcastRoomChat(room, {
          id: `sys_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          senderId: 'system',
          senderName: 'SYSTEM',
          badgeColor: 0x66bb6a,
          isSystem: true,
          text: `${conn.player.name} joined the squad.`,
          timestamp: Date.now(),
        });
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom(conn);
        return;
      }

      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room) return;

      if (msg.type === 'room:ready') {
        conn.player.ready = Boolean(msg.ready);
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:title') {
        const titleIds = sanitizePlayerTitles(msg.titleIds, msg.titleId);
        conn.player.titleIds = titleIds;
        conn.player.titleId = titleIds[0] ?? null;
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'match:start') {
        if (room.hostId !== conn.id) return;
        room.inGame = true;
        room.missionEnded = false;
        room.pausedBy = null;
        room.objectiveClaimedWave = 0;
        for (const c of room.clients.values()) {
          c.player.alive = true;
          c.player.downed = false;
          c.player.hp = 100;
          c.player.maxHp = 100;
          c.player.kills = 0;
          c.player.headshots = 0;
          c.player.credits = 200;
          c.player.score = 0;
        }
        const players = getRoomPlayers(room);
        broadcastToRoom(room, { type: 'match:started', roomCode: room.code, pausedBy: null, players });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'match:return_lobby') {
        if (room.hostId !== conn.id) return;
        room.inGame = false;
        room.missionEnded = false;
        room.pausedBy = null;
        const players = getRoomPlayers(room);
        broadcastToRoom(room, { type: 'match:lobby', roomCode: room.code, pausedBy: null, players });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'match:pause') {
        if (!room.inGame || room.missionEnded) return;
        if (msg.paused) {
          if (!room.pausedBy) {
            room.pausedBy = { id: conn.id, name: conn.player.name };
          }
        } else {
          if (room.pausedBy && (room.pausedBy.id === conn.id || room.hostId === conn.id)) {
            room.pausedBy = null;
          }
        }
        broadcastToRoom(room, {
          type: 'match:pause',
          paused: Boolean(room.pausedBy),
          pausedBy: room.pausedBy,
        });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'player:state' && msg.state && typeof msg.state === 'object') {
        const s = msg.state;
        const weapon = VALID_WEAPONS.has(s.weapon) ? s.weapon : 'p17';
        const camoId = typeof s.camoId === 'string' && VALID_CAMOS.has(s.camoId) ? s.camoId : 'default';
        const armorId = VALID_ARMORS.has(s.armorId) ? s.armorId : 'tier0';
        const hp = clampNum(s.hp, 0, 10000, 100);
        const maxHp = clampNum(s.maxHp, 1, 10000, 100);
        const downed = Boolean(s.downed);
        const kills = Math.floor(clampNum(s.kills, 0, 1_000_000, 0));
        const headshots = Math.floor(clampNum(s.headshots, 0, 1_000_000, 0));
        const credits = Math.floor(clampNum(s.credits, 0, 100_000_000, 0));
        const score = Math.floor(clampNum(s.score, 0, 1_000_000_000, 0));

        conn.player.hp = hp;
        conn.player.maxHp = maxHp;
        conn.player.downed = downed;
        conn.player.alive = hp > 0 && !downed;
        conn.player.weapon = weapon as MultiplayerPlayerSummary['weapon'];
        conn.player.kills = kills;
        conn.player.headshots = headshots;
        conn.player.credits = credits;
        conn.player.score = score;

        broadcastToRoom(
          room,
          {
            type: 'player:state',
            state: {
              id: conn.id,
              ...(typeof s.seq === 'number' && Number.isFinite(s.seq) ? { seq: Math.floor(s.seq) } : {}),
              x: clampNum(s.x, -120, 120, 0),
              y: clampNum(s.y, -2, 80, 0),
              z: clampNum(s.z, -120, 120, 12),
              ...(typeof s.vx === 'number' && Number.isFinite(s.vx) ? { vx: clampNum(s.vx, -30, 30, 0) } : {}),
              ...(typeof s.vy === 'number' && Number.isFinite(s.vy) ? { vy: clampNum(s.vy, -30, 30, 0) } : {}),
              ...(typeof s.vz === 'number' && Number.isFinite(s.vz) ? { vz: clampNum(s.vz, -30, 30, 0) } : {}),
              yaw: clampNum(s.yaw, -100, 100, 0),
              pitch: clampNum(s.pitch, -2, 2, 0),
              weapon: weapon as MultiplayerPlayerSummary['weapon'],
              camoId: camoId as CamoId,
              armorId: armorId as 'tier0' | 'tier1' | 'tier2' | 'tier3' | 'tier4' | 'tier5' | 'tier6' | 'tier7',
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
          conn.id
        );
        checkTeamMissionFailed(room);
        return;
      }

      if (msg.type === 'combat:shoot_fx' && msg.fx) {
        const fx = msg.fx;
        if (!Array.isArray(fx.start) || !Array.isArray(fx.end)) return;
        broadcastToRoom(
          room,
          {
            type: 'combat:shoot_fx',
            fromId: conn.id,
            fx: {
              fromId: conn.id,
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
          conn.id
        );
        return;
      }

      if (msg.type === 'combat:zombie_died') {
        if (room.hostId !== conn.id) return;
        broadcastToRoom(
          room,
          {
            type: 'combat:zombie_died',
            zombieId: Math.floor(clampNum(msg.zombieId, 0, 1e9, 0)),
            isHeadshot: Boolean(msg.isHeadshot),
            isExplosion: Boolean(msg.isExplosion),
            fromX: clampNum(msg.fromX, -120, 120, 0),
            fromZ: clampNum(msg.fromZ, -120, 120, 0),
          },
          conn.id
        );
        return;
      }

      if (msg.type === 'combat:hit_zombie') {
        const host = room.clients.get(room.hostId);
        if (!host || host.id === conn.id) return;
        if (!Array.isArray(msg.hitPt)) return;
        const kb: [number, number] | undefined =
          Array.isArray(msg.knockback) && msg.knockback.length >= 2
            ? [clampNum(msg.knockback[0], -25, 25, 0), clampNum(msg.knockback[1], -25, 25, 0)]
            : undefined;
        sendMsg(host.ws, {
          type: 'combat:hit_zombie',
          fromId: conn.id,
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
        const host = room.clients.get(room.hostId);
        if (!host || host.id === conn.id || !Array.isArray(msg.pos)) return;
        sendMsg(host.ws, {
          type: 'combat:explosion_req',
          fromId: conn.id,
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
        if (room.hostId !== conn.id) return;
        const target = room.clients.get(msg.targetId);
        if (!target) return;
        sendMsg(target.ws, {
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
        if (room.hostId !== conn.id) return;
        const credits = Math.round(clampNum(msg.credits, 0, 100000, 0));
        if (credits <= 0) return;
        for (const client of room.clients.values()) {
          if (client.id === conn.id) continue;
          if (msg.excludeId && client.id === msg.excludeId) continue;
          sendMsg(client.ws, {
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
        if (room.hostId !== conn.id) return;
        if (!Array.isArray(msg.start) || !Array.isArray(msg.vel)) return;
        broadcastToRoom(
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
          conn.id
        );
        return;
      }

      if (msg.type === 'player:damage') {
        if (room.hostId !== conn.id) return;
        const target = room.clients.get(msg.targetId);
        if (!target) return;
        sendMsg(target.ws, {
          type: 'player:damage',
          dmg: Math.round(clampNum(msg.dmg, 1, 5000, 10)),
          sx: clampNum(msg.sx, -120, 120, 0),
          sz: clampNum(msg.sz, -120, 120, 0),
        });
        return;
      }

      if (msg.type === 'player:revive_tick') {
        const target = room.clients.get(msg.targetId);
        if (!target || target.id === conn.id) return;
        sendMsg(target.ws, {
          type: 'player:revive_tick',
          fromId: conn.id,
          fromName: conn.player.name,
          targetId: target.id,
          progress: clampNum(msg.progress, 0, 1, 0),
          complete: Boolean(msg.complete),
        });
        return;
      }

      if (msg.type === 'door:action') {
        const host = room.clients.get(room.hostId);
        if (!host) return;
        sendMsg(host.ws, {
          type: 'door:action',
          fromId: conn.id,
          doorIdx: Math.floor(clampNum(msg.doorIdx, 0, 500, 0)),
          action: msg.action === 'upgrade' ? 'upgrade' : 'toggle',
        });
        return;
      }

      if (msg.type === 'wave:rush') {
        const host = room.clients.get(room.hostId);
        if (!host) return;
        sendMsg(host.ws, { type: 'wave:rush', fromId: conn.id });
        return;
      }

      if (msg.type === 'pickup:claim') {
        const host = room.clients.get(room.hostId);
        if (!host) return;
        sendMsg(host.ws, {
          type: 'pickup:claim',
          fromId: conn.id,
          pickupId: Math.floor(clampNum(msg.pickupId, 0, 1e9, 0)),
        });
        return;
      }

      if (msg.type === 'pickup:granted') {
        if (room.hostId !== conn.id) return;
        if (!VALID_PICKUPS.has(msg.kind)) return;
        if (msg.targetId === 'all') {
          broadcastToRoom(room, { type: 'pickup:granted', kind: msg.kind }, conn.id);
        } else {
          const target = room.clients.get(msg.targetId);
          if (target) sendMsg(target.ws, { type: 'pickup:granted', kind: msg.kind });
        }
        return;
      }

      if (msg.type === 'admin:grant_player' && msg.gift && typeof msg.gift === 'object') {
        if (!isAdminDeveloper(conn.player.name)) return;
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
          fromName: conn.player.name,
          gift: sanitizedGift,
        };
        const isReviveGift =
          sanitizedGift.kind === 'heal_revive' ||
          sanitizedGift.kind === 'godlike_bundle' ||
          (sanitizedGift.kind === 'god_mode' && sanitizedGift.enabled);
        const markRevived = (p: typeof conn.player) => {
          if (!isReviveGift) return;
          p.downed = false;
          p.alive = true;
          p.hp = Math.max(100, p.maxHp);
        };
        if (msg.targetId === 'all') {
          for (const c of room.clients.values()) markRevived(c.player);
          broadcastToRoom(room, outMsg);
        } else if (msg.targetId === 'teammates') {
          for (const c of room.clients.values()) {
            if (c.id !== conn.id) markRevived(c.player);
          }
          broadcastToRoom(room, outMsg, conn.id);
        } else {
          const target = room.clients.get(msg.targetId);
          if (target) {
            markRevived(target.player);
            sendMsg(target.ws, outMsg);
          }
        }
        if (isReviveGift) {
          broadcastRoomState(room);
        }
        return;
      }

      if (msg.type === 'admin:world_action' && msg.action && typeof msg.action === 'object') {
        if (!isAdminDeveloper(conn.player.name)) return;
        const host = room.clients.get(room.hostId);
        if (!host) return;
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
          broadcastToRoom(room, {
            type: 'match:mission_failed',
            reason: `All SWAT officers are down! (${conn.player.name} ended the mission)`,
          });
          broadcastRoomState(room);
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
        sendMsg(host.ws, {
          type: 'admin:world_action',
          fromName: conn.player.name,
          action: sanitizedAction,
        });
        return;
      }

      if (msg.type === 'coop:time_freeze') {
        if (!room.inGame || room.missionEnded) return;
        const duration = clampNum(msg.duration, 0.5, 20, 5);
        broadcastToRoom(
          room,
          {
            type: 'coop:time_freeze',
            fromId: conn.id,
            fromName: conn.player.name,
            duration,
          },
          conn.id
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
        broadcastToRoom(
          room,
          {
            type: 'deploy:placed',
            fromId: conn.id,
            id: cleanId,
            kind: sanitizeDeployableKind(msg.kind),
            x: clampNum(msg.x, -120, 120, 0),
            z: clampNum(msg.z, -120, 120, 0),
            ry: clampNum(msg.ry, -Math.PI * 2, Math.PI * 2, 0),
            mapStage: stage,
          },
          conn.id
        );
        return;
      }

      if (msg.type === 'deploy:removed') {
        const cleanId =
          typeof msg.id === 'string' ? msg.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
        if (!cleanId) return;
        broadcastToRoom(
          room,
          {
            type: 'deploy:removed',
            fromId: conn.id,
            id: cleanId,
            kind: sanitizeDeployableKind(msg.kind),
          },
          conn.id
        );
        return;
      }

      if (msg.type === 'deploy:repair') {
        const cleanId = typeof msg.id === 'string' ? msg.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) : '';
        if (!cleanId) return;
        broadcastToRoom(room, { type: 'deploy:repair', fromId: conn.id, id: cleanId, kind: 'barricade' }, conn.id);
        return;
      }

      if (msg.type === 'objective:claim') {
        if (!room.inGame || room.missionEnded) return;
        const wave = Math.floor(clampNum(msg.wave, 1, 100000, 0));
        if (wave <= room.objectiveClaimedWave) return;
        room.objectiveClaimedWave = wave;
        broadcastToRoom(room, {
          type: 'objective:won',
          wave,
          winnerId: conn.id,
          winnerName: conn.player.name,
        });
        return;
      }

      if (msg.type === 'coop:ammo_bought') {
        const buyerName =
          typeof msg.buyerName === 'string' && msg.buyerName.trim()
            ? msg.buyerName.trim().slice(0, 16)
            : conn.player.name;
        broadcastToRoom(
          room,
          {
            type: 'coop:ammo_share',
            fromId: conn.id,
            buyerName,
          },
          conn.id
        );
        return;
      }

      if (msg.type === 'coop:player_loadout' && msg.loadout && typeof msg.loadout === 'object') {
        const host = room.clients.get(room.hostId);
        if (!host || host.id === conn.id) return;
        sendMsg(host.ws, {
          type: 'coop:player_loadout',
          fromId: conn.id,
          loadout: msg.loadout,
          restored: Boolean(msg.restored),
        });
        return;
      }

      if (msg.type === 'coop:restore_player' && msg.loadout && typeof msg.loadout === 'object') {
        if (room.hostId !== conn.id) return;
        const target = room.clients.get(msg.targetId);
        if (!target) return;
        sendMsg(target.ws, {
          type: 'coop:restore_player',
          loadout: msg.loadout,
        });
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
          id: cleanClientId || `msg_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
          senderId: conn.id,
          senderName: conn.player.name,
          badgeColor: conn.player.badgeColor,
          isHost: room.hostId === conn.id,
          text,
          timestamp: Date.now(),
        };
        pushAndBroadcastRoomChat(room, chatMsg);
        return;
      }

      if (msg.type === 'world:snapshot' && msg.snapshot) {
        if (room.hostId !== conn.id) return;
        broadcastToRoom(room, { type: 'world:snapshot', snapshot: msg.snapshot }, conn.id);
      }
    });

    ws.on('close', () => {
      cleanupRelayMembership();
      leaveCurrentRoom(conn);
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      const sock = ws as WebSocket & { _dzAlive?: boolean };
      if (sock._dzAlive === false) {
        ws.terminate();
        continue;
      }
      sock._dzAlive = false;
      ws.ping();
    }
  }, 25000);
  wss.on('close', () => {
    clearInterval(heartbeat);
    clearInterval(onlinePruneTimer);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        allowedHosts: true,
        ws: {
          server,
          path: '/__vite_hmr',
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndexFile = path.join(distDir, 'index.html');
    const singleFilePath = path.resolve(__dirname, 'dead-zone-3d-singlefile.html');
    app.get('/__dz_standalone.html', (_req, res) => {
      const chosen = fs.existsSync(distIndexFile)
        ? distIndexFile
        : fs.existsSync(singleFilePath)
          ? singleFilePath
          : null;
      if (chosen) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.sendFile(chosen);
      } else {
        res.status(404).send('Standalone bundle not found. Run npm run build first.');
      }
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(distIndexFile)) {
        res.sendFile(distIndexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Dead Zone 3D server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Dead Zone 3D server:', err);
  process.exit(1);
});

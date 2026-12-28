import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  clampMaxPlayers,
  ClientMessage,
  generateRoomCode,
  isFiniteNumber,
  isValidAnyItemId,
  isValidBlockId,
  isValidRoomCode,
  isValidWorldCoord,
  MAX_ROOM_DROPS,
  MAX_ROOM_EDITS,
  NetDropItem,
  normalizeRoomCode,
  RemotePlayerState,
  RoomSnapshot,
  sanitizeChestSlots,
  sanitizePlayerName,
  sanitizeSkinColor,
  ServerMessage,
  SlidingRateLimiter,
} from './src/game/netProtocol.ts';
import { BlockType, GameMode, InventorySlot, WeatherType } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ServerPlayer extends RemotePlayerState {
  reconnectToken: string;
  ws: WebSocket | null;
  lastSeen: number;
  disconnectedAt: number | null;
  moveLimiter: SlidingRateLimiter;
  actionLimiter: SlidingRateLimiter;
}

interface ServerRoom {
  roomCode: string;
  seed: number;
  mode: GameMode;
  maxPlayers: number;
  hostId: string;
  createdAt: number;
  emptySince: number | null;
  timeOfDay: number;
  dayCount: number;
  weather: WeatherType;
  players: Map<string, ServerPlayer>;
  edits: Map<string, number>;
  doors: Map<string, boolean>;
  chests: Map<string, (InventorySlot | null)[]>;
  drops: Map<string, NetDropItem>;
}

const rooms = new Map<string, ServerRoom>();
const socketMeta = new WeakMap<WebSocket, { roomCode: string; playerId: string; alive: boolean }>();

const DISCONNECT_GRACE_MS = 35_000;
const EMPTY_ROOM_TTL_MS = 5 * 60_000;
const HEARTBEAT_INTERVAL_MS = 15_000;

function sendJson(ws: WebSocket | null, msg: ServerMessage) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Socket may have closed concurrently
  }
}

function broadcast(room: ServerRoom, msg: ServerMessage, excludePlayerId?: string) {
  const payload = JSON.stringify(msg);
  for (const player of room.players.values()) {
    if (excludePlayerId && player.id === excludePlayerId) continue;
    if (!player.ws || player.ws.readyState !== WebSocket.OPEN) continue;
    try {
      player.ws.send(payload);
    } catch {
      // Ignore closed socket
    }
  }
}

function toRemoteState(p: ServerPlayer, hostId: string): RemotePlayerState {
  return {
    id: p.id,
    name: p.name,
    skinColor: p.skinColor,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    walking: p.walking,
    jumping: p.jumping,
    sprinting: p.sprinting,
    heldItemId: p.heldItemId,
    swingSeq: p.swingSeq,
    isHost: p.id === hostId,
    connected: p.connected,
  };
}

function getConnectedCount(room: ServerRoom): number {
  let count = 0;
  for (const p of room.players.values()) {
    if (p.connected) count++;
  }
  return count;
}

function createUniqueRoomCode(): string {
  for (let i = 0; i < 64; i++) {
    const code = generateRoomCode();
    if (!rooms.has(code)) return code;
  }
  return generateRoomCode();
}

function buildSnapshot(room: ServerRoom, self: ServerPlayer): RoomSnapshot {
  const players: RemotePlayerState[] = [];
  for (const p of room.players.values()) {
    if (p.connected || p.id === self.id) {
      players.push(toRemoteState(p, room.hostId));
    }
  }
  return {
    roomCode: room.roomCode,
    seed: room.seed,
    mode: room.mode,
    maxPlayers: room.maxPlayers,
    hostId: room.hostId,
    youId: self.id,
    reconnectToken: self.reconnectToken,
    timeOfDay: room.timeOfDay,
    dayCount: room.dayCount,
    weather: room.weather,
    players,
    edits: Array.from(room.edits.entries()),
    doors: Array.from(room.doors.entries()),
    chests: Array.from(room.chests.entries()),
    drops: Array.from(room.drops.values()),
  };
}

function migrateHostIfNeeded(room: ServerRoom, previousHostId: string) {
  if (room.hostId !== previousHostId) return;
  const currentHost = room.players.get(room.hostId);
  if (currentHost && currentHost.connected) return;

  for (const p of room.players.values()) {
    if (p.connected) {
      room.hostId = p.id;
      broadcast(room, {
        type: 'room:host_changed',
        hostId: p.id,
        hostName: p.name,
      });
      return;
    }
  }
}

function removePlayerFromRoom(
  room: ServerRoom,
  playerId: string,
  reason: 'leave' | 'disconnect' | 'kick',
) {
  const player = room.players.get(playerId);
  if (!player) return;
  room.players.delete(playerId);

  broadcast(room, {
    type: 'player:left',
    playerId,
    name: player.name,
    reason,
  });

  if (room.hostId === playerId) {
    migrateHostIfNeeded(room, playerId);
  }

  if (getConnectedCount(room) === 0 && room.players.size === 0) {
    room.emptySince = Date.now();
  }
}

function markPlayerDisconnected(ws: WebSocket) {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const player = room.players.get(meta.playerId);
  if (!player || player.ws !== ws) return;

  player.ws = null;
  player.connected = false;
  player.disconnectedAt = Date.now();
  player.walking = false;
  player.jumping = false;
  player.sprinting = false;

  broadcast(
    room,
    { type: 'player:updated', player: toRemoteState(player, room.hostId) },
    player.id,
  );

  if (room.hostId === player.id) {
    migrateHostIfNeeded(room, player.id);
  }

  if (getConnectedCount(room) === 0) {
    room.emptySince = Date.now();
  }
}

function makeEditKey(x: number, y: number, z: number): string {
  return `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
}

function isAllowedOrigin(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return true; // Non-browser clients / same-origin CLI tests
  try {
    const o = new URL(origin);
    const hostname = o.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
      return true;
    }
    if (hostHeader) {
      const reqHost = hostHeader.split(':')[0].toLowerCase();
      if (hostname === reqHost) return true;
    }
    const appUrl = process.env.APP_URL;
    if (appUrl) {
      const a = new URL(appUrl);
      if (o.host.toLowerCase() === a.host.toLowerCase()) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function handleMessage(ws: WebSocket, rawText: string) {
  let msg: ClientMessage;
  try {
    msg = JSON.parse(rawText) as ClientMessage;
  } catch {
    sendJson(ws, { type: 'room:error', code: 'INVALID', message: 'Format pesan tidak valid.' });
    return;
  }
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
    return;
  }

  if (msg.type === 'ping') {
    sendJson(ws, {
      type: 'pong',
      clientTime: isFiniteNumber(msg.clientTime) ? msg.clientTime : Date.now(),
      serverTime: Date.now(),
    });
    return;
  }

  // Handle room creation
  if (msg.type === 'room:create') {
    // Clean up any previous room membership on this socket
    const prevMeta = socketMeta.get(ws);
    if (prevMeta) {
      const prevRoom = rooms.get(prevMeta.roomCode);
      if (prevRoom) removePlayerFromRoom(prevRoom, prevMeta.playerId, 'leave');
    }

    const roomCode = createUniqueRoomCode();
    const playerId = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(20).toString('hex');
    const mode: GameMode = msg.mode === 'creative' ? 'creative' : 'survival';
    const maxPlayers = clampMaxPlayers(msg.maxPlayers);
    const seed =
      isFiniteNumber(msg.seed) && Number.isInteger(msg.seed) && msg.seed >= 1 && msg.seed <= 9999999
        ? msg.seed
        : Math.floor(Math.random() * 90000) + 1000;

    const player: ServerPlayer = {
      id: playerId,
      name: sanitizePlayerName(msg.playerName),
      skinColor: sanitizeSkinColor(msg.skinColor),
      x: 0.5,
      y: 32,
      z: 0.5,
      yaw: 0,
      pitch: 0,
      walking: false,
      jumping: false,
      sprinting: false,
      heldItemId: 0,
      swingSeq: 0,
      isHost: true,
      connected: true,
      reconnectToken,
      ws,
      lastSeen: Date.now(),
      disconnectedAt: null,
      moveLimiter: new SlidingRateLimiter(30, 1000),
      actionLimiter: new SlidingRateLimiter(45, 1000),
    };

    const room: ServerRoom = {
      roomCode,
      seed,
      mode,
      maxPlayers,
      hostId: playerId,
      createdAt: Date.now(),
      emptySince: null,
      timeOfDay: 0.22,
      dayCount: 1,
      weather: 'clear',
      players: new Map([[playerId, player]]),
      edits: new Map(),
      doors: new Map(),
      chests: new Map(),
      drops: new Map(),
    };
    rooms.set(roomCode, room);
    socketMeta.set(ws, { roomCode, playerId, alive: true });
    sendJson(ws, { type: 'room:joined', snapshot: buildSnapshot(room, player) });
    return;
  }

  // Handle room join
  if (msg.type === 'room:join') {
    const code = normalizeRoomCode(msg.roomCode);
    if (!isValidRoomCode(code)) {
      sendJson(ws, {
        type: 'room:error',
        code: 'BAD_CODE',
        message: 'Kode room tidak valid. Gunakan 6 karakter huruf/angka.',
      });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      sendJson(ws, {
        type: 'room:error',
        code: 'NOT_FOUND',
        message: `Room ${code} tidak ditemukan atau sudah ditutup.`,
      });
      return;
    }

    const activeCount = getConnectedCount(room);
    if (activeCount >= room.maxPlayers) {
      sendJson(ws, {
        type: 'room:error',
        code: 'FULL',
        message: `Room ${code} sudah penuh (${activeCount}/${room.maxPlayers}).`,
      });
      return;
    }

    const prevMeta = socketMeta.get(ws);
    if (prevMeta) {
      const prevRoom = rooms.get(prevMeta.roomCode);
      if (prevRoom) removePlayerFromRoom(prevRoom, prevMeta.playerId, 'leave');
    }

    const playerId = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(20).toString('hex');
    const player: ServerPlayer = {
      id: playerId,
      name: sanitizePlayerName(msg.playerName),
      skinColor: sanitizeSkinColor(msg.skinColor),
      x: 2.5,
      y: 32,
      z: 2.5,
      yaw: 0,
      pitch: 0,
      walking: false,
      jumping: false,
      sprinting: false,
      heldItemId: 0,
      swingSeq: 0,
      isHost: false,
      connected: true,
      reconnectToken,
      ws,
      lastSeen: Date.now(),
      disconnectedAt: null,
      moveLimiter: new SlidingRateLimiter(30, 1000),
      actionLimiter: new SlidingRateLimiter(45, 1000),
    };

    room.emptySince = null;
    room.players.set(playerId, player);
    socketMeta.set(ws, { roomCode: code, playerId, alive: true });

    sendJson(ws, { type: 'room:joined', snapshot: buildSnapshot(room, player) });
    broadcast(room, { type: 'player:joined', player: toRemoteState(player, room.hostId) }, playerId);
    return;
  }

  // Handle reconnect with token (prevents duplicate avatars!)
  if (msg.type === 'room:reconnect') {
    const code = normalizeRoomCode(msg.roomCode);
    if (!isValidRoomCode(code) || typeof msg.reconnectToken !== 'string' || msg.reconnectToken.length < 16) {
      sendJson(ws, {
        type: 'room:error',
        code: 'BAD_CODE',
        message: 'Sesi reconnect tidak valid.',
      });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      sendJson(ws, {
        type: 'room:error',
        code: 'NOT_FOUND',
        message: `Room ${code} sudah tidak tersedia.`,
      });
      return;
    }

    let existing: ServerPlayer | null = null;
    for (const p of room.players.values()) {
      if (p.reconnectToken === msg.reconnectToken) {
        existing = p;
        break;
      }
    }

    if (!existing) {
      // Fallback: try normal join if room has space
      if (getConnectedCount(room) >= room.maxPlayers) {
        sendJson(ws, {
          type: 'room:error',
          code: 'FULL',
          message: `Room ${code} sudah penuh.`,
        });
        return;
      }
      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(20).toString('hex');
      const player: ServerPlayer = {
        id: playerId,
        name: sanitizePlayerName(msg.playerName),
        skinColor: sanitizeSkinColor(msg.skinColor),
        x: 2.5,
        y: 32,
        z: 2.5,
        yaw: 0,
        pitch: 0,
        walking: false,
        jumping: false,
        sprinting: false,
        heldItemId: 0,
        swingSeq: 0,
        isHost: false,
        connected: true,
        reconnectToken,
        ws,
        lastSeen: Date.now(),
        disconnectedAt: null,
        moveLimiter: new SlidingRateLimiter(30, 1000),
        actionLimiter: new SlidingRateLimiter(45, 1000),
      };
      room.emptySince = null;
      room.players.set(playerId, player);
      socketMeta.set(ws, { roomCode: code, playerId, alive: true });
      sendJson(ws, { type: 'room:joined', snapshot: buildSnapshot(room, player) });
      broadcast(room, { type: 'player:joined', player: toRemoteState(player, room.hostId) }, playerId);
      return;
    }

    // Close old socket if somehow still lingering
    if (existing.ws && existing.ws !== ws) {
      try {
        existing.ws.close(1000, 'Reconnected elsewhere');
      } catch {
        // Ignore
      }
    }

    existing.ws = ws;
    existing.connected = true;
    existing.disconnectedAt = null;
    existing.lastSeen = Date.now();
    existing.name = sanitizePlayerName(msg.playerName);
    existing.skinColor = sanitizeSkinColor(msg.skinColor);
    room.emptySince = null;
    socketMeta.set(ws, { roomCode: code, playerId: existing.id, alive: true });

    sendJson(ws, { type: 'room:joined', snapshot: buildSnapshot(room, existing) });
    broadcast(room, { type: 'player:updated', player: toRemoteState(existing, room.hostId) }, existing.id);
    return;
  }

  // All remaining messages require an active room membership
  const meta = socketMeta.get(ws);
  if (!meta) return;
  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const player = room.players.get(meta.playerId);
  if (!player) return;

  player.lastSeen = Date.now();

  if (msg.type === 'room:leave') {
    removePlayerFromRoom(room, player.id, 'leave');
    socketMeta.delete(ws);
    return;
  }

  if (msg.type === 'player:move') {
    if (!player.moveLimiter.allow()) return;
    if (!isFiniteNumber(msg.x) || !isFiniteNumber(msg.y) || !isFiniteNumber(msg.z)) return;
    if (!isFiniteNumber(msg.yaw) || !isFiniteNumber(msg.pitch)) return;
    if (Math.abs(msg.x) > 4096 || Math.abs(msg.z) > 4096 || msg.y < -10 || msg.y > 128) return;

    player.x = msg.x;
    player.y = msg.y;
    player.z = msg.z;
    player.yaw = msg.yaw;
    player.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, msg.pitch));
    player.walking = Boolean(msg.walking);
    player.jumping = Boolean(msg.jumping);
    player.sprinting = Boolean(msg.sprinting);
    player.heldItemId = isValidAnyItemId(msg.heldItemId) ? msg.heldItemId : 0;

    broadcast(
      room,
      {
        type: 'player:moved',
        playerId: player.id,
        x: player.x,
        y: player.y,
        z: player.z,
        yaw: player.yaw,
        pitch: player.pitch,
        walking: player.walking,
        jumping: player.jumping,
        sprinting: player.sprinting,
        heldItemId: player.heldItemId,
      },
      player.id,
    );
    return;
  }

  if (msg.type === 'player:swing') {
    if (!player.actionLimiter.allow()) return;
    player.swingSeq += 1;
    broadcast(room, { type: 'player:swung', playerId: player.id, swingSeq: player.swingSeq }, player.id);
    return;
  }

  if (msg.type === 'world:block') {
    if (!player.actionLimiter.allow()) {
      sendJson(ws, { type: 'room:error', code: 'RATE_LIMIT', message: 'Terlalu banyak aksi sekaligus.' });
      return;
    }
    if (!isValidWorldCoord(msg.x, msg.y, msg.z) || !isValidBlockId(msg.blockId)) return;
    const x = Math.floor(msg.x);
    const y = Math.floor(msg.y);
    const z = Math.floor(msg.z);
    const key = makeEditKey(x, y, z);

    if (room.edits.size < MAX_ROOM_EDITS || room.edits.has(key)) {
      room.edits.set(key, msg.blockId);
    }
    if (msg.blockId === BlockType.AIR) {
      room.doors.delete(key);
      room.chests.delete(key);
    }

    broadcast(room, {
      type: 'world:block',
      x,
      y,
      z,
      blockId: msg.blockId,
      byPlayerId: player.id,
    });
    return;
  }

  if (msg.type === 'world:door') {
    if (!player.actionLimiter.allow()) return;
    if (!isValidWorldCoord(msg.x, msg.y, msg.z)) return;
    const x = Math.floor(msg.x);
    const y = Math.floor(msg.y);
    const z = Math.floor(msg.z);
    const open = Boolean(msg.open);
    room.doors.set(makeEditKey(x, y, z), open);
    broadcast(room, {
      type: 'world:door',
      x,
      y,
      z,
      open,
      byPlayerId: player.id,
    });
    return;
  }

  if (msg.type === 'world:chest') {
    if (!player.actionLimiter.allow()) return;
    if (!isValidWorldCoord(msg.x, msg.y, msg.z)) return;
    const cleanSlots = sanitizeChestSlots(msg.slots);
    if (!cleanSlots) return;
    const x = Math.floor(msg.x);
    const y = Math.floor(msg.y);
    const z = Math.floor(msg.z);
    room.chests.set(makeEditKey(x, y, z), cleanSlots);
    broadcast(
      room,
      {
        type: 'world:chest',
        x,
        y,
        z,
        slots: cleanSlots,
        byPlayerId: player.id,
      },
      player.id,
    );
    return;
  }

  if (msg.type === 'world:time') {
    if (room.hostId !== player.id) return;
    if (!isFiniteNumber(msg.timeOfDay) || !isFiniteNumber(msg.dayCount)) return;
    room.timeOfDay = ((msg.timeOfDay % 1) + 1) % 1;
    room.dayCount = Math.max(1, Math.floor(msg.dayCount));
    room.weather = msg.weather === 'rain' ? 'rain' : 'clear';
    broadcast(
      room,
      {
        type: 'world:time',
        timeOfDay: room.timeOfDay,
        dayCount: room.dayCount,
        weather: room.weather,
      },
      player.id,
    );
    return;
  }

  if (msg.type === 'drop:spawn') {
    if (!player.actionLimiter.allow()) return;
    if (!isValidAnyItemId(msg.itemId) || msg.itemId === BlockType.AIR) return;
    if (typeof msg.count !== 'number' || !Number.isInteger(msg.count) || msg.count < 1 || msg.count > 64) return;
    if (!isFiniteNumber(msg.x) || !isFiniteNumber(msg.y) || !isFiniteNumber(msg.z)) return;
    if (Math.abs(msg.x) > 4096 || Math.abs(msg.z) > 4096 || msg.y < 0 || msg.y > 128) return;

    // Evict oldest drop if room hits cap
    if (room.drops.size >= MAX_ROOM_DROPS) {
      const oldestKey = room.drops.keys().next().value;
      if (oldestKey) {
        room.drops.delete(oldestKey);
        broadcast(room, { type: 'drop:removed', dropId: oldestKey });
      }
    }

    const drop: NetDropItem = {
      dropId: crypto.randomUUID(),
      itemId: msg.itemId,
      count: msg.count,
      x: msg.x,
      y: msg.y,
      z: msg.z,
      vy: isFiniteNumber(msg.vy) ? Math.max(-10, Math.min(10, msg.vy)) : 3.0,
      createdAt: Date.now(),
    };
    if (
      typeof msg.durability === 'number' &&
      Number.isInteger(msg.durability) &&
      msg.durability >= 0 &&
      msg.durability <= 5000
    ) {
      drop.durability = msg.durability;
    }

    room.drops.set(drop.dropId, drop);
    broadcast(room, { type: 'drop:spawned', drop });
    return;
  }

  // ATOMIC server-authoritative item pickup — prevents duplication!
  if (msg.type === 'drop:pickup') {
    if (typeof msg.dropId !== 'string' || msg.dropId.length < 4 || msg.dropId.length > 64) return;
    const drop = room.drops.get(msg.dropId);
    if (!drop) {
      sendJson(ws, { type: 'drop:pickup_denied', dropId: msg.dropId });
      return;
    }
    // Atomically delete before sending response so concurrent pickup ALWAYS has exactly 1 winner
    room.drops.delete(msg.dropId);
    sendJson(ws, { type: 'drop:pickup_ok', drop });
    broadcast(room, { type: 'drop:removed', dropId: msg.dropId, pickedById: player.id });
    return;
  }

  if (msg.type === 'host:kick') {
    if (room.hostId !== player.id) {
      sendJson(ws, { type: 'room:error', code: 'FORBIDDEN', message: 'Hanya host yang dapat mengeluarkan pemain.' });
      return;
    }
    if (typeof msg.targetId !== 'string' || msg.targetId === player.id) return;
    const target = room.players.get(msg.targetId);
    if (!target) return;
    sendJson(target.ws, { type: 'room:kicked', message: 'Kamu dikeluarkan oleh host room.' });
    if (target.ws) {
      socketMeta.delete(target.ws);
      target.ws.close(1000, 'Kicked by host');
    }
    removePlayerFromRoom(room, target.id, 'kick');
    return;
  }

  if (msg.type === 'host:settings') {
    if (room.hostId !== player.id) return;
    const activeCount = getConnectedCount(room);
    room.maxPlayers = Math.max(activeCount, clampMaxPlayers(msg.maxPlayers));
    broadcast(room, { type: 'room:settings_updated', maxPlayers: room.maxPlayers });
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const room of rooms.values()) {
      totalPlayers += getConnectedCount(room);
    }
    res.json({ ok: true, rooms: rooms.size, players: totalPlayers });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = normalizeRoomCode(String(req.params.code ?? ''));
    if (!isValidRoomCode(code)) {
      res.status(400).json({ exists: false, error: 'Kode room tidak valid.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, error: 'Room tidak ditemukan.' });
      return;
    }
    const playerCount = getConnectedCount(room);
    res.json({
      exists: true,
      roomCode: room.roomCode,
      mode: room.mode,
      playerCount,
      maxPlayers: room.maxPlayers,
      full: playerCount >= room.maxPlayers,
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build belum tersedia. Jalankan npm run build.');
      }
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024,
  });

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
      if (reqUrl.pathname !== '/ws') {
        socket.destroy();
        return;
      }
      if (!isAllowedOrigin(req.headers.origin, req.headers.host)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    ws.on('pong', () => {
      const meta = socketMeta.get(ws);
      if (meta) meta.alive = true;
    });
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const meta = socketMeta.get(ws);
      if (meta) meta.alive = true;
      handleMessage(ws, data.toString('utf8'));
    });
    ws.on('close', () => {
      markPlayerDisconnected(ws);
    });
    ws.on('error', () => {
      markPlayerDisconnected(ws);
    });
  });

  // Periodic heartbeat + disconnected player cleanup + empty room GC
  const interval = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      for (const [pid, player] of room.players.entries()) {
        if (player.ws && player.ws.readyState === WebSocket.OPEN) {
          const meta = socketMeta.get(player.ws);
          if (meta) {
            if (!meta.alive) {
              player.ws.terminate();
              markPlayerDisconnected(player.ws);
              continue;
            }
            meta.alive = false;
            try {
              player.ws.ping();
            } catch {
              markPlayerDisconnected(player.ws);
            }
          }
        } else if (player.disconnectedAt && now - player.disconnectedAt > DISCONNECT_GRACE_MS) {
          removePlayerFromRoom(room, pid, 'disconnect');
        }
      }

      if (room.players.size === 0 && room.emptySince && now - room.emptySince > EMPTY_ROOM_TTL_MS) {
        rooms.delete(code);
      }
    }
  }, HEARTBEAT_INTERVAL_MS);

  server.on('close', () => {
    clearInterval(interval);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`GOBLOCK server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GOBLOCK server:', err);
  process.exit(1);
});

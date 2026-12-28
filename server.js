// server.ts
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";

// src/game/types.ts
var BlockType = /* @__PURE__ */ ((BlockType2) => {
  BlockType2[BlockType2["AIR"] = 0] = "AIR";
  BlockType2[BlockType2["GRASS"] = 1] = "GRASS";
  BlockType2[BlockType2["DIRT"] = 2] = "DIRT";
  BlockType2[BlockType2["STONE"] = 3] = "STONE";
  BlockType2[BlockType2["COBBLESTONE"] = 4] = "COBBLESTONE";
  BlockType2[BlockType2["OAK_WOOD"] = 5] = "OAK_WOOD";
  BlockType2[BlockType2["OAK_LEAVES"] = 6] = "OAK_LEAVES";
  BlockType2[BlockType2["SAND"] = 7] = "SAND";
  BlockType2[BlockType2["GRAVEL"] = 8] = "GRAVEL";
  BlockType2[BlockType2["GLASS"] = 9] = "GLASS";
  BlockType2[BlockType2["WATER"] = 10] = "WATER";
  BlockType2[BlockType2["COAL_ORE"] = 11] = "COAL_ORE";
  BlockType2[BlockType2["IRON_ORE"] = 12] = "IRON_ORE";
  BlockType2[BlockType2["GOLD_ORE"] = 13] = "GOLD_ORE";
  BlockType2[BlockType2["DIAMOND_ORE"] = 14] = "DIAMOND_ORE";
  BlockType2[BlockType2["PLANKS"] = 15] = "PLANKS";
  BlockType2[BlockType2["BRICKS"] = 16] = "BRICKS";
  BlockType2[BlockType2["SNOW"] = 17] = "SNOW";
  BlockType2[BlockType2["ICE"] = 18] = "ICE";
  BlockType2[BlockType2["CACTUS"] = 19] = "CACTUS";
  BlockType2[BlockType2["SPRUCE_WOOD"] = 20] = "SPRUCE_WOOD";
  BlockType2[BlockType2["SPRUCE_LEAVES"] = 21] = "SPRUCE_LEAVES";
  BlockType2[BlockType2["BEDROCK"] = 22] = "BEDROCK";
  BlockType2[BlockType2["CRAFTING_TABLE"] = 23] = "CRAFTING_TABLE";
  BlockType2[BlockType2["FURNACE"] = 24] = "FURNACE";
  BlockType2[BlockType2["CHEST"] = 25] = "CHEST";
  BlockType2[BlockType2["TORCH"] = 26] = "TORCH";
  BlockType2[BlockType2["LADDER"] = 27] = "LADDER";
  BlockType2[BlockType2["DOOR"] = 28] = "DOOR";
  BlockType2[BlockType2["FENCE"] = 29] = "FENCE";
  BlockType2[BlockType2["TRAPDOOR"] = 30] = "TRAPDOOR";
  BlockType2[BlockType2["FURNACE_LIT"] = 31] = "FURNACE_LIT";
  BlockType2[BlockType2["FARMLAND"] = 32] = "FARMLAND";
  BlockType2[BlockType2["FARMLAND_MOIST"] = 33] = "FARMLAND_MOIST";
  BlockType2[BlockType2["WHEAT_CROP"] = 34] = "WHEAT_CROP";
  BlockType2[BlockType2["CARROT_CROP"] = 35] = "CARROT_CROP";
  BlockType2[BlockType2["POTATO_CROP"] = 36] = "POTATO_CROP";
  BlockType2[BlockType2["BEETROOT_CROP"] = 37] = "BEETROOT_CROP";
  BlockType2[BlockType2["SUGAR_CANE"] = 38] = "SUGAR_CANE";
  BlockType2[BlockType2["PUMPKIN"] = 39] = "PUMPKIN";
  BlockType2[BlockType2["MELON"] = 40] = "MELON";
  BlockType2[BlockType2["HAY_BALE"] = 41] = "HAY_BALE";
  BlockType2[BlockType2["BOOKSHELF"] = 42] = "BOOKSHELF";
  BlockType2[BlockType2["SANDSTONE"] = 43] = "SANDSTONE";
  BlockType2[BlockType2["TERRACOTTA"] = 44] = "TERRACOTTA";
  BlockType2[BlockType2["PATH_BLOCK"] = 45] = "PATH_BLOCK";
  BlockType2[BlockType2["BED_BLOCK"] = 46] = "BED_BLOCK";
  BlockType2[BlockType2["BELL_BLOCK"] = 47] = "BELL_BLOCK";
  BlockType2[BlockType2["GLOWSTONE"] = 48] = "GLOWSTONE";
  return BlockType2;
})(BlockType || {});
var ItemType = /* @__PURE__ */ ((ItemType2) => {
  ItemType2[ItemType2["STICK"] = 100] = "STICK";
  ItemType2[ItemType2["COAL"] = 101] = "COAL";
  ItemType2[ItemType2["RAW_IRON"] = 102] = "RAW_IRON";
  ItemType2[ItemType2["IRON_INGOT"] = 103] = "IRON_INGOT";
  ItemType2[ItemType2["RAW_GOLD"] = 104] = "RAW_GOLD";
  ItemType2[ItemType2["GOLD_INGOT"] = 105] = "GOLD_INGOT";
  ItemType2[ItemType2["DIAMOND"] = 106] = "DIAMOND";
  ItemType2[ItemType2["ARROW"] = 107] = "ARROW";
  ItemType2[ItemType2["BOW"] = 108] = "BOW";
  ItemType2[ItemType2["RAW_FOOD"] = 109] = "RAW_FOOD";
  ItemType2[ItemType2["COOKED_FOOD"] = 110] = "COOKED_FOOD";
  ItemType2[ItemType2["WOOD_PICKAXE"] = 111] = "WOOD_PICKAXE";
  ItemType2[ItemType2["WOOD_AXE"] = 112] = "WOOD_AXE";
  ItemType2[ItemType2["WOOD_SHOVEL"] = 113] = "WOOD_SHOVEL";
  ItemType2[ItemType2["WOOD_SWORD"] = 114] = "WOOD_SWORD";
  ItemType2[ItemType2["STONE_PICKAXE"] = 115] = "STONE_PICKAXE";
  ItemType2[ItemType2["STONE_AXE"] = 116] = "STONE_AXE";
  ItemType2[ItemType2["STONE_SHOVEL"] = 117] = "STONE_SHOVEL";
  ItemType2[ItemType2["STONE_SWORD"] = 118] = "STONE_SWORD";
  ItemType2[ItemType2["IRON_PICKAXE"] = 119] = "IRON_PICKAXE";
  ItemType2[ItemType2["IRON_AXE"] = 120] = "IRON_AXE";
  ItemType2[ItemType2["IRON_SHOVEL"] = 121] = "IRON_SHOVEL";
  ItemType2[ItemType2["IRON_SWORD"] = 122] = "IRON_SWORD";
  ItemType2[ItemType2["GOLD_PICKAXE"] = 123] = "GOLD_PICKAXE";
  ItemType2[ItemType2["GOLD_AXE"] = 124] = "GOLD_AXE";
  ItemType2[ItemType2["GOLD_SHOVEL"] = 125] = "GOLD_SHOVEL";
  ItemType2[ItemType2["GOLD_SWORD"] = 126] = "GOLD_SWORD";
  ItemType2[ItemType2["DIAMOND_PICKAXE"] = 127] = "DIAMOND_PICKAXE";
  ItemType2[ItemType2["DIAMOND_AXE"] = 128] = "DIAMOND_AXE";
  ItemType2[ItemType2["DIAMOND_SHOVEL"] = 129] = "DIAMOND_SHOVEL";
  ItemType2[ItemType2["DIAMOND_SWORD"] = 130] = "DIAMOND_SWORD";
  ItemType2[ItemType2["STRING"] = 131] = "STRING";
  ItemType2[ItemType2["FLINT"] = 132] = "FLINT";
  ItemType2[ItemType2["FEATHER"] = 133] = "FEATHER";
  ItemType2[ItemType2["BUCKET"] = 134] = "BUCKET";
  ItemType2[ItemType2["MILK_BUCKET"] = 135] = "MILK_BUCKET";
  ItemType2[ItemType2["SHEARS"] = 136] = "SHEARS";
  ItemType2[ItemType2["WOOL"] = 137] = "WOOL";
  ItemType2[ItemType2["RAW_BEEF"] = 138] = "RAW_BEEF";
  ItemType2[ItemType2["COOKED_BEEF"] = 139] = "COOKED_BEEF";
  ItemType2[ItemType2["LEATHER"] = 140] = "LEATHER";
  ItemType2[ItemType2["RAW_PORKCHOP"] = 141] = "RAW_PORKCHOP";
  ItemType2[ItemType2["COOKED_PORKCHOP"] = 142] = "COOKED_PORKCHOP";
  ItemType2[ItemType2["RAW_CHICKEN"] = 143] = "RAW_CHICKEN";
  ItemType2[ItemType2["COOKED_CHICKEN"] = 144] = "COOKED_CHICKEN";
  ItemType2[ItemType2["EGG"] = 145] = "EGG";
  ItemType2[ItemType2["BONE"] = 146] = "BONE";
  ItemType2[ItemType2["FISH"] = 147] = "FISH";
  ItemType2[ItemType2["ENDER_PEARL"] = 148] = "ENDER_PEARL";
  ItemType2[ItemType2["ROTTEN_FLESH"] = 149] = "ROTTEN_FLESH";
  ItemType2[ItemType2["GUNPOWDER"] = 150] = "GUNPOWDER";
  ItemType2[ItemType2["SPIDER_EYE"] = 151] = "SPIDER_EYE";
  ItemType2[ItemType2["EMERALD"] = 152] = "EMERALD";
  ItemType2[ItemType2["WHEAT_SEEDS"] = 153] = "WHEAT_SEEDS";
  ItemType2[ItemType2["WHEAT"] = 154] = "WHEAT";
  ItemType2[ItemType2["BREAD"] = 155] = "BREAD";
  ItemType2[ItemType2["CARROT"] = 156] = "CARROT";
  ItemType2[ItemType2["POTATO"] = 157] = "POTATO";
  ItemType2[ItemType2["BEETROOT_SEEDS"] = 158] = "BEETROOT_SEEDS";
  ItemType2[ItemType2["BEETROOT"] = 159] = "BEETROOT";
  ItemType2[ItemType2["MELON_SLICE"] = 160] = "MELON_SLICE";
  ItemType2[ItemType2["MELON_SEEDS"] = 161] = "MELON_SEEDS";
  ItemType2[ItemType2["PUMPKIN_SEEDS"] = 162] = "PUMPKIN_SEEDS";
  ItemType2[ItemType2["PAPER"] = 163] = "PAPER";
  ItemType2[ItemType2["BOOK"] = 164] = "BOOK";
  ItemType2[ItemType2["ENCHANTED_BOOK"] = 165] = "ENCHANTED_BOOK";
  ItemType2[ItemType2["FISHING_ROD"] = 166] = "FISHING_ROD";
  ItemType2[ItemType2["WOOD_HOE"] = 167] = "WOOD_HOE";
  ItemType2[ItemType2["STONE_HOE"] = 168] = "STONE_HOE";
  ItemType2[ItemType2["IRON_HOE"] = 169] = "IRON_HOE";
  ItemType2[ItemType2["GOLD_HOE"] = 170] = "GOLD_HOE";
  ItemType2[ItemType2["DIAMOND_HOE"] = 171] = "DIAMOND_HOE";
  ItemType2[ItemType2["IRON_HELMET"] = 172] = "IRON_HELMET";
  ItemType2[ItemType2["IRON_CHESTPLATE"] = 173] = "IRON_CHESTPLATE";
  ItemType2[ItemType2["DIAMOND_HELMET"] = 174] = "DIAMOND_HELMET";
  ItemType2[ItemType2["DIAMOND_CHESTPLATE"] = 175] = "DIAMOND_CHESTPLATE";
  ItemType2[ItemType2["REDSTONE"] = 176] = "REDSTONE";
  ItemType2[ItemType2["LAPIS_LAZULI"] = 177] = "LAPIS_LAZULI";
  return ItemType2;
})(ItemType || {});

// src/game/netProtocol.ts
var ROOM_CODE_LENGTH = 6;
var ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var DEFAULT_MAX_PLAYERS = 8;
var MIN_ROOM_PLAYERS = 2;
var MAX_ROOM_PLAYERS = 16;
var MAX_PLAYER_NAME_LEN = 18;
var MAX_WORLD_COORD = 2048;
var WORLD_HEIGHT_LIMIT = 64;
var MAX_ROOM_DROPS = 250;
var MAX_ROOM_EDITS = 2e4;
var CHEST_SLOT_COUNT = 27;
var SKIN_PALETTE = [
  "#22c55e",
  // Emerald Classic
  "#38bdf8",
  // Sky Steve
  "#f59e0b",
  // Amber Explorer
  "#ef4444",
  // Crimson Knight
  "#a855f7",
  // Amethyst Mage
  "#ec4899",
  // Rose Builder
  "#14b8a6",
  // Teal Miner
  "#e2e8f0"
  // Frost Scout
];
var VALID_BLOCK_IDS = new Set(
  Object.values(BlockType).filter((v) => typeof v === "number")
);
var VALID_ITEM_IDS = /* @__PURE__ */ new Set([
  ...VALID_BLOCK_IDS,
  ...Object.values(ItemType).filter((v) => typeof v === "number")
]);
function generateRoomCode(rng = Math.random) {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(rng() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}
function normalizeRoomCode(raw) {
  return String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, ROOM_CODE_LENGTH);
}
function isValidRoomCode(raw) {
  const norm = normalizeRoomCode(raw);
  if (norm.length !== ROOM_CODE_LENGTH) return false;
  for (let i = 0; i < norm.length; i++) {
    if (!ROOM_CODE_ALPHABET.includes(norm[i])) return false;
  }
  return true;
}
function sanitizePlayerName(raw) {
  const str = typeof raw === "string" ? raw : "";
  const cleaned = str.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_PLAYER_NAME_LEN);
  return cleaned.length > 0 ? cleaned : "Pemain";
}
function sanitizeSkinColor(raw) {
  if (typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  return SKIN_PALETTE[0];
}
function clampMaxPlayers(raw) {
  const n = typeof raw === "number" ? Math.floor(raw) : DEFAULT_MAX_PLAYERS;
  if (!Number.isFinite(n)) return DEFAULT_MAX_PLAYERS;
  return Math.max(MIN_ROOM_PLAYERS, Math.min(MAX_ROOM_PLAYERS, n));
}
function isFiniteNumber(v) {
  return typeof v === "number" && Number.isFinite(v);
}
function isValidWorldCoord(x, y, z) {
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(z)) return false;
  return Math.abs(x) <= MAX_WORLD_COORD && Math.abs(z) <= MAX_WORLD_COORD && y >= 1 && y < WORLD_HEIGHT_LIMIT;
}
function isValidBlockId(id) {
  return typeof id === "number" && Number.isInteger(id) && VALID_BLOCK_IDS.has(id);
}
function isValidAnyItemId(id) {
  return typeof id === "number" && Number.isInteger(id) && VALID_ITEM_IDS.has(id);
}
function sanitizeChestSlots(raw) {
  if (!Array.isArray(raw) || raw.length !== CHEST_SLOT_COUNT) return null;
  const out = [];
  for (let i = 0; i < CHEST_SLOT_COUNT; i++) {
    const slot = raw[i];
    if (slot === null || slot === void 0) {
      out.push(null);
      continue;
    }
    if (typeof slot !== "object") return null;
    const s = slot;
    if (!isValidAnyItemId(s.blockId) || s.blockId === 0 /* AIR */) return null;
    if (typeof s.count !== "number" || !Number.isInteger(s.count) || s.count < 1 || s.count > 64) {
      return null;
    }
    const clean = { blockId: s.blockId, count: s.count };
    if (typeof s.durability === "number" && Number.isInteger(s.durability) && s.durability >= 0 && s.durability <= 5e3) {
      clean.durability = s.durability;
    }
    out.push(clean);
  }
  return out;
}
var SlidingRateLimiter = class {
  constructor(maxEvents, windowMs) {
    this.maxEvents = maxEvents;
    this.windowMs = windowMs;
    this.timestamps = [];
  }
  allow(now = Date.now()) {
    const cutoff = now - this.windowMs;
    while (this.timestamps.length > 0 && this.timestamps[0] <= cutoff) {
      this.timestamps.shift();
    }
    if (this.timestamps.length >= this.maxEvents) {
      return false;
    }
    this.timestamps.push(now);
    return true;
  }
};

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
var rooms = /* @__PURE__ */ new Map();
var socketMeta = /* @__PURE__ */ new WeakMap();
var DISCONNECT_GRACE_MS = 35e3;
var EMPTY_ROOM_TTL_MS = 5 * 6e4;
var HEARTBEAT_INTERVAL_MS = 15e3;
function sendJson(ws, msg) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
  }
}
function broadcast(room, msg, excludePlayerId) {
  const payload = JSON.stringify(msg);
  for (const player of room.players.values()) {
    if (excludePlayerId && player.id === excludePlayerId) continue;
    if (!player.ws || player.ws.readyState !== WebSocket.OPEN) continue;
    try {
      player.ws.send(payload);
    } catch {
    }
  }
}
function toRemoteState(p, hostId) {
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
    connected: p.connected
  };
}
function getConnectedCount(room) {
  let count = 0;
  for (const p of room.players.values()) {
    if (p.connected) count++;
  }
  return count;
}
function createUniqueRoomCode() {
  for (let i = 0; i < 64; i++) {
    const code = generateRoomCode();
    if (!rooms.has(code)) return code;
  }
  return generateRoomCode();
}
function buildSnapshot(room, self) {
  const players = [];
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
    drops: Array.from(room.drops.values())
  };
}
function migrateHostIfNeeded(room, previousHostId) {
  if (room.hostId !== previousHostId) return;
  const currentHost = room.players.get(room.hostId);
  if (currentHost && currentHost.connected) return;
  for (const p of room.players.values()) {
    if (p.connected) {
      room.hostId = p.id;
      broadcast(room, {
        type: "room:host_changed",
        hostId: p.id,
        hostName: p.name
      });
      return;
    }
  }
}
function removePlayerFromRoom(room, playerId, reason) {
  const player = room.players.get(playerId);
  if (!player) return;
  room.players.delete(playerId);
  broadcast(room, {
    type: "player:left",
    playerId,
    name: player.name,
    reason
  });
  if (room.hostId === playerId) {
    migrateHostIfNeeded(room, playerId);
  }
  if (getConnectedCount(room) === 0 && room.players.size === 0) {
    room.emptySince = Date.now();
  }
}
function markPlayerDisconnected(ws) {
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
    { type: "player:updated", player: toRemoteState(player, room.hostId) },
    player.id
  );
  if (room.hostId === player.id) {
    migrateHostIfNeeded(room, player.id);
  }
  if (getConnectedCount(room) === 0) {
    room.emptySince = Date.now();
  }
}
function makeEditKey(x, y, z) {
  return `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
}
function isAllowedOrigin(origin, hostHeader) {
  if (!origin) return true;
  try {
    const o = new URL(origin);
    const hostname = o.hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
      return true;
    }
    if (hostHeader) {
      const reqHost = hostHeader.split(":")[0].toLowerCase();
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
function handleMessage(ws, rawText) {
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch {
    sendJson(ws, { type: "room:error", code: "INVALID", message: "Format pesan tidak valid." });
    return;
  }
  if (!msg || typeof msg !== "object" || typeof msg.type !== "string") {
    return;
  }
  if (msg.type === "ping") {
    sendJson(ws, {
      type: "pong",
      clientTime: isFiniteNumber(msg.clientTime) ? msg.clientTime : Date.now(),
      serverTime: Date.now()
    });
    return;
  }
  if (msg.type === "room:create") {
    const prevMeta = socketMeta.get(ws);
    if (prevMeta) {
      const prevRoom = rooms.get(prevMeta.roomCode);
      if (prevRoom) removePlayerFromRoom(prevRoom, prevMeta.playerId, "leave");
    }
    const roomCode = createUniqueRoomCode();
    const playerId = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(20).toString("hex");
    const mode = msg.mode === "creative" ? "creative" : "survival";
    const maxPlayers = clampMaxPlayers(msg.maxPlayers);
    const seed = isFiniteNumber(msg.seed) && Number.isInteger(msg.seed) && msg.seed >= 1 && msg.seed <= 9999999 ? msg.seed : Math.floor(Math.random() * 9e4) + 1e3;
    const player2 = {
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
      moveLimiter: new SlidingRateLimiter(30, 1e3),
      actionLimiter: new SlidingRateLimiter(45, 1e3)
    };
    const room2 = {
      roomCode,
      seed,
      mode,
      maxPlayers,
      hostId: playerId,
      createdAt: Date.now(),
      emptySince: null,
      timeOfDay: 0.22,
      dayCount: 1,
      weather: "clear",
      players: /* @__PURE__ */ new Map([[playerId, player2]]),
      edits: /* @__PURE__ */ new Map(),
      doors: /* @__PURE__ */ new Map(),
      chests: /* @__PURE__ */ new Map(),
      drops: /* @__PURE__ */ new Map()
    };
    rooms.set(roomCode, room2);
    socketMeta.set(ws, { roomCode, playerId, alive: true });
    sendJson(ws, { type: "room:joined", snapshot: buildSnapshot(room2, player2) });
    return;
  }
  if (msg.type === "room:join") {
    const code = normalizeRoomCode(msg.roomCode);
    if (!isValidRoomCode(code)) {
      sendJson(ws, {
        type: "room:error",
        code: "BAD_CODE",
        message: "Kode room tidak valid. Gunakan 6 karakter huruf/angka."
      });
      return;
    }
    const room2 = rooms.get(code);
    if (!room2) {
      sendJson(ws, {
        type: "room:error",
        code: "NOT_FOUND",
        message: `Room ${code} tidak ditemukan atau sudah ditutup.`
      });
      return;
    }
    const activeCount = getConnectedCount(room2);
    if (activeCount >= room2.maxPlayers) {
      sendJson(ws, {
        type: "room:error",
        code: "FULL",
        message: `Room ${code} sudah penuh (${activeCount}/${room2.maxPlayers}).`
      });
      return;
    }
    const prevMeta = socketMeta.get(ws);
    if (prevMeta) {
      const prevRoom = rooms.get(prevMeta.roomCode);
      if (prevRoom) removePlayerFromRoom(prevRoom, prevMeta.playerId, "leave");
    }
    const playerId = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(20).toString("hex");
    const player2 = {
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
      moveLimiter: new SlidingRateLimiter(30, 1e3),
      actionLimiter: new SlidingRateLimiter(45, 1e3)
    };
    room2.emptySince = null;
    room2.players.set(playerId, player2);
    socketMeta.set(ws, { roomCode: code, playerId, alive: true });
    sendJson(ws, { type: "room:joined", snapshot: buildSnapshot(room2, player2) });
    broadcast(room2, { type: "player:joined", player: toRemoteState(player2, room2.hostId) }, playerId);
    return;
  }
  if (msg.type === "room:reconnect") {
    const code = normalizeRoomCode(msg.roomCode);
    if (!isValidRoomCode(code) || typeof msg.reconnectToken !== "string" || msg.reconnectToken.length < 16) {
      sendJson(ws, {
        type: "room:error",
        code: "BAD_CODE",
        message: "Sesi reconnect tidak valid."
      });
      return;
    }
    const room2 = rooms.get(code);
    if (!room2) {
      sendJson(ws, {
        type: "room:error",
        code: "NOT_FOUND",
        message: `Room ${code} sudah tidak tersedia.`
      });
      return;
    }
    let existing = null;
    for (const p of room2.players.values()) {
      if (p.reconnectToken === msg.reconnectToken) {
        existing = p;
        break;
      }
    }
    if (!existing) {
      if (getConnectedCount(room2) >= room2.maxPlayers) {
        sendJson(ws, {
          type: "room:error",
          code: "FULL",
          message: `Room ${code} sudah penuh.`
        });
        return;
      }
      const playerId = crypto.randomUUID();
      const reconnectToken = crypto.randomBytes(20).toString("hex");
      const player2 = {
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
        moveLimiter: new SlidingRateLimiter(30, 1e3),
        actionLimiter: new SlidingRateLimiter(45, 1e3)
      };
      room2.emptySince = null;
      room2.players.set(playerId, player2);
      socketMeta.set(ws, { roomCode: code, playerId, alive: true });
      sendJson(ws, { type: "room:joined", snapshot: buildSnapshot(room2, player2) });
      broadcast(room2, { type: "player:joined", player: toRemoteState(player2, room2.hostId) }, playerId);
      return;
    }
    if (existing.ws && existing.ws !== ws) {
      try {
        existing.ws.close(1e3, "Reconnected elsewhere");
      } catch {
      }
    }
    existing.ws = ws;
    existing.connected = true;
    existing.disconnectedAt = null;
    existing.lastSeen = Date.now();
    existing.name = sanitizePlayerName(msg.playerName);
    existing.skinColor = sanitizeSkinColor(msg.skinColor);
    room2.emptySince = null;
    socketMeta.set(ws, { roomCode: code, playerId: existing.id, alive: true });
    sendJson(ws, { type: "room:joined", snapshot: buildSnapshot(room2, existing) });
    broadcast(room2, { type: "player:updated", player: toRemoteState(existing, room2.hostId) }, existing.id);
    return;
  }
  const meta = socketMeta.get(ws);
  if (!meta) return;
  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const player = room.players.get(meta.playerId);
  if (!player) return;
  player.lastSeen = Date.now();
  if (msg.type === "room:leave") {
    removePlayerFromRoom(room, player.id, "leave");
    socketMeta.delete(ws);
    return;
  }
  if (msg.type === "player:move") {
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
        type: "player:moved",
        playerId: player.id,
        x: player.x,
        y: player.y,
        z: player.z,
        yaw: player.yaw,
        pitch: player.pitch,
        walking: player.walking,
        jumping: player.jumping,
        sprinting: player.sprinting,
        heldItemId: player.heldItemId
      },
      player.id
    );
    return;
  }
  if (msg.type === "player:swing") {
    if (!player.actionLimiter.allow()) return;
    player.swingSeq += 1;
    broadcast(room, { type: "player:swung", playerId: player.id, swingSeq: player.swingSeq }, player.id);
    return;
  }
  if (msg.type === "world:block") {
    if (!player.actionLimiter.allow()) {
      sendJson(ws, { type: "room:error", code: "RATE_LIMIT", message: "Terlalu banyak aksi sekaligus." });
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
    if (msg.blockId === 0 /* AIR */) {
      room.doors.delete(key);
      room.chests.delete(key);
    }
    broadcast(room, {
      type: "world:block",
      x,
      y,
      z,
      blockId: msg.blockId,
      byPlayerId: player.id
    });
    return;
  }
  if (msg.type === "world:door") {
    if (!player.actionLimiter.allow()) return;
    if (!isValidWorldCoord(msg.x, msg.y, msg.z)) return;
    const x = Math.floor(msg.x);
    const y = Math.floor(msg.y);
    const z = Math.floor(msg.z);
    const open = Boolean(msg.open);
    room.doors.set(makeEditKey(x, y, z), open);
    broadcast(room, {
      type: "world:door",
      x,
      y,
      z,
      open,
      byPlayerId: player.id
    });
    return;
  }
  if (msg.type === "world:chest") {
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
        type: "world:chest",
        x,
        y,
        z,
        slots: cleanSlots,
        byPlayerId: player.id
      },
      player.id
    );
    return;
  }
  if (msg.type === "world:time") {
    if (room.hostId !== player.id) return;
    if (!isFiniteNumber(msg.timeOfDay) || !isFiniteNumber(msg.dayCount)) return;
    room.timeOfDay = (msg.timeOfDay % 1 + 1) % 1;
    room.dayCount = Math.max(1, Math.floor(msg.dayCount));
    room.weather = msg.weather === "rain" ? "rain" : "clear";
    broadcast(
      room,
      {
        type: "world:time",
        timeOfDay: room.timeOfDay,
        dayCount: room.dayCount,
        weather: room.weather
      },
      player.id
    );
    return;
  }
  if (msg.type === "drop:spawn") {
    if (!player.actionLimiter.allow()) return;
    if (!isValidAnyItemId(msg.itemId) || msg.itemId === 0 /* AIR */) return;
    if (typeof msg.count !== "number" || !Number.isInteger(msg.count) || msg.count < 1 || msg.count > 64) return;
    if (!isFiniteNumber(msg.x) || !isFiniteNumber(msg.y) || !isFiniteNumber(msg.z)) return;
    if (Math.abs(msg.x) > 4096 || Math.abs(msg.z) > 4096 || msg.y < 0 || msg.y > 128) return;
    if (room.drops.size >= MAX_ROOM_DROPS) {
      const oldestKey = room.drops.keys().next().value;
      if (oldestKey) {
        room.drops.delete(oldestKey);
        broadcast(room, { type: "drop:removed", dropId: oldestKey });
      }
    }
    const drop = {
      dropId: crypto.randomUUID(),
      itemId: msg.itemId,
      count: msg.count,
      x: msg.x,
      y: msg.y,
      z: msg.z,
      vy: isFiniteNumber(msg.vy) ? Math.max(-10, Math.min(10, msg.vy)) : 3,
      createdAt: Date.now()
    };
    if (typeof msg.durability === "number" && Number.isInteger(msg.durability) && msg.durability >= 0 && msg.durability <= 5e3) {
      drop.durability = msg.durability;
    }
    room.drops.set(drop.dropId, drop);
    broadcast(room, { type: "drop:spawned", drop });
    return;
  }
  if (msg.type === "drop:pickup") {
    if (typeof msg.dropId !== "string" || msg.dropId.length < 4 || msg.dropId.length > 64) return;
    const drop = room.drops.get(msg.dropId);
    if (!drop) {
      sendJson(ws, { type: "drop:pickup_denied", dropId: msg.dropId });
      return;
    }
    room.drops.delete(msg.dropId);
    sendJson(ws, { type: "drop:pickup_ok", drop });
    broadcast(room, { type: "drop:removed", dropId: msg.dropId, pickedById: player.id });
    return;
  }
  if (msg.type === "host:kick") {
    if (room.hostId !== player.id) {
      sendJson(ws, { type: "room:error", code: "FORBIDDEN", message: "Hanya host yang dapat mengeluarkan pemain." });
      return;
    }
    if (typeof msg.targetId !== "string" || msg.targetId === player.id) return;
    const target = room.players.get(msg.targetId);
    if (!target) return;
    sendJson(target.ws, { type: "room:kicked", message: "Kamu dikeluarkan oleh host room." });
    if (target.ws) {
      socketMeta.delete(target.ws);
      target.ws.close(1e3, "Kicked by host");
    }
    removePlayerFromRoom(room, target.id, "kick");
    return;
  }
  if (msg.type === "host:settings") {
    if (room.hostId !== player.id) return;
    const activeCount = getConnectedCount(room);
    room.maxPlayers = Math.max(activeCount, clampMaxPlayers(msg.maxPlayers));
    broadcast(room, { type: "room:settings_updated", maxPlayers: room.maxPlayers });
  }
}
async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));
  app.get("/api/health", (_req, res) => {
    let totalPlayers = 0;
    for (const room of rooms.values()) {
      totalPlayers += getConnectedCount(room);
    }
    res.json({ ok: true, rooms: rooms.size, players: totalPlayers });
  });
  app.get("/api/rooms/:code", (req, res) => {
    const code = normalizeRoomCode(String(req.params.code ?? ""));
    if (!isValidRoomCode(code)) {
      res.status(400).json({ exists: false, error: "Kode room tidak valid." });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, error: "Room tidak ditemukan." });
      return;
    }
    const playerCount = getConnectedCount(room);
    res.json({
      exists: true,
      roomCode: room.roomCode,
      mode: room.mode,
      playerCount,
      maxPlayers: room.maxPlayers,
      full: playerCount >= room.maxPlayers
    });
  });
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build belum tersedia. Jalankan npm run build.");
      }
    });
  }
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 64 * 1024
  });
  server.on("upgrade", (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      if (reqUrl.pathname !== "/ws") {
        socket.destroy();
        return;
      }
      if (!isAllowedOrigin(req.headers.origin, req.headers.host)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } catch {
      socket.destroy();
    }
  });
  wss.on("connection", (ws) => {
    ws.on("pong", () => {
      const meta = socketMeta.get(ws);
      if (meta) meta.alive = true;
    });
    ws.on("message", (data, isBinary) => {
      if (isBinary) return;
      const meta = socketMeta.get(ws);
      if (meta) meta.alive = true;
      handleMessage(ws, data.toString("utf8"));
    });
    ws.on("close", () => {
      markPlayerDisconnected(ws);
    });
    ws.on("error", () => {
      markPlayerDisconnected(ws);
    });
  });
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
          removePlayerFromRoom(room, pid, "disconnect");
        }
      }
      if (room.players.size === 0 && room.emptySince && now - room.emptySince > EMPTY_ROOM_TTL_MS) {
        rooms.delete(code);
      }
    }
  }, HEARTBEAT_INTERVAL_MS);
  server.on("close", () => {
    clearInterval(interval);
  });
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`GOBLOCK server listening on http://0.0.0.0:${PORT} (${IS_PROD ? "prod" : "dev"})`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start GOBLOCK server:", err);
  process.exit(1);
});

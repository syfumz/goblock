import { BlockType, GameMode, InventorySlot, ItemType, WeatherType } from './types';

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const DEFAULT_MAX_PLAYERS = 8;
export const MIN_ROOM_PLAYERS = 2;
export const MAX_ROOM_PLAYERS = 16;
export const MAX_PLAYER_NAME_LEN = 18;
export const MAX_WORLD_COORD = 2048;
export const WORLD_HEIGHT_LIMIT = 64;
export const MAX_ROOM_DROPS = 250;
export const MAX_ROOM_EDITS = 20000;
export const CHEST_SLOT_COUNT = 27;

export const SKIN_PALETTE = [
  '#22c55e', // Emerald Classic
  '#38bdf8', // Sky Steve
  '#f59e0b', // Amber Explorer
  '#ef4444', // Crimson Knight
  '#a855f7', // Amethyst Mage
  '#ec4899', // Rose Builder
  '#14b8a6', // Teal Miner
  '#e2e8f0', // Frost Scout
] as const;

export interface RemotePlayerState {
  id: string;
  name: string;
  skinColor: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  walking: boolean;
  jumping: boolean;
  sprinting: boolean;
  heldItemId: number;
  swingSeq: number;
  isHost: boolean;
  connected: boolean;
}

export interface NetDropItem {
  dropId: string;
  itemId: number;
  count: number;
  durability?: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  createdAt: number;
}

export interface RoomSnapshot {
  roomCode: string;
  seed: number;
  mode: GameMode;
  maxPlayers: number;
  hostId: string;
  youId: string;
  reconnectToken: string;
  timeOfDay: number;
  dayCount: number;
  weather: WeatherType;
  players: RemotePlayerState[];
  edits: [string, number][];
  doors: [string, boolean][];
  chests: [string, (InventorySlot | null)[]][];
  drops: NetDropItem[];
}

export interface RoomPublicSummary {
  roomCode: string;
  mode: GameMode;
  maxPlayers: number;
  playerCount: number;
  hostId: string;
}

export type ClientMessage =
  | {
      type: 'room:create';
      playerName: string;
      skinColor: string;
      mode: GameMode;
      maxPlayers: number;
      seed?: number;
    }
  | {
      type: 'room:join';
      roomCode: string;
      playerName: string;
      skinColor: string;
    }
  | {
      type: 'room:reconnect';
      roomCode: string;
      reconnectToken: string;
      playerName: string;
      skinColor: string;
    }
  | { type: 'room:leave' }
  | {
      type: 'player:move';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      walking: boolean;
      jumping: boolean;
      sprinting: boolean;
      heldItemId: number;
    }
  | { type: 'player:swing' }
  | { type: 'world:block'; x: number; y: number; z: number; blockId: number }
  | { type: 'world:door'; x: number; y: number; z: number; open: boolean }
  | { type: 'world:chest'; x: number; y: number; z: number; slots: (InventorySlot | null)[] }
  | {
      type: 'world:time';
      timeOfDay: number;
      dayCount: number;
      weather: WeatherType;
    }
  | {
      type: 'drop:spawn';
      itemId: number;
      count: number;
      durability?: number;
      x: number;
      y: number;
      z: number;
      vy?: number;
    }
  | { type: 'drop:pickup'; dropId: string }
  | { type: 'host:kick'; targetId: string }
  | { type: 'host:settings'; maxPlayers: number }
  | { type: 'ping'; clientTime: number };

export type ServerMessage =
  | { type: 'room:joined'; snapshot: RoomSnapshot }
  | { type: 'room:error'; code: 'NOT_FOUND' | 'FULL' | 'BAD_CODE' | 'RATE_LIMIT' | 'FORBIDDEN' | 'INVALID' | 'KICKED'; message: string }
  | { type: 'room:host_changed'; hostId: string; hostName: string }
  | { type: 'room:settings_updated'; maxPlayers: number }
  | { type: 'room:kicked'; message: string }
  | { type: 'player:joined'; player: RemotePlayerState }
  | { type: 'player:left'; playerId: string; name: string; reason: 'leave' | 'disconnect' | 'kick' }
  | { type: 'player:updated'; player: RemotePlayerState }
  | { type: 'player:moved'; playerId: string; x: number; y: number; z: number; yaw: number; pitch: number; walking: boolean; jumping: boolean; sprinting: boolean; heldItemId: number }
  | { type: 'player:swung'; playerId: string; swingSeq: number }
  | { type: 'world:block'; x: number; y: number; z: number; blockId: number; byPlayerId: string }
  | { type: 'world:door'; x: number; y: number; z: number; open: boolean; byPlayerId: string }
  | { type: 'world:chest'; x: number; y: number; z: number; slots: (InventorySlot | null)[]; byPlayerId: string }
  | { type: 'world:time'; timeOfDay: number; dayCount: number; weather: WeatherType }
  | { type: 'drop:spawned'; drop: NetDropItem }
  | { type: 'drop:removed'; dropId: string; pickedById?: string }
  | { type: 'drop:pickup_ok'; drop: NetDropItem }
  | { type: 'drop:pickup_denied'; dropId: string }
  | { type: 'pong'; clientTime: number; serverTime: number };

const VALID_BLOCK_IDS = new Set<number>(
  Object.values(BlockType).filter((v): v is number => typeof v === 'number'),
);
const VALID_ITEM_IDS = new Set<number>([
  ...VALID_BLOCK_IDS,
  ...Object.values(ItemType).filter((v): v is number => typeof v === 'number'),
]);

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(rng() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function isValidRoomCode(raw: string): boolean {
  const norm = normalizeRoomCode(raw);
  if (norm.length !== ROOM_CODE_LENGTH) return false;
  for (let i = 0; i < norm.length; i++) {
    if (!ROOM_CODE_ALPHABET.includes(norm[i])) return false;
  }
  return true;
}

export function sanitizePlayerName(raw: unknown): string {
  const str = typeof raw === 'string' ? raw : '';
  // Strip control chars, angle brackets, and collapse whitespace
  const cleaned = str
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLAYER_NAME_LEN);
  return cleaned.length > 0 ? cleaned : 'Pemain';
}

export function sanitizeSkinColor(raw: unknown): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  return SKIN_PALETTE[0];
}

export function clampMaxPlayers(raw: unknown): number {
  const n = typeof raw === 'number' ? Math.floor(raw) : DEFAULT_MAX_PLAYERS;
  if (!Number.isFinite(n)) return DEFAULT_MAX_PLAYERS;
  return Math.max(MIN_ROOM_PLAYERS, Math.min(MAX_ROOM_PLAYERS, n));
}

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function isValidWorldCoord(x: unknown, y: unknown, z: unknown): boolean {
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(z)) return false;
  return (
    Math.abs(x) <= MAX_WORLD_COORD &&
    Math.abs(z) <= MAX_WORLD_COORD &&
    y >= 1 &&
    y < WORLD_HEIGHT_LIMIT
  );
}

export function isValidBlockId(id: unknown): id is number {
  return typeof id === 'number' && Number.isInteger(id) && VALID_BLOCK_IDS.has(id);
}

export function isValidAnyItemId(id: unknown): id is number {
  return typeof id === 'number' && Number.isInteger(id) && VALID_ITEM_IDS.has(id);
}

export function sanitizeChestSlots(raw: unknown): (InventorySlot | null)[] | null {
  if (!Array.isArray(raw) || raw.length !== CHEST_SLOT_COUNT) return null;
  const out: (InventorySlot | null)[] = [];
  for (let i = 0; i < CHEST_SLOT_COUNT; i++) {
    const slot = raw[i];
    if (slot === null || slot === undefined) {
      out.push(null);
      continue;
    }
    if (typeof slot !== 'object') return null;
    const s = slot as { blockId?: unknown; count?: unknown; durability?: unknown };
    if (!isValidAnyItemId(s.blockId) || s.blockId === BlockType.AIR) return null;
    if (typeof s.count !== 'number' || !Number.isInteger(s.count) || s.count < 1 || s.count > 64) {
      return null;
    }
    const clean: InventorySlot = { blockId: s.blockId, count: s.count };
    if (typeof s.durability === 'number' && Number.isInteger(s.durability) && s.durability >= 0 && s.durability <= 5000) {
      clean.durability = s.durability;
    }
    out.push(clean);
  }
  return out;
}

export function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.max(0, Math.min(1, alpha));
}

export class SlidingRateLimiter {
  private timestamps: number[] = [];
  constructor(
    private readonly maxEvents: number,
    private readonly windowMs: number,
  ) {}

  allow(now = Date.now()): boolean {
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
}

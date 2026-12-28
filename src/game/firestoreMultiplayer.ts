import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  formatFriendlyFirebaseError,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  CHEST_SLOT_COUNT,
  clampMaxPlayers,
  ConnectionStatus,
  generateRoomCode,
  isValidAnyItemId,
  isValidBlockId,
  isValidRoomCode,
  isValidWorldCoord,
  NetDropItem,
  normalizeRoomCode,
  RemotePlayerState,
  sanitizeChestSlots,
  sanitizePlayerName,
  sanitizeSkinColor,
} from './netProtocol';
import { BlockType, GameMode, InventorySlot, WeatherType } from './types';

// ===== Tuning & Quota-Optimization Constants =====
export const MOVE_SEND_INTERVAL_MS = 300; // Max ~3.3 writes/sec while actively moving (0 when idle)
export const SWING_SEND_INTERVAL_MS = 180;
export const HEARTBEAT_INTERVAL_MS = 12_000;
export const STALE_PLAYER_MS = 30_000; // UI dim / reconnect warning threshold
export const OFFLINE_PLAYER_MS = 45_000; // Matches Firestore security rule gate
export const PRUNE_MARGIN_MS = 3_000; // Small buffer past 45s to avoid clock skew rejections
export const PRUNE_CHECK_INTERVAL_MS = 15_000;
export const WORLD_TIME_SEND_INTERVAL_MS = 10_000;

export interface FirestoreRoomSnapshot {
  roomCode: string;
  seed: number;
  mode: GameMode;
  maxPlayers: number;
  hostId: string;
  youId: string;
  spawnIndex: number;
  timeOfDay: number;
  dayCount: number;
  weather: WeatherType;
  players: RemotePlayerState[];
  edits: [string, number][];
  doors: [string, boolean][];
  chests: [string, (InventorySlot | null)[]][];
  drops: NetDropItem[];
}

export interface FirestoreMultiplayerCallbacks {
  onStatusChange: (status: ConnectionStatus) => void;
  onRoomJoined: (snapshot: FirestoreRoomSnapshot) => void;
  onRoomError: (code: string, message: string) => void;
  onHostChanged: (hostId: string, hostName: string) => void;
  onSettingsUpdated: (maxPlayers: number) => void;
  onPlayerJoined: (player: RemotePlayerState) => void;
  onPlayerLeft: (playerId: string, name: string) => void;
  onPlayerUpdated: (player: RemotePlayerState) => void;
  onPlayerMoved: (state: {
    playerId: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    walking: boolean;
    jumping: boolean;
    sprinting: boolean;
    heldItemId: number;
  }) => void;
  onPlayerSwung: (playerId: string, swingSeq: number) => void;
  onBlockChanged: (x: number, y: number, z: number, blockId: number, byPlayerId: string) => void;
  onDoorChanged: (x: number, y: number, z: number, open: boolean, byPlayerId: string) => void;
  onChestChanged: (x: number, y: number, z: number, slots: (InventorySlot | null)[], byPlayerId: string) => void;
  onWorldTime: (timeOfDay: number, dayCount: number, weather: WeatherType) => void;
  onDropSpawned: (drop: NetDropItem) => void;
  onDropRemoved: (dropId: string) => void;
  onPickupOk: (drop: NetDropItem) => void;
  onPickupDenied: (dropId: string) => void;
  onChatMessage?: (message: RoomChatMessage) => void;
}

export interface RoomChatMessage {
  id: string;
  senderUid: string;
  senderName: string;
  skinColor: string;
  text: string;
  createdAtMs: number;
}

export function sanitizeChatText(raw: string): string {
  return raw.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, 160);
}

export interface MovePayload {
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

// ===== Pure Helper Functions (Unit Tested) =====

export function buildWorldChangeId(kind: 'block' | 'door', x: number, y: number, z: number): string {
  const prefix = kind === 'block' ? 'b' : 'd';
  return `${prefix}_${Math.floor(x)}_${Math.floor(y)}_${Math.floor(z)}`;
}

export function buildChestId(x: number, y: number, z: number): string {
  return `c_${Math.floor(x)}_${Math.floor(y)}_${Math.floor(z)}`;
}

export function buildDropId(uid: string, now = Date.now(), rand = Math.random()): string {
  const cleanUid = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'p';
  const r = Math.floor(rand * 0xffffff).toString(36).padStart(4, '0');
  return `d_${cleanUid}_${now.toString(36)}_${r}`.slice(0, 64);
}

export function isMovementSignificant(prev: MovePayload | null, next: MovePayload): boolean {
  if (!prev) return true;
  if (
    prev.walking !== next.walking ||
    prev.jumping !== next.jumping ||
    prev.sprinting !== next.sprinting ||
    prev.heldItemId !== next.heldItemId
  ) {
    return true;
  }
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const dz = next.z - prev.z;
  if (dx * dx + dy * dy + dz * dz >= 0.06 * 0.06) return true;
  if (Math.abs(next.yaw - prev.yaw) >= 0.08) return true;
  if (Math.abs(next.pitch - prev.pitch) >= 0.08) return true;
  return false;
}

export type PresenceHealth = 'active' | 'stale' | 'offline';

export function classifyHeartbeatStatus(
  connected: boolean,
  lastSeenMs: number,
  nowMs = Date.now(),
): PresenceHealth {
  if (!connected) return 'offline';
  const age = Math.max(0, nowMs - lastSeenMs);
  if (age >= OFFLINE_PLAYER_MS) return 'offline';
  if (age >= STALE_PLAYER_MS) return 'stale';
  return 'active';
}

export function pickNextHostCandidate(
  players: { id: string; connected: boolean; lastSeenMs: number }[],
  excludeIds: Set<string>,
  nowMs = Date.now(),
): string | null {
  const eligible = players
    .filter((p) => !excludeIds.has(p.id) && p.connected && nowMs - p.lastSeenMs < OFFLINE_PLAYER_MS)
    .sort((a, b) => a.id.localeCompare(b.id));
  return eligible[0]?.id ?? null;
}

export function serializeChestSlots(slots: (InventorySlot | null)[]): (InventorySlot | null)[] {
  const clean = sanitizeChestSlots(slots);
  if (!clean) {
    return Array.from({ length: CHEST_SLOT_COUNT }, () => null);
  }
  // Firestore rejects undefined field values — omit durability when absent
  return clean.map((slot) => {
    if (!slot) return null;
    const obj: InventorySlot = { blockId: slot.blockId, count: slot.count };
    if (typeof slot.durability === 'number') {
      obj.durability = slot.durability;
    }
    return obj;
  });
}

function toMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

function docToRemotePlayer(id: string, data: Record<string, unknown>): RemotePlayerState {
  return {
    id,
    name: sanitizePlayerName(data.name),
    skinColor: sanitizeSkinColor(data.skinColor),
    x: typeof data.x === 'number' ? data.x : 0,
    y: typeof data.y === 'number' ? data.y : 20,
    z: typeof data.z === 'number' ? data.z : 0,
    yaw: typeof data.yaw === 'number' ? data.yaw : 0,
    pitch: typeof data.pitch === 'number' ? data.pitch : 0,
    walking: Boolean(data.walking),
    jumping: Boolean(data.jumping),
    sprinting: Boolean(data.sprinting),
    heldItemId: typeof data.heldItemId === 'number' ? data.heldItemId : 0,
    swingSeq: typeof data.swingSeq === 'number' ? data.swingSeq : 0,
    isHost: Boolean(data.isHost),
    connected: Boolean(data.connected),
  };
}

function docToDrop(id: string, data: Record<string, unknown>): NetDropItem {
  const drop: NetDropItem = {
    dropId: id,
    itemId: typeof data.itemId === 'number' ? data.itemId : 0,
    count: typeof data.count === 'number' ? data.count : 1,
    x: typeof data.x === 'number' ? data.x : 0,
    y: typeof data.y === 'number' ? data.y : 20,
    z: typeof data.z === 'number' ? data.z : 0,
    vy: typeof data.vy === 'number' ? data.vy : 0,
    createdAt: toMs(data.createdAt),
  };
  if (typeof data.durability === 'number') {
    drop.durability = data.durability;
  }
  return drop;
}

// ===== Firestore Multiplayer Client =====

export class FirestoreMultiplayerClient {
  private roomCode: string | null = null;
  private youId: string | null = null;
  private isHost = false;
  private currentHostId: string | null = null;
  private currentMaxPlayers = 8;
  private status: ConnectionStatus = 'disconnected';
  private unsubs: Unsubscribe[] = [];
  private heartbeatTimer: number | null = null;
  private pruneTimer: number | null = null;
  private moveFlushTimer: number | null = null;

  private lastSentMove: MovePayload | null = null;
  private pendingMove: MovePayload | null = null;
  private lastWriteAt = 0;
  private lastMoveWriteAt = 0;
  private lastSwingWriteAt = 0;
  private lastTimeWriteAt = 0;
  private lastWeatherSent: WeatherType = 'clear';
  private swingSeq = 0;
  private consecutiveWriteErrors = 0;
  private disposed = false;

  private knownPlayers = new Map<string, { state: RemotePlayerState; lastSeenMs: number }>();
  private worldSeq = new Map<string, number>();
  private chestSeq = new Map<string, number>();
  private activeDropIds = new Set<string>();
  private pickupInFlight = new Set<string>();

  private beforeUnloadHandler = () => {
    // Best-effort offline mark without blocking tab close
    if (this.roomCode && this.youId) {
      this.leaveRoom().catch(() => {});
    }
  };

  constructor(private readonly callbacks: FirestoreMultiplayerCallbacks) {
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', this.beforeUnloadHandler);
    }
  }

  private setStatus(next: ConnectionStatus) {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatusChange(next);
  }

  private requireAuthUser() {
    const user = auth.currentUser;
    if (!user || !user.emailVerified) {
      throw new Error('Silakan login dengan akun Google terverifikasi terlebih dahulu.');
    }
    return user;
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public async createRoom(params: {
    playerName: string;
    skinColor: string;
    mode: GameMode;
    maxPlayers: number;
    seed?: number;
  }): Promise<void> {
    if (this.disposed) return;
    this.cleanupSession();
    this.setStatus('connecting');

    try {
      const user = this.requireAuthUser();
      const uid = user.uid;
      const cleanName = sanitizePlayerName(params.playerName);
      const cleanSkin = sanitizeSkinColor(params.skinColor);
      const maxPlayers = clampMaxPlayers(params.maxPlayers);
      const seed =
        typeof params.seed === 'number' && Number.isInteger(params.seed)
          ? params.seed
          : Math.floor(Math.random() * 1_000_000_000) + 1;

      let chosenCode = '';
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = generateRoomCode();
        const snap = await getDoc(doc(db, 'rooms', candidate)).catch((e) => {
          handleFirestoreError(e, OperationType.GET, `rooms/${candidate}`);
        });
        if (!snap.exists()) {
          chosenCode = candidate;
          break;
        }
      }
      if (!chosenCode) {
        throw new Error('Gagal membuat kode room unik. Silakan coba lagi.');
      }

      const roomRef = doc(db, 'rooms', chosenCode);
      const playerRef = doc(db, 'rooms', chosenCode, 'players', uid);

      try {
        await runTransaction(db, async (tx) => {
          const existingRoom = await tx.get(roomRef);
          if (existingRoom.exists()) {
            throw new Error('Kode room sudah terpakai, silakan coba lagi.');
          }
          tx.set(roomRef, {
            roomCode: chosenCode,
            hostId: uid,
            status: 'open',
            mode: params.mode,
            seed,
            maxPlayers,
            playerCount: 1,
            timeOfDay: 0.28,
            dayCount: 1,
            weather: 'clear',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          tx.set(playerRef, {
            uid,
            name: cleanName,
            skinColor: cleanSkin,
            x: 2.5,
            y: 24,
            z: 2.5,
            yaw: 0,
            pitch: 0,
            walking: false,
            jumping: false,
            sprinting: false,
            heldItemId: 0,
            swingSeq: 0,
            isHost: true,
            connected: true,
            spawnIndex: 0,
            joinedAt: serverTimestamp(),
            lastSeen: serverTimestamp(),
          });
        });
      } catch (e) {
        handleFirestoreError(e, OperationType.CREATE, `rooms/${chosenCode}`);
      }

      await this.enterRoom(chosenCode, uid, true, 0, seed, params.mode, maxPlayers, 0.28, 1, 'clear');
    } catch (err) {
      this.cleanupSession();
      this.setStatus('error');
      this.callbacks.onRoomError('CREATE_FAILED', formatFriendlyFirebaseError(err));
    }
  }

  public async joinRoom(params: {
    roomCode: string;
    playerName: string;
    skinColor: string;
  }): Promise<void> {
    if (this.disposed) return;
    this.cleanupSession();
    const norm = normalizeRoomCode(params.roomCode);
    if (!isValidRoomCode(norm)) {
      this.callbacks.onRoomError('BAD_CODE', 'Kode room harus 6 karakter valid (contoh: A7K3M9).');
      return;
    }

    this.setStatus('connecting');

    try {
      const user = this.requireAuthUser();
      const uid = user.uid;
      const cleanName = sanitizePlayerName(params.playerName);
      const cleanSkin = sanitizeSkinColor(params.skinColor);

      const roomRef = doc(db, 'rooms', norm);
      const playerRef = doc(db, 'rooms', norm, 'players', uid);

      let joinedRoomData: {
        seed: number;
        mode: GameMode;
        maxPlayers: number;
        hostId: string;
        timeOfDay: number;
        dayCount: number;
        weather: WeatherType;
        spawnIndex: number;
      } | null = null;

      try {
        joinedRoomData = await runTransaction(db, async (tx) => {
          const roomSnap = await tx.get(roomRef);
          if (!roomSnap.exists()) {
            throw new Error(`NOT_FOUND: Room ${norm} tidak ditemukan.`);
          }
          const room = roomSnap.data();
          if (room.status !== 'open') {
            throw new Error('NOT_FOUND: Room ini sudah ditutup oleh host.');
          }
          const prevPlayer = await tx.get(playerRef);
          const alreadyConnected = prevPlayer.exists() && prevPlayer.data().connected === true;
          const currentCount = typeof room.playerCount === 'number' ? room.playerCount : 0;
          const maxPlayers = typeof room.maxPlayers === 'number' ? room.maxPlayers : 8;

          if (!alreadyConnected && currentCount >= maxPlayers) {
            throw new Error(`FULL: Room ${norm} sudah penuh (${currentCount}/${maxPlayers}).`);
          }

          const isHostNow = room.hostId === uid;
          const spawnIndex = alreadyConnected && typeof prevPlayer.data()?.spawnIndex === 'number'
            ? (prevPlayer.data()!.spawnIndex as number)
            : Math.min(15, currentCount % 16);

          if (!alreadyConnected) {
            tx.update(roomRef, {
              playerCount: currentCount + 1,
              updatedAt: serverTimestamp(),
            });
          }

          if (!prevPlayer.exists()) {
            tx.set(playerRef, {
              uid,
              name: cleanName,
              skinColor: cleanSkin,
              x: 2.5,
              y: 24,
              z: 2.5,
              yaw: 0,
              pitch: 0,
              walking: false,
              jumping: false,
              sprinting: false,
              heldItemId: 0,
              swingSeq: 0,
              isHost: isHostNow,
              connected: true,
              spawnIndex,
              joinedAt: serverTimestamp(),
              lastSeen: serverTimestamp(),
            });
          } else {
            tx.update(playerRef, {
              name: cleanName,
              skinColor: cleanSkin,
              connected: true,
              isHost: isHostNow,
              spawnIndex,
              lastSeen: serverTimestamp(),
            });
          }

          return {
            seed: Number(room.seed),
            mode: (room.mode === 'creative' ? 'creative' : 'survival') as GameMode,
            maxPlayers,
            hostId: String(room.hostId),
            timeOfDay: typeof room.timeOfDay === 'number' ? room.timeOfDay : 0.28,
            dayCount: typeof room.dayCount === 'number' ? room.dayCount : 1,
            weather: (room.weather === 'rain' ? 'rain' : 'clear') as WeatherType,
            spawnIndex,
          };
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.startsWith('NOT_FOUND:') || msg.startsWith('FULL:')) {
          throw new Error(msg.replace(/^[A-Z_]+:\s*/, ''));
        }
        handleFirestoreError(e, OperationType.WRITE, `rooms/${norm}`);
      }

      if (!joinedRoomData) {
        throw new Error('Gagal bergabung ke room.');
      }

      await this.enterRoom(
        norm,
        uid,
        joinedRoomData.hostId === uid,
        joinedRoomData.spawnIndex,
        joinedRoomData.seed,
        joinedRoomData.mode,
        joinedRoomData.maxPlayers,
        joinedRoomData.timeOfDay,
        joinedRoomData.dayCount,
        joinedRoomData.weather,
        joinedRoomData.hostId,
      );
    } catch (err) {
      this.cleanupSession();
      this.setStatus('error');
      this.callbacks.onRoomError('JOIN_FAILED', formatFriendlyFirebaseError(err));
    }
  }

  private async enterRoom(
    roomCode: string,
    uid: string,
    isHost: boolean,
    spawnIndex: number,
    seed: number,
    mode: GameMode,
    maxPlayers: number,
    timeOfDay: number,
    dayCount: number,
    weather: WeatherType,
    hostId = uid,
  ): Promise<void> {
    this.roomCode = roomCode;
    this.youId = uid;
    this.isHost = isHost;
    this.currentHostId = hostId;
    this.currentMaxPlayers = maxPlayers;
    this.lastWeatherSent = weather;
    this.lastSentMove = null;
    this.pendingMove = null;
    this.swingSeq = 0;
    this.consecutiveWriteErrors = 0;
    this.knownPlayers.clear();
    this.worldSeq.clear();
    this.chestSeq.clear();
    this.activeDropIds.clear();
    this.pickupInFlight.clear();

    // Initial one-time delta reads (bounded!) before attaching live listeners
    const playersPath = `rooms/${roomCode}/players`;
    const worldPath = `rooms/${roomCode}/worldChanges`;
    const chestsPath = `rooms/${roomCode}/chests`;
    const dropsPath = `rooms/${roomCode}/drops`;

    const [playersSnap, worldSnap, chestsSnap, dropsSnap] = await Promise.all([
      getDocs(query(collection(db, playersPath), limit(20))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, playersPath),
      ),
      getDocs(query(collection(db, worldPath), limit(2000))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, worldPath),
      ),
      getDocs(query(collection(db, chestsPath), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, chestsPath),
      ),
      getDocs(query(collection(db, dropsPath), limit(250))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, dropsPath),
      ),
    ]);

    const players: RemotePlayerState[] = [];
    for (const d of playersSnap.docs) {
      const data = d.data();
      const state = docToRemotePlayer(d.id, data);
      const lastSeenMs = toMs(data.lastSeen);
      this.knownPlayers.set(d.id, { state, lastSeenMs });
      if (state.connected) {
        players.push(state);
      }
      if (d.id === uid) {
        this.swingSeq = state.swingSeq;
      }
    }

    const edits: [string, number][] = [];
    const doors: [string, boolean][] = [];
    for (const d of worldSnap.docs) {
      const data = d.data();
      const seq = typeof data.seq === 'number' ? data.seq : 1;
      this.worldSeq.set(d.id, seq);
      const key = `${data.x},${data.y},${data.z}`;
      if (data.kind === 'block' && typeof data.blockId === 'number') {
        edits.push([key, data.blockId]);
      } else if (data.kind === 'door') {
        doors.push([key, Boolean(data.open)]);
      }
    }

    const chests: [string, (InventorySlot | null)[]][] = [];
    for (const d of chestsSnap.docs) {
      const data = d.data();
      const seq = typeof data.seq === 'number' ? data.seq : 1;
      this.chestSeq.set(d.id, seq);
      const cleanSlots = sanitizeChestSlots(data.slots);
      if (cleanSlots) {
        chests.push([`${data.x},${data.y},${data.z}`, cleanSlots]);
      }
    }

    const drops: NetDropItem[] = [];
    for (const d of dropsSnap.docs) {
      const data = d.data();
      if (data.claimedBy === null || data.claimedBy === undefined) {
        const drop = docToDrop(d.id, data);
        this.activeDropIds.add(drop.dropId);
        drops.push(drop);
      }
    }

    this.setStatus('connected');
    this.callbacks.onRoomJoined({
      roomCode,
      seed,
      mode,
      maxPlayers,
      hostId,
      youId: uid,
      spawnIndex,
      timeOfDay,
      dayCount,
      weather,
      players,
      edits,
      doors,
      chests,
      drops,
    });

    this.attachRoomListeners(roomCode, uid);
    this.startHeartbeatAndPrune();
  }

  private attachRoomListeners(roomCode: string, uid: string) {
    // 1. Room metadata listener (host migration, settings, world time/weather)
    const roomPath = `rooms/${roomCode}`;
    this.unsubs.push(
      onSnapshot(
        doc(db, roomPath),
        (snap) => {
          if (!snap.exists()) return;
          const data = snap.data();
          const newMax = typeof data.maxPlayers === 'number' ? data.maxPlayers : 8;
          if (newMax !== this.currentMaxPlayers) {
            this.currentMaxPlayers = newMax;
            this.callbacks.onSettingsUpdated(newMax);
          }
          const newHostId = String(data.hostId ?? '');
          if (newHostId && newHostId !== this.currentHostId) {
            this.currentHostId = newHostId;
            this.isHost = newHostId === uid;
            const hostName = this.knownPlayers.get(newHostId)?.state.name || 'Pemain';
            this.callbacks.onHostChanged(newHostId, hostName);
          }
          if (!this.isHost) {
            const timeOfDay = typeof data.timeOfDay === 'number' ? data.timeOfDay : 0.28;
            const dayCount = typeof data.dayCount === 'number' ? data.dayCount : 1;
            const weather: WeatherType = data.weather === 'rain' ? 'rain' : 'clear';
            this.callbacks.onWorldTime(timeOfDay, dayCount, weather);
          }
        },
        (error) => {
          this.handleListenerError(error, OperationType.GET, roomPath);
        },
      ),
    );

    // 2. Players subcollection listener (positions, rotations, animations, presence)
    const playersPath = `rooms/${roomCode}/players`;
    this.unsubs.push(
      onSnapshot(
        query(collection(db, playersPath), limit(20)),
        (snap) => {
          for (const change of snap.docChanges()) {
            const id = change.doc.id;
            const data = change.doc.data();
            const nextState = docToRemotePlayer(id, data);
            const lastSeenMs = toMs(data.lastSeen);
            const prevEntry = this.knownPlayers.get(id);

            if (change.type === 'removed') {
              this.knownPlayers.delete(id);
              if (id !== uid && prevEntry?.state.connected) {
                this.callbacks.onPlayerLeft(id, prevEntry.state.name);
              }
              continue;
            }

            this.knownPlayers.set(id, { state: nextState, lastSeenMs });

            if (id === uid) {
              // Keep self UI badge synced (e.g., if promoted to host)
              if (prevEntry && prevEntry.state.isHost !== nextState.isHost) {
                this.callbacks.onPlayerUpdated(nextState);
              }
              continue;
            }

            const wasConnected = prevEntry?.state.connected ?? false;
            if (!wasConnected && nextState.connected) {
              this.callbacks.onPlayerJoined(nextState);
            } else if (wasConnected && !nextState.connected) {
              this.callbacks.onPlayerLeft(id, nextState.name);
            } else if (nextState.connected) {
              this.callbacks.onPlayerMoved({
                playerId: id,
                x: nextState.x,
                y: nextState.y,
                z: nextState.z,
                yaw: nextState.yaw,
                pitch: nextState.pitch,
                walking: nextState.walking,
                jumping: nextState.jumping,
                sprinting: nextState.sprinting,
                heldItemId: nextState.heldItemId,
              });
              if (prevEntry && nextState.swingSeq > prevEntry.state.swingSeq) {
                this.callbacks.onPlayerSwung(id, nextState.swingSeq);
              }
              if (
                prevEntry &&
                (prevEntry.state.name !== nextState.name ||
                  prevEntry.state.skinColor !== nextState.skinColor ||
                  prevEntry.state.isHost !== nextState.isHost)
              ) {
                this.callbacks.onPlayerUpdated(nextState);
              }
            }
          }
        },
        (error) => {
          this.handleListenerError(error, OperationType.LIST, playersPath);
        },
      ),
    );

    // 3. World changes listener (blocks & doors incrementally by coordinate)
    const worldPath = `rooms/${roomCode}/worldChanges`;
    this.unsubs.push(
      onSnapshot(
        query(collection(db, worldPath), limit(2000)),
        (snap) => {
          for (const change of snap.docChanges()) {
            if (change.type === 'removed') continue;
            const data = change.doc.data();
            const seq = typeof data.seq === 'number' ? data.seq : 1;
            const prevSeq = this.worldSeq.get(change.doc.id) ?? 0;
            if (seq <= prevSeq) continue;
            this.worldSeq.set(change.doc.id, seq);

            const byUid = String(data.byUid ?? '');
            const x = Number(data.x);
            const y = Number(data.y);
            const z = Number(data.z);
            if (data.kind === 'block') {
              this.callbacks.onBlockChanged(x, y, z, Number(data.blockId), byUid);
            } else if (data.kind === 'door') {
              this.callbacks.onDoorChanged(x, y, z, Boolean(data.open), byUid);
            }
          }
        },
        (error) => {
          this.handleListenerError(error, OperationType.LIST, worldPath);
        },
      ),
    );

    // 4. Shared chests listener
    const chestsPath = `rooms/${roomCode}/chests`;
    this.unsubs.push(
      onSnapshot(
        query(collection(db, chestsPath), limit(500)),
        (snap) => {
          for (const change of snap.docChanges()) {
            if (change.type === 'removed') continue;
            const data = change.doc.data();
            const seq = typeof data.seq === 'number' ? data.seq : 1;
            const prevSeq = this.chestSeq.get(change.doc.id) ?? 0;
            if (seq <= prevSeq) continue;
            this.chestSeq.set(change.doc.id, seq);

            const cleanSlots = sanitizeChestSlots(data.slots);
            if (cleanSlots) {
              this.callbacks.onChestChanged(
                Number(data.x),
                Number(data.y),
                Number(data.z),
                cleanSlots,
                String(data.byUid ?? ''),
              );
            }
          }
        },
        (error) => {
          this.handleListenerError(error, OperationType.LIST, chestsPath);
        },
      ),
    );

    // 5. Drops listener (unclaimed spawn / remove when claimed or deleted)
    const dropsPath = `rooms/${roomCode}/drops`;
    this.unsubs.push(
      onSnapshot(
        query(collection(db, dropsPath), limit(250)),
        (snap) => {
          for (const change of snap.docChanges()) {
            const id = change.doc.id;
            const data = change.doc.data();
            const isClaimed = data.claimedBy !== null && data.claimedBy !== undefined;

            if (change.type === 'removed' || isClaimed) {
              if (this.activeDropIds.has(id)) {
                this.activeDropIds.delete(id);
                this.callbacks.onDropRemoved(id);
              }
              continue;
            }

            if (!this.activeDropIds.has(id)) {
              const drop = docToDrop(id, data);
              this.activeDropIds.add(id);
              this.callbacks.onDropSpawned(drop);
            }
          }
        },
        (error) => {
          this.handleListenerError(error, OperationType.LIST, dropsPath);
        },
      ),
    );

    // 6. Room chat messages listener (bounded recent history)
    const msgPath = `rooms/${roomCode}/messages`;
    this.unsubs.push(
      onSnapshot(
        query(collection(db, msgPath), orderBy('createdAt', 'desc'), limit(40)),
        (snap) => {
          if (!this.callbacks.onChatMessage) return;
          for (const change of snap.docChanges()) {
            if (change.type !== 'added') continue;
            const d = change.doc.data();
            const text = sanitizeChatText(String(d.text ?? ''));
            if (!text) continue;
            this.callbacks.onChatMessage({
              id: change.doc.id,
              senderUid: String(d.senderUid ?? ''),
              senderName: sanitizePlayerName(String(d.senderName ?? 'Pemain')),
              skinColor: sanitizeSkinColor(String(d.skinColor ?? '#22c55e')),
              text,
              createdAtMs: toMs(d.createdAt) || Date.now(),
            });
          }
        },
        (error) => {
          this.handleListenerError(error, OperationType.LIST, msgPath);
        },
      ),
    );
  }

  public async sendChatMessage(rawText: string, senderName: string, skinColor: string): Promise<boolean> {
    if (!this.roomCode || !this.youId) return false;
    const text = sanitizeChatText(rawText);
    if (!text) return false;
    const path = `rooms/${this.roomCode}/messages`;
    try {
      await addDoc(collection(db, path), {
        senderUid: this.youId,
        senderName: sanitizePlayerName(senderName),
        skinColor: sanitizeSkinColor(skinColor),
        text,
        createdAt: serverTimestamp(),
      });
      return true;
    } catch (err) {
      console.warn('Gagal mengirim pesan chat:', err);
      return false;
    }
  }

  private handleListenerError(error: unknown, op: OperationType, path: string) {
    // Only mark reconnecting on transient failure; throw structured error on real denials
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      handleFirestoreError(error, op, path);
    }
    this.setStatus('reconnecting');
    console.warn(`Firestore listener transient issue on ${path}:`, msg);
  }

  private startHeartbeatAndPrune() {
    this.stopTimers();

    // Heartbeat when idle so lastSeen stays fresh without spamming Firestore writes
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.roomCode || !this.youId) return;
      if (Date.now() - this.lastWriteAt < HEARTBEAT_INTERVAL_MS - 2000) return;

      const path = `rooms/${this.roomCode}/players/${this.youId}`;
      updateDoc(doc(db, path), {
        connected: true,
        lastSeen: serverTimestamp(),
      })
        .then(() => {
          this.lastWriteAt = Date.now();
          this.consecutiveWriteErrors = 0;
          if (this.status === 'reconnecting') this.setStatus('connected');
        })
        .catch((err) => {
          this.consecutiveWriteErrors++;
          // Never mark offline from a single failed write
          if (this.consecutiveWriteErrors >= 2) {
            this.setStatus('reconnecting');
          }
          console.warn('Heartbeat gagal sementara:', err);
        });
    }, HEARTBEAT_INTERVAL_MS);

    // Deterministic single-leader stale player detection & host migration
    this.pruneTimer = window.setInterval(() => {
      this.checkAndPruneStalePlayers().catch(() => {});
    }, PRUNE_CHECK_INTERVAL_MS);
  }

  private async checkAndPruneStalePlayers() {
    const roomCode = this.roomCode;
    const youId = this.youId;
    if (!roomCode || !youId) return;

    const now = Date.now();
    const activeEntries = Array.from(this.knownPlayers.entries()).filter(
      ([, v]) => v.state.connected && now - v.lastSeenMs < OFFLINE_PLAYER_MS,
    );
    if (activeEntries.length === 0) return;

    // Only the lowest active UID runs pruning to minimize write collisions
    const leaderId = activeEntries.map(([id]) => id).sort()[0];
    if (leaderId !== youId) return;

    const staleEntry = Array.from(this.knownPlayers.entries()).find(
      ([id, v]) =>
        id !== youId &&
        v.state.connected &&
        now - v.lastSeenMs >= OFFLINE_PLAYER_MS + PRUNE_MARGIN_MS,
    );
    if (!staleEntry) return;

    const [staleUid] = staleEntry;
    const roomRef = doc(db, 'rooms', roomCode);
    const stalePlayerRef = doc(db, 'rooms', roomCode, 'players', staleUid);

    await runTransaction(db, async (tx) => {
      const [roomSnap, pSnap] = await Promise.all([tx.get(roomRef), tx.get(stalePlayerRef)]);
      if (!roomSnap.exists() || !pSnap.exists()) return;
      const room = roomSnap.data();
      const p = pSnap.data();
      if (room.status !== 'open' || p.connected !== true) return;
      if (Date.now() - toMs(p.lastSeen) < OFFLINE_PLAYER_MS + PRUNE_MARGIN_MS) return;

      const curCount = typeof room.playerCount === 'number' ? room.playerCount : 1;
      const nextCount = Math.max(1, curCount - 1);
      const nextHostId =
        room.hostId === staleUid
          ? pickNextHostCandidate(
              Array.from(this.knownPlayers.entries()).map(([id, v]) => ({
                id,
                connected: v.state.connected,
                lastSeenMs: v.lastSeenMs,
              })),
              new Set([staleUid]),
              Date.now(),
            ) || youId
          : String(room.hostId);

      tx.update(stalePlayerRef, { connected: false, isHost: false });
      tx.update(roomRef, {
        playerCount: nextCount,
        hostId: nextHostId,
        updatedAt: serverTimestamp(),
      });
      if (nextHostId !== room.hostId) {
        tx.update(doc(db, 'rooms', roomCode, 'players', nextHostId), { isHost: true });
      }
    });
  }

  public sendMove(payload: MovePayload) {
    if (!this.roomCode || !this.youId) return;
    if (!isMovementSignificant(this.lastSentMove, payload)) return;

    this.pendingMove = payload;
    const elapsed = Date.now() - this.lastMoveWriteAt;
    if (elapsed >= MOVE_SEND_INTERVAL_MS) {
      this.flushPendingMove();
    } else if (this.moveFlushTimer === null) {
      this.moveFlushTimer = window.setTimeout(() => {
        this.moveFlushTimer = null;
        this.flushPendingMove();
      }, MOVE_SEND_INTERVAL_MS - elapsed);
    }
  }

  private flushPendingMove() {
    if (!this.roomCode || !this.youId || !this.pendingMove) return;
    const move = this.pendingMove;
    this.pendingMove = null;
    this.lastSentMove = move;
    this.lastMoveWriteAt = Date.now();
    this.lastWriteAt = this.lastMoveWriteAt;

    const path = `rooms/${this.roomCode}/players/${this.youId}`;
    updateDoc(doc(db, path), {
      x: Number(move.x.toFixed(3)),
      y: Number(move.y.toFixed(3)),
      z: Number(move.z.toFixed(3)),
      yaw: Number(move.yaw.toFixed(3)),
      pitch: Number(move.pitch.toFixed(3)),
      walking: move.walking,
      jumping: move.jumping,
      sprinting: move.sprinting,
      heldItemId: Math.max(0, Math.floor(move.heldItemId)),
      swingSeq: this.swingSeq,
      connected: true,
      lastSeen: serverTimestamp(),
    })
      .then(() => {
        this.consecutiveWriteErrors = 0;
        if (this.status === 'reconnecting') this.setStatus('connected');
      })
      .catch((err) => {
        this.consecutiveWriteErrors++;
        if (this.consecutiveWriteErrors >= 3) {
          this.setStatus('reconnecting');
        }
        console.warn('Update posisi gagal sementara:', err);
      });
  }

  public sendSwing() {
    if (!this.roomCode || !this.youId) return;
    const now = Date.now();
    this.swingSeq++;
    if (now - this.lastSwingWriteAt < SWING_SEND_INTERVAL_MS) return;
    this.lastSwingWriteAt = now;
    this.lastWriteAt = now;

    const path = `rooms/${this.roomCode}/players/${this.youId}`;
    updateDoc(doc(db, path), {
      swingSeq: this.swingSeq,
      lastSeen: serverTimestamp(),
    }).catch(() => {});
  }

  public async sendBlockEdit(x: number, y: number, z: number, blockId: number): Promise<void> {
    if (!this.roomCode || !this.youId) return;
    if (!isValidWorldCoord(x, y, z) || !isValidBlockId(blockId)) return;

    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const changeId = buildWorldChangeId('block', xi, yi, zi);
    const path = `rooms/${this.roomCode}/worldChanges/${changeId}`;
    const ref = doc(db, path);

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        const nextSeq = snap.exists() ? Number(snap.data().seq || 0) + 1 : 1;
        this.worldSeq.set(changeId, nextSeq);
        if (!snap.exists()) {
          tx.set(ref, {
            kind: 'block',
            x: xi,
            y: yi,
            z: zi,
            blockId,
            open: false,
            seq: 1,
            byUid: this.youId!,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(ref, {
            blockId,
            open: false,
            seq: nextSeq,
            byUid: this.youId!,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  public async sendDoorToggle(x: number, y: number, z: number, open: boolean): Promise<void> {
    if (!this.roomCode || !this.youId) return;
    if (!isValidWorldCoord(x, y, z)) return;

    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const changeId = buildWorldChangeId('door', xi, yi, zi);
    const path = `rooms/${this.roomCode}/worldChanges/${changeId}`;
    const ref = doc(db, path);

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        const nextSeq = snap.exists() ? Number(snap.data().seq || 0) + 1 : 1;
        this.worldSeq.set(changeId, nextSeq);
        if (!snap.exists()) {
          tx.set(ref, {
            kind: 'door',
            x: xi,
            y: yi,
            z: zi,
            blockId: BlockType.AIR,
            open: Boolean(open),
            seq: 1,
            byUid: this.youId!,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(ref, {
            blockId: BlockType.AIR,
            open: Boolean(open),
            seq: nextSeq,
            byUid: this.youId!,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  public async sendChestUpdate(x: number, y: number, z: number, slots: (InventorySlot | null)[]): Promise<void> {
    if (!this.roomCode || !this.youId) return;
    if (!isValidWorldCoord(x, y, z)) return;

    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const chestId = buildChestId(xi, yi, zi);
    const cleanSlots = serializeChestSlots(slots);
    const path = `rooms/${this.roomCode}/chests/${chestId}`;
    const ref = doc(db, path);

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        const nextSeq = snap.exists() ? Number(snap.data().seq || 0) + 1 : 1;
        this.chestSeq.set(chestId, nextSeq);
        if (!snap.exists()) {
          tx.set(ref, {
            x: xi,
            y: yi,
            z: zi,
            slots: cleanSlots,
            seq: 1,
            byUid: this.youId!,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(ref, {
            slots: cleanSlots,
            seq: nextSeq,
            byUid: this.youId!,
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, path);
    }
  }

  public async sendDropSpawn(
    itemId: number,
    count: number,
    x: number,
    y: number,
    z: number,
    vy: number,
    durability?: number,
  ): Promise<void> {
    if (!this.roomCode || !this.youId) return;
    if (!isValidAnyItemId(itemId) || itemId === BlockType.AIR) return;
    const clampedCount = Math.max(1, Math.min(64, Math.floor(count)));
    const dropId = buildDropId(this.youId);
    const path = `rooms/${this.roomCode}/drops/${dropId}`;

    const payload: Record<string, unknown> = {
      dropId,
      itemId,
      count: clampedCount,
      x: Number(x.toFixed(3)),
      y: Number(y.toFixed(3)),
      z: Number(z.toFixed(3)),
      vy: Math.max(-50, Math.min(50, Number(vy.toFixed(3)))),
      byUid: this.youId,
      claimedBy: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof durability === 'number' && Number.isInteger(durability) && durability >= 0 && durability <= 5000) {
      payload.durability = durability;
    }

    try {
      await runTransaction(db, async (tx) => {
        tx.set(doc(db, path), payload);
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, path);
    }
  }

  public async sendDropPickup(dropId: string): Promise<void> {
    if (!this.roomCode || !this.youId || this.pickupInFlight.has(dropId)) return;
    this.pickupInFlight.add(dropId);

    const path = `rooms/${this.roomCode}/drops/${dropId}`;
    const ref = doc(db, path);
    const uid = this.youId;

    try {
      const claimedDrop = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return null;
        const data = snap.data();
        if (data.claimedBy !== null && data.claimedBy !== undefined) {
          return null;
        }
        tx.update(ref, {
          claimedBy: uid,
          updatedAt: serverTimestamp(),
        });
        return docToDrop(snap.id, data);
      });

      if (claimedDrop) {
        this.activeDropIds.delete(dropId);
        this.callbacks.onPickupOk(claimedDrop);
        // Clean up claimed drop doc in background (only claimant is allowed to delete)
        deleteDoc(ref).catch(() => {});
      } else {
        this.callbacks.onPickupDenied(dropId);
      }
    } catch {
      this.callbacks.onPickupDenied(dropId);
    } finally {
      this.pickupInFlight.delete(dropId);
    }
  }

  public sendWorldTime(timeOfDay: number, dayCount: number, weather: WeatherType) {
    if (!this.roomCode || !this.isHost) return;
    const now = Date.now();
    const weatherChanged = weather !== this.lastWeatherSent;
    if (!weatherChanged && now - this.lastTimeWriteAt < WORLD_TIME_SEND_INTERVAL_MS) return;

    this.lastTimeWriteAt = now;
    this.lastWeatherSent = weather;
    const safeTime = Math.max(0, Math.min(1, Number(timeOfDay.toFixed(4))));
    const safeDay = Math.max(1, Math.floor(dayCount));

    updateDoc(doc(db, 'rooms', this.roomCode), {
      timeOfDay: safeTime,
      dayCount: safeDay,
      weather: weather === 'rain' ? 'rain' : 'clear',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }

  public async leaveRoom(): Promise<void> {
    const roomCode = this.roomCode;
    const uid = this.youId;

    // Immediately stop listeners & timers so zero leaked subscriptions remain
    this.cleanupSession();
    this.setStatus('disconnected');

    if (!roomCode || !uid) return;

    const roomRef = doc(db, 'rooms', roomCode);
    const playerRef = doc(db, 'rooms', roomCode, 'players', uid);

    try {
      await runTransaction(db, async (tx) => {
        const [roomSnap, pSnap] = await Promise.all([tx.get(roomRef), tx.get(playerRef)]);
        if (!roomSnap.exists() || !pSnap.exists()) return;
        const room = roomSnap.data();
        const p = pSnap.data();
        if (room.status !== 'open' || p.connected !== true) return;

        const curCount = typeof room.playerCount === 'number' ? room.playerCount : 1;
        const nextCount = Math.max(0, curCount - 1);
        const wasHost = room.hostId === uid;

        tx.update(playerRef, {
          connected: false,
          isHost: false,
          lastSeen: serverTimestamp(),
        });

        if (!wasHost) {
          tx.update(roomRef, {
            playerCount: nextCount,
            updatedAt: serverTimestamp(),
          });
        } else if (nextCount === 0) {
          tx.update(roomRef, {
            playerCount: 0,
            status: 'closed',
            updatedAt: serverTimestamp(),
          });
        } else {
          const nextHostId = pickNextHostCandidate(
            Array.from(this.knownPlayers.entries()).map(([id, v]) => ({
              id,
              connected: v.state.connected,
              lastSeenMs: v.lastSeenMs,
            })),
            new Set([uid]),
            Date.now(),
          );
          if (nextHostId) {
            tx.update(roomRef, {
              playerCount: nextCount,
              hostId: nextHostId,
              updatedAt: serverTimestamp(),
            });
            tx.update(doc(db, 'rooms', roomCode, 'players', nextHostId), {
              isHost: true,
            });
          } else {
            tx.update(roomRef, {
              playerCount: 0,
              status: 'closed',
              updatedAt: serverTimestamp(),
            });
          }
        }
      });
    } catch (err) {
      console.warn('Transaksi keluar room gagal:', err);
    }
  }

  private stopTimers() {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.moveFlushTimer !== null) {
      window.clearTimeout(this.moveFlushTimer);
      this.moveFlushTimer = null;
    }
  }

  private cleanupSession() {
    this.stopTimers();
    for (const unsub of this.unsubs) {
      unsub();
    }
    this.unsubs = [];
    this.roomCode = null;
    this.youId = null;
    this.isHost = false;
    this.currentHostId = null;
    this.pendingMove = null;
    this.lastSentMove = null;
    this.activeDropIds.clear();
    this.pickupInFlight.clear();
  }

  public dispose() {
    this.disposed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('pagehide', this.beforeUnloadHandler);
    }
    this.cleanupSession();
  }
}

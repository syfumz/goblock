import {
  ClientMessage,
  ConnectionStatus,
  NetDropItem,
  RemotePlayerState,
  RoomSnapshot,
  ServerMessage,
} from './netProtocol';
import { GameMode, InventorySlot, WeatherType } from './types';

export interface MultiplayerEvents {
  onStatusChange?: (status: ConnectionStatus, rttMs: number | null) => void;
  onRoomJoined?: (snapshot: RoomSnapshot) => void;
  onRoomError?: (code: string, message: string) => void;
  onKicked?: (message: string) => void;
  onHostChanged?: (hostId: string, hostName: string) => void;
  onSettingsUpdated?: (maxPlayers: number) => void;
  onPlayerJoined?: (player: RemotePlayerState) => void;
  onPlayerLeft?: (playerId: string, name: string, reason: 'leave' | 'disconnect' | 'kick') => void;
  onPlayerUpdated?: (player: RemotePlayerState) => void;
  onPlayerMoved?: (state: {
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
  onPlayerSwung?: (playerId: string, swingSeq: number) => void;
  onBlockChanged?: (x: number, y: number, z: number, blockId: number, byPlayerId: string) => void;
  onDoorChanged?: (x: number, y: number, z: number, open: boolean, byPlayerId: string) => void;
  onChestChanged?: (x: number, y: number, z: number, slots: (InventorySlot | null)[], byPlayerId: string) => void;
  onWorldTime?: (timeOfDay: number, dayCount: number, weather: WeatherType) => void;
  onDropSpawned?: (drop: NetDropItem) => void;
  onDropRemoved?: (dropId: string, pickedById?: string) => void;
  onPickupOk?: (drop: NetDropItem) => void;
  onPickupDenied?: (dropId: string) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private status: ConnectionStatus = 'disconnected';
  private events: MultiplayerEvents;
  private rttMs: number | null = null;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private manualLeave = false;

  private activeRoomCode: string | null = null;
  private reconnectToken: string | null = null;
  private playerName = 'Pemain';
  private skinColor = '#22c55e';
  private pendingOnOpen: ClientMessage | null = null;
  private outQueue: ClientMessage[] = [];

  constructor(events: MultiplayerEvents = {}) {
    this.events = events;
  }

  public setEvents(events: MultiplayerEvents) {
    this.events = events;
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getRoomCode(): string | null {
    return this.activeRoomCode;
  }

  public getRttMs(): number | null {
    return this.rttMs;
  }

  private getWsUrl(): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  private setStatus(next: ConnectionStatus) {
    this.status = next;
    this.events.onStatusChange?.(next, this.rttMs);
  }

  private connectAndSend(initialMsg: ClientMessage, isReconnect = false) {
    this.clearTimers();
    this.manualLeave = false;
    this.pendingOnOpen = initialMsg;

    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }

    this.setStatus(isReconnect ? 'reconnecting' : 'connecting');

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.getWsUrl());
    } catch {
      this.setStatus('error');
      this.events.onRoomError?.('UNAVAILABLE', 'Tidak dapat terhubung ke server multiplayer.');
      return;
    }

    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.reconnectAttempts = 0;
      if (this.pendingOnOpen) {
        this.rawSend(this.pendingOnOpen);
        this.pendingOnOpen = null;
      }
      // Flush brief offline queue only on reconnect
      if (isReconnect && this.outQueue.length > 0) {
        const queued = this.outQueue.splice(0, 64);
        for (const msg of queued) this.rawSend(msg);
      }
      this.startPingLoop();
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws || typeof ev.data !== 'string') return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data) as ServerMessage;
      } catch {
        return;
      }
      this.handleServerMessage(msg);
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      if (this.status === 'connecting') {
        this.events.onRoomError?.(
          'UNAVAILABLE',
          'Gagal terhubung ke server multiplayer. Pastikan koneksi internet aktif.',
        );
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopPingLoop();

      if (this.manualLeave) {
        this.activeRoomCode = null;
        this.reconnectToken = null;
        this.setStatus('disconnected');
        return;
      }

      if (this.activeRoomCode && this.reconnectToken && this.reconnectAttempts < 6) {
        this.reconnectAttempts += 1;
        const delay = Math.min(8000, 900 * Math.pow(1.6, this.reconnectAttempts - 1));
        this.setStatus('reconnecting');
        this.reconnectTimer = window.setTimeout(() => {
          if (this.manualLeave || !this.activeRoomCode || !this.reconnectToken) return;
          this.connectAndSend(
            {
              type: 'room:reconnect',
              roomCode: this.activeRoomCode,
              reconnectToken: this.reconnectToken,
              playerName: this.playerName,
              skinColor: this.skinColor,
            },
            true,
          );
        }, delay);
      } else {
        this.activeRoomCode = null;
        this.reconnectToken = null;
        this.setStatus('error');
        if (isReconnect) {
          this.events.onRoomError?.('UNAVAILABLE', 'Koneksi terputus dan gagal tersambung kembali.');
        }
      }
    };
  }

  private handleServerMessage(msg: ServerMessage) {
    switch (msg.type) {
      case 'room:joined':
        this.activeRoomCode = msg.snapshot.roomCode;
        this.reconnectToken = msg.snapshot.reconnectToken;
        this.setStatus('connected');
        this.events.onRoomJoined?.(msg.snapshot);
        break;
      case 'room:error':
        if (msg.code === 'NOT_FOUND' || msg.code === 'FULL' || msg.code === 'BAD_CODE') {
          if (this.status !== 'connected') {
            this.manualLeave = true;
            this.activeRoomCode = null;
            this.reconnectToken = null;
            this.setStatus('disconnected');
          }
        }
        this.events.onRoomError?.(msg.code, msg.message);
        break;
      case 'room:kicked':
        this.manualLeave = true;
        this.activeRoomCode = null;
        this.reconnectToken = null;
        this.setStatus('disconnected');
        this.events.onKicked?.(msg.message);
        break;
      case 'room:host_changed':
        this.events.onHostChanged?.(msg.hostId, msg.hostName);
        break;
      case 'room:settings_updated':
        this.events.onSettingsUpdated?.(msg.maxPlayers);
        break;
      case 'player:joined':
        this.events.onPlayerJoined?.(msg.player);
        break;
      case 'player:left':
        this.events.onPlayerLeft?.(msg.playerId, msg.name, msg.reason);
        break;
      case 'player:updated':
        this.events.onPlayerUpdated?.(msg.player);
        break;
      case 'player:moved':
        this.events.onPlayerMoved?.(msg);
        break;
      case 'player:swung':
        this.events.onPlayerSwung?.(msg.playerId, msg.swingSeq);
        break;
      case 'world:block':
        this.events.onBlockChanged?.(msg.x, msg.y, msg.z, msg.blockId, msg.byPlayerId);
        break;
      case 'world:door':
        this.events.onDoorChanged?.(msg.x, msg.y, msg.z, msg.open, msg.byPlayerId);
        break;
      case 'world:chest':
        this.events.onChestChanged?.(msg.x, msg.y, msg.z, msg.slots, msg.byPlayerId);
        break;
      case 'world:time':
        this.events.onWorldTime?.(msg.timeOfDay, msg.dayCount, msg.weather);
        break;
      case 'drop:spawned':
        this.events.onDropSpawned?.(msg.drop);
        break;
      case 'drop:removed':
        this.events.onDropRemoved?.(msg.dropId, msg.pickedById);
        break;
      case 'drop:pickup_ok':
        this.events.onPickupOk?.(msg.drop);
        break;
      case 'drop:pickup_denied':
        this.events.onPickupDenied?.(msg.dropId);
        break;
      case 'pong':
        this.rttMs = Math.max(0, Date.now() - msg.clientTime);
        this.events.onStatusChange?.(this.status, this.rttMs);
        break;
    }
  }

  private rawSend(msg: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  public send(msg: ClientMessage, queueIfReconnecting = false) {
    if (this.rawSend(msg)) return;
    if (queueIfReconnecting && this.status === 'reconnecting' && this.outQueue.length < 64) {
      this.outQueue.push(msg);
    }
  }

  public createRoom(params: {
    playerName: string;
    skinColor: string;
    mode: GameMode;
    maxPlayers: number;
    seed?: number;
  }) {
    this.playerName = params.playerName;
    this.skinColor = params.skinColor;
    this.connectAndSend({
      type: 'room:create',
      playerName: params.playerName,
      skinColor: params.skinColor,
      mode: params.mode,
      maxPlayers: params.maxPlayers,
      seed: params.seed,
    });
  }

  public joinRoom(params: { roomCode: string; playerName: string; skinColor: string }) {
    this.playerName = params.playerName;
    this.skinColor = params.skinColor;
    this.connectAndSend({
      type: 'room:join',
      roomCode: params.roomCode,
      playerName: params.playerName,
      skinColor: params.skinColor,
    });
  }

  public leaveRoom() {
    this.manualLeave = true;
    this.clearTimers();
    this.rawSend({ type: 'room:leave' });
    this.outQueue = [];
    this.activeRoomCode = null;
    this.reconnectToken = null;
    if (this.ws) {
      try {
        this.ws.close(1000, 'Player left');
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.rttMs = null;
    this.setStatus('disconnected');
  }

  private startPingLoop() {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.rawSend({ type: 'ping', clientTime: Date.now() });
      }
    }, 5000);
  }

  private stopPingLoop() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private clearTimers() {
    this.stopPingLoop();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  public dispose() {
    this.leaveRoom();
  }
}

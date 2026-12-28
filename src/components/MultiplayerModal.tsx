import { useEffect, useState } from 'react';
import { Loader2, LogIn, LogOut, Plus, ShieldCheck, Users, X } from 'lucide-react';
import {
  DEFAULT_MAX_PLAYERS,
  MAX_PLAYER_NAME_LEN,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  SKIN_PALETTE,
} from '../game/netProtocol';
import { GameMode } from '../game/types';

export interface MpAuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
}

interface MultiplayerModalProps {
  defaultMode: GameMode;
  loading: boolean;
  error: string | null;
  authReady: boolean;
  authUser: MpAuthUser | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onClearError: () => void;
  onCreateRoom: (params: {
    playerName: string;
    skinColor: string;
    mode: GameMode;
    maxPlayers: number;
  }) => void;
  onJoinRoom: (params: {
    roomCode: string;
    playerName: string;
    skinColor: string;
  }) => void;
  onClose: () => void;
}

export function MultiplayerModal({
  defaultMode,
  loading,
  error,
  authReady,
  authUser,
  authLoading,
  onSignIn,
  onSignOut,
  onClearError,
  onCreateRoom,
  onJoinRoom,
  onClose,
}: MultiplayerModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('goblock_mp_name') || 'Pemain';
    } catch {
      return 'Pemain';
    }
  });
  const [skinColor, setSkinColor] = useState<string>(() => {
    try {
      return localStorage.getItem('goblock_mp_skin') || SKIN_PALETTE[0];
    } catch {
      return SKIN_PALETTE[0];
    }
  });
  const [roomCode, setRoomCode] = useState('');
  const [mode, setMode] = useState<GameMode>(defaultMode);
  const [maxPlayers, setMaxPlayers] = useState<number>(DEFAULT_MAX_PLAYERS);

  useEffect(() => {
    if (authUser?.displayName && (playerName === 'Pemain' || playerName.trim() === '')) {
      setPlayerName(authUser.displayName.slice(0, MAX_PLAYER_NAME_LEN));
    }
  }, [authUser, playerName]);

  const persistProfile = (name: string, color: string) => {
    try {
      localStorage.setItem('goblock_mp_name', name);
      localStorage.setItem('goblock_mp_skin', color);
    } catch {
      // Ignore storage quota errors
    }
  };

  const canPlayOnline = Boolean(authReady && authUser && authUser.emailVerified);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPlayOnline) return;
    const cleanName = playerName.trim() || 'Pemain';
    persistProfile(cleanName, skinColor);
    onCreateRoom({ playerName: cleanName, skinColor, mode, maxPlayers });
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPlayOnline) return;
    const cleanName = playerName.trim() || 'Pemain';
    const norm = normalizeRoomCode(roomCode);
    persistProfile(cleanName, skinColor);
    onJoinRoom({ roomCode: norm, playerName: cleanName, skinColor });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4"
      style={{ backgroundColor: 'rgba(8, 12, 20, 0.8)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Multiplayer Online"
    >
      <div className="voxel-panel w-full max-w-[420px] p-4 sm:p-5 flex flex-col gap-3.5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-white tracking-wide leading-tight">
                Multiplayer Online
              </h2>
              <p className="text-[10px] text-sky-300 font-mono uppercase tracking-wider">
                Cloud Firestore
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-8 h-8 flex items-center justify-center voxel-slot text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Firebase Authentication Status */}
        <div className="bg-slate-950/60 border border-white/10 p-2.5 flex flex-col gap-2">
          {!authReady ? (
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
              <span>Memeriksa status akun Firebase...</span>
            </div>
          ) : authUser ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {authUser.displayName || 'Akun Google'}
                  </p>
                  {authUser.email && (
                    <p className="text-[10px] text-slate-400 truncate font-mono">
                      {authUser.email}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="px-2 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
              >
                <LogOut className="w-3 h-3" />
                <span>Keluar</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-[11px] text-slate-300 leading-snug">
                Masuk dengan akun Google untuk bermain online via Cloud Firestore.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                disabled={authLoading}
                data-mp-signin="true"
                className="voxel-btn w-full py-2.5 bg-sky-600 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {authLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" />
                )}
                <span>{authLoading ? 'Membuka login Google...' : 'Masuk dengan Google'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Profile: Name + Skin Color */}
        <div className="flex flex-col gap-2 bg-slate-950/45 border border-white/10 p-3">
          <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide" htmlFor="mp-name-input">
            Nama Pemain
          </label>
          <input
            id="mp-name-input"
            type="text"
            maxLength={MAX_PLAYER_NAME_LEN}
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            placeholder="Masukkan nama..."
            className="w-full px-3 py-2 text-sm text-white bg-slate-900 border-2 border-slate-700 focus:border-emerald-400 outline-none font-mono"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mt-1">
            <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide whitespace-nowrap">
              Warna Karakter
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {SKIN_PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setSkinColor(hex)}
                  aria-label={`Pilih warna ${hex}`}
                  className={`w-6 h-6 cursor-pointer border-2 transition-transform ${
                    skinColor === hex ? 'border-white scale-110' : 'border-slate-800 hover:border-slate-400'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Tabs: Create Room / Join Room */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950/60 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              onClearError();
            }}
            className={`py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'create' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Buat Room</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              onClearError();
            }}
            className={`py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'join' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            <LogIn className="w-4 h-4" />
            <span>Gabung Room</span>
          </button>
        </div>

        {error && (
          <div className="px-3 py-2 text-xs font-medium text-red-200 bg-red-950/80 border border-red-500/60 break-words">
            {error}
          </div>
        )}

        {tab === 'create' ? (
          <form onSubmit={handleCreate} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide">
                Mode Dunia
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode('survival')}
                  className={`py-2 text-xs font-semibold border-2 cursor-pointer ${
                    mode === 'survival'
                      ? 'bg-emerald-700/80 border-emerald-400 text-white'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  Survival
                </button>
                <button
                  type="button"
                  onClick={() => setMode('creative')}
                  className={`py-2 text-xs font-semibold border-2 cursor-pointer ${
                    mode === 'creative'
                      ? 'bg-amber-600/80 border-amber-300 text-white'
                      : 'bg-slate-900 border-slate-700 text-slate-300'
                  }`}
                >
                  Creative
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-xs font-semibold text-slate-200" htmlFor="mp-max-players">
                Maks. Pemain
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="mp-max-players"
                  type="range"
                  min={MIN_ROOM_PLAYERS}
                  max={MAX_ROOM_PLAYERS}
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-28 accent-emerald-500"
                />
                <span className="font-mono text-sm font-bold text-amber-300 w-6 text-right tabular-nums">
                  {maxPlayers}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || !canPlayOnline}
              data-mp-create="true"
              className="voxel-btn flex items-center justify-center gap-2 w-full py-3 bg-emerald-600 text-white font-display font-bold text-base cursor-pointer disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{loading ? 'Membuat Room...' : 'Buat Room & Main'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleJoin} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-semibold text-slate-300 uppercase tracking-wide" htmlFor="mp-room-code">
                Kode Room ({ROOM_CODE_LENGTH} karakter)
              </label>
              <input
                id="mp-room-code"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={ROOM_CODE_LENGTH}
                value={roomCode}
                onChange={(e) => {
                  setRoomCode(normalizeRoomCode(e.target.value));
                  onClearError();
                }}
                placeholder="Contoh: A7K3M9"
                className="w-full px-3 py-2.5 text-center text-lg tracking-[0.28em] font-mono font-bold text-amber-300 bg-slate-900 border-2 border-slate-700 focus:border-sky-400 outline-none uppercase"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !canPlayOnline || roomCode.length !== ROOM_CODE_LENGTH}
              data-mp-join="true"
              className="voxel-btn flex items-center justify-center gap-2 w-full py-3 bg-sky-600 text-white font-display font-bold text-base cursor-pointer disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>{loading ? 'Menghubungkan...' : 'Gabung Room'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

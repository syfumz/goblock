import { Play, Save, Settings, Home, Maximize2, Minimize2, Copy, Check, LogOut, Users } from 'lucide-react';
import { useState } from 'react';
import { RemotePlayerState } from '../game/netProtocol';
import { RunStats } from '../game/types';

interface PauseModalProps {
  stats: RunStats;
  dayCount: number;
  lastSavedAt: number | null;
  isFullscreen?: boolean;
  fullscreenNote?: string | null;
  mpRoomCode?: string | null;
  mpPlayers?: RemotePlayerState[];
  mpIsHost?: boolean;
  mpMaxPlayers?: number;
  onCopyRoomCode?: () => void;
  onLeaveRoom?: () => void;
  onToggleFullscreen?: () => void;
  onResume: () => void;
  onSave: () => Promise<boolean>;
  onOpenSettings: () => void;
  onTitle: () => void;
}

export function PauseModal({
  stats,
  dayCount,
  lastSavedAt,
  isFullscreen = false,
  fullscreenNote = null,
  mpRoomCode = null,
  mpPlayers = [],
  mpIsHost = false,
  mpMaxPlayers = 8,
  onCopyRoomCode,
  onLeaveRoom,
  onToggleFullscreen,
  onResume,
  onSave,
  onOpenSettings,
  onTitle,
}: PauseModalProps) {
  const [copied, setCopied] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string>('');

  const handleSave = async () => {
    const ok = await onSave();
    setSaveMessage(ok ? 'Dunia berhasil disimpan!' : 'Gagal menyimpan dunia.');
    window.setTimeout(() => setSaveMessage(''), 2500);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 20, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Menu Pause"
    >
      <div className="voxel-panel w-full max-w-[340px] p-5 flex flex-col gap-4">
        <div className="text-center">
          <h2 className="font-display font-bold text-2xl text-white tracking-wide">Dijeda</h2>
          <p className="text-xs text-slate-300 mt-0.5 font-mono tabular-nums">
            Hari {dayCount} · {stats.blocksMined} digali · {stats.blocksPlaced} dipasang
          </p>
        </div>

        {mpRoomCode && (
          <div className="bg-slate-950/60 border border-sky-400/30 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <Users className="w-3.5 h-3.5" />
                <span>Room: <strong className="font-mono text-amber-300 tracking-wider">{mpRoomCode}</strong></span>
              </div>
              {onCopyRoomCode && (
                <button
                  type="button"
                  onClick={() => {
                    onCopyRoomCode();
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1800);
                  }}
                  className="px-2 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 flex items-center gap-1 cursor-pointer"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Disalin' : 'Salin'}</span>
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 flex flex-wrap gap-1.5">
              {mpPlayers.map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-slate-900 border border-white/10">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.skinColor }} />
                  <span>{p.name}{p.isHost ? ' ★' : ''}</span>
                </span>
              ))}
              <span className="text-slate-500 ml-auto font-mono">
                {mpPlayers.filter((p) => p.connected).length}/{mpMaxPlayers}{mpIsHost ? ' · Host' : ''}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-3 bg-emerald-600 text-white font-display font-bold text-base cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Lanjutkan</span>
          </button>

          {!mpRoomCode && (
            <button
              type="button"
              onClick={handleSave}
              className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Dunia</span>
            </button>
          )}

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span>{isFullscreen ? 'Keluar Layar Penuh' : 'Mode Layar Penuh'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 text-slate-100 font-semibold text-sm cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>Pengaturan</span>
          </button>

          {mpRoomCode && onLeaveRoom ? (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-red-900/90 text-red-100 font-semibold text-sm cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar dari Room</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onTitle}
              className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-slate-900 text-slate-200 font-semibold text-sm cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Kembali ke Menu</span>
            </button>
          )}
        </div>

        {fullscreenNote && (
          <p className="text-center text-[11px] text-amber-300 font-medium">{fullscreenNote}</p>
        )}

        {(saveMessage || lastSavedAt) && (
          <p className="text-center text-[11px] text-emerald-300 font-medium">
            {saveMessage ||
              `Tersimpan otomatis ${new Date(lastSavedAt!).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`}
          </p>
        )}
      </div>
    </div>
  );
}

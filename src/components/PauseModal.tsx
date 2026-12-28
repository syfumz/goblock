import { Play, Save, Settings, Home } from 'lucide-react';
import { useState } from 'react';
import { RunStats } from '../game/types';

interface PauseModalProps {
  stats: RunStats;
  dayCount: number;
  lastSavedAt: number | null;
  onResume: () => void;
  onSave: () => Promise<boolean>;
  onOpenSettings: () => void;
  onTitle: () => void;
}

export function PauseModal({
  stats,
  dayCount,
  lastSavedAt,
  onResume,
  onSave,
  onOpenSettings,
  onTitle,
}: PauseModalProps) {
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

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-3 bg-emerald-600 text-white font-display font-bold text-base cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Lanjutkan</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Simpan Dunia</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 text-slate-100 font-semibold text-sm cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>Pengaturan</span>
          </button>

          <button
            type="button"
            onClick={onTitle}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-slate-900 text-slate-200 font-semibold text-sm cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Kembali ke Menu</span>
          </button>
        </div>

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

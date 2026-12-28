import { RotateCcw, Home } from 'lucide-react';
import { RunStats } from '../game/types';

interface GameOverModalProps {
  stats: RunStats;
  dayCount: number;
  onRespawn: () => void;
  onTitle: () => void;
}

export function GameOverModal({ stats, dayCount, onRespawn, onTitle }: GameOverModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(60, 10, 14, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Kamu Gugur"
    >
      <div className="voxel-panel w-full max-w-[360px] p-6 flex flex-col gap-5 text-center">
        <div>
          <h2 className="font-display font-bold text-3xl text-red-400 tracking-wide">Kamu Gugur</h2>
          <p className="text-xs text-slate-300 mt-1">
            Bertahan hingga Hari {dayCount}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="voxel-slot py-2.5 px-2">
            <div className="font-mono font-bold text-lg text-white tabular-nums">{stats.blocksMined}</div>
            <div className="text-[10px] text-slate-400">Blok Digali</div>
          </div>
          <div className="voxel-slot py-2.5 px-2">
            <div className="font-mono font-bold text-lg text-white tabular-nums">{stats.blocksPlaced}</div>
            <div className="text-[10px] text-slate-400">Dipasang</div>
          </div>
          <div className="voxel-slot py-2.5 px-2">
            <div className="font-mono font-bold text-lg text-white tabular-nums">{stats.enemiesDefeated}</div>
            <div className="text-[10px] text-slate-400">Musuh Kalah</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRespawn}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-3 bg-emerald-600 text-white font-display font-bold text-base cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Bangkit Kembali</span>
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 bg-slate-800 text-slate-100 font-semibold text-sm cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Kembali ke Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import { Settings, Play, RotateCcw, Users, Shield, Hammer, Maximize2, Minimize2 } from 'lucide-react';
import { GameMode, SaveSummary } from '../game/types';

interface TitleScreenProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  onPlay: () => void;
  onContinue: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  saveSummary: SaveSummary | null;
  isTouch: boolean;
  isFullscreen?: boolean;
  fullscreenNote?: string | null;
  onToggleFullscreen?: () => void;
}

export function TitleScreen({
  mode,
  onModeChange,
  onPlay,
  onContinue,
  onOpenMultiplayer,
  onOpenSettings,
  saveSummary,
  isTouch,
  isFullscreen = false,
  fullscreenNote = null,
  onToggleFullscreen,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none safe-pt safe-pb safe-pl safe-pr">
      {/* Subtle top-to-bottom readability scrim without blur */}
      <div
        className="fixed inset-0 -z-10"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,18,32,0.52) 0%, rgba(10,18,32,0.12) 45%, rgba(10,18,32,0.68) 100%)',
        }}
      />

      {/* Top row: minimal device mode note, Fullscreen & Settings buttons */}
      <div className="flex items-center justify-between w-full gap-2">
        <span className="text-xs font-medium tracking-wide text-slate-100/90 text-outline">
          {isTouch ? 'Mode Sentuh Aktif' : 'Keyboard & Mouse'}
        </span>
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-100 voxel-panel hover:brightness-110 transition-transform active:translate-y-0.5 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{isFullscreen ? 'Keluar Penuh' : 'Layar Penuh'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Pengaturan"
            className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-100 voxel-panel hover:brightness-110 transition-transform active:translate-y-0.5 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>Pengaturan</span>
          </button>
        </div>
      </div>

      {fullscreenNote && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3 py-1.5 text-[11px] font-medium text-amber-200 voxel-panel whitespace-nowrap">
          {fullscreenNote}
        </div>
      )}

      {/* Center stack: Bespoke inline SVG Voxel GOBLOCK Logo + Single Focused Menu */}
      <div className="flex flex-col items-center gap-5 my-auto px-2">
        <div className="flex flex-col items-center gap-2">
          <svg
            viewBox="0 0 420 96"
            className="w-[min(86vw,430px)] h-auto drop-shadow-[0_6px_0_rgba(12,18,28,0.85)]"
            role="img"
            aria-label="GOBLOCK"
          >
            {/* Voxel cube emblem on the left */}
            <g transform="translate(10, 12)">
              {/* Top grass face */}
              <polygon points="36,4 68,20 36,36 4,20" fill="#72c742" stroke="#182218" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="36,9 60,21 36,32 12,21" fill="#84d952" />
              {/* Left dirt + grass lip */}
              <polygon points="4,20 36,36 36,68 4,52" fill="#8c623d" stroke="#182218" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="4,20 36,36 36,44 26,40 20,44 12,37 4,33" fill="#5da832" />
              {/* Right darker dirt + grass lip */}
              <polygon points="68,20 36,36 36,68 68,52" fill="#6b482c" stroke="#182218" strokeWidth="3.5" strokeLinejoin="round" />
              <polygon points="68,20 36,36 36,44 48,39 54,43 62,36 68,32" fill="#468524" />
            </g>

            {/* Bold block-crafted wordmark GOBLOCK */}
            <g fontFamily="Oxanium, sans-serif" fontWeight="700" fontSize="64" letterSpacing="2">
              <text x="94" y="69" fill="#111827" stroke="#111827" strokeWidth="10" strokeLinejoin="round">
                GOBLOCK
              </text>
              <text x="94" y="65" fill="#f8fafc" stroke="#111827" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke fill">
                GO
                <tspan fill="#f5b942">BLOCK</tspan>
              </text>
            </g>
          </svg>
          <p className="text-sm font-medium text-slate-100/95 text-outline text-center">
            Dunia Sandbox Voxel 3D · Survival & Creative
          </p>
        </div>

        {/* Mode Selector (Survival / Creative) */}
        <div
          className="pointer-events-auto flex items-center gap-1 p-1 voxel-panel"
          role="group"
          aria-label="Pilih mode permainan"
        >
          <button
            type="button"
            onClick={() => onModeChange('survival')}
            className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              mode === 'survival'
                ? 'bg-emerald-600 text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.28)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Survival Mode</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('creative')}
            className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              mode === 'creative'
                ? 'bg-amber-500 text-slate-950 shadow-[inset_0_2px_0_rgba(255,255,255,0.4)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Hammer className="w-4 h-4" />
            <span>Creative Mode</span>
          </button>
        </div>

        {/* Primary Action CTAs */}
        <div className="pointer-events-auto flex flex-col gap-2.5 w-full max-w-[300px]">
          <button
            type="button"
            data-start="true"
            onClick={onPlay}
            className="voxel-btn flex items-center justify-center gap-2.5 w-full py-3.5 px-6 bg-emerald-600 text-white font-display font-bold text-lg tracking-wide cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Play</span>
          </button>

          {saveSummary && (
            <button
              type="button"
              onClick={onContinue}
              className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 px-5 bg-amber-500 text-slate-950 font-display font-bold text-base tracking-wide cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Continue</span>
              <span className="text-xs font-sans font-semibold opacity-80">
                (Hari {saveSummary.dayCount})
              </span>
            </button>
          )}

          <button
            type="button"
            data-mp-open="true"
            onClick={onOpenMultiplayer}
            className="voxel-btn flex items-center justify-center gap-2 w-full py-2.5 px-5 bg-sky-700 text-white font-display font-bold text-base tracking-wide cursor-pointer"
          >
            <Users className="w-4 h-4" />
            <span>Multiplayer Online</span>
          </button>
        </div>
      </div>

      {/* Bottom flat inline control hint */}
      <div className="flex justify-center w-full">
        <p className="text-[11px] sm:text-xs font-medium text-slate-100/90 text-outline text-center tracking-wide">
          {isTouch
            ? 'Joystick Kiri: Jalan · Geser Kanan: Kamera · Ketuk: Pasang/Interaksi · Tahan: Hancurkan · Tombol: Lompat'
            : 'WASD Jalan · Space Lompat · Shift Lari/Turun · Klik Kiri Hancurkan · Klik Kanan Pasang/Interaksi · E Inventory · V Kamera · Esc Pause'}
        </p>
      </div>
    </div>
  );
}

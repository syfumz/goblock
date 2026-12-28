import { Backpack, Camera, Check, CloudRain, Copy, Feather, Maximize2, Minimize2, Moon, Pause, Sun, Users } from 'lucide-react';
import { useState } from 'react';
import { getBiomeLabel, getBlockDef, HOTBAR_SIZE } from '../game/blocks';
import { getDurabilityRatio, getItemDef } from '../game/items';
import { ConnectionStatus } from '../game/netProtocol';
import { HudSnapshot } from '../game/types';
import { getDurabilityColor } from './ItemSlot';
import { TouchControls } from './TouchControls';

interface HudProps {
  hud: HudSnapshot;
  icons: Record<number, string>;
  isTouch: boolean;
  inventoryOpen: boolean;
  isFullscreen?: boolean;
  fullscreenNote?: string | null;
  mpRoomCode?: string | null;
  mpPlayerCount?: number;
  mpMaxPlayers?: number;
  mpStatus?: ConnectionStatus;
  onCopyRoomCode?: () => void;
  onToggleFullscreen?: () => void;
  onSelectSlot: (idx: number) => void;
  onOpenInventory: () => void;
  onPause: () => void;
  onToggleCamera: () => void;
  onToggleFlight: () => void;
  onLockPointer: () => void;
  touchActions: {
    onMove: (x: number, y: number) => void;
    onJump: (held: boolean) => void;
    onSprint: (held: boolean) => void;
    onFlyVert: (v: number) => void;
    onWorldPointerDown: (clientX: number, clientY: number, pointerId: number) => void;
    onWorldPointerMove: (clientX: number, clientY: number, pointerId: number) => void;
    onWorldPointerUp: (clientX: number, clientY: number, pointerId: number) => void;
    onWorldPointerCancel: (pointerId: number) => void;
  };
}

function HeartIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg viewBox="0 0 18 18" className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true">
      <path
        d="M9 15.6C8.6 15.3 2 10.6 2 6.1 2 3.9 3.7 2.2 5.8 2.2c1.2 0 2.4.6 3.2 1.6.8-1 2-1.6 3.2-1.6 2.1 0 3.8 1.7 3.8 3.9 0 4.5-6.6 9.2-7 9.5z"
        fill={state === 'empty' ? '#1f2937' : '#ef4444'}
        stroke="#0f172a"
        strokeWidth="1.6"
      />
      {state === 'half' && (
        <path
          d="M9 3.8v11.8c.4-.3 7-5 7-9.5 0-2.2-1.7-3.9-3.8-3.9-1.2 0-2.4.6-3.2 1.6z"
          fill="#1f2937"
        />
      )}
      {state !== 'empty' && <rect x="4.5" y="4.5" width="2.2" height="2.2" fill="#fca5a5" opacity="0.85" />}
    </svg>
  );
}

function HungerIcon({ state }: { state: 'full' | 'half' | 'empty' }) {
  return (
    <svg viewBox="0 0 18 18" className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true">
      <path
        d="M12.5 2.5c2.2 0 3.5 1.8 3.5 4 0 3-2.5 5.2-5.5 5.2-.9 0-1.6-.3-2.2-.7L5.2 14.1l-1.5-1.5 3.1-3.1c-.4-.6-.7-1.4-.7-2.2 0-2.7 3.2-4.8 6.4-4.8z"
        fill={state === 'empty' ? '#1f2937' : '#d97706'}
        stroke="#0f172a"
        strokeWidth="1.5"
      />
      {state === 'half' && (
        <path d="M10.5 2.5v9.2c2.9 0 5.5-2.2 5.5-5.2 0-2.2-1.3-4-3.5-4h-2z" fill="#1f2937" />
      )}
      <circle cx="3.8" cy="14.2" r="1.4" fill="#f1f5f9" stroke="#0f172a" strokeWidth="1" />
    </svg>
  );
}

export function Hud({
  hud,
  icons,
  isTouch,
  inventoryOpen,
  isFullscreen = false,
  fullscreenNote = null,
  mpRoomCode = null,
  mpPlayerCount = 1,
  mpMaxPlayers = 8,
  mpStatus = 'disconnected',
  onCopyRoomCode,
  onToggleFullscreen,
  onSelectSlot,
  onOpenInventory,
  onPause,
  onToggleCamera,
  onToggleFlight,
  onLockPointer,
  touchActions,
}: HudProps) {
  const [codeCopied, setCodeCopied] = useState(false);
  const activeSlot = hud.inventory[hud.selectedSlot];
  const activeBlockName = activeSlot ? getItemDef(activeSlot.blockId).name : '';
  const lowHp = hud.mode === 'survival' && hud.health <= 6;

  return (
    <>
      {/* Underwater subtle tint */}
      {hud.inWater && (
        <div
          className="fixed inset-0 z-10 pointer-events-none"
          style={{ backgroundColor: 'rgba(26, 98, 178, 0.34)' }}
        />
      )}

      {/* Damage / Low HP vignette */}
      {(hud.damageFlash > 0.02 || lowHp) && (
        <div
          className="fixed inset-0 z-10 pointer-events-none"
          style={{
            background: `radial-gradient(circle, transparent 48%, rgba(220, 38, 38, ${Math.min(
              0.6,
              hud.damageFlash * 0.55 + (lowHp ? 0.22 : 0),
            ).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {/* Exact center crosshair */}
      {!inventoryOpen && (
        <div
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-6 h-6 drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
            <rect x="11" y="4" width="2" height="6" fill="#f8fafc" />
            <rect x="11" y="14" width="2" height="6" fill="#f8fafc" />
            <rect x="4" y="11" width="6" height="2" fill="#f8fafc" />
            <rect x="14" y="11" width="6" height="2" fill="#f8fafc" />
          </svg>
        </div>
      )}

      {/* Top perimeter corner clusters */}
      <div className="fixed top-0 left-0 right-0 z-20 flex items-start justify-between gap-2 pointer-events-none safe-pt safe-pl safe-pr">
        {/* Top-left: compact biome, day/time, weather, coordinates (+ MP pill) */}
        <div className="voxel-panel px-2.5 py-1.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 text-[11px] sm:text-xs font-medium text-slate-100 min-w-0">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="flex items-center gap-1 text-amber-300 font-semibold whitespace-nowrap">
              {hud.weather === 'rain' ? (
                <CloudRain className="w-3.5 h-3.5 text-sky-300" />
              ) : hud.isDay ? (
                <Sun className="w-3.5 h-3.5 text-amber-300" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-indigo-300" />
              )}
              <span className="font-mono tabular-nums">Hari {hud.dayCount}</span>
            </span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="whitespace-nowrap hidden sm:inline">{getBiomeLabel(hud.biome)}</span>
            <span className="text-slate-500 hidden sm:inline" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-slate-200 whitespace-nowrap" data-testid="player-coords">
              {hud.coords.x}, {hud.coords.y}, {hud.coords.z}
            </span>
          </div>
          {mpRoomCode && (
            <div className="flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap">
              <span className="text-slate-500 hidden sm:inline" aria-hidden="true">·</span>
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className={`w-2 h-2 rounded-full ${
                    mpStatus === 'connected'
                      ? 'bg-emerald-400'
                      : mpStatus === 'reconnecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-red-400'
                  }`}
                  title={`Koneksi: ${mpStatus}`}
                />
                <Users className="w-3 h-3 text-sky-300" />
                <span className="font-mono tabular-nums text-sky-200" data-testid="mp-player-count">
                  {mpPlayerCount}/{mpMaxPlayers}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onCopyRoomCode?.();
                    setCodeCopied(true);
                    window.setTimeout(() => setCodeCopied(false), 1600);
                  }}
                  title="Salin kode room"
                  data-testid="mp-room-code"
                  className="pointer-events-auto inline-flex items-center gap-1 px-1.5 py-0.5 bg-slate-800/90 hover:bg-slate-700 border border-white/15 font-mono text-[10px] font-bold text-amber-300 cursor-pointer"
                >
                  <span>{mpRoomCode}</span>
                  {codeCopied ? <Check className="w-2.5 h-2.5 text-emerald-400" /> : <Copy className="w-2.5 h-2.5 text-slate-300" />}
                </button>
              </span>
            </div>
          )}
        </div>

        {/* Top-right: utility square controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto shrink-0">
          {hud.mode === 'creative' && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFlight();
              }}
              aria-label={hud.isFlying ? 'Matikan mode terbang' : 'Aktifkan mode terbang'}
              title="Terbang (F)"
              className={`w-9 h-9 flex items-center justify-center cursor-pointer voxel-panel ${
                hud.isFlying ? 'text-sky-300 border-sky-400/70' : 'text-slate-200 hover:text-white'
              }`}
            >
              <Feather className="w-4 h-4" />
            </button>
          )}
          {onToggleFullscreen && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleFullscreen();
              }}
              aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              className={`w-9 h-9 flex items-center justify-center cursor-pointer voxel-panel ${
                isFullscreen ? 'text-amber-300 border-amber-400/60' : 'text-slate-200 hover:text-white'
              }`}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            aria-label={hud.cameraMode === 'first' ? 'Kamera Orang Ketiga' : 'Kamera Orang Pertama'}
            title="Kamera (V)"
            className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer voxel-panel"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenInventory();
            }}
            aria-label="Inventory"
            title="Inventory (E)"
            className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer voxel-panel"
          >
            <Backpack className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause"
            title="Pause (Esc)"
            className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer voxel-panel"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Subtle PC pointer-lock prompt (only on desktop when unlocked & playing) */}
      {!isTouch && !hud.pointerLocked && !inventoryOpen && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-auto">
          <button
            type="button"
            onClick={onLockPointer}
            className="px-3 py-1 text-xs font-medium text-slate-100 bg-slate-900/75 border border-white/20 rounded-sm cursor-pointer hover:bg-slate-800/90"
          >
            Klik layar untuk kunci kamera mouse
          </button>
        </div>
      )}

      {/* Non-blocking fullscreen notification */}
      {fullscreenNote && !inventoryOpen && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 py-1 text-[11px] font-medium text-amber-200 voxel-panel whitespace-nowrap">
          {fullscreenNote}
        </div>
      )}

      {/* Riding status indicator */}
      {hud.ridingMob === 'horse' && !inventoryOpen && (
        <div className="fixed bottom-[134px] sm:bottom-[142px] left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <span className="px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 voxel-panel whitespace-nowrap">
            {isTouch ? 'Menunggangi Kuda · Ketuk kuda untuk turun' : 'Menunggangi Kuda · Shift untuk turun'}
          </span>
        </div>
      )}

      {/* Targeted block mini label above hotbar */}
      {hud.targetBlock && !inventoryOpen && (
        <div className="fixed bottom-[112px] sm:bottom-[120px] left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center gap-1">
          <span className="text-[11px] font-semibold text-slate-100 text-outline whitespace-nowrap">
            {getBlockDef(hud.targetBlock.blockId).name}
          </span>
          {hud.targetBlock.progress > 0.04 && (
            <div className="w-24 h-1.5 bg-slate-950/80 border border-white/20 overflow-hidden">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.round(hud.targetBlock.progress * 100)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Mobile Touch Controls (auto-shown only on touch devices — Minecraft PE style) */}
      {isTouch && !inventoryOpen && (
        <TouchControls
          isFlying={hud.isFlying}
          isCreative={hud.mode === 'creative'}
          holdProgress={hud.targetBlock?.progress ?? 0}
          onMove={touchActions.onMove}
          onSprint={touchActions.onSprint}
          onJump={touchActions.onJump}
          onFlyVert={touchActions.onFlyVert}
          onOpenInventory={onOpenInventory}
          onWorldPointerDown={touchActions.onWorldPointerDown}
          onWorldPointerMove={touchActions.onWorldPointerMove}
          onWorldPointerUp={touchActions.onWorldPointerUp}
          onWorldPointerCancel={touchActions.onWorldPointerCancel}
        />
      )}

      {/* Bottom-center: Health hearts, Hunger drumsticks, and 9-slot Hotbar */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 safe-pb pointer-events-none">
        {/* Active held item name */}
        {activeBlockName && !hud.targetBlock && (
          <span className="mb-0.5 text-[11px] font-semibold text-slate-100/95 text-outline whitespace-nowrap">
            {activeBlockName}
          </span>
        )}

        {hud.mode === 'survival' && (
          <div className="flex items-center justify-between w-full px-1 gap-4">
            <div className="flex items-center gap-0.5" aria-label={`Darah ${hud.health} dari ${hud.maxHealth}`}>
              {Array.from({ length: 10 }, (_, i) => {
                const v = hud.health - i * 2;
                const state = v >= 2 ? 'full' : v === 1 ? 'half' : 'empty';
                return <HeartIcon key={i} state={state} />;
              })}
            </div>
            <div className="flex items-center gap-0.5" aria-label={`Lapar ${hud.hunger} dari ${hud.maxHunger}`}>
              {Array.from({ length: 10 }, (_, i) => {
                const v = hud.hunger - i * 2;
                const state = v >= 2 ? 'full' : v === 1 ? 'half' : 'empty';
                return <HungerIcon key={i} state={state} />;
              })}
            </div>
          </div>
        )}

        {/* 9-Slot Hotbar */}
        <div
          className="pointer-events-auto flex items-center gap-1 p-1 voxel-panel max-w-[96vw] overflow-x-auto"
          role="toolbar"
          aria-label="Hotbar"
        >
          {Array.from({ length: HOTBAR_SIZE }, (_, i) => {
            const slot = hud.inventory[i];
            const active = i === hud.selectedSlot;
            const icon = slot ? icons[slot.blockId] : null;
            const def = slot ? getItemDef(slot.blockId) : null;
            const durRatio = getDurabilityRatio(slot);
            return (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectSlot(i);
                }}
                aria-label={`Slot ${i + 1}${slot && def ? `: ${def.name} (${slot.count})` : ' kosong'}`}
                className={`relative w-9 h-9 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center cursor-pointer ${
                  active ? 'voxel-slot-active' : 'voxel-slot hover:border-slate-300/60'
                }`}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-mono text-slate-400/90 leading-none">
                  {i + 1}
                </span>
                {icon && (
                  <img
                    src={icon}
                    alt=""
                    className="w-6 h-6 sm:w-8 sm:h-8 pixelated pointer-events-none"
                    draggable={false}
                  />
                )}
                {slot && hud.mode === 'survival' && slot.count > 1 && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold text-white text-outline leading-none tabular-nums">
                    {slot.count}
                  </span>
                )}
                {slot && hud.mode === 'creative' && !def?.maxDurability && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold text-amber-300 text-outline leading-none">
                    ∞
                  </span>
                )}
                {durRatio !== null && (
                  <span className="absolute bottom-[2px] left-1 right-1 h-[3px] bg-slate-950/90 pointer-events-none">
                    <span
                      className="block h-full"
                      style={{
                        width: `${Math.max(4, Math.round(durRatio * 100))}%`,
                        backgroundColor: getDurabilityColor(durRatio),
                      }}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

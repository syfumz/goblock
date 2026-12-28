import { useState } from 'react';
import { X } from 'lucide-react';
import { CREATIVE_PALETTE, getBlockDef, HOTBAR_SIZE, INVENTORY_SIZE } from '../game/blocks';
import { BlockType, GameMode, InventorySlot } from '../game/types';

interface InventoryModalProps {
  inventory: (InventorySlot | null)[];
  selectedSlot: number;
  mode: GameMode;
  icons: Record<number, string>;
  onSwap: (from: number, to: number) => void;
  onSelectHotbar: (idx: number) => void;
  onPickCreative: (blockId: BlockType) => void;
  onClose: () => void;
}

export function InventoryModal({
  inventory,
  selectedSlot,
  mode,
  icons,
  onSwap,
  onSelectHotbar,
  onPickCreative,
  onClose,
}: InventoryModalProps) {
  const [pickedSlot, setPickedSlot] = useState<number | null>(null);
  const [dragFromSlot, setDragFromSlot] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<number | null>(null);
  const [hoveredName, setHoveredName] = useState<string>('');

  const handleSlotClick = (idx: number) => {
    if (pickedSlot === null) {
      if (inventory[idx]) {
        setPickedSlot(idx);
      } else if (idx < HOTBAR_SIZE) {
        onSelectHotbar(idx);
      }
      return;
    }

    if (pickedSlot === idx) {
      setPickedSlot(null);
      return;
    }

    onSwap(pickedSlot, idx);
    setPickedSlot(null);
  };

  const renderSlot = (idx: number) => {
    const slot = inventory[idx];
    const isPicked = pickedSlot === idx;
    const isActiveHotbar = idx < HOTBAR_SIZE && idx === selectedSlot;
    const icon = slot ? icons[slot.blockId] : null;
    const label = slot ? getBlockDef(slot.blockId).name : 'Kosong';

    const isDragOver = dragOverSlot === idx && dragFromSlot !== idx;

    return (
      <button
        key={idx}
        type="button"
        draggable={!!slot}
        onDragStart={(e) => {
          if (!slot) {
            e.preventDefault();
            return;
          }
          setDragFromSlot(idx);
          setPickedSlot(null);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(idx));
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverSlot !== idx) setDragOverSlot(idx);
        }}
        onDragLeave={() => {
          if (dragOverSlot === idx) setDragOverSlot(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          const raw = e.dataTransfer.getData('text/plain');
          const from = dragFromSlot !== null ? dragFromSlot : Number(raw);
          setDragFromSlot(null);
          setDragOverSlot(null);
          if (Number.isInteger(from) && from >= 0 && from < INVENTORY_SIZE && from !== idx) {
            onSwap(from, idx);
          }
        }}
        onDragEnd={() => {
          setDragFromSlot(null);
          setDragOverSlot(null);
        }}
        onClick={() => handleSlotClick(idx)}
        onMouseEnter={() => setHoveredName(slot ? `${label} (${mode === 'creative' ? '∞' : slot.count})` : '')}
        aria-label={`Slot inventory ${idx + 1}: ${label}`}
        className={`relative w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center cursor-pointer transition-colors ${
          isPicked
            ? 'bg-amber-500/30 border-2 border-amber-300'
            : isDragOver
              ? 'bg-emerald-500/25 border-2 border-emerald-300'
              : isActiveHotbar
                ? 'voxel-slot-active'
                : 'voxel-slot hover:border-slate-300/70'
        }`}
      >
        {icon && (
          <img src={icon} alt="" className="w-8 h-8 pixelated pointer-events-none" draggable={false} />
        )}
        {slot && (
          <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold text-white text-outline tabular-nums">
            {mode === 'creative' ? '∞' : slot.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 20, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Inventory"
    >
      <div className="voxel-panel w-full max-w-[540px] max-h-[90vh] overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-xl text-white tracking-wide">Inventory</h2>
            <p className="text-xs text-slate-300">
              {pickedSlot !== null
                ? `Memindahkan ${getBlockDef(inventory[pickedSlot]?.blockId ?? 0).name} — ketuk slot tujuan`
                : hoveredName || 'Seret atau ketuk item untuk memindahkan antar slot'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Inventory"
            className="w-9 h-9 flex items-center justify-center text-slate-200 hover:text-white voxel-slot cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Creative Block Catalog */}
        {mode === 'creative' && (
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold text-amber-300 tracking-wide">
              Katalog Blok Creative (Klik untuk taruh di slot hotbar aktif)
            </h3>
            <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
              {CREATIVE_PALETTE.map((blockId) => {
                const def = getBlockDef(blockId);
                return (
                  <button
                    key={blockId}
                    type="button"
                    onClick={() => onPickCreative(blockId)}
                    onMouseEnter={() => setHoveredName(def.name)}
                    title={def.name}
                    aria-label={`Ambil ${def.name}`}
                    className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center voxel-slot hover:border-amber-300 cursor-pointer"
                  >
                    <img
                      src={icons[blockId]}
                      alt=""
                      className="w-8 h-8 pixelated pointer-events-none"
                      draggable={false}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Backpack (slots 9..35) */}
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-slate-300 tracking-wide">Tas Material</h3>
          <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
            {Array.from({ length: INVENTORY_SIZE - HOTBAR_SIZE }, (_, i) => renderSlot(HOTBAR_SIZE + i))}
          </div>
        </div>

        {/* Hotbar (slots 0..8) */}
        <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
          <h3 className="text-xs font-semibold text-emerald-300 tracking-wide">Hotbar (1–9)</h3>
          <div className="grid grid-cols-6 sm:grid-cols-9 gap-1.5">
            {Array.from({ length: HOTBAR_SIZE }, (_, i) => renderSlot(i))}
          </div>
        </div>
      </div>
    </div>
  );
}

import { getDurabilityRatio, getItemDef } from '../game/items';
import { GameMode, InventorySlot } from '../game/types';

export interface SlotAddress {
  area: 'inv' | 'craft' | 'furnace_input' | 'furnace_fuel' | 'furnace_output' | 'chest';
  index: number;
}

interface ItemSlotProps {
  slot: InventorySlot | null;
  icon?: string;
  mode: GameMode;
  address: SlotAddress;
  selected?: boolean;
  dragOver?: boolean;
  readOnlyOutput?: boolean;
  flash?: boolean;
  sizeClass?: string;
  hintLabel?: string;
  onClickSlot: (addr: SlotAddress) => void;
  onContextMenuSlot?: (addr: SlotAddress) => void;
  onDragStartSlot?: (addr: SlotAddress) => void;
  onDropSlot?: (target: SlotAddress, fromRaw: string) => void;
  onHoverSlot?: (label: string) => void;
}

export function encodeSlotAddr(addr: SlotAddress): string {
  return `${addr.area}:${addr.index}`;
}

export function decodeSlotAddr(raw: string): SlotAddress | null {
  const [area, idxStr] = raw.split(':');
  const index = Number(idxStr);
  if (!Number.isInteger(index) || index < 0) return null;
  if (
    area === 'inv' ||
    area === 'craft' ||
    area === 'furnace_input' ||
    area === 'furnace_fuel' ||
    area === 'furnace_output' ||
    area === 'chest'
  ) {
    return { area, index };
  }
  return null;
}

export function getDurabilityColor(ratio: number): string {
  if (ratio > 0.55) return '#22c55e';
  if (ratio > 0.25) return '#eab308';
  return '#ef4444';
}

export function ItemSlot({
  slot,
  icon,
  mode,
  address,
  selected = false,
  dragOver = false,
  readOnlyOutput = false,
  flash = false,
  sizeClass = 'w-10 h-10 sm:w-11 sm:h-11',
  hintLabel,
  onClickSlot,
  onContextMenuSlot,
  onDragStartSlot,
  onDropSlot,
  onHoverSlot,
}: ItemSlotProps) {
  const def = slot ? getItemDef(slot.blockId) : null;
  const durRatio = getDurabilityRatio(slot);

  return (
    <button
      type="button"
      draggable={!!slot && !readOnlyOutput}
      onDragStart={(e) => {
        if (!slot || readOnlyOutput) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', encodeSlotAddr(address));
        onDragStartSlot?.(address);
      }}
      onDragOver={(e) => {
        if (readOnlyOutput) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }}
      onDrop={(e) => {
        if (readOnlyOutput) return;
        e.preventDefault();
        const raw = e.dataTransfer.getData('text/plain');
        onDropSlot?.(address, raw);
      }}
      onContextMenu={(e) => {
        if (readOnlyOutput || !onContextMenuSlot) return;
        e.preventDefault();
        onContextMenuSlot(address);
      }}
      onClick={() => onClickSlot(address)}
      onMouseEnter={() => {
        if (!onHoverSlot) return;
        if (slot && def) {
          const durText =
            durRatio !== null && def.maxDurability
              ? ` · ${slot.durability}/${def.maxDurability}`
              : '';
          onHoverSlot(`${def.name} (${mode === 'creative' && !def.maxDurability ? '∞' : slot.count})${durText}`);
        } else if (hintLabel) {
          onHoverSlot(hintLabel);
        } else {
          onHoverSlot('');
        }
      }}
      aria-label={def ? `${def.name} (${slot?.count})` : hintLabel || 'Slot kosong'}
      title={def ? `${def.name}${slot && slot.count > 1 && !readOnlyOutput ? ' (klik kanan: bagi ½)' : ''}` : hintLabel}
      className={`relative ${sizeClass} shrink-0 flex items-center justify-center cursor-pointer transition-colors ${
        flash ? 'anim-craft-flash' : ''
      } ${
        selected
          ? 'bg-amber-500/30 border-2 border-amber-300 shadow-[inset_0_0_0_1px_rgba(253,224,71,0.5)]'
          : dragOver
            ? 'bg-emerald-500/25 border-2 border-emerald-300'
            : readOnlyOutput
              ? 'voxel-slot border-amber-400/60 bg-slate-900/95 hover:border-amber-300'
              : 'voxel-slot hover:border-slate-200/80 hover:bg-slate-800/85'
      }`}
    >
      {icon && slot && (
        <img src={icon} alt="" className="w-7 h-7 sm:w-8 sm:h-8 pixelated pointer-events-none" draggable={false} />
      )}
      {slot && slot.count > 1 && (
        <span className="absolute bottom-0.5 right-1 text-[10px] font-mono font-bold text-white text-outline tabular-nums leading-none">
          {mode === 'creative' && !def?.maxDurability && !readOnlyOutput ? '∞' : slot.count}
        </span>
      )}
      {slot && slot.count === 1 && mode === 'creative' && !def?.maxDurability && !readOnlyOutput && (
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
}

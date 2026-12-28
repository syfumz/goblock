import { HOTBAR_SIZE, INVENTORY_SIZE, MAX_STACK_SIZE, isPlaceableBlock } from './blocks';
import { BlockType, GameMode, InventorySlot } from './types';

export function createEmptyInventory(): (InventorySlot | null)[] {
  return Array.from({ length: INVENTORY_SIZE }, () => null);
}

export function createInitialInventory(mode: GameMode): (InventorySlot | null)[] {
  const slots = createEmptyInventory();
  if (mode === 'creative') {
    slots[0] = { blockId: BlockType.GRASS, count: 64 };
    slots[1] = { blockId: BlockType.COBBLESTONE, count: 64 };
    slots[2] = { blockId: BlockType.PLANKS, count: 64 };
    slots[3] = { blockId: BlockType.BRICKS, count: 64 };
    slots[4] = { blockId: BlockType.GLASS, count: 64 };
    slots[5] = { blockId: BlockType.OAK_WOOD, count: 64 };
    slots[6] = { blockId: BlockType.OAK_LEAVES, count: 64 };
    slots[7] = { blockId: BlockType.SAND, count: 64 };
    slots[8] = { blockId: BlockType.SNOW, count: 64 };
    slots[9] = { blockId: BlockType.DIRT, count: 64 };
    slots[10] = { blockId: BlockType.STONE, count: 64 };
    slots[11] = { blockId: BlockType.GRAVEL, count: 64 };
    slots[12] = { blockId: BlockType.COAL_ORE, count: 64 };
    slots[13] = { blockId: BlockType.IRON_ORE, count: 64 };
    slots[14] = { blockId: BlockType.GOLD_ORE, count: 64 };
    slots[15] = { blockId: BlockType.DIAMOND_ORE, count: 64 };
    slots[16] = { blockId: BlockType.ICE, count: 64 };
    slots[17] = { blockId: BlockType.SPRUCE_WOOD, count: 64 };
    slots[18] = { blockId: BlockType.SPRUCE_LEAVES, count: 64 };
    slots[19] = { blockId: BlockType.CACTUS, count: 64 };
    slots[20] = { blockId: BlockType.WATER, count: 64 };
  } else {
    // Starter survival building kit so players can build right away too
    slots[0] = { blockId: BlockType.PLANKS, count: 16 };
    slots[1] = { blockId: BlockType.COBBLESTONE, count: 16 };
    slots[2] = { blockId: BlockType.DIRT, count: 16 };
    slots[3] = { blockId: BlockType.GLASS, count: 8 };
    slots[4] = { blockId: BlockType.BRICKS, count: 8 };
    slots[5] = { blockId: BlockType.OAK_WOOD, count: 8 };
  }
  return slots;
}

export function cloneInventory(slots: (InventorySlot | null)[]): (InventorySlot | null)[] {
  return slots.map((slot) => (slot ? { ...slot } : null));
}

export function addItemToInventory(
  slots: (InventorySlot | null)[],
  blockId: BlockType,
  amount = 1,
): { slots: (InventorySlot | null)[]; remaining: number } {
  if (!isPlaceableBlock(blockId) || amount <= 0) {
    return { slots, remaining: amount };
  }
  const next = cloneInventory(slots);
  let remaining = amount;

  // First merge into existing partial stacks (prefer hotbar first)
  for (let i = 0; i < next.length && remaining > 0; i++) {
    const slot = next[i];
    if (slot && slot.blockId === blockId && slot.count < MAX_STACK_SIZE) {
      const space = MAX_STACK_SIZE - slot.count;
      const added = Math.min(space, remaining);
      slot.count += added;
      remaining -= added;
    }
  }

  // Then fill empty slots
  for (let i = 0; i < next.length && remaining > 0; i++) {
    if (!next[i]) {
      const added = Math.min(MAX_STACK_SIZE, remaining);
      next[i] = { blockId, count: added };
      remaining -= added;
    }
  }

  return { slots: next, remaining };
}

export function consumeFromSlot(
  slots: (InventorySlot | null)[],
  slotIndex: number,
  mode: GameMode,
  amount = 1,
): { slots: (InventorySlot | null)[]; consumed: BlockType | null } {
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return { slots, consumed: null };
  }
  const slot = slots[slotIndex];
  if (!slot || slot.count < amount || !isPlaceableBlock(slot.blockId)) {
    return { slots, consumed: null };
  }

  if (mode === 'creative') {
    return { slots, consumed: slot.blockId };
  }

  const next = cloneInventory(slots);
  const nextSlot = next[slotIndex]!;
  nextSlot.count -= amount;
  if (nextSlot.count <= 0) {
    next[slotIndex] = null;
  }
  return { slots: next, consumed: slot.blockId };
}

export function swapOrMergeSlots(
  slots: (InventorySlot | null)[],
  fromIndex: number,
  toIndex: number,
): (InventorySlot | null)[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slots.length ||
    toIndex >= slots.length
  ) {
    return slots;
  }

  const next = cloneInventory(slots);
  const src = next[fromIndex];
  const dst = next[toIndex];

  if (!src) return next;

  if (dst && dst.blockId === src.blockId && dst.count < MAX_STACK_SIZE) {
    const space = MAX_STACK_SIZE - dst.count;
    const moved = Math.min(space, src.count);
    dst.count += moved;
    src.count -= moved;
    if (src.count <= 0) next[fromIndex] = null;
  } else {
    next[fromIndex] = dst;
    next[toIndex] = src;
  }

  return next;
}

export function setCreativeHotbarItem(
  slots: (InventorySlot | null)[],
  selectedHotbarSlot: number,
  blockId: BlockType,
): (InventorySlot | null)[] {
  if (selectedHotbarSlot < 0 || selectedHotbarSlot >= HOTBAR_SIZE) return slots;
  const next = cloneInventory(slots);
  next[selectedHotbarSlot] = { blockId, count: MAX_STACK_SIZE };
  return next;
}

export function getTotalItemCount(slots: (InventorySlot | null)[], blockId: BlockType): number {
  let total = 0;
  for (const s of slots) {
    if (s && s.blockId === blockId) total += s.count;
  }
  return total;
}

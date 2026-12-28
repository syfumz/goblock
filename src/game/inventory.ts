import { HOTBAR_SIZE, INVENTORY_SIZE } from './blocks';
import { createItemSlot, getMaxStackSize, isValidAnyItem } from './items';
import { BlockType, GameMode, InventorySlot, ItemType } from './types';

export function createEmptyInventory(): (InventorySlot | null)[] {
  return Array.from({ length: INVENTORY_SIZE }, () => null);
}

export function createInitialInventory(mode: GameMode): (InventorySlot | null)[] {
  const slots = createEmptyInventory();
  if (mode === 'creative') {
    slots[0] = createItemSlot(BlockType.GRASS, 64);
    slots[1] = createItemSlot(BlockType.COBBLESTONE, 64);
    slots[2] = createItemSlot(BlockType.PLANKS, 64);
    slots[3] = createItemSlot(BlockType.CRAFTING_TABLE, 64);
    slots[4] = createItemSlot(BlockType.FURNACE, 64);
    slots[5] = createItemSlot(BlockType.CHEST, 64);
    slots[6] = createItemSlot(BlockType.TORCH, 64);
    slots[7] = createItemSlot(ItemType.DIAMOND_PICKAXE, 1);
    slots[8] = createItemSlot(ItemType.DIAMOND_SWORD, 1);
    slots[9] = createItemSlot(BlockType.BRICKS, 64);
    slots[10] = createItemSlot(BlockType.GLASS, 64);
    slots[11] = createItemSlot(BlockType.OAK_WOOD, 64);
    slots[12] = createItemSlot(BlockType.SAND, 64);
    slots[13] = createItemSlot(BlockType.IRON_ORE, 64);
    slots[14] = createItemSlot(BlockType.GOLD_ORE, 64);
    slots[15] = createItemSlot(BlockType.DIAMOND_ORE, 64);
    slots[16] = createItemSlot(ItemType.COAL, 64);
    slots[17] = createItemSlot(ItemType.RAW_FOOD, 64);
  } else {
    // Starter survival kit: enough to build, chop, mine, craft, and cook right away
    slots[0] = createItemSlot(BlockType.PLANKS, 16);
    slots[1] = createItemSlot(BlockType.COBBLESTONE, 16);
    slots[2] = createItemSlot(BlockType.OAK_WOOD, 8);
    slots[3] = createItemSlot(BlockType.DIRT, 12);
    slots[4] = createItemSlot(BlockType.GLASS, 6);
    slots[5] = createItemSlot(ItemType.COAL, 4);
    slots[6] = createItemSlot(ItemType.RAW_FOOD, 4);
    slots[7] = createItemSlot(ItemType.WOOD_PICKAXE, 1);
  }
  return slots;
}

export function cloneInventory(slots: (InventorySlot | null)[]): (InventorySlot | null)[] {
  return slots.map((slot) => (slot ? { ...slot } : null));
}

export function addItemToInventory(
  slots: (InventorySlot | null)[],
  itemId: number,
  amount = 1,
  durability?: number,
): { slots: (InventorySlot | null)[]; remaining: number } {
  if (!isValidAnyItem(itemId) || amount <= 0) {
    return { slots, remaining: amount };
  }
  const maxStack = getMaxStackSize(itemId);
  const next = cloneInventory(slots);
  let remaining = amount;

  // Merge into existing partial stacks only for stackable items (no durability)
  if (maxStack > 1 && durability === undefined) {
    for (let i = 0; i < next.length && remaining > 0; i++) {
      const slot = next[i];
      if (slot && slot.blockId === itemId && slot.count < maxStack) {
        const space = maxStack - slot.count;
        const added = Math.min(space, remaining);
        slot.count += added;
        remaining -= added;
      }
    }
  }

  // Fill empty slots
  for (let i = 0; i < next.length && remaining > 0; i++) {
    if (!next[i]) {
      const added = Math.min(maxStack, remaining);
      next[i] = createItemSlot(itemId, added, durability);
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
): { slots: (InventorySlot | null)[]; consumed: number | null } {
  if (slotIndex < 0 || slotIndex >= slots.length) {
    return { slots, consumed: null };
  }
  const slot = slots[slotIndex];
  if (!slot || slot.count < amount || !isValidAnyItem(slot.blockId)) {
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

export function consumeItemById(
  slots: (InventorySlot | null)[],
  itemId: number,
  amount = 1,
): { slots: (InventorySlot | null)[]; ok: boolean } {
  const next = cloneInventory(slots);
  let remaining = amount;
  for (let i = 0; i < next.length && remaining > 0; i++) {
    const s = next[i];
    if (s && s.blockId === itemId) {
      const take = Math.min(s.count, remaining);
      s.count -= take;
      remaining -= take;
      if (s.count <= 0) next[i] = null;
    }
  }
  if (remaining > 0) return { slots, ok: false };
  return { slots: next, ok: true };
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

  const maxStack = getMaxStackSize(src.blockId);
  if (
    dst &&
    dst.blockId === src.blockId &&
    maxStack > 1 &&
    !src.durability &&
    !dst.durability &&
    dst.count < maxStack
  ) {
    const space = maxStack - dst.count;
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
  itemId: number,
): (InventorySlot | null)[] {
  if (selectedHotbarSlot < 0 || selectedHotbarSlot >= HOTBAR_SIZE) return slots;
  const next = cloneInventory(slots);
  next[selectedHotbarSlot] = createItemSlot(itemId, getMaxStackSize(itemId));
  return next;
}

export function getTotalItemCount(slots: (InventorySlot | null)[], itemId: number): number {
  let total = 0;
  for (const s of slots) {
    if (s && s.blockId === itemId) total += s.count;
  }
  return total;
}

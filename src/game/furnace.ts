import { createItemSlot, getMaxStackSize } from './items';
import { BlockType, FurnaceState, InventorySlot, ItemType } from './types';

export const FURNACE_COOK_SECONDS = 4.0;
export const CHEST_SIZE = 27;

export function createEmptyFurnaceState(): FurnaceState {
  return {
    input: null,
    fuel: null,
    output: null,
    burnTime: 0,
    burnTotal: 0,
    cookTime: 0,
    cookTotal: FURNACE_COOK_SECONDS,
  };
}

export function createEmptyChestSlots(): (InventorySlot | null)[] {
  return Array.from({ length: CHEST_SIZE }, () => null);
}

export function getSmeltResult(inputId: number): number | null {
  switch (inputId) {
    case BlockType.IRON_ORE:
    case ItemType.RAW_IRON:
      return ItemType.IRON_INGOT;
    case BlockType.GOLD_ORE:
    case ItemType.RAW_GOLD:
      return ItemType.GOLD_INGOT;
    case ItemType.RAW_FOOD:
      return ItemType.COOKED_FOOD;
    case ItemType.RAW_BEEF:
      return ItemType.COOKED_BEEF;
    case ItemType.RAW_PORKCHOP:
      return ItemType.COOKED_PORKCHOP;
    case ItemType.RAW_CHICKEN:
      return ItemType.COOKED_CHICKEN;
    case BlockType.SAND:
      return BlockType.GLASS;
    case BlockType.COBBLESTONE:
      return BlockType.STONE;
    case BlockType.OAK_WOOD:
    case BlockType.SPRUCE_WOOD:
      return ItemType.COAL;
    default:
      return null;
  }
}

export function getFuelBurnSeconds(fuelId: number): number {
  switch (fuelId) {
    case ItemType.COAL:
      return 32; // smelts 8 items at 4s each
    case BlockType.OAK_WOOD:
    case BlockType.SPRUCE_WOOD:
    case BlockType.PLANKS:
    case BlockType.CRAFTING_TABLE:
    case BlockType.CHEST:
    case BlockType.DOOR:
    case BlockType.FENCE:
    case BlockType.TRAPDOOR:
      return 8; // smelts 2 items
    case ItemType.STICK:
    case BlockType.LADDER:
      return 4; // smelts 1 item
    default:
      return 0;
  }
}

export function canOutputAccept(output: InventorySlot | null, resultId: number): boolean {
  if (!output) return true;
  if (output.blockId !== resultId) return false;
  return output.count < getMaxStackSize(resultId);
}

export function stepFurnace(
  state: FurnaceState,
  dt: number,
): { changed: boolean; litChanged: boolean; smelted: boolean } {
  const wasLit = state.burnTime > 0;
  let changed = false;
  let smelted = false;

  if (state.burnTime > 0) {
    state.burnTime = Math.max(0, state.burnTime - dt);
    changed = true;
  }

  const resultId = state.input ? getSmeltResult(state.input.blockId) : null;
  const canCook = !!state.input && !!resultId && canOutputAccept(state.output, resultId);

  if (canCook && state.burnTime <= 0 && state.fuel && state.fuel.count > 0) {
    const burnSecs = getFuelBurnSeconds(state.fuel.blockId);
    if (burnSecs > 0) {
      state.burnTime = burnSecs;
      state.burnTotal = burnSecs;
      state.fuel.count -= 1;
      if (state.fuel.count <= 0) state.fuel = null;
      changed = true;
    }
  }

  if (canCook && state.burnTime > 0) {
    state.cookTime += dt;
    state.cookTotal = FURNACE_COOK_SECONDS;
    changed = true;

    if (state.cookTime >= FURNACE_COOK_SECONDS && resultId && state.input) {
      state.cookTime = 0;
      state.input.count -= 1;
      if (state.input.count <= 0) state.input = null;

      if (!state.output) {
        state.output = createItemSlot(resultId, 1);
      } else {
        state.output.count += 1;
      }
      smelted = true;
    }
  } else if (state.cookTime > 0) {
    state.cookTime = Math.max(0, state.cookTime - dt * 1.5);
    changed = true;
  }

  const isLit = state.burnTime > 0;
  return { changed, litChanged: wasLit !== isLit, smelted };
}

import { BlockType, CropState, ItemType } from './types';

export const CROP_MAX_STAGE = 3;

export const CROP_BLOCKS = new Set<BlockType>([
  BlockType.WHEAT_CROP,
  BlockType.CARROT_CROP,
  BlockType.POTATO_CROP,
  BlockType.BEETROOT_CROP,
  BlockType.SUGAR_CANE,
]);

export const HOE_ITEMS = new Set<number>([
  ItemType.WOOD_HOE,
  ItemType.STONE_HOE,
  ItemType.IRON_HOE,
  ItemType.GOLD_HOE,
  ItemType.DIAMOND_HOE,
]);

export const SEED_TO_CROP: Record<number, BlockType> = {
  [ItemType.WHEAT_SEEDS]: BlockType.WHEAT_CROP,
  [ItemType.CARROT]: BlockType.CARROT_CROP,
  [ItemType.POTATO]: BlockType.POTATO_CROP,
  [ItemType.BEETROOT_SEEDS]: BlockType.BEETROOT_CROP,
  [BlockType.SUGAR_CANE]: BlockType.SUGAR_CANE,
};

export const CROP_TO_SEED: Record<number, number> = {
  [BlockType.WHEAT_CROP]: ItemType.WHEAT_SEEDS,
  [BlockType.CARROT_CROP]: ItemType.CARROT,
  [BlockType.POTATO_CROP]: ItemType.POTATO,
  [BlockType.BEETROOT_CROP]: ItemType.BEETROOT_SEEDS,
  [BlockType.SUGAR_CANE]: BlockType.SUGAR_CANE,
};

export function isCropBlock(blockId: number): boolean {
  return CROP_BLOCKS.has(blockId as BlockType);
}

export function isHoeItem(itemId: number): boolean {
  return HOE_ITEMS.has(itemId);
}

export function canTillBlock(blockId: number): boolean {
  return (
    blockId === BlockType.GRASS ||
    blockId === BlockType.DIRT ||
    blockId === BlockType.PATH_BLOCK
  );
}

export function getCropBlockForSeed(itemId: number): BlockType | null {
  return SEED_TO_CROP[itemId] ?? null;
}

export function getSeedItemForCrop(cropBlock: number): number | null {
  return CROP_TO_SEED[cropBlock] ?? null;
}

export function canPlantOnBlock(cropBlock: BlockType, groundBlock: number): boolean {
  if (cropBlock === BlockType.SUGAR_CANE) {
    return (
      groundBlock === BlockType.SAND ||
      groundBlock === BlockType.DIRT ||
      groundBlock === BlockType.GRASS ||
      groundBlock === BlockType.SUGAR_CANE
    );
  }
  return groundBlock === BlockType.FARMLAND || groundBlock === BlockType.FARMLAND_MOIST;
}

export function isFarmlandIrrigated(
  x: number,
  y: number,
  z: number,
  getBlock: (wx: number, wy: number, wz: number) => number,
): boolean {
  const bx = Math.floor(x);
  const by = Math.floor(y);
  const bz = Math.floor(z);
  for (let dz = -4; dz <= 4; dz++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (getBlock(bx + dx, by, bz + dz) === BlockType.WATER) return true;
      if (getBlock(bx + dx, by + 1, bz + dz) === BlockType.WATER) return true;
    }
  }
  return false;
}

export function isMatureCrop(stage: number): boolean {
  return stage >= CROP_MAX_STAGE;
}

export function createCropState(cropType: BlockType, stage = 0, moist = true): CropState {
  return {
    cropType,
    stage: Math.max(0, Math.min(CROP_MAX_STAGE, stage)),
    growthAcc: 0,
    moist,
  };
}

export function stepCropGrowth(
  state: CropState,
  dt: number,
  irrigated: boolean,
  isDay: boolean,
  rng = Math.random,
): { next: CropState; changed: boolean } {
  if (state.cropType === BlockType.SUGAR_CANE) {
    return { next: { ...state, moist: irrigated }, changed: false };
  }
  if (state.stage >= CROP_MAX_STAGE) {
    const moistChanged = state.moist !== irrigated;
    return {
      next: moistChanged ? { ...state, moist: irrigated } : state,
      changed: false,
    };
  }
  const moistMult = irrigated ? 2.4 : 0.7;
  const lightMult = isDay ? 1.15 : 0.45;
  const jitter = 0.85 + rng() * 0.3;
  const stageDuration = 16; // ~16 base seconds per stage (~7s when moist in daylight)
  const nextAcc = state.growthAcc + dt * moistMult * lightMult * jitter;

  if (nextAcc >= stageDuration) {
    return {
      next: {
        cropType: state.cropType,
        stage: Math.min(CROP_MAX_STAGE, state.stage + 1),
        growthAcc: nextAcc - stageDuration,
        moist: irrigated,
      },
      changed: true,
    };
  }
  return {
    next: {
      cropType: state.cropType,
      stage: state.stage,
      growthAcc: nextAcc,
      moist: irrigated,
    },
    changed: false,
  };
}

export function computeCropHarvestDrops(
  cropType: BlockType,
  stage: number,
  rng = Math.random,
): { id: number; count: number }[] {
  if (cropType === BlockType.SUGAR_CANE) {
    return [{ id: BlockType.SUGAR_CANE, count: 1 + (rng() > 0.55 ? 1 : 0) }];
  }
  if (!isMatureCrop(stage)) {
    const seed = getSeedItemForCrop(cropType);
    return seed ? [{ id: seed, count: 1 }] : [];
  }
  switch (cropType) {
    case BlockType.WHEAT_CROP:
      return [
        { id: ItemType.WHEAT, count: 1 },
        { id: ItemType.WHEAT_SEEDS, count: 1 + Math.floor(rng() * 3) },
      ];
    case BlockType.CARROT_CROP:
      return [{ id: ItemType.CARROT, count: 2 + Math.floor(rng() * 3) }];
    case BlockType.POTATO_CROP:
      return [{ id: ItemType.POTATO, count: 2 + Math.floor(rng() * 3) }];
    case BlockType.BEETROOT_CROP:
      return [
        { id: ItemType.BEETROOT, count: 1 + (rng() > 0.5 ? 1 : 0) },
        { id: ItemType.BEETROOT_SEEDS, count: 1 + Math.floor(rng() * 2) },
      ];
    default:
      return [];
  }
}

export function getCropLabel(cropType: BlockType): string {
  switch (cropType) {
    case BlockType.WHEAT_CROP:
      return 'Gandum';
    case BlockType.CARROT_CROP:
      return 'Wortel';
    case BlockType.POTATO_CROP:
      return 'Kentang';
    case BlockType.BEETROOT_CROP:
      return 'Bit';
    case BlockType.SUGAR_CANE:
      return 'Tebu';
    default:
      return 'Tanaman';
  }
}

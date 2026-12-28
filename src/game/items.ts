import { BLOCK_DEFS, getBlockDef, MAX_STACK_SIZE } from './blocks';
import { BlockType, InventorySlot, ItemType, ToolKind, ToolTier } from './types';

export interface ItemDef {
  id: number;
  name: string;
  maxStack: number;
  isBlock: boolean;
  mapColor: string;
  toolKind?: ToolKind;
  toolTier?: ToolTier;
  tierLevel?: number; // 1=wood, 2=stone/gold, 3=iron, 4=diamond
  speedMultiplier?: number;
  maxDurability?: number;
  attackDamage?: number;
  foodHunger?: number;
  foodHealth?: number;
  inCreative: boolean;
}

const TOOL_STATS: Record<
  ToolTier,
  { durability: number; tierLevel: number; speed: number; swordDmg: number; label: string }
> = {
  wood: { durability: 59, tierLevel: 1, speed: 2.2, swordDmg: 4, label: 'Kayu' },
  stone: { durability: 131, tierLevel: 2, speed: 4.0, swordDmg: 5, label: 'Batu' },
  iron: { durability: 250, tierLevel: 3, speed: 6.0, swordDmg: 6, label: 'Besi' },
  gold: { durability: 32, tierLevel: 2, speed: 10.0, swordDmg: 4, label: 'Emas' },
  diamond: { durability: 1561, tierLevel: 4, speed: 8.5, swordDmg: 7, label: 'Berlian' },
};

function toolDef(
  id: ItemType,
  tier: ToolTier,
  kind: 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe',
  color: string,
): ItemDef {
  const s = TOOL_STATS[tier];
  const kindLabel =
    kind === 'pickaxe'
      ? 'Beliung'
      : kind === 'axe'
        ? 'Kapak'
        : kind === 'shovel'
          ? 'Sekop'
          : kind === 'hoe'
            ? 'Cangkul'
            : 'Pedang';
  return {
    id,
    name: `${kindLabel} ${s.label}`,
    maxStack: 1,
    isBlock: false,
    mapColor: color,
    toolKind: kind,
    toolTier: tier,
    tierLevel: s.tierLevel,
    speedMultiplier: kind === 'sword' ? 1.2 : s.speed,
    maxDurability: s.durability,
    attackDamage: kind === 'sword' ? s.swordDmg : Math.max(2, s.swordDmg - 2),
    inCreative: true,
  };
}

export const ITEM_DEFS: Record<ItemType, ItemDef> = {
  [ItemType.STICK]: {
    id: ItemType.STICK,
    name: 'Tongkat',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#9c7542',
    inCreative: true,
  },
  [ItemType.COAL]: {
    id: ItemType.COAL,
    name: 'Batu Bara',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#26282b',
    inCreative: true,
  },
  [ItemType.RAW_IRON]: {
    id: ItemType.RAW_IRON,
    name: 'Besi Mentah',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#c7a48a',
    inCreative: true,
  },
  [ItemType.IRON_INGOT]: {
    id: ItemType.IRON_INGOT,
    name: 'Batangan Besi',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#d4d8dd',
    inCreative: true,
  },
  [ItemType.RAW_GOLD]: {
    id: ItemType.RAW_GOLD,
    name: 'Emas Mentah',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#e0b83d',
    inCreative: true,
  },
  [ItemType.GOLD_INGOT]: {
    id: ItemType.GOLD_INGOT,
    name: 'Batangan Emas',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#f7d44c',
    inCreative: true,
  },
  [ItemType.DIAMOND]: {
    id: ItemType.DIAMOND,
    name: 'Berlian',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#48dce8',
    inCreative: true,
  },
  [ItemType.ARROW]: {
    id: ItemType.ARROW,
    name: 'Panah',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#c4b89b',
    inCreative: true,
  },
  [ItemType.BOW]: {
    id: ItemType.BOW,
    name: 'Busur',
    maxStack: 1,
    isBlock: false,
    mapColor: '#8d6535',
    toolKind: 'bow',
    maxDurability: 384,
    inCreative: true,
  },
  [ItemType.RAW_FOOD]: {
    id: ItemType.RAW_FOOD,
    name: 'Daging Mentah',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#d96b6b',
    foodHunger: 3,
    foodHealth: 0,
    inCreative: true,
  },
  [ItemType.COOKED_FOOD]: {
    id: ItemType.COOKED_FOOD,
    name: 'Daging Matang',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#8f4d2b',
    foodHunger: 8,
    foodHealth: 4,
    inCreative: true,
  },
  [ItemType.WOOD_PICKAXE]: toolDef(ItemType.WOOD_PICKAXE, 'wood', 'pickaxe', '#a67b46'),
  [ItemType.WOOD_AXE]: toolDef(ItemType.WOOD_AXE, 'wood', 'axe', '#a67b46'),
  [ItemType.WOOD_SHOVEL]: toolDef(ItemType.WOOD_SHOVEL, 'wood', 'shovel', '#a67b46'),
  [ItemType.WOOD_SWORD]: toolDef(ItemType.WOOD_SWORD, 'wood', 'sword', '#a67b46'),
  [ItemType.STONE_PICKAXE]: toolDef(ItemType.STONE_PICKAXE, 'stone', 'pickaxe', '#8e9299'),
  [ItemType.STONE_AXE]: toolDef(ItemType.STONE_AXE, 'stone', 'axe', '#8e9299'),
  [ItemType.STONE_SHOVEL]: toolDef(ItemType.STONE_SHOVEL, 'stone', 'shovel', '#8e9299'),
  [ItemType.STONE_SWORD]: toolDef(ItemType.STONE_SWORD, 'stone', 'sword', '#8e9299'),
  [ItemType.IRON_PICKAXE]: toolDef(ItemType.IRON_PICKAXE, 'iron', 'pickaxe', '#d6dae0'),
  [ItemType.IRON_AXE]: toolDef(ItemType.IRON_AXE, 'iron', 'axe', '#d6dae0'),
  [ItemType.IRON_SHOVEL]: toolDef(ItemType.IRON_SHOVEL, 'iron', 'shovel', '#d6dae0'),
  [ItemType.IRON_SWORD]: toolDef(ItemType.IRON_SWORD, 'iron', 'sword', '#d6dae0'),
  [ItemType.GOLD_PICKAXE]: toolDef(ItemType.GOLD_PICKAXE, 'gold', 'pickaxe', '#f5d247'),
  [ItemType.GOLD_AXE]: toolDef(ItemType.GOLD_AXE, 'gold', 'axe', '#f5d247'),
  [ItemType.GOLD_SHOVEL]: toolDef(ItemType.GOLD_SHOVEL, 'gold', 'shovel', '#f5d247'),
  [ItemType.GOLD_SWORD]: toolDef(ItemType.GOLD_SWORD, 'gold', 'sword', '#f5d247'),
  [ItemType.DIAMOND_PICKAXE]: toolDef(ItemType.DIAMOND_PICKAXE, 'diamond', 'pickaxe', '#45dce8'),
  [ItemType.DIAMOND_AXE]: toolDef(ItemType.DIAMOND_AXE, 'diamond', 'axe', '#45dce8'),
  [ItemType.DIAMOND_SHOVEL]: toolDef(ItemType.DIAMOND_SHOVEL, 'diamond', 'shovel', '#45dce8'),
  [ItemType.DIAMOND_SWORD]: toolDef(ItemType.DIAMOND_SWORD, 'diamond', 'sword', '#45dce8'),
  [ItemType.STRING]: {
    id: ItemType.STRING,
    name: 'Benang',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#e5e7eb',
    inCreative: true,
  },
  [ItemType.FLINT]: {
    id: ItemType.FLINT,
    name: 'Batu Api',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#374151',
    inCreative: true,
  },
  [ItemType.FEATHER]: {
    id: ItemType.FEATHER,
    name: 'Bulu',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#f1f5f9',
    inCreative: true,
  },
  [ItemType.BUCKET]: {
    id: ItemType.BUCKET,
    name: 'Ember',
    maxStack: 16,
    isBlock: false,
    mapColor: '#cbd5e1',
    inCreative: true,
  },
  [ItemType.MILK_BUCKET]: {
    id: ItemType.MILK_BUCKET,
    name: 'Ember Susu',
    maxStack: 1,
    isBlock: false,
    mapColor: '#f8fafc',
    foodHunger: 3,
    foodHealth: 2,
    inCreative: true,
  },
  [ItemType.SHEARS]: {
    id: ItemType.SHEARS,
    name: 'Gunting Wol',
    maxStack: 1,
    isBlock: false,
    mapColor: '#cbd5e1',
    maxDurability: 238,
    inCreative: true,
  },
  [ItemType.WOOL]: {
    id: ItemType.WOOL,
    name: 'Wol',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#f1f5f9',
    inCreative: true,
  },
  [ItemType.RAW_BEEF]: {
    id: ItemType.RAW_BEEF,
    name: 'Daging Sapi Mentah',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#c94c4c',
    foodHunger: 3,
    foodHealth: 0,
    inCreative: true,
  },
  [ItemType.COOKED_BEEF]: {
    id: ItemType.COOKED_BEEF,
    name: 'Steak Sapi',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#7a3e22',
    foodHunger: 8,
    foodHealth: 4,
    inCreative: true,
  },
  [ItemType.LEATHER]: {
    id: ItemType.LEATHER,
    name: 'Kulit',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#9c5a2d',
    inCreative: true,
  },
  [ItemType.RAW_PORKCHOP]: {
    id: ItemType.RAW_PORKCHOP,
    name: 'Daging Babi Mentah',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#f09595',
    foodHunger: 3,
    foodHealth: 0,
    inCreative: true,
  },
  [ItemType.COOKED_PORKCHOP]: {
    id: ItemType.COOKED_PORKCHOP,
    name: 'Daging Babi Matang',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#b36b43',
    foodHunger: 8,
    foodHealth: 4,
    inCreative: true,
  },
  [ItemType.RAW_CHICKEN]: {
    id: ItemType.RAW_CHICKEN,
    name: 'Ayam Mentah',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#f3c1b0',
    foodHunger: 2,
    foodHealth: 0,
    inCreative: true,
  },
  [ItemType.COOKED_CHICKEN]: {
    id: ItemType.COOKED_CHICKEN,
    name: 'Ayam Panggang',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#c27b38',
    foodHunger: 6,
    foodHealth: 3,
    inCreative: true,
  },
  [ItemType.EGG]: {
    id: ItemType.EGG,
    name: 'Telur',
    maxStack: 16,
    isBlock: false,
    mapColor: '#f3efe0',
    inCreative: true,
  },
  [ItemType.BONE]: {
    id: ItemType.BONE,
    name: 'Tulang',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#e5e2d9',
    inCreative: true,
  },
  [ItemType.FISH]: {
    id: ItemType.FISH,
    name: 'Ikan',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#67b0c7',
    foodHunger: 3,
    foodHealth: 1,
    inCreative: true,
  },
  [ItemType.ENDER_PEARL]: {
    id: ItemType.ENDER_PEARL,
    name: 'Mutiara Ender',
    maxStack: 16,
    isBlock: false,
    mapColor: '#0f766e',
    inCreative: true,
  },
  [ItemType.ROTTEN_FLESH]: {
    id: ItemType.ROTTEN_FLESH,
    name: 'Daging Busuk',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#6b4226',
    foodHunger: 2,
    foodHealth: 0,
    inCreative: true,
  },
  [ItemType.GUNPOWDER]: {
    id: ItemType.GUNPOWDER,
    name: 'Mesiu',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#52525b',
    inCreative: true,
  },
  [ItemType.SPIDER_EYE]: {
    id: ItemType.SPIDER_EYE,
    name: 'Mata Laba-Laba',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#881337',
    inCreative: true,
  },
  [ItemType.EMERALD]: {
    id: ItemType.EMERALD,
    name: 'Zamrud',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#10b981',
    inCreative: true,
  },
  [ItemType.WHEAT_SEEDS]: {
    id: ItemType.WHEAT_SEEDS,
    name: 'Benih Gandum',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#7cb342',
    inCreative: true,
  },
  [ItemType.WHEAT]: {
    id: ItemType.WHEAT,
    name: 'Gandum',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#d4ab2e',
    inCreative: true,
  },
  [ItemType.BREAD]: {
    id: ItemType.BREAD,
    name: 'Roti',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#b57b3a',
    foodHunger: 5,
    foodHealth: 2,
    inCreative: true,
  },
  [ItemType.CARROT]: {
    id: ItemType.CARROT,
    name: 'Wortel',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#f97316',
    foodHunger: 3,
    foodHealth: 1,
    inCreative: true,
  },
  [ItemType.POTATO]: {
    id: ItemType.POTATO,
    name: 'Kentang',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#c2a061',
    foodHunger: 2,
    foodHealth: 0,
    inCreative: true,
  },
  [ItemType.BEETROOT_SEEDS]: {
    id: ItemType.BEETROOT_SEEDS,
    name: 'Benih Bit',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#a38968',
    inCreative: true,
  },
  [ItemType.BEETROOT]: {
    id: ItemType.BEETROOT,
    name: 'Buah Bit',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#9b2242',
    foodHunger: 2,
    foodHealth: 1,
    inCreative: true,
  },
  [ItemType.MELON_SLICE]: {
    id: ItemType.MELON_SLICE,
    name: 'Potongan Semangka',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#ef4444',
    foodHunger: 3,
    foodHealth: 1,
    inCreative: true,
  },
  [ItemType.MELON_SEEDS]: {
    id: ItemType.MELON_SEEDS,
    name: 'Benih Semangka',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#3f3f46',
    inCreative: true,
  },
  [ItemType.PUMPKIN_SEEDS]: {
    id: ItemType.PUMPKIN_SEEDS,
    name: 'Benih Labu',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#e5d5b7',
    inCreative: true,
  },
  [ItemType.PAPER]: {
    id: ItemType.PAPER,
    name: 'Kertas',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#f1f5f9',
    inCreative: true,
  },
  [ItemType.BOOK]: {
    id: ItemType.BOOK,
    name: 'Buku',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#7c4a2d',
    inCreative: true,
  },
  [ItemType.ENCHANTED_BOOK]: {
    id: ItemType.ENCHANTED_BOOK,
    name: 'Buku Sihir',
    maxStack: 1,
    isBlock: false,
    mapColor: '#a855f7',
    inCreative: true,
  },
  [ItemType.FISHING_ROD]: {
    id: ItemType.FISHING_ROD,
    name: 'Pancingan',
    maxStack: 1,
    isBlock: false,
    mapColor: '#8d6535',
    maxDurability: 64,
    inCreative: true,
  },
  [ItemType.WOOD_HOE]: toolDef(ItemType.WOOD_HOE, 'wood', 'hoe', '#a67b46'),
  [ItemType.STONE_HOE]: toolDef(ItemType.STONE_HOE, 'stone', 'hoe', '#8e9299'),
  [ItemType.IRON_HOE]: toolDef(ItemType.IRON_HOE, 'iron', 'hoe', '#d6dae0'),
  [ItemType.GOLD_HOE]: toolDef(ItemType.GOLD_HOE, 'gold', 'hoe', '#f5d247'),
  [ItemType.DIAMOND_HOE]: toolDef(ItemType.DIAMOND_HOE, 'diamond', 'hoe', '#45dce8'),
  [ItemType.IRON_HELMET]: {
    id: ItemType.IRON_HELMET,
    name: 'Helm Besi',
    maxStack: 1,
    isBlock: false,
    mapColor: '#cbd5e1',
    maxDurability: 165,
    inCreative: true,
  },
  [ItemType.IRON_CHESTPLATE]: {
    id: ItemType.IRON_CHESTPLATE,
    name: 'Baju Zirah Besi',
    maxStack: 1,
    isBlock: false,
    mapColor: '#cbd5e1',
    maxDurability: 240,
    inCreative: true,
  },
  [ItemType.DIAMOND_HELMET]: {
    id: ItemType.DIAMOND_HELMET,
    name: 'Helm Berlian',
    maxStack: 1,
    isBlock: false,
    mapColor: '#38bdf8',
    maxDurability: 363,
    inCreative: true,
  },
  [ItemType.DIAMOND_CHESTPLATE]: {
    id: ItemType.DIAMOND_CHESTPLATE,
    name: 'Baju Zirah Berlian',
    maxStack: 1,
    isBlock: false,
    mapColor: '#38bdf8',
    maxDurability: 528,
    inCreative: true,
  },
  [ItemType.REDSTONE]: {
    id: ItemType.REDSTONE,
    name: 'Redstone',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#dc2626',
    inCreative: true,
  },
  [ItemType.LAPIS_LAZULI]: {
    id: ItemType.LAPIS_LAZULI,
    name: 'Lapis Lazuli',
    maxStack: MAX_STACK_SIZE,
    isBlock: false,
    mapColor: '#2563eb',
    inCreative: true,
  },
};

export function isItemId(id: number): boolean {
  return id >= 100 && id in ITEM_DEFS;
}

export function isValidAnyItem(id: number): boolean {
  if (id <= 0) return false;
  if (id >= 100) return id in ITEM_DEFS;
  return id in BLOCK_DEFS && id !== BlockType.BEDROCK;
}

export function getItemDef(id: number): ItemDef {
  if (id >= 100 && id in ITEM_DEFS) {
    return ITEM_DEFS[id as ItemType];
  }
  const b = getBlockDef(id);
  return {
    id: b.id,
    name: b.name,
    maxStack: MAX_STACK_SIZE,
    isBlock: true,
    mapColor: b.mapColor,
    inCreative: b.inCreative,
  };
}

export function getMaxStackSize(id: number): number {
  return getItemDef(id).maxStack;
}

export function createItemSlot(id: number, count = 1, durability?: number): InventorySlot {
  const def = getItemDef(id);
  const clamped = Math.max(1, Math.min(def.maxStack, count));
  if (def.maxDurability) {
    return {
      blockId: id,
      count: 1,
      durability: durability !== undefined ? durability : def.maxDurability,
    };
  }
  return { blockId: id, count: clamped };
}

export function getDurabilityRatio(slot: InventorySlot | null): number | null {
  if (!slot) return null;
  const max = getItemDef(slot.blockId).maxDurability;
  if (!max || slot.durability === undefined) return null;
  return Math.max(0, Math.min(1, slot.durability / max));
}

export function damageToolSlot(slot: InventorySlot | null): { slot: InventorySlot | null; broke: boolean } {
  if (!slot) return { slot: null, broke: false };
  const def = getItemDef(slot.blockId);
  if (!def.maxDurability) return { slot, broke: false };
  const current = slot.durability ?? def.maxDurability;
  const next = current - 1;
  if (next <= 0) return { slot: null, broke: true };
  return { slot: { ...slot, durability: next }, broke: false };
}

export function getMeleeDamage(heldSlot: InventorySlot | null, isCreative: boolean): number {
  if (isCreative) return 100;
  if (!heldSlot) return 2;
  const def = getItemDef(heldSlot.blockId);
  return def.attackDamage ?? 2;
}

export function getMiningStats(
  blockId: number,
  heldSlot: InventorySlot | null,
  isCreative: boolean,
): { breakTimeSec: number; canHarvest: boolean } {
  const bDef = getBlockDef(blockId);
  if (!bDef.breakable) return { breakTimeSec: Infinity, canHarvest: false };
  if (isCreative) return { breakTimeSec: 0.14, canHarvest: true };

  const heldDef = heldSlot ? getItemDef(heldSlot.blockId) : null;
  const isRightTool = !!bDef.preferredTool && heldDef?.toolKind === bDef.preferredTool;
  const toolTier = isRightTool ? (heldDef?.tierLevel ?? 0) : 0;
  const requiredTier = bDef.requiredTier ?? 0;

  const canHarvest = requiredTier === 0 || (bDef.preferredTool ? isRightTool && toolTier >= requiredTier : true);

  let speedMult = 1.0;
  if (isRightTool && heldDef?.speedMultiplier) {
    speedMult = heldDef.speedMultiplier;
  } else if (requiredTier >= 1) {
    // Mining stone/ore by bare hand or wrong tool is noticeably slower
    speedMult = 0.45;
  }

  return {
    breakTimeSec: Math.max(0.14, bDef.hardness / speedMult),
    canHarvest,
  };
}

export function getBlockDropItem(blockId: BlockType, canHarvest: boolean, rng = Math.random()): number | null {
  if (!canHarvest) return null;
  switch (blockId) {
    case BlockType.STONE:
      return BlockType.COBBLESTONE;
    case BlockType.COAL_ORE:
      return ItemType.COAL;
    case BlockType.IRON_ORE:
      return ItemType.RAW_IRON;
    case BlockType.GOLD_ORE:
      return ItemType.RAW_GOLD;
    case BlockType.DIAMOND_ORE:
      return ItemType.DIAMOND;
    case BlockType.GRAVEL:
      return rng < 0.35 ? ItemType.FLINT : BlockType.GRAVEL;
    case BlockType.OAK_LEAVES:
    case BlockType.SPRUCE_LEAVES:
      if (rng < 0.18) return ItemType.STICK;
      if (rng < 0.28) return ItemType.STRING;
      if (rng < 0.35) return ItemType.FEATHER;
      return blockId;
    case BlockType.FURNACE_LIT:
      return BlockType.FURNACE;
    case BlockType.MELON:
      return ItemType.MELON_SLICE;
    case BlockType.FARMLAND:
    case BlockType.FARMLAND_MOIST:
    case BlockType.PATH_BLOCK:
      return BlockType.DIRT;
    default: {
      const def = getBlockDef(blockId);
      return def.drop === BlockType.AIR ? null : def.drop;
    }
  }
}

export const ALL_CREATIVE_ITEMS: number[] = [
  ...Object.values(BLOCK_DEFS)
    .filter((b) => b.inCreative)
    .map((b) => b.id),
  ...Object.values(ITEM_DEFS)
    .filter((it) => it.inCreative)
    .map((it) => it.id),
];

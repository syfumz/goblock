import { createItemSlot } from './items';
import { BlockType, InventorySlot, ItemType } from './types';

export interface CraftingRecipe {
  id: string;
  label: string;
  outputId: number;
  outputCount: number;
  // For shaped recipes: rows of item IDs (0 or null = empty)
  pattern?: (number | null)[][];
  // For shapeless recipes: list of required item IDs (order independent)
  shapeless?: number[];
  // Optional: accept any wood log for planks
  acceptAnyWood?: boolean;
}

const P = BlockType.PLANKS;
const C = BlockType.COBBLESTONE;
const S = ItemType.STICK;
const CL = ItemType.COAL;
const IR = ItemType.IRON_INGOT;
const GD = ItemType.GOLD_INGOT;
const DM = ItemType.DIAMOND;
const ST = ItemType.STRING;
const FL = ItemType.FLINT;
const FE = ItemType.FEATHER;

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  // Basic Materials
  {
    id: 'planks_oak',
    label: 'Papan Kayu (Ek)',
    outputId: P,
    outputCount: 4,
    shapeless: [BlockType.OAK_WOOD],
  },
  {
    id: 'planks_spruce',
    label: 'Papan Kayu (Cemara)',
    outputId: P,
    outputCount: 4,
    shapeless: [BlockType.SPRUCE_WOOD],
  },
  {
    id: 'sticks',
    label: 'Tongkat',
    outputId: S,
    outputCount: 4,
    pattern: [[P], [P]],
  },
  {
    id: 'crafting_table',
    label: 'Meja Kerajinan',
    outputId: BlockType.CRAFTING_TABLE,
    outputCount: 1,
    pattern: [
      [P, P],
      [P, P],
    ],
  },
  {
    id: 'torch',
    label: 'Obor',
    outputId: BlockType.TORCH,
    outputCount: 4,
    pattern: [[CL], [S]],
  },
  {
    id: 'chest',
    label: 'Peti',
    outputId: BlockType.CHEST,
    outputCount: 1,
    pattern: [
      [P, P, P],
      [P, null, P],
      [P, P, P],
    ],
  },
  {
    id: 'furnace',
    label: 'Tungku',
    outputId: BlockType.FURNACE,
    outputCount: 1,
    pattern: [
      [C, C, C],
      [C, null, C],
      [C, C, C],
    ],
  },
  {
    id: 'ladder',
    label: 'Tangga',
    outputId: BlockType.LADDER,
    outputCount: 3,
    pattern: [
      [S, null, S],
      [S, S, S],
      [S, null, S],
    ],
  },
  {
    id: 'door',
    label: 'Pintu Kayu',
    outputId: BlockType.DOOR,
    outputCount: 3,
    pattern: [
      [P, P],
      [P, P],
      [P, P],
    ],
  },
  {
    id: 'fence',
    label: 'Pagar Kayu',
    outputId: BlockType.FENCE,
    outputCount: 3,
    pattern: [
      [P, S, P],
      [P, S, P],
    ],
  },
  {
    id: 'trapdoor',
    label: 'Pintu Jebakan',
    outputId: BlockType.TRAPDOOR,
    outputCount: 2,
    pattern: [
      [P, P, P],
      [P, P, P],
    ],
  },
  {
    id: 'flint_from_gravel',
    label: 'Batu Api',
    outputId: FL,
    outputCount: 1,
    shapeless: [BlockType.GRAVEL],
  },
  // Combat & Ranged
  {
    id: 'bow',
    label: 'Busur',
    outputId: ItemType.BOW,
    outputCount: 1,
    pattern: [
      [null, S, ST],
      [S, null, ST],
      [null, S, ST],
    ],
  },
  {
    id: 'arrow',
    label: 'Panah',
    outputId: ItemType.ARROW,
    outputCount: 4,
    pattern: [[FL], [S], [FE]],
  },
  // Farming, Books, & Village Utilities
  {
    id: 'wood_hoe',
    label: 'Cangkul Kayu',
    outputId: ItemType.WOOD_HOE,
    outputCount: 1,
    pattern: [
      [P, P],
      [null, S],
      [null, S],
    ],
  },
  {
    id: 'stone_hoe',
    label: 'Cangkul Batu',
    outputId: ItemType.STONE_HOE,
    outputCount: 1,
    pattern: [
      [C, C],
      [null, S],
      [null, S],
    ],
  },
  {
    id: 'iron_hoe',
    label: 'Cangkul Besi',
    outputId: ItemType.IRON_HOE,
    outputCount: 1,
    pattern: [
      [IR, IR],
      [null, S],
      [null, S],
    ],
  },
  {
    id: 'gold_hoe',
    label: 'Cangkul Emas',
    outputId: ItemType.GOLD_HOE,
    outputCount: 1,
    pattern: [
      [GD, GD],
      [null, S],
      [null, S],
    ],
  },
  {
    id: 'diamond_hoe',
    label: 'Cangkul Berlian',
    outputId: ItemType.DIAMOND_HOE,
    outputCount: 1,
    pattern: [
      [DM, DM],
      [null, S],
      [null, S],
    ],
  },
  {
    id: 'bread',
    label: 'Roti',
    outputId: ItemType.BREAD,
    outputCount: 1,
    pattern: [[ItemType.WHEAT, ItemType.WHEAT, ItemType.WHEAT]],
  },
  {
    id: 'hay_bale',
    label: 'Jerami',
    outputId: BlockType.HAY_BALE,
    outputCount: 1,
    pattern: [
      [ItemType.WHEAT, ItemType.WHEAT, ItemType.WHEAT],
      [ItemType.WHEAT, ItemType.WHEAT, ItemType.WHEAT],
      [ItemType.WHEAT, ItemType.WHEAT, ItemType.WHEAT],
    ],
  },
  {
    id: 'paper',
    label: 'Kertas',
    outputId: ItemType.PAPER,
    outputCount: 3,
    pattern: [[BlockType.SUGAR_CANE, BlockType.SUGAR_CANE, BlockType.SUGAR_CANE]],
  },
  {
    id: 'book',
    label: 'Buku',
    outputId: ItemType.BOOK,
    outputCount: 1,
    shapeless: [ItemType.PAPER, ItemType.PAPER, ItemType.PAPER, ItemType.LEATHER],
  },
  {
    id: 'bookshelf',
    label: 'Rak Buku',
    outputId: BlockType.BOOKSHELF,
    outputCount: 1,
    pattern: [
      [P, P, P],
      [ItemType.BOOK, ItemType.BOOK, ItemType.BOOK],
      [P, P, P],
    ],
  },
  {
    id: 'fishing_rod',
    label: 'Pancingan',
    outputId: ItemType.FISHING_ROD,
    outputCount: 1,
    pattern: [
      [null, null, S],
      [null, S, ST],
      [S, null, ST],
    ],
  },
  {
    id: 'pumpkin_seeds',
    label: 'Benih Labu',
    outputId: ItemType.PUMPKIN_SEEDS,
    outputCount: 4,
    shapeless: [BlockType.PUMPKIN],
  },
  {
    id: 'melon_seeds',
    label: 'Benih Semangka',
    outputId: ItemType.MELON_SEEDS,
    outputCount: 1,
    shapeless: [ItemType.MELON_SLICE],
  },
  {
    id: 'iron_helmet',
    label: 'Helm Besi',
    outputId: ItemType.IRON_HELMET,
    outputCount: 1,
    pattern: [
      [IR, IR, IR],
      [IR, null, IR],
    ],
  },
  {
    id: 'iron_chestplate',
    label: 'Baju Zirah Besi',
    outputId: ItemType.IRON_CHESTPLATE,
    outputCount: 1,
    pattern: [
      [IR, null, IR],
      [IR, IR, IR],
      [IR, IR, IR],
    ],
  },
  // Wooden Tools
  {
    id: 'wood_pickaxe',
    label: 'Beliung Kayu',
    outputId: ItemType.WOOD_PICKAXE,
    outputCount: 1,
    pattern: [
      [P, P, P],
      [null, S, null],
      [null, S, null],
    ],
  },
  {
    id: 'wood_axe',
    label: 'Kapak Kayu',
    outputId: ItemType.WOOD_AXE,
    outputCount: 1,
    pattern: [
      [P, P],
      [P, S],
      [null, S],
    ],
  },
  {
    id: 'wood_shovel',
    label: 'Sekop Kayu',
    outputId: ItemType.WOOD_SHOVEL,
    outputCount: 1,
    pattern: [[P], [S], [S]],
  },
  {
    id: 'wood_sword',
    label: 'Pedang Kayu',
    outputId: ItemType.WOOD_SWORD,
    outputCount: 1,
    pattern: [[P], [P], [S]],
  },
  // Stone Tools
  {
    id: 'stone_pickaxe',
    label: 'Beliung Batu',
    outputId: ItemType.STONE_PICKAXE,
    outputCount: 1,
    pattern: [
      [C, C, C],
      [null, S, null],
      [null, S, null],
    ],
  },
  {
    id: 'stone_axe',
    label: 'Kapak Batu',
    outputId: ItemType.STONE_AXE,
    outputCount: 1,
    pattern: [
      [C, C],
      [C, S],
      [null, S],
    ],
  },
  {
    id: 'stone_shovel',
    label: 'Sekop Batu',
    outputId: ItemType.STONE_SHOVEL,
    outputCount: 1,
    pattern: [[C], [S], [S]],
  },
  {
    id: 'stone_sword',
    label: 'Pedang Batu',
    outputId: ItemType.STONE_SWORD,
    outputCount: 1,
    pattern: [[C], [C], [S]],
  },
  // Iron Tools
  {
    id: 'iron_pickaxe',
    label: 'Beliung Besi',
    outputId: ItemType.IRON_PICKAXE,
    outputCount: 1,
    pattern: [
      [IR, IR, IR],
      [null, S, null],
      [null, S, null],
    ],
  },
  {
    id: 'iron_axe',
    label: 'Kapak Besi',
    outputId: ItemType.IRON_AXE,
    outputCount: 1,
    pattern: [
      [IR, IR],
      [IR, S],
      [null, S],
    ],
  },
  {
    id: 'iron_shovel',
    label: 'Sekop Besi',
    outputId: ItemType.IRON_SHOVEL,
    outputCount: 1,
    pattern: [[IR], [S], [S]],
  },
  {
    id: 'iron_sword',
    label: 'Pedang Besi',
    outputId: ItemType.IRON_SWORD,
    outputCount: 1,
    pattern: [[IR], [IR], [S]],
  },
  // Gold Tools
  {
    id: 'gold_pickaxe',
    label: 'Beliung Emas',
    outputId: ItemType.GOLD_PICKAXE,
    outputCount: 1,
    pattern: [
      [GD, GD, GD],
      [null, S, null],
      [null, S, null],
    ],
  },
  {
    id: 'gold_axe',
    label: 'Kapak Emas',
    outputId: ItemType.GOLD_AXE,
    outputCount: 1,
    pattern: [
      [GD, GD],
      [GD, S],
      [null, S],
    ],
  },
  {
    id: 'gold_shovel',
    label: 'Sekop Emas',
    outputId: ItemType.GOLD_SHOVEL,
    outputCount: 1,
    pattern: [[GD], [S], [S]],
  },
  {
    id: 'gold_sword',
    label: 'Pedang Emas',
    outputId: ItemType.GOLD_SWORD,
    outputCount: 1,
    pattern: [[GD], [GD], [S]],
  },
  // Diamond Tools
  {
    id: 'diamond_pickaxe',
    label: 'Beliung Berlian',
    outputId: ItemType.DIAMOND_PICKAXE,
    outputCount: 1,
    pattern: [
      [DM, DM, DM],
      [null, S, null],
      [null, S, null],
    ],
  },
  {
    id: 'diamond_axe',
    label: 'Kapak Berlian',
    outputId: ItemType.DIAMOND_AXE,
    outputCount: 1,
    pattern: [
      [DM, DM],
      [DM, S],
      [null, S],
    ],
  },
  {
    id: 'diamond_shovel',
    label: 'Sekop Berlian',
    outputId: ItemType.DIAMOND_SHOVEL,
    outputCount: 1,
    pattern: [[DM], [S], [S]],
  },
  {
    id: 'diamond_sword',
    label: 'Pedang Berlian',
    outputId: ItemType.DIAMOND_SWORD,
    outputCount: 1,
    pattern: [[DM], [DM], [S]],
  },
  // Mob interaction tools
  {
    id: 'bucket',
    label: 'Ember',
    outputId: ItemType.BUCKET,
    outputCount: 1,
    pattern: [
      [IR, null, IR],
      [null, IR, null],
    ],
  },
  {
    id: 'shears',
    label: 'Gunting Wol',
    outputId: ItemType.SHEARS,
    outputCount: 1,
    pattern: [
      [null, IR],
      [IR, null],
    ],
  },
];

function extractNormalizedGrid(
  grid: (InventorySlot | null)[],
  size: 2 | 3,
): { rows: (number | null)[][]; nonEmptyCount: number; flatIds: number[] } {
  let minR: number = size;
  let maxR = -1;
  let minC: number = size;
  let maxC = -1;
  const flatIds: number[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const slot = grid[r * size + c];
      if (slot && slot.count > 0) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
        flatIds.push(slot.blockId);
      }
    }
  }

  if (maxR < minR || maxC < minC) {
    return { rows: [], nonEmptyCount: 0, flatIds: [] };
  }

  const rows: (number | null)[][] = [];
  for (let r = minR; r <= maxR; r++) {
    const row: (number | null)[] = [];
    for (let c = minC; c <= maxC; c++) {
      const slot = grid[r * size + c];
      row.push(slot && slot.count > 0 ? slot.blockId : null);
    }
    rows.push(row);
  }
  return { rows, nonEmptyCount: flatIds.length, flatIds };
}

function matchPattern(rows: (number | null)[][], pattern: (number | null)[][], mirror = false): boolean {
  if (rows.length !== pattern.length) return false;
  const pCols = pattern[0].length;
  if (rows[0].length !== pCols) return false;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < pCols; c++) {
      const pc = mirror ? pCols - 1 - c : c;
      if ((rows[r][c] ?? null) !== (pattern[r][pc] ?? null)) return false;
    }
  }
  return true;
}

export function matchCraftingRecipe(
  grid: (InventorySlot | null)[],
  size: 2 | 3,
): CraftingRecipe | null {
  const { rows, nonEmptyCount, flatIds } = extractNormalizedGrid(grid, size);
  if (nonEmptyCount === 0) return null;

  for (const recipe of CRAFTING_RECIPES) {
    if (recipe.shapeless) {
      if (recipe.shapeless.length !== nonEmptyCount) continue;
      const a = [...flatIds].sort((x, y) => x - y);
      const b = [...recipe.shapeless].sort((x, y) => x - y);
      if (a.every((v, idx) => v === b[idx])) return recipe;
    } else if (recipe.pattern) {
      if (
        matchPattern(rows, recipe.pattern, false) ||
        matchPattern(rows, recipe.pattern, true)
      ) {
        return recipe;
      }
    }
  }
  return null;
}

export function getCraftingOutputSlot(
  grid: (InventorySlot | null)[],
  size: 2 | 3,
): InventorySlot | null {
  const recipe = matchCraftingRecipe(grid, size);
  if (!recipe) return null;
  return createItemSlot(recipe.outputId, recipe.outputCount);
}

// Consumes exactly 1 item per occupied crafting grid cell (never duplicates or mutates input)
export function consumeCraftingGrid(grid: (InventorySlot | null)[]): (InventorySlot | null)[] {
  return grid.map((slot) => {
    if (!slot) return null;
    if (slot.count <= 1) return null;
    return { ...slot, count: slot.count - 1 };
  });
}

export function canFitRecipeInGrid(recipe: CraftingRecipe, size: 2 | 3): boolean {
  if (recipe.shapeless) return recipe.shapeless.length <= size * size;
  if (!recipe.pattern) return false;
  return recipe.pattern.length <= size && recipe.pattern[0].length <= size;
}

export function getRecipeIngredients(recipe: CraftingRecipe): Map<number, number> {
  const counts = new Map<number, number>();
  if (recipe.shapeless) {
    for (const id of recipe.shapeless) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  } else if (recipe.pattern) {
    for (const row of recipe.pattern) {
      for (const id of row) {
        if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
  }
  return counts;
}

export function canPlayerCraftRecipe(
  recipe: CraftingRecipe,
  inventory: (InventorySlot | null)[],
  gridSize: 2 | 3,
): boolean {
  if (!canFitRecipeInGrid(recipe, gridSize)) return false;
  const need = getRecipeIngredients(recipe);
  for (const [id, count] of need.entries()) {
    let have = 0;
    for (const s of inventory) {
      if (s && s.blockId === id) have += s.count;
    }
    if (have < count) return false;
  }
  return true;
}

// Places 1 set of ingredients from player inventory directly into crafting grid (returning updated inv & grid)
export function autoFillRecipeToGrid(
  recipe: CraftingRecipe,
  inventory: (InventorySlot | null)[],
  currentGrid: (InventorySlot | null)[],
  gridSize: 2 | 3,
): { inventory: (InventorySlot | null)[]; grid: (InventorySlot | null)[] } | null {
  if (!canFitRecipeInGrid(recipe, gridSize)) return null;

  // Return any current grid items back to inventory first
  const nextInv = inventory.map((s) => (s ? { ...s } : null));
  for (const cell of currentGrid) {
    if (!cell) continue;
    let rem = cell.count;
    for (let i = 0; i < nextInv.length && rem > 0; i++) {
      const target = nextInv[i];
      if (target && target.blockId === cell.blockId && !cell.durability && target.count < 64) {
        const move = Math.min(64 - target.count, rem);
        target.count += move;
        rem -= move;
      }
    }
    for (let i = 0; i < nextInv.length && rem > 0; i++) {
      if (!nextInv[i]) {
        nextInv[i] = { ...cell, count: rem };
        rem = 0;
      }
    }
    if (rem > 0) return null; // Not enough space to clear grid safely
  }

  // Verify required materials exist in nextInv
  const need = getRecipeIngredients(recipe);
  for (const [id, count] of need.entries()) {
    let have = 0;
    for (const s of nextInv) {
      if (s && s.blockId === id) have += s.count;
    }
    if (have < count) return null;
  }

  const nextGrid: (InventorySlot | null)[] = Array.from({ length: gridSize * gridSize }, () => null);
  const takeOne = (itemId: number): InventorySlot | null => {
    for (let i = 0; i < nextInv.length; i++) {
      const s = nextInv[i];
      if (s && s.blockId === itemId && s.count > 0) {
        s.count -= 1;
        if (s.count <= 0) nextInv[i] = null;
        return { blockId: itemId, count: 1 };
      }
    }
    return null;
  };

  if (recipe.shapeless) {
    for (let i = 0; i < recipe.shapeless.length; i++) {
      nextGrid[i] = takeOne(recipe.shapeless[i]);
    }
  } else if (recipe.pattern) {
    for (let r = 0; r < recipe.pattern.length; r++) {
      for (let c = 0; c < recipe.pattern[r].length; c++) {
        const id = recipe.pattern[r][c];
        if (id) nextGrid[r * gridSize + c] = takeOne(id);
      }
    }
  }

  return { inventory: nextInv, grid: nextGrid };
}

export type RecipeCategory = 'all' | 'tools' | 'building' | 'station' | 'food' | 'misc';

export function getRecipeCategory(recipe: CraftingRecipe): Exclude<RecipeCategory, 'all'> {
  const id = recipe.id;
  if (
    id.includes('pickaxe') ||
    id.includes('axe') ||
    id.includes('shovel') ||
    id.includes('sword') ||
    id.includes('hoe') ||
    id === 'bow' ||
    id === 'arrow' ||
    id === 'shears' ||
    id === 'bucket' ||
    id === 'fishing_rod' ||
    id.includes('helmet') ||
    id.includes('chestplate')
  ) {
    return 'tools';
  }
  if (id === 'crafting_table' || id === 'furnace' || id === 'chest' || id === 'torch') {
    return 'station';
  }
  if (
    id.startsWith('planks_') ||
    id === 'ladder' ||
    id === 'door' ||
    id === 'fence' ||
    id === 'trapdoor' ||
    id === 'bookshelf' ||
    id === 'hay_bale'
  ) {
    return 'building';
  }
  if (id === 'bread' || id.includes('seeds')) {
    return 'food';
  }
  return 'misc';
}

export function filterCraftingRecipes(
  recipes: CraftingRecipe[],
  category: RecipeCategory,
  searchQuery: string,
): CraftingRecipe[] {
  const q = searchQuery.trim().toLowerCase();
  return recipes.filter((r) => {
    if (category !== 'all' && getRecipeCategory(r) !== category) return false;
    if (q.length > 0 && !r.label.toLowerCase().includes(q) && !r.id.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
}

export function splitStackCounts(totalCount: number): { keep: number; split: number } {
  if (totalCount <= 1) return { keep: totalCount, split: 0 };
  const split = Math.ceil(totalCount / 2);
  return { keep: totalCount - split, split };
}

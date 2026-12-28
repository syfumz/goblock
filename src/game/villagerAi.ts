import { MAX_STACK_SIZE } from './blocks';
import { getItemDef } from './items';
import {
  BlockType,
  DailyPhase,
  InventorySlot,
  ItemType,
  VillagerProfession,
  VillagerState,
  VillageTrade,
} from './types';

export const MAX_VILLAGERS = 20;
export const MAX_GOLEMS = 4;

export interface ProfessionMeta {
  id: VillagerProfession;
  label: string;
  robeColor: number;
  accentColor: number;
  hatColor: number;
  names: string[];
}

export const VILLAGER_PROFESSIONS: Record<VillagerProfession, ProfessionMeta> = {
  farmer: {
    id: 'farmer',
    label: 'Petani',
    robeColor: 0x6f4e37,
    accentColor: 0xd9b36c,
    hatColor: 0xcab055,
    names: ['Budi', 'Sari', 'Raka'],
  },
  librarian: {
    id: 'librarian',
    label: 'Pustakawan',
    robeColor: 0xd6d3cb,
    accentColor: 0x991b1b,
    hatColor: 0x7f1d1d,
    names: ['Dewi', 'Arif', 'Nadia'],
  },
  blacksmith: {
    id: 'blacksmith',
    label: 'Pandai Besi',
    robeColor: 0x3b3d42,
    accentColor: 0x1e2024,
    hatColor: 0x52525b,
    names: ['Bima', 'Tono', 'Hadi'],
  },
  butcher: {
    id: 'butcher',
    label: 'Penjagal',
    robeColor: 0x7c5338,
    accentColor: 0xf1f5f9,
    hatColor: 0xdc2626,
    names: ['Agus', 'Wati', 'Joko'],
  },
  fisherman: {
    id: 'fisherman',
    label: 'Nelayan',
    robeColor: 0x566a58,
    accentColor: 0x38bdf8,
    hatColor: 0xa16207,
    names: ['Darma', 'Rini', 'Bagus'],
  },
  cleric: {
    id: 'cleric',
    label: 'Pendeta',
    robeColor: 0x6d28d9,
    accentColor: 0xf59e0b,
    hatColor: 0x5b21b6,
    names: ['Lestari', 'Yoga', 'Ratna'],
  },
  toolsmith: {
    id: 'toolsmith',
    label: 'Pembuat Alat',
    robeColor: 0x4b5563,
    accentColor: 0x94a3b8,
    hatColor: 0x334155,
    names: ['Eko', 'Dian', 'Slamet'],
  },
  weaponsmith: {
    id: 'weaponsmith',
    label: 'Pembuat Senjata',
    robeColor: 0x27272a,
    accentColor: 0x64748b,
    hatColor: 0x0f172a,
    names: ['Gatot', 'Surya', 'Rama'],
  },
  armorer: {
    id: 'armorer',
    label: 'Pembuat Zirah',
    robeColor: 0x3f3f46,
    accentColor: 0xcbd5e1,
    hatColor: 0x475569,
    names: ['Pandu', 'Wawan', 'Fajar'],
  },
};

export const ALL_PROFESSIONS: VillagerProfession[] = Object.keys(
  VILLAGER_PROFESSIONS,
) as VillagerProfession[];

export function getDailyPhase(timeOfDay: number): DailyPhase {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t >= 0.96 || t < 0.14) return 'morning';
  if (t < 0.44) return 'day';
  if (t < 0.56) return 'evening';
  return 'night';
}

export function getDailyPhaseLabel(phase: DailyPhase): string {
  switch (phase) {
    case 'morning':
      return 'Pagi';
    case 'day':
      return 'Siang';
    case 'evening':
      return 'Sore';
    case 'night':
      return 'Malam';
  }
}

export function generateTradesForProfession(
  profession: VillagerProfession,
  rng = Math.random,
): VillageTrade[] {
  const mk = (
    idx: number,
    costId: number,
    costCount: number,
    resultId: number,
    resultCount: number,
    maxStock = 8,
  ): VillageTrade => ({
    id: `${profession}_${idx}`,
    costId,
    costCount,
    resultId,
    resultCount,
    stock: maxStock,
    maxStock,
  });

  switch (profession) {
    case 'farmer':
      return [
        mk(1, ItemType.WHEAT, 8, ItemType.EMERALD, 1, 10),
        mk(2, ItemType.CARROT, 10, ItemType.EMERALD, 1, 10),
        mk(3, ItemType.POTATO, 10, ItemType.EMERALD, 1, 10),
        mk(4, ItemType.EMERALD, 1, ItemType.BREAD, 4, 12),
        mk(5, ItemType.EMERALD, 2, BlockType.PUMPKIN, 2, 6),
      ];
    case 'librarian':
      return [
        mk(1, ItemType.PAPER, 12, ItemType.EMERALD, 1, 10),
        mk(2, ItemType.EMERALD, 4, BlockType.BOOKSHELF, 1, 6),
        mk(3, ItemType.EMERALD, 3, ItemType.BOOK, 2, 8),
        mk(4, ItemType.EMERALD, 8 + Math.floor(rng() * 3), ItemType.ENCHANTED_BOOK, 1, 3),
      ];
    case 'blacksmith':
      return [
        mk(1, ItemType.COAL, 10, ItemType.EMERALD, 1, 10),
        mk(2, ItemType.IRON_INGOT, 4, ItemType.EMERALD, 2, 8),
        mk(3, ItemType.EMERALD, 5, ItemType.IRON_PICKAXE, 1, 4),
        mk(4, ItemType.EMERALD, 6, ItemType.IRON_SWORD, 1, 4),
      ];
    case 'butcher':
      return [
        mk(1, ItemType.RAW_BEEF, 5, ItemType.EMERALD, 1, 8),
        mk(2, ItemType.RAW_PORKCHOP, 5, ItemType.EMERALD, 1, 8),
        mk(3, ItemType.EMERALD, 2, ItemType.COOKED_BEEF, 4, 10),
        mk(4, ItemType.EMERALD, 2, ItemType.COOKED_PORKCHOP, 4, 10),
      ];
    case 'fisherman':
      return [
        mk(1, ItemType.STRING, 8, ItemType.EMERALD, 1, 8),
        mk(2, ItemType.EMERALD, 2, ItemType.FISH, 5, 10),
        mk(3, ItemType.EMERALD, 4, ItemType.FISHING_ROD, 1, 4),
      ];
    case 'cleric':
      return [
        mk(1, ItemType.ROTTEN_FLESH, 12, ItemType.EMERALD, 1, 10),
        mk(2, ItemType.EMERALD, 2, ItemType.REDSTONE, 6, 8),
        mk(3, ItemType.EMERALD, 2, ItemType.LAPIS_LAZULI, 4, 8),
        mk(4, ItemType.EMERALD, 4, BlockType.GLOWSTONE, 2, 6),
      ];
    case 'toolsmith':
      return [
        mk(1, ItemType.COAL, 10, ItemType.EMERALD, 1, 8),
        mk(2, ItemType.EMERALD, 3, ItemType.IRON_SHOVEL, 1, 4),
        mk(3, ItemType.EMERALD, 4, ItemType.IRON_AXE, 1, 4),
        mk(4, ItemType.EMERALD, 3, ItemType.IRON_HOE, 1, 4),
      ];
    case 'weaponsmith':
      return [
        mk(1, ItemType.IRON_INGOT, 4, ItemType.EMERALD, 1, 8),
        mk(2, ItemType.EMERALD, 6, ItemType.IRON_SWORD, 1, 4),
        mk(3, ItemType.EMERALD, 12, ItemType.DIAMOND_SWORD, 1, 2),
        mk(4, ItemType.EMERALD, 2, ItemType.ARROW, 12, 8),
      ];
    case 'armorer':
      return [
        mk(1, ItemType.IRON_INGOT, 5, ItemType.EMERALD, 2, 8),
        mk(2, ItemType.EMERALD, 5, ItemType.IRON_HELMET, 1, 4),
        mk(3, ItemType.EMERALD, 8, ItemType.IRON_CHESTPLATE, 1, 3),
        mk(4, ItemType.EMERALD, 14, ItemType.DIAMOND_HELMET, 1, 2),
      ];
  }
}

export function restockTrades(trades: VillageTrade[]): VillageTrade[] {
  return trades.map((t) => ({ ...t, stock: t.maxStock }));
}

export function countItemInInventory(
  inventory: (InventorySlot | null)[],
  itemId: number,
): number {
  let total = 0;
  for (const s of inventory) {
    if (s && s.blockId === itemId) total += s.count;
  }
  return total;
}

export function executeTrade(
  inventory: (InventorySlot | null)[],
  trade: VillageTrade,
): {
  ok: boolean;
  inventory: (InventorySlot | null)[];
  trade: VillageTrade;
  reason?: string;
} {
  if (trade.stock <= 0) {
    return { ok: false, inventory, trade, reason: 'Stok habis sampai besok pagi' };
  }
  const available = countItemInInventory(inventory, trade.costId);
  if (available < trade.costCount) {
    return { ok: false, inventory, trade, reason: 'Material tidak cukup' };
  }

  // Deep-clone inventory so failed insertion never mutates or duplicates items
  const nextInv: (InventorySlot | null)[] = inventory.map((s) => (s ? { ...s } : null));

  // 1) Deduct cost across slots atomically
  let remainingCost = trade.costCount;
  for (let i = 0; i < nextInv.length && remainingCost > 0; i++) {
    const slot = nextInv[i];
    if (!slot || slot.blockId !== trade.costId) continue;
    const take = Math.min(slot.count, remainingCost);
    slot.count -= take;
    remainingCost -= take;
    if (slot.count <= 0) nextInv[i] = null;
  }
  if (remainingCost > 0) {
    return { ok: false, inventory, trade, reason: 'Material tidak cukup' };
  }

  // 2) Insert result honoring durability / stack limits
  const maxDur = getItemDef(trade.resultId).maxDurability;
  const stackLimit = maxDur ? 1 : MAX_STACK_SIZE;
  let remainingAdd = trade.resultCount;

  if (!maxDur) {
    for (let i = 0; i < nextInv.length && remainingAdd > 0; i++) {
      const slot = nextInv[i];
      if (!slot || slot.blockId !== trade.resultId || slot.count >= stackLimit) continue;
      const space = stackLimit - slot.count;
      const put = Math.min(space, remainingAdd);
      slot.count += put;
      remainingAdd -= put;
    }
  }
  for (let i = 0; i < nextInv.length && remainingAdd > 0; i++) {
    if (nextInv[i] !== null) continue;
    const put = Math.min(stackLimit, remainingAdd);
    nextInv[i] = {
      blockId: trade.resultId,
      count: put,
      ...(maxDur ? { durability: maxDur } : {}),
    };
    remainingAdd -= put;
  }

  if (remainingAdd > 0) {
    return { ok: false, inventory, trade, reason: 'Inventori penuh' };
  }

  return {
    ok: true,
    inventory: nextInv,
    trade: { ...trade, stock: trade.stock - 1 },
  };
}

export interface VillagerAiInput {
  pos: { x: number; y: number; z: number };
  homePos: { x: number; y: number; z: number };
  workPos: { x: number; y: number; z: number };
  bellPos: { x: number; y: number; z: number };
  dailyPhase: DailyPhase;
  isBaby: boolean;
  nearestHostile: { x: number; z: number; dist: number } | null;
  isTrading: boolean;
  rng?: () => number;
}

export interface VillagerAiDecision {
  state: VillagerState;
  targetX: number;
  targetZ: number;
  speed: number;
}

export function decideVillagerAi(input: VillagerAiInput): VillagerAiDecision {
  if (input.isTrading) {
    return { state: 'trading', targetX: input.pos.x, targetZ: input.pos.z, speed: 0 };
  }

  // Highest priority: flee nearby monsters to home
  if (input.nearestHostile && input.nearestHostile.dist < 9.5) {
    const dx = input.pos.x - input.nearestHostile.x;
    const dz = input.pos.z - input.nearestHostile.z;
    const len = Math.hypot(dx, dz) || 1;
    const fleeX = input.pos.x + (dx / len) * 6;
    const fleeZ = input.pos.z + (dz / len) * 6;
    const homeDist = Math.hypot(input.homePos.x - input.pos.x, input.homePos.z - input.pos.z);
    if (homeDist > 2.5) {
      return {
        state: 'fleeing',
        targetX: input.homePos.x * 0.65 + fleeX * 0.35,
        targetZ: input.homePos.z * 0.65 + fleeZ * 0.35,
        speed: input.isBaby ? 3.8 : 4.2,
      };
    }
    return { state: 'fleeing', targetX: fleeX, targetZ: fleeZ, speed: 4.0 };
  }

  if (input.dailyPhase === 'night') {
    const distHome = Math.hypot(input.homePos.x - input.pos.x, input.homePos.z - input.pos.z);
    if (distHome < 1.8) {
      return { state: 'sleeping', targetX: input.homePos.x, targetZ: input.homePos.z, speed: 0 };
    }
    return {
      state: 'going_home',
      targetX: input.homePos.x,
      targetZ: input.homePos.z,
      speed: 2.3,
    };
  }

  if (input.dailyPhase === 'evening') {
    const distBell = Math.hypot(input.bellPos.x - input.pos.x, input.bellPos.z - input.pos.z);
    if (distBell > 5.5) {
      return {
        state: 'going_home',
        targetX: input.homePos.x,
        targetZ: input.homePos.z,
        speed: 1.9,
      };
    }
    return {
      state: 'socializing',
      targetX: input.bellPos.x,
      targetZ: input.bellPos.z,
      speed: 1.35,
    };
  }

  // Morning & Day
  if (input.isBaby) {
    return {
      state: 'wandering',
      targetX: input.bellPos.x,
      targetZ: input.bellPos.z,
      speed: 1.8,
    };
  }

  if (input.dailyPhase === 'morning') {
    return {
      state: 'working',
      targetX: input.workPos.x,
      targetZ: input.workPos.z,
      speed: 1.85,
    };
  }

  // Day: alternate work & socializing near village bell
  const r = (input.rng ?? Math.random)();
  if (r < 0.72) {
    return {
      state: 'working',
      targetX: input.workPos.x,
      targetZ: input.workPos.z,
      speed: 1.65,
    };
  }
  return {
    state: 'socializing',
    targetX: input.bellPos.x,
    targetZ: input.bellPos.z,
    speed: 1.4,
  };
}

export interface FarmerAction {
  kind: 'harvest' | 'plant';
  x: number;
  y: number;
  z: number;
}

export function chooseFarmerAction(
  villagerPos: { x: number; z: number },
  farmPlots: { x: number; y: number; z: number }[],
  getBlock: (x: number, y: number, z: number) => number,
  isMatureAt: (x: number, y: number, z: number) => boolean,
): FarmerAction | null {
  let best: FarmerAction | null = null;
  let bestDist = 18;
  for (const p of farmPlots) {
    const dist = Math.hypot(p.x + 0.5 - villagerPos.x, p.z + 0.5 - villagerPos.z);
    if (dist > bestDist) continue;
    const b = getBlock(p.x, p.y, p.z);
    const ground = getBlock(p.x, p.y - 1, p.z);
    if (
      (b === BlockType.WHEAT_CROP ||
        b === BlockType.CARROT_CROP ||
        b === BlockType.POTATO_CROP ||
        b === BlockType.BEETROOT_CROP) &&
      isMatureAt(p.x, p.y, p.z)
    ) {
      bestDist = dist;
      best = { kind: 'harvest', x: p.x, y: p.y, z: p.z };
    } else if (
      b === BlockType.AIR &&
      (ground === BlockType.FARMLAND || ground === BlockType.FARMLAND_MOIST)
    ) {
      bestDist = dist;
      best = { kind: 'plant', x: p.x, y: p.y, z: p.z };
    }
  }
  return best;
}

export function canVillagersBreed(
  v1: { isBaby: boolean; foodCount: number; state: VillagerState; x: number; z: number },
  v2: { isBaby: boolean; foodCount: number; state: VillagerState; x: number; z: number },
  totalVillagerCount: number,
): boolean {
  if (totalVillagerCount >= MAX_VILLAGERS) return false;
  if (v1.isBaby || v2.isBaby) return false;
  if (v1.state === 'fleeing' || v1.state === 'sleeping') return false;
  if (v2.state === 'fleeing' || v2.state === 'sleeping') return false;
  if (v1.foodCount < 3 || v2.foodCount < 3) return false;
  return Math.hypot(v1.x - v2.x, v1.z - v2.z) < 4.5;
}

export interface IronGolemAiInput {
  pos: { x: number; z: number };
  homeCenter: { x: number; z: number };
  nearestHostile: { id: number; x: number; z: number; dist: number } | null;
}

export interface IronGolemAiDecision {
  mode: 'attack' | 'chase' | 'patrol';
  targetId?: number;
  targetX: number;
  targetZ: number;
  speed: number;
}

export function decideIronGolemAi(input: IronGolemAiInput): IronGolemAiDecision {
  if (input.nearestHostile && input.nearestHostile.dist <= 2.4) {
    return {
      mode: 'attack',
      targetId: input.nearestHostile.id,
      targetX: input.nearestHostile.x,
      targetZ: input.nearestHostile.z,
      speed: 0,
    };
  }
  if (input.nearestHostile && input.nearestHostile.dist <= 16) {
    return {
      mode: 'chase',
      targetId: input.nearestHostile.id,
      targetX: input.nearestHostile.x,
      targetZ: input.nearestHostile.z,
      speed: 2.9,
    };
  }
  return {
    mode: 'patrol',
    targetX: input.homeCenter.x,
    targetZ: input.homeCenter.z,
    speed: 1.25,
  };
}

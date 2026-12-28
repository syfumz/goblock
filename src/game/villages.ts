import { createCropState } from './farming';
import { hash2D } from './noise';
import {
  BiomeType,
  BlockType,
  BuildingKind,
  CropState,
  InventorySlot,
  ItemType,
  VillageBiome,
  VillageBuilding,
  VillageInfo,
} from './types';
import { editKey, SEA_LEVEL, WORLD_HEIGHT, WorldData } from './worldData';

export interface BiomePalette {
  ground: BlockType;
  subGround: BlockType;
  path: BlockType;
  foundation: BlockType;
  wall: BlockType;
  pillar: BlockType;
  roof: BlockType;
  floor: BlockType;
  fence: BlockType;
  accent: BlockType;
}

export const VILLAGE_PALETTES: Record<VillageBiome, BiomePalette> = {
  plains: {
    ground: BlockType.GRASS,
    subGround: BlockType.DIRT,
    path: BlockType.PATH_BLOCK,
    foundation: BlockType.COBBLESTONE,
    wall: BlockType.PLANKS,
    pillar: BlockType.OAK_WOOD,
    roof: BlockType.COBBLESTONE,
    floor: BlockType.PLANKS,
    fence: BlockType.FENCE,
    accent: BlockType.HAY_BALE,
  },
  savanna: {
    ground: BlockType.GRASS,
    subGround: BlockType.DIRT,
    path: BlockType.PATH_BLOCK,
    foundation: BlockType.TERRACOTTA,
    wall: BlockType.TERRACOTTA,
    pillar: BlockType.OAK_WOOD,
    roof: BlockType.PLANKS,
    floor: BlockType.PLANKS,
    fence: BlockType.FENCE,
    accent: BlockType.HAY_BALE,
  },
  desert: {
    ground: BlockType.SAND,
    subGround: BlockType.SAND,
    path: BlockType.SANDSTONE,
    foundation: BlockType.SANDSTONE,
    wall: BlockType.SANDSTONE,
    pillar: BlockType.TERRACOTTA,
    roof: BlockType.SANDSTONE,
    floor: BlockType.SANDSTONE,
    fence: BlockType.FENCE,
    accent: BlockType.TERRACOTTA,
  },
  taiga: {
    ground: BlockType.GRASS,
    subGround: BlockType.DIRT,
    path: BlockType.GRAVEL,
    foundation: BlockType.COBBLESTONE,
    wall: BlockType.SPRUCE_WOOD,
    pillar: BlockType.SPRUCE_WOOD,
    roof: BlockType.COBBLESTONE,
    floor: BlockType.PLANKS,
    fence: BlockType.FENCE,
    accent: BlockType.PUMPKIN,
  },
  snow: {
    ground: BlockType.SNOW,
    subGround: BlockType.DIRT,
    path: BlockType.COBBLESTONE,
    foundation: BlockType.COBBLESTONE,
    wall: BlockType.SPRUCE_WOOD,
    pillar: BlockType.SPRUCE_WOOD,
    roof: BlockType.SNOW,
    floor: BlockType.PLANKS,
    fence: BlockType.FENCE,
    accent: BlockType.ICE,
  },
};

export const ALL_BUILDING_KINDS: BuildingKind[] = [
  'small_house',
  'medium_house',
  'large_house',
  'blacksmith',
  'library',
  'farm_house',
  'butcher_house',
  'church',
  'well',
  'storage',
];

const VILLAGE_NAMES: Record<VillageBiome, string[]> = {
  plains: ['Desa Hijau', 'Desa Padang', 'Desa Mentari'],
  savanna: ['Desa Savana', 'Desa Senja', 'Desa Akasia'],
  desert: ['Desa Oasis', 'Desa Pasir', 'Desa Fajar'],
  taiga: ['Desa Cemara', 'Desa Hutan', 'Desa Utara'],
  snow: ['Desa Salju', 'Desa Beku', 'Desa Puncak'],
};

export function pickVillageBiome(biome: BiomeType): VillageBiome {
  switch (biome) {
    case 'desert':
      return 'desert';
    case 'snow':
      return 'snow';
    case 'savanna':
      return 'savanna';
    case 'taiga':
      return 'taiga';
    default:
      return 'plains';
  }
}

export function isSuitableVillageSite(world: WorldData, cx: number, cz: number): boolean {
  const sampleOffsets: [number, number][] = [
    [0, 0],
    [-12, 0],
    [12, 0],
    [0, -12],
    [0, 12],
    [-9, -9],
    [9, 9],
  ];
  let minH = 999;
  let maxH = -999;
  for (const [dx, dz] of sampleOffsets) {
    const col = world.getColumnInfo(cx + dx, cz + dz);
    if (col.biome === 'ocean' || col.biome === 'mountains' || col.biome === 'beach') {
      return false;
    }
    if (col.height <= SEA_LEVEL + 1 || col.height >= 28 || col.riverMask > 0.35) {
      return false;
    }
    if (col.height < minH) minH = col.height;
    if (col.height > maxH) maxH = col.height;
  }
  return maxH - minH <= 6;
}

export interface GeneratedVillageResult {
  info: VillageInfo;
  initialCrops: [string, CropState][];
  chestLoot: [string, (InventorySlot | null)[]][];
}

function buildChestLoot(kind: BuildingKind, seed: number): (InventorySlot | null)[] {
  const slots: (InventorySlot | null)[] = new Array(27).fill(null);
  const r = (k: number) => hash2D(seed + k, seed * 3 + k, seed + 71);
  if (kind === 'blacksmith') {
    slots[0] = { blockId: ItemType.IRON_INGOT, count: 3 + Math.floor(r(1) * 4) };
    slots[1] = { blockId: ItemType.EMERALD, count: 2 + Math.floor(r(2) * 4) };
    slots[2] = { blockId: ItemType.IRON_PICKAXE, count: 1, durability: 250 };
    slots[3] = { blockId: ItemType.BREAD, count: 4 + Math.floor(r(3) * 4) };
    slots[4] = { blockId: ItemType.COAL, count: 6 + Math.floor(r(4) * 6) };
    slots[5] = { blockId: ItemType.GOLD_INGOT, count: 1 + Math.floor(r(5) * 3) };
  } else if (kind === 'library') {
    slots[0] = { blockId: ItemType.BOOK, count: 3 + Math.floor(r(1) * 4) };
    slots[1] = { blockId: ItemType.PAPER, count: 6 + Math.floor(r(2) * 6) };
    slots[2] = { blockId: ItemType.EMERALD, count: 3 + Math.floor(r(3) * 3) };
    slots[3] = { blockId: ItemType.ENCHANTED_BOOK, count: 1 };
    slots[4] = { blockId: BlockType.TORCH, count: 6 };
  } else if (kind === 'farm_house' || kind === 'storage') {
    slots[0] = { blockId: ItemType.WHEAT, count: 6 + Math.floor(r(1) * 8) };
    slots[1] = { blockId: ItemType.WHEAT_SEEDS, count: 8 + Math.floor(r(2) * 8) };
    slots[2] = { blockId: ItemType.CARROT, count: 4 + Math.floor(r(3) * 6) };
    slots[3] = { blockId: ItemType.POTATO, count: 4 + Math.floor(r(4) * 6) };
    slots[4] = { blockId: ItemType.BEETROOT_SEEDS, count: 4 + Math.floor(r(5) * 4) };
    slots[5] = { blockId: ItemType.BREAD, count: 4 + Math.floor(r(6) * 4) };
    slots[6] = { blockId: ItemType.WOOD_HOE, count: 1, durability: 59 };
    slots[7] = { blockId: ItemType.EMERALD, count: 2 + Math.floor(r(7) * 3) };
  } else {
    slots[0] = { blockId: ItemType.BREAD, count: 3 + Math.floor(r(1) * 4) };
    slots[1] = { blockId: ItemType.EMERALD, count: 1 + Math.floor(r(2) * 3) };
    slots[2] = { blockId: BlockType.OAK_WOOD, count: 6 + Math.floor(r(3) * 6) };
    slots[3] = { blockId: ItemType.CARROT, count: 3 + Math.floor(r(4) * 4) };
  }
  return slots;
}

function fillBox(
  world: WorldData,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  block: BlockType,
) {
  for (let y = y0; y <= y1; y++) {
    if (y <= 0 || y >= WORLD_HEIGHT - 1) continue;
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        world.setBlock(x, y, z, block);
      }
    }
  }
}

function clearAndLevelPad(
  world: WorldData,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  baseY: number,
  pal: BiomePalette,
) {
  for (let z = z0; z <= z1; z++) {
    for (let x = x0; x <= x1; x++) {
      for (let y = baseY - 3; y < baseY; y++) {
        world.setBlock(x, y, z, pal.subGround);
      }
      world.setBlock(x, baseY, z, pal.foundation);
      for (let y = baseY + 1; y <= baseY + 10; y++) {
        world.setBlock(x, y, z, BlockType.AIR);
      }
    }
  }
}

function buildStructure(
  world: WorldData,
  kind: BuildingKind,
  ox: number,
  baseY: number,
  oz: number,
  pal: BiomePalette,
  doorSide: 'south' | 'north' | 'east' | 'west',
  seed: number,
): {
  building: VillageBuilding;
  chestLoot?: [string, (InventorySlot | null)[]];
} {
  if (kind === 'well') {
    const w = 4;
    const d = 4;
    clearAndLevelPad(world, ox - 1, oz - 1, ox + w, oz + d, baseY, pal);
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) {
        const isEdge = dx === 0 || dx === w - 1 || dz === 0 || dz === d - 1;
        world.setBlock(ox + dx, baseY, oz + dz, pal.foundation);
        if (isEdge) {
          world.setBlock(ox + dx, baseY + 1, oz + dz, pal.foundation);
        } else {
          world.setBlock(ox + dx, baseY - 1, oz + dz, pal.foundation);
          world.setBlock(ox + dx, baseY, oz + dz, BlockType.WATER);
          world.setBlock(ox + dx, baseY + 1, oz + dz, BlockType.AIR);
        }
      }
    }
    // Corner fence posts & canopy roof
    const corners: [number, number][] = [
      [0, 0],
      [w - 1, 0],
      [0, d - 1],
      [w - 1, d - 1],
    ];
    for (const [cx, cz] of corners) {
      world.setBlock(ox + cx, baseY + 2, oz + cz, pal.fence);
      world.setBlock(ox + cx, baseY + 3, oz + cz, pal.fence);
    }
    fillBox(world, ox, baseY + 4, oz, ox + w - 1, baseY + 4, oz + d - 1, pal.roof);
    world.setBlock(ox + 1, baseY + 3, oz, BlockType.TORCH);
    return {
      building: { kind, x: ox, y: baseY, z: oz, w, d },
    };
  }

  let w = 5;
  let d = 5;
  let wallH = 3;
  if (kind === 'medium_house' || kind === 'farm_house' || kind === 'butcher_house' || kind === 'storage') {
    w = 6;
    d = 5;
    wallH = 3;
  } else if (kind === 'large_house' || kind === 'library') {
    w = 7;
    d = 6;
    wallH = 4;
  } else if (kind === 'blacksmith') {
    w = 6;
    d = 5;
    wallH = 3;
  } else if (kind === 'church') {
    w = 6;
    d = 7;
    wallH = 6;
  }

  clearAndLevelPad(world, ox - 1, oz - 1, ox + w, oz + d, baseY, pal);
  fillBox(world, ox, baseY, oz, ox + w - 1, baseY, oz + d - 1, pal.floor);

  const doorX = Math.floor(w / 2);
  const doorZ = Math.floor(d / 2);

  for (let dy = 1; dy <= wallH; dy++) {
    const y = baseY + dy;
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) {
        const isEdge = dx === 0 || dx === w - 1 || dz === 0 || dz === d - 1;
        if (!isEdge) continue;
        const isCorner = (dx === 0 || dx === w - 1) && (dz === 0 || dz === d - 1);
        const isDoor =
          dy <= 2 &&
          ((doorSide === 'south' && dz === d - 1 && dx === doorX) ||
            (doorSide === 'north' && dz === 0 && dx === doorX) ||
            (doorSide === 'east' && dx === w - 1 && dz === doorZ) ||
            (doorSide === 'west' && dx === 0 && dz === doorZ));
        const isWindow =
          dy === 2 &&
          !isCorner &&
          !isDoor &&
          ((dx === 0 || dx === w - 1) && dz === doorZ ||
            (dz === 0 || dz === d - 1) && dx === doorX);
        const isChurchSpire = kind === 'church' && dy >= 5 && (dx === 0 || dx === w - 1 || dz >= 4);

        if (isChurchSpire) continue;

        if (isDoor) {
          world.setBlock(ox + dx, y, oz + dz, dy === 1 ? BlockType.DOOR : BlockType.AIR);
        } else if (isCorner) {
          world.setBlock(ox + dx, y, oz + dz, pal.pillar);
        } else if (isWindow) {
          world.setBlock(ox + dx, y, oz + dz, BlockType.GLASS);
        } else if (kind === 'blacksmith' || kind === 'church') {
          world.setBlock(ox + dx, y, oz + dz, pal.foundation);
        } else {
          world.setBlock(ox + dx, y, oz + dz, pal.wall);
        }
      }
    }
  }

  // Roof
  if (kind === 'church') {
    fillBox(world, ox, baseY + 4, oz, ox + w - 1, baseY + 4, oz + d - 1, pal.foundation);
    fillBox(world, ox + 1, baseY + 5, oz + 1, ox + w - 2, baseY + 7, oz + 3, pal.foundation);
    world.setBlock(ox + 2, baseY + 8, oz + 2, pal.accent);
    world.setBlock(ox + 2, baseY + 6, oz + 1, BlockType.GLOWSTONE);
  } else {
    fillBox(world, ox, baseY + wallH + 1, oz, ox + w - 1, baseY + wallH + 1, oz + d - 1, pal.roof);
    if (w >= 5 && d >= 5) {
      fillBox(
        world,
        ox + 1,
        baseY + wallH + 2,
        oz + 1,
        ox + w - 2,
        baseY + wallH + 2,
        oz + d - 2,
        pal.roof,
      );
    }
  }

  // Interior furniture, workstations, beds, chests, and warm torches
  const bedPos = { x: ox + 1, y: baseY + 1, z: oz + 1 };
  let workstationPos: { x: number; y: number; z: number } | undefined;
  let chestPos: { x: number; y: number; z: number } | undefined;
  let chestLoot: [string, (InventorySlot | null)[]] | undefined;

  world.setBlock(ox + 1, baseY + 2, oz + 1, BlockType.TORCH);
  world.setBlock(ox + w - 2, baseY + 2, oz + 1, BlockType.TORCH);

  if (kind === 'small_house' || kind === 'medium_house' || kind === 'large_house') {
    world.setBlock(bedPos.x, bedPos.y, bedPos.z, BlockType.BED_BLOCK);
    if (kind !== 'small_house') {
      world.setBlock(ox + w - 2, baseY + 1, oz + 1, BlockType.CRAFTING_TABLE);
      workstationPos = { x: ox + w - 2, y: baseY + 1, z: oz + 1 };
    }
    if (kind === 'large_house') {
      world.setBlock(ox + 2, baseY + 1, oz + 1, BlockType.BED_BLOCK);
      chestPos = { x: ox + w - 2, y: baseY + 1, z: oz + 2 };
      world.setBlock(chestPos.x, chestPos.y, chestPos.z, BlockType.CHEST);
      chestLoot = [editKey(chestPos.x, chestPos.y, chestPos.z), buildChestLoot(kind, seed)];
    }
  } else if (kind === 'blacksmith') {
    world.setBlock(ox + 1, baseY + 1, oz + 1, BlockType.FURNACE);
    world.setBlock(ox + 2, baseY + 1, oz + 1, BlockType.FURNACE_LIT);
    workstationPos = { x: ox + 1, y: baseY + 1, z: oz + 1 };
    chestPos = { x: ox + w - 2, y: baseY + 1, z: oz + 1 };
    world.setBlock(chestPos.x, chestPos.y, chestPos.z, BlockType.CHEST);
    chestLoot = [editKey(chestPos.x, chestPos.y, chestPos.z), buildChestLoot(kind, seed)];
    world.setBlock(ox + 1, baseY + 1, oz + 2, BlockType.CRAFTING_TABLE);
  } else if (kind === 'library') {
    for (let dx = 1; dx <= w - 2; dx++) {
      world.setBlock(ox + dx, baseY + 1, oz + 1, BlockType.BOOKSHELF);
      world.setBlock(ox + dx, baseY + 2, oz + 1, BlockType.BOOKSHELF);
    }
    world.setBlock(ox + 1, baseY + 1, oz + 2, BlockType.CRAFTING_TABLE);
    workstationPos = { x: ox + 2, y: baseY + 1, z: oz + 1 };
    chestPos = { x: ox + w - 2, y: baseY + 1, z: oz + 2 };
    world.setBlock(chestPos.x, chestPos.y, chestPos.z, BlockType.CHEST);
    chestLoot = [editKey(chestPos.x, chestPos.y, chestPos.z), buildChestLoot(kind, seed)];
    world.setBlock(ox + 3, baseY + 3, oz + 2, BlockType.GLOWSTONE);
  } else if (kind === 'farm_house') {
    world.setBlock(bedPos.x, bedPos.y, bedPos.z, BlockType.BED_BLOCK);
    world.setBlock(ox + w - 2, baseY + 1, oz + 1, BlockType.HAY_BALE);
    world.setBlock(ox + w - 3, baseY + 1, oz + 1, BlockType.CRAFTING_TABLE);
    workstationPos = { x: ox + w - 2, y: baseY + 1, z: oz + 1 };
    chestPos = { x: ox + 2, y: baseY + 1, z: oz + 1 };
    world.setBlock(chestPos.x, chestPos.y, chestPos.z, BlockType.CHEST);
    chestLoot = [editKey(chestPos.x, chestPos.y, chestPos.z), buildChestLoot(kind, seed)];
  } else if (kind === 'butcher_house') {
    world.setBlock(bedPos.x, bedPos.y, bedPos.z, BlockType.BED_BLOCK);
    world.setBlock(ox + w - 2, baseY + 1, oz + 1, BlockType.FURNACE);
    workstationPos = { x: ox + w - 2, y: baseY + 1, z: oz + 1 };
    world.setBlock(ox + 2, baseY + 1, oz + 1, BlockType.CRAFTING_TABLE);
  } else if (kind === 'church') {
    world.setBlock(ox + 2, baseY + 1, oz + 1, BlockType.GLOWSTONE);
    world.setBlock(ox + 3, baseY + 1, oz + 1, BlockType.GLOWSTONE);
    workstationPos = { x: ox + 2, y: baseY + 1, z: oz + 1 };
    world.setBlock(ox + 1, baseY + 1, oz + 2, BlockType.BOOKSHELF);
    world.setBlock(ox + w - 2, baseY + 1, oz + 2, BlockType.BOOKSHELF);
  } else if (kind === 'storage') {
    world.setBlock(ox + 1, baseY + 1, oz + 1, BlockType.HAY_BALE);
    world.setBlock(ox + 2, baseY + 1, oz + 1, BlockType.HAY_BALE);
    world.setBlock(ox + w - 2, baseY + 1, oz + 1, BlockType.MELON);
    world.setBlock(ox + w - 3, baseY + 1, oz + 1, BlockType.PUMPKIN);
    chestPos = { x: ox + 3, y: baseY + 1, z: oz + 1 };
    world.setBlock(chestPos.x, chestPos.y, chestPos.z, BlockType.CHEST);
    chestLoot = [editKey(chestPos.x, chestPos.y, chestPos.z), buildChestLoot(kind, seed)];
  }

  return {
    building: {
      kind,
      x: ox,
      y: baseY,
      z: oz,
      w,
      d,
      bedPos: kind === 'storage' || kind === 'church' ? undefined : bedPos,
      workstationPos,
      chestPos,
    },
    chestLoot,
  };
}

function buildFarmPlot(
  world: WorldData,
  ox: number,
  baseY: number,
  oz: number,
  cropType: BlockType,
  pal: BiomePalette,
  initialCrops: [string, CropState][],
  farmPlots: { x: number; y: number; z: number }[],
) {
  const w = 5;
  const d = 5;
  for (let dz = -1; dz <= d; dz++) {
    for (let dx = -1; dx <= w; dx++) {
      const wx = ox + dx;
      const wz = oz + dz;
      for (let y = baseY - 2; y < baseY; y++) {
        world.setBlock(wx, y, wz, pal.subGround);
      }
      for (let y = baseY + 1; y <= baseY + 5; y++) {
        world.setBlock(wx, y, wz, BlockType.AIR);
      }
      const isBorder = dx === -1 || dx === w || dz === -1 || dz === d;
      if (isBorder) {
        world.setBlock(wx, baseY, wz, pal.pillar);
      } else if (dx === 2) {
        // Central irrigation trench
        world.setBlock(wx, baseY - 1, wz, pal.subGround);
        world.setBlock(wx, baseY, wz, BlockType.WATER);
      } else {
        world.setBlock(wx, baseY, wz, BlockType.FARMLAND_MOIST);
        const stage = (Math.abs(dx * 3 + dz) % 4);
        world.setBlock(wx, baseY + 1, wz, cropType);
        const key = editKey(wx, baseY + 1, wz);
        initialCrops.push([key, createCropState(cropType, stage, true)]);
        farmPlots.push({ x: wx, y: baseY + 1, z: wz });
      }
    }
  }
  // Corner lamps for warm night illumination
  world.setBlock(ox - 1, baseY + 1, oz - 1, pal.fence);
  world.setBlock(ox - 1, baseY + 2, oz - 1, BlockType.TORCH);
  world.setBlock(ox + w, baseY + 1, oz + d, pal.fence);
  world.setBlock(ox + w, baseY + 2, oz + d, BlockType.TORCH);
}

export function generateVillageAt(
  world: WorldData,
  id: string,
  cx: number,
  cz: number,
  biome: VillageBiome,
): GeneratedVillageResult {
  const pal = VILLAGE_PALETTES[biome];
  const centerCol = world.getColumnInfo(cx, cz);
  const baseY = Math.max(SEA_LEVEL + 2, Math.min(26, centerCol.height));
  const seed = Math.abs(cx * 31 + cz * 17 + world.seed);

  // Gently level the central village square and radial paths
  for (let dz = -16; dz <= 16; dz++) {
    for (let dx = -16; dx <= 16; dx++) {
      const dist = Math.hypot(dx, dz);
      if (dist > 16.5) continue;
      const wx = cx + dx;
      const wz = cz + dz;
      for (let y = baseY - 3; y < baseY; y++) {
        world.setBlock(wx, y, wz, pal.subGround);
      }
      const isMainCross = Math.abs(dx) <= 1 || Math.abs(dz) <= 1 || dist <= 4.2;
      world.setBlock(wx, baseY, wz, isMainCross ? pal.path : pal.ground);
      for (let y = baseY + 1; y <= baseY + 8; y++) {
        world.setBlock(wx, y, wz, BlockType.AIR);
      }
    }
  }

  // Central Well & Bell meeting square
  const wellPos = { x: cx - 1, y: baseY, z: cz - 1 };
  const bellPos = { x: cx + 3, y: baseY + 1, z: cz + 2 };
  const buildings: VillageBuilding[] = [];
  const chestLoot: [string, (InventorySlot | null)[]][] = [];
  const initialCrops: [string, CropState][] = [];
  const farmPlots: { x: number; y: number; z: number }[] = [];

  const wellRes = buildStructure(world, 'well', cx - 2, baseY, cz - 2, pal, 'south', seed + 1);
  buildings.push(wellRes.building);

  // Bell post with glowstone cap in meeting square
  world.setBlock(bellPos.x, baseY, bellPos.z, pal.foundation);
  world.setBlock(bellPos.x, baseY + 1, bellPos.z, BlockType.BELL_BLOCK);
  world.setBlock(bellPos.x, baseY + 2, bellPos.z, pal.fence);
  world.setBlock(bellPos.x, baseY + 3, bellPos.z, BlockType.GLOWSTONE);

  // Street lamp posts along cross paths
  const lampCoords: [number, number][] = [
    [cx - 6, cz - 2],
    [cx + 6, cz - 2],
    [cx - 2, cz - 6],
    [cx - 2, cz + 6],
    [cx + 5, cz + 5],
    [cx - 6, cz + 5],
  ];
  for (const [lx, lz] of lampCoords) {
    world.setBlock(lx, baseY, lz, pal.foundation);
    world.setBlock(lx, baseY + 1, lz, pal.fence);
    world.setBlock(lx, baseY + 2, lz, pal.fence);
    world.setBlock(lx, baseY + 3, lz, BlockType.GLOWSTONE);
  }

  // Build ring of distinct village structures (all 10 building types represented!)
  const layout: {
    kind: BuildingKind;
    dx: number;
    dz: number;
    door: 'south' | 'north' | 'east' | 'west';
  }[] = [
    { kind: 'blacksmith', dx: -11, dz: -10, door: 'south' },
    { kind: 'library', dx: 4, dz: -11, door: 'south' },
    { kind: 'church', dx: -12, dz: 3, door: 'east' },
    { kind: 'farm_house', dx: 4, dz: 4, door: 'north' },
    { kind: 'small_house', dx: -11, dz: -3, door: 'east' },
    { kind: 'butcher_house', dx: 10, dz: -3, door: 'west' },
    { kind: 'storage', dx: -3, dz: -12, door: 'south' },
    { kind: 'medium_house', dx: -3, dz: 9, door: 'north' },
    { kind: 'large_house', dx: -12, dz: 11, door: 'north' },
  ];

  // Filter minor variation by seed while keeping starter village complete
  for (let i = 0; i < layout.length; i++) {
    const item = layout[i];
    const res = buildStructure(
      world,
      item.kind,
      cx + item.dx,
      baseY,
      cz + item.dz,
      pal,
      item.door,
      seed + (i + 2) * 19,
    );
    buildings.push(res.building);
    if (res.chestLoot) chestLoot.push(res.chestLoot);
  }

  // Two irrigated farm plots with multiple crops
  buildFarmPlot(world, cx + 10, baseY, cz + 4, BlockType.WHEAT_CROP, pal, initialCrops, farmPlots);
  buildFarmPlot(world, cx + 10, baseY, cz - 10, BlockType.CARROT_CROP, pal, initialCrops, farmPlots);
  // Extra row of potatoes & beetroot along south plot
  const mixedPlots: [number, number, BlockType][] = [
    [cx + 4, cz + 11, BlockType.POTATO_CROP],
    [cx + 5, cz + 11, BlockType.POTATO_CROP],
    [cx + 6, cz + 11, BlockType.BEETROOT_CROP],
    [cx + 7, cz + 11, BlockType.BEETROOT_CROP],
  ];
  for (let i = 0; i < mixedPlots.length; i++) {
    const [fx, fz, crop] = mixedPlots[i];
    world.setBlock(fx, baseY, fz, BlockType.FARMLAND_MOIST);
    world.setBlock(fx, baseY + 1, fz, crop);
    initialCrops.push([editKey(fx, baseY + 1, fz), createCropState(crop, i % 4, true)]);
    farmPlots.push({ x: fx, y: baseY + 1, z: fz });
  }
  // Small irrigation pond next to southern mixed plot + sugar cane + pumpkin/melon decor
  world.setBlock(cx + 8, baseY, cz + 11, BlockType.WATER);
  world.setBlock(cx + 9, baseY, cz + 11, BlockType.SAND);
  world.setBlock(cx + 9, baseY + 1, cz + 11, BlockType.SUGAR_CANE);
  world.setBlock(cx + 3, baseY + 1, cz + 11, BlockType.PUMPKIN);
  world.setBlock(cx + 3, baseY + 1, cz + 10, BlockType.MELON);

  const names = VILLAGE_NAMES[biome];
  const name = names[Math.abs(seed) % names.length];

  return {
    info: {
      id,
      name,
      biome,
      centerX: cx,
      centerY: baseY,
      centerZ: cz,
      radius: 17,
      wellPos,
      bellPos,
      buildings,
      farmPlots,
    },
    initialCrops,
    chestLoot,
  };
}

export function generateStarterVillage(world: WorldData): GeneratedVillageResult {
  // Placed east-northeast of spawn meadow so it is clearly visible & well outside the starter cabin (x:6..10, z:-10..-6)
  return generateVillageAt(world, 'village_starter', 36, -28, 'plains');
}

export function findVillageCandidateInRegion(
  world: WorldData,
  regionX: number,
  regionZ: number,
): { x: number; z: number; biome: VillageBiome } | null {
  const r = hash2D(regionX, regionZ, world.seed + 8821);
  if (r < 0.35) return null;
  const cx = regionX * 96 + Math.floor(hash2D(regionX, regionZ, world.seed + 8831) * 40) - 20;
  const cz = regionZ * 96 + Math.floor(hash2D(regionX, regionZ, world.seed + 8839) * 40) - 20;
  if (Math.hypot(cx, cz) < 52) return null;
  if (!isSuitableVillageSite(world, cx, cz)) return null;
  const col = world.getColumnInfo(cx, cz);
  return { x: cx, z: cz, biome: pickVillageBiome(col.biome) };
}

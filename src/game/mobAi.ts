import { BlockType, BiomeType, ItemType, MobKind, MobState } from './types';

export interface MobDropSpec {
  itemId: number;
  min: number;
  max: number;
  chance: number;
}

export interface MobSpec {
  kind: MobKind;
  label: string;
  hostile: boolean;
  maxHp: number;
  walkSpeed: number;
  runSpeed: number;
  width: number;
  height: number;
  detectRange: number;
  attackDamage: number;
  attackCooldown: number;
  colorVariants: number[];
  drops: MobDropSpec[];
}

export const MAX_ANIMALS = 16;
export const MAX_HOSTILES = 10;
export const SPAWN_MIN_DIST = 9;
export const SPAWN_MAX_DIST = 28;
export const DESPAWN_DIST = 54;
export const AI_FAR_THROTTLE_DIST = 22;

export const ANIMAL_KINDS: MobKind[] = [
  'cow',
  'pig',
  'sheep',
  'chicken',
  'horse',
  'wolf',
  'cat',
  'rabbit',
];

export const HOSTILE_KINDS: MobKind[] = [
  'zombie',
  'skeleton',
  'creeper',
  'spider',
  'enderman',
];

export const MOB_SPECS: Record<MobKind, MobSpec> = {
  cow: {
    kind: 'cow',
    label: 'Sapi',
    hostile: false,
    maxHp: 10,
    walkSpeed: 1.5,
    runSpeed: 3.6,
    width: 0.78,
    height: 1.32,
    detectRange: 10,
    attackDamage: 0,
    attackCooldown: 1,
    colorVariants: [0x4b3626],
    drops: [
      { itemId: ItemType.RAW_BEEF, min: 1, max: 2, chance: 1 },
      { itemId: ItemType.LEATHER, min: 0, max: 2, chance: 0.85 },
    ],
  },
  pig: {
    kind: 'pig',
    label: 'Babi',
    hostile: false,
    maxHp: 10,
    walkSpeed: 1.6,
    runSpeed: 3.8,
    width: 0.72,
    height: 0.92,
    detectRange: 9,
    attackDamage: 0,
    attackCooldown: 1,
    colorVariants: [0xf1a5ad],
    drops: [{ itemId: ItemType.RAW_PORKCHOP, min: 1, max: 2, chance: 1 }],
  },
  sheep: {
    kind: 'sheep',
    label: 'Domba',
    hostile: false,
    maxHp: 8,
    walkSpeed: 1.5,
    runSpeed: 3.5,
    width: 0.72,
    height: 1.15,
    detectRange: 9,
    attackDamage: 0,
    attackCooldown: 1,
    colorVariants: [0xf1f5f9, 0xe5e7eb, 0x9ca3af, 0x374151, 0x855a3b],
    drops: [{ itemId: ItemType.RAW_FOOD, min: 1, max: 1, chance: 0.85 }],
  },
  chicken: {
    kind: 'chicken',
    label: 'Ayam',
    hostile: false,
    maxHp: 4,
    walkSpeed: 1.7,
    runSpeed: 3.6,
    width: 0.48,
    height: 0.72,
    detectRange: 8,
    attackDamage: 0,
    attackCooldown: 1,
    colorVariants: [0xf8fafc],
    drops: [
      { itemId: ItemType.RAW_CHICKEN, min: 1, max: 1, chance: 1 },
      { itemId: ItemType.FEATHER, min: 1, max: 2, chance: 0.9 },
    ],
  },
  horse: {
    kind: 'horse',
    label: 'Kuda',
    hostile: false,
    maxHp: 22,
    walkSpeed: 2.0,
    runSpeed: 8.6,
    width: 0.88,
    height: 1.65,
    detectRange: 11,
    attackDamage: 0,
    attackCooldown: 1,
    colorVariants: [0x784a2a, 0xd6bfa2, 0x26262b, 0x9ca3af, 0xf3f4f6],
    drops: [{ itemId: ItemType.LEATHER, min: 0, max: 2, chance: 0.8 }],
  },
  wolf: {
    kind: 'wolf',
    label: 'Serigala',
    hostile: false,
    maxHp: 16,
    walkSpeed: 2.4,
    runSpeed: 5.0,
    width: 0.6,
    height: 0.88,
    detectRange: 14,
    attackDamage: 4,
    attackCooldown: 0.9,
    colorVariants: [0xd1d5db, 0x9ca3af],
    drops: [],
  },
  cat: {
    kind: 'cat',
    label: 'Kucing',
    hostile: false,
    maxHp: 10,
    walkSpeed: 2.2,
    runSpeed: 4.5,
    width: 0.48,
    height: 0.66,
    detectRange: 12,
    attackDamage: 0,
    attackCooldown: 1,
    colorVariants: [0xf59e0b, 0x27272a, 0xf3f4f6, 0x9ca3af],
    drops: [{ itemId: ItemType.STRING, min: 0, max: 1, chance: 0.5 }],
  },
  rabbit: {
    kind: 'rabbit',
    label: 'Kelinci',
    hostile: false,
    maxHp: 4,
    walkSpeed: 2.3,
    runSpeed: 4.8,
    width: 0.42,
    height: 0.56,
    detectRange: 10,
    attackDamage: 0,
    attackCooldown: 1,
    colorVariants: [0xb48a64, 0xf1f5f9, 0x374151, 0xe8c796],
    drops: [{ itemId: ItemType.LEATHER, min: 0, max: 1, chance: 0.5 }],
  },
  zombie: {
    kind: 'zombie',
    label: 'Zombie',
    hostile: true,
    maxHp: 20,
    walkSpeed: 1.5,
    runSpeed: 2.55,
    width: 0.62,
    height: 1.82,
    detectRange: 16,
    attackDamage: 3,
    attackCooldown: 1.25,
    colorVariants: [0x5c8c4c],
    drops: [
      { itemId: ItemType.ROTTEN_FLESH, min: 1, max: 2, chance: 1 },
      { itemId: ItemType.IRON_INGOT, min: 1, max: 1, chance: 0.12 },
    ],
  },
  skeleton: {
    kind: 'skeleton',
    label: 'Skeleton',
    hostile: true,
    maxHp: 18,
    walkSpeed: 1.5,
    runSpeed: 2.4,
    width: 0.58,
    height: 1.82,
    detectRange: 18,
    attackDamage: 2,
    attackCooldown: 2.5,
    colorVariants: [0xd9d7cf],
    drops: [
      { itemId: ItemType.BONE, min: 1, max: 2, chance: 0.9 },
      { itemId: ItemType.ARROW, min: 1, max: 2, chance: 0.85 },
      { itemId: ItemType.FEATHER, min: 1, max: 1, chance: 0.35 },
    ],
  },
  creeper: {
    kind: 'creeper',
    label: 'Creeper',
    hostile: true,
    maxHp: 16,
    walkSpeed: 1.4,
    runSpeed: 2.75,
    width: 0.6,
    height: 1.72,
    detectRange: 15,
    attackDamage: 6,
    attackCooldown: 1.0,
    colorVariants: [0x3b8f39],
    drops: [{ itemId: ItemType.GUNPOWDER, min: 1, max: 2, chance: 0.9 }],
  },
  spider: {
    kind: 'spider',
    label: 'Laba-Laba',
    hostile: true,
    maxHp: 14,
    walkSpeed: 2.1,
    runSpeed: 3.45,
    width: 0.88,
    height: 0.82,
    detectRange: 16,
    attackDamage: 2,
    attackCooldown: 1.0,
    colorVariants: [0x262024],
    drops: [
      { itemId: ItemType.STRING, min: 1, max: 2, chance: 0.95 },
      { itemId: ItemType.SPIDER_EYE, min: 1, max: 1, chance: 0.45 },
    ],
  },
  enderman: {
    kind: 'enderman',
    label: 'Enderman',
    hostile: true,
    maxHp: 32,
    walkSpeed: 1.6,
    runSpeed: 4.1,
    width: 0.62,
    height: 2.7,
    detectRange: 20,
    attackDamage: 5,
    attackCooldown: 1.2,
    colorVariants: [0x121218],
    drops: [{ itemId: ItemType.ENDER_PEARL, min: 1, max: 1, chance: 0.85 }],
  },
};

export function isAnimalKind(kind: MobKind): boolean {
  return !MOB_SPECS[kind].hostile;
}

export function pickAnimalForBiome(biome: BiomeType, nearVillage: boolean, rng = Math.random()): MobKind | null {
  if (nearVillage && rng < 0.3) return 'cat';
  switch (biome) {
    case 'plains': {
      const pool: MobKind[] = ['cow', 'pig', 'sheep', 'chicken', 'horse', 'rabbit'];
      return pool[Math.floor(rng * pool.length) % pool.length];
    }
    case 'forest': {
      const pool: MobKind[] = ['cow', 'pig', 'chicken', 'wolf', 'rabbit', 'sheep'];
      return pool[Math.floor(rng * pool.length) % pool.length];
    }
    case 'snow':
    case 'mountains': {
      const pool: MobKind[] = ['wolf', 'sheep', 'rabbit'];
      return pool[Math.floor(rng * pool.length) % pool.length];
    }
    case 'desert':
      return rng < 0.7 ? 'rabbit' : null;
    default:
      return null;
  }
}

export function pickHostileForSpawn(isNight: boolean, darkCave: boolean, rng = Math.random()): MobKind | null {
  if (!isNight && !darkCave) return null;
  if (rng < 0.08) return 'enderman';
  if (rng < 0.34) return 'zombie';
  if (rng < 0.56) return 'skeleton';
  if (rng < 0.78) return 'creeper';
  return 'spider';
}

export function canTameWithItem(kind: MobKind, heldItemId: number | null): boolean {
  if (kind === 'wolf') return heldItemId === ItemType.BONE;
  if (kind === 'cat') return heldItemId === ItemType.FISH;
  if (kind === 'horse') return true;
  return false;
}

export function isBreedingFood(kind: MobKind, heldItemId: number | null): boolean {
  if (!heldItemId) return false;
  switch (kind) {
    case 'cow':
    case 'sheep':
    case 'horse':
    case 'rabbit':
      return heldItemId === BlockType.GRASS || heldItemId === BlockType.OAK_LEAVES;
    case 'pig':
      return (
        heldItemId === ItemType.RAW_FOOD ||
        heldItemId === ItemType.RAW_BEEF ||
        heldItemId === ItemType.RAW_PORKCHOP ||
        heldItemId === BlockType.GRASS
      );
    case 'chicken':
      return heldItemId === ItemType.EGG || heldItemId === BlockType.GRASS;
    case 'wolf':
      return (
        heldItemId === ItemType.RAW_BEEF ||
        heldItemId === ItemType.RAW_PORKCHOP ||
        heldItemId === ItemType.RAW_CHICKEN ||
        heldItemId === ItemType.RAW_FOOD ||
        heldItemId === ItemType.COOKED_BEEF
      );
    case 'cat':
      return heldItemId === ItemType.FISH;
    default:
      return false;
  }
}

export function computeMobDrops(
  kind: MobKind,
  hasWool: boolean,
  rng: () => number = Math.random,
): { itemId: number; count: number }[] {
  const out: { itemId: number; count: number }[] = [];
  if (kind === 'sheep' && hasWool) {
    out.push({ itemId: ItemType.WOOL, count: 1 });
  }
  const spec = MOB_SPECS[kind];
  for (const d of spec.drops) {
    if (rng() <= d.chance) {
      const span = d.max - d.min + 1;
      const count = d.min + Math.floor(rng() * span);
      if (count > 0) out.push({ itemId: d.itemId, count });
    }
  }
  return out;
}

export function isSkyBlockedAbove(
  x: number,
  y: number,
  z: number,
  getBlock: (x: number, y: number, z: number) => BlockType,
  maxCheck = 18,
): boolean {
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const startY = Math.floor(y) + 2;
  for (let cy = startY; cy < Math.min(47, startY + maxCheck); cy++) {
    const b = getBlock(bx, cy, bz);
    if (b !== BlockType.AIR && b !== BlockType.WATER && b !== BlockType.GLASS && b !== BlockType.TORCH) {
      return true;
    }
  }
  return false;
}

export function findSafeSpawnY(
  wx: number,
  wz: number,
  approxSurfaceY: number,
  height: number,
  getBlock: (x: number, y: number, z: number) => BlockType,
): number | null {
  const bx = Math.floor(wx);
  const bz = Math.floor(wz);
  const maxY = Math.min(45, approxSurfaceY + 2);
  const minY = Math.max(2, approxSurfaceY - 4);
  for (let y = maxY; y >= minY; y--) {
    const below = getBlock(bx, y - 1, bz);
    if (below === BlockType.AIR || below === BlockType.WATER || below === BlockType.TORCH) continue;
    let clear = true;
    const need = Math.ceil(height);
    for (let dy = 0; dy < need; dy++) {
      const b = getBlock(bx, y + dy, bz);
      if (b !== BlockType.AIR && b !== BlockType.TORCH && b !== BlockType.LADDER) {
        clear = false;
        break;
      }
    }
    if (clear) return y;
  }
  return null;
}

export function isPlayerLookingAtEnderman(
  playerX: number,
  playerY: number,
  playerZ: number,
  lookX: number,
  lookY: number,
  lookZ: number,
  mobX: number,
  mobY: number,
  mobZ: number,
): boolean {
  const dx = mobX - playerX;
  const dy = mobY + 2.35 - playerY;
  const dz = mobZ - playerZ;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1.5 || dist > 26) return false;
  const dot = (dx * lookX + dy * lookY + dz * lookZ) / dist;
  return dot > 0.96;
}

// Simple left/right whisker obstacle steering to avoid walls & steep drops
export function chooseObstacleSteer(
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirZ: number,
  getBlock: (x: number, y: number, z: number) => BlockType,
): { x: number; z: number; blocked: boolean } {
  const len = Math.hypot(dirX, dirZ);
  if (len < 0.001) return { x: 0, z: 0, blocked: false };
  const nx = dirX / len;
  const nz = dirZ / len;

  const isPassable = (wx: number, wy: number, wz: number) => {
    const b = getBlock(wx, wy, wz);
    return b === BlockType.AIR || b === BlockType.WATER || b === BlockType.TORCH || b === BlockType.LADDER;
  };

  const canStepDir = (tx: number, tz: number) => {
    const px = x + tx * 0.95;
    const pz = z + tz * 0.95;
    const clearFeet = isPassable(px, y + 0.2, pz);
    const clearHead = isPassable(px, y + 1.1, pz);
    const canHop = !clearFeet && isPassable(px, y + 1.2, pz) && isPassable(px, y + 2.1, pz);
    return clearFeet && clearHead || canHop;
  };

  if (canStepDir(nx, nz)) {
    return { x: nx, z: nz, blocked: false };
  }

  // Try turning 45deg left or right, then 90deg
  const angles = [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];
  for (const ang of angles) {
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const rx = nx * c - nz * s;
    const rz = nx * s + nz * c;
    if (canStepDir(rx, rz)) {
      return { x: rx, z: rz, blocked: false };
    }
  }

  return { x: nx, z: nz, blocked: true };
}

export interface MobAiDecision {
  state: MobState;
  moveX: number;
  moveZ: number;
  shouldAttack: boolean;
  shouldShoot: boolean;
  shouldStartFuse: boolean;
  shouldTeleport: boolean;
  shouldEatGrass: boolean;
  shouldSleep: boolean;
}

export interface MobAiInput {
  kind: MobKind;
  state: MobState;
  hp: number;
  tamed: boolean;
  aggro: boolean;
  fleeTimer: number;
  isNight: boolean;
  exposedToSun: boolean;
  distToPlayer: number;
  dirToPlayerX: number;
  dirToPlayerZ: number;
  wanderX: number;
  wanderZ: number;
  nearestHostileDist: number;
  dirToHostileX: number;
  dirToHostileZ: number;
  attackCooldown: number;
  breedingTimer: number;
  stateTimer: number;
  rng?: number;
}

export function decideMobAi(input: MobAiInput): MobAiDecision {
  const spec = MOB_SPECS[input.kind];
  const r = input.rng ?? 0.5;
  const out: MobAiDecision = {
    state: input.state,
    moveX: 0,
    moveZ: 0,
    shouldAttack: false,
    shouldShoot: false,
    shouldStartFuse: false,
    shouldTeleport: false,
    shouldEatGrass: false,
    shouldSleep: false,
  };

  if (input.hp <= 0) {
    out.state = 'dead';
    return out;
  }

  // Hostile mobs
  if (spec.hostile) {
    if (input.kind === 'enderman') {
      if (input.aggro && input.distToPlayer < 26) {
        out.state = input.distToPlayer < 2.2 ? 'attacking' : 'chasing';
        out.moveX = input.dirToPlayerX * spec.runSpeed;
        out.moveZ = input.dirToPlayerZ * spec.runSpeed;
        if (input.distToPlayer < 2.2 && input.attackCooldown <= 0) out.shouldAttack = true;
        if (input.distToPlayer > 11 && r < 0.08) out.shouldTeleport = true;
        return out;
      }
      if (r < 0.015) out.shouldTeleport = true;
      out.state = 'wandering';
      out.moveX = input.wanderX * spec.walkSpeed;
      out.moveZ = input.wanderZ * spec.walkSpeed;
      return out;
    }

    if (input.distToPlayer <= spec.detectRange) {
      if (input.kind === 'skeleton') {
        if (input.exposedToSun && !input.isNight) {
          out.state = 'fleeing';
          out.moveX = -input.dirToPlayerX * spec.runSpeed;
          out.moveZ = -input.dirToPlayerZ * spec.runSpeed;
          return out;
        }
        out.state = input.distToPlayer < 14 ? 'attacking' : 'chasing';
        if (input.distToPlayer > 10.5) {
          out.moveX = input.dirToPlayerX * spec.runSpeed;
          out.moveZ = input.dirToPlayerZ * spec.runSpeed;
        } else if (input.distToPlayer < 6.0) {
          out.moveX = -input.dirToPlayerX * spec.walkSpeed;
          out.moveZ = -input.dirToPlayerZ * spec.walkSpeed;
        }
        if (input.distToPlayer < 16 && input.attackCooldown <= 0) out.shouldShoot = true;
        return out;
      }

      if (input.kind === 'creeper') {
        out.state = input.distToPlayer < 3.4 ? 'attacking' : 'chasing';
        if (input.distToPlayer < 3.4) {
          out.shouldStartFuse = true;
        } else {
          out.moveX = input.dirToPlayerX * spec.runSpeed;
          out.moveZ = input.dirToPlayerZ * spec.runSpeed;
        }
        return out;
      }

      // Zombie & Spider chase and melee attack
      out.state = input.distToPlayer < 1.85 ? 'attacking' : 'chasing';
      if (input.distToPlayer > 1.3) {
        out.moveX = input.dirToPlayerX * spec.runSpeed;
        out.moveZ = input.dirToPlayerZ * spec.runSpeed;
      }
      if (input.distToPlayer < 1.85 && input.attackCooldown <= 0) {
        out.shouldAttack = true;
      }
      return out;
    }

    out.state = input.stateTimer > 2 ? 'wandering' : 'idle';
    if (out.state === 'wandering') {
      out.moveX = input.wanderX * spec.walkSpeed;
      out.moveZ = input.wanderZ * spec.walkSpeed;
    }
    return out;
  }

  // Passive Animals
  if (input.fleeTimer > 0) {
    out.state = 'fleeing';
    out.moveX = -input.dirToPlayerX * spec.runSpeed;
    out.moveZ = -input.dirToPlayerZ * spec.runSpeed;
    return out;
  }

  // Tamed Wolf protects player from nearby hostiles
  if (input.kind === 'wolf' && input.tamed && input.nearestHostileDist < 12) {
    out.state = input.nearestHostileDist < 1.7 ? 'attacking' : 'chasing';
    out.moveX = input.dirToHostileX * spec.runSpeed;
    out.moveZ = input.dirToHostileZ * spec.runSpeed;
    if (input.nearestHostileDist < 1.7 && input.attackCooldown <= 0) out.shouldAttack = true;
    return out;
  }

  if (input.breedingTimer > 0) {
    out.state = 'breeding';
    out.moveX = input.wanderX * spec.walkSpeed * 0.5;
    out.moveZ = input.wanderZ * spec.walkSpeed * 0.5;
    return out;
  }

  // Tamed Wolf & Cat follow the player
  if (input.tamed && (input.kind === 'wolf' || input.kind === 'cat')) {
    if (input.distToPlayer > 3.2) {
      out.state = 'following';
      const spd = input.distToPlayer > 8 ? spec.runSpeed : spec.walkSpeed;
      out.moveX = input.dirToPlayerX * spd;
      out.moveZ = input.dirToPlayerZ * spd;
      return out;
    }
    out.state = input.isNight && input.kind === 'cat' ? 'sleeping' : 'idle';
    out.shouldSleep = out.state === 'sleeping';
    return out;
  }

  // Night sleep for peaceful cats/sheep/cows occasionally
  if (input.isNight && (input.kind === 'cat' || input.kind === 'rabbit') && r < 0.35) {
    out.state = 'sleeping';
    out.shouldSleep = true;
    return out;
  }

  // Eating grass (Cow & Sheep)
  if ((input.kind === 'cow' || input.kind === 'sheep') && input.state === 'eating') {
    out.state = 'eating';
    out.shouldEatGrass = true;
    return out;
  }

  if (input.state === 'wandering') {
    out.state = 'wandering';
    out.moveX = input.wanderX * spec.walkSpeed;
    out.moveZ = input.wanderZ * spec.walkSpeed;
    return out;
  }

  out.state = 'idle';
  return out;
}

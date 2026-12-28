import { fbm2D, hash2D, hash3D, valueNoise3D } from './noise';
import { BiomeType, BlockType } from './types';

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 48;
export const SEA_LEVEL = 16;

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function editKey(x: number, y: number, z: number): string {
  return `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
}

export function worldToChunk(v: number): number {
  return Math.floor(v / CHUNK_SIZE);
}

export function worldToLocal(v: number): number {
  return ((Math.floor(v) % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
}

export function blockIndex(lx: number, y: number, lz: number): number {
  return y * CHUNK_SIZE * CHUNK_SIZE + lz * CHUNK_SIZE + lx;
}

export interface TerrainColumn {
  height: number;
  biome: BiomeType;
  riverMask: number;
}

export class WorldData {
  public readonly seed: number;
  private chunks = new Map<string, Uint8Array>();
  public edits = new Map<string, number>();

  constructor(seed = 42077, initialEdits?: [string, number][]) {
    this.seed = seed;
    if (initialEdits) {
      for (const [k, v] of initialEdits) {
        this.edits.set(k, v);
      }
    }
  }

  public getColumnInfo(wx: number, wz: number): TerrainColumn {
    const temp = fbm2D(wx * 0.0065, wz * 0.0065, this.seed + 101, 3);
    const moist = fbm2D(wx * 0.0075, wz * 0.0075, this.seed + 211, 3);
    const continental = fbm2D(wx * 0.009, wz * 0.009, this.seed + 313, 4);
    const detail = fbm2D(wx * 0.032, wz * 0.032, this.seed + 419, 3);
    const ridgeRaw = Math.abs(fbm2D(wx * 0.015, wz * 0.015, this.seed + 521, 3));
    const riverNoise = Math.abs(fbm2D(wx * 0.012, wz * 0.012, this.seed + 733, 2));

    // Gentle spawn clearing near (0,0) with visible scenic variety
    const distFromSpawn = Math.hypot(wx, wz);
    const spawnFlatFactor = Math.max(0, 1 - distFromSpawn / 18);

    // River carving
    const riverMask = riverNoise < 0.065 && distFromSpawn > 13 ? 1 - riverNoise / 0.065 : 0;

    let baseH = 19 + continental * 8.5 + detail * 3.2;

    // Mountain ridges (keep away from immediate spawn so view is open)
    const mountainMask = Math.max(0, Math.min(1, (distFromSpawn - 18) / 22));
    const mountainFactor = Math.max(0, continental - 0.12) * 1.9 * mountainMask;
    const ridgeHeight = Math.pow(1 - ridgeRaw, 1.8) * 16 * mountainFactor;
    baseH += ridgeHeight;

    // Carve rivers and lakes
    if (riverMask > 0) {
      baseH -= riverMask * 6.5;
    }

    // Flatten spawn meadow so player always stands on safe green grass facing the starter cabin
    if (spawnFlatFactor > 0) {
      baseH = baseH * (1 - spawnFlatFactor * 0.88) + 20 * (spawnFlatFactor * 0.88);
    }

    const height = Math.max(4, Math.min(WORLD_HEIGHT - 8, Math.round(baseH)));

    let biome: BiomeType;
    if (distFromSpawn < 22) {
      biome = moist > 0.12 && distFromSpawn > 9 ? 'forest' : 'plains';
    } else if (height < SEA_LEVEL - 1) {
      biome = 'ocean';
    } else if (height <= SEA_LEVEL + 1) {
      biome = temp > 0.2 ? 'desert' : 'beach';
    } else if (temp < -0.22 || height >= 31) {
      biome = height >= 25 || temp < -0.28 ? 'snow' : 'mountains';
    } else if (height >= 26) {
      biome = 'mountains';
    } else if (temp > 0.22 && moist < 0.05) {
      biome = 'desert';
    } else if (moist > 0.02) {
      biome = 'forest';
    } else {
      biome = 'plains';
    }

    return { height, biome, riverMask };
  }

  public generateChunk(cx: number, cz: number): Uint8Array {
    const key = chunkKey(cx, cz);
    const existing = this.chunks.get(key);
    if (existing) return existing;

    const data = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomes: BiomeType[] = new Array(CHUNK_SIZE * CHUNK_SIZE);

    // Pass 1: Terrain strata, water, caves, ores
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const col = this.getColumnInfo(wx, wz);
        const ci = lz * CHUNK_SIZE + lx;
        heights[ci] = col.height;
        biomes[ci] = col.biome;

        for (let y = 0; y < WORLD_HEIGHT; y++) {
          let block = BlockType.AIR;

          if (y === 0) {
            block = BlockType.BEDROCK;
          } else if (y <= col.height) {
            // Surface & subsurface strata
            if (y === col.height) {
              if (col.biome === 'snow') {
                block = col.height <= SEA_LEVEL ? BlockType.ICE : BlockType.SNOW;
              } else if (col.biome === 'desert' || col.biome === 'beach') {
                block = BlockType.SAND;
              } else if (col.biome === 'ocean') {
                block = hash2D(wx, wz, this.seed + 88) > 0.65 ? BlockType.GRAVEL : BlockType.SAND;
              } else if (col.biome === 'mountains') {
                block = col.height >= 29 ? BlockType.SNOW : BlockType.STONE;
              } else {
                block = col.height <= SEA_LEVEL ? BlockType.SAND : BlockType.GRASS;
              }
            } else if (y >= col.height - 3) {
              if (col.biome === 'desert' || col.biome === 'beach') {
                block = BlockType.SAND;
              } else if (col.biome === 'mountains') {
                block = BlockType.STONE;
              } else if (col.biome === 'ocean') {
                block = BlockType.GRAVEL;
              } else {
                block = BlockType.DIRT;
              }
            } else {
              // Deep stone + mineral veins
              block = BlockType.STONE;
              const oreRoll = hash3D(wx, y, wz, this.seed + 907);
              if (y <= 10 && oreRoll > 0.991) {
                block = BlockType.DIAMOND_ORE;
              } else if (y <= 16 && oreRoll > 0.985) {
                block = BlockType.GOLD_ORE;
              } else if (y <= 24 && oreRoll > 0.972) {
                block = BlockType.IRON_ORE;
              } else if (y <= 32 && oreRoll > 0.958) {
                block = BlockType.COAL_ORE;
              } else if (oreRoll < 0.03) {
                block = BlockType.GRAVEL;
              }
            }

            // Underground caves (3D noise carving below surface)
            if (y > 2 && y < col.height - 2) {
              const cave = valueNoise3D(wx * 0.095, y * 0.13, wz * 0.095, this.seed + 1301);
              const cave2 = valueNoise3D(wx * 0.17, y * 0.18, wz * 0.17, this.seed + 1409);
              if (cave > 0.42 && cave2 > -0.15) {
                block = BlockType.AIR;
              }
            }
          } else if (y <= SEA_LEVEL) {
            if (col.biome === 'snow' && y === SEA_LEVEL) {
              block = BlockType.ICE;
            } else {
              block = BlockType.WATER;
            }
          }

          data[blockIndex(lx, y, lz)] = block;
        }
      }
    }

    // Pass 2: Procedural trees & cacti (kept inside chunk margins to avoid clipping)
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        if (Math.hypot(wx, wz) < 6) continue; // Keep spawn point open

        const ci = lz * CHUNK_SIZE + lx;
        const h = heights[ci];
        const biome = biomes[ci];
        if (h <= SEA_LEVEL + 1 || h >= WORLD_HEIGHT - 10) continue;

        const r = hash2D(wx, wz, this.seed + 2203);
        const topBlock = data[blockIndex(lx, h, lz)];

        if (biome === 'forest' && topBlock === BlockType.GRASS && r > 0.945) {
          this.placeOakTree(data, lx, h + 1, lz, wx, wz);
        } else if (biome === 'plains' && topBlock === BlockType.GRASS && r > 0.986) {
          this.placeOakTree(data, lx, h + 1, lz, wx, wz);
        } else if (biome === 'snow' && topBlock === BlockType.SNOW && r > 0.968) {
          this.placeSpruceTree(data, lx, h + 1, lz, wx, wz);
        } else if (biome === 'desert' && topBlock === BlockType.SAND && r > 0.982) {
          const cactusH = 2 + Math.floor(hash2D(wx, wz, this.seed + 3001) * 3);
          for (let dy = 0; dy < cactusH; dy++) {
            data[blockIndex(lx, h + 1 + dy, lz)] = BlockType.CACTUS;
          }
        }
      }
    }

    // Pass 3: Scenic wooden cabin landmark visible from spawn (in chunk 0,0 or 0,-1)
    if (cx === 0 && cz === -1) {
      this.placeStarterCabin(data, 6, 6);
    }

    // Pass 4: Apply saved player edits on top
    if (this.edits.size > 0) {
      for (const [ek, blockId] of this.edits.entries()) {
        const parts = ek.split(',');
        const ex = Number(parts[0]);
        const ey = Number(parts[1]);
        const ez = Number(parts[2]);
        if (
          ey >= 0 &&
          ey < WORLD_HEIGHT &&
          ex >= baseX &&
          ex < baseX + CHUNK_SIZE &&
          ez >= baseZ &&
          ez < baseZ + CHUNK_SIZE
        ) {
          data[blockIndex(ex - baseX, ey, ez - baseZ)] = blockId;
        }
      }
    }

    this.chunks.set(key, data);
    return data;
  }

  private placeOakTree(
    data: Uint8Array,
    lx: number,
    y0: number,
    lz: number,
    wx: number,
    wz: number,
  ) {
    const trunkH = 4 + Math.floor(hash2D(wx, wz, this.seed + 4401) * 2);
    for (let dy = 0; dy < trunkH; dy++) {
      if (y0 + dy < WORLD_HEIGHT) {
        data[blockIndex(lx, y0 + dy, lz)] = BlockType.OAK_WOOD;
      }
    }
    const crownBase = y0 + trunkH - 2;
    for (let dy = 0; dy <= 3; dy++) {
      const y = crownBase + dy;
      if (y >= WORLD_HEIGHT) continue;
      const radius = dy === 3 ? 1 : dy === 2 ? 2 : 2;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = lx + dx;
          const nz = lz + dz;
          if (nx < 0 || nx >= CHUNK_SIZE || nz < 0 || nz >= CHUNK_SIZE) continue;
          if (dy === 3 && Math.abs(dx) + Math.abs(dz) > 1) continue;
          if (dy === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          const idx = blockIndex(nx, y, nz);
          if (data[idx] === BlockType.AIR) {
            data[idx] = BlockType.OAK_LEAVES;
          }
        }
      }
    }
  }

  private placeSpruceTree(
    data: Uint8Array,
    lx: number,
    y0: number,
    lz: number,
    wx: number,
    wz: number,
  ) {
    const trunkH = 5 + Math.floor(hash2D(wx, wz, this.seed + 5501) * 3);
    for (let dy = 0; dy < trunkH; dy++) {
      if (y0 + dy < WORLD_HEIGHT) {
        data[blockIndex(lx, y0 + dy, lz)] = BlockType.SPRUCE_WOOD;
      }
    }
    const topY = y0 + trunkH;
    for (let layer = 0; layer < 4; layer++) {
      const y = topY - layer * 1;
      if (y < 0 || y >= WORLD_HEIGHT) continue;
      const radius = layer === 0 ? 0 : layer === 1 ? 1 : layer === 2 ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = lx + dx;
          const nz = lz + dz;
          if (nx < 0 || nx >= CHUNK_SIZE || nz < 0 || nz >= CHUNK_SIZE) continue;
          if (Math.abs(dx) === radius && Math.abs(dz) === radius && radius >= 2) continue;
          const idx = blockIndex(nx, y, nz);
          if (data[idx] === BlockType.AIR) {
            data[idx] = BlockType.SPRUCE_LEAVES;
          }
        }
      }
    }
    if (y0 + trunkH - 4 >= 0 && y0 + trunkH - 4 < WORLD_HEIGHT) {
      const y = y0 + trunkH - 4;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = lx + dx;
          const nz = lz + dz;
          if (nx < 0 || nx >= CHUNK_SIZE || nz < 0 || nz >= CHUNK_SIZE) continue;
          const idx = blockIndex(nx, y, nz);
          if (data[idx] === BlockType.AIR) {
            data[idx] = BlockType.SPRUCE_LEAVES;
          }
        }
      }
    }
  }

  private placeStarterCabin(data: Uint8Array, ox: number, oz: number) {
    // Cozy 5x5 wooden watch-shelter visible straight ahead from spawn as a landmark
    const wx = ox;
    const wz = -CHUNK_SIZE + oz;
    const baseY = this.getColumnInfo(wx + 2, wz + 2).height;
    if (baseY <= SEA_LEVEL) return;

    // Level cobblestone foundation
    for (let dz = 0; dz < 5; dz++) {
      for (let dx = 0; dx < 5; dx++) {
        for (let y = baseY - 2; y <= baseY; y++) {
          data[blockIndex(ox + dx, y, oz + dz)] = BlockType.COBBLESTONE;
        }
        // Clear interior air above floor
        for (let y = baseY + 1; y <= baseY + 6; y++) {
          data[blockIndex(ox + dx, y, oz + dz)] = BlockType.AIR;
        }
      }
    }

    // Walls
    for (let dy = 1; dy <= 3; dy++) {
      const y = baseY + dy;
      for (let dz = 0; dz < 5; dz++) {
        for (let dx = 0; dx < 5; dx++) {
          const isEdge = dx === 0 || dx === 4 || dz === 0 || dz === 4;
          if (!isEdge) continue;
          const isCorner = (dx === 0 || dx === 4) && (dz === 0 || dz === 4);
          const isDoor = dz === 4 && dx === 2 && dy <= 2;
          const isWindow = dy === 2 && (dx === 0 || dx === 4) && dz === 2;
          if (isDoor) {
            data[blockIndex(ox + dx, y, oz + dz)] = BlockType.AIR;
          } else if (isCorner) {
            data[blockIndex(ox + dx, y, oz + dz)] = BlockType.OAK_WOOD;
          } else if (isWindow) {
            data[blockIndex(ox + dx, y, oz + dz)] = BlockType.GLASS;
          } else {
            data[blockIndex(ox + dx, y, oz + dz)] = BlockType.PLANKS;
          }
        }
      }
    }

    // Pitched roof
    for (let dz = 0; dz < 5; dz++) {
      for (let dx = 0; dx < 5; dx++) {
        data[blockIndex(ox + dx, baseY + 4, oz + dz)] = BlockType.BRICKS;
      }
    }
    for (let dz = 1; dz < 4; dz++) {
      for (let dx = 1; dx < 4; dx++) {
        data[blockIndex(ox + dx, baseY + 5, oz + dz)] = BlockType.BRICKS;
      }
    }

    // Starter interior workshop stations facing the doorway (+Z)
    data[blockIndex(ox + 1, baseY + 1, oz + 1)] = BlockType.CRAFTING_TABLE;
    data[blockIndex(ox + 2, baseY + 1, oz + 1)] = BlockType.FURNACE;
    data[blockIndex(ox + 3, baseY + 1, oz + 1)] = BlockType.CHEST;
    data[blockIndex(ox + 2, baseY + 2, oz + 1)] = BlockType.TORCH;
  }

  public getBlock(wx: number, wy: number, wz: number): BlockType {
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const z = Math.floor(wz);
    if (y < 0 || y >= WORLD_HEIGHT) return BlockType.AIR;

    const cx = worldToChunk(x);
    const cz = worldToChunk(z);
    const key = chunkKey(cx, cz);
    const chunk = this.chunks.get(key);
    if (!chunk) {
      // Check edit map first without allocating full chunk if unloaded
      const ek = editKey(x, y, z);
      const edited = this.edits.get(ek);
      if (edited !== undefined) return edited as BlockType;
      return BlockType.AIR;
    }
    return chunk[blockIndex(worldToLocal(x), y, worldToLocal(z))] as BlockType;
  }

  public setBlock(wx: number, wy: number, wz: number, blockId: BlockType): string[] {
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const z = Math.floor(wz);
    if (y <= 0 || y >= WORLD_HEIGHT) return [];

    const cx = worldToChunk(x);
    const cz = worldToChunk(z);
    const chunk = this.generateChunk(cx, cz);
    const lx = worldToLocal(x);
    const lz = worldToLocal(z);

    chunk[blockIndex(lx, y, lz)] = blockId;
    this.edits.set(editKey(x, y, z), blockId);

    // Return dirty chunk keys (including neighbors if on border)
    const dirty = new Set<string>([chunkKey(cx, cz)]);
    if (lx === 0) dirty.add(chunkKey(cx - 1, cz));
    if (lx === CHUNK_SIZE - 1) dirty.add(chunkKey(cx + 1, cz));
    if (lz === 0) dirty.add(chunkKey(cx, cz - 1));
    if (lz === CHUNK_SIZE - 1) dirty.add(chunkKey(cx, cz + 1));
    return Array.from(dirty);
  }

  public getChunk(cx: number, cz: number): Uint8Array | undefined {
    return this.chunks.get(chunkKey(cx, cz));
  }

  public unloadFarChunks(centerCx: number, centerCz: number, maxDist: number): string[] {
    const removed: string[] = [];
    for (const key of this.chunks.keys()) {
      const [cxStr, czStr] = key.split(',');
      const cx = Number(cxStr);
      const cz = Number(czStr);
      if (Math.abs(cx - centerCx) > maxDist || Math.abs(cz - centerCz) > maxDist) {
        this.chunks.delete(key);
        removed.push(key);
      }
    }
    return removed;
  }

  public getSurfaceY(wx: number, wz: number): number {
    const x = Math.floor(wx);
    const z = Math.floor(wz);
    const cx = worldToChunk(x);
    const cz = worldToChunk(z);
    this.generateChunk(cx, cz);
    for (let y = WORLD_HEIGHT - 1; y >= 1; y--) {
      const b = this.getBlock(x, y, z);
      if (b !== BlockType.AIR && b !== BlockType.WATER) {
        return y + 1;
      }
    }
    return SEA_LEVEL + 2;
  }

  public serializeEdits(): [string, number][] {
    return Array.from(this.edits.entries());
  }
}

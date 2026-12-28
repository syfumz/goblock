import * as THREE from 'three';
import { BLOCK_DEFS, TEX } from './blocks';
import { ITEM_DEFS } from './items';
import { BlockType, ItemType } from './types';

export const ATLAS_GRID = 8; // 8x8 tiles
export const TILE_PX = 16;
export const ATLAS_SIZE = ATLAS_GRID * TILE_PX; // 128x128

function seededRand(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function drawNoiseTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  palette: string[],
  seed: number,
  alpha = 1,
) {
  const rand = seededRand(seed);
  const ox = tx * TILE_PX;
  const oy = ty * TILE_PX;
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const c = palette[Math.floor(rand() * palette.length)];
      ctx.globalAlpha = alpha;
      ctx.fillStyle = c;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

function setPx(ctx: CanvasRenderingContext2D, tx: number, ty: number, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(tx * TILE_PX + x, ty * TILE_PX + y, 1, 1);
}

function tileCoords(index: number): [number, number] {
  return [index % ATLAS_GRID, Math.floor(index / ATLAS_GRID)];
}

export interface VoxelTextureAtlas {
  texture: THREE.CanvasTexture;
  canvas: HTMLCanvasElement;
  iconDataUrls: Record<number, string>;
  itemPixelCanvases: Record<number, HTMLCanvasElement>;
  dispose: () => void;
}

export function createVoxelTextureAtlas(maxAnisotropy = 4): VoxelTextureAtlas {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  // GRASS TOP (classic lush voxel turf with subtle blades & wildflowers shadow flecks)
  {
    const [tx, ty] = tileCoords(TEX.GRASS_TOP);
    drawNoiseTile(ctx, tx, ty, ['#5ca632', '#64b239', '#52992c', '#71bc44', '#4d8f28', '#79c64b'], 11);
    const rand = seededRand(12);
    for (let i = 0; i < 14; i++) {
      const gx = Math.floor(rand() * 16);
      const gy = Math.floor(rand() * 15);
      setPx(ctx, tx, ty, gx, gy, '#88d357');
      setPx(ctx, tx, ty, gx, gy + 1, '#448224');
    }
  }

  // DIRT (rich warm soil with tiny pebbles)
  {
    const [tx, ty] = tileCoords(TEX.DIRT);
    drawNoiseTile(ctx, tx, ty, ['#876042', '#7a5539', '#946b4c', '#6e4c32', '#9c7352'], 22);
    const rand = seededRand(23);
    for (let i = 0; i < 14; i++) {
      setPx(ctx, tx, ty, Math.floor(rand() * 16), Math.floor(rand() * 16), i % 3 === 0 ? '#a98261' : '#5e3d28');
    }
  }

  // GRASS SIDE (lush overhanging blades with depth drop shadow)
  {
    const [tx, ty] = tileCoords(TEX.GRASS_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#876042', '#7a5539', '#946b4c', '#6e4c32'], 33);
    const rand = seededRand(34);
    for (let x = 0; x < 16; x++) {
      const overhang = 2 + Math.floor(rand() * 4);
      for (let y = 0; y < overhang; y++) {
        const g = y === 0 ? '#7fd04e' : y === overhang - 1 ? '#448224' : y === 1 ? '#64b239' : '#549c2e';
        setPx(ctx, tx, ty, x, y, g);
      }
      if (overhang < 16) setPx(ctx, tx, ty, x, overhang, 'rgba(0,0,0,0.28)');
      if (rand() > 0.72) setPx(ctx, tx, ty, x, Math.min(15, overhang + 2), '#62412b');
    }
  }

  // STONE (subtle strata seams & micro highlights)
  {
    const [tx, ty] = tileCoords(TEX.STONE);
    drawNoiseTile(ctx, tx, ty, ['#82868c', '#787c82', '#8c9096', '#6f7378', '#93979d'], 44);
    const rand = seededRand(45);
    for (let i = 0; i < 7; i++) {
      const sx = Math.floor(rand() * 11);
      const sy = Math.floor(rand() * 14);
      for (let k = 0; k < 4; k++) {
        setPx(ctx, tx, ty, sx + k, sy, '#5d6168');
        if (sy > 0 && k < 3) setPx(ctx, tx, ty, sx + k, sy - 1, '#9fa3a9');
      }
    }
  }

  // COBBLESTONE
  {
    const [tx, ty] = tileCoords(TEX.COBBLESTONE);
    drawNoiseTile(ctx, tx, ty, ['#52555a', '#4a4d52'], 55);
    const stones = [
      [1, 1, 5, 4, '#8d9196'],
      [7, 1, 8, 4, '#7d8186'],
      [1, 6, 7, 4, '#75797e'],
      [9, 6, 6, 4, '#92969c'],
      [1, 11, 4, 4, '#80848a'],
      [6, 11, 5, 4, '#95999e'],
      [12, 11, 3, 4, '#72767b'],
    ] as const;
    for (const [x, y, w, h, c] of stones) {
      ctx.fillStyle = c;
      ctx.fillRect(tx * 16 + x, ty * 16 + y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(tx * 16 + x, ty * 16 + y, w, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(tx * 16 + x, ty * 16 + y + h - 1, w, 1);
    }
  }

  // OAK WOOD SIDE
  {
    const [tx, ty] = tileCoords(TEX.OAK_WOOD_SIDE);
    const rand = seededRand(66);
    for (let x = 0; x < 16; x++) {
      const base = x % 4 === 0 ? '#573f24' : x % 2 === 0 ? '#6e5130' : '#7b5b37';
      for (let y = 0; y < 16; y++) {
        const shade = rand() > 0.72 ? '#5f4428' : base;
        setPx(ctx, tx, ty, x, y, shade);
      }
    }
  }

  // OAK WOOD TOP (rings)
  {
    const [tx, ty] = tileCoords(TEX.OAK_WOOD_TOP);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = Math.min(x, y, 15 - x, 15 - y);
        const color =
          edge === 0 ? '#594025' : edge === 1 ? '#6e5130' : edge % 2 === 0 ? '#b7915f' : '#a17c4c';
        setPx(ctx, tx, ty, x, y, color);
      }
    }
  }

  // OAK LEAVES (cutout)
  {
    const [tx, ty] = tileCoords(TEX.OAK_LEAVES);
    const rand = seededRand(77);
    const greens = ['#357023', '#3f832b', '#4b9433', '#2a5a1b', '#57a13b'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.22) continue; // airy cutouts
        setPx(ctx, tx, ty, x, y, greens[Math.floor(rand() * greens.length)]);
      }
    }
  }

  // SAND
  {
    const [tx, ty] = tileCoords(TEX.SAND);
    drawNoiseTile(ctx, tx, ty, ['#e2d69f', '#d8cb91', '#eae0b2', '#cbbd83'], 88);
  }

  // GRAVEL
  {
    const [tx, ty] = tileCoords(TEX.GRAVEL);
    drawNoiseTile(ctx, tx, ty, ['#8c8784', '#726d6a', '#a19d9a', '#635f5c', '#98908a'], 99);
  }

  // GLASS (cutout frame + streak)
  {
    const [tx, ty] = tileCoords(TEX.GLASS);
    ctx.fillStyle = 'rgba(182, 232, 248, 0.28)';
    ctx.fillRect(tx * 16, ty * 16, 16, 16);
    ctx.fillStyle = '#c9eef9';
    ctx.fillRect(tx * 16, ty * 16, 16, 1);
    ctx.fillRect(tx * 16, ty * 16 + 15, 16, 1);
    ctx.fillRect(tx * 16, ty * 16, 1, 16);
    ctx.fillRect(tx * 16 + 15, ty * 16, 1, 16);
    // Diagonal reflection glint
    for (let i = 3; i <= 6; i++) {
      setPx(ctx, tx, ty, i, 9 - i, '#eefaff');
    }
    setPx(ctx, tx, ty, 11, 11, '#eefaff');
    setPx(ctx, tx, ty, 12, 10, '#eefaff');
  }

  // WATER (classic sparkling turquoise caustics)
  {
    const [tx, ty] = tileCoords(TEX.WATER);
    drawNoiseTile(ctx, tx, ty, ['#2571c9', '#2e80de', '#3b95ee', '#1f62b5', '#429ef5'], 111, 0.92);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(205, 240, 255, 0.58)' : 'rgba(130, 206, 255, 0.4)';
      ctx.fillRect(tx * 16 + ((i * 5) % 13), ty * 16 + ((i * 3) % 14), 3, 1);
    }
    setPx(ctx, tx, ty, 3, 5, 'rgba(255,255,255,0.65)');
    setPx(ctx, tx, ty, 11, 10, 'rgba(255,255,255,0.62)');
  }

  // ORE helper (beveled metallic/crystal flecks framed in carved dark stone)
  const drawOre = (tileIndex: number, flecks: string[], glint: string, seed: number) => {
    const [tx, ty] = tileCoords(tileIndex);
    drawNoiseTile(ctx, tx, ty, ['#82868c', '#787c82', '#8c9096', '#6f7378'], seed);
    const clusters: [number, number][][] = [
      [[2, 3], [3, 2], [3, 3], [4, 3], [3, 4]],
      [[10, 2], [11, 2], [10, 3], [11, 3], [12, 3]],
      [[7, 7], [8, 7], [7, 8], [8, 8], [9, 8]],
      [[3, 11], [4, 11], [5, 11], [4, 12]],
      [[11, 11], [12, 11], [11, 12], [12, 12]],
    ];
    for (const cluster of clusters) {
      // Subtle dark recess shadow below/right of vein
      for (const [x, y] of cluster) {
        if (y + 1 < 16) setPx(ctx, tx, ty, x, y + 1, 'rgba(0,0,0,0.28)');
        if (x + 1 < 16) setPx(ctx, tx, ty, x + 1, y, 'rgba(0,0,0,0.18)');
      }
      for (let i = 0; i < cluster.length; i++) {
        const [x, y] = cluster[i];
        setPx(ctx, tx, ty, x, y, i === 0 ? glint : flecks[i % flecks.length]);
      }
    }
  };

  drawOre(TEX.COAL_ORE, ['#232528', '#33363b', '#17181b'], '#4b5059', 121);
  drawOre(TEX.IRON_ORE, ['#d8b89b', '#b58d70', '#edd4bc'], '#fff2e2', 131);
  drawOre(TEX.GOLD_ORE, ['#f6d448', '#cfa123', '#ffeb85'], '#ffffd4', 141);
  drawOre(TEX.DIAMOND_ORE, ['#4be8f4', '#18b0c4', '#8ff8ff'], '#ffffff', 151);

  // PLANKS (rich warm oak grain + beveled horizontal seams)
  {
    const [tx, ty] = tileCoords(TEX.PLANKS);
    const rand = seededRand(161);
    for (let y = 0; y < 16; y++) {
      const seam = y % 4 === 0;
      const hi = y % 4 === 1;
      for (let x = 0; x < 16; x++) {
        if (seam) {
          setPx(ctx, tx, ty, x, y, '#6e4f28');
        } else if (hi && rand() > 0.25) {
          setPx(ctx, tx, ty, x, y, '#caa062');
        } else {
          const v = rand() > 0.65 ? '#be965a' : rand() > 0.3 ? '#b0874c' : '#a07840';
          setPx(ctx, tx, ty, x, y, v);
        }
      }
    }
    for (let y = 0; y < 16; y += 4) {
      const jointX = (y * 3 + 5) % 14 + 1;
      for (let dy = 1; dy < 4; dy++) {
        setPx(ctx, tx, ty, jointX, y + dy, '#6e4f28');
        if (jointX + 1 < 16) setPx(ctx, tx, ty, jointX + 1, y + dy, '#cca568');
      }
    }
  }

  // BRICKS (beveled terracotta clay masonry with subtle mortar shading)
  {
    const [tx, ty] = tileCoords(TEX.BRICKS);
    ctx.fillStyle = '#c9c2b8'; // mortar
    ctx.fillRect(tx * 16, ty * 16, 16, 16);
    const rand = seededRand(171);
    const reds = ['#9e4637', '#b05140', '#8d3c2f', '#a74c3c'];
    for (let row = 0; row < 4; row++) {
      const offset = row % 2 === 0 ? 0 : 4;
      for (let bx = -4; bx < 16; bx += 8) {
        const color = reds[Math.floor(rand() * reds.length)];
        for (let dy = 0; dy < 3; dy++) {
          for (let dx = 0; dx < 7; dx++) {
            const px = (bx + offset + dx + 16) % 16;
            const py = row * 4 + dy + 1;
            const shade = dy === 0 ? 'rgba(255,255,255,0.12)' : dy === 2 ? 'rgba(0,0,0,0.18)' : null;
            setPx(ctx, tx, ty, px, py, color);
            if (shade) {
              ctx.fillStyle = shade;
              ctx.fillRect(tx * 16 + px, ty * 16 + py, 1, 1);
            }
          }
        }
      }
    }
  }

  // SNOW
  {
    const [tx, ty] = tileCoords(TEX.SNOW);
    drawNoiseTile(ctx, tx, ty, ['#f3f8fc', '#e7eff7', '#ffffff', '#dce8f4'], 181);
  }

  // SNOW SIDE
  {
    const [tx, ty] = tileCoords(TEX.SNOW_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#876042', '#7a5539', '#946b4c', '#6e4c32'], 191);
    const rand = seededRand(192);
    for (let x = 0; x < 16; x++) {
      const depth = 3 + Math.floor(rand() * 3);
      for (let y = 0; y < depth; y++) {
        setPx(ctx, tx, ty, x, y, y === depth - 1 ? '#d7e6f5' : '#f4f9fd');
      }
    }
  }

  // ICE
  {
    const [tx, ty] = tileCoords(TEX.ICE);
    drawNoiseTile(ctx, tx, ty, ['#89c8f2', '#9cd4f7', '#7abcf0', '#aee0fc'], 201, 0.88);
    for (let i = 2; i < 12; i++) {
      setPx(ctx, tx, ty, i, 14 - i, '#e4f6ff');
    }
  }

  // CACTUS SIDE
  {
    const [tx, ty] = tileCoords(TEX.CACTUS_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#478a2f', '#529a38', '#3c7826'], 211);
    for (let y = 0; y < 16; y++) {
      setPx(ctx, tx, ty, 3, y, '#2f611d');
      setPx(ctx, tx, ty, 8, y, '#2f611d');
      setPx(ctx, tx, ty, 13, y, '#2f611d');
      if (y % 4 === 1) {
        setPx(ctx, tx, ty, 2, y, '#dce8a9');
        setPx(ctx, tx, ty, 10, y + 1, '#dce8a9');
      }
    }
  }

  // CACTUS TOP
  {
    const [tx, ty] = tileCoords(TEX.CACTUS_TOP);
    drawNoiseTile(ctx, tx, ty, ['#4d9434', '#5ba63f', '#3c7826'], 221);
    ctx.fillStyle = '#2d5c1a';
    ctx.fillRect(tx * 16 + 6, ty * 16 + 6, 4, 4);
  }

  // SPRUCE WOOD SIDE
  {
    const [tx, ty] = tileCoords(TEX.SPRUCE_WOOD_SIDE);
    const rand = seededRand(231);
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        setPx(ctx, tx, ty, x, y, x % 3 === 0 || rand() > 0.72 ? '#362314' : '#4a311e');
      }
    }
  }

  // SPRUCE WOOD TOP
  {
    const [tx, ty] = tileCoords(TEX.SPRUCE_WOOD_TOP);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const edge = Math.min(x, y, 15 - x, 15 - y);
        setPx(ctx, tx, ty, x, y, edge <= 1 ? '#362314' : edge % 2 === 0 ? '#8c6b45' : '#735636');
      }
    }
  }

  // SPRUCE LEAVES
  {
    const [tx, ty] = tileCoords(TEX.SPRUCE_LEAVES);
    const rand = seededRand(241);
    const pines = ['#234d32', '#2d613e', '#1c3e28', '#366e48'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.16) continue;
        setPx(ctx, tx, ty, x, y, pines[Math.floor(rand() * pines.length)]);
      }
    }
  }

  // BEDROCK
  {
    const [tx, ty] = tileCoords(TEX.BEDROCK);
    drawNoiseTile(ctx, tx, ty, ['#2b2c30', '#44464c', '#1c1d20', '#54575e', '#35373c'], 251);
  }

  // CRAFTING TABLE TOP (classic 3x3 crafting grid inlaid on warm planks)
  {
    const [tx, ty] = tileCoords(TEX.CRAFTING_TABLE_TOP);
    ctx.fillStyle = '#a67641';
    ctx.fillRect(tx * 16, ty * 16, 16, 16);
    ctx.fillStyle = '#634121';
    ctx.fillRect(tx * 16, ty * 16, 16, 1);
    ctx.fillRect(tx * 16, ty * 16 + 15, 16, 1);
    ctx.fillRect(tx * 16, ty * 16, 1, 16);
    ctx.fillRect(tx * 16 + 15, ty * 16, 1, 16);
    for (let gy = 0; gy < 3; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        ctx.fillStyle = '#c49658';
        ctx.fillRect(tx * 16 + 2 + gx * 4, ty * 16 + 2 + gy * 4, 3, 3);
        ctx.fillStyle = '#754d26';
        ctx.fillRect(tx * 16 + 1 + gx * 4, ty * 16 + 1 + gy * 4, 4, 1);
        ctx.fillRect(tx * 16 + 1 + gx * 4, ty * 16 + 1 + gy * 4, 1, 4);
      }
    }
  }

  // CRAFTING TABLE SIDE (wooden planks with dark framing + hanging saw)
  {
    const [tx, ty] = tileCoords(TEX.CRAFTING_TABLE_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#9e713c', '#8c6231', '#ad7e45'], 261);
    ctx.fillStyle = '#5c3c1e';
    ctx.fillRect(tx * 16, ty * 16, 16, 2);
    ctx.fillRect(tx * 16, ty * 16 + 14, 16, 2);
    ctx.fillStyle = '#b4bbc4'; // saw blade
    ctx.fillRect(tx * 16 + 4, ty * 16 + 5, 8, 4);
    ctx.fillStyle = '#6f4824'; // handle
    ctx.fillRect(tx * 16 + 10, ty * 16 + 4, 2, 2);
  }

  // CRAFTING TABLE FRONT (hammer & pliers)
  {
    const [tx, ty] = tileCoords(TEX.CRAFTING_TABLE_FRONT);
    drawNoiseTile(ctx, tx, ty, ['#a3753f', '#916634', '#b08249'], 262);
    ctx.fillStyle = '#5c3c1e';
    ctx.fillRect(tx * 16, ty * 16, 16, 2);
    ctx.fillRect(tx * 16, ty * 16 + 14, 16, 2);
    ctx.fillStyle = '#9aa1aa'; // hammer head
    ctx.fillRect(tx * 16 + 3, ty * 16 + 4, 5, 3);
    ctx.fillStyle = '#6f4824'; // hammer handle
    ctx.fillRect(tx * 16 + 5, ty * 16 + 7, 1, 6);
    ctx.fillStyle = '#707780'; // shears/pliers
    ctx.fillRect(tx * 16 + 10, ty * 16 + 5, 3, 6);
    ctx.fillStyle = '#b9c0c8';
    ctx.fillRect(tx * 16 + 11, ty * 16 + 4, 1, 3);
  }

  // FURNACE TOP & SIDE (chiseled cobblestone housing)
  const drawFurnaceShell = (tileIdx: number, seed: number) => {
    const [tx, ty] = tileCoords(tileIdx);
    drawNoiseTile(ctx, tx, ty, ['#6c7075', '#7b7f85', '#5e6267', '#84888e'], seed);
    ctx.fillStyle = '#474a4f';
    ctx.fillRect(tx * 16, ty * 16, 16, 1);
    ctx.fillRect(tx * 16, ty * 16 + 15, 16, 1);
    ctx.fillRect(tx * 16, ty * 16, 1, 16);
    ctx.fillRect(tx * 16 + 15, ty * 16, 1, 16);
  };
  drawFurnaceShell(TEX.FURNACE_TOP, 271);
  drawFurnaceShell(TEX.FURNACE_SIDE, 272);

  // FURNACE FRONT (idle)
  {
    drawFurnaceShell(TEX.FURNACE_FRONT, 273);
    const [tx, ty] = tileCoords(TEX.FURNACE_FRONT);
    ctx.fillStyle = '#25272b'; // top firebox slit
    ctx.fillRect(tx * 16 + 3, ty * 16 + 3, 10, 4);
    ctx.fillStyle = '#181a1d'; // bottom hearth arch
    ctx.fillRect(tx * 16 + 3, ty * 16 + 9, 10, 5);
    ctx.fillStyle = '#3c3f44';
    ctx.fillRect(tx * 16 + 2, ty * 16 + 8, 12, 1);
  }

  // FURNACE FRONT (lit — glowing embers & orange fire)
  {
    drawFurnaceShell(TEX.FURNACE_FRONT_LIT, 274);
    const [tx, ty] = tileCoords(TEX.FURNACE_FRONT_LIT);
    ctx.fillStyle = '#25272b';
    ctx.fillRect(tx * 16 + 3, ty * 16 + 3, 10, 4);
    ctx.fillStyle = '#ea580c'; // glowing hearth
    ctx.fillRect(tx * 16 + 3, ty * 16 + 9, 10, 5);
    ctx.fillStyle = '#facc15'; // flame core
    ctx.fillRect(tx * 16 + 4, ty * 16 + 10, 8, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(tx * 16 + 6, ty * 16 + 11, 4, 2);
  }

  // CHEST (warm banded wooden storage box with metal latch)
  const drawChestBase = (tileIdx: number, seed: number) => {
    const [tx, ty] = tileCoords(tileIdx);
    drawNoiseTile(ctx, tx, ty, ['#9e6f31', '#ab7b3b', '#8e6128'], seed);
    ctx.fillStyle = '#473014';
    ctx.fillRect(tx * 16, ty * 16, 16, 1);
    ctx.fillRect(tx * 16, ty * 16 + 15, 16, 1);
    ctx.fillRect(tx * 16, ty * 16, 1, 16);
    ctx.fillRect(tx * 16 + 15, ty * 16, 1, 16);
  };
  drawChestBase(TEX.CHEST_TOP, 281);
  drawChestBase(TEX.CHEST_SIDE, 282);
  {
    drawChestBase(TEX.CHEST_FRONT, 283);
    const [tx, ty] = tileCoords(TEX.CHEST_FRONT);
    ctx.fillStyle = '#38240e';
    ctx.fillRect(tx * 16, ty * 16 + 6, 16, 1);
    ctx.fillStyle = '#d4d8dd'; // silver latch
    ctx.fillRect(tx * 16 + 6, ty * 16 + 5, 4, 4);
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(tx * 16 + 7, ty * 16 + 7, 2, 1);
  }

  // TORCH (cutout stick + glowing flame tip)
  {
    const [tx, ty] = tileCoords(TEX.TORCH);
    ctx.fillStyle = '#7c562c';
    ctx.fillRect(tx * 16 + 7, ty * 16 + 7, 2, 9);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(tx * 16 + 6, ty * 16 + 4, 4, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(tx * 16 + 7, ty * 16 + 3, 2, 3);
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(tx * 16 + 7, ty * 16 + 4, 2, 1);
  }

  // LADDER (cutout wooden rails & rungs)
  {
    const [tx, ty] = tileCoords(TEX.LADDER);
    ctx.fillStyle = '#8b6232';
    ctx.fillRect(tx * 16 + 2, ty * 16, 2, 16);
    ctx.fillRect(tx * 16 + 12, ty * 16, 2, 16);
    for (const ry of [2, 6, 10, 14]) {
      ctx.fillStyle = '#b08448';
      ctx.fillRect(tx * 16 + 2, ty * 16 + ry, 12, 2);
    }
  }

  // DOOR (wooden paneled door with iron handle)
  {
    const [tx, ty] = tileCoords(TEX.DOOR);
    drawNoiseTile(ctx, tx, ty, ['#946635', '#875b2d', '#a1703c'], 291);
    ctx.fillStyle = '#57391a';
    ctx.fillRect(tx * 16, ty * 16, 16, 1);
    ctx.fillRect(tx * 16, ty * 16 + 15, 16, 1);
    ctx.fillRect(tx * 16, ty * 16, 1, 16);
    ctx.fillRect(tx * 16 + 15, ty * 16, 1, 16);
    // Upper window cutouts
    ctx.clearRect(tx * 16 + 3, ty * 16 + 3, 4, 4);
    ctx.clearRect(tx * 16 + 9, ty * 16 + 3, 4, 4);
    ctx.fillStyle = '#cbd5e1'; // handle
    ctx.fillRect(tx * 16 + 12, ty * 16 + 9, 2, 2);
  }

  // FENCE (cutout wooden posts & crossbars)
  {
    const [tx, ty] = tileCoords(TEX.FENCE);
    ctx.fillStyle = '#b08448';
    ctx.fillRect(tx * 16 + 6, ty * 16, 4, 16);
    ctx.fillRect(tx * 16, ty * 16 + 4, 16, 2);
    ctx.fillRect(tx * 16, ty * 16 + 10, 16, 2);
    ctx.fillStyle = '#755326';
    ctx.fillRect(tx * 16 + 6, ty * 16, 1, 16);
  }

  // TRAPDOOR (wooden grid hatch)
  {
    const [tx, ty] = tileCoords(TEX.TRAPDOOR);
    ctx.fillStyle = '#9e723d';
    ctx.fillRect(tx * 16, ty * 16, 16, 16);
    ctx.clearRect(tx * 16 + 3, ty * 16 + 3, 4, 4);
    ctx.clearRect(tx * 16 + 9, ty * 16 + 3, 4, 4);
    ctx.clearRect(tx * 16 + 3, ty * 16 + 9, 4, 4);
    ctx.clearRect(tx * 16 + 9, ty * 16 + 9, 4, 4);
    ctx.fillStyle = '#475569';
    ctx.fillRect(tx * 16 + 12, ty * 16 + 7, 2, 2);
  }

  // FARMLAND (dry tilled ridges)
  {
    const [tx, ty] = tileCoords(TEX.FARMLAND);
    drawNoiseTile(ctx, tx, ty, ['#7d5634', '#6d4829', '#8c623d'], 301);
    for (let y = 0; y < 16; y += 4) {
      ctx.fillStyle = '#57361c';
      ctx.fillRect(tx * 16, ty * 16 + y, 16, 1);
    }
  }

  // FARMLAND MOIST (dark irrigated soil ridges)
  {
    const [tx, ty] = tileCoords(TEX.FARMLAND_MOIST);
    drawNoiseTile(ctx, tx, ty, ['#4b2e16', '#3e2510', '#59371c'], 302);
    for (let y = 0; y < 16; y += 4) {
      ctx.fillStyle = '#2b1809';
      ctx.fillRect(tx * 16, ty * 16 + y, 16, 1);
    }
  }

  // WHEAT CROP (cutout golden-green stalks)
  {
    const [tx, ty] = tileCoords(TEX.WHEAT_CROP);
    for (const x of [2, 5, 8, 11, 13]) {
      ctx.fillStyle = '#6b942b';
      ctx.fillRect(tx * 16 + x, ty * 16 + 6, 2, 10);
      ctx.fillStyle = '#d9b532';
      ctx.fillRect(tx * 16 + x, ty * 16 + 2, 2, 5);
      ctx.fillStyle = '#f2d963';
      ctx.fillRect(tx * 16 + x, ty * 16 + 1, 1, 2);
    }
  }

  // CARROT CROP (cutout leafy tops + orange tips)
  {
    const [tx, ty] = tileCoords(TEX.CARROT_CROP);
    for (const x of [2, 6, 10, 13]) {
      ctx.fillStyle = '#4f9e2b';
      ctx.fillRect(tx * 16 + x, ty * 16 + 8, 2, 6);
      ctx.fillStyle = '#65bd3c';
      ctx.fillRect(tx * 16 + x - 1, ty * 16 + 9, 4, 2);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(tx * 16 + x, ty * 16 + 13, 2, 3);
    }
  }

  // POTATO CROP (cutout bushy stems + potato peeks)
  {
    const [tx, ty] = tileCoords(TEX.POTATO_CROP);
    for (const x of [2, 6, 10, 13]) {
      ctx.fillStyle = '#3f8726';
      ctx.fillRect(tx * 16 + x, ty * 16 + 8, 2, 6);
      ctx.fillStyle = '#5ca632';
      ctx.fillRect(tx * 16 + x - 1, ty * 16 + 10, 4, 2);
      ctx.fillStyle = '#c2a061';
      ctx.fillRect(tx * 16 + x, ty * 16 + 14, 2, 2);
    }
  }

  // BEETROOT CROP (cutout dark leaves + crimson roots)
  {
    const [tx, ty] = tileCoords(TEX.BEETROOT_CROP);
    for (const x of [2, 6, 10, 13]) {
      ctx.fillStyle = '#438227';
      ctx.fillRect(tx * 16 + x, ty * 16 + 7, 2, 6);
      ctx.fillStyle = '#9b2242';
      ctx.fillRect(tx * 16 + x - 1, ty * 16 + 13, 3, 3);
    }
  }

  // SUGAR CANE (tall bamboo-like green stalks)
  {
    const [tx, ty] = tileCoords(TEX.SUGAR_CANE);
    for (const x of [2, 7, 12]) {
      ctx.fillStyle = '#70b844';
      ctx.fillRect(tx * 16 + x, ty * 16, 2, 16);
      ctx.fillStyle = '#9ad468';
      ctx.fillRect(tx * 16 + x, ty * 16 + 4, 2, 1);
      ctx.fillRect(tx * 16 + x, ty * 16 + 10, 2, 1);
      ctx.fillStyle = '#4c8a28';
      ctx.fillRect(tx * 16 + x - 1, ty * 16 + 7, 4, 1);
    }
  }

  // PUMPKIN TOP & SIDE
  {
    const [tx, ty] = tileCoords(TEX.PUMPKIN_TOP);
    drawNoiseTile(ctx, tx, ty, ['#d97706', '#c26504', '#e88b1e'], 309);
    ctx.fillStyle = '#5c4121';
    ctx.fillRect(tx * 16 + 7, ty * 16 + 7, 2, 2);
  }
  {
    const [tx, ty] = tileCoords(TEX.PUMPKIN_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#e07a0b', '#cc6b04', '#ed8e1c'], 310);
    for (const x of [0, 4, 8, 12]) {
      ctx.fillStyle = '#a85100';
      ctx.fillRect(tx * 16 + x, ty * 16, 1, 16);
    }
  }

  // MELON SIDE & TOP
  {
    const [tx, ty] = tileCoords(TEX.MELON_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#74a82a', '#659622', '#82b535'], 311);
    for (const x of [1, 5, 9, 13]) {
      ctx.fillStyle = '#3f6212';
      ctx.fillRect(tx * 16 + x, ty * 16, 2, 16);
    }
  }
  {
    const [tx, ty] = tileCoords(TEX.MELON_TOP);
    drawNoiseTile(ctx, tx, ty, ['#659622', '#74a82a', '#527d19'], 312);
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(tx * 16 + 6, ty * 16 + 6, 4, 4);
  }

  // HAY BALE SIDE & TOP
  {
    const [tx, ty] = tileCoords(TEX.HAY_BALE_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#d6b032', '#c29c25', '#e3c146'], 313);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(tx * 16, ty * 16 + 4, 16, 2);
    ctx.fillRect(tx * 16, ty * 16 + 11, 16, 2);
  }
  {
    const [tx, ty] = tileCoords(TEX.HAY_BALE_TOP);
    drawNoiseTile(ctx, tx, ty, ['#d6b032', '#c29c25', '#e3c146'], 314);
  }

  // BOOKSHELF (wooden frame + colorful book spines)
  {
    const [tx, ty] = tileCoords(TEX.BOOKSHELF);
    drawNoiseTile(ctx, tx, ty, ['#a3753f', '#8f6231'], 315);
    ctx.fillStyle = '#291e14';
    ctx.fillRect(tx * 16 + 1, ty * 16 + 2, 14, 5);
    ctx.fillRect(tx * 16 + 1, ty * 16 + 9, 14, 5);
    const colors = ['#dc2626', '#2563eb', '#16a34a', '#eab308', '#9333ea', '#e2e8f0'];
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = colors[i];
      ctx.fillRect(tx * 16 + 2 + i * 2, ty * 16 + 2, 2, 5);
      ctx.fillStyle = colors[(i + 3) % colors.length];
      ctx.fillRect(tx * 16 + 2 + i * 2, ty * 16 + 9, 2, 5);
    }
  }

  // SANDSTONE
  {
    const [tx, ty] = tileCoords(TEX.SANDSTONE);
    drawNoiseTile(ctx, tx, ty, ['#dfd19e', '#d4c38a', '#e8dca9'], 316);
    ctx.fillStyle = '#c4b178';
    ctx.fillRect(tx * 16, ty * 16 + 3, 16, 1);
    ctx.fillRect(tx * 16, ty * 16 + 10, 16, 1);
  }

  // TERRACOTTA (warm savanna clay)
  {
    const [tx, ty] = tileCoords(TEX.TERRACOTTA);
    drawNoiseTile(ctx, tx, ty, ['#b56343', '#a65738', '#c26f4e', '#9c5134'], 317);
  }

  // PATH BLOCK (compacted golden dirt path)
  {
    const [tx, ty] = tileCoords(TEX.PATH_BLOCK);
    drawNoiseTile(ctx, tx, ty, ['#b89659', '#ab894c', '#c4a366', '#9e7c42'], 318);
  }

  // BED BLOCK (classic red blanket + white pillow)
  {
    const [tx, ty] = tileCoords(TEX.BED_BLOCK);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(tx * 16, ty * 16, 16, 16);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(tx * 16, ty * 16 + 11, 16, 5);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(tx * 16 + 1, ty * 16 + 1, 14, 5);
  }

  // BELL BLOCK (golden village bell)
  {
    const [tx, ty] = tileCoords(TEX.BELL_BLOCK);
    ctx.fillStyle = '#5c3c1e';
    ctx.fillRect(tx * 16, ty * 16, 16, 3);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(tx * 16 + 3, ty * 16 + 3, 10, 9);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(tx * 16 + 2, ty * 16 + 11, 12, 3);
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(tx * 16 + 6, ty * 16 + 14, 4, 2);
  }

  // GLOWSTONE (bright warm lantern block)
  {
    const [tx, ty] = tileCoords(TEX.GLOWSTONE);
    drawNoiseTile(ctx, tx, ty, ['#fde047', '#facc15', '#fef08a', '#ca8a04', '#a16207'], 321);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));
  texture.needsUpdate = true;

  // Generate crisp 2D isometric-like block thumbnails for HUD Hotbar & Inventory
  const iconDataUrls: Record<number, string> = {};
  const iconCanvas = document.createElement('canvas');
  iconCanvas.width = 32;
  iconCanvas.height = 32;
  const ictx = iconCanvas.getContext('2d')!;
  ictx.imageSmoothingEnabled = false;

  for (const key of Object.keys(BLOCK_DEFS)) {
    const id = Number(key) as BlockType;
    if (id === BlockType.AIR) continue;
    const def = BLOCK_DEFS[id];
    ictx.clearRect(0, 0, 32, 32);

    const drawTile = (
      tileIdx: number,
      shade: number,
      transform: [number, number, number, number, number, number],
    ) => {
      const [sx, sy] = tileCoords(tileIdx);
      ictx.save();
      ictx.transform(...transform);
      ictx.drawImage(canvas, sx * 16, sy * 16, 16, 16, 0, 0, 16, 16);
      if (shade < 1) {
        ictx.fillStyle = `rgba(0,0,0,${(1 - shade).toFixed(2)})`;
        ictx.fillRect(0, 0, 16, 16);
      }
      ictx.restore();
    };

    // Isometric cube projection using 3 skewed affine quads
    const leftTile = def.textures.front ?? def.textures.side;
    drawTile(def.textures.top, 1.0, [0.875, -0.4375, 0.875, 0.4375, 2, 9]);
    drawTile(leftTile, 0.86, [0.875, 0.4375, 0, 0.9375, 2, 9]);
    drawTile(def.textures.side, 0.65, [0.875, -0.4375, 0, 0.9375, 16, 16]);

    iconDataUrls[id] = iconCanvas.toDataURL('image/png');
  }

  // Generate crisp 16x16 upscaled pixel-art icons for every non-block item & tool
  const pxCanvas = document.createElement('canvas');
  pxCanvas.width = 16;
  pxCanvas.height = 16;
  const pctx = pxCanvas.getContext('2d')!;
  pctx.imageSmoothingEnabled = false;

  const p = (x: number, y: number, w: number, h: number, c: string) => {
    pctx.fillStyle = c;
    pctx.fillRect(x, y, w, h);
  };

  const itemPixelCanvases: Record<number, HTMLCanvasElement> = {};
  const clonePxCanvas = (): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const cctx = c.getContext('2d')!;
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(pxCanvas, 0, 0);
    return c;
  };

  const drawToolIcon = (
    kind: 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe',
    head: string,
    shade: string,
    highlight: string,
    outline: string,
  ) => {
    pctx.clearRect(0, 0, 16, 16);
    const wood = '#9e6b36';
    const woodHi = '#bd874b';
    const woodDark = '#5c3c1b';
    if (kind === 'pickaxe') {
      for (let i = 0; i < 9; i++) {
        p(2 + i, 13 - i, 2, 2, i % 3 === 0 ? woodDark : i % 3 === 1 ? wood : woodHi);
      }
      p(4, 1, 8, 1, outline);
      p(3, 2, 10, 2, head);
      p(5, 2, 5, 1, highlight);
      p(11, 3, 2, 3, head);
      p(12, 4, 2, 3, head);
      p(12, 7, 2, 2, shade);
      p(13, 8, 1, 1, outline);
      p(2, 3, 2, 2, shade);
      p(2, 4, 1, 1, outline);
      p(9, 4, 2, 2, shade);
    } else if (kind === 'axe') {
      for (let i = 0; i < 9; i++) {
        p(2 + i, 13 - i, 2, 2, i % 3 === 0 ? woodDark : i % 3 === 1 ? wood : woodHi);
      }
      p(5, 1, 6, 1, outline);
      p(5, 2, 7, 2, head);
      p(7, 2, 3, 1, highlight);
      p(6, 4, 6, 4, head);
      p(10, 4, 2, 3, highlight);
      p(9, 7, 4, 2, shade);
      p(12, 6, 1, 3, outline);
      p(5, 3, 2, 2, shade);
    } else if (kind === 'shovel') {
      for (let i = 0; i < 9; i++) {
        p(2 + i, 13 - i, 2, 2, i % 3 === 0 ? woodDark : i % 3 === 1 ? wood : woodHi);
      }
      p(10, 1, 4, 1, outline);
      p(9, 2, 5, 4, head);
      p(10, 2, 2, 2, highlight);
      p(8, 3, 2, 4, shade);
      p(11, 6, 2, 1, outline);
      p(14, 2, 1, 3, outline);
    } else if (kind === 'hoe') {
      for (let i = 0; i < 9; i++) {
        p(2 + i, 13 - i, 2, 2, i % 3 === 0 ? woodDark : i % 3 === 1 ? wood : woodHi);
      }
      p(5, 1, 8, 1, outline);
      p(5, 2, 8, 2, head);
      p(7, 2, 4, 1, highlight);
      p(11, 4, 2, 2, shade);
      p(13, 2, 1, 3, outline);
      p(5, 3, 2, 1, shade);
    } else {
      // Classic beveled pixel-art sword with crossguard, pommel, and glint edge
      p(1, 13, 3, 2, woodDark);
      p(1, 13, 2, 1, shade);
      p(3, 11, 2, 2, wood);
      p(3, 8, 5, 2, shade);
      p(6, 8, 2, 5, shade);
      p(4, 9, 3, 1, highlight);
      p(6, 10, 1, 2, highlight);
      for (let i = 0; i < 7; i++) {
        p(6 + i, 8 - i, 2, 2, head);
        p(6 + i, 7 - i, 1, 1, highlight);
        p(7 + i, 8 - i, 1, 1, shade);
      }
      p(12, 1, 3, 2, highlight);
      p(14, 0, 1, 1, outline);
      p(13, 1, 1, 1, '#ffffff');
    }
  };

  for (const key of Object.keys(ITEM_DEFS)) {
    const id = Number(key) as ItemType;
    const def = ITEM_DEFS[id];
    pctx.clearRect(0, 0, 16, 16);

    if (
      def.toolKind === 'pickaxe' ||
      def.toolKind === 'axe' ||
      def.toolKind === 'shovel' ||
      def.toolKind === 'sword' ||
      def.toolKind === 'hoe'
    ) {
      const [shade, highlight, outline] =
        def.toolTier === 'diamond'
          ? ['#168f9e', '#8af8ff', '#0b4f59']
          : def.toolTier === 'gold'
            ? ['#b88310', '#fff099', '#6e4904']
            : def.toolTier === 'iron'
              ? ['#8594a6', '#f1f5f9', '#475569']
              : def.toolTier === 'stone'
                ? ['#52525b', '#a8adb5', '#2c2f36']
                : ['#66421d', '#c99b62', '#3d250f'];
      drawToolIcon(def.toolKind, def.mapColor, shade, highlight, outline);
    } else if (id === ItemType.STICK) {
      for (let i = 0; i < 10; i++) p(3 + i, 12 - i, 2, 2, i % 2 === 0 ? '#a67641' : '#7a5228');
    } else if (id === ItemType.COAL) {
      p(4, 4, 8, 8, '#1f2328');
      p(5, 3, 6, 10, '#2c3138');
      p(5, 5, 2, 2, '#4b5563');
    } else if (id === ItemType.RAW_IRON || id === ItemType.RAW_GOLD) {
      const c1 = id === ItemType.RAW_IRON ? '#d4b49a' : '#f5cf47';
      const c2 = id === ItemType.RAW_IRON ? '#9c785c' : '#b88b16';
      p(4, 5, 8, 6, c2);
      p(5, 4, 6, 8, c1);
      p(6, 5, 2, 2, '#fef9c3');
    } else if (id === ItemType.IRON_INGOT || id === ItemType.GOLD_INGOT) {
      const c1 = id === ItemType.IRON_INGOT ? '#e2e8f0' : '#fde047';
      const c2 = id === ItemType.IRON_INGOT ? '#94a3b8' : '#ca8a04';
      p(2, 8, 12, 4, c2);
      p(4, 6, 8, 3, c1);
      p(3, 7, 10, 2, c1);
    } else if (id === ItemType.DIAMOND) {
      p(5, 3, 6, 2, '#22d3ee');
      p(3, 5, 10, 6, '#06b6d4');
      p(5, 11, 6, 2, '#0891b2');
      p(5, 5, 4, 3, '#a5f3fc');
      p(6, 6, 2, 1, '#ffffff');
    } else if (id === ItemType.BOW) {
      p(8, 2, 2, 2, '#8c5f2f');
      p(10, 4, 2, 3, '#8c5f2f');
      p(11, 7, 2, 2, '#8c5f2f');
      p(10, 9, 2, 3, '#8c5f2f');
      p(8, 12, 2, 2, '#8c5f2f');
      p(7, 3, 1, 10, '#e5e7eb'); // bowstring
    } else if (id === ItemType.ARROW) {
      for (let i = 0; i < 9; i++) p(3 + i, 12 - i, 1, 1, '#8c6231');
      p(10, 2, 3, 2, '#cbd5e1');
      p(11, 3, 2, 2, '#94a3b8');
      p(2, 11, 3, 3, '#f8fafc');
    } else if (id === ItemType.RAW_FOOD || id === ItemType.COOKED_FOOD) {
      const meat = id === ItemType.RAW_FOOD ? '#d9534f' : '#854d27';
      const fat = id === ItemType.RAW_FOOD ? '#fca5a5' : '#b45309';
      p(3, 6, 10, 6, meat);
      p(4, 5, 8, 2, fat);
      p(10, 5, 3, 3, '#f8fafc'); // bone tip
    } else if (id === ItemType.STRING) {
      p(3, 6, 10, 1, '#f3f4f6');
      p(4, 7, 2, 2, '#d1d5db');
      p(6, 8, 6, 1, '#f3f4f6');
      p(9, 9, 3, 2, '#d1d5db');
    } else if (id === ItemType.FLINT) {
      p(5, 3, 6, 10, '#334155');
      p(4, 6, 8, 6, '#1e293b');
      p(6, 4, 2, 3, '#64748b');
    } else if (id === ItemType.FEATHER) {
      for (let i = 0; i < 9; i++) p(4 + i, 12 - i, 2, 2, '#f8fafc');
      p(3, 12, 2, 2, '#cbd5e1');
    } else if (id === ItemType.BUCKET || id === ItemType.MILK_BUCKET) {
      p(4, 5, 8, 8, '#cbd5e1');
      p(5, 6, 6, 6, '#94a3b8');
      p(5, 5, 6, 2, id === ItemType.MILK_BUCKET ? '#ffffff' : '#334155');
      p(4, 4, 8, 1, '#e2e8f0');
      p(6, 13, 4, 1, '#64748b');
    } else if (id === ItemType.SHEARS) {
      p(3, 9, 4, 4, '#ef4444');
      p(9, 9, 4, 4, '#ef4444');
      p(4, 10, 2, 2, '#0f172a');
      p(10, 10, 2, 2, '#0f172a');
      p(5, 5, 3, 5, '#cbd5e1');
      p(8, 5, 3, 5, '#e2e8f0');
      p(7, 7, 2, 2, '#64748b');
    } else if (id === ItemType.WOOL) {
      p(3, 3, 10, 10, '#f1f5f9');
      p(4, 4, 8, 8, '#e2e8f0');
      p(5, 5, 3, 3, '#ffffff');
      p(9, 8, 2, 3, '#cbd5e1');
    } else if (id === ItemType.RAW_BEEF || id === ItemType.COOKED_BEEF) {
      const main = id === ItemType.RAW_BEEF ? '#dc2626' : '#6c3820';
      const trim = id === ItemType.RAW_BEEF ? '#fca5a5' : '#9a5a32';
      p(3, 5, 10, 6, main);
      p(4, 4, 8, 2, main);
      p(5, 6, 5, 2, trim);
      p(9, 8, 3, 2, trim);
    } else if (id === ItemType.LEATHER) {
      p(3, 4, 10, 8, '#9c5a2d');
      p(4, 3, 8, 10, '#b06a38');
      p(5, 5, 6, 6, '#7d4420');
    } else if (id === ItemType.RAW_PORKCHOP || id === ItemType.COOKED_PORKCHOP) {
      const main = id === ItemType.RAW_PORKCHOP ? '#f48fa0' : '#b87246';
      const edge = id === ItemType.RAW_PORKCHOP ? '#e06076' : '#854d27';
      p(3, 5, 10, 7, edge);
      p(4, 6, 8, 5, main);
      p(5, 7, 3, 2, '#fef2f2');
    } else if (id === ItemType.RAW_CHICKEN || id === ItemType.COOKED_CHICKEN) {
      const main = id === ItemType.RAW_CHICKEN ? '#f3bcae' : '#c27b38';
      p(5, 4, 7, 6, main);
      p(4, 5, 8, 5, main);
      p(3, 10, 3, 2, '#f8fafc');
      p(2, 11, 2, 2, '#e2e8f0');
    } else if (id === ItemType.EGG) {
      p(5, 3, 6, 10, '#f3efe0');
      p(4, 5, 8, 6, '#e7e1cb');
      p(6, 5, 2, 3, '#ffffff');
    } else if (id === ItemType.BONE) {
      for (let i = 0; i < 8; i++) p(4 + i, 11 - i, 2, 2, '#e7e5e4');
      p(3, 11, 3, 3, '#f5f5f4');
      p(10, 3, 3, 3, '#f5f5f4');
    } else if (id === ItemType.FISH) {
      p(4, 6, 8, 4, '#5fa8bd');
      p(6, 5, 4, 6, '#7bc4d9');
      p(12, 5, 2, 6, '#48889c');
      p(5, 7, 1, 1, '#0f172a');
    } else if (id === ItemType.ENDER_PEARL) {
      p(4, 4, 8, 8, '#0f766e');
      p(5, 3, 6, 10, '#0d9488');
      p(3, 5, 10, 6, '#0d9488');
      p(5, 5, 3, 3, '#5eead4');
    } else if (id === ItemType.ROTTEN_FLESH) {
      p(3, 5, 10, 6, '#7c3f26');
      p(4, 6, 4, 2, '#65a30d');
      p(9, 8, 3, 2, '#451a03');
    } else if (id === ItemType.GUNPOWDER) {
      p(4, 7, 8, 5, '#52525b');
      p(5, 5, 6, 3, '#71717a');
      p(6, 8, 2, 2, '#a1a1aa');
      p(9, 10, 2, 1, '#3f3f46');
    } else if (id === ItemType.SPIDER_EYE) {
      p(4, 4, 8, 8, '#881337');
      p(5, 5, 6, 6, '#dc2626');
      p(6, 6, 2, 2, '#fda4af');
    } else if (id === ItemType.EMERALD) {
      p(5, 2, 6, 12, '#059669');
      p(4, 4, 8, 8, '#10b981');
      p(6, 4, 3, 5, '#6ee7b7');
      p(6, 4, 1, 2, '#ecfdf5');
    } else if (id === ItemType.WHEAT_SEEDS || id === ItemType.BEETROOT_SEEDS || id === ItemType.MELON_SEEDS || id === ItemType.PUMPKIN_SEEDS) {
      const c =
        id === ItemType.WHEAT_SEEDS
          ? '#84cc16'
          : id === ItemType.BEETROOT_SEEDS
            ? '#a38968'
            : id === ItemType.MELON_SEEDS
              ? '#3f3f46'
              : '#fde68a';
      p(4, 6, 3, 3, c);
      p(9, 4, 3, 3, c);
      p(6, 10, 3, 3, c);
      p(10, 9, 2, 3, c);
    } else if (id === ItemType.WHEAT) {
      for (let i = 0; i < 9; i++) p(3 + i, 12 - i, 2, 2, '#d4ab2e');
      p(8, 3, 3, 4, '#facc15');
      p(5, 6, 3, 4, '#facc15');
    } else if (id === ItemType.BREAD) {
      p(3, 6, 10, 5, '#92400e');
      p(4, 5, 8, 5, '#d97706');
      p(5, 6, 6, 2, '#f59e0b');
    } else if (id === ItemType.CARROT) {
      p(9, 2, 4, 3, '#22c55e');
      for (let i = 0; i < 7; i++) p(3 + i, 11 - i, 3, 3, i % 2 === 0 ? '#f97316' : '#ea580c');
    } else if (id === ItemType.POTATO) {
      p(4, 5, 8, 6, '#a16207');
      p(5, 4, 6, 8, '#d4b477');
      p(6, 6, 2, 1, '#926d35');
    } else if (id === ItemType.BEETROOT) {
      p(6, 2, 4, 3, '#22c55e');
      p(4, 5, 8, 7, '#881337');
      p(5, 6, 6, 5, '#be123c');
    } else if (id === ItemType.MELON_SLICE) {
      p(3, 9, 10, 3, '#16a34a');
      p(4, 5, 8, 4, '#ef4444');
      p(5, 6, 1, 1, '#18181b');
      p(9, 7, 1, 1, '#18181b');
    } else if (id === ItemType.PAPER) {
      p(3, 3, 10, 10, '#f8fafc');
      p(5, 5, 6, 1, '#cbd5e1');
      p(5, 8, 6, 1, '#cbd5e1');
    } else if (id === ItemType.BOOK || id === ItemType.ENCHANTED_BOOK) {
      const cover = id === ItemType.ENCHANTED_BOOK ? '#9333ea' : '#7c4a2d';
      p(3, 3, 10, 10, cover);
      p(4, 4, 8, 8, id === ItemType.ENCHANTED_BOOK ? '#c084fc' : '#9a5d3a');
      p(5, 11, 7, 2, '#f8fafc');
      if (id === ItemType.ENCHANTED_BOOK) p(6, 6, 4, 2, '#fef08a');
    } else if (id === ItemType.FISHING_ROD) {
      for (let i = 0; i < 8; i++) p(3 + i, 12 - i, 2, 2, '#8d6535');
      p(11, 4, 1, 8, '#e5e7eb');
      p(10, 11, 3, 1, '#cbd5e1');
    } else if (id === ItemType.IRON_HELMET || id === ItemType.DIAMOND_HELMET) {
      const c = id === ItemType.DIAMOND_HELMET ? '#38bdf8' : '#cbd5e1';
      p(3, 4, 10, 5, c);
      p(3, 9, 3, 3, c);
      p(10, 9, 3, 3, c);
      p(5, 5, 3, 2, '#ffffff');
    } else if (id === ItemType.IRON_CHESTPLATE || id === ItemType.DIAMOND_CHESTPLATE) {
      const c = id === ItemType.DIAMOND_CHESTPLATE ? '#38bdf8' : '#cbd5e1';
      p(2, 3, 4, 5, c);
      p(10, 3, 4, 5, c);
      p(4, 4, 8, 9, c);
      p(6, 4, 4, 2, '#0f172a');
    } else if (id === ItemType.REDSTONE || id === ItemType.LAPIS_LAZULI) {
      const c1 = id === ItemType.REDSTONE ? '#ef4444' : '#3b82f6';
      const c2 = id === ItemType.REDSTONE ? '#991b1b' : '#1d4ed8';
      p(4, 5, 8, 7, c2);
      p(5, 4, 6, 7, c1);
      p(6, 5, 2, 2, '#fef9c3');
    }

    itemPixelCanvases[id] = clonePxCanvas();
    ictx.clearRect(0, 0, 32, 32);
    ictx.drawImage(pxCanvas, 0, 0, 32, 32);
    iconDataUrls[id] = iconCanvas.toDataURL('image/png');
  }

  return {
    texture,
    canvas,
    iconDataUrls,
    itemPixelCanvases,
    dispose: () => texture.dispose(),
  };
}

// 10-stage classic Minecraft pixelated destruction crack overlays
export function createCrackTextures(): THREE.CanvasTexture[] {
  const stages: THREE.CanvasTexture[] = [];
  const crackBranches: [number, number][][] = [
    [[7, 7], [8, 7], [8, 8]],
    [[7, 8], [6, 9], [5, 9]],
    [[8, 6], [9, 5], [10, 4]],
    [[6, 7], [5, 6], [4, 5], [3, 5]],
    [[9, 8], [10, 9], [11, 10], [12, 10]],
    [[7, 6], [7, 4], [6, 3], [5, 2]],
    [[8, 9], [8, 11], [9, 12], [9, 14]],
    [[5, 10], [3, 11], [2, 12], [1, 13]],
    [[10, 4], [12, 3], [13, 2], [14, 1]],
    [[4, 5], [2, 4], [1, 3], [11, 11], [13, 12], [14, 14], [6, 13], [4, 14]],
  ];

  for (let s = 0; s < 10; s++) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, 16, 16);

    for (let b = 0; b <= s; b++) {
      const pts = crackBranches[b];
      for (const [x, y] of pts) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
        ctx.fillRect(x, y, 1, 1);
        if (s >= 5) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
          if (x + 1 < 16) ctx.fillRect(x + 1, y, 1, 1);
        }
        if (s >= 8 && y + 1 < 16) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
          ctx.fillRect(x, y + 1, 1, 1);
        }
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    stages.push(tex);
  }
  return stages;
}


import * as THREE from 'three';
import { BLOCK_DEFS, TEX } from './blocks';
import { BlockType } from './types';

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
  dispose: () => void;
}

export function createVoxelTextureAtlas(maxAnisotropy = 4): VoxelTextureAtlas {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  // GRASS TOP
  {
    const [tx, ty] = tileCoords(TEX.GRASS_TOP);
    drawNoiseTile(ctx, tx, ty, ['#5ca632', '#64b239', '#52992c', '#71bc44', '#4d8f28'], 11);
  }

  // DIRT
  {
    const [tx, ty] = tileCoords(TEX.DIRT);
    drawNoiseTile(ctx, tx, ty, ['#876042', '#7a5539', '#946b4c', '#6e4c32', '#9c7352'], 22);
    const rand = seededRand(23);
    for (let i = 0; i < 12; i++) {
      setPx(ctx, tx, ty, Math.floor(rand() * 16), Math.floor(rand() * 16), '#62412b');
    }
  }

  // GRASS SIDE
  {
    const [tx, ty] = tileCoords(TEX.GRASS_SIDE);
    drawNoiseTile(ctx, tx, ty, ['#876042', '#7a5539', '#946b4c', '#6e4c32'], 33);
    const rand = seededRand(34);
    for (let x = 0; x < 16; x++) {
      const overhang = 2 + Math.floor(rand() * 3);
      for (let y = 0; y < overhang; y++) {
        const g = y === 0 ? '#72bd45' : y === overhang - 1 ? '#4a8a26' : '#5ca632';
        setPx(ctx, tx, ty, x, y, g);
      }
      setPx(ctx, tx, ty, x, overhang, 'rgba(0,0,0,0.2)');
    }
  }

  // STONE
  {
    const [tx, ty] = tileCoords(TEX.STONE);
    drawNoiseTile(ctx, tx, ty, ['#82868c', '#787c82', '#8c9096', '#6f7378'], 44);
    const rand = seededRand(45);
    for (let i = 0; i < 6; i++) {
      const sx = Math.floor(rand() * 12);
      const sy = Math.floor(rand() * 15);
      for (let k = 0; k < 4; k++) {
        setPx(ctx, tx, ty, sx + k, sy, '#63676d');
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

  // WATER
  {
    const [tx, ty] = tileCoords(TEX.WATER);
    drawNoiseTile(ctx, tx, ty, ['#2874cc', '#2e80de', '#368ce8', '#2265b8'], 111, 0.92);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(170, 224, 255, 0.45)';
      ctx.fillRect(tx * 16 + ((i * 5) % 13), ty * 16 + ((i * 3) % 14), 3, 1);
    }
  }

  // ORE helper
  const drawOre = (tileIndex: number, flecks: string[], seed: number) => {
    const [tx, ty] = tileCoords(tileIndex);
    drawNoiseTile(ctx, tx, ty, ['#82868c', '#787c82', '#8c9096', '#6f7378'], seed);
    const spots = [
      [3, 3], [4, 3], [3, 4],
      [10, 2], [11, 3], [11, 2],
      [7, 7], [8, 7], [8, 8],
      [3, 11], [4, 11], [4, 12],
      [11, 11], [12, 12], [12, 11],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [x, y] = spots[i];
      setPx(ctx, tx, ty, x, y, flecks[i % flecks.length]);
    }
  };

  drawOre(TEX.COAL_ORE, ['#232528', '#33363b', '#191a1c'], 121);
  drawOre(TEX.IRON_ORE, ['#d8b89b', '#b58d70', '#edd4bc'], 131);
  drawOre(TEX.GOLD_ORE, ['#f6d448', '#cfa123', '#fff09c'], 141);
  drawOre(TEX.DIAMOND_ORE, ['#4be8f4', '#26b8c9', '#b8fbff'], 151);

  // PLANKS
  {
    const [tx, ty] = tileCoords(TEX.PLANKS);
    const rand = seededRand(161);
    for (let y = 0; y < 16; y++) {
      const seam = y % 4 === 0;
      for (let x = 0; x < 16; x++) {
        if (seam) {
          setPx(ctx, tx, ty, x, y, '#7f5e32');
        } else {
          const v = rand() > 0.6 ? '#be965a' : rand() > 0.3 ? '#b0874c' : '#a47d44';
          setPx(ctx, tx, ty, x, y, v);
        }
      }
    }
    for (let y = 0; y < 16; y += 4) {
      const jointX = (y * 3 + 5) % 14 + 1;
      for (let dy = 1; dy < 4; dy++) {
        setPx(ctx, tx, ty, jointX, y + dy, '#7f5e32');
      }
    }
  }

  // BRICKS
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
            setPx(ctx, tx, ty, px, py, color);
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
    // Top face
    drawTile(def.textures.top, 1.0, [0.875, -0.4375, 0.875, 0.4375, 2, 9]);
    // Left face
    drawTile(def.textures.side, 0.82, [0.875, 0.4375, 0, 0.9375, 2, 9]);
    // Right face
    drawTile(def.textures.side, 0.65, [0.875, -0.4375, 0, 0.9375, 16, 16]);

    iconDataUrls[id] = iconCanvas.toDataURL('image/png');
  }

  return {
    texture,
    canvas,
    iconDataUrls,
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


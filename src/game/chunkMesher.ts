import * as THREE from 'three';
import { getBlockDef } from './blocks';
import { getWaterColorForDepth } from './graphicsConfig';
import { ATLAS_GRID } from './textures';
import { BlockType } from './types';
import { CHUNK_SIZE, SEA_LEVEL, WORLD_HEIGHT, WorldData } from './worldData';

interface FaceDef {
  dir: [number, number, number];
  corners: [number, number, number][];
  uvOrder: [number, number][];
  shade: number;
  sideKey: 'top' | 'bottom' | 'side';
}

// Counter-clockwise winding facing outward along `dir`
const FACES: FaceDef[] = [
  {
    // +Y top
    dir: [0, 1, 0],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 1.0,
    sideKey: 'top',
  },
  {
    // -Y bottom
    dir: [0, -1, 0],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.56,
    sideKey: 'bottom',
  },
  {
    // +X east
    dir: [1, 0, 0],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.84,
    sideKey: 'side',
  },
  {
    // -X west
    dir: [-1, 0, 0],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.78,
    sideKey: 'side',
  },
  {
    // +Z south
    dir: [0, 0, 1],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.9,
    sideKey: 'side',
  },
  {
    // -Z north
    dir: [0, 0, -1],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    shade: 0.72,
    sideKey: 'side',
  },
];

interface MeshBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createBuffers(): MeshBuffers {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function toGeometry(buf: MeshBuffers): THREE.BufferGeometry | null {
  if (buf.positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
  geo.setIndex(buf.indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

// Compute Minecraft-style per-vertex ambient occlusion from 3 neighboring voxels
function vertexAO(side1: boolean, side2: boolean, corner: boolean): number {
  if (side1 && side2) return 0.52;
  const occ = (side1 ? 1 : 0) + (side2 ? 1 : 0) + (corner ? 1 : 0);
  if (occ === 0) return 1.0;
  if (occ === 1) return 0.82;
  if (occ === 2) return 0.66;
  return 0.52;
}

export interface ChunkMeshOptions {
  enableAO?: boolean;
  getCropStage?: (x: number, y: number, z: number) => number;
  isDoorOpen?: (x: number, y: number, z: number) => boolean;
}

export interface ChunkGeometries {
  opaque: THREE.BufferGeometry | null;
  cutout: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
}

function isCrossPlantBlock(id: BlockType): boolean {
  return (
    id === BlockType.WHEAT_CROP ||
    id === BlockType.CARROT_CROP ||
    id === BlockType.POTATO_CROP ||
    id === BlockType.BEETROOT_CROP ||
    id === BlockType.SUGAR_CANE
  );
}

export function buildChunkMesh(
  world: WorldData,
  cx: number,
  cz: number,
  options: ChunkMeshOptions = {},
): ChunkGeometries {
  const enableAO = options.enableAO !== false;
  const getCropStage = options.getCropStage;
  const isDoorOpen = options.isDoorOpen;
  world.generateChunk(cx, cz);
  // Ensure immediate edge neighbors exist in data so chunk border faces stitch cleanly with zero seams/holes
  world.generateChunk(cx - 1, cz);
  world.generateChunk(cx + 1, cz);
  world.generateChunk(cx, cz - 1);
  world.generateChunk(cx, cz + 1);
  const opaqueBuf = createBuffers();
  const cutoutBuf = createBuffers();
  const waterBuf = createBuffers();

  const baseX = cx * CHUNK_SIZE;
  const baseZ = cz * CHUNK_SIZE;
  const tileStep = 1 / ATLAS_GRID;
  const inset = 0.0025; // prevent atlas bleeding between adjacent pixel tiles

  const isOccluder = (x: number, y: number, z: number): boolean => {
    const b = world.getBlock(x, y, z);
    if (b === BlockType.AIR) return false;
    const def = getBlockDef(b);
    return !def.transparent && def.solid;
  };

  // Lightweight overhead skylight check (differentiates open daylight vs indoor cabin / caves)
  const getSkyLightFactor = (x: number, y: number, z: number): number => {
    let cover = 0;
    const maxCheck = Math.min(WORLD_HEIGHT - 1, y + 10);
    for (let cy = y + 1; cy <= maxCheck; cy++) {
      const b = world.getBlock(x, cy, z);
      if (b !== BlockType.AIR) {
        const def = getBlockDef(b);
        if (!def.transparent && def.solid) {
          cover += 1;
          if (cover >= 3) return 0.52;
        } else if (def.cutout) {
          cover += 0.35;
        }
      }
    }
    if (cover >= 2) return 0.64;
    if (cover >= 1) return 0.78;
    if (cover > 0.25) return 0.9;
    return 1.0;
  };

  const pushCrossQuad = (wx: number, y: number, wz: number, tileIdx: number, h: number) => {
    const tx = tileIdx % ATLAS_GRID;
    const ty = Math.floor(tileIdx / ATLAS_GRID);
    const u0 = tx * tileStep + inset;
    const u1 = (tx + 1) * tileStep - inset;
    const v1 = 1 - ty * tileStep - inset;
    const v0 = 1 - (ty + 1) * tileStep + inset;
    const sky = getSkyLightFactor(wx, y, wz);
    const pairs: [[number, number], [number, number]][] = [
      [[0.12, 0.12], [0.88, 0.88]],
      [[0.88, 0.12], [0.12, 0.88]],
    ];
    for (const [[x0, z0], [x1, z1]] of pairs) {
      for (const flip of [false, true]) {
        const bv = cutoutBuf.positions.length / 3;
        const ax = flip ? x1 : x0;
        const az = flip ? z1 : z0;
        const bx = flip ? x0 : x1;
        const bz = flip ? z0 : z1;
        cutoutBuf.positions.push(
          wx + ax, y, wz + az,
          wx + bx, y, wz + bz,
          wx + bx, y + h, wz + bz,
          wx + ax, y + h, wz + az,
        );
        cutoutBuf.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
        cutoutBuf.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
        for (let k = 0; k < 4; k++) {
          cutoutBuf.colors.push(sky, sky, sky);
        }
        cutoutBuf.indices.push(bv, bv + 1, bv + 2, bv, bv + 2, bv + 3);
      }
    }
  };

  for (let y = 0; y < WORLD_HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const blockId = world.getBlock(wx, y, wz);
        if (blockId === BlockType.AIR) continue;

        const def = getBlockDef(blockId);
        if (isCrossPlantBlock(blockId)) {
          const st = blockId === BlockType.SUGAR_CANE ? 3 : (getCropStage?.(wx, y, wz) ?? 2);
          const h = blockId === BlockType.SUGAR_CANE ? 1.0 : 0.28 + Math.min(3, Math.max(0, st)) * 0.22;
          pushCrossQuad(wx, y, wz, def.textures.side, h);
          continue;
        }

        // Open doors swing flat against the +X side edge so the doorway is visibly clear
        if (blockId === BlockType.DOOR && isDoorOpen?.(wx, y, wz)) {
          const tileIdx = def.textures.side;
          const tx = tileIdx % ATLAS_GRID;
          const ty = Math.floor(tileIdx / ATLAS_GRID);
          const u0 = tx * tileStep + inset;
          const u1 = (tx + 1) * tileStep - inset;
          const v1 = 1 - ty * tileStep - inset;
          const v0 = 1 - (ty + 1) * tileStep + inset;
          const sky = getSkyLightFactor(wx, y, wz);
          const x0 = wx + 0.86;
          const x1 = wx + 0.99;
          for (const sideX of [x0, x1]) {
            const flip = sideX === x0;
            const bv = cutoutBuf.positions.length / 3;
            const az = flip ? wz + 1 : wz;
            const bz = flip ? wz : wz + 1;
            cutoutBuf.positions.push(
              sideX, y, az,
              sideX, y, bz,
              sideX, y + 1, bz,
              sideX, y + 1, az,
            );
            const nxDir = flip ? -1 : 1;
            cutoutBuf.normals.push(nxDir, 0, 0, nxDir, 0, 0, nxDir, 0, 0, nxDir, 0, 0);
            cutoutBuf.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
            for (let k = 0; k < 4; k++) {
              cutoutBuf.colors.push(sky * 0.86, sky * 0.86, sky * 0.86);
            }
            cutoutBuf.indices.push(bv, bv + 1, bv + 2, bv, bv + 2, bv + 3);
          }
          continue;
        }

        const isFluid = def.fluid;
        const target = isFluid ? waterBuf : def.cutout ? cutoutBuf : opaqueBuf;

        // Slightly lower surface of top water / farmland / path blocks for crisp Minecraft look
        const waterTopDrop =
          isFluid && world.getBlock(wx, y + 1, wz) === BlockType.AIR
            ? 0.14
            : blockId === BlockType.FARMLAND || blockId === BlockType.FARMLAND_MOIST || blockId === BlockType.PATH_BLOCK
              ? 0.06
              : blockId === BlockType.BED_BLOCK
                ? 0.42
                : 0;

        for (let fi = 0; fi < FACES.length; fi++) {
          const face = FACES[fi];
          const nx = wx + face.dir[0];
          const ny = y + face.dir[1];
          const nz = wz + face.dir[2];

          const neighbor = world.getBlock(nx, ny, nz);
          const nDef = getBlockDef(neighbor);

          // Culling rules
          if (isFluid) {
            if (neighbor === blockId || (!nDef.transparent && nDef.solid)) continue;
          } else if (def.cutout) {
            if (neighbor === blockId || (!nDef.transparent && nDef.solid)) continue;
          } else {
            if (!nDef.transparent) continue;
          }

          const tileIdx =
            face.dir[2] === 1 && def.textures.front !== undefined
              ? def.textures.front
              : def.textures[face.sideKey];
          const tx = tileIdx % ATLAS_GRID;
          const ty = Math.floor(tileIdx / ATLAS_GRID);

          // In CanvasTexture flipY=true, row 0 (top of canvas) corresponds to V near 1.0
          const u0 = tx * tileStep + inset;
          const u1 = (tx + 1) * tileStep - inset;
          const v1 = 1 - ty * tileStep - inset;
          const v0 = 1 - (ty + 1) * tileStep + inset;

          const baseVert = target.positions.length / 3;
          const aos: number[] = [];

          // Compute indoor/cave sky exposure once per exposed face
          const skyFactor = isFluid ? 1.0 : getSkyLightFactor(nx, ny, nz);

          // Compute water depth color tint once per water block
          let wr = 1.0;
          let wg = 1.0;
          let wb = 1.0;
          if (isFluid) {
            let depth = 0;
            for (let dy = 1; dy <= 5; dy++) {
              if (world.getBlock(wx, y - dy, wz) === BlockType.WATER) depth++;
              else break;
            }
            const belowSea = Math.max(0, SEA_LEVEL - y);
            const [tr, tg, tb] = getWaterColorForDepth(Math.max(depth + 1, belowSea));
            wr = tr;
            wg = tg;
            wb = tb;
          }

          for (let ci = 0; ci < 4; ci++) {
            const c = face.corners[ci];
            const cyOff = c[1] === 1 && waterTopDrop > 0 ? -waterTopDrop : 0;
            target.positions.push(wx + c[0], y + c[1] + cyOff, wz + c[2]);
            target.normals.push(face.dir[0], face.dir[1], face.dir[2]);

            const [ou, ov] = face.uvOrder[ci];
            target.uvs.push(ou === 0 ? u0 : u1, ov === 0 ? v0 : v1);

            let ao = 1.0;
            if (!isFluid && enableAO) {
              const sx = c[0] === 0 ? -1 : 1;
              const sy = c[1] === 0 ? -1 : 1;
              const sz = c[2] === 0 ? -1 : 1;

              let s1 = false;
              let s2 = false;
              let cr = false;
              if (face.dir[1] !== 0) {
                s1 = isOccluder(wx + sx, ny, wz);
                s2 = isOccluder(wx, ny, wz + sz);
                cr = isOccluder(wx + sx, ny, wz + sz);
              } else if (face.dir[0] !== 0) {
                s1 = isOccluder(nx, y + sy, wz);
                s2 = isOccluder(nx, y, wz + sz);
                cr = isOccluder(nx, y + sy, wz + sz);
              } else {
                s1 = isOccluder(wx + sx, y, nz);
                s2 = isOccluder(wx, y + sy, nz);
                cr = isOccluder(wx + sx, y + sy, nz);
              }
              ao = vertexAO(s1, s2, cr);
            }
            aos.push(ao);

            const brightness = face.shade * ao * skyFactor;
            if (isFluid) {
              target.colors.push(brightness * wr, brightness * wg, brightness * wb);
            } else {
              // Slight warm tint in bright open sunlight, cool tint in deep shade/caves
              const warmMix = skyFactor >= 0.9 ? 1.02 : 0.95;
              const coolMix = skyFactor >= 0.9 ? 0.98 : 1.06;
              target.colors.push(brightness * warmMix, brightness, brightness * coolMix);
            }
          }

          // Flip quad diagonal when needed to avoid AO anisotropy artifacts
          if (aos[0] + aos[2] > aos[1] + aos[3]) {
            target.indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
          } else {
            target.indices.push(baseVert + 1, baseVert + 2, baseVert + 3, baseVert + 1, baseVert + 3, baseVert);
          }
        }
      }
    }
  }

  return {
    opaque: toGeometry(opaqueBuf),
    cutout: toGeometry(cutoutBuf),
    water: toGeometry(waterBuf),
  };
}

import * as THREE from 'three';
import { getBlockDef, isPlaceableBlock } from './blocks';
import { getItemDef } from './items';
import { ATLAS_GRID } from './textures';
import { BlockType, ItemType } from './types';

// Cached extruded 3D pixel-voxel geometry & material for every item and block held in hand
// (used identically across first-person viewmodel, local 3rd-person PlayerRig, and multiplayer RemotePlayerRig)

const _itemGeoCache = new Map<number, THREE.BufferGeometry>();
const _itemMatCache = new Map<number, THREE.MeshStandardMaterial>();
const _blockGeoCache = new Map<number, THREE.BoxGeometry>();

function buildBlockBoxGeo(blockId: BlockType, atlasGrid: number): THREE.BoxGeometry {
  const cached = _blockGeoCache.get(blockId);
  if (cached) return cached;

  const def = getBlockDef(blockId);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const step = 1 / atlasGrid;
  const inset = 0.004;

  // BoxGeometry face order: +X, -X, +Y (top), -Y (bottom), +Z (front), -Z (back)
  const tiles = [
    def.textures.side,
    def.textures.side,
    def.textures.top,
    def.textures.bottom,
    def.textures.front ?? def.textures.side,
    def.textures.side,
  ];

  for (let f = 0; f < 6; f++) {
    const tileIdx = tiles[f];
    const tx = tileIdx % atlasGrid;
    const ty = Math.floor(tileIdx / atlasGrid);
    const u0 = tx * step + inset;
    const u1 = (tx + 1) * step - inset;
    const v1 = 1 - ty * step - inset;
    const v0 = 1 - (ty + 1) * step + inset;
    const base = f * 4;
    uv.setXY(base + 0, u0, v1);
    uv.setXY(base + 1, u1, v1);
    uv.setXY(base + 2, u0, v0);
    uv.setXY(base + 3, u1, v0);
  }
  uv.needsUpdate = true;
  _blockGeoCache.set(blockId, geo);
  return geo;
}

function getItemMaterialParams(itemId: number): THREE.MeshStandardMaterialParameters {
  const def = getItemDef(itemId);
  if (def.toolTier === 'diamond' || itemId === ItemType.DIAMOND || itemId === ItemType.DIAMOND_HELMET || itemId === ItemType.DIAMOND_CHESTPLATE) {
    return {
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.35,
      emissive: 0x0b4f59,
      emissiveIntensity: 0.25,
    };
  }
  if (def.toolTier === 'gold' || itemId === ItemType.GOLD_INGOT || itemId === ItemType.RAW_GOLD) {
    return {
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.78,
    };
  }
  if (def.toolTier === 'iron' || itemId === ItemType.IRON_INGOT || itemId === ItemType.RAW_IRON || itemId === ItemType.SHEARS || itemId === ItemType.BUCKET || itemId === ItemType.MILK_BUCKET || itemId === ItemType.IRON_HELMET || itemId === ItemType.IRON_CHESTPLATE) {
    return {
      vertexColors: true,
      roughness: 0.38,
      metalness: 0.65,
    };
  }
  if (itemId === ItemType.ENDER_PEARL || itemId === ItemType.ENCHANTED_BOOK || itemId === ItemType.EMERALD) {
    return {
      vertexColors: true,
      roughness: 0.25,
      metalness: 0.3,
      emissive: itemId === ItemType.ENCHANTED_BOOK ? 0x6b21a8 : 0x065f46,
      emissiveIntensity: 0.35,
    };
  }
  return {
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.05,
  };
}

// Extrudes every opaque pixel of the 16x16 item canvas into a clean, culled 3D voxel BufferGeometry
function buildExtrudedPixelItemGeometry(itemId: number, canvas: HTMLCanvasElement): THREE.BufferGeometry {
  const cached = _itemGeoCache.get(itemId);
  if (cached) return cached;

  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = new THREE.BoxGeometry(0.4, 0.4, 0.08);
    _itemGeoCache.set(itemId, fallback);
    return fallback;
  }

  const img = ctx.getImageData(0, 0, w, h).data;
  const isSolid = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    return img[(y * w + x) * 4 + 3] > 24;
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pxSize = 1 / w;
  const halfDepth = pxSize * 0.62; // Crisp classic 3D thickness
  const color = new THREE.Color();

  let vertCount = 0;
  const pushQuad = (
    v0: [number, number, number],
    v1: [number, number, number],
    v2: [number, number, number],
    v3: [number, number, number],
    nx: number,
    ny: number,
    nz: number,
    r: number,
    g: number,
    b: number,
    shade: number,
  ) => {
    color.setRGB(r / 255, g / 255, b / 255).convertSRGBToLinear();
    const cr = color.r * shade;
    const cg = color.g * shade;
    const cb = color.b * shade;

    positions.push(...v0, ...v1, ...v2, ...v3);
    for (let i = 0; i < 4; i++) {
      normals.push(nx, ny, nz);
      colors.push(cr, cg, cb);
    }
    indices.push(
      vertCount,
      vertCount + 1,
      vertCount + 2,
      vertCount,
      vertCount + 2,
      vertCount + 3,
    );
    vertCount += 4;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = img[idx + 3];
      if (a <= 24) continue;
      const r = img[idx];
      const g = img[idx + 1];
      const b = img[idx + 2];

      const x0 = x * pxSize - 0.5;
      const x1 = (x + 1) * pxSize - 0.5;
      const y1 = 0.5 - y * pxSize;
      const y0 = 0.5 - (y + 1) * pxSize;
      const z0 = -halfDepth;
      const z1 = halfDepth;

      // Front (+Z) & Back (-Z)
      pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, r, g, b, 1.0);
      pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, r, g, b, 0.9);

      // Side faces only where neighbor is transparent (drastically reduces triangle count)
      if (!isSolid(x, y - 1)) {
        pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, r, g, b, 1.06);
      }
      if (!isSolid(x, y + 1)) {
        pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, r, g, b, 0.72);
      }
      if (!isSolid(x - 1, y)) {
        pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, r, g, b, 0.84);
      }
      if (!isSolid(x + 1, y)) {
        pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, r, g, b, 0.84);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();

  _itemGeoCache.set(itemId, geo);
  return geo;
}

export interface HeldVisualContext {
  atlasTexture: THREE.CanvasTexture;
  itemPixelCanvases: Record<number, HTMLCanvasElement>;
  blockOpaqueMat: THREE.MeshStandardMaterial;
  blockCutoutMat: THREE.MeshStandardMaterial;
  emissiveBlockMat: THREE.MeshStandardMaterial;
}

export function createHeldVisualContext(
  atlasTexture: THREE.CanvasTexture,
  itemPixelCanvases: Record<number, HTMLCanvasElement>,
): HeldVisualContext {
  return {
    atlasTexture,
    itemPixelCanvases,
    blockOpaqueMat: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      roughness: 0.84,
      metalness: 0.04,
      color: 0xffffff,
    }),
    blockCutoutMat: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0.02,
      color: 0xffffff,
    }),
    emissiveBlockMat: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      roughness: 0.5,
      metalness: 0.0,
      emissive: 0xffb347,
      emissiveIntensity: 0.72,
      color: 0xffffff,
    }),
  };
}

export function disposeHeldVisualContext(ctx: HeldVisualContext) {
  ctx.blockOpaqueMat.dispose();
  ctx.blockCutoutMat.dispose();
  ctx.emissiveBlockMat.dispose();
}

export function isHandheldToolOrWeapon(itemId: number): boolean {
  const def = getItemDef(itemId);
  return (
    def.toolKind === 'pickaxe' ||
    def.toolKind === 'axe' ||
    def.toolKind === 'shovel' ||
    def.toolKind === 'sword' ||
    def.toolKind === 'hoe' ||
    itemId === ItemType.BOW ||
    itemId === ItemType.FISHING_ROD ||
    itemId === ItemType.SHEARS
  );
}

export function isTorchLike(itemId: number): boolean {
  return itemId === BlockType.TORCH;
}

export function buildHeldItemMesh(
  itemId: number,
  ctx: HeldVisualContext,
  perspective: 'first' | 'third',
): THREE.Object3D | null {
  if (!itemId || itemId <= 0) return null;

  // Special detailed 3D Torch model (wooden shaft + glowing flame cube + halo tip!)
  if (itemId === BlockType.TORCH) {
    const g = new THREE.Group();
    const stick = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.48, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x7a5228, roughness: 0.9 }),
    );
    const ember = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.11, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xff8a24 }),
    );
    ember.position.y = 0.25;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.09, 0.075),
      new THREE.MeshBasicMaterial({ color: 0xfff3a1 }),
    );
    core.position.y = 0.27;
    g.add(stick, ember, core);

    if (perspective === 'first') {
      g.scale.setScalar(0.68);
      g.rotation.set(-0.18, 0.22, -0.06);
      g.position.set(-0.04, 0.14, 0.0);
    } else {
      g.scale.setScalar(0.82);
      g.rotation.set(0.32, 0, -0.1);
      g.position.set(0.06, -0.08, 0.22);
    }
    return g;
  }

  // Placeable block: render crisp 3D textured cube with true top/side/front faces
  if (isPlaceableBlock(itemId)) {
    const def = getBlockDef(itemId);
    const geo = buildBlockBoxGeo(itemId as BlockType, ATLAS_GRID);
    const mat =
      itemId === BlockType.GLOWSTONE
        ? ctx.emissiveBlockMat
        : def.transparent
          ? ctx.blockCutoutMat
          : ctx.blockOpaqueMat;
    const mesh = new THREE.Mesh(geo, mat);
    if (perspective === 'first') {
      mesh.scale.setScalar(0.25);
      mesh.rotation.set(0.2, 0.72, 0.04);
      mesh.position.set(-0.04, 0.04, -0.02);
    } else {
      mesh.scale.setScalar(0.26);
      mesh.rotation.set(0.22, 0.45, 0);
      mesh.position.set(0.06, -0.06, 0.18);
    }
    return mesh;
  }

  // Non-block item / tool / weapon / food / ingot / gem: true 3D extruded pixel-art voxel mesh
  const pxCanvas = ctx.itemPixelCanvases[itemId];
  if (!pxCanvas) return null;

  const geo = buildExtrudedPixelItemGeometry(itemId, pxCanvas);
  let mat = _itemMatCache.get(itemId);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial(getItemMaterialParams(itemId));
    _itemMatCache.set(itemId, mat);
  }
  const mesh = new THREE.Mesh(geo, mat);
  const isTool = isHandheldToolOrWeapon(itemId);

  if (perspective === 'first') {
    if (isTool) {
      mesh.scale.setScalar(0.44);
      // Angled like classic Minecraft first-person sword/pickaxe grip
      mesh.rotation.set(0.1, -Math.PI * 0.44, 0.22);
      mesh.position.set(-0.05, 0.15, -0.04);
    } else {
      mesh.scale.setScalar(0.34);
      mesh.rotation.set(0.08, -Math.PI * 0.36, 0.12);
      mesh.position.set(-0.04, 0.1, -0.02);
    }
  } else {
    if (isTool) {
      mesh.scale.setScalar(0.64);
      mesh.rotation.set(-0.28, Math.PI * 0.5, 0.26);
      mesh.position.set(0.1, -0.02, 0.28);
    } else {
      mesh.scale.setScalar(0.34);
      mesh.rotation.set(0, Math.PI * 0.5, 0);
      mesh.position.set(0.06, -0.08, 0.18);
    }
  }
  return mesh;
}

// Disposes any uniquely created materials on a torch group without disposing shared caches
export function clearHeldSlotGroup(group: THREE.Group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    // Torch is a Group with unique tiny BoxGeometry/Materials
    if (child instanceof THREE.Group) {
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (obj.material instanceof THREE.Material) obj.material.dispose();
        }
      });
    }
  }
}

export function disposeItemModelCache() {
  for (const g of _itemGeoCache.values()) g.dispose();
  _itemGeoCache.clear();
  for (const m of _itemMatCache.values()) m.dispose();
  _itemMatCache.clear();
  for (const b of _blockGeoCache.values()) b.dispose();
  _blockGeoCache.clear();
}

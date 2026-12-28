import { getBlockDef, isSolidBlock } from './blocks';
import { BlockType } from './types';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PhysicsBody {
  x: number;
  y: number; // feet Y position
  z: number;
  vx: number;
  vy: number;
  vz: number;
  width: number; // full width (e.g. 0.6)
  height: number; // full height (e.g. 1.75)
  onGround: boolean;
  inWater: boolean;
}

export interface RaycastHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  distance: number;
  blockId: BlockType;
}

export type BlockGetter = (x: number, y: number, z: number) => BlockType;

export const GRAVITY = 26;
export const JUMP_VELOCITY = 9.0;
export const WATER_GRAVITY = 6.0;
export const WALK_SPEED = 4.6;
export const SPRINT_SPEED = 7.4;
export const FLY_SPEED = 11.5;

export type DoorOpenGetter = (x: number, y: number, z: number) => boolean;

function getBlockSurfaceDrop(blockId: BlockType): number {
  if (blockId === BlockType.FARMLAND || blockId === BlockType.FARMLAND_MOIST || blockId === BlockType.PATH_BLOCK) {
    return 0.06;
  }
  if (blockId === BlockType.BED_BLOCK) {
    return 0.42;
  }
  return 0;
}

function isBlockingVoxel(
  bx: number,
  by: number,
  bz: number,
  getBlock: BlockGetter,
  isDoorOpen?: DoorOpenGetter,
): boolean {
  const id = getBlock(bx, by, bz);
  if (id === BlockType.DOOR && isDoorOpen?.(bx, by, bz)) {
    return false;
  }
  return isSolidBlock(id);
}

export function aabbIntersectsWorld(
  x: number,
  y: number,
  z: number,
  halfW: number,
  height: number,
  getBlock: BlockGetter,
  isDoorOpen?: DoorOpenGetter,
): boolean {
  const minX = Math.floor(x - halfW + 0.001);
  const maxX = Math.floor(x + halfW - 0.001);
  const minY = Math.floor(y + 0.001);
  const maxY = Math.floor(y + height - 0.001);
  const minZ = Math.floor(z - halfW + 0.001);
  const maxZ = Math.floor(z + halfW - 0.001);

  for (let by = minY; by <= maxY; by++) {
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        const id = getBlock(bx, by, bz);
        if (!isBlockingVoxel(bx, by, bz, getBlock, isDoorOpen)) {
          continue;
        }
        const drop = getBlockSurfaceDrop(id);
        if (drop > 0) {
          const topY = by + 1 - drop;
          if (y + 0.001 >= topY) continue;
        }
        return true;
      }
    }
  }
  return false;
}

export function blockOverlapsBody(
  bx: number,
  by: number,
  bz: number,
  body: PhysicsBody,
): boolean {
  const halfW = body.width * 0.5;
  return (
    bx < body.x + halfW &&
    bx + 1 > body.x - halfW &&
    by < body.y + body.height &&
    by + 1 > body.y &&
    bz < body.z + halfW &&
    bz + 1 > body.z - halfW
  );
}

export function stepBodyPhysics(
  body: PhysicsBody,
  dt: number,
  getBlock: BlockGetter,
  isFlying: boolean,
  flyVerticalInput = 0,
  isDoorOpen?: DoorOpenGetter,
): { landedSpeed: number } {
  const halfW = body.width * 0.5;
  const wasOnGround = body.onGround;
  const prevVy = body.vy;

  const feetBlock = getBlock(body.x, body.y + 0.2, body.z);
  const chestBlock = getBlock(body.x, body.y + body.height * 0.65, body.z);
  body.inWater = getBlockDef(feetBlock).fluid || getBlockDef(chestBlock).fluid;

  if (isFlying) {
    body.vy = flyVerticalInput * 8.5;
  } else if (body.inWater) {
    body.vy -= WATER_GRAVITY * dt;
    body.vy = Math.max(-4.5, Math.min(5.0, body.vy));
  } else {
    body.vy -= GRAVITY * dt;
    body.vy = Math.max(-36, body.vy);
  }

  // Resolve X axis
  const nx = body.x + body.vx * dt;
  if (!aabbIntersectsWorld(nx, body.y, body.z, halfW, body.height, getBlock, isDoorOpen)) {
    body.x = nx;
  } else {
    body.vx = 0;
  }

  // Resolve Z axis
  const nz = body.z + body.vz * dt;
  if (!aabbIntersectsWorld(body.x, body.y, nz, halfW, body.height, getBlock, isDoorOpen)) {
    body.z = nz;
  } else {
    body.vz = 0;
  }

  // Resolve Y axis
  const ny = body.y + body.vy * dt;
  body.onGround = false;
  if (!aabbIntersectsWorld(body.x, ny, body.z, halfW, body.height, getBlock, isDoorOpen)) {
    body.y = ny;
  } else {
    if (body.vy < 0) {
      // Find exact highest surface under feet so lowered blocks (farmland, path, bed) snap cleanly
      const minX = Math.floor(body.x - halfW + 0.001);
      const maxX = Math.floor(body.x + halfW - 0.001);
      const minZ = Math.floor(body.z - halfW + 0.001);
      const maxZ = Math.floor(body.z + halfW - 0.001);
      const checkY = Math.floor(ny + 0.001);
      let bestTop = Math.floor(ny) + 1;
      let foundDrop = false;
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          if (isBlockingVoxel(bx, checkY, bz, getBlock, isDoorOpen)) {
            const top = checkY + 1 - getBlockSurfaceDrop(getBlock(bx, checkY, bz));
            if (!foundDrop || top > bestTop) {
              bestTop = top;
              foundDrop = true;
            }
          }
        }
      }
      body.y = bestTop;
      body.onGround = true;
    } else if (body.vy > 0) {
      body.y = Math.floor(ny + body.height) - body.height - 0.001;
    }
    body.vy = 0;
  }

  // Clamp bottom world safety
  if (body.y < 1) {
    body.y = 1;
    body.vy = 0;
    body.onGround = true;
  }

  const landedSpeed = !wasOnGround && body.onGround && prevVy < -1 ? Math.abs(prevVy) : 0;
  return { landedSpeed };
}

// Fast voxel DDA traversal (Amanatides & Woo)
export function raycastVoxel(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  getBlock: BlockGetter,
): RaycastHit | null {
  const len = Math.hypot(dx, dy, dz);
  if (len === 0) return null;
  const dirX = dx / len;
  const dirY = dy / len;
  const dirZ = dz / len;

  let x = Math.floor(ox);
  let y = Math.floor(oy);
  let z = Math.floor(oz);

  const stepX = dirX > 0 ? 1 : dirX < 0 ? -1 : 0;
  const stepY = dirY > 0 ? 1 : dirY < 0 ? -1 : 0;
  const stepZ = dirZ > 0 ? 1 : dirZ < 0 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(1 / dirX) : Infinity;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dirY) : Infinity;
  const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dirZ) : Infinity;

  let tMaxX =
    stepX > 0 ? (x + 1 - ox) * tDeltaX : stepX < 0 ? (ox - x) * tDeltaX : Infinity;
  let tMaxY =
    stepY > 0 ? (y + 1 - oy) * tDeltaY : stepY < 0 ? (oy - y) * tDeltaY : Infinity;
  let tMaxZ =
    stepZ > 0 ? (z + 1 - oz) * tDeltaZ : stepZ < 0 ? (oz - z) * tDeltaZ : Infinity;

  let nx = 0;
  let ny = 0;
  let nz = 0;
  let dist = 0;

  const maxSteps = Math.ceil(maxDist * 3) + 4;
  for (let i = 0; i < maxSteps; i++) {
    const blockId = getBlock(x, y, z);
    const def = getBlockDef(blockId);
    if (blockId !== BlockType.AIR && !def.fluid) {
      return { x, y, z, nx, ny, nz, distance: dist, blockId };
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        dist = tMaxX;
        if (dist > maxDist) break;
        x += stepX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else {
        dist = tMaxZ;
        if (dist > maxDist) break;
        z += stepZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    } else {
      if (tMaxY < tMaxZ) {
        dist = tMaxY;
        if (dist > maxDist) break;
        y += stepY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        dist = tMaxZ;
        if (dist > maxDist) break;
        z += stepZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
  }

  return null;
}

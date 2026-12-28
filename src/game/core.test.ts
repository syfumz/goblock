import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addItemToInventory,
  consumeFromSlot,
  createInitialInventory,
  getTotalItemCount,
  swapOrMergeSlots,
} from './inventory';
import { BlockType } from './types';
import { WorldData, SEA_LEVEL, WORLD_HEIGHT } from './worldData';
import {
  aabbIntersectsWorld,
  blockOverlapsBody,
  PhysicsBody,
  raycastVoxel,
  stepBodyPhysics,
} from './physics';
import { calculateFallDamage, isNightTime, MAX_HEALTH, MAX_HUNGER, stepSurvivalState } from './survival';
import {
  classifyTouchEnd,
  classifyTouchMove,
  getParticleBurstCount,
  getPresetSettings,
  getShadowMapSize,
  getSkyColorsForTime,
  getWaterColorForDepth,
  TOUCH_DRAG_THRESHOLD_PX,
  TOUCH_HOLD_BREAK_MS,
  TOUCH_TAP_MAX_MS,
} from './graphicsConfig';
import { getDefaultSettings } from '../utils/device';

test('inventory merges stacks and overflows into empty slots', () => {
  const inv = createInitialInventory('survival');
  const startDirt = getTotalItemCount(inv, BlockType.DIRT);
  const res = addItemToInventory(inv, BlockType.DIRT, 60);
  assert.equal(res.remaining, 0);
  assert.equal(getTotalItemCount(res.slots, BlockType.DIRT), startDirt + 60);
});

test('creative mode does not decrement item count on consume', () => {
  const inv = createInitialInventory('creative');
  const res = consumeFromSlot(inv, 0, 'creative', 1);
  assert.equal(res.consumed, BlockType.GRASS);
  assert.equal(res.slots[0]?.count, 64);
});

test('survival mode decrements item count and clears empty slot', () => {
  const inv = createInitialInventory('survival');
  inv[8] = { blockId: BlockType.BRICKS, count: 1 };
  const res = consumeFromSlot(inv, 8, 'survival', 1);
  assert.equal(res.consumed, BlockType.BRICKS);
  assert.equal(res.slots[8], null);
});

test('swapOrMergeSlots combines matching partial stacks', () => {
  const inv = createInitialInventory('survival');
  inv[10] = { blockId: BlockType.SAND, count: 20 };
  inv[11] = { blockId: BlockType.SAND, count: 15 };
  const next = swapOrMergeSlots(inv, 10, 11);
  assert.equal(next[10], null);
  assert.equal(next[11]?.count, 35);
});

test('world generation is deterministic and supports edits', () => {
  const w1 = new WorldData(12345);
  const w2 = new WorldData(12345);
  w1.generateChunk(0, 0);
  w2.generateChunk(0, 0);
  assert.equal(w1.getBlock(4, 10, 4), w2.getBlock(4, 10, 4));
  assert.equal(w1.getBlock(0, 0, 0), BlockType.BEDROCK);

  w1.setBlock(3, 25, 3, BlockType.DIAMOND_ORE);
  assert.equal(w1.getBlock(3, 25, 3), BlockType.DIAMOND_ORE);
  const edits = w1.serializeEdits();
  const w3 = new WorldData(12345, edits);
  w3.generateChunk(0, 0);
  assert.equal(w3.getBlock(3, 25, 3), BlockType.DIAMOND_ORE);
});

test('spawn surface height sits safely above bedrock and below world ceiling', () => {
  const world = new WorldData(42077);
  const sy = world.getSurfaceY(2, 2);
  assert.ok(sy >= SEA_LEVEL && sy < WORLD_HEIGHT - 4);
  assert.equal(world.getBlock(2, sy, 2), BlockType.AIR);
  assert.equal(world.getBlock(2, sy + 1, 2), BlockType.AIR);
  const col = world.getColumnInfo(2, 2);
  assert.ok(col.biome === 'plains' || col.biome === 'forest');
});

test('voxel raycaster detects targeted block and face normal', () => {
  const getBlock = (x: number, y: number, z: number) =>
    x === 0 && y === 1 && z === -3 ? BlockType.STONE : BlockType.AIR;
  const hit = raycastVoxel(0.5, 1.5, 0.5, 0, 0, -1, 6, getBlock);
  assert.ok(hit);
  assert.equal(hit.x, 0);
  assert.equal(hit.y, 1);
  assert.equal(hit.z, -3);
  assert.equal(hit.nz, 1);
});

test('physics body lands cleanly on ground plane without tunneling', () => {
  const getBlock = (_x: number, y: number, _z: number) => (y <= 10 ? BlockType.STONE : BlockType.AIR);
  const body: PhysicsBody = {
    x: 0.5,
    y: 13.0,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    width: 0.6,
    height: 1.78,
    onGround: false,
    inWater: false,
  };

  for (let i = 0; i < 60; i++) {
    stepBodyPhysics(body, 0.03, getBlock, false);
  }
  assert.equal(body.onGround, true);
  assert.equal(body.y, 11);
  assert.equal(aabbIntersectsWorld(body.x, body.y, body.z, 0.3, 1.78, getBlock), false);
  assert.equal(blockOverlapsBody(0, 11, 0, body), true);
});

test('survival rules apply fall damage, hunger drain, and night check', () => {
  assert.equal(calculateFallDamage(8, 'survival', false), 0);
  assert.ok(calculateFallDamage(18, 'survival', false) > 0);
  assert.equal(calculateFallDamage(18, 'creative', false), 0);
  assert.equal(calculateFallDamage(18, 'survival', true), 0);
  assert.equal(isNightTime(0.75), true);
  assert.equal(isNightTime(0.25), false);

  const st = {
    health: MAX_HEALTH,
    hunger: MAX_HUNGER,
    timeOfDay: 0.25,
    dayCount: 1,
    hungerTickAcc: 0,
    regenTickAcc: 0,
  };
  stepSurvivalState(st, 2.0, 'survival', true, true);
  assert.ok(st.hunger < MAX_HUNGER);
});

test('graphics presets scale cleanly for mobile, desktop, and software WebGL', () => {
  const base = getDefaultSettings(false, false);
  const low = getPresetSettings('low', true, false, base);
  assert.equal(low.shadowQuality, 'off');
  assert.equal(low.ambientOcclusion, false);
  assert.equal(low.waterQuality, 'simple');
  assert.equal(getShadowMapSize(low.shadowQuality), 0);

  const ultra = getPresetSettings('ultra', false, false, base);
  assert.equal(ultra.renderDistance, 5);
  assert.equal(ultra.shadowQuality, 'high');
  assert.equal(getShadowMapSize(ultra.shadowQuality), 2048);

  const ultraSw = getPresetSettings('ultra', false, true, base);
  assert.equal(ultraSw.shadowQuality, 'off');

  assert.ok(getParticleBurstCount(14, 'low') < getParticleBurstCount(14, 'high'));
});

test('water depth tint darkens in deeper water and sky transitions between day, sunset, and night', () => {
  const shallow = getWaterColorForDepth(1);
  const deep = getWaterColorForDepth(6);
  assert.ok(deep[0] < shallow[0] && deep[1] < shallow[1] && deep[2] < shallow[2]);

  const noon = getSkyColorsForTime(0.25, false);
  const sunset = getSkyColorsForTime(0.5, false);
  const night = getSkyColorsForTime(0.75, false);
  assert.ok(noon.sunFactor > 0.9);
  assert.ok(sunset.sunsetFactor > 0.9);
  assert.ok(night.nightFactor > 0.9);
});

test('Minecraft PE touch gesture classifier separates drag-look, hold-break, and tap-place', () => {
  assert.equal(classifyTouchMove(80, 3), 'undecided');
  assert.equal(classifyTouchMove(80, TOUCH_DRAG_THRESHOLD_PX + 2), 'drag_look');
  assert.equal(classifyTouchMove(TOUCH_HOLD_BREAK_MS + 10, 4), 'hold_break');

  assert.equal(
    classifyTouchEnd({ elapsedMs: TOUCH_TAP_MAX_MS - 60, movedPx: 3, isHolding: false }),
    'tap_place',
  );
  assert.equal(
    classifyTouchEnd({ elapsedMs: 120, movedPx: TOUCH_DRAG_THRESHOLD_PX + 10, isHolding: false }),
    'drag_look',
  );
  assert.equal(
    classifyTouchEnd({ elapsedMs: 650, movedPx: 2, isHolding: true }),
    'hold_break',
  );
});


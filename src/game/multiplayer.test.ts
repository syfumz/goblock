import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampMaxPlayers,
  generateRoomCode,
  isValidAnyItemId,
  isValidBlockId,
  isValidRoomCode,
  isValidWorldCoord,
  lerpAngle,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  sanitizeChestSlots,
  sanitizePlayerName,
  sanitizeSkinColor,
  SlidingRateLimiter,
} from './netProtocol';
import { aabbIntersectsWorld, stepBodyPhysics } from './physics';
import { BlockType, ItemType } from './types';

test('generateRoomCode creates valid 6-char unambiguous room codes', () => {
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode();
    assert.equal(code.length, ROOM_CODE_LENGTH);
    assert.equal(isValidRoomCode(code), true);
    for (const ch of code) {
      assert.equal(ROOM_CODE_ALPHABET.includes(ch), true);
    }
  }
  assert.equal(isValidRoomCode('0O1IAB'), false);
  assert.equal(normalizeRoomCode('ab-cd 99!'), 'ABCD99');
});

test('sanitizePlayerName strips control chars/HTML tags and falls back safely', () => {
  assert.equal(sanitizePlayerName('  <Alex>\n  '), 'Alex');
  assert.equal(sanitizePlayerName(''), 'Pemain');
  assert.equal(sanitizePlayerName('A'.repeat(40)).length, 18);
  assert.equal(sanitizeSkinColor('#38BDF8'), '#38bdf8');
  assert.equal(sanitizeSkinColor('invalid-color'), '#22c55e');
});

test('protocol validators enforce bounds on coords, blocks, items, maxPlayers, chests', () => {
  assert.equal(clampMaxPlayers(1), 2);
  assert.equal(clampMaxPlayers(99), 16);
  assert.equal(clampMaxPlayers(6), 6);

  assert.equal(isValidWorldCoord(10, 20, -15), true);
  assert.equal(isValidWorldCoord(10, 0, -15), false);
  assert.equal(isValidWorldCoord(99999, 20, 0), false);
  assert.equal(isValidWorldCoord(NaN, 20, 0), false);

  assert.equal(isValidBlockId(BlockType.GRASS), true);
  assert.equal(isValidBlockId(999), false);
  assert.equal(isValidAnyItemId(ItemType.DIAMOND_PICKAXE), true);
  assert.equal(isValidAnyItemId(-5), false);

  const slots: ({ blockId: number; count: number } | null)[] = Array.from({ length: 27 }, () => null);
  assert.ok(sanitizeChestSlots(slots));
  assert.equal(sanitizeChestSlots([]), null);
  const bad = [...slots];
  bad[0] = { blockId: BlockType.DIRT, count: 999 };
  assert.equal(sanitizeChestSlots(bad), null);
});

test('lerpAngle wraps cleanly across -PI/+PI boundary', () => {
  const a = lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
  assert.ok(Math.abs(Math.abs(a) - Math.PI) < 0.05);
});

test('SlidingRateLimiter enforces window cap', () => {
  const lim = new SlidingRateLimiter(3, 1000);
  assert.equal(lim.allow(0), true);
  assert.equal(lim.allow(100), true);
  assert.equal(lim.allow(200), true);
  assert.equal(lim.allow(300), false);
  assert.equal(lim.allow(1200), true);
});

test('door collision toggles between blocked (closed) and passable (open)', () => {
  const getBlock = (x: number, y: number, z: number) => {
    if (y === 0) return BlockType.GRASS;
    if (Math.floor(x) === 2 && (Math.floor(y) === 1 || Math.floor(y) === 2) && Math.floor(z) === 0) {
      return BlockType.DOOR;
    }
    return BlockType.AIR;
  };
  assert.equal(aabbIntersectsWorld(2.2, 1.0, 0.5, 0.3, 1.75, getBlock, () => false), true);
  assert.equal(aabbIntersectsWorld(2.2, 1.0, 0.5, 0.3, 1.75, getBlock, () => true), false);
});

test('stepBodyPhysics lands cleanly on lowered farmland and path blocks', () => {
  const getBlock = (x: number, y: number, z: number) => {
    if (Math.floor(y) === 4 && Math.floor(x) === 0 && Math.floor(z) === 0) {
      return BlockType.FARMLAND_MOIST;
    }
    return BlockType.AIR;
  };
  const body = {
    x: 0.5,
    y: 5.2,
    z: 0.5,
    vx: 0,
    vy: -4,
    vz: 0,
    width: 0.6,
    height: 1.75,
    onGround: false,
    inWater: false,
  };
  for (let i = 0; i < 15; i++) {
    stepBodyPhysics(body, 0.03, getBlock, false, 0);
  }
  assert.equal(body.onGround, true);
  assert.ok(Math.abs(body.y - 4.94) < 0.03, `Expected farmland height ~4.94, got ${body.y}`);
});

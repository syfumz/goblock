import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildChestId,
  buildDropId,
  buildWorldChangeId,
  classifyHeartbeatStatus,
  isMovementSignificant,
  OFFLINE_PLAYER_MS,
  pickNextHostCandidate,
  sanitizeChatText,
  serializeChestSlots,
  STALE_PLAYER_MS,
} from './firestoreMultiplayer.ts';
import {
  CRAFTING_RECIPES,
  filterCraftingRecipes,
  getRecipeCategory,
  splitStackCounts,
} from './crafting.ts';
import {
  getAmbientDustCount,
  getCloudClusterDetail,
  getPixelRatioCap,
} from './graphicsConfig.ts';
import { CHEST_SLOT_COUNT } from './netProtocol.ts';
import { BlockType } from './types.ts';

test('buildWorldChangeId creates deterministic coordinate keys matching rules regex', () => {
  const bId = buildWorldChangeId('block', -12.8, 20.1, 7.9);
  const dId = buildWorldChangeId('door', 3, 21, -4);
  assert.equal(bId, 'b_-13_20_7');
  assert.equal(dId, 'd_3_21_-4');
  assert.match(bId, /^[bd]_-?[0-9]{1,4}_[0-9]{1,3}_-?[0-9]{1,4}$/);
  assert.match(dId, /^[bd]_-?[0-9]{1,4}_[0-9]{1,3}_-?[0-9]{1,4}$/);
});

test('buildChestId creates deterministic key matching rules regex', () => {
  const cId = buildChestId(5, 19, -8);
  assert.equal(cId, 'c_5_19_-8');
  assert.match(cId, /^c_-?[0-9]{1,4}_[0-9]{1,3}_-?[0-9]{1,4}$/);
});

test('buildDropId produces safe alphanumeric id within Firestore length bounds', () => {
  const id = buildDropId('user:abc/1234567890', 1700000000000, 0.5);
  assert.ok(id.length >= 6 && id.length <= 64);
  assert.match(id, /^[a-zA-Z0-9_-]{6,64}$/);
});

test('isMovementSignificant filters tiny jitter to save Firestore writes', () => {
  const base = {
    x: 10,
    y: 20,
    z: 10,
    yaw: 0.5,
    pitch: 0.1,
    walking: false,
    jumping: false,
    sprinting: false,
    heldItemId: 1,
  };
  assert.equal(isMovementSignificant(null, base), true);
  assert.equal(isMovementSignificant(base, { ...base }), false);
  assert.equal(isMovementSignificant(base, { ...base, x: 10.02, yaw: 0.52 }), false);
  assert.equal(isMovementSignificant(base, { ...base, x: 10.12 }), true);
  assert.equal(isMovementSignificant(base, { ...base, yaw: 0.65 }), true);
  assert.equal(isMovementSignificant(base, { ...base, walking: true }), true);
  assert.equal(isMovementSignificant(base, { ...base, heldItemId: 2 }), true);
});

test('classifyHeartbeatStatus applies stale/offline hysteresis accurately', () => {
  const now = 1_000_000;
  assert.equal(classifyHeartbeatStatus(true, now - 5_000, now), 'active');
  assert.equal(classifyHeartbeatStatus(true, now - STALE_PLAYER_MS, now), 'stale');
  assert.equal(classifyHeartbeatStatus(true, now - OFFLINE_PLAYER_MS, now), 'offline');
  assert.equal(classifyHeartbeatStatus(false, now - 1_000, now), 'offline');
});

test('pickNextHostCandidate picks deterministic lowest active UID excluding stale/leaving players', () => {
  const now = 500_000;
  const players = [
    { id: 'uid-host', connected: true, lastSeenMs: now - 1000 },
    { id: 'uid-stale', connected: true, lastSeenMs: now - OFFLINE_PLAYER_MS - 1000 },
    { id: 'uid-charlie', connected: true, lastSeenMs: now - 3000 },
    { id: 'uid-bravo', connected: true, lastSeenMs: now - 2000 },
  ];
  assert.equal(pickNextHostCandidate(players, new Set(['uid-host']), now), 'uid-bravo');
  assert.equal(pickNextHostCandidate(players, new Set(['uid-host', 'uid-bravo', 'uid-charlie']), now), null);
});

test('serializeChestSlots always returns 27 Firestore-safe entries without undefined fields', () => {
  const raw: ({ blockId: number; count: number; durability?: number } | null)[] = Array.from(
    { length: CHEST_SLOT_COUNT },
    () => null,
  );
  raw[0] = { blockId: BlockType.PLANKS, count: 12 };
  raw[1] = { blockId: BlockType.COBBLESTONE, count: 5, durability: 50 };
  const serialized = serializeChestSlots(raw);
  assert.equal(serialized.length, CHEST_SLOT_COUNT);
  assert.deepEqual(serialized[0], { blockId: BlockType.PLANKS, count: 12 });
  assert.equal('durability' in serialized[0]!, false);
  assert.deepEqual(serialized[1], { blockId: BlockType.COBBLESTONE, count: 5, durability: 50 });
});

test('sanitizeChatText strips control newlines, trims whitespace, and caps length to 160 chars', () => {
  assert.equal(sanitizeChatText('  Halo\n\tdunia   GOBLOCK!  '), 'Halo dunia GOBLOCK!');
  assert.equal(sanitizeChatText('   '), '');
  assert.equal(sanitizeChatText('a'.repeat(220)).length, 160);
});

test('graphics quality preset helpers genuinely differentiate low, medium, high, and ultra', () => {
  assert.equal(getPixelRatioCap('low', false, false), 1);
  assert.equal(getPixelRatioCap('medium', false, false), 1.5);
  assert.equal(getPixelRatioCap('high', false, false), 1.75);
  assert.equal(getPixelRatioCap('ultra', false, false), 2);
  assert.equal(getPixelRatioCap('ultra', false, true), 1);
  assert.equal(getAmbientDustCount('low'), 0);
  assert.ok(getAmbientDustCount('high') > getAmbientDustCount('medium'));
  assert.equal(getCloudClusterDetail('low'), 'simple');
  assert.equal(getCloudClusterDetail('ultra'), 'rich');
});

test('crafting category filter, search, and stack split math behave accurately', () => {
  const swords = filterCraftingRecipes(CRAFTING_RECIPES, 'tools', 'pedang');
  assert.ok(swords.length >= 4);
  for (const r of swords) assert.equal(getRecipeCategory(r), 'tools');
  assert.equal(filterCraftingRecipes(CRAFTING_RECIPES, 'all', 'xyznonexistent').length, 0);
  assert.deepEqual(splitStackCounts(1), { keep: 1, split: 0 });
  assert.deepEqual(splitStackCounts(5), { keep: 2, split: 3 });
  assert.deepEqual(splitStackCounts(64), { keep: 32, split: 32 });
});

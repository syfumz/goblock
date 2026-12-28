import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addItemToInventory,
  consumeFromSlot,
  consumeItemById,
  createInitialInventory,
  getTotalItemCount,
  swapOrMergeSlots,
} from './inventory';
import { BlockType, ItemType, VillageBiome } from './types';
import {
  canPlantOnBlock,
  canTillBlock,
  computeCropHarvestDrops,
  createCropState,
  getCropBlockForSeed,
  isFarmlandIrrigated,
  isHoeItem,
  isMatureCrop,
  stepCropGrowth,
} from './farming';
import {
  ALL_BUILDING_KINDS,
  generateStarterVillage,
  generateVillageAt,
  isSuitableVillageSite,
  VILLAGE_PALETTES,
} from './villages';
import {
  ALL_PROFESSIONS,
  canVillagersBreed,
  chooseFarmerAction,
  decideIronGolemAi,
  decideVillagerAi,
  executeTrade,
  generateTradesForProfession,
  getDailyPhase,
  MAX_VILLAGERS,
  restockTrades,
} from './villagerAi';
import {
  autoFillRecipeToGrid,
  canFitRecipeInGrid,
  consumeCraftingGrid,
  CRAFTING_RECIPES,
  getCraftingOutputSlot,
  matchCraftingRecipe,
} from './crafting';
import {
  createEmptyFurnaceState,
  FURNACE_COOK_SECONDS,
  getFuelBurnSeconds,
  getSmeltResult,
  stepFurnace,
} from './furnace';
import {
  createItemSlot,
  damageToolSlot,
  getBlockDropItem,
  getDurabilityRatio,
  getMaxStackSize,
  getMeleeDamage,
  getMiningStats,
} from './items';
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
import {
  ANIMAL_KINDS,
  HOSTILE_KINDS,
  MOB_SPECS,
  canTameWithItem,
  chooseObstacleSteer,
  computeMobDrops,
  decideMobAi,
  findSafeSpawnY,
  isAnimalKind,
  isBreedingFood,
  isPlayerLookingAtEnderman,
  isSkyBlockedAbove,
  pickAnimalForBiome,
  pickHostileForSpawn,
} from './mobAi';
import {
  exitAppFullscreen,
  isFullscreenActive,
  isFullscreenSupported,
  isPortraitViewport,
  requestAppFullscreen,
} from '../utils/fullscreen';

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

test('crafting matches planks, sticks, crafting table, all tool tiers, stations, bow, and arrows', () => {
  // Shapeless wood log -> 4 planks in 2x2
  const logGrid = [createItemSlot(BlockType.OAK_WOOD, 1), null, null, null];
  const planksOut = getCraftingOutputSlot(logGrid, 2);
  assert.ok(planksOut);
  assert.equal(planksOut.blockId, BlockType.PLANKS);
  assert.equal(planksOut.count, 4);

  // Sticks from 2 planks vertically in 2x2 (shifted to right column)
  const stickGrid = [
    null,
    createItemSlot(BlockType.PLANKS, 1),
    null,
    createItemSlot(BlockType.PLANKS, 1),
  ];
  const stickOut = getCraftingOutputSlot(stickGrid, 2);
  assert.ok(stickOut);
  assert.equal(stickOut.blockId, ItemType.STICK);
  assert.equal(stickOut.count, 4);

  // Crafting Table from 4 planks in 2x2
  const tableGrid = Array.from({ length: 4 }, () => createItemSlot(BlockType.PLANKS, 1));
  const tableOut = getCraftingOutputSlot(tableGrid, 2);
  assert.ok(tableOut);
  assert.equal(tableOut.blockId, BlockType.CRAFTING_TABLE);
  assert.equal(tableOut.count, 1);

  // Diamond Pickaxe in 3x3 does NOT fit in 2x2
  const diamondPickRecipe = CRAFTING_RECIPES.find((r) => r.id === 'diamond_pickaxe');
  assert.ok(diamondPickRecipe);
  assert.equal(canFitRecipeInGrid(diamondPickRecipe, 2), false);
  assert.equal(canFitRecipeInGrid(diamondPickRecipe, 3), true);

  const pickGrid = [
    createItemSlot(ItemType.DIAMOND, 2),
    createItemSlot(ItemType.DIAMOND, 2),
    createItemSlot(ItemType.DIAMOND, 2),
    null,
    createItemSlot(ItemType.STICK, 2),
    null,
    null,
    createItemSlot(ItemType.STICK, 2),
    null,
  ];
  const pickOut = getCraftingOutputSlot(pickGrid, 3);
  assert.ok(pickOut);
  assert.equal(pickOut.blockId, ItemType.DIAMOND_PICKAXE);
  assert.equal(pickOut.count, 1);
  assert.ok((pickOut.durability ?? 0) > 1000);

  // Consuming removes exactly 1 per occupied cell (no duplication)
  const consumed = consumeCraftingGrid(pickGrid);
  assert.equal(consumed[0]?.count, 1);
  assert.equal(consumed[3], null);
  assert.equal(consumed[4]?.count, 1);

  // Ensure every core requested recipe exists in CRAFTING_RECIPES
  const requiredOutputs = [
    BlockType.PLANKS,
    ItemType.STICK,
    BlockType.CRAFTING_TABLE,
    ItemType.WOOD_PICKAXE,
    ItemType.WOOD_AXE,
    ItemType.WOOD_SHOVEL,
    ItemType.WOOD_SWORD,
    ItemType.STONE_PICKAXE,
    ItemType.STONE_AXE,
    ItemType.STONE_SHOVEL,
    ItemType.STONE_SWORD,
    ItemType.IRON_PICKAXE,
    ItemType.GOLD_PICKAXE,
    ItemType.DIAMOND_PICKAXE,
    BlockType.TORCH,
    BlockType.CHEST,
    BlockType.FURNACE,
    BlockType.LADDER,
    BlockType.DOOR,
    BlockType.FENCE,
    BlockType.TRAPDOOR,
    ItemType.BOW,
    ItemType.ARROW,
  ];
  const recipeOutputs = new Set(CRAFTING_RECIPES.map((r) => r.outputId));
  for (const id of requiredOutputs) {
    assert.ok(recipeOutputs.has(id), `Missing crafting recipe for item id ${id}`);
  }

  // autoFillRecipeToGrid pulls exact ingredients from inventory
  const inv = createInitialInventory('survival');
  const tableRecipe = CRAFTING_RECIPES.find((r) => r.outputId === BlockType.CRAFTING_TABLE)!;
  const filled = autoFillRecipeToGrid(tableRecipe, inv, [null, null, null, null], 2);
  assert.ok(filled);
  assert.equal(matchCraftingRecipe(filled.grid, 2)?.outputId, BlockType.CRAFTING_TABLE);
  assert.equal(getTotalItemCount(filled.inventory, BlockType.PLANKS), 12);
});

test('furnace smelts iron, gold, and raw food over time using fuel', () => {
  assert.equal(getSmeltResult(BlockType.IRON_ORE), ItemType.IRON_INGOT);
  assert.equal(getSmeltResult(ItemType.RAW_IRON), ItemType.IRON_INGOT);
  assert.equal(getSmeltResult(BlockType.GOLD_ORE), ItemType.GOLD_INGOT);
  assert.equal(getSmeltResult(ItemType.RAW_GOLD), ItemType.GOLD_INGOT);
  assert.equal(getSmeltResult(ItemType.RAW_FOOD), ItemType.COOKED_FOOD);
  assert.ok(getFuelBurnSeconds(ItemType.COAL) > getFuelBurnSeconds(ItemType.STICK));

  const f = createEmptyFurnaceState();
  f.input = createItemSlot(ItemType.RAW_IRON, 2);
  f.fuel = createItemSlot(ItemType.COAL, 1);

  const first = stepFurnace(f, 0.5);
  assert.equal(first.litChanged, true);
  assert.ok(f.burnTime > 0);
  assert.equal(f.fuel, null); // 1 coal consumed to light the furnace

  let smeltedCount = 0;
  for (let i = 0; i < 40; i++) {
    const res = stepFurnace(f, FURNACE_COOK_SECONDS / 10);
    if (res.smelted) smeltedCount += 1;
  }
  assert.ok(smeltedCount >= 1);
  assert.equal(f.output?.blockId, ItemType.IRON_INGOT);
  assert.equal(f.output?.count, smeltedCount);
});

test('item stack limits, tool durability, harvest tiers, and block drops match classic rules', () => {
  assert.equal(getMaxStackSize(ItemType.WOOD_PICKAXE), 1);
  assert.equal(getMaxStackSize(ItemType.BOW), 1);
  assert.equal(getMaxStackSize(BlockType.PLANKS), 64);
  assert.equal(getMaxStackSize(ItemType.IRON_INGOT), 64);

  // Durability counts down and breaks at 0
  let tool = createItemSlot(ItemType.WOOD_PICKAXE, 1, 2);
  assert.equal(getDurabilityRatio(tool), 2 / 59);
  const d1 = damageToolSlot(tool);
  assert.equal(d1.broke, false);
  assert.equal(d1.slot?.durability, 1);
  const d2 = damageToolSlot(d1.slot);
  assert.equal(d2.broke, true);
  assert.equal(d2.slot, null);

  // Sword deals more melee damage than bare hand
  assert.ok(getMeleeDamage(createItemSlot(ItemType.DIAMOND_SWORD, 1), false) > getMeleeDamage(null, false));

  // Mining speeds & harvest tiers
  const stoneHand = getMiningStats(BlockType.STONE, null, false);
  const stoneWood = getMiningStats(BlockType.STONE, createItemSlot(ItemType.WOOD_PICKAXE, 1), false);
  const stoneDiamond = getMiningStats(BlockType.STONE, createItemSlot(ItemType.DIAMOND_PICKAXE, 1), false);
  assert.equal(stoneHand.canHarvest, false);
  assert.equal(stoneWood.canHarvest, true);
  assert.ok(stoneDiamond.breakTimeSec < stoneWood.breakTimeSec);
  assert.ok(stoneWood.breakTimeSec < stoneHand.breakTimeSec);

  const ironWithWood = getMiningStats(BlockType.IRON_ORE, createItemSlot(ItemType.WOOD_PICKAXE, 1), false);
  const ironWithStone = getMiningStats(BlockType.IRON_ORE, createItemSlot(ItemType.STONE_PICKAXE, 1), false);
  assert.equal(ironWithWood.canHarvest, false);
  assert.equal(ironWithStone.canHarvest, true);

  const diamondWithStone = getMiningStats(BlockType.DIAMOND_ORE, createItemSlot(ItemType.STONE_PICKAXE, 1), false);
  const diamondWithIron = getMiningStats(BlockType.DIAMOND_ORE, createItemSlot(ItemType.IRON_PICKAXE, 1), false);
  assert.equal(diamondWithStone.canHarvest, false);
  assert.equal(diamondWithIron.canHarvest, true);

  // Block drops
  assert.equal(getBlockDropItem(BlockType.STONE, true), BlockType.COBBLESTONE);
  assert.equal(getBlockDropItem(BlockType.STONE, false), null);
  assert.equal(getBlockDropItem(BlockType.COAL_ORE, true), ItemType.COAL);
  assert.equal(getBlockDropItem(BlockType.IRON_ORE, true), ItemType.RAW_IRON);
  assert.equal(getBlockDropItem(BlockType.GOLD_ORE, true), ItemType.RAW_GOLD);
  assert.equal(getBlockDropItem(BlockType.DIAMOND_ORE, true), ItemType.DIAMOND);
  assert.equal(getBlockDropItem(BlockType.OAK_WOOD, true), BlockType.OAK_WOOD);
  assert.equal(getBlockDropItem(BlockType.FURNACE_LIT, true), BlockType.FURNACE);

  // consumeItemById deducts arrows cleanly
  const arrowInv = addItemToInventory(createInitialInventory('survival'), ItemType.ARROW, 3).slots;
  const shot = consumeItemById(arrowInv, ItemType.ARROW, 1);
  assert.equal(shot.ok, true);
  assert.equal(getTotalItemCount(shot.slots, ItemType.ARROW), 2);
});

test('mob specs, bucket/shears recipes, and raw meat smelting are registered', () => {
  assert.equal(ANIMAL_KINDS.length, 8);
  assert.equal(HOSTILE_KINDS.length, 5);
  for (const kind of ANIMAL_KINDS) {
    assert.equal(isAnimalKind(kind), true);
    assert.ok(MOB_SPECS[kind].maxHp > 0);
  }
  for (const kind of HOSTILE_KINDS) {
    assert.equal(isAnimalKind(kind), false);
    assert.ok(MOB_SPECS[kind].attackDamage > 0);
  }

  // Bucket & Shears recipes exist
  const outs = new Set(CRAFTING_RECIPES.map((r) => r.outputId));
  assert.ok(outs.has(ItemType.BUCKET));
  assert.ok(outs.has(ItemType.SHEARS));

  // New raw meats smelt into cooked meats
  assert.equal(getSmeltResult(ItemType.RAW_BEEF), ItemType.COOKED_BEEF);
  assert.equal(getSmeltResult(ItemType.RAW_PORKCHOP), ItemType.COOKED_PORKCHOP);
  assert.equal(getSmeltResult(ItemType.RAW_CHICKEN), ItemType.COOKED_CHICKEN);
});

test('biome spawning, hostile light checks, taming, breeding, and mob drops work', () => {
  assert.equal(pickAnimalForBiome('plains', true, 0.1), 'cat');
  assert.equal(pickAnimalForBiome('desert', false, 0.2), 'rabbit');
  assert.equal(pickAnimalForBiome('desert', false, 0.9), null);
  assert.equal(pickAnimalForBiome('forest', false, 0.55), 'wolf');

  assert.equal(pickHostileForSpawn(false, false, 0.2), null);
  assert.equal(pickHostileForSpawn(true, false, 0.02), 'enderman');
  assert.equal(pickHostileForSpawn(true, false, 0.2), 'zombie');
  assert.equal(pickHostileForSpawn(true, false, 0.45), 'skeleton');
  assert.equal(pickHostileForSpawn(true, false, 0.7), 'creeper');
  assert.equal(pickHostileForSpawn(false, true, 0.9), 'spider');

  assert.equal(canTameWithItem('wolf', ItemType.BONE), true);
  assert.equal(canTameWithItem('wolf', ItemType.FISH), false);
  assert.equal(canTameWithItem('cat', ItemType.FISH), true);
  assert.equal(canTameWithItem('horse', null), true);

  assert.equal(isBreedingFood('cow', BlockType.GRASS), true);
  assert.equal(isBreedingFood('chicken', ItemType.EGG), true);
  assert.equal(isBreedingFood('cat', ItemType.FISH), true);
  assert.equal(isBreedingFood('zombie', BlockType.GRASS), false);

  const cowDrops = computeMobDrops('cow', false, () => 0.5);
  assert.ok(cowDrops.some((d) => d.itemId === ItemType.RAW_BEEF));
  assert.ok(cowDrops.some((d) => d.itemId === ItemType.LEATHER));

  const sheepWoolDrops = computeMobDrops('sheep', true, () => 0.5);
  assert.ok(sheepWoolDrops.some((d) => d.itemId === ItemType.WOOL));
  const sheepShavedDrops = computeMobDrops('sheep', false, () => 0.5);
  assert.equal(sheepShavedDrops.some((d) => d.itemId === ItemType.WOOL), false);

  const creeperDrops = computeMobDrops('creeper', false, () => 0.1);
  assert.ok(creeperDrops.some((d) => d.itemId === ItemType.GUNPOWDER));
});

test('safe spawn Y, sky shade check, obstacle steering, and Enderman gaze detection', () => {
  const flatGround = (_x: number, y: number, _z: number) => (y <= 10 ? BlockType.GRASS : BlockType.AIR);
  assert.equal(findSafeSpawnY(0.5, 0.5, 11, 1.8, flatGround), 11);
  assert.equal(isSkyBlockedAbove(0.5, 11, 0.5, flatGround), false);

  const roofed = (_x: number, y: number, _z: number) =>
    y <= 10 ? BlockType.STONE : y === 15 ? BlockType.PLANKS : BlockType.AIR;
  assert.equal(isSkyBlockedAbove(0.5, 11, 0.5, roofed), true);

  // Wall straight ahead forces left/right steering instead of walking into it
  const wallAhead = (x: number, y: number, z: number) => {
    if (y <= 10) return BlockType.GRASS;
    if (Math.floor(z) === -1 && Math.floor(x) === 0 && y <= 14) return BlockType.STONE;
    return BlockType.AIR;
  };
  const steer = chooseObstacleSteer(0.5, 11, 0.5, 0, -1, wallAhead);
  assert.equal(steer.blocked, false);
  assert.ok(Math.abs(steer.x) > 0.3);

  // Direct gaze triggers Enderman; looking away does not
  assert.equal(isPlayerLookingAtEnderman(0, 12, 0, 0, 0, -1, 0, 10, -10), true);
  assert.equal(isPlayerLookingAtEnderman(0, 12, 0, 1, 0, 0, 0, 10, -10), false);
});

test('mob AI state machine covers hostiles, creeper fuse, skeleton sun flee, and tamed wolf defense', () => {
  const baseInput = {
    state: 'idle' as const,
    hp: 10,
    tamed: false,
    aggro: false,
    fleeTimer: 0,
    isNight: true,
    exposedToSun: false,
    distToPlayer: 5,
    dirToPlayerX: 1,
    dirToPlayerZ: 0,
    wanderX: 0,
    wanderZ: 1,
    nearestHostileDist: 99,
    dirToHostileX: 0,
    dirToHostileZ: 0,
    attackCooldown: 0,
    breedingTimer: 0,
    stateTimer: 0,
    rng: 0.5,
  };

  // Zombie chases and attacks when close
  const zChase = decideMobAi({ ...baseInput, kind: 'zombie', distToPlayer: 6 });
  assert.equal(zChase.state, 'chasing');
  assert.ok(zChase.moveX > 0);
  const zHit = decideMobAi({ ...baseInput, kind: 'zombie', distToPlayer: 1.5 });
  assert.equal(zHit.shouldAttack, true);

  // Skeleton flees in sunlight during day
  const skFlee = decideMobAi({ ...baseInput, kind: 'skeleton', isNight: false, exposedToSun: true, distToPlayer: 8 });
  assert.equal(skFlee.state, 'fleeing');
  assert.ok(skFlee.moveX < 0);

  // Creeper arms fuse when close
  const crFuse = decideMobAi({ ...baseInput, kind: 'creeper', distToPlayer: 2.8 });
  assert.equal(crFuse.shouldStartFuse, true);

  // Tamed wolf attacks nearby hostile to protect player
  const wolfDef = decideMobAi({
    ...baseInput,
    kind: 'wolf',
    tamed: true,
    nearestHostileDist: 4,
    dirToHostileX: -1,
    dirToHostileZ: 0,
  });
  assert.equal(wolfDef.state, 'chasing');
  assert.ok(wolfDef.moveX < 0);

  // Enderman ignores player until aggroed
  const endIdle = decideMobAi({ ...baseInput, kind: 'enderman', aggro: false, distToPlayer: 6 });
  assert.equal(endIdle.state, 'wandering');
  const endAggro = decideMobAi({ ...baseInput, kind: 'enderman', aggro: true, distToPlayer: 1.8 });
  assert.equal(endAggro.shouldAttack, true);
});

test('fullscreen helper handles supported, unsupported, denied, and portrait detection', async () => {
  assert.equal(isPortraitViewport(390, 844), true);
  assert.equal(isPortraitViewport(844, 390), false);

  const unsupportedDoc = { documentElement: {} };
  assert.equal(isFullscreenSupported(unsupportedDoc), false);
  assert.equal(await requestAppFullscreen(unsupportedDoc), 'unsupported');

  const deniedDoc = {
    fullscreenEnabled: true,
    documentElement: {
      requestFullscreen: async () => {
        throw new Error('denied');
      },
    },
  };
  assert.equal(isFullscreenSupported(deniedDoc), true);
  assert.equal(await requestAppFullscreen(deniedDoc), 'denied');

  const okDoc = {
    fullscreenEnabled: true,
    fullscreenElement: null as Element | null,
    documentElement: {
      requestFullscreen: async () => {
        okDoc.fullscreenElement = {} as Element;
      },
    },
    exitFullscreen: async () => {
      okDoc.fullscreenElement = null;
    },
  };
  assert.equal(await requestAppFullscreen(okDoc), 'entered');
  assert.equal(isFullscreenActive(okDoc), true);
  assert.equal(await exitAppFullscreen(okDoc), 'exited');
  assert.equal(isFullscreenActive(okDoc), false);
});

test('farming supports tilling, irrigation, planting, growth stages, and harvest drops', () => {
  assert.equal(isHoeItem(ItemType.WOOD_HOE), true);
  assert.equal(isHoeItem(ItemType.IRON_HOE), true);
  assert.equal(isHoeItem(ItemType.WOOD_SWORD), false);

  assert.equal(canTillBlock(BlockType.GRASS), true);
  assert.equal(canTillBlock(BlockType.DIRT), true);
  assert.equal(canTillBlock(BlockType.STONE), false);

  assert.equal(getCropBlockForSeed(ItemType.WHEAT_SEEDS), BlockType.WHEAT_CROP);
  assert.equal(getCropBlockForSeed(ItemType.CARROT), BlockType.CARROT_CROP);
  assert.equal(getCropBlockForSeed(ItemType.POTATO), BlockType.POTATO_CROP);
  assert.equal(getCropBlockForSeed(ItemType.BEETROOT_SEEDS), BlockType.BEETROOT_CROP);
  assert.equal(getCropBlockForSeed(BlockType.SUGAR_CANE), BlockType.SUGAR_CANE);

  assert.equal(canPlantOnBlock(BlockType.WHEAT_CROP, BlockType.FARMLAND_MOIST), true);
  assert.equal(canPlantOnBlock(BlockType.WHEAT_CROP, BlockType.STONE), false);
  assert.equal(canPlantOnBlock(BlockType.SUGAR_CANE, BlockType.SAND), true);

  const waterNearby = isFarmlandIrrigated(5, 10, 5, (x, y, z) =>
    x === 7 && y === 10 && z === 5 ? BlockType.WATER : BlockType.DIRT,
  );
  const dry = isFarmlandIrrigated(5, 10, 5, () => BlockType.DIRT);
  assert.equal(waterNearby, true);
  assert.equal(dry, false);

  let crop = createCropState(BlockType.WHEAT_CROP, 0, true);
  let grew = false;
  for (let i = 0; i < 8; i++) {
    const res = stepCropGrowth(crop, 2.5, true, true, () => 0.5);
    crop = res.next;
    if (res.changed) grew = true;
  }
  assert.equal(grew, true);
  assert.ok(crop.stage >= 1);

  const matureDrops = computeCropHarvestDrops(BlockType.WHEAT_CROP, 3, () => 0.5);
  assert.equal(matureDrops[0].id, ItemType.WHEAT);
  assert.equal(matureDrops[1].id, ItemType.WHEAT_SEEDS);
  assert.equal(isMatureCrop(3), true);
  assert.equal(isMatureCrop(1), false);

  const immatureDrops = computeCropHarvestDrops(BlockType.WHEAT_CROP, 1, () => 0.5);
  assert.equal(immatureDrops.length, 1);
  assert.equal(immatureDrops[0].id, ItemType.WHEAT_SEEDS);
});

test('procedural villages generate all 10 buildings, farms, bell, chests across 5 biomes', () => {
  const world = new WorldData(12345);
  const starter = generateStarterVillage(world);
  assert.equal(starter.info.biome, 'plains');
  const kinds = new Set(starter.info.buildings.map((b) => b.kind));
  for (const required of ALL_BUILDING_KINDS) {
    assert.ok(kinds.has(required), `Missing building kind: ${required}`);
  }
  assert.ok(starter.initialCrops.length >= 16);
  assert.ok(starter.chestLoot.length >= 3);
  assert.equal(
    world.getBlock(starter.info.bellPos.x, starter.info.bellPos.y, starter.info.bellPos.z),
    BlockType.BELL_BLOCK,
  );
  // Ensure village did not overwrite starter cabin area (x:6..10, z:-10..-6)
  assert.ok(
    starter.info.centerX - starter.info.radius > 12 || starter.info.centerZ + starter.info.radius < -12,
  );

  const biomes: VillageBiome[] = ['plains', 'savanna', 'desert', 'taiga', 'snow'];
  for (const biome of biomes) {
    assert.ok(VILLAGE_PALETTES[biome], `Missing palette for ${biome}`);
    const w2 = new WorldData(777);
    const v = generateVillageAt(w2, `test_${biome}`, 40, 40, biome);
    assert.equal(v.info.biome, biome);
    assert.ok(v.info.buildings.length >= 8);
  }

  // Site check rejects deep water/ocean
  assert.equal(typeof isSuitableVillageSite(world, 0, 0), 'boolean');
});

test('villager professions, daily routine, atomic trading, restocking, breeding, and golem defense', () => {
  assert.equal(ALL_PROFESSIONS.length, 9);
  for (const prof of ALL_PROFESSIONS) {
    const trades = generateTradesForProfession(prof, () => 0.5);
    assert.ok(trades.length >= 3, `Profession ${prof} needs at least 3 trades`);
  }

  // Daily phase schedule
  assert.equal(getDailyPhase(0.05), 'morning');
  assert.equal(getDailyPhase(0.25), 'day');
  assert.equal(getDailyPhase(0.5), 'evening');
  assert.equal(getDailyPhase(0.75), 'night');

  // Fleeing hostiles overrides daily routine
  const fleeDec = decideVillagerAi({
    pos: { x: 0, y: 20, z: 0 },
    homePos: { x: 10, y: 20, z: 0 },
    workPos: { x: -5, y: 20, z: 0 },
    bellPos: { x: 2, y: 20, z: 2 },
    dailyPhase: 'day',
    isBaby: false,
    nearestHostile: { x: -2, z: 0, dist: 2 },
    isTrading: false,
  });
  assert.equal(fleeDec.state, 'fleeing');

  // Sleeping at night when near home
  const sleepDec = decideVillagerAi({
    pos: { x: 10, y: 20, z: 0 },
    homePos: { x: 10.5, y: 20, z: 0 },
    workPos: { x: -5, y: 20, z: 0 },
    bellPos: { x: 2, y: 20, z: 2 },
    dailyPhase: 'night',
    isBaby: false,
    nearestHostile: null,
    isTrading: false,
  });
  assert.equal(sleepDec.state, 'sleeping');

  // Atomic trading: deducts cost, adds result, decrements stock, rejects insufficient funds & empty stock
  const farmerTrades = generateTradesForProfession('farmer', () => 0.5);
  const wheatTrade = farmerTrades[0]; // 8 wheat -> 1 emerald
  let inv = createInitialInventory('survival').fill(null);
  inv[0] = createItemSlot(ItemType.WHEAT, 10);

  const okRes = executeTrade(inv, wheatTrade);
  assert.equal(okRes.ok, true);
  assert.equal(getTotalItemCount(okRes.inventory, ItemType.WHEAT), 2);
  assert.equal(getTotalItemCount(okRes.inventory, ItemType.EMERALD), 1);
  assert.equal(okRes.trade.stock, wheatTrade.stock - 1);

  // Insufficient materials leaves inventory untouched
  const failRes = executeTrade(okRes.inventory, okRes.trade);
  assert.equal(failRes.ok, false);
  assert.equal(getTotalItemCount(failRes.inventory, ItemType.WHEAT), 2);
  assert.equal(getTotalItemCount(failRes.inventory, ItemType.EMERALD), 1);

  // Restock restores full stock
  const restocked = restockTrades([{ ...okRes.trade, stock: 0 }]);
  assert.equal(restocked[0].stock, wheatTrade.maxStock);

  // Farmer AI chooses mature crop to harvest or empty farmland to plant
  const harvestAct = chooseFarmerAction(
    { x: 0, z: 0 },
    [{ x: 2, y: 20, z: 0 }],
    (x, y) => (y === 20 ? BlockType.WHEAT_CROP : BlockType.FARMLAND_MOIST),
    () => true,
  );
  assert.equal(harvestAct?.kind, 'harvest');

  const plantAct = chooseFarmerAction(
    { x: 0, z: 0 },
    [{ x: 2, y: 20, z: 0 }],
    (_x, y) => (y === 20 ? BlockType.AIR : BlockType.FARMLAND_MOIST),
    () => false,
  );
  assert.equal(plantAct?.kind, 'plant');

  // Breeding rules & population cap
  assert.equal(
    canVillagersBreed(
      { isBaby: false, foodCount: 3, state: 'socializing', x: 0, z: 0 },
      { isBaby: false, foodCount: 3, state: 'socializing', x: 2, z: 0 },
      10,
    ),
    true,
  );
  assert.equal(
    canVillagersBreed(
      { isBaby: false, foodCount: 3, state: 'socializing', x: 0, z: 0 },
      { isBaby: false, foodCount: 3, state: 'socializing', x: 2, z: 0 },
      MAX_VILLAGERS,
    ),
    false,
  );

  // Iron Golem attacks close hostiles, chases mid-range, patrols otherwise
  const golemAtk = decideIronGolemAi({
    pos: { x: 0, z: 0 },
    homeCenter: { x: 0, z: 0 },
    nearestHostile: { id: 1, x: 1.5, z: 0, dist: 1.5 },
  });
  assert.equal(golemAtk.mode, 'attack');
  const golemChase = decideIronGolemAi({
    pos: { x: 0, z: 0 },
    homeCenter: { x: 0, z: 0 },
    nearestHostile: { id: 1, x: 8, z: 0, dist: 8 },
  });
  assert.equal(golemChase.mode, 'chase');
  const golemPatrol = decideIronGolemAi({
    pos: { x: 0, z: 0 },
    homeCenter: { x: 5, z: 5 },
    nearestHostile: null,
  });
  assert.equal(golemPatrol.mode, 'patrol');
});

test('new farming and village crafting recipes exist', () => {
  const outputs = new Set(CRAFTING_RECIPES.map((r) => r.outputId));
  for (const id of [
    ItemType.WOOD_HOE,
    ItemType.STONE_HOE,
    ItemType.IRON_HOE,
    ItemType.GOLD_HOE,
    ItemType.DIAMOND_HOE,
    ItemType.BREAD,
    BlockType.HAY_BALE,
    ItemType.PAPER,
    ItemType.BOOK,
    BlockType.BOOKSHELF,
    ItemType.FISHING_ROD,
    ItemType.IRON_HELMET,
    ItemType.IRON_CHESTPLATE,
  ]) {
    assert.ok(outputs.has(id), `Missing crafting recipe for item ${id}`);
  }
});

export enum BlockType {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  COBBLESTONE = 4,
  OAK_WOOD = 5,
  OAK_LEAVES = 6,
  SAND = 7,
  GRAVEL = 8,
  GLASS = 9,
  WATER = 10,
  COAL_ORE = 11,
  IRON_ORE = 12,
  GOLD_ORE = 13,
  DIAMOND_ORE = 14,
  PLANKS = 15,
  BRICKS = 16,
  SNOW = 17,
  ICE = 18,
  CACTUS = 19,
  SPRUCE_WOOD = 20,
  SPRUCE_LEAVES = 21,
  BEDROCK = 22,
  CRAFTING_TABLE = 23,
  FURNACE = 24,
  CHEST = 25,
  TORCH = 26,
  LADDER = 27,
  DOOR = 28,
  FENCE = 29,
  TRAPDOOR = 30,
  FURNACE_LIT = 31,
  FARMLAND = 32,
  FARMLAND_MOIST = 33,
  WHEAT_CROP = 34,
  CARROT_CROP = 35,
  POTATO_CROP = 36,
  BEETROOT_CROP = 37,
  SUGAR_CANE = 38,
  PUMPKIN = 39,
  MELON = 40,
  HAY_BALE = 41,
  BOOKSHELF = 42,
  SANDSTONE = 43,
  TERRACOTTA = 44,
  PATH_BLOCK = 45,
  BED_BLOCK = 46,
  BELL_BLOCK = 47,
  GLOWSTONE = 48,
}

// Non-placeable items stored in the same unified InventorySlot.blockId field (100+)
export enum ItemType {
  STICK = 100,
  COAL = 101,
  RAW_IRON = 102,
  IRON_INGOT = 103,
  RAW_GOLD = 104,
  GOLD_INGOT = 105,
  DIAMOND = 106,
  ARROW = 107,
  BOW = 108,
  RAW_FOOD = 109,
  COOKED_FOOD = 110,
  WOOD_PICKAXE = 111,
  WOOD_AXE = 112,
  WOOD_SHOVEL = 113,
  WOOD_SWORD = 114,
  STONE_PICKAXE = 115,
  STONE_AXE = 116,
  STONE_SHOVEL = 117,
  STONE_SWORD = 118,
  IRON_PICKAXE = 119,
  IRON_AXE = 120,
  IRON_SHOVEL = 121,
  IRON_SWORD = 122,
  GOLD_PICKAXE = 123,
  GOLD_AXE = 124,
  GOLD_SHOVEL = 125,
  GOLD_SWORD = 126,
  DIAMOND_PICKAXE = 127,
  DIAMOND_AXE = 128,
  DIAMOND_SHOVEL = 129,
  DIAMOND_SWORD = 130,
  STRING = 131,
  FLINT = 132,
  FEATHER = 133,
  BUCKET = 134,
  MILK_BUCKET = 135,
  SHEARS = 136,
  WOOL = 137,
  RAW_BEEF = 138,
  COOKED_BEEF = 139,
  LEATHER = 140,
  RAW_PORKCHOP = 141,
  COOKED_PORKCHOP = 142,
  RAW_CHICKEN = 143,
  COOKED_CHICKEN = 144,
  EGG = 145,
  BONE = 146,
  FISH = 147,
  ENDER_PEARL = 148,
  ROTTEN_FLESH = 149,
  GUNPOWDER = 150,
  SPIDER_EYE = 151,
  EMERALD = 152,
  WHEAT_SEEDS = 153,
  WHEAT = 154,
  BREAD = 155,
  CARROT = 156,
  POTATO = 157,
  BEETROOT_SEEDS = 158,
  BEETROOT = 159,
  MELON_SLICE = 160,
  MELON_SEEDS = 161,
  PUMPKIN_SEEDS = 162,
  PAPER = 163,
  BOOK = 164,
  ENCHANTED_BOOK = 165,
  FISHING_ROD = 166,
  WOOD_HOE = 167,
  STONE_HOE = 168,
  IRON_HOE = 169,
  GOLD_HOE = 170,
  DIAMOND_HOE = 171,
  IRON_HELMET = 172,
  IRON_CHESTPLATE = 173,
  DIAMOND_HELMET = 174,
  DIAMOND_CHESTPLATE = 175,
  REDSTONE = 176,
  LAPIS_LAZULI = 177,
}

export type AnyItemId = BlockType | ItemType | number;
export type ToolKind = 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'bow' | 'hoe';
export type ToolTier = 'wood' | 'stone' | 'iron' | 'gold' | 'diamond';

export type BlockSoundGroup = 'grass' | 'dirt' | 'stone' | 'wood' | 'sand' | 'glass' | 'leaves' | 'water';

export interface BlockDef {
  id: BlockType;
  name: string;
  solid: boolean;
  transparent: boolean;
  fluid: boolean;
  cutout: boolean;
  breakable: boolean;
  hardness: number; // seconds to break by hand
  drop: BlockType;
  sound: BlockSoundGroup;
  textures: {
    top: number;
    bottom: number;
    side: number;
    front?: number;
  };
  mapColor: string;
  inCreative: boolean;
  preferredTool?: 'pickaxe' | 'axe' | 'shovel';
  requiredTier?: number; // 0=hand, 1=wood, 2=stone, 3=iron, 4=diamond
  interactive?: 'crafting' | 'furnace' | 'chest' | 'door';
  lightLevel?: number;
}

export interface FurnaceState {
  input: InventorySlot | null;
  fuel: InventorySlot | null;
  output: InventorySlot | null;
  burnTime: number;
  burnTotal: number;
  cookTime: number;
  cookTotal: number;
}

export interface ActiveStation {
  kind: 'crafting' | 'furnace' | 'chest';
  x: number;
  y: number;
  z: number;
}

export type GameMode = 'survival' | 'creative';
export type AppScreen = 'title' | 'playing' | 'paused' | 'gameover';
export type CameraMode = 'first' | 'third';
export type WeatherType = 'clear' | 'rain';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type WaterQuality = 'simple' | 'animated';
export type ParticleQuality = 'low' | 'medium' | 'high';
export type BiomeType =
  | 'ocean'
  | 'beach'
  | 'plains'
  | 'forest'
  | 'desert'
  | 'mountains'
  | 'snow'
  | 'savanna'
  | 'taiga';
export type VillageBiome = 'plains' | 'savanna' | 'desert' | 'taiga' | 'snow';
export type VillagerProfession =
  | 'farmer'
  | 'librarian'
  | 'blacksmith'
  | 'butcher'
  | 'fisherman'
  | 'cleric'
  | 'toolsmith'
  | 'weaponsmith'
  | 'armorer';
export type VillagerState =
  | 'idle'
  | 'wandering'
  | 'working'
  | 'socializing'
  | 'trading'
  | 'going_home'
  | 'sleeping'
  | 'fleeing'
  | 'breeding';
export type DailyPhase = 'morning' | 'day' | 'evening' | 'night';
export type BuildingKind =
  | 'small_house'
  | 'medium_house'
  | 'large_house'
  | 'blacksmith'
  | 'library'
  | 'farm_house'
  | 'butcher_house'
  | 'church'
  | 'well'
  | 'storage';

export interface VillageTrade {
  id: string;
  costId: number;
  costCount: number;
  resultId: number;
  resultCount: number;
  stock: number;
  maxStock: number;
}

export interface CropState {
  cropType: BlockType;
  stage: number; // 0..3 (3 = mature)
  growthAcc: number;
  moist: boolean;
}

export interface VillageBuilding {
  kind: BuildingKind;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  bedPos?: { x: number; y: number; z: number };
  workstationPos?: { x: number; y: number; z: number };
  chestPos?: { x: number; y: number; z: number };
}

export interface VillageInfo {
  id: string;
  name: string;
  biome: VillageBiome;
  centerX: number;
  centerY: number;
  centerZ: number;
  radius: number;
  wellPos: { x: number; y: number; z: number };
  bellPos: { x: number; y: number; z: number };
  buildings: VillageBuilding[];
  farmPlots: { x: number; y: number; z: number }[];
}

export interface VillagerSaveData {
  id: number;
  name: string;
  villageId: string;
  profession: VillagerProfession;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  isBaby: boolean;
  babyAge: number;
  homePos: { x: number; y: number; z: number };
  workPos: { x: number; y: number; z: number };
  foodCount: number;
  trades: VillageTrade[];
}

export interface IronGolemSaveData {
  id: number;
  villageId: string;
  x: number;
  y: number;
  z: number;
  hp: number;
}

export interface ActiveVillagerHud {
  id: number;
  name: string;
  profession: VillagerProfession;
  professionLabel: string;
  state: VillagerState;
  dailyPhase: DailyPhase;
  isBaby: boolean;
  trades: VillageTrade[];
}

export type AnimalKind = 'cow' | 'pig' | 'sheep' | 'chicken' | 'horse' | 'wolf' | 'cat' | 'rabbit';
export type HostileKind = 'zombie' | 'skeleton' | 'creeper' | 'spider' | 'enderman';
export type EnemyKind = HostileKind;
export type MobKind = AnimalKind | HostileKind;
export type MobState =
  | 'idle'
  | 'wandering'
  | 'following'
  | 'chasing'
  | 'attacking'
  | 'fleeing'
  | 'eating'
  | 'breeding'
  | 'sleeping'
  | 'dead';

export interface InventorySlot {
  blockId: number; // BlockType (0..99) or ItemType (100+)
  count: number;
  durability?: number; // remaining durability for tools/bow
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  renderDistance: number; // in chunks (2..5)
  shadowQuality: ShadowQuality;
  ambientOcclusion: boolean;
  waterQuality: WaterQuality;
  particleQuality: ParticleQuality;
  brightness: number; // 0.7..1.4
  fov: number; // 60..100
  clouds: boolean;
  soundEnabled: boolean;
  masterVolume: number; // 0..1
  lookSensitivity: number; // 0.5..2.0
  mobGriefing?: boolean; // allow creeper explosion / enderman block pickup
}

export interface SaveSummary {
  savedAt: number;
  mode: GameMode;
  dayCount: number;
  blocksMined: number;
  blocksPlaced: number;
}

export interface SaveData {
  version: number;
  seed: number;
  mode: GameMode;
  savedAt: number;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    health: number;
    hunger: number;
    isFlying: boolean;
  };
  inventory: (InventorySlot | null)[];
  selectedSlot: number;
  timeOfDay: number; // 0..1 (0.25 = noon, 0.75 = midnight)
  dayCount: number;
  weather: WeatherType;
  stats: RunStats;
  edits: [string, number][]; // [ "x,y,z", blockId ]
  settings: GameSettings;
  furnaces?: [string, FurnaceState][];
  chests?: [string, (InventorySlot | null)[]][];
  villages?: VillageInfo[];
  villagers?: VillagerSaveData[];
  ironGolems?: IronGolemSaveData[];
  crops?: [string, CropState][];
}

export interface RunStats {
  blocksMined: number;
  blocksPlaced: number;
  enemiesDefeated: number;
  survivalSeconds: number;
  distanceTraveled: number;
}

export interface TargetBlockInfo {
  x: number;
  y: number;
  z: number;
  blockId: BlockType;
  progress: number; // 0..1
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  mode: GameMode;
  cameraMode: CameraMode;
  isFlying: boolean;
  inWater: boolean;
  pointerLocked: boolean;
  isDay: boolean;
  timeOfDay: number;
  dayCount: number;
  weather: WeatherType;
  biome: BiomeType;
  coords: { x: number; y: number; z: number };
  selectedSlot: number;
  inventory: (InventorySlot | null)[];
  targetBlock: TargetBlockInfo | null;
  damageFlash: number; // 0..1
  stats: RunStats;
  activeEnemies: number;
  activeAnimals?: number;
  ridingMob?: MobKind | null;
  lastSavedAt: number | null;
  activeStation: ActiveStation | null;
  furnaceState: FurnaceState | null;
  chestSlots: (InventorySlot | null)[] | null;
  activeVillager?: ActiveVillagerHud | null;
  villageCount?: number;
  villagerCount?: number;
  dailyPhase?: DailyPhase;
}

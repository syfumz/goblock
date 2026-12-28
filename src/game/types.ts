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
}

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
  };
  mapColor: string;
  inCreative: boolean;
}

export type GameMode = 'survival' | 'creative';
export type AppScreen = 'title' | 'playing' | 'paused' | 'gameover';
export type CameraMode = 'first' | 'third';
export type WeatherType = 'clear' | 'rain';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type WaterQuality = 'simple' | 'animated';
export type ParticleQuality = 'low' | 'medium' | 'high';
export type BiomeType = 'ocean' | 'beach' | 'plains' | 'forest' | 'desert' | 'mountains' | 'snow';
export type EnemyKind = 'zombie' | 'skeleton' | 'charger';

export interface InventorySlot {
  blockId: BlockType;
  count: number;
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
  lastSavedAt: number | null;
}

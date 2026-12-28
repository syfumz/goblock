import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getBlockDef, HOTBAR_SIZE, isPlaceableBlock } from './blocks';
import { buildChunkMesh } from './chunkMesher';
import { SoundEngine } from './audio';
import {
  createIronGolemRig,
  createMobRig,
  createPlayerRig,
  createRemotePlayerRig,
  createVillagerRig,
  IronGolemRig,
  MobRig,
  PlayerRig,
  RemotePlayerRig,
  VillagerRig,
} from './entities';
import { lerpAngle, NetDropItem, RemotePlayerState } from './netProtocol';
import {
  canPlantOnBlock,
  canTillBlock,
  computeCropHarvestDrops,
  createCropState,
  getCropBlockForSeed,
  isCropBlock,
  isFarmlandIrrigated,
  isHoeItem,
  isMatureCrop,
  stepCropGrowth,
} from './farming';
import {
  ALL_PROFESSIONS,
  canVillagersBreed,
  chooseFarmerAction,
  decideIronGolemAi,
  decideVillagerAi,
  executeTrade,
  generateTradesForProfession,
  getDailyPhase,
  MAX_GOLEMS,
  MAX_VILLAGERS,
  restockTrades,
  VILLAGER_PROFESSIONS,
} from './villagerAi';
import {
  findVillageCandidateInRegion,
  generateStarterVillage,
  generateVillageAt,
} from './villages';
import {
  AI_FAR_THROTTLE_DIST,
  canTameWithItem,
  chooseObstacleSteer,
  computeMobDrops,
  decideMobAi,
  DESPAWN_DIST,
  findSafeSpawnY,
  isAnimalKind,
  isBreedingFood,
  isPlayerLookingAtEnderman,
  isSkyBlockedAbove,
  MAX_ANIMALS,
  MAX_HOSTILES,
  MOB_SPECS,
  pickAnimalForBiome,
  pickHostileForSpawn,
  SPAWN_MAX_DIST,
  SPAWN_MIN_DIST,
} from './mobAi';
import {
  addItemToInventory,
  consumeFromSlot,
  consumeItemById,
  createInitialInventory,
  setCreativeHotbarItem,
  swapOrMergeSlots,
} from './inventory';
import {
  damageToolSlot,
  getBlockDropItem,
  getItemDef,
  getMeleeDamage,
  getMiningStats,
} from './items';
import { getCraftingOutputSlot } from './crafting';
import {
  createEmptyChestSlots,
  createEmptyFurnaceState,
  stepFurnace,
} from './furnace';
import {
  blockOverlapsBody,
  FLY_SPEED,
  JUMP_VELOCITY,
  PhysicsBody,
  raycastVoxel,
  SPRINT_SPEED,
  stepBodyPhysics,
  WALK_SPEED,
} from './physics';
import { loadGame, saveGame } from './storage';
import {
  calculateFallDamage,
  getSunElevation,
  isNightTime,
  MAX_HEALTH,
  MAX_HUNGER,
  stepSurvivalState,
  SurvivalState,
} from './survival';
import { createCrackTextures, createVoxelTextureAtlas, VoxelTextureAtlas } from './textures';
import {
  buildHeldItemMesh,
  clearHeldSlotGroup,
  createHeldVisualContext,
  disposeHeldVisualContext,
  disposeItemModelCache,
  HeldVisualContext,
} from './itemModels';
import {
  classifyTouchEnd,
  classifyTouchMove,
  getCloudClusterDetail,
  getParticleBurstCount,
  getPixelRatioCap,
  getShadowMapSize,
  getSkyColorsForTime,
  TOUCH_DRAG_THRESHOLD_PX,
  TOUCH_HOLD_BREAK_MS,
} from './graphicsConfig';
import {
  ActiveStation,
  ActiveVillagerHud,
  AppScreen,
  BlockType,
  CameraMode,
  CropState,
  DailyPhase,
  EnemyKind,
  FurnaceState,
  GameMode,
  GameSettings,
  HudSnapshot,
  InventorySlot,
  IronGolemSaveData,
  ItemType,
  MobKind,
  MobState,
  RunStats,
  SaveData,
  TargetBlockInfo,
  VillageInfo,
  VillagerProfession,
  VillagerSaveData,
  VillagerState,
  VillageTrade,
  WeatherType,
} from './types';
import { CHUNK_SIZE, chunkKey, editKey, WORLD_HEIGHT, WorldData, worldToChunk } from './worldData';

interface ChunkMeshes {
  opaque?: THREE.Mesh;
  cutout?: THREE.Mesh;
  water?: THREE.Mesh;
}

interface ActiveMob {
  id: number;
  kind: MobKind;
  rig: MobRig;
  body: PhysicsBody;
  yaw: number;
  hp: number;
  maxHp: number;
  state: MobState;
  stateTimer: number;
  wanderX: number;
  wanderZ: number;
  flashTimer: number;
  attackCooldown: number;
  windupTimer: number;
  fleeTimer: number;
  soundTimer: number;
  eggTimer: number;
  breedingTimer: number;
  breedCooldown: number;
  walkPhase: number;
  koTimer: number; // > 0 when dying topple animation plays
  strafeDir: number;
  tamed: boolean;
  aggro: boolean;
  hasWool: boolean;
  isBaby: boolean;
  burnTimer: number;
  carriedBlock: BlockType | null;
  aiThrottleAcc: number;
  lastMoveX: number;
  lastMoveZ: number;
}

interface ActiveVillager {
  id: number;
  name: string;
  villageId: string;
  profession: VillagerProfession;
  rig: VillagerRig;
  body: PhysicsBody;
  yaw: number;
  hp: number;
  maxHp: number;
  state: VillagerState;
  stateTimer: number;
  isBaby: boolean;
  babyAge: number;
  homePos: { x: number; y: number; z: number };
  workPos: { x: number; y: number; z: number };
  foodCount: number;
  breedCooldown: number;
  walkPhase: number;
  flashTimer: number;
  farmCooldown: number;
  aiThrottleAcc: number;
  lastMoveX: number;
  lastMoveZ: number;
  trades: VillageTrade[];
}

interface ActiveIronGolem {
  id: number;
  villageId: string;
  rig: IronGolemRig;
  body: PhysicsBody;
  yaw: number;
  hp: number;
  maxHp: number;
  attackCooldown: number;
  swingTimer: number;
  walkPhase: number;
  patrolTimer: number;
  patrolX: number;
  patrolZ: number;
  flashTimer: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  fromPlayer?: boolean;
}

interface DropItem {
  mesh: THREE.Mesh;
  dropId?: string;
  pickupPending?: boolean;
  pickupRetryAt?: number;
  blockId: number;
  count: number;
  durability?: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
}

interface RemotePlayerEntity {
  id: string;
  name: string;
  skinColor: string;
  rig: RemotePlayerRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  targetPitch: number;
  walking: boolean;
  jumping: boolean;
  sprinting: boolean;
  heldItemId: number;
  swingTimer: number;
  walkPhase: number;
  lastSwingSeq: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
}

const MAX_PARTICLES = 180;
const REACH_DISTANCE = 5.5;
const EYE_HEIGHT = 1.62;

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecForward = new THREE.Vector3();
const _vecRight = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _color = new THREE.Color();
const _colorTop = new THREE.Color();
const _colorHorizon = new THREE.Color();
const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onScreenChange: (screen: AppScreen) => void;
  onInventoryToggle: () => void;
  onStationOpen: () => void;
  onIconsReady: (icons: Record<number, string>) => void;
  onSaveComplete: (savedAt: number) => void;
  onNetPlayerMove?: (state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    walking: boolean;
    jumping: boolean;
    sprinting: boolean;
    heldItemId: number;
  }) => void;
  onNetPlayerSwing?: () => void;
  onNetBlockEdit?: (x: number, y: number, z: number, blockId: number) => void;
  onNetDoorToggle?: (x: number, y: number, z: number, open: boolean) => void;
  onNetChestUpdate?: (x: number, y: number, z: number, slots: (InventorySlot | null)[]) => void;
  onNetDropSpawn?: (itemId: number, count: number, x: number, y: number, z: number, vy: number, durability?: number) => void;
  onNetDropPickup?: (dropId: string) => void;
  onNetWorldTime?: (timeOfDay: number, dayCount: number, weather: WeatherType) => void;
}

export class GoblockEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private isTouch: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private atlas: VoxelTextureAtlas;
  private opaqueMat: THREE.MeshStandardMaterial;
  private cutoutMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDome: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunMesh: THREE.Mesh;
  private sunGlowMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private moonGlowMesh: THREE.Mesh;
  private starPoints: THREE.Points;
  private cloudGroup: THREE.Group;
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private dustPoints: THREE.Points;
  private dustPositions: Float32Array;
  private waterUniforms = { uTime: { value: 0 }, uWaveAmp: { value: 1 } };
  private foliageUniforms = { uTime: { value: 0 }, uWindAmp: { value: 1 } };
  private crackTextures: THREE.CanvasTexture[];

  private world: WorldData;
  private chunkGroup = new THREE.Group();
  private chunkMeshes = new Map<string, ChunkMeshes>();

  private heldVisualCtx: HeldVisualContext;
  private lastHeldVisualId = -1;
  private playerRig: PlayerRig;
  private viewModelGroup: THREE.Group;
  private viewArmGroup: THREE.Group;
  private viewItemSlot: THREE.Group;
  private viewBlockMesh: THREE.Mesh;
  private highlightBox: THREE.LineSegments;
  private crackOverlay: THREE.Mesh;

  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;

  private enemies: ActiveMob[] = [];
  private nextEnemyId = 1;
  private enemySpawnTimer = 4;
  private animalSpawnTimer = 1.5;
  private ridingMobId: number | null = null;
  private projectiles: Projectile[] = [];
  private drops: DropItem[] = [];
  private arrowGeo = new THREE.BoxGeometry(0.08, 0.08, 0.55);
  private arrowMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.7 });
  private dropGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  private sound = new SoundEngine();

  // Game state
  private screen: AppScreen = 'title';
  private inventoryOpen = false;
  private mode: GameMode = 'survival';
  private cameraMode: CameraMode = 'first';
  private settings: GameSettings;
  private isFlying = false;
  private pointerLocked = false;
  private weather: WeatherType = 'clear';
  private weatherTimer = 95;
  private lastSavedAt: number | null = null;
  private autoSaveTimer = 0;

  private playerBody: PhysicsBody = {
    x: 0.5,
    y: 22,
    z: 0.5,
    vx: 0,
    vy: 0,
    vz: 0,
    width: 0.62,
    height: 1.78,
    onGround: false,
    inWater: false,
  };
  private yaw = 0; // looking toward -Z (towards starter cabin!)
  private pitch = -0.06;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private lastSpaceTap = 0;
  private walkPhase = 0;
  private stepTimer = 0;
  private swingTimer = 0;
  private equipTimer = 0;
  private eatTimer = 0;
  private eatColorHex = '#d97706';
  private lookSwayX = 0;
  private lookSwayY = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private damageFlash = 0;
  private invulnTimer = 0;
  private attackCooldown = 0;

  private survival: SurvivalState = {
    health: MAX_HEALTH,
    hunger: MAX_HUNGER,
    timeOfDay: 0.22, // bright golden morning
    dayCount: 1,
    hungerTickAcc: 0,
    regenTickAcc: 0,
  };

  private stats: RunStats = {
    blocksMined: 0,
    blocksPlaced: 0,
    enemiesDefeated: 0,
    survivalSeconds: 0,
    distanceTraveled: 0,
  };

  private inventory: (InventorySlot | null)[] = createInitialInventory('survival');
  private selectedSlot = 0;
  private furnaces = new Map<string, FurnaceState>();
  private chests = new Map<string, (InventorySlot | null)[]>();
  private openDoors = new Set<string>();
  private activeStation: ActiveStation | null = null;
  private furnaceHudAcc = 0;

  // Multiplayer state
  private isMultiplayer = false;
  private isMpHost = false;
  private remotePlayers = new Map<string, RemotePlayerEntity>();
  private netMoveAcc = 0;
  private netTimeAcc = 0;
  private lastSentMoveSig = '';

  // Village, Villager, Iron Golem, and Farming state
  private villages: VillageInfo[] = [];
  private villagers: ActiveVillager[] = [];
  private golems: ActiveIronGolem[] = [];
  private crops = new Map<string, CropState>();
  private checkedVillageRegions = new Set<string>();
  private nextVillagerId = 1;
  private nextGolemId = 1;
  private activeVillagerId: number | null = null;
  private lastDailyPhase: DailyPhase = 'day';
  private cropTickAcc = 0;
  private regionCheckAcc = 0;

  // Mining target
  private targetBlock: TargetBlockInfo | null = null;
  private targetHitNormal = { nx: 0, ny: 1, nz: 0 };
  private miningKey = '';
  private miningProgress = 0;

  // Input state
  private keys = new Set<string>();
  private mouseLeft = false;
  private touchMove = { x: 0, y: 0 };
  private touchJump = false;
  private touchSprint = false;
  private touchBreak = false;
  private touchFlyVert = 0;
  private wasInWater = false;
  private touchPointer: {
    active: boolean;
    id: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startTime: number;
    movedPx: number;
    mode: 'undecided' | 'drag_look' | 'hold_break';
  } = {
    active: false,
    id: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTime: 0,
    movedPx: 0,
    mode: 'undecided',
  };
  private touchHoldHit: {
    x: number;
    y: number;
    z: number;
    nx: number;
    ny: number;
    nz: number;
    blockId: BlockType;
  } | null = null;
  private touchHoldProgress = 0;

  // Loop & timing
  private frameId = 0;
  private lastTime = 0;
  private titleAngle = 0;
  private hudEmitAcc = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    initialSettings: GameSettings,
    isSoftwareGl: boolean,
    isTouch: boolean,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.isSoftwareGl = isSoftwareGl;
    this.isTouch = isTouch;
    this.callbacks = callbacks;

    this.sound.setSettings(this.settings.soundEnabled, this.settings.masterVolume);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.brightness;
    this.renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.settings.graphicsQuality === 'low' ? 1 : isTouch ? 1.5 : 2),
    );
    const initialShadowSize = getShadowMapSize(this.settings.shadowQuality);
    this.renderer.shadowMap.enabled = !isSoftwareGl && initialShadowSize > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // Scene & fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x78b8f0);
    this.scene.fog = new THREE.Fog(0x78b8f0, this.getFogNear(), this.getFogFar());

    // Studio environment reflection map for PBR materials (zero external files)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Camera
    const rect = container.getBoundingClientRect();
    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov,
      Math.max(1, rect.width) / Math.max(1, rect.height),
      0.1,
      220,
    );
    this.renderer.setSize(Math.max(1, rect.width), Math.max(1, rect.height));
    this.scene.add(this.camera);

    // Sky gradient dome (classic crisp Minecraft zenith-to-horizon transition + sunrise glow)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x3b84e6) },
        uHorizonColor: { value: new THREE.Color(0xa8d4fa) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos - cameraPosition).y;
          float t = clamp(pow(max(h, 0.0), 0.55), 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, t);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(155, 20, 12), this.skyMat);
    this.skyDome.renderOrder = -10;
    this.scene.add(this.skyDome);

    // Textures, 3D held item context & shared chunk materials
    this.atlas = createVoxelTextureAtlas(this.renderer.capabilities.getMaxAnisotropy());
    this.heldVisualCtx = createHeldVisualContext(this.atlas.texture, this.atlas.itemPixelCanvases);
    this.crackTextures = createCrackTextures();
    callbacks.onIconsReady(this.atlas.iconDataUrls);

    this.opaqueMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      color: 0xffffff,
    });
    this.cutoutMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      vertexColors: true,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.02,
      color: 0xffffff,
    });
    this.foliageUniforms.uWindAmp.value = this.settings.graphicsQuality === 'low' ? 0 : 1;
    this.cutoutMat.customProgramCacheKey = () => 'goblock-cutout-sway';
    this.cutoutMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.foliageUniforms.uTime;
      shader.uniforms.uWindAmp = this.foliageUniforms.uWindAmp;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime;\nuniform float uWindAmp;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  transformed.x += sin(position.x * 0.65 + position.y * 0.4 + uTime * 1.5) * 0.026 * uWindAmp;\n  transformed.z += cos(position.z * 0.65 + uTime * 1.2) * 0.022 * uWindAmp;',
        );
    };

    this.waterMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
      roughness: 0.1,
      metalness: 0.18,
      depthWrite: false,
      color: 0xffffff,
    });
    this.waterUniforms.uWaveAmp.value = this.settings.waterQuality === 'animated' ? 1 : 0;
    this.waterMat.customProgramCacheKey = () => 'goblock-water-wave';
    this.waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterUniforms.uTime;
      shader.uniforms.uWaveAmp = this.waterUniforms.uWaveAmp;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTime;\nuniform float uWaveAmp;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  transformed.y += sin(position.x * 1.15 + uTime * 1.9) * cos(position.z * 0.95 + uTime * 1.35) * 0.045 * uWaveAmp;',
        );
    };

    // Lighting rig (warm sun key + cool hemisphere fill)
    this.hemiLight = new THREE.HemisphereLight(0xaad6ff, 0x5c5240, 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d4, 1.55);
    this.sunLight.position.set(28, 42, 22);
    this.sunLight.castShadow = !isSoftwareGl && initialShadowSize > 0;
    const mapSize = initialShadowSize > 0 ? initialShadowSize : 512;
    this.sunLight.shadow.mapSize.set(mapSize, mapSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 115;
    this.sunLight.shadow.camera.left = -30;
    this.sunLight.shadow.camera.right = 30;
    this.sunLight.shadow.camera.top = 30;
    this.sunLight.shadow.camera.bottom = -30;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Celestial sun & moon + soft layered glow halos + stars
    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0aa, fog: false }),
    );
    this.sunGlowMesh = new THREE.Mesh(
      new THREE.BoxGeometry(15, 15, 15),
      new THREE.MeshBasicMaterial({
        color: 0xffd275,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        fog: false,
      }),
    );
    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xe6eeff, fog: false }),
    );
    this.moonGlowMesh = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 11.5, 11.5),
      new THREE.MeshBasicMaterial({
        color: 0x9ab8ff,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
      }),
    );
    this.scene.add(this.sunMesh, this.sunGlowMesh, this.moonMesh, this.moonGlowMesh);

    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.48;
      const r = 115;
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r + 8;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starPoints = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xeaf2ff, size: 1.35, sizeAttenuation: true, transparent: true, opacity: 0, fog: false }),
    );
    this.scene.add(this.starPoints);

    // Multi-layered blocky drifting clouds
    this.cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.82,
      fog: true,
    });
    const cloudShadeMat = new THREE.MeshBasicMaterial({
      color: 0xe2ecf7,
      transparent: true,
      opacity: 0.65,
      fog: true,
    });
    const richClouds = getCloudClusterDetail(this.settings.graphicsQuality) === 'rich';
    for (let i = 0; i < 18; i++) {
      const cluster = new THREE.Group();
      const w = 6 + (i % 4) * 3;
      const d = 4 + (i % 3) * 2.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 1.35, d), cloudMat);
      cluster.add(base);
      if (i % 2 === 0) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.95, d * 0.68), cloudMat);
        cap.position.set((i % 3 === 0 ? 1 : -1) * w * 0.14, 0.95, 0);
        cap.userData.isDetail = true;
        cap.visible = richClouds;
        cluster.add(cap);
        const belly = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.35, d * 0.96), cloudShadeMat);
        belly.position.y = -0.82;
        belly.userData.isDetail = true;
        belly.visible = richClouds;
        cluster.add(belly);
      }
      cluster.position.set(
        ((i * 23) % 120) - 60,
        WORLD_HEIGHT + 5 + (i % 3) * 2,
        ((i * 37) % 120) - 60,
      );
      this.cloudGroup.add(cluster);
    }
    this.cloudGroup.visible = this.settings.clouds;
    this.scene.add(this.cloudGroup);

    // Rain particle streaks
    const rainCount = 320;
    this.rainPositions = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 32;
      const ry = Math.random() * 20;
      const rz = (Math.random() - 0.5) * 32;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx;
      this.rainPositions[i * 6 + 4] = ry - 0.85;
      this.rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xb6d8ff, transparent: true, opacity: 0.55 }),
    );
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // Subtle floating ambient dust motes around player
    const dustCount = 64;
    this.dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 26;
      this.dustPositions[i * 3 + 1] = Math.random() * 10 - 2;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        color: 0xfff8dc,
        size: 0.14,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    this.dustPoints.visible = this.settings.particleQuality !== 'low';
    this.scene.add(this.dustPoints);

    // World & chunks
    this.world = new WorldData(42077);
    this.scene.add(this.chunkGroup);

    // Player 3D rig (visible in third-person mode)
    this.playerRig = createPlayerRig();
    this.playerRig.group.visible = false;
    this.scene.add(this.playerRig.group);

    // First-person voxel right hand + 3D held item/tool/block viewmodel attached to camera
    this.viewModelGroup = new THREE.Group();
    this.viewModelGroup.position.set(0.56, -0.38, -0.82);
    this.viewModelGroup.visible = false;

    this.viewArmGroup = new THREE.Group();
    const fpSleeveMat = new THREE.MeshStandardMaterial({ color: 0x2d8a9e, roughness: 0.8 });
    const fpCuffMat = new THREE.MeshStandardMaterial({ color: 0x226d7d, roughness: 0.85 });
    const fpSkinMat = new THREE.MeshStandardMaterial({ color: 0xe3b18a, roughness: 0.82 });
    const fpForearm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.36), fpSkinMat);
    fpForearm.position.set(0.06, -0.06, 0.08);
    const fpCuff = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.06), fpCuffMat);
    fpCuff.position.set(0.06, -0.06, 0.27);
    const fpSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.175, 0.26), fpSleeveMat);
    fpSleeve.position.set(0.06, -0.06, 0.42);
    this.viewArmGroup.add(fpForearm, fpCuff, fpSleeve);
    this.viewArmGroup.position.set(0.0, 0.08, -0.04);
    this.viewArmGroup.rotation.set(0.32, -0.32, -0.16);
    this.viewModelGroup.add(this.viewArmGroup);

    this.viewItemSlot = new THREE.Group();
    this.viewItemSlot.position.set(0.0, 0.04, 0.0);
    this.viewModelGroup.add(this.viewItemSlot);

    // Kept hidden as legacy reference for clean fallback
    this.viewBlockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xb58d53, roughness: 0.78 }),
    );
    this.viewBlockMesh.visible = false;
    this.viewModelGroup.add(this.viewBlockMesh);

    this.camera.add(this.viewModelGroup);

    // Targeted block wireframe highlight + break crack overlay
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01));
    this.highlightBox = new THREE.LineSegments(
      hlGeo,
      new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.75 }),
    );
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    this.crackOverlay = new THREE.Mesh(
      new THREE.BoxGeometry(1.016, 1.016, 1.016),
      new THREE.MeshBasicMaterial({
        map: this.crackTextures[0],
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    this.crackOverlay.visible = false;
    this.scene.add(this.crackOverlay);

    // Pooled debris particle ring buffer (InstancedMesh)
    this.particleMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.14, 0.14, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
      MAX_PARTICLES,
    );
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 0,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // Initialize full starting chunk grid immediately so title screen shows complete world with zero missing edges
    const startCount = (this.settings.renderDistance * 2 + 1) ** 2;
    this.updateChunksAround(0, 0, startCount);
    this.resetPlayerToSpawn();
    this.updateDayNightLighting();
    this.updateHeldBlockVisual();

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind DOM events
    this.bindEvents();
    this.emitHud();

    // Start loop
    this.lastTime = performance.now();
    this.tick();
  }

  private getFogFar(): number {
    return this.settings.renderDistance * CHUNK_SIZE + 8;
  }

  private getFogNear(): number {
    return Math.max(12, this.settings.renderDistance * CHUNK_SIZE * 0.52);
  }

  private resetPlayerToSpawn(spawnIndex = 0) {
    const offsets: [number, number][] = [
      [0, 0],
      [3.2, 1.0],
      [-3.2, 1.0],
      [1.8, 3.4],
      [-1.8, 3.4],
      [4.2, -1.8],
      [-4.2, -1.8],
      [0, 4.2],
    ];
    const [ox, oz] = offsets[spawnIndex % offsets.length];
    const sx = 2.5 + ox;
    const sz = 2.5 + oz;
    // Check highest solid surface across player's footprint so player can never spawn buried in a slope
    const sy = Math.max(
      this.world.getSurfaceY(sx, sz),
      this.world.getSurfaceY(sx - 0.5, sz - 0.5),
      this.world.getSurfaceY(sx + 0.5, sz - 0.5),
      this.world.getSurfaceY(sx - 0.5, sz + 0.5),
      this.world.getSurfaceY(sx + 0.5, sz + 0.5),
    );
    this.playerBody.x = sx;
    this.playerBody.y = sy + 0.08;
    this.playerBody.z = sz;
    this.playerBody.vx = 0;
    this.playerBody.vy = 0;
    this.playerBody.vz = 0;
    this.playerBody.onGround = true;
    // Face player 0 toward cabin/vista; joining players face slightly back toward host
    this.yaw = spawnIndex === 0 ? -0.32 : Math.atan2(sx - 2.5, sz - 2.5);
    this.pitch = -0.05;
  }

  private clearAllChunks() {
    for (const meshes of this.chunkMeshes.values()) {
      this.disposeChunkMeshes(meshes);
    }
    this.chunkMeshes.clear();
  }

  private disposeChunkMeshes(meshes: ChunkMeshes) {
    if (meshes.opaque) {
      meshes.opaque.geometry.dispose();
      this.chunkGroup.remove(meshes.opaque);
    }
    if (meshes.cutout) {
      meshes.cutout.geometry.dispose();
      this.chunkGroup.remove(meshes.cutout);
    }
    if (meshes.water) {
      meshes.water.geometry.dispose();
      this.chunkGroup.remove(meshes.water);
    }
  }

  private rebuildChunk(cx: number, cz: number) {
    const key = chunkKey(cx, cz);
    const prev = this.chunkMeshes.get(key);
    if (prev) this.disposeChunkMeshes(prev);

    const geos = buildChunkMesh(this.world, cx, cz, {
      enableAO: this.settings.ambientOcclusion,
      getCropStage: (x, y, z) => this.crops.get(editKey(x, y, z))?.stage ?? 2,
      isDoorOpen: (x, y, z) => this.openDoors.has(editKey(x, y, z)),
    });
    const next: ChunkMeshes = {};
    const shadowsEnabled = !this.isSoftwareGl && getShadowMapSize(this.settings.shadowQuality) > 0;

    if (geos.opaque) {
      const m = new THREE.Mesh(geos.opaque, this.opaqueMat);
      m.receiveShadow = true;
      m.castShadow = shadowsEnabled;
      m.frustumCulled = true;
      this.chunkGroup.add(m);
      next.opaque = m;
    }
    if (geos.cutout) {
      const m = new THREE.Mesh(geos.cutout, this.cutoutMat);
      m.receiveShadow = true;
      m.castShadow = shadowsEnabled;
      m.frustumCulled = true;
      this.chunkGroup.add(m);
      next.cutout = m;
    }
    if (geos.water) {
      const m = new THREE.Mesh(geos.water, this.waterMat);
      m.renderOrder = 2;
      m.frustumCulled = true;
      this.chunkGroup.add(m);
      next.water = m;
    }

    this.chunkMeshes.set(key, next);
  }

  private updateChunksAround(wx: number, wz: number, maxBuildsPerTick = 1) {
    const centerCx = worldToChunk(wx);
    const centerCz = worldToChunk(wz);
    const dist = this.settings.renderDistance;

    // Unload far chunks
    const removed = this.world.unloadFarChunks(centerCx, centerCz, dist + 1);
    for (const key of removed) {
      const meshes = this.chunkMeshes.get(key);
      if (meshes) {
        this.disposeChunkMeshes(meshes);
        this.chunkMeshes.delete(key);
      }
    }

    // Build nearest missing chunks first
    const missing: { cx: number; cz: number; d2: number }[] = [];
    for (let dz = -dist; dz <= dist; dz++) {
      for (let dx = -dist; dx <= dist; dx++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = chunkKey(cx, cz);
        if (!this.chunkMeshes.has(key)) {
          missing.push({ cx, cz, d2: dx * dx + dz * dz });
        }
      }
    }

    if (missing.length === 0) return;
    missing.sort((a, b) => a.d2 - b.d2);
    const count = Math.min(maxBuildsPerTick, missing.length);
    for (let i = 0; i < count; i++) {
      this.rebuildChunk(missing[i].cx, missing[i].cz);
    }
  }

  // Public API invoked by React UI
  public startNewGame(mode: GameMode, customSeed?: number) {
    this.sound.unlock();
    this.sound.playClick();
    this.mode = mode;
    this.isFlying = false;
    this.isMultiplayer = false;
    this.isMpHost = false;
    this.clearRemotePlayers();
    this.openDoors.clear();
    this.clearEnemiesAndDrops();
    this.clearAllChunks();
    this.furnaces.clear();
    this.chests.clear();
    this.activeStation = null;
    this.clearVillagesAndCrops();
    this.world = new WorldData(customSeed ?? Math.floor(Math.random() * 90000) + 1000);
    this.inventory = createInitialInventory(mode);
    this.selectedSlot = 0;
    this.survival = {
      health: MAX_HEALTH,
      hunger: MAX_HUNGER,
      timeOfDay: 0.22,
      dayCount: 1,
      hungerTickAcc: 0,
      regenTickAcc: 0,
    };
    this.lastDailyPhase = getDailyPhase(this.survival.timeOfDay);
    this.stats = {
      blocksMined: 0,
      blocksPlaced: 0,
      enemiesDefeated: 0,
      survivalSeconds: 0,
      distanceTraveled: 0,
    };
    this.weather = 'clear';
    this.sound.setRaining(false);
    this.generateAndPopulateStarterVillage();
    this.resetPlayerToSpawn();
    const startCount = (this.settings.renderDistance * 2 + 1) ** 2;
    this.updateChunksAround(this.playerBody.x, this.playerBody.z, startCount);
    this.spawnStarterMeadowAnimals();
    this.updateHeldBlockVisual();
    this.setScreen('playing');
    this.inventoryOpen = false;
    this.activeVillagerId = null;
    this.clearInputs();
    this.emitHud();
  }

  public async continueSavedGame(): Promise<boolean> {
    this.sound.unlock();
    const save = await loadGame();
    if (!save) return false;

    this.mode = save.mode;
    this.settings = { ...this.settings, ...save.settings };
    this.applySettings(this.settings);

    this.isMultiplayer = false;
    this.isMpHost = false;
    this.clearRemotePlayers();
    this.openDoors.clear();
    this.clearEnemiesAndDrops();
    this.clearAllChunks();
    this.furnaces.clear();
    this.chests.clear();
    this.activeStation = null;
    this.clearVillagesAndCrops();
    if (save.furnaces) {
      for (const [k, st] of save.furnaces) {
        this.furnaces.set(k, {
          input: st.input ? { ...st.input } : null,
          fuel: st.fuel ? { ...st.fuel } : null,
          output: st.output ? { ...st.output } : null,
          burnTime: st.burnTime,
          burnTotal: st.burnTotal,
          cookTime: st.cookTime,
          cookTotal: st.cookTotal,
        });
      }
    }
    if (save.chests) {
      for (const [k, slots] of save.chests) {
        this.chests.set(
          k,
          slots.map((s) => (s ? { ...s } : null)),
        );
      }
    }
    this.world = new WorldData(save.seed, save.edits);
    if (save.crops) {
      for (const [k, cs] of save.crops) {
        this.crops.set(k, { ...cs });
      }
    }
    if (save.villages && save.villages.length > 0) {
      this.villages = save.villages.map((v) => ({
        ...v,
        buildings: v.buildings.map((b) => ({ ...b })),
        farmPlots: v.farmPlots.map((p) => ({ ...p })),
      }));
      if (save.villagers) {
        for (const vd of save.villagers) {
          this.spawnVillagerFromSave(vd);
        }
      }
      if (save.ironGolems) {
        for (const gd of save.ironGolems) {
          this.spawnIronGolemAt(gd.villageId, gd.x, gd.y, gd.z, gd.id, gd.hp);
        }
      }
    } else {
      this.generateAndPopulateStarterVillage();
    }
    this.inventory = save.inventory.length === 36 ? save.inventory : createInitialInventory(save.mode);
    this.selectedSlot = Math.max(0, Math.min(HOTBAR_SIZE - 1, save.selectedSlot || 0));
    this.survival = {
      health: save.player.health,
      hunger: save.player.hunger,
      timeOfDay: save.timeOfDay,
      dayCount: save.dayCount || 1,
      hungerTickAcc: 0,
      regenTickAcc: 0,
    };
    this.lastDailyPhase = getDailyPhase(this.survival.timeOfDay);
    this.weather = save.weather || 'clear';
    this.sound.setRaining(this.weather === 'rain');
    this.stats = save.stats ?? this.stats;
    this.isFlying = save.mode === 'creative' && !!save.player.isFlying;

    this.playerBody.x = save.player.x;
    this.playerBody.y = save.player.y;
    this.playerBody.z = save.player.z;
    this.playerBody.vx = 0;
    this.playerBody.vy = 0;
    this.playerBody.vz = 0;
    this.yaw = save.player.yaw;
    this.pitch = save.player.pitch;
    this.lastSavedAt = save.savedAt;

    const startCount = (this.settings.renderDistance * 2 + 1) ** 2;
    this.updateChunksAround(this.playerBody.x, this.playerBody.z, startCount);
    this.updateHeldBlockVisual();
    this.setScreen('playing');
    this.inventoryOpen = false;
    this.activeVillagerId = null;
    this.clearInputs();
    this.emitHud();
    return true;
  }

  public respawnPlayer() {
    this.sound.unlock();
    this.sound.playClick();
    this.survival.health = MAX_HEALTH;
    this.survival.hunger = MAX_HUNGER;
    this.damageFlash = 0;
    this.invulnTimer = 2.0;
    this.resetPlayerToSpawn();
    this.clearEnemiesAndDrops();
    this.setScreen('playing');
    this.emitHud();
  }

  public resumeGame() {
    this.sound.unlock();
    this.sound.playClick();
    this.inventoryOpen = false;
    this.activeStation = null;
    this.setScreen('playing');
    this.clearInputs();
    this.emitHud();
  }

  public pauseGame() {
    if (this.screen !== 'playing') return;
    this.exitPointerLock();
    this.clearInputs();
    this.inventoryOpen = false;
    this.activeStation = null;
    this.sound.setRaining(false);
    this.setScreen('paused');
    this.emitHud();
  }

  public returnToTitle() {
    this.exitPointerLock();
    this.clearInputs();
    this.inventoryOpen = false;
    this.activeStation = null;
    this.sound.setRaining(false);
    this.setScreen('title');
    this.emitHud();
  }

  public setInventoryOpen(open: boolean) {
    this.inventoryOpen = open;
    if (open) {
      this.activeVillagerId = null;
      this.exitPointerLock();
      this.clearInputs();
    } else {
      this.activeStation = null;
    }
    this.emitHud();
  }

  public executeVillagerTrade(tradeId: string): { ok: boolean; reason?: string } {
    if (this.activeVillagerId === null) return { ok: false, reason: 'Tidak ada penduduk' };
    const v = this.villagers.find((x) => x.id === this.activeVillagerId);
    if (!v) return { ok: false, reason: 'Penduduk tidak ditemukan' };
    const idx = v.trades.findIndex((t) => t.id === tradeId);
    if (idx < 0) return { ok: false, reason: 'Penawaran tidak tersedia' };
    const res = executeTrade(this.inventory, v.trades[idx]);
    if (!res.ok) {
      return { ok: false, reason: res.reason };
    }
    this.inventory = res.inventory;
    v.trades[idx] = res.trade;
    if (
      res.trade.costId === ItemType.BREAD ||
      res.trade.costId === ItemType.CARROT ||
      res.trade.costId === ItemType.POTATO ||
      res.trade.costId === ItemType.WHEAT
    ) {
      v.foodCount += 2;
    }
    this.sound.playPickup();
    this.spawnParticles(v.body.x, v.body.y + 1.5, v.body.z, '#10b981', 10);
    this.updateHeldBlockVisual();
    this.emitHud();
    return { ok: true };
  }

  public closeTrading() {
    this.activeVillagerId = null;
    this.emitHud();
  }

  public selectSlot(index: number) {
    if (index < 0 || index >= HOTBAR_SIZE) return;
    if (index !== this.selectedSlot) {
      this.equipTimer = 0.2;
    }
    this.selectedSlot = index;
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public swapInventorySlots(from: number, to: number) {
    this.inventory = swapOrMergeSlots(this.inventory, from, to);
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public setInventorySlots(next: (InventorySlot | null)[]) {
    this.inventory = next.map((s) => (s ? { ...s } : null));
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public craftFromGrid(grid: (InventorySlot | null)[], gridSize: 2 | 3) {
    const output = getCraftingOutputSlot(grid, gridSize);
    if (!output) return;
    const res = addItemToInventory(this.inventory, output.blockId, output.count, output.durability);
    this.inventory = res.slots;
    if (res.remaining > 0) {
      this.spawnDropItem(
        this.playerBody.x,
        this.playerBody.y + 0.6,
        this.playerBody.z,
        output.blockId,
        res.remaining,
        output.durability,
      );
    }
    this.sound.playPickup();
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public furnaceAction(
    action: 'set_input' | 'set_fuel' | 'take_output',
    slot: InventorySlot | null,
    nextInventory?: (InventorySlot | null)[],
  ) {
    if (!this.activeStation || this.activeStation.kind !== 'furnace') return;
    const key = editKey(this.activeStation.x, this.activeStation.y, this.activeStation.z);
    let st = this.furnaces.get(key);
    if (!st) {
      st = createEmptyFurnaceState();
      this.furnaces.set(key, st);
    }

    if (action === 'set_input') {
      st.input = slot ? { ...slot } : null;
      st.cookTime = 0;
    } else if (action === 'set_fuel') {
      st.fuel = slot ? { ...slot } : null;
    } else if (action === 'take_output' && st.output) {
      const taken = st.output;
      const res = addItemToInventory(this.inventory, taken.blockId, taken.count, taken.durability);
      this.inventory = res.slots;
      if (res.remaining > 0) {
        st.output = { ...taken, count: res.remaining };
      } else {
        st.output = null;
      }
      this.sound.playPickup();
    }

    if (nextInventory) {
      this.inventory = nextInventory.map((s) => (s ? { ...s } : null));
    }
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public updateChest(nextChest: (InventorySlot | null)[], nextInventory: (InventorySlot | null)[]) {
    if (!this.activeStation || this.activeStation.kind !== 'chest') return;
    const { x, y, z } = this.activeStation;
    const key = editKey(x, y, z);
    const cloned = nextChest.map((s) => (s ? { ...s } : null));
    this.chests.set(key, cloned);
    this.inventory = nextInventory.map((s) => (s ? { ...s } : null));
    if (this.isMultiplayer) {
      this.callbacks.onNetChestUpdate?.(x, y, z, cloned);
    }
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public returnItemsToInventory(items: InventorySlot[]) {
    for (const item of items) {
      if (!item) continue;
      const res = addItemToInventory(this.inventory, item.blockId, item.count, item.durability);
      this.inventory = res.slots;
      if (res.remaining > 0) {
        this.spawnDropItem(
          this.playerBody.x,
          this.playerBody.y + 0.6,
          this.playerBody.z,
          item.blockId,
          res.remaining,
          item.durability,
        );
      }
    }
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public pickCreativeBlock(itemId: number) {
    if (this.mode !== 'creative') return;
    this.inventory = setCreativeHotbarItem(this.inventory, this.selectedSlot, itemId);
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'first' ? 'third' : 'first';
    this.playerRig.group.visible = this.cameraMode === 'third' && this.screen !== 'title';
    this.viewModelGroup.visible = this.cameraMode === 'first' && this.screen === 'playing';
    this.emitHud();
  }

  public toggleFlight() {
    if (this.mode !== 'creative') return;
    this.isFlying = !this.isFlying;
    this.playerBody.vy = 0;
    this.emitHud();
  }

  public setMode(mode: GameMode) {
    this.mode = mode;
    if (mode !== 'creative') this.isFlying = false;
    this.emitHud();
  }

  public applySettings(next: GameSettings) {
    const prevAO = this.settings.ambientOcclusion;
    const prevShadowSize = getShadowMapSize(this.settings.shadowQuality);
    this.settings = { ...next };
    this.sound.setSettings(next.soundEnabled, next.masterVolume);
    this.cloudGroup.visible = next.clouds;
    const richClouds = getCloudClusterDetail(next.graphicsQuality) === 'rich';
    for (const cluster of this.cloudGroup.children) {
      for (const child of cluster.children) {
        if (child.userData.isDetail) child.visible = richClouds;
      }
    }
    this.dustPoints.visible = next.particleQuality !== 'low';
    this.waterUniforms.uWaveAmp.value = next.waterQuality === 'animated' ? 1 : 0;
    this.foliageUniforms.uWindAmp.value = next.graphicsQuality === 'low' ? 0 : 1;
    this.renderer.toneMappingExposure = next.brightness;

    if (Math.abs(this.camera.fov - next.fov) > 0.2) {
      this.camera.fov = next.fov;
      this.camera.updateProjectionMatrix();
    }

    const nextShadowSize = getShadowMapSize(next.shadowQuality);
    const enableShadows = !this.isSoftwareGl && nextShadowSize > 0;
    this.renderer.shadowMap.enabled = enableShadows;
    this.sunLight.castShadow = enableShadows;
    if (enableShadows && nextShadowSize !== prevShadowSize) {
      this.sunLight.shadow.mapSize.set(nextShadowSize, nextShadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    for (const meshes of this.chunkMeshes.values()) {
      if (meshes.opaque) meshes.opaque.castShadow = enableShadows;
      if (meshes.cutout) meshes.cutout.castShadow = enableShadows;
    }

    this.renderer.setPixelRatio(
      Math.min(
        window.devicePixelRatio || 1,
        getPixelRatioCap(next.graphicsQuality, this.isTouch, this.isSoftwareGl),
      ),
    );
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = this.getFogNear();
      this.scene.fog.far = this.getFogFar();
    }

    // Rebuild chunks when Ambient Occlusion toggles so vertex AO updates immediately
    if (prevAO !== next.ambientOcclusion) {
      const keys = Array.from(this.chunkMeshes.keys());
      for (const key of keys) {
        const [cxStr, czStr] = key.split(',');
        this.rebuildChunk(Number(cxStr), Number(czStr));
      }
    }

    this.emitHud();
  }

  public requestPointerLock() {
    if (this.isTouch || this.screen !== 'playing' || this.inventoryOpen) return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Ignore pointer lock rejection in headless/sandbox environments
    }
  }

  public exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  public async saveNow(): Promise<boolean> {
    const data: SaveData = {
      version: 1,
      seed: this.world.seed,
      mode: this.mode,
      savedAt: Date.now(),
      player: {
        x: this.playerBody.x,
        y: this.playerBody.y,
        z: this.playerBody.z,
        yaw: this.yaw,
        pitch: this.pitch,
        health: this.survival.health,
        hunger: this.survival.hunger,
        isFlying: this.isFlying,
      },
      inventory: this.inventory,
      selectedSlot: this.selectedSlot,
      timeOfDay: this.survival.timeOfDay,
      dayCount: this.survival.dayCount,
      weather: this.weather,
      stats: { ...this.stats },
      edits: this.world.serializeEdits(),
      settings: this.settings,
      furnaces: Array.from(this.furnaces.entries()),
      chests: Array.from(this.chests.entries()),
      villages: this.villages,
      villagers: this.villagers.map((v): VillagerSaveData => ({
        id: v.id,
        name: v.name,
        villageId: v.villageId,
        profession: v.profession,
        x: v.body.x,
        y: v.body.y,
        z: v.body.z,
        hp: v.hp,
        maxHp: v.maxHp,
        isBaby: v.isBaby,
        babyAge: v.babyAge,
        homePos: v.homePos,
        workPos: v.workPos,
        foodCount: v.foodCount,
        trades: v.trades,
      })),
      ironGolems: this.golems.map((g): IronGolemSaveData => ({
        id: g.id,
        villageId: g.villageId,
        x: g.body.x,
        y: g.body.y,
        z: g.body.z,
        hp: g.hp,
      })),
      crops: Array.from(this.crops.entries()),
    };
    const ok = await saveGame(data);
    if (ok) {
      this.lastSavedAt = data.savedAt;
      this.callbacks.onSaveComplete(data.savedAt);
      this.emitHud();
    }
    return ok;
  }

  // Mobile/Touch control methods
  public setTouchMove(x: number, y: number) {
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.y = Math.max(-1, Math.min(1, y));
  }

  public addLookDelta(dx: number, dy: number) {
    const sens = 0.0048 * this.settings.lookSensitivity;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-Math.PI / 2 + 0.06, Math.min(Math.PI / 2 - 0.06, this.pitch - dy * sens));
    this.lookSwayX = Math.max(-0.08, Math.min(0.08, this.lookSwayX - dx * 0.0012));
    this.lookSwayY = Math.max(-0.08, Math.min(0.08, this.lookSwayY + dy * 0.0012));
  }

  public setTouchJump(held: boolean) {
    if (held && !this.touchJump) {
      this.jumpBufferTimer = 0.14;
    }
    this.touchJump = held;
  }

  public setTouchSprint(held: boolean) {
    this.touchSprint = held;
  }

  public setTouchBreak(held: boolean) {
    this.touchBreak = held;
    if (held) {
      this.sound.unlock();
      this.tryAttackEnemy();
    }
  }

  public triggerTouchPlace() {
    this.sound.unlock();
    this.tryPlaceBlock();
  }

  public setTouchFlyVertical(v: number) {
    this.touchFlyVert = v;
  }

  private raycastFromScreenPoint(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hit = raycastVoxel(
      _raycaster.ray.origin.x,
      _raycaster.ray.origin.y,
      _raycaster.ray.origin.z,
      _raycaster.ray.direction.x,
      _raycaster.ray.direction.y,
      _raycaster.ray.direction.z,
      REACH_DISTANCE + 0.8,
      (x, y, z) => this.world.getBlock(x, y, z),
    );
    return hit;
  }

  public handleWorldPointerDown(clientX: number, clientY: number, pointerId: number) {
    if (this.screen !== 'playing' || this.inventoryOpen) return;
    this.sound.unlock();
    this.touchPointer = {
      active: true,
      id: pointerId,
      startX: clientX,
      startY: clientY,
      lastX: clientX,
      lastY: clientY,
      startTime: performance.now(),
      movedPx: 0,
      mode: 'undecided',
    };
    this.touchHoldProgress = 0;
    const hit = this.raycastFromScreenPoint(clientX, clientY);
    this.touchHoldHit = hit
      ? {
          x: hit.x,
          y: hit.y,
          z: hit.z,
          nx: hit.nx,
          ny: hit.ny,
          nz: hit.nz,
          blockId: hit.blockId,
        }
      : null;
  }

  public handleWorldPointerMove(clientX: number, clientY: number, pointerId: number) {
    if (!this.touchPointer.active || this.touchPointer.id !== pointerId) return;
    const dx = clientX - this.touchPointer.lastX;
    const dy = clientY - this.touchPointer.lastY;
    this.touchPointer.lastX = clientX;
    this.touchPointer.lastY = clientY;
    this.touchPointer.movedPx = Math.hypot(
      clientX - this.touchPointer.startX,
      clientY - this.touchPointer.startY,
    );
    const elapsed = performance.now() - this.touchPointer.startTime;

    if (this.touchPointer.mode === 'undecided') {
      const nextMode = classifyTouchMove(elapsed, this.touchPointer.movedPx);
      if (nextMode === 'drag_look') {
        this.touchPointer.mode = 'drag_look';
        this.touchHoldHit = null;
        this.touchHoldProgress = 0;
      } else if (nextMode === 'hold_break') {
        this.touchPointer.mode = 'hold_break';
      }
    }

    if (this.touchPointer.mode === 'drag_look') {
      this.addLookDelta(dx, dy);
    } else if (this.touchPointer.mode === 'hold_break') {
      const hit = this.raycastFromScreenPoint(clientX, clientY);
      if (hit) {
        const changed =
          !this.touchHoldHit ||
          hit.x !== this.touchHoldHit.x ||
          hit.y !== this.touchHoldHit.y ||
          hit.z !== this.touchHoldHit.z;
        this.touchHoldHit = {
          x: hit.x,
          y: hit.y,
          z: hit.z,
          nx: hit.nx,
          ny: hit.ny,
          nz: hit.nz,
          blockId: hit.blockId,
        };
        if (changed) {
          this.miningProgress = 0;
          this.touchHoldProgress = 0;
        }
      }
    }
  }

  public handleWorldPointerUp(clientX: number, clientY: number, pointerId: number) {
    if (!this.touchPointer.active || this.touchPointer.id !== pointerId) return;
    const elapsedMs = performance.now() - this.touchPointer.startTime;
    const movedPx = Math.max(
      this.touchPointer.movedPx,
      Math.hypot(clientX - this.touchPointer.startX, clientY - this.touchPointer.startY),
    );
    const outcome = classifyTouchEnd({
      elapsedMs,
      movedPx,
      isHolding: this.touchPointer.mode === 'hold_break',
    });

    if (outcome === 'tap_place' && this.screen === 'playing' && !this.inventoryOpen) {
      if (!this.tryAttackEnemy()) {
        // Check interactive station blocks, food eating, or bow shooting first
        const hit = this.touchHoldHit;
        const interacted = hit
          ? this.tryInteractOrUse(hit.x, hit.y, hit.z, hit.blockId)
          : this.tryInteractOrUse();
        if (!interacted) {
          if (hit) {
            this.tryPlaceBlockAt(hit.x, hit.y, hit.z, hit.nx, hit.ny, hit.nz);
          } else {
            this.tryPlaceBlock();
          }
        }
      }
    }

    this.touchPointer.active = false;
    this.touchPointer.id = -1;
    this.touchPointer.mode = 'undecided';
    this.touchHoldHit = null;
    this.touchHoldProgress = 0;
    this.crackOverlay.visible = false;
  }

  public handleWorldPointerCancel(pointerId: number) {
    if (!this.touchPointer.active || this.touchPointer.id !== pointerId) return;
    this.touchPointer.active = false;
    this.touchPointer.id = -1;
    this.touchPointer.mode = 'undecided';
    this.touchHoldHit = null;
    this.touchHoldProgress = 0;
    this.crackOverlay.visible = false;
  }

  private setScreen(screen: AppScreen) {
    this.screen = screen;
    document.body.dataset.state = screen;
    this.viewModelGroup.visible = this.cameraMode === 'first' && screen === 'playing';
    this.playerRig.group.visible = this.cameraMode === 'third' && screen !== 'title';
    this.callbacks.onScreenChange(screen);
  }

  private clearInputs() {
    this.keys.clear();
    this.mouseLeft = false;
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.touchJump = false;
    this.touchSprint = false;
    this.touchBreak = false;
    this.touchFlyVert = 0;
    this.touchPointer.active = false;
    this.touchPointer.id = -1;
    this.touchPointer.mode = 'undecided';
    this.touchHoldHit = null;
    this.touchHoldProgress = 0;
  }

  private clearEnemiesAndDrops() {
    for (const e of this.enemies) this.scene.remove(e.rig.group);
    this.enemies = [];
    this.ridingMobId = null;
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const d of this.drops) {
      this.scene.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    this.drops = [];
  }

  private updateHeldBlockVisual() {
    const slot = this.inventory[this.selectedSlot];
    const itemId = slot && slot.count > 0 ? slot.blockId : 0;
    if (itemId === this.lastHeldVisualId) return;
    this.lastHeldVisualId = itemId;

    clearHeldSlotGroup(this.viewItemSlot);
    clearHeldSlotGroup(this.playerRig.heldItemSlot);
    this.viewBlockMesh.visible = false;
    this.playerRig.heldBlock.visible = false;

    if (itemId > 0) {
      const fpMesh = buildHeldItemMesh(itemId, this.heldVisualCtx, 'first');
      if (fpMesh) this.viewItemSlot.add(fpMesh);
      const tpMesh = buildHeldItemMesh(itemId, this.heldVisualCtx, 'third');
      if (tpMesh) this.playerRig.heldItemSlot.add(tpMesh);
      // Adjust bare arm pose so empty hand reads clearly and holding an item grips naturally
      this.viewArmGroup.position.set(0.02, -0.06, 0.06);
      this.viewArmGroup.rotation.set(0.26, -0.26, -0.12);
      this.equipTimer = Math.max(this.equipTimer, 0.14);
    } else {
      this.viewArmGroup.position.set(-0.04, 0.08, -0.04);
      this.viewArmGroup.rotation.set(0.32, -0.34, -0.16);
    }
  }

  private spawnParticles(x: number, y: number, z: number, colorHex: string, count = 10) {
    const scaledCount = getParticleBurstCount(count, this.settings.particleQuality);
    _color.set(colorHex);
    for (let i = 0; i < scaledCount; i++) {
      const idx = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const p = this.particles[idx];
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.7;
      p.y = y + (Math.random() - 0.5) * 0.7;
      p.z = z + (Math.random() - 0.5) * 0.7;
      p.vx = (Math.random() - 0.5) * 4.5;
      p.vy = 2.0 + Math.random() * 3.5;
      p.vz = (Math.random() - 0.5) * 4.5;
      p.life = 0.45 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.scale = 0.65 + Math.random() * 0.65;
      this.particleMesh.setColorAt(idx, _color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnDropItem(
    x: number,
    y: number,
    z: number,
    itemId: number,
    count = 1,
    durability?: number,
    netDropId?: string,
    initialVy = 3.2,
  ) {
    if (this.isMultiplayer && !netDropId) {
      this.callbacks.onNetDropSpawn?.(itemId, count, x, y, z, initialVy, durability);
      return;
    }
    const def = getItemDef(itemId);
    const mat = new THREE.MeshStandardMaterial({ color: def.mapColor, roughness: 0.78 });
    const mesh = new THREE.Mesh(this.dropGeo, mat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.drops.push({
      mesh,
      dropId: netDropId,
      pickupPending: false,
      pickupRetryAt: 0,
      blockId: itemId,
      count,
      durability,
      x,
      y,
      z,
      vy: initialVy,
      age: 0,
    });
  }

  private damageHeldToolInSurvival() {
    if (this.mode !== 'survival') return;
    const held = this.inventory[this.selectedSlot];
    if (!held) return;
    const { slot, broke } = damageToolSlot(held);
    if (slot === held) return;
    const next = this.inventory.slice();
    next[this.selectedSlot] = slot;
    this.inventory = next;
    if (broke) {
      this.sound.playBlockBreak('stone');
      this.updateHeldBlockVisual();
    }
  }

  private tryInteractOrUse(bx?: number, by?: number, bz?: number, hitBlockId?: BlockType): boolean {
    if (this.screen !== 'playing' || this.inventoryOpen || this.activeVillagerId !== null) return false;

    // Dismount riding horse on tap/RMB if not looking at an interactive block
    if (this.ridingMobId !== null) {
      const hasMob = this.findLookedAtMob(4.2, true);
      if (hasMob && hasMob.id === this.ridingMobId) {
        this.ridingMobId = null;
        this.sound.playClick();
        this.emitHud();
        return true;
      }
    }

    // Prioritize interacting with Villagers to open Trading modal
    if (this.tryInteractWithVillager()) {
      return true;
    }

    // Prioritize interacting with Animals (milk, shear, tame, breed, mount horse)
    if (this.tryInteractWithMob()) {
      return true;
    }

    const tx = bx ?? this.targetBlock?.x;
    const ty = by ?? this.targetBlock?.y;
    const tz = bz ?? this.targetBlock?.z;
    const bid = hitBlockId ?? this.targetBlock?.blockId;

    if (tx !== undefined && ty !== undefined && tz !== undefined && bid !== undefined) {
      const def = getBlockDef(bid);
      if (def.interactive === 'crafting') {
        this.activeStation = { kind: 'crafting', x: tx, y: ty, z: tz };
        this.inventoryOpen = true;
        this.exitPointerLock();
        this.clearInputs();
        this.sound.playClick();
        this.callbacks.onStationOpen();
        this.emitHud();
        return true;
      }
      if (def.interactive === 'furnace') {
        const key = editKey(tx, ty, tz);
        if (!this.furnaces.has(key)) this.furnaces.set(key, createEmptyFurnaceState());
        this.activeStation = { kind: 'furnace', x: tx, y: ty, z: tz };
        this.inventoryOpen = true;
        this.exitPointerLock();
        this.clearInputs();
        this.sound.playClick();
        this.callbacks.onStationOpen();
        this.emitHud();
        return true;
      }
      if (def.interactive === 'chest') {
        const key = editKey(tx, ty, tz);
        if (!this.chests.has(key)) this.chests.set(key, createEmptyChestSlots());
        this.activeStation = { kind: 'chest', x: tx, y: ty, z: tz };
        this.inventoryOpen = true;
        this.exitPointerLock();
        this.clearInputs();
        this.sound.playClick();
        this.callbacks.onStationOpen();
        this.emitHud();
        return true;
      }
      if (def.interactive === 'door') {
        const key = editKey(tx, ty, tz);
        const nextOpen = !this.openDoors.has(key);
        if (nextOpen) this.openDoors.add(key);
        else this.openDoors.delete(key);
        this.rebuildChunk(worldToChunk(tx), worldToChunk(tz));
        this.swingTimer = 0.18;
        this.sound.playBlockPlace('wood');
        if (this.isMultiplayer) {
          this.callbacks.onNetDoorToggle?.(tx, ty, tz, nextOpen);
          this.callbacks.onNetPlayerSwing?.();
        }
        return true;
      }
    }

    const slot = this.inventory[this.selectedSlot];
    if (!slot) return false;
    const itemDef = getItemDef(slot.blockId);

    // Farming: Hoe tills GRASS/DIRT/PATH_BLOCK -> FARMLAND
    if (
      tx !== undefined &&
      ty !== undefined &&
      tz !== undefined &&
      bid !== undefined &&
      isHoeItem(slot.blockId) &&
      canTillBlock(bid) &&
      this.world.getBlock(tx, ty + 1, tz) === BlockType.AIR
    ) {
      const moist = isFarmlandIrrigated(tx, ty, tz, (x, y, z) => this.world.getBlock(x, y, z));
      const nextBlock = moist ? BlockType.FARMLAND_MOIST : BlockType.FARMLAND;
      const dirty = this.world.setBlock(tx, ty, tz, nextBlock);
      for (const dk of dirty) {
        const [cxStr, czStr] = dk.split(',');
        this.rebuildChunk(Number(cxStr), Number(czStr));
      }
      this.damageHeldToolInSurvival();
      this.sound.playBlockBreak('dirt');
      this.spawnParticles(tx + 0.5, ty + 1.0, tz + 0.5, '#7a5230', 6);
      this.swingTimer = 0.2;
      this.emitHud();
      return true;
    }

    // Farming: Planting seeds / carrot / potato / beetroot / sugar cane
    const cropBlock = getCropBlockForSeed(slot.blockId);
    if (
      tx !== undefined &&
      ty !== undefined &&
      tz !== undefined &&
      bid !== undefined &&
      cropBlock !== null &&
      canPlantOnBlock(cropBlock, bid) &&
      this.world.getBlock(tx, ty + 1, tz) === BlockType.AIR
    ) {
      const res = consumeFromSlot(this.inventory, this.selectedSlot, this.mode, 1);
      if (res.consumed) {
        this.inventory = res.slots;
        const moist = isFarmlandIrrigated(tx, ty, tz, (x, y, z) => this.world.getBlock(x, y, z));
        this.crops.set(editKey(tx, ty + 1, tz), createCropState(cropBlock, 0, moist));
        const dirty = this.world.setBlock(tx, ty + 1, tz, cropBlock);
        for (const dk of dirty) {
          const [cxStr, czStr] = dk.split(',');
          this.rebuildChunk(Number(cxStr), Number(czStr));
        }
        this.sound.playBlockPlace('grass');
        this.swingTimer = 0.18;
        this.updateHeldBlockVisual();
        this.emitHud();
        return true;
      }
    }

    // Eating food (Raw or Cooked) in survival
    if (itemDef.foodHunger && this.mode === 'survival') {
      const needsFood =
        this.survival.hunger < MAX_HUNGER ||
        ((itemDef.foodHealth ?? 0) > 0 && this.survival.health < MAX_HEALTH);
      if (needsFood) {
        const res = consumeFromSlot(this.inventory, this.selectedSlot, this.mode, 1);
        if (res.consumed) {
          this.inventory = res.slots;
          this.survival.hunger = Math.min(MAX_HUNGER, this.survival.hunger + itemDef.foodHunger);
          if (itemDef.foodHealth) {
            this.survival.health = Math.min(MAX_HEALTH, this.survival.health + itemDef.foodHealth);
          }
          this.swingTimer = 0.2;
          this.eatTimer = 0.42;
          this.eatColorHex = itemDef.mapColor || '#d97706';
          this.sound.playPickup();
          this.spawnParticles(
            this.playerBody.x,
            this.playerBody.y + 1.35,
            this.playerBody.z,
            this.eatColorHex,
            6,
          );
          this.updateHeldBlockVisual();
          this.emitHud();
          return true;
        }
      }
    }

    // Firing Bow
    if (slot.blockId === ItemType.BOW && this.attackCooldown <= 0) {
      let canShoot = this.mode === 'creative';
      if (!canShoot) {
        const arrowRes = consumeItemById(this.inventory, ItemType.ARROW, 1);
        if (arrowRes.ok) {
          this.inventory = arrowRes.slots;
          canShoot = true;
        }
      }
      if (canShoot) {
        this.attackCooldown = 0.35;
        this.swingTimer = 0.24;
        this.damageHeldToolInSurvival();
        this.getLookDirection(_vecForward);
        const arrow = new THREE.Mesh(this.arrowGeo, this.arrowMat);
        const sx = this.playerBody.x + _vecForward.x * 0.6;
        const sy = this.playerBody.y + EYE_HEIGHT - 0.1 + _vecForward.y * 0.6;
        const sz = this.playerBody.z + _vecForward.z * 0.6;
        arrow.position.set(sx, sy, sz);
        arrow.lookAt(sx + _vecForward.x, sy + _vecForward.y, sz + _vecForward.z);
        this.scene.add(arrow);
        this.projectiles.push({
          mesh: arrow,
          x: sx,
          y: sy,
          z: sz,
          vx: _vecForward.x * 22,
          vy: _vecForward.y * 22 + 1.2,
          vz: _vecForward.z * 22,
          life: 2.5,
          fromPlayer: true,
        });
        this.sound.playClick();
        this.emitHud();
        return true;
      }
    }

    return false;
  }

  private findLookedAtMob(maxDist = 4.2, onlyAnimals = false): ActiveMob | null {
    const eyeY = this.playerBody.y + EYE_HEIGHT;
    this.getLookDirection(_vecForward);
    let best: ActiveMob | null = null;
    let bestDist = maxDist;

    for (const e of this.enemies) {
      if (e.koTimer > 0) continue;
      if (onlyAnimals && !isAnimalKind(e.kind)) continue;
      const centerY = e.body.y + Math.min(1.1, e.body.height * 0.55);
      _vecA.set(e.body.x - this.playerBody.x, centerY - eyeY, e.body.z - this.playerBody.z);
      const dist = _vecA.length();
      if (dist > bestDist || dist < 0.01) continue;
      _vecA.divideScalar(dist);
      const dot = _vecA.dot(_vecForward);
      if (dot > 0.78) {
        best = e;
        bestDist = dist;
      }
    }
    return best;
  }

  private tryInteractWithMob(): boolean {
    const mob = this.findLookedAtMob(4.2, true);
    if (!mob) return false;

    const slot = this.inventory[this.selectedSlot];
    const heldId = slot ? slot.blockId : null;
    const spec = MOB_SPECS[mob.kind];
    if (spec.hostile) return false;

    // 1. Milk Cow with Bucket
    if (mob.kind === 'cow' && heldId === ItemType.BUCKET) {
      const res = consumeFromSlot(this.inventory, this.selectedSlot, this.mode, 1);
      if (res.consumed) {
        this.inventory = res.slots;
        const add = addItemToInventory(this.inventory, ItemType.MILK_BUCKET, 1);
        this.inventory = add.slots;
        if (add.remaining > 0) {
          this.spawnDropItem(this.playerBody.x, this.playerBody.y + 0.5, this.playerBody.z, ItemType.MILK_BUCKET, 1);
        }
        this.sound.playMilk();
        this.spawnParticles(mob.body.x, mob.body.y + 0.9, mob.body.z, '#f8fafc', 7);
        this.swingTimer = 0.2;
        this.emitHud();
        return true;
      }
    }

    // 2. Shear Sheep with Shears
    if (mob.kind === 'sheep' && mob.hasWool && !mob.isBaby && heldId === ItemType.SHEARS) {
      mob.hasWool = false;
      if (mob.rig.woolMesh) mob.rig.woolMesh.visible = false;
      const woolCount = 1 + Math.floor(Math.random() * 2);
      this.spawnDropItem(mob.body.x, mob.body.y + 0.7, mob.body.z, ItemType.WOOL, woolCount);
      this.damageHeldToolInSurvival();
      this.sound.playShear();
      this.spawnParticles(mob.body.x, mob.body.y + 0.8, mob.body.z, '#f1f5f9', 10);
      this.swingTimer = 0.2;
      this.emitHud();
      return true;
    }

    // 3. Tame Wolf (Bone) or Cat (Fish)
    if (!mob.tamed && (mob.kind === 'wolf' || mob.kind === 'cat') && canTameWithItem(mob.kind, heldId)) {
      if (this.mode === 'survival') {
        const res = consumeFromSlot(this.inventory, this.selectedSlot, this.mode, 1);
        this.inventory = res.slots;
      }
      if (Math.random() < 0.75) {
        mob.tamed = true;
        mob.state = 'following';
        if (mob.rig.collarMesh) mob.rig.collarMesh.visible = true;
        this.spawnParticles(mob.body.x, mob.body.y + 0.9, mob.body.z, '#f43f5e', 10);
      } else {
        this.spawnParticles(mob.body.x, mob.body.y + 0.9, mob.body.z, '#94a3b8', 6);
      }
      this.sound.playAnimalSound(mob.kind);
      this.swingTimer = 0.2;
      this.emitHud();
      return true;
    }

    // 4. Feed / Breed animal with favorite food
    if (isBreedingFood(mob.kind, heldId) && !mob.isBaby && mob.breedCooldown <= 0) {
      if (this.mode === 'survival') {
        const res = consumeFromSlot(this.inventory, this.selectedSlot, this.mode, 1);
        this.inventory = res.slots;
      }
      mob.breedingTimer = 14;
      mob.state = 'breeding';
      this.spawnParticles(mob.body.x, mob.body.y + 1.0, mob.body.z, '#fb7185', 9);
      this.sound.playAnimalSound(mob.kind);

      // Pair with another ready animal of same kind nearby to spawn a baby!
      const partner = this.enemies.find(
        (other) =>
          other.id !== mob.id &&
          other.kind === mob.kind &&
          other.breedingTimer > 0 &&
          !other.isBaby &&
          Math.hypot(other.body.x - mob.body.x, other.body.z - mob.body.z) < 7,
      );
      if (partner) {
        mob.breedingTimer = 0;
        partner.breedingTimer = 0;
        mob.breedCooldown = 45;
        partner.breedCooldown = 45;
        const bx = (mob.body.x + partner.body.x) * 0.5;
        const bz = (mob.body.z + partner.body.z) * 0.5;
        this.spawnMobAt(mob.kind, bx, Math.max(mob.body.y, partner.body.y), bz, true);
        this.spawnParticles(bx, mob.body.y + 0.8, bz, '#34d399', 12);
      }
      this.swingTimer = 0.2;
      this.emitHud();
      return true;
    }

    // 5. Tame & Mount Horse
    if (mob.kind === 'horse') {
      if (!mob.tamed) {
        if (Math.random() < 0.7) {
          mob.tamed = true;
          this.spawnParticles(mob.body.x, mob.body.y + 1.4, mob.body.z, '#fb7185', 10);
          this.ridingMobId = mob.id;
        } else {
          mob.fleeTimer = 2.0;
          this.spawnParticles(mob.body.x, mob.body.y + 1.2, mob.body.z, '#cbd5e1', 6);
        }
      } else {
        this.ridingMobId = mob.id;
      }
      this.sound.playAnimalSound('horse');
      this.emitHud();
      return true;
    }

    return false;
  }

  private tryAttackEnemy(): boolean {
    if (this.attackCooldown > 0) return false;
    this.swingTimer = 0.26;

    const best = this.findLookedAtMob(4.2, false);
    if (!best) return false;

    this.attackCooldown = 0.28;
    const dmg = getMeleeDamage(this.inventory[this.selectedSlot], this.mode === 'creative');
    this.damageHeldToolInSurvival();
    best.hp -= dmg;
    best.flashTimer = 0.14;
    if (isAnimalKind(best.kind)) {
      best.fleeTimer = 4.5;
      best.state = 'fleeing';
      if (this.ridingMobId === best.id) this.ridingMobId = null;
      this.sound.playAnimalSound(best.kind);
    } else {
      best.aggro = true;
      this.sound.playEnemyHit();
    }

    this.hitstopTimer = 0.04;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.24);

    // Knockback away from player
    const kx = best.body.x - this.playerBody.x;
    const kz = best.body.z - this.playerBody.z;
    const kl = Math.max(0.01, Math.hypot(kx, kz));
    best.body.vx = (kx / kl) * 6.5;
    best.body.vz = (kz / kl) * 6.5;
    best.body.vy = 4.2;

    const isCrit = !this.playerBody.onGround && this.playerBody.vy < -0.5;
    if (isCrit) {
      this.spawnParticles(best.body.x, best.body.y + Math.min(1.2, best.body.height * 0.7), best.body.z, '#fde047', 12);
    }
    this.spawnParticles(best.body.x, best.body.y + Math.min(1.1, best.body.height * 0.6), best.body.z, '#e85d5d', 9);
    if (best.hp <= 0) {
      this.handleEnemyDefeated(best);
    }
    this.emitHud();
    return true;
  }

  private handleEnemyDefeated(mob: ActiveMob) {
    if (mob.koTimer > 0) return;
    mob.koTimer = 0.45;
    mob.state = 'dead';
    if (this.ridingMobId === mob.id) this.ridingMobId = null;

    if (!isAnimalKind(mob.kind)) {
      this.stats.enemiesDefeated += 1;
    }
    this.sound.playEnemyKo();
    if (this.mode === 'survival') {
      const drops = computeMobDrops(mob.kind, mob.hasWool);
      for (const d of drops) {
        this.spawnDropItem(mob.body.x, mob.body.y + 0.55, mob.body.z, d.itemId, d.count);
      }
    }
  }

  private tryPlaceBlock() {
    if (!this.targetBlock) return;
    this.tryPlaceBlockAt(
      this.targetBlock.x,
      this.targetBlock.y,
      this.targetBlock.z,
      this.targetHitNormal.nx,
      this.targetHitNormal.ny,
      this.targetHitNormal.nz,
    );
  }

  private tryPlaceBlockAt(bx: number, by: number, bz: number, nx: number, ny: number, nz: number) {
    if (this.screen !== 'playing' || this.inventoryOpen) return;
    const slot = this.inventory[this.selectedSlot];
    if (!slot || !isPlaceableBlock(slot.blockId)) return;

    const px = bx + nx;
    const py = by + ny;
    const pz = bz + nz;

    if (py <= 0 || py >= WORLD_HEIGHT) return;
    // Prevent placing block overlapping player body
    if (blockOverlapsBody(px, py, pz, this.playerBody)) return;

    const { slots, consumed } = consumeFromSlot(this.inventory, this.selectedSlot, this.mode, 1);
    if (!consumed) return;

    this.inventory = slots;
    const blockToPlace = consumed as BlockType;
    const dirty = this.world.setBlock(px, py, pz, blockToPlace);
    for (const key of dirty) {
      const [cxStr, czStr] = key.split(',');
      this.rebuildChunk(Number(cxStr), Number(czStr));
    }

    const def = getBlockDef(blockToPlace);
    this.sound.playBlockPlace(def.sound);
    this.swingTimer = 0.2;
    this.stats.blocksPlaced += 1;
    if (this.isMultiplayer) {
      this.callbacks.onNetBlockEdit?.(px, py, pz, blockToPlace);
      this.callbacks.onNetPlayerSwing?.();
    }
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  private breakTargetBlock() {
    if (!this.targetBlock) return;
    this.breakBlockAt(this.targetBlock.x, this.targetBlock.y, this.targetBlock.z, this.targetBlock.blockId);
  }

  private breakBlockAt(x: number, y: number, z: number, blockId: BlockType) {
    const def = getBlockDef(blockId);
    if (!def.breakable) return;

    const heldSlot = this.inventory[this.selectedSlot];
    const { canHarvest } = getMiningStats(blockId, heldSlot, this.mode === 'creative');
    const dropItemId = getBlockDropItem(blockId, canHarvest);

    const key = editKey(x, y, z);
    if (blockId === BlockType.FURNACE || blockId === BlockType.FURNACE_LIT) {
      const f = this.furnaces.get(key);
      if (f) {
        if (f.input) this.spawnDropItem(x + 0.5, y + 0.5, z + 0.5, f.input.blockId, f.input.count, f.input.durability);
        if (f.fuel) this.spawnDropItem(x + 0.5, y + 0.5, z + 0.5, f.fuel.blockId, f.fuel.count, f.fuel.durability);
        if (f.output) this.spawnDropItem(x + 0.5, y + 0.5, z + 0.5, f.output.blockId, f.output.count, f.output.durability);
        this.furnaces.delete(key);
      }
    } else if (blockId === BlockType.CHEST) {
      const chest = this.chests.get(key);
      if (chest) {
        for (const s of chest) {
          if (s) this.spawnDropItem(x + 0.5, y + 0.5, z + 0.5, s.blockId, s.count, s.durability);
        }
        this.chests.delete(key);
      }
    }

    const dirty = this.world.setBlock(x, y, z, BlockType.AIR);
    this.openDoors.delete(key);
    for (const dk of dirty) {
      const [cxStr, czStr] = dk.split(',');
      this.rebuildChunk(Number(cxStr), Number(czStr));
    }

    this.sound.playBlockBreak(def.sound);
    this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, def.mapColor, 14);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
    this.stats.blocksMined += 1;

    if (this.isMultiplayer) {
      this.callbacks.onNetBlockEdit?.(x, y, z, BlockType.AIR);
      this.callbacks.onNetPlayerSwing?.();
    }

    this.damageHeldToolInSurvival();

    if (isCropBlock(blockId)) {
      const cropState = this.crops.get(key);
      const stage = cropState?.stage ?? 2;
      this.crops.delete(key);
      if (this.mode === 'survival') {
        const drops = computeCropHarvestDrops(blockId, stage);
        for (const d of drops) {
          this.spawnDropItem(x + 0.5, y + 0.35, z + 0.5, d.id, d.count);
        }
      }
    } else if (this.mode === 'survival' && dropItemId !== null) {
      this.spawnDropItem(x + 0.5, y + 0.45, z + 0.5, dropItemId, 1);
    }

    this.miningKey = '';
    this.miningProgress = 0;
    this.touchHoldProgress = 0;
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  private getLookDirection(out: THREE.Vector3) {
    const cosP = Math.cos(this.pitch);
    out.set(-Math.sin(this.yaw) * cosP, Math.sin(this.pitch), -Math.cos(this.yaw) * cosP).normalize();
  }

  private updateRaycast() {
    if (this.screen !== 'playing' || this.inventoryOpen || this.activeVillagerId !== null) {
      this.highlightBox.visible = false;
      this.crackOverlay.visible = false;
      this.targetBlock = null;
      return;
    }

    const eyeX = this.playerBody.x;
    const eyeY = this.playerBody.y + EYE_HEIGHT;
    const eyeZ = this.playerBody.z;
    this.getLookDirection(_vecForward);

    const hit = raycastVoxel(
      eyeX,
      eyeY,
      eyeZ,
      _vecForward.x,
      _vecForward.y,
      _vecForward.z,
      REACH_DISTANCE,
      (x, y, z) => this.world.getBlock(x, y, z),
    );

    if (!hit) {
      this.highlightBox.visible = false;
      this.crackOverlay.visible = false;
      this.targetBlock = null;
      this.miningKey = '';
      this.miningProgress = 0;
      return;
    }

    this.highlightBox.visible = true;
    this.highlightBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    this.targetHitNormal = { nx: hit.nx, ny: hit.ny, nz: hit.nz };

    const key = `${hit.x},${hit.y},${hit.z}`;
    if (key !== this.miningKey) {
      this.miningKey = key;
      this.miningProgress = 0;
    }

    this.targetBlock = {
      x: hit.x,
      y: hit.y,
      z: hit.z,
      blockId: hit.blockId,
      progress: this.miningProgress,
    };
  }

  private updateDayNightLighting() {
    const t = this.survival.timeOfDay;
    const angle = t * Math.PI * 2;
    const elev = Math.sin(angle); // 1 noon, -1 midnight
    const sunX = Math.cos(angle) * 85;
    const sunY = elev * 85;
    const sunZ = 32;

    this.sunLight.position.set(this.playerBody.x + sunX * 0.45, Math.max(12, sunY * 0.5 + 16), this.playerBody.z + sunZ * 0.5);
    this.sunLight.target.position.set(this.playerBody.x, this.playerBody.y, this.playerBody.z);

    this.sunMesh.position.set(this.playerBody.x + sunX, this.playerBody.y + sunY, this.playerBody.z + sunZ);
    this.sunGlowMesh.position.copy(this.sunMesh.position);
    this.moonMesh.position.set(this.playerBody.x - sunX, this.playerBody.y - sunY, this.playerBody.z - sunZ);
    this.moonGlowMesh.position.copy(this.moonMesh.position);

    const sky = getSkyColorsForTime(t, this.weather === 'rain');
    _colorTop.setHex(sky.topHex);
    _colorHorizon.setHex(sky.horizonHex);
    _color.setHex(sky.fogHex);

    const sunGlowMat = this.sunGlowMesh.material as THREE.MeshBasicMaterial;
    sunGlowMat.color.setHex(sky.sunsetFactor > 0.25 ? 0xff9a44 : 0xffe48f);
    sunGlowMat.opacity = Math.max(0.08, sky.sunFactor * 0.28 + sky.sunsetFactor * 0.14);
    const moonGlowMat = this.moonGlowMesh.material as THREE.MeshBasicMaterial;
    moonGlowMat.opacity = sky.nightFactor * (this.weather === 'rain' ? 0.08 : 0.24);

    this.skyMat.uniforms.uTopColor.value.copy(_colorTop);
    this.skyMat.uniforms.uHorizonColor.value.copy(_colorHorizon);
    this.skyDome.position.copy(this.camera.position);

    // Smooth underwater tint & tighter atmospheric fog when submerged
    if (this.playerBody.inWater) {
      _color.setHex(0x16538f);
      this.scene.background = _color;
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.copy(_color);
        this.scene.fog.near = 2;
        this.scene.fog.far = 26;
      }
    } else {
      this.scene.background = _color;
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.copy(_color);
        this.scene.fog.near = this.getFogNear();
        this.scene.fog.far = this.getFogFar();
      }
    }

    const rainDim = this.weather === 'rain' ? 0.62 : 1.0;
    this.sunLight.intensity = (0.35 + sky.sunFactor * 1.48) * rainDim;
    this.sunLight.color.setHex(
      sky.sunFactor > 0.3 ? (sky.sunsetFactor > 0.32 ? 0xffc694 : 0xfff5d8) : 0x7ea6e8,
    );
    this.hemiLight.intensity = (0.3 + sky.sunFactor * 0.62) * rainDim;
    this.hemiLight.color.setHex(sky.sunFactor > 0.3 ? 0xb8dcff : 0x3b4d73);

    const starMat = this.starPoints.material as THREE.PointsMaterial;
    const twinkle = 0.88 + Math.sin(this.waterUniforms.uTime.value * 1.6) * 0.12;
    starMat.opacity = sky.nightFactor * (this.weather === 'rain' ? 0.15 : 0.94) * twinkle;
    this.starPoints.position.set(this.playerBody.x, 0, this.playerBody.z);
  }

  private damagePlayer(amount: number, knockX = 0, knockZ = 0) {
    if (this.mode === 'creative' || this.invulnTimer > 0 || this.screen !== 'playing') return;
    this.survival.health = Math.max(0, this.survival.health - amount);
    this.invulnTimer = 0.7;
    this.damageFlash = 0.85;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.55);
    this.hitstopTimer = 0.045;
    this.playerBody.vx += knockX;
    this.playerBody.vz += knockZ;
    this.playerBody.vy = Math.max(this.playerBody.vy, 3.8);
    this.sound.playHurt();
    this.emitHud();

    if (this.survival.health <= 0) {
      this.exitPointerLock();
      this.clearInputs();
      this.setScreen('gameover');
    }
  }

  private countMobs(): { animals: number; hostiles: number } {
    let animals = 0;
    let hostiles = 0;
    for (const m of this.enemies) {
      if (m.koTimer > 0) continue;
      if (isAnimalKind(m.kind)) animals += 1;
      else hostiles += 1;
    }
    return { animals, hostiles };
  }

  private spawnMobAt(kind: MobKind, x: number, y: number, z: number, isBaby = false): ActiveMob {
    const spec = MOB_SPECS[kind];
    const variant =
      spec.colorVariants.length > 0
        ? spec.colorVariants[Math.floor(Math.random() * spec.colorVariants.length)]
        : undefined;
    const rig = createMobRig(kind, variant);
    const scale = isBaby ? 0.58 : 1.0;
    rig.group.scale.setScalar(scale);
    rig.group.position.set(x, y, z);
    this.scene.add(rig.group);

    const mob: ActiveMob = {
      id: this.nextEnemyId++,
      kind,
      rig,
      body: {
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        width: spec.width * scale,
        height: spec.height * scale,
        onGround: true,
        inWater: false,
      },
      yaw: Math.random() * Math.PI * 2,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      state: 'wandering',
      stateTimer: 2 + Math.random() * 4,
      wanderX: Math.cos(Math.random() * Math.PI * 2),
      wanderZ: Math.sin(Math.random() * Math.PI * 2),
      flashTimer: 0,
      attackCooldown: 1.0,
      windupTimer: 0,
      fleeTimer: 0,
      soundTimer: 6 + Math.random() * 14,
      eggTimer: 32 + Math.random() * 25,
      breedingTimer: 0,
      breedCooldown: 0,
      walkPhase: Math.random() * 6,
      koTimer: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
      tamed: false,
      aggro: false,
      hasWool: true,
      isBaby,
      burnTimer: 0,
      carriedBlock: null,
      aiThrottleAcc: 0,
      lastMoveX: 0,
      lastMoveZ: 0,
    };
    this.enemies.push(mob);
    return mob;
  }

  private isNaturalGround(b: BlockType): boolean {
    return (
      b === BlockType.GRASS ||
      b === BlockType.DIRT ||
      b === BlockType.SAND ||
      b === BlockType.SNOW ||
      b === BlockType.STONE ||
      b === BlockType.GRAVEL
    );
  }

  private spawnStarterMeadowAnimals() {
    // Populate a lively Minecraft starter meadow around the cabin (cabin footprint: x 6..10, z -10..-6)
    const placements: [MobKind, number, number][] = [
      ['cow', -0.5, -5.5],
      ['sheep', 12.5, -6.5],
      ['pig', 1.5, -3.5],
      ['chicken', 4.5, -3.5],
      ['horse', 11.5, -4.5],
      ['cat', 5.5, -5.5], // friendly village cat beside starter cabin entrance
      ['rabbit', -3.5, -4.5],
    ];
    for (const [kind, x, z] of placements) {
      const approxY = this.world.getSurfaceY(x, z);
      const safeY = findSafeSpawnY(x, z, approxY, MOB_SPECS[kind].height, (wx, wy, wz) =>
        this.world.getBlock(wx, wy, wz),
      );
      if (safeY !== null && safeY >= 16) {
        const ground = this.world.getBlock(Math.floor(x), safeY - 1, Math.floor(z));
        if (!this.isNaturalGround(ground)) continue;
        this.spawnMobAt(kind, x, safeY, z, false);
      }
    }
  }

  private spawnAmbientAnimals() {
    const { animals } = this.countMobs();
    if (animals >= MAX_ANIMALS) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = SPAWN_MIN_DIST + Math.random() * (SPAWN_MAX_DIST - SPAWN_MIN_DIST);
    const ax = Math.floor(this.playerBody.x + Math.cos(angle) * dist) + 0.5;
    const az = Math.floor(this.playerBody.z + Math.sin(angle) * dist) + 0.5;
    const col = this.world.getColumnInfo(ax, az);
    const nearVillage = Math.hypot(ax, az + 6) < 18;
    const kind = pickAnimalForBiome(col.biome, nearVillage);
    if (!kind) return;

    const approxY = this.world.getSurfaceY(ax, az);
    if (approxY <= 16) return;
    const safeY = findSafeSpawnY(ax, az, approxY, MOB_SPECS[kind].height, (wx, wy, wz) =>
      this.world.getBlock(wx, wy, wz),
    );
    if (safeY !== null) {
      const ground = this.world.getBlock(Math.floor(ax), safeY - 1, Math.floor(az));
      if (!this.isNaturalGround(ground)) return;
      this.spawnMobAt(kind, ax, safeY, az, false);
    }
  }

  private spawnNightEnemies() {
    if (this.mode !== 'survival') return;
    const { hostiles } = this.countMobs();
    if (hostiles >= MAX_HOSTILES) return;

    const night = isNightTime(this.survival.timeOfDay);
    const angle = Math.random() * Math.PI * 2;
    const dist = 13 + Math.random() * 14;
    const ex = Math.floor(this.playerBody.x + Math.cos(angle) * dist) + 0.5;
    const ez = Math.floor(this.playerBody.z + Math.sin(angle) * dist) + 0.5;
    const approxY = this.world.getSurfaceY(ex, ez);
    if (approxY <= 16) return;

    const safeY = findSafeSpawnY(ex, ez, approxY, 1.9, (wx, wy, wz) => this.world.getBlock(wx, wy, wz));
    if (safeY === null) return;

    const skyBlocked = isSkyBlockedAbove(ex, safeY, ez, (wx, wy, wz) => this.world.getBlock(wx, wy, wz));
    const kind = pickHostileForSpawn(night, skyBlocked);
    if (!kind) return;
    this.spawnMobAt(kind, ex, safeY, ez, false);
  }

  private triggerCreeperExplosion(x: number, y: number, z: number) {
    this.spawnParticles(x, y + 0.8, z, '#d9f99d', 26);
    this.spawnParticles(x, y + 0.6, z, '#94a3b8', 16);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.75);
    this.sound.playExplosion();

    // Damage player & nearby mobs
    const pDist = Math.hypot(this.playerBody.x - x, this.playerBody.z - z);
    if (pDist < 5.0 && this.mode === 'survival') {
      const falloff = Math.max(0.25, 1 - pDist / 5.0);
      const kx = (this.playerBody.x - x) / Math.max(0.1, pDist);
      const kz = (this.playerBody.z - z) / Math.max(0.1, pDist);
      this.damagePlayer(Math.round(7 * falloff), kx * 9.0, kz * 9.0);
    }

    // Safely carve explosion crater respecting mobGriefing setting & chunk borders
    if (this.settings.mobGriefing !== false) {
      const radius = 2;
      const dirtyChunks = new Set<string>();
      const bx0 = Math.floor(x);
      const by0 = Math.floor(y);
      const bz0 = Math.floor(z);
      for (let dy = -1; dy <= radius; dy++) {
        for (let dz = -radius; dz <= radius; dz++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (dx * dx + dy * dy + dz * dz > radius * radius + 0.5) continue;
            const wx = bx0 + dx;
            const wy = by0 + dy;
            const wz = bz0 + dz;
            if (wy <= 1 || wy >= WORLD_HEIGHT - 1) continue;
            const b = this.world.getBlock(wx, wy, wz);
            if (b === BlockType.AIR || b === BlockType.BEDROCK || b === BlockType.WATER) continue;
            const def = getBlockDef(b);
            if (!def.breakable) continue;
            const dirty = this.world.setBlock(wx, wy, wz, BlockType.AIR);
            for (const dk of dirty) dirtyChunks.add(dk);
            if (Math.random() < 0.35 && this.mode === 'survival') {
              const dropId = getBlockDropItem(b, true);
              if (dropId !== null) this.spawnDropItem(wx + 0.5, wy + 0.4, wz + 0.5, dropId, 1);
            }
          }
        }
      }
      for (const dk of dirtyChunks) {
        const [cxStr, czStr] = dk.split(',');
        this.rebuildChunk(Number(cxStr), Number(czStr));
      }
    }
  }

  private tryTeleportEnderman(mob: ActiveMob) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 4 + Math.random() * 8;
      const tx = Math.floor(mob.body.x + Math.cos(ang) * dist) + 0.5;
      const tz = Math.floor(mob.body.z + Math.sin(ang) * dist) + 0.5;
      const approxY = this.world.getSurfaceY(tx, tz);
      const safeY = findSafeSpawnY(tx, tz, approxY, 2.7, (wx, wy, wz) => this.world.getBlock(wx, wy, wz));
      if (safeY !== null && safeY >= 16) {
        this.spawnParticles(mob.body.x, mob.body.y + 1.2, mob.body.z, '#c084fc', 10);
        mob.body.x = tx;
        mob.body.y = safeY;
        mob.body.z = tz;
        mob.body.vx = 0;
        mob.body.vz = 0;
        this.sound.playHostileSound('enderman');
        this.spawnParticles(tx, safeY + 1.2, tz, '#a855f7', 10);
        break;
      }
    }
  }

  private stepEnemies(dt: number) {
    const isNight = isNightTime(this.survival.timeOfDay);
    const isDay = !isNight;
    const eyeY = this.playerBody.y + EYE_HEIGHT;
    this.getLookDirection(_vecForward);
    const lookX = _vecForward.x;
    const lookY = _vecForward.y;
    const lookZ = _vecForward.z;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const spec = MOB_SPECS[e.kind];
      const animal = !spec.hostile;

      if (e.koTimer > 0) {
        e.koTimer -= dt;
        e.rig.group.rotation.z = Math.min(Math.PI / 2, e.rig.group.rotation.z + dt * 4.5);
        const baseScale = e.isBaby ? 0.58 : 1.0;
        e.rig.group.scale.setScalar(Math.max(0.05, (e.koTimer / 0.45) * baseScale));
        if (e.koTimer <= 0) {
          this.scene.remove(e.rig.group);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Skip updating mob that player is actively riding (controlled by player input)
      if (e.id === this.ridingMobId) {
        e.body.x = this.playerBody.x;
        e.body.y = Math.max(1, this.playerBody.y - 0.85);
        e.body.z = this.playerBody.z;
        e.yaw = this.yaw + Math.PI;
        e.rig.group.position.set(e.body.x, e.body.y, e.body.z);
        e.rig.group.rotation.y = e.yaw;
        const rideSpeed = Math.hypot(this.playerBody.vx, this.playerBody.vz);
        if (rideSpeed > 0.25) {
          e.walkPhase += rideSpeed * dt * 2.0;
          const swing = Math.sin(e.walkPhase) * 0.4;
          for (let li = 0; li < e.rig.legs.length; li++) {
            const sign = li === 0 || li === 3 ? 1 : -1;
            e.rig.legs[li].rotation.x = sign * swing;
          }
        } else {
          for (let li = 0; li < e.rig.legs.length; li++) {
            e.rig.legs[li].rotation.x = THREE.MathUtils.damp(e.rig.legs[li].rotation.x, 0, 10, dt);
          }
        }
        continue;
      }

      const dx = this.playerBody.x - e.body.x;
      const dz = this.playerBody.z - e.body.z;
      const dist = Math.hypot(dx, dz);

      if (dist > DESPAWN_DIST && !e.tamed) {
        this.scene.remove(e.rig.group);
        this.enemies.splice(i, 1);
        continue;
      }

      // Timers
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.fleeTimer = Math.max(0, e.fleeTimer - dt);
      e.breedingTimer = Math.max(0, e.breedingTimer - dt);
      e.breedCooldown = Math.max(0, e.breedCooldown - dt);
      e.stateTimer -= dt;

      // Ambient sound occasionally when close
      e.soundTimer -= dt;
      if (e.soundTimer <= 0 && dist < 16) {
        e.soundTimer = 10 + Math.random() * 14;
        if (animal) this.sound.playAnimalSound(e.kind);
        else this.sound.playHostileSound(e.kind);
      }

      // Chickens lay eggs periodically
      if (e.kind === 'chicken' && !e.isBaby) {
        e.eggTimer -= dt;
        if (e.eggTimer <= 0) {
          e.eggTimer = 45 + Math.random() * 35;
          this.spawnDropItem(e.body.x, e.body.y + 0.35, e.body.z, ItemType.EGG, 1);
        }
      }

      // Direct sunlight burns Zombies; check sky exposure
      const skyBlocked = isSkyBlockedAbove(e.body.x, e.body.y, e.body.z, (wx, wy, wz) =>
        this.world.getBlock(wx, wy, wz),
      );
      if (e.kind === 'zombie' && isDay && !skyBlocked && this.weather !== 'rain') {
        e.burnTimer += dt;
        if (e.burnTimer >= 1.2) {
          e.burnTimer = 0;
          e.hp -= 2;
          e.flashTimer = 0.14;
          this.spawnParticles(e.body.x, e.body.y + 1.2, e.body.z, '#f97316', 5);
          if (e.hp <= 0) {
            this.handleEnemyDefeated(e);
            continue;
          }
        }
      }

      // Enderman gaze aggro + rare block picking
      if (e.kind === 'enderman') {
        if (!e.aggro && isPlayerLookingAtEnderman(this.playerBody.x, eyeY, this.playerBody.z, lookX, lookY, lookZ, e.body.x, e.body.y, e.body.z)) {
          e.aggro = true;
          this.sound.playHostileSound('enderman');
        }
        if (this.settings.mobGriefing !== false && !e.carriedBlock && Math.random() < dt * 0.015) {
          const under = this.world.getBlock(e.body.x, e.body.y - 0.5, e.body.z);
          if (under === BlockType.GRASS || under === BlockType.DIRT) {
            const dirty = this.world.setBlock(e.body.x, e.body.y - 0.5, e.body.z, BlockType.AIR);
            for (const dk of dirty) {
              const [cxStr, czStr] = dk.split(',');
              this.rebuildChunk(Number(cxStr), Number(czStr));
            }
            e.carriedBlock = under;
            if (e.rig.carriedBlockMesh) e.rig.carriedBlockMesh.visible = true;
          }
        }
      }

      // Hit flash update
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        for (const m of e.rig.flashMaterials) {
          m.emissive.setHex(e.flashTimer > 0 ? 0xffffff : 0x000000);
          m.emissiveIntensity = e.flashTimer > 0 ? 0.65 : 0;
        }
      }

      // Wander state changes & grass eating
      if (e.stateTimer <= 0) {
        e.stateTimer = 2.5 + Math.random() * 4.5;
        const r = Math.random();
        if (animal && (e.kind === 'cow' || e.kind === 'sheep') && r < 0.25) {
          e.state = 'eating';
          if (e.kind === 'sheep' && !e.hasWool) {
            e.hasWool = true;
            if (e.rig.woolMesh) e.rig.woolMesh.visible = true;
          }
        } else if (r < 0.35) {
          e.state = 'idle';
        } else {
          e.state = 'wandering';
          const ang = Math.random() * Math.PI * 2;
          e.wanderX = Math.cos(ang);
          e.wanderZ = Math.sin(ang);
        }
      }

      const dirX = dx / Math.max(0.01, dist);
      const dirZ = dz / Math.max(0.01, dist);

      // Find nearest hostile for tamed wolf protection
      let nearestHostile: ActiveMob | null = null;
      let nearestHostileDist = 999;
      let dirToHostileX = 0;
      let dirToHostileZ = 0;
      if (e.kind === 'wolf' && e.tamed) {
        for (const other of this.enemies) {
          if (other.koTimer > 0 || isAnimalKind(other.kind)) continue;
          const hd = Math.hypot(other.body.x - e.body.x, other.body.z - e.body.z);
          if (hd < nearestHostileDist) {
            nearestHostileDist = hd;
            nearestHostile = other;
          }
        }
        if (nearestHostile && nearestHostileDist > 0.01) {
          dirToHostileX = (nearestHostile.body.x - e.body.x) / nearestHostileDist;
          dirToHostileZ = (nearestHostile.body.z - e.body.z) / nearestHostileDist;
        }
      }

      // Throttle AI decisions for far mobs (> AI_FAR_THROTTLE_DIST) for Android performance
      let moveX = e.lastMoveX;
      let moveZ = e.lastMoveZ;
      e.aiThrottleAcc -= dt;
      if (dist <= AI_FAR_THROTTLE_DIST || e.aiThrottleAcc <= 0) {
        e.aiThrottleAcc = dist > AI_FAR_THROTTLE_DIST ? 0.32 : 0;
        const ai = decideMobAi({
          kind: e.kind,
          state: e.state,
          hp: e.hp,
          tamed: e.tamed,
          aggro: e.aggro,
          fleeTimer: e.fleeTimer,
          isNight,
          exposedToSun: isDay && !skyBlocked,
          distToPlayer: dist,
          dirToPlayerX: dirX,
          dirToPlayerZ: dirZ,
          wanderX: e.wanderX,
          wanderZ: e.wanderZ,
          nearestHostileDist,
          dirToHostileX,
          dirToHostileZ,
          attackCooldown: e.attackCooldown,
          breedingTimer: e.breedingTimer,
          stateTimer: e.stateTimer,
          rng: Math.random(),
        });

        e.state = ai.state;
        moveX = ai.moveX;
        moveZ = ai.moveZ;

        // Obstacle avoidance whisker steering
        if (Math.hypot(moveX, moveZ) > 0.1) {
          const steer = chooseObstacleSteer(e.body.x, e.body.y, e.body.z, moveX, moveZ, (wx, wy, wz) =>
            this.world.getBlock(wx, wy, wz),
          );
          const spd = Math.hypot(moveX, moveZ);
          moveX = steer.x * spd;
          moveZ = steer.z * spd;
        }

        // Actions
        if (ai.shouldAttack) {
          if (e.kind === 'wolf' && nearestHostile) {
            e.attackCooldown = spec.attackCooldown;
            nearestHostile.hp -= spec.attackDamage;
            nearestHostile.flashTimer = 0.14;
            this.sound.playAnimalSound('wolf');
            if (nearestHostile.hp <= 0) this.handleEnemyDefeated(nearestHostile);
          } else if (spec.hostile && this.mode === 'survival') {
            e.attackCooldown = spec.attackCooldown;
            this.damagePlayer(spec.attackDamage, dirX * 4.5, dirZ * 4.5);
          }
        }
        if (ai.shouldShoot && this.mode === 'survival') {
          e.attackCooldown = spec.attackCooldown;
          const arrow = new THREE.Mesh(this.arrowGeo, this.arrowMat);
          arrow.position.set(e.body.x, e.body.y + 1.3, e.body.z);
          arrow.lookAt(this.playerBody.x, this.playerBody.y + 1.1, this.playerBody.z);
          this.scene.add(arrow);
          this.projectiles.push({
            mesh: arrow,
            x: arrow.position.x,
            y: arrow.position.y,
            z: arrow.position.z,
            vx: dirX * 13,
            vy: ((this.playerBody.y + 1.1 - arrow.position.y) / Math.max(0.2, dist)) * 13 + 1.0,
            vz: dirZ * 13,
            life: 2.2,
          });
        }
        if (ai.shouldStartFuse && e.windupTimer <= 0 && this.mode === 'survival') {
          e.windupTimer = 1.05;
          this.sound.playHostileSound('creeper');
        }
        if (ai.shouldTeleport) {
          this.tryTeleportEnderman(e);
        }

        e.lastMoveX = moveX;
        e.lastMoveZ = moveZ;
      }

      // Creeper fuse swelling animation & explosion
      if (e.kind === 'creeper' && e.windupTimer > 0) {
        if (dist > 5.8) {
          e.windupTimer = 0;
          e.rig.group.scale.setScalar(1);
        } else {
          e.windupTimer -= dt;
          const pulse = Math.sin(e.windupTimer * 28) * 0.5 + 0.5;
          e.rig.group.scale.set(1 + pulse * 0.2, 1 - pulse * 0.08, 1 + pulse * 0.2);
          for (const m of e.rig.flashMaterials) {
            m.emissive.setHex(0xeef5a2);
            m.emissiveIntensity = pulse * 0.9;
          }
          if (e.windupTimer <= 0) {
            this.triggerCreeperExplosion(e.body.x, e.body.y, e.body.z);
            this.scene.remove(e.rig.group);
            this.enemies.splice(i, 1);
            continue;
          }
        }
      }

      // Smooth velocity damping
      e.body.vx = THREE.MathUtils.damp(e.body.vx, moveX, 5, dt);
      e.body.vz = THREE.MathUtils.damp(e.body.vz, moveZ, 5, dt);

      const prevX = e.body.x;
      const prevZ = e.body.z;
      stepBodyPhysics(e.body, dt, (x, y, z) => this.world.getBlock(x, y, z), false, 0);
      const moved = Math.hypot(e.body.x - prevX, e.body.z - prevZ);

      // Jump over 1-block ledges; Spiders climb walls; Rabbits hop naturally!
      if (Math.hypot(moveX, moveZ) > 0.35 && moved < 0.014) {
        if (e.kind === 'spider') {
          e.body.vy = 4.6;
        } else if (e.body.onGround) {
          e.body.vy = 7.4;
        }
      } else if (e.kind === 'rabbit' && e.body.onGround && Math.hypot(moveX, moveZ) > 0.4) {
        e.body.vy = 5.4;
      }

      if (Math.hypot(moveX, moveZ) > 0.15) {
        e.yaw = Math.atan2(moveX, moveZ);
      } else if (spec.hostile && dist < 8) {
        e.yaw = Math.atan2(dirX, dirZ);
      }

      e.rig.group.position.set(e.body.x, e.body.y, e.body.z);
      e.rig.group.rotation.y = e.yaw;

      // Rich voxel animations per species (diagonal gait for quadrupeds, damp to 0 when idle)
      const isMovingMob = moved > 0.002;
      if (isMovingMob) {
        e.walkPhase += moved * 5.2;
      } else if (e.kind === 'chicken') {
        e.walkPhase += dt * 1.4;
      }
      const amp = e.rig.legs.length === 4 ? (e.kind === 'horse' ? 0.36 : 0.42) : 0.48;
      const targetSwing = isMovingMob ? Math.sin(e.walkPhase) * amp : 0;
      for (let li = 0; li < e.rig.legs.length; li++) {
        const sign = e.rig.legs.length === 4 ? (li === 0 || li === 3 ? 1 : -1) : li % 2 === 0 ? 1 : -1;
        e.rig.legs[li].rotation.x = THREE.MathUtils.damp(
          e.rig.legs[li].rotation.x,
          sign * targetSwing,
          12,
          dt,
        );
      }
      if (e.rig.wings) {
        const flap = !e.body.onGround ? Math.sin(e.walkPhase * 4.5) * 0.85 : Math.sin(e.walkPhase * 0.7) * 0.18;
        e.rig.wings[0].rotation.z = flap;
        e.rig.wings[1].rotation.z = -flap;
      }
      if (e.rig.tail) {
        e.rig.tail.rotation.y = Math.sin(e.walkPhase * 1.8) * (e.tamed ? 0.55 : 0.22);
      }
      if (e.state === 'eating') {
        e.rig.head.rotation.x = 0.55 + Math.sin(performance.now() * 0.012) * 0.12;
      } else if (e.state === 'sleeping') {
        e.rig.head.rotation.x = 0.45;
      } else {
        e.rig.head.rotation.x = Math.sin(e.walkPhase * 0.5) * 0.06;
      }
    }

    // Step skeleton & player arrows
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let removed = false;
      if (p.fromPlayer) {
        for (const e of this.enemies) {
          if (e.koTimer > 0) continue;
          const hitEnemy =
            Math.hypot(p.x - e.body.x, p.z - e.body.z) < Math.max(0.65, e.body.width * 0.85) &&
            p.y >= e.body.y &&
            p.y <= e.body.y + e.body.height + 0.15;
          if (hitEnemy) {
            e.hp -= 6;
            e.flashTimer = 0.14;
            e.aggro = true;
            if (isAnimalKind(e.kind)) e.fleeTimer = 4.0;
            e.body.vx = p.vx * 0.25;
            e.body.vz = p.vz * 0.25;
            e.body.vy = 3.2;
            this.spawnParticles(e.body.x, e.body.y + e.body.height * 0.6, e.body.z, '#e85d5d', 8);
            if (e.hp <= 0) {
              this.handleEnemyDefeated(e);
            } else {
              this.sound.playEnemyHit();
            }
            this.emitHud();
            removed = true;
            break;
          }
        }
      } else {
        const hitPlayer =
          Math.hypot(p.x - this.playerBody.x, p.z - this.playerBody.z) < 0.6 &&
          p.y >= this.playerBody.y &&
          p.y <= this.playerBody.y + 1.8;

        if (hitPlayer) {
          this.damagePlayer(2, p.vx * 0.25, p.vz * 0.25);
          removed = true;
        }
      }

      if (removed || p.life <= 0 || this.world.getBlock(p.x, p.y, p.z) !== BlockType.AIR) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private stepFurnaces(dt: number) {
    let activeChanged = false;
    for (const [key, state] of this.furnaces.entries()) {
      const { changed, litChanged, smelted } = stepFurnace(state, dt);
      if (litChanged) {
        const [xStr, yStr, zStr] = key.split(',');
        const fx = Number(xStr);
        const fy = Number(yStr);
        const fz = Number(zStr);
        const current = this.world.getBlock(fx, fy, fz);
        if (current === BlockType.FURNACE || current === BlockType.FURNACE_LIT) {
          const nextBlock = state.burnTime > 0 ? BlockType.FURNACE_LIT : BlockType.FURNACE;
          if (current !== nextBlock) {
            const dirty = this.world.setBlock(fx, fy, fz, nextBlock);
            for (const dk of dirty) {
              const [cxStr, czStr] = dk.split(',');
              this.rebuildChunk(Number(cxStr), Number(czStr));
            }
          }
        }
      }
      if (smelted) {
        const [xStr, yStr, zStr] = key.split(',');
        this.spawnParticles(Number(xStr) + 0.5, Number(yStr) + 1.0, Number(zStr) + 0.5, '#fb923c', 6);
      }
      if (
        changed &&
        this.activeStation?.kind === 'furnace' &&
        editKey(this.activeStation.x, this.activeStation.y, this.activeStation.z) === key
      ) {
        activeChanged = true;
      }
    }
    if (activeChanged) {
      this.furnaceHudAcc += dt;
      if (this.furnaceHudAcc >= 0.12) {
        this.furnaceHudAcc = 0;
        this.emitHud();
      }
    }
  }

  private stepDrops(dt: number) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.vy -= 14 * dt;
      const ny = d.y + d.vy * dt;
      if (this.world.getBlock(d.x, ny - 0.14, d.z) !== BlockType.AIR && this.world.getBlock(d.x, ny - 0.14, d.z) !== BlockType.WATER) {
        d.y = Math.floor(ny) + 0.28;
        d.vy = 0;
      } else {
        d.y = ny;
      }
      d.mesh.position.set(d.x, d.y + Math.sin(d.age * 4) * 0.08, d.z);
      d.mesh.rotation.y += dt * 2.2;

      const dist = Math.hypot(d.x - this.playerBody.x, d.z - this.playerBody.z);
      if (this.isMultiplayer && d.dropId) {
        // Server-authoritative atomic pickup prevents item duplication across players
        if (dist < 2.2 && d.age > 0.25 && (!d.pickupPending || d.age >= (d.pickupRetryAt ?? 0))) {
          d.pickupPending = true;
          d.pickupRetryAt = d.age + 1.2;
          this.callbacks.onNetDropPickup?.(d.dropId);
        }
        continue;
      }

      // Singleplayer auto-collect nearby or after 1.4s so player always receives mined blocks reliably
      if ((dist < 2.2 && d.age > 0.2) || d.age > 1.4) {
        const res = addItemToInventory(this.inventory, d.blockId, d.count, d.durability);
        this.inventory = res.slots;
        if (res.remaining <= 0) {
          this.sound.playPickup();
          this.scene.remove(d.mesh);
          (d.mesh.material as THREE.Material).dispose();
          this.drops.splice(i, 1);
          this.updateHeldBlockVisual();
          this.emitHud();
        } else {
          d.count = res.remaining;
        }
      }
    }
  }

  private stepParticles(dt: number) {
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 16 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _vecA.set(p.x, p.y, p.z);
      _quat.identity();
      _scaleVec.set(s, s, s);
      _mat4.compose(_vecA, _quat, _scaleVec);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateSimulation(dt: number) {
    // Advance animated water waves & gentle foliage breeze
    this.waterUniforms.uTime.value += dt;
    this.foliageUniforms.uTime.value += dt;

    // Title screen scenic flyover
    if (this.screen === 'title') {
      this.titleAngle += dt * 0.14;
      const radius = 20;
      const cx = Math.sin(this.titleAngle) * radius;
      const cz = Math.cos(this.titleAngle) * radius - 5;
      const cy = 27 + Math.sin(this.titleAngle * 1.7) * 2.2;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(5, 20, -6);
      this.cloudGroup.position.x = (this.cloudGroup.position.x + dt * 0.8) % 60;
      this.updateDayNightLighting();
      this.updateChunksAround(0, 0, 1);
      return;
    }

    if (this.screen !== 'playing') {
      this.updateDayNightLighting();
      return;
    }

    // Real-time visual effects continue during hitstop
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.swingTimer = Math.max(0, this.swingTimer - dt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    // Gather movement input (PC keyboard + Mobile virtual joystick)
    let moveForward = 0;
    let moveStrafe = 0;
    const modalOpen = this.inventoryOpen || this.activeVillagerId !== null;
    if (!modalOpen) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveStrafe += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveStrafe -= 1;
      moveForward += this.touchMove.y;
      moveStrafe += this.touchMove.x;
    }

    const inputLen = Math.hypot(moveForward, moveStrafe);
    if (inputLen > 1) {
      moveForward /= inputLen;
      moveStrafe /= inputLen;
    }
    const isMoving = inputLen > 0.08;
    const isSprinting =
      isMoving && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint);
    const speed =
      this.ridingMobId !== null
        ? MOB_SPECS.horse.runSpeed
        : this.isFlying
          ? FLY_SPEED
          : isSprinting
            ? SPRINT_SPEED
            : WALK_SPEED;

    // Horizontal forward/right projected from yaw
    _vecForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _vecRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const targetVx = (_vecForward.x * moveForward + _vecRight.x * moveStrafe) * speed;
    const targetVz = (_vecForward.z * moveForward + _vecRight.z * moveStrafe) * speed;
    const accel = this.playerBody.onGround || this.isFlying ? 14 : 6;
    this.playerBody.vx = THREE.MathUtils.damp(this.playerBody.vx, targetVx, accel, dt);
    this.playerBody.vz = THREE.MathUtils.damp(this.playerBody.vz, targetVz, accel, dt);

    // Coyote time & jump buffering
    if (this.playerBody.onGround || this.playerBody.inWater) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const jumpHeld = !this.inventoryOpen && (this.keys.has('Space') || this.touchJump);
    let flyVert = this.touchFlyVert;
    if (this.isFlying && !this.inventoryOpen) {
      if (this.keys.has('Space')) flyVert += 1;
      if (this.keys.has('KeyC') || this.keys.has('ShiftLeft')) flyVert -= 1;
    } else if (!this.isFlying) {
      const onLadder =
        this.world.getBlock(this.playerBody.x, this.playerBody.y + 0.2, this.playerBody.z) === BlockType.LADDER ||
        this.world.getBlock(this.playerBody.x, this.playerBody.y + 1.1, this.playerBody.z) === BlockType.LADDER;
      if (onLadder && (jumpHeld || moveForward > 0.25)) {
        this.playerBody.vy = Math.min(4.2, this.playerBody.vy + 26 * dt);
      } else if (this.playerBody.inWater && jumpHeld) {
        this.playerBody.vy = Math.min(4.8, this.playerBody.vy + 18 * dt);
      } else if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.playerBody.vy = JUMP_VELOCITY;
        this.playerBody.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.sound.playJump();
      }
    }

    const oldX = this.playerBody.x;
    const oldZ = this.playerBody.z;
    const { landedSpeed } = stepBodyPhysics(
      this.playerBody,
      dt,
      (x, y, z) => this.world.getBlock(x, y, z),
      this.isFlying,
      flyVert,
      (x, y, z) => this.openDoors.has(editKey(x, y, z)),
    );
    const stepDist = Math.hypot(this.playerBody.x - oldX, this.playerBody.z - oldZ);
    this.stats.distanceTraveled += stepDist;
    this.stats.survivalSeconds += dt;

    if (landedSpeed > 2.5) {
      const dmg = calculateFallDamage(landedSpeed, this.mode, this.playerBody.inWater);
      this.sound.playLand(landedSpeed > 11);
      if (dmg > 0) {
        this.damagePlayer(dmg);
      }
    }

    // Water entry ripple/splash feedback
    if (!this.wasInWater && this.playerBody.inWater) {
      this.spawnParticles(this.playerBody.x, this.playerBody.y + 0.3, this.playerBody.z, '#bae6fd', 12);
      this.sound.playStep(true);
    }
    this.wasInWater = this.playerBody.inWater;

    // Footstep rhythm + subtle ground dust/water puff
    if (this.playerBody.onGround && stepDist > 0.01 && !this.isFlying) {
      this.walkPhase += stepDist * 2.8;
      this.stepTimer += stepDist;
      if (this.stepTimer >= 1.85) {
        this.stepTimer = 0;
        this.sound.playStep(this.playerBody.inWater);
        if (this.settings.particleQuality !== 'low') {
          this.spawnParticles(
            this.playerBody.x,
            this.playerBody.y + 0.08,
            this.playerBody.z,
            this.playerBody.inWater ? '#e0f2fe' : '#c9c2b2',
            3,
          );
        }
      }
    } else {
      this.walkPhase = THREE.MathUtils.damp(this.walkPhase, 0, 5, dt);
    }

    // Dynamic FOV kick while sprinting (based on user's FOV setting)
    const targetFov = isSprinting ? Math.min(110, this.settings.fov + 6) : this.settings.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    }

    // Camera position (First-Person or Third-Person with wall pull-in!)
    const shake = this.shakeTrauma * this.shakeTrauma * 0.12;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    const bob = this.playerBody.onGround && isMoving && !this.isFlying ? Math.sin(this.walkPhase * 2) * 0.045 : 0;

    const headX = this.playerBody.x;
    const headY = this.playerBody.y + EYE_HEIGHT + bob;
    const headZ = this.playerBody.z;

    if (this.cameraMode === 'first') {
      this.camera.position.set(headX + sx, headY + sy, headZ);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw + sx * 0.4;
      this.camera.rotation.x = this.pitch + sy * 0.4;
      this.camera.rotation.z = 0;

      // First-person voxel arm + held 3D item/tool sway, equip drop-rise, eat bob & swing arc
      this.equipTimer = Math.max(0, this.equipTimer - dt);
      this.eatTimer = Math.max(0, this.eatTimer - dt);
      this.lookSwayX = THREE.MathUtils.damp(this.lookSwayX, 0, 10, dt);
      this.lookSwayY = THREE.MathUtils.damp(this.lookSwayY, 0, 10, dt);

      const swingAmt = this.swingTimer > 0 ? Math.sin((this.swingTimer / 0.26) * Math.PI) : 0;
      const equipDrop = this.equipTimer > 0 ? Math.sin((this.equipTimer / 0.2) * Math.PI * 0.5) * 0.26 : 0;
      const eatBob = this.eatTimer > 0 ? Math.sin(this.eatTimer * 36) * 0.045 : 0;
      const eatLift = this.eatTimer > 0 ? 0.16 : 0;
      const idleBreath = Math.sin(this.waterUniforms.uTime.value * 2.1) * 0.008;

      this.viewModelGroup.position.set(
        0.56 + Math.cos(this.walkPhase) * 0.018 + this.lookSwayX - swingAmt * 0.14 - (eatLift * 0.9),
        -0.38 + Math.abs(Math.sin(this.walkPhase)) * 0.022 + idleBreath - swingAmt * 0.07 - equipDrop + eatLift + eatBob,
        -0.82 + swingAmt * 0.14 - (eatLift * 0.25),
      );
      this.viewModelGroup.rotation.set(
        -swingAmt * 0.88 - eatLift * 0.4 + this.lookSwayY * 0.45,
        -swingAmt * 0.42 + this.lookSwayX * 0.55,
        swingAmt * 0.24 - equipDrop * 0.35,
      );
    } else {
      // Third-person camera trailing behind player with voxel wall pull-in
      this.getLookDirection(_vecForward);
      const desiredDist = 4.5;
      const pullHit = raycastVoxel(
        headX,
        headY,
        headZ,
        -_vecForward.x,
        -_vecForward.y,
        -_vecForward.z,
        desiredDist,
        (x, y, z) => this.world.getBlock(x, y, z),
      );
      const camDist = pullHit ? Math.max(1.2, pullHit.distance - 0.35) : desiredDist;
      this.camera.position.set(
        headX - _vecForward.x * camDist + sx,
        headY - _vecForward.y * camDist + 0.35 + sy,
        headZ - _vecForward.z * camDist,
      );
      this.camera.lookAt(headX + _vecForward.x * 4, headY + _vecForward.y * 2, headZ + _vecForward.z * 4);

      // Update articulated player character mesh
      this.playerRig.group.position.set(this.playerBody.x, this.playerBody.y, this.playerBody.z);
      this.playerRig.group.rotation.y = this.yaw + Math.PI;
      this.playerRig.head.rotation.x = -this.pitch * 0.7;
      const limb = Math.sin(this.walkPhase * 1.4) * (isMoving ? 0.65 : 0);
      this.playerRig.leftLeg.rotation.x = limb;
      this.playerRig.rightLeg.rotation.x = -limb;
      this.playerRig.leftArm.rotation.x = -limb * 0.8;
      this.playerRig.rightArm.rotation.x = this.swingTimer > 0 ? -1.4 : limb * 0.8;
    }

    // Promote stationary mobile hold into continuous break after TOUCH_HOLD_BREAK_MS
    if (
      this.touchPointer.active &&
      this.touchPointer.mode === 'undecided' &&
      this.touchPointer.movedPx < TOUCH_DRAG_THRESHOLD_PX &&
      performance.now() - this.touchPointer.startTime >= TOUCH_HOLD_BREAK_MS
    ) {
      this.touchPointer.mode = 'hold_break';
      this.tryAttackEnemy();
    }

    // Raycast target voxel & handle continuous mining (PC LMB or Mobile hold-to-break)
    this.updateRaycast();
    const isTouchHolding =
      !modalOpen && this.touchPointer.active && this.touchPointer.mode === 'hold_break';
    const activeBreakTarget = isTouchHolding ? this.touchHoldHit : this.targetBlock;
    const breakingHeld = !modalOpen && (this.mouseLeft || this.touchBreak || isTouchHolding);

    if (breakingHeld && activeBreakTarget) {
      const def = getBlockDef(activeBreakTarget.blockId);
      if (def.breakable) {
        const { breakTimeSec } = getMiningStats(
          activeBreakTarget.blockId,
          this.inventory[this.selectedSlot],
          this.mode === 'creative',
        );
        const rate = 1 / Math.max(0.14, breakTimeSec);
        this.miningProgress += dt * rate;
        this.swingTimer = Math.max(this.swingTimer, 0.14);
        const clamped = Math.min(1, this.miningProgress);
        if (isTouchHolding) {
          this.touchHoldProgress = clamped;
          this.highlightBox.visible = true;
          this.highlightBox.position.set(
            activeBreakTarget.x + 0.5,
            activeBreakTarget.y + 0.5,
            activeBreakTarget.z + 0.5,
          );
          this.targetBlock = {
            x: activeBreakTarget.x,
            y: activeBreakTarget.y,
            z: activeBreakTarget.z,
            blockId: activeBreakTarget.blockId,
            progress: clamped,
          };
        } else if (this.targetBlock) {
          this.targetBlock.progress = clamped;
        }

        this.crackOverlay.visible = true;
        this.crackOverlay.position.set(
          activeBreakTarget.x + 0.5,
          activeBreakTarget.y + 0.5,
          activeBreakTarget.z + 0.5,
        );
        const stage = Math.max(0, Math.min(9, Math.floor(clamped * 10)));
        const crackMat = this.crackOverlay.material as THREE.MeshBasicMaterial;
        if (crackMat.map !== this.crackTextures[stage]) {
          crackMat.map = this.crackTextures[stage];
          crackMat.needsUpdate = true;
        }

        if (this.miningProgress >= 1) {
          this.breakBlockAt(
            activeBreakTarget.x,
            activeBreakTarget.y,
            activeBreakTarget.z,
            activeBreakTarget.blockId,
          );
          if (isTouchHolding) {
            this.touchHoldHit = null;
            this.touchHoldProgress = 0;
          }
        }
      }
    } else {
      this.miningProgress = Math.max(0, this.miningProgress - dt * 3);
      this.touchHoldProgress = Math.max(0, this.touchHoldProgress - dt * 4);
      this.crackOverlay.visible = false;
    }

    // Survival clock, hunger drain, health regen
    const surv = stepSurvivalState(this.survival, dt, this.mode, isMoving, isSprinting);
    if (surv.starvationDamage > 0) {
      this.damageFlash = 0.55;
      this.sound.playHurt();
      if (this.survival.health <= 0) {
        this.exitPointerLock();
        this.clearInputs();
        this.setScreen('gameover');
      }
    }

    // Weather transitions (clear <-> rain)
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weather = this.weather === 'clear' ? 'rain' : 'clear';
      this.weatherTimer = this.weather === 'rain' ? 45 + Math.random() * 35 : 85 + Math.random() * 65;
      this.sound.setRaining(this.weather === 'rain');
    }

    // Update rain particles around player
    this.rainLines.visible = this.weather === 'rain';
    if (this.weather === 'rain') {
      const pos = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.rainPositions.length; i += 6) {
        this.rainPositions[i + 1] -= 24 * dt;
        this.rainPositions[i + 4] -= 24 * dt;
        if (this.rainPositions[i + 1] < -6) {
          const rx = (Math.random() - 0.5) * 30;
          const ry = 18 + Math.random() * 6;
          const rz = (Math.random() - 0.5) * 30;
          this.rainPositions[i] = rx;
          this.rainPositions[i + 1] = ry;
          this.rainPositions[i + 2] = rz;
          this.rainPositions[i + 3] = rx;
          this.rainPositions[i + 4] = ry - 0.9;
          this.rainPositions[i + 5] = rz;
        }
      }
      pos.needsUpdate = true;
      this.rainLines.position.set(this.playerBody.x, this.playerBody.y, this.playerBody.z);
    }

    // Floating ambient dust motes drift gently around player
    if (this.dustPoints.visible) {
      const dpos = this.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.dustPositions.length; i += 3) {
        this.dustPositions[i] += Math.sin(this.waterUniforms.uTime.value * 0.4 + i) * 0.18 * dt;
        this.dustPositions[i + 1] += Math.cos(this.waterUniforms.uTime.value * 0.35 + i) * 0.12 * dt;
      }
      dpos.needsUpdate = true;
      this.dustPoints.position.set(this.playerBody.x, this.playerBody.y + 2.5, this.playerBody.z);
    }

    // Clouds drift
    this.cloudGroup.position.x = (this.cloudGroup.position.x + dt * 0.9) % 80;
    this.cloudGroup.position.z = Math.floor(this.playerBody.z / 40) * 40;

    // Animal & Hostile mob spawning + AI updates
    this.animalSpawnTimer -= dt;
    if (this.animalSpawnTimer <= 0) {
      this.animalSpawnTimer = 8.0;
      this.spawnAmbientAnimals();
    }
    this.enemySpawnTimer -= dt;
    if (this.enemySpawnTimer <= 0) {
      this.enemySpawnTimer = 6.5;
      this.spawnNightEnemies();
    }
    this.stepFurnaces(dt);
    this.stepCrops(dt);
    this.stepVillagers(dt);
    this.stepIronGolems(dt);
    this.stepEnemies(dt);
    this.stepDrops(dt);
    this.stepParticles(dt);
    this.stepRemotePlayers(dt);

    // Lazily generate distant procedural villages as player explores (singleplayer only to avoid divergence)
    if (!this.isMultiplayer) {
      this.regionCheckAcc += dt;
      if (this.regionCheckAcc >= 4.0) {
        this.regionCheckAcc = 0;
        this.maybeDiscoverNearbyVillages();
      }
    }

    // Stream chunks around player (1-2 chunks per tick for smooth mobile FPS)
    this.updateChunksAround(this.playerBody.x, this.playerBody.z, this.isSoftwareGl ? 1 : 2);
    this.updateDayNightLighting();

    // Multiplayer throttled position/time sync (~15Hz movement delta)
    if (this.isMultiplayer) {
      this.netMoveAcc += dt;
      if (this.netMoveAcc >= 0.066) {
        this.netMoveAcc = 0;
        const heldSlot = this.inventory[this.selectedSlot];
        const heldId = heldSlot ? heldSlot.blockId : 0;
        const sig = `${this.playerBody.x.toFixed(2)},${this.playerBody.y.toFixed(2)},${this.playerBody.z.toFixed(2)},${this.yaw.toFixed(2)},${this.pitch.toFixed(2)},${isMoving ? 1 : 0},${!this.playerBody.onGround ? 1 : 0},${isSprinting ? 1 : 0},${heldId}`;
        if (sig !== this.lastSentMoveSig) {
          this.lastSentMoveSig = sig;
          this.callbacks.onNetPlayerMove?.({
            x: Number(this.playerBody.x.toFixed(3)),
            y: Number(this.playerBody.y.toFixed(3)),
            z: Number(this.playerBody.z.toFixed(3)),
            yaw: Number(this.yaw.toFixed(3)),
            pitch: Number(this.pitch.toFixed(3)),
            walking: isMoving,
            jumping: !this.playerBody.onGround && !this.isFlying,
            sprinting: isSprinting,
            heldItemId: heldId,
          });
        }
      }
      if (this.isMpHost) {
        this.netTimeAcc += dt;
        if (this.netTimeAcc >= 4.0) {
          this.netTimeAcc = 0;
          this.callbacks.onNetWorldTime?.(this.survival.timeOfDay, this.survival.dayCount, this.weather);
        }
      }
    }

    // Periodic auto-save every 25s (singleplayer only)
    if (!this.isMultiplayer) {
      this.autoSaveTimer += dt;
      if (this.autoSaveTimer >= 25) {
        this.autoSaveTimer = 0;
        this.saveNow().catch(() => {});
      }
    }

    // Throttled HUD updates (<= 10Hz)
    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.12) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }
  }

  private emitHud() {
    const col = this.world.getColumnInfo(this.playerBody.x, this.playerBody.z);
    let furnaceState: FurnaceState | null = null;
    let chestSlots: (InventorySlot | null)[] | null = null;
    if (this.activeStation) {
      const key = editKey(this.activeStation.x, this.activeStation.y, this.activeStation.z);
      if (this.activeStation.kind === 'furnace') {
        const st = this.furnaces.get(key);
        if (st) {
          furnaceState = {
            input: st.input ? { ...st.input } : null,
            fuel: st.fuel ? { ...st.fuel } : null,
            output: st.output ? { ...st.output } : null,
            burnTime: st.burnTime,
            burnTotal: st.burnTotal,
            cookTime: st.cookTime,
            cookTotal: st.cookTotal,
          };
        }
      } else if (this.activeStation.kind === 'chest') {
        const cs = this.chests.get(key);
        if (cs) chestSlots = cs.map((s) => (s ? { ...s } : null));
      }
    }

    const activeVillagerObj =
      this.activeVillagerId !== null
        ? this.villagers.find((v) => v.id === this.activeVillagerId) ?? null
        : null;
    const dailyPhase = getDailyPhase(this.survival.timeOfDay);
    const activeVillager: ActiveVillagerHud | null = activeVillagerObj
      ? {
          id: activeVillagerObj.id,
          name: activeVillagerObj.name,
          profession: activeVillagerObj.profession,
          professionLabel: VILLAGER_PROFESSIONS[activeVillagerObj.profession].label,
          state: activeVillagerObj.state,
          dailyPhase,
          isBaby: activeVillagerObj.isBaby,
          trades: activeVillagerObj.trades.map((t) => ({ ...t })),
        }
      : null;

    const snap: HudSnapshot = {
      health: Math.round(this.survival.health),
      maxHealth: MAX_HEALTH,
      hunger: Math.round(this.survival.hunger),
      maxHunger: MAX_HUNGER,
      mode: this.mode,
      cameraMode: this.cameraMode,
      isFlying: this.isFlying,
      inWater: this.playerBody.inWater,
      pointerLocked: this.pointerLocked,
      isDay: !isNightTime(this.survival.timeOfDay),
      timeOfDay: this.survival.timeOfDay,
      dayCount: this.survival.dayCount,
      weather: this.weather,
      biome: col.biome,
      coords: {
        x: Math.floor(this.playerBody.x),
        y: Math.floor(this.playerBody.y),
        z: Math.floor(this.playerBody.z),
      },
      selectedSlot: this.selectedSlot,
      inventory: this.inventory,
      targetBlock: this.targetBlock,
      damageFlash: this.damageFlash,
      stats: { ...this.stats },
      activeEnemies: this.countMobs().hostiles,
      activeAnimals: this.countMobs().animals,
      ridingMob:
        this.ridingMobId !== null
          ? (this.enemies.find((m) => m.id === this.ridingMobId)?.kind ?? null)
          : null,
      lastSavedAt: this.lastSavedAt,
      activeStation: this.activeStation ? { ...this.activeStation } : null,
      furnaceState,
      chestSlots,
      activeVillager,
      villageCount: this.villages.length,
      villagerCount: this.villagers.length,
      dailyPhase,
    };
    this.callbacks.onHudUpdate(snap);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.updateSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  // DOM Event Handlers
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault();
    }

    if (this.screen === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        this.startNewGame(this.mode);
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.activeVillagerId !== null) {
        this.closeTrading();
        return;
      }
      if (this.inventoryOpen) {
        this.setInventoryOpen(false);
        return;
      }
      if (this.screen === 'playing') {
        this.pauseGame();
      } else if (this.screen === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (e.code === 'KeyE' && this.screen === 'playing' && this.activeVillagerId === null) {
      this.callbacks.onInventoryToggle();
      return;
    }

    if (this.screen !== 'playing' || this.inventoryOpen || this.activeVillagerId !== null) return;

    this.keys.add(e.code);

    if (e.code === 'ShiftLeft' && !e.repeat && this.ridingMobId !== null) {
      this.ridingMobId = null;
      this.sound.playClick();
      this.emitHud();
      return;
    }

    if (e.code === 'Space' && !e.repeat) {
      this.jumpBufferTimer = 0.14;
      const now = performance.now();
      if (this.mode === 'creative' && now - this.lastSpaceTap < 280) {
        this.toggleFlight();
      }
      this.lastSpaceTap = now;
    }

    if (e.code === 'KeyV' && !e.repeat) {
      this.toggleCameraMode();
    }

    if (e.code === 'KeyF' && !e.repeat && this.mode === 'creative') {
      this.toggleFlight();
    }

    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 9) {
        this.selectSlot(n - 1);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.isTouch || this.screen !== 'playing' || this.inventoryOpen || this.activeVillagerId !== null) return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();

    if (!this.pointerLocked) {
      this.requestPointerLock();
    }

    if (e.button === 0) {
      this.mouseLeft = true;
      this.tryAttackEnemy();
    } else if (e.button === 2) {
      if (!this.tryInteractOrUse()) {
        this.tryPlaceBlock();
      }
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseLeft = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.isTouch || this.screen !== 'playing' || this.inventoryOpen || this.activeVillagerId !== null) return;
    if (!this.pointerLocked) return;
    const sens = 0.0022 * this.settings.lookSensitivity;
    this.yaw -= e.movementX * sens;
    this.pitch = Math.max(-Math.PI / 2 + 0.06, Math.min(Math.PI / 2 - 0.06, this.pitch - e.movementY * sens));
    this.lookSwayX = Math.max(-0.08, Math.min(0.08, this.lookSwayX - e.movementX * 0.00055));
    this.lookSwayY = Math.max(-0.08, Math.min(0.08, this.lookSwayY + e.movementY * 0.00055));
  };

  private onWheel = (e: WheelEvent) => {
    if (this.screen !== 'playing' || this.inventoryOpen) return;
    const delta = e.deltaY > 0 ? 1 : -1;
    const next = (this.selectedSlot + delta + HOTBAR_SIZE) % HOTBAR_SIZE;
    this.selectSlot(next);
  };

  private onContextMenu = (e: MouseEvent) => {
    if (e.target === this.renderer.domElement) e.preventDefault();
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onWindowBlur = () => {
    this.clearInputs();
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  private onBeforeUnload = () => {
    if (this.screen === 'playing' || this.screen === 'paused') {
      this.saveNow().catch(() => {});
    }
  };

  private onResize = () => {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('blur', this.onWindowBlur);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.onResize);
      this.resizeObserver.observe(this.container);
    } else {
      window.addEventListener('resize', this.onResize);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.exitPointerLock();

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);

    this.clearAllChunks();
    this.clearEnemiesAndDrops();
    this.clearRemotePlayers();
    this.clearVillagesAndCrops();
    disposeHeldVisualContext(this.heldVisualCtx);
    disposeItemModelCache();
    this.atlas.dispose();
    for (const tex of this.crackTextures) tex.dispose();
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.dustPoints.geometry.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.opaqueMat.dispose();
    this.cutoutMat.dispose();
    this.waterMat.dispose();
    this.arrowGeo.dispose();
    this.arrowMat.dispose();
    this.dropGeo.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ===== Village, Villager AI, Iron Golem & Farming Implementation =====

  private clearVillagesAndCrops() {
    for (const v of this.villagers) this.scene.remove(v.rig.group);
    this.villagers = [];
    for (const g of this.golems) this.scene.remove(g.rig.group);
    this.golems = [];
    this.villages = [];
    this.crops.clear();
    this.checkedVillageRegions.clear();
    this.activeVillagerId = null;
  }

  private generateAndPopulateStarterVillage() {
    const res = generateStarterVillage(this.world);
    this.registerGeneratedVillage(res);
  }

  private registerGeneratedVillage(res: ReturnType<typeof generateStarterVillage>) {
    this.villages.push(res.info);
    for (const [k, cs] of res.initialCrops) {
      this.crops.set(k, cs);
    }
    for (const [k, slots] of res.chestLoot) {
      if (!this.chests.has(k)) this.chests.set(k, slots);
    }

    const v = res.info;
    // Rebuild chunks overlapping the village if already loaded
    const minCx = worldToChunk(v.centerX - v.radius - 2);
    const maxCx = worldToChunk(v.centerX + v.radius + 2);
    const minCz = worldToChunk(v.centerZ - v.radius - 2);
    const maxCz = worldToChunk(v.centerZ + v.radius + 2);
    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        if (this.chunkMeshes.has(chunkKey(cx, cz))) {
          this.rebuildChunk(cx, cz);
        }
      }
    }

    // Spawn villagers (all 9 professions on starter village!)
    const profList: VillagerProfession[] =
      v.id === 'village_starter'
        ? ALL_PROFESSIONS
        : ALL_PROFESSIONS.slice(0, 5);
    const homes = v.buildings.filter((b) => b.bedPos);
    for (let i = 0; i < profList.length; i++) {
      if (this.villagers.length >= MAX_VILLAGERS) break;
      const prof = profList[i];
      const homeBuilding = homes[i % Math.max(1, homes.length)];
      const homePos = homeBuilding?.bedPos ?? {
        x: v.centerX + 2,
        y: v.centerY + 1,
        z: v.centerZ + 2,
      };
      const workPos =
        prof === 'farmer' && v.farmPlots.length > 0
          ? { ...v.farmPlots[0] }
          : (v.buildings.find((b) => b.workstationPos)?.workstationPos ?? {
              x: v.bellPos.x,
              y: v.centerY + 1,
              z: v.bellPos.z,
            });
      const angle = (i / profList.length) * Math.PI * 2;
      const sx = v.centerX + Math.cos(angle) * 5.2;
      const sz = v.centerZ + Math.sin(angle) * 5.2;
      const sy = v.centerY + 1.05;
      this.spawnVillager(v.id, prof, sx, sy, sz, homePos, workPos, false);
    }

    // Spawn protective Iron Golems near village bell/center
    const golemTarget = v.id === 'village_starter' ? 2 : 1;
    for (let gi = 0; gi < golemTarget; gi++) {
      if (this.golems.length >= MAX_GOLEMS) break;
      this.spawnIronGolemAt(
        v.id,
        v.centerX + (gi === 0 ? 3.5 : -4.5),
        v.centerY + 1.05,
        v.centerZ + (gi === 0 ? 3.5 : -2.5),
      );
    }
  }

  private spawnVillager(
    villageId: string,
    profession: VillagerProfession,
    x: number,
    y: number,
    z: number,
    homePos: { x: number; y: number; z: number },
    workPos: { x: number; y: number; z: number },
    isBaby: boolean,
  ): ActiveVillager {
    const meta = VILLAGER_PROFESSIONS[profession];
    const id = this.nextVillagerId++;
    const name = meta.names[id % meta.names.length];
    const rig = createVillagerRig(profession, isBaby);
    rig.group.position.set(x, y, z);
    this.scene.add(rig.group);
    const v: ActiveVillager = {
      id,
      name,
      villageId,
      profession,
      rig,
      body: {
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        width: isBaby ? 0.42 : 0.56,
        height: isBaby ? 1.05 : 1.9,
        onGround: true,
        inWater: false,
      },
      yaw: Math.random() * Math.PI * 2,
      hp: 20,
      maxHp: 20,
      state: 'idle',
      stateTimer: 1 + Math.random() * 2,
      isBaby,
      babyAge: 0,
      homePos,
      workPos,
      foodCount: 3,
      breedCooldown: 12,
      walkPhase: 0,
      flashTimer: 0,
      farmCooldown: 2,
      aiThrottleAcc: 0,
      lastMoveX: 0,
      lastMoveZ: 0,
      trades: generateTradesForProfession(profession),
    };
    this.villagers.push(v);
    return v;
  }

  private spawnVillagerFromSave(vd: VillagerSaveData) {
    if (this.villagers.length >= MAX_VILLAGERS) return;
    if (vd.id >= this.nextVillagerId) this.nextVillagerId = vd.id + 1;
    const rig = createVillagerRig(vd.profession, vd.isBaby);
    rig.group.position.set(vd.x, vd.y, vd.z);
    this.scene.add(rig.group);
    this.villagers.push({
      id: vd.id,
      name: vd.name,
      villageId: vd.villageId,
      profession: vd.profession,
      rig,
      body: {
        x: vd.x,
        y: vd.y,
        z: vd.z,
        vx: 0,
        vy: 0,
        vz: 0,
        width: vd.isBaby ? 0.42 : 0.56,
        height: vd.isBaby ? 1.05 : 1.9,
        onGround: true,
        inWater: false,
      },
      yaw: 0,
      hp: vd.hp,
      maxHp: vd.maxHp,
      state: 'idle',
      stateTimer: 1.5,
      isBaby: vd.isBaby,
      babyAge: vd.babyAge,
      homePos: { ...vd.homePos },
      workPos: { ...vd.workPos },
      foodCount: vd.foodCount,
      breedCooldown: 25,
      walkPhase: 0,
      flashTimer: 0,
      farmCooldown: 2,
      aiThrottleAcc: 0,
      lastMoveX: 0,
      lastMoveZ: 0,
      trades: vd.trades.map((t) => ({ ...t })),
    });
  }

  private spawnIronGolemAt(
    villageId: string,
    x: number,
    y: number,
    z: number,
    customId?: number,
    customHp = 100,
  ) {
    if (this.golems.length >= MAX_GOLEMS) return;
    const id = customId ?? this.nextGolemId++;
    if (id >= this.nextGolemId) this.nextGolemId = id + 1;
    const rig = createIronGolemRig();
    rig.group.position.set(x, y, z);
    this.scene.add(rig.group);
    this.golems.push({
      id,
      villageId,
      rig,
      body: {
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        width: 1.0,
        height: 2.55,
        onGround: true,
        inWater: false,
      },
      yaw: 0,
      hp: customHp,
      maxHp: 100,
      attackCooldown: 0,
      swingTimer: 0,
      walkPhase: 0,
      patrolTimer: 0,
      patrolX: x,
      patrolZ: z,
      flashTimer: 0,
    });
  }

  private maybeDiscoverNearbyVillages() {
    if (this.villages.length >= 6) return;
    const rx = Math.round(this.playerBody.x / 96);
    const rz = Math.round(this.playerBody.z / 96);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const key = `${rx + dx},${rz + dz}`;
        if (this.checkedVillageRegions.has(key)) continue;
        this.checkedVillageRegions.add(key);
        const cand = findVillageCandidateInRegion(this.world, rx + dx, rz + dz);
        if (!cand) continue;
        if (Math.hypot(cand.x - this.playerBody.x, cand.z - this.playerBody.z) > 90) continue;
        const tooClose = this.villages.some((v) => Math.hypot(v.centerX - cand.x, v.centerZ - cand.z) < 60);
        if (tooClose) continue;
        const id = `village_${rx + dx}_${rz + dz}`;
        const res = generateVillageAt(this.world, id, cand.x, cand.z, cand.biome);
        this.registerGeneratedVillage(res);
        return; // Generate at most 1 village per check for smooth FPS
      }
    }
  }

  private findLookedAtVillager(maxDist = 4.6): ActiveVillager | null {
    const eyeY = this.playerBody.y + EYE_HEIGHT;
    this.getLookDirection(_vecForward);
    let best: ActiveVillager | null = null;
    let bestDist = maxDist;
    for (const v of this.villagers) {
      const cy = v.body.y + (v.isBaby ? 0.65 : 1.15);
      _vecA.set(v.body.x - this.playerBody.x, cy - eyeY, v.body.z - this.playerBody.z);
      const dist = _vecA.length();
      if (dist > bestDist || dist < 0.01) continue;
      _vecA.divideScalar(dist);
      if (_vecA.dot(_vecForward) > 0.78) {
        best = v;
        bestDist = dist;
      }
    }
    return best;
  }

  private tryInteractWithVillager(): boolean {
    const v = this.findLookedAtVillager(4.6);
    if (!v || v.isBaby) return false;
    this.activeVillagerId = v.id;
    this.exitPointerLock();
    this.clearInputs();
    this.sound.playClick();
    this.emitHud();
    return true;
  }

  private stepCrops(dt: number) {
    this.cropTickAcc += dt;
    if (this.cropTickAcc < 2.2) return;
    const elapsed = this.cropTickAcc;
    this.cropTickAcc = 0;

    const isDay = !isNightTime(this.survival.timeOfDay);
    const dirtyChunks = new Set<string>();
    for (const [k, state] of this.crops.entries()) {
      const parts = k.split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const z = Number(parts[2]);
      if (Math.hypot(x - this.playerBody.x, z - this.playerBody.z) > 68) continue;
      const b = this.world.getBlock(x, y, z);
      if (!isCropBlock(b)) {
        this.crops.delete(k);
        continue;
      }
      const irrigated = isFarmlandIrrigated(x, y - 1, z, (wx, wy, wz) => this.world.getBlock(wx, wy, wz));
      const { next, changed } = stepCropGrowth(state, elapsed, irrigated, isDay);
      this.crops.set(k, next);
      if (changed) {
        dirtyChunks.add(chunkKey(worldToChunk(x), worldToChunk(z)));
      }
    }
    for (const dk of dirtyChunks) {
      if (this.chunkMeshes.has(dk)) {
        const [cxStr, czStr] = dk.split(',');
        this.rebuildChunk(Number(cxStr), Number(czStr));
      }
    }
  }

  private stepVillagers(dt: number) {
    const phase = getDailyPhase(this.survival.timeOfDay);
    if (phase === 'morning' && this.lastDailyPhase !== 'morning') {
      for (const v of this.villagers) {
        v.trades = restockTrades(v.trades);
      }
    }
    this.lastDailyPhase = phase;

    for (let i = 0; i < this.villagers.length; i++) {
      const v = this.villagers[i];
      const distPlayer = Math.hypot(v.body.x - this.playerBody.x, v.body.z - this.playerBody.z);
      if (distPlayer > 76) continue;

      if (v.breedCooldown > 0) v.breedCooldown -= dt;
      if (v.farmCooldown > 0) v.farmCooldown -= dt;
      if (v.isBaby) {
        v.babyAge += dt;
        if (v.babyAge >= 180) {
          v.isBaby = false;
          v.rig.group.scale.setScalar(1);
          v.body.width = 0.56;
          v.body.height = 1.9;
        }
      }

      if (v.flashTimer > 0) {
        v.flashTimer -= dt;
        for (const m of v.rig.flashMaterials) {
          m.emissive.setHex(v.flashTimer > 0 ? 0xd93a3a : 0x000000);
          m.emissiveIntensity = v.flashTimer > 0 ? 0.55 : 0;
        }
      }

      // Distance throttling for far villagers (better mobile performance)
      const isFar = distPlayer > 26;
      if (isFar) {
        v.aiThrottleAcc += dt;
        if (v.aiThrottleAcc < 0.25) continue;
        v.aiThrottleAcc = 0;
      }

      const village = this.villages.find((vl) => vl.id === v.villageId);
      const bellPos = village?.bellPos ?? v.homePos;

      // Locate nearest hostile mob threatening the villager
      let nearestHostile: { x: number; z: number; dist: number } | null = null;
      for (const e of this.enemies) {
        if (e.koTimer > 0 || isAnimalKind(e.kind)) continue;
        const d = Math.hypot(e.body.x - v.body.x, e.body.z - v.body.z);
        if (!nearestHostile || d < nearestHostile.dist) {
          nearestHostile = { x: e.body.x, z: e.body.z, dist: d };
        }
      }

      // Farmer AI harvests mature crops & replants seeds on empty farmland
      let moveX = 0;
      let moveZ = 0;
      let handledByFarmer = false;
      if (
        v.profession === 'farmer' &&
        !v.isBaby &&
        (phase === 'morning' || phase === 'day') &&
        !nearestHostile &&
        v.id !== this.activeVillagerId &&
        village
      ) {
        const action = chooseFarmerAction(
          { x: v.body.x, z: v.body.z },
          village.farmPlots,
          (x, y, z) => this.world.getBlock(x, y, z),
          (x, y, z) => isMatureCrop(this.crops.get(editKey(x, y, z))?.stage ?? 0),
        );
        if (action) {
          handledByFarmer = true;
          v.state = 'working';
          const dx = action.x + 0.5 - v.body.x;
          const dz = action.z + 0.5 - v.body.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 1.35 && v.farmCooldown <= 0) {
            v.farmCooldown = 2.6;
            const ck = editKey(action.x, action.y, action.z);
            if (action.kind === 'harvest') {
              const cropType = this.world.getBlock(action.x, action.y, action.z);
              this.crops.set(ck, createCropState(cropType, 0, true));
              v.foodCount = Math.min(8, v.foodCount + 1);
              this.spawnParticles(action.x + 0.5, action.y + 0.5, action.z + 0.5, '#d4ab2e', 5);
              const dirtyKey = chunkKey(worldToChunk(action.x), worldToChunk(action.z));
              if (this.chunkMeshes.has(dirtyKey)) {
                this.rebuildChunk(worldToChunk(action.x), worldToChunk(action.z));
              }
            } else {
              this.crops.set(ck, createCropState(BlockType.WHEAT_CROP, 0, true));
              const dirty = this.world.setBlock(action.x, action.y, action.z, BlockType.WHEAT_CROP);
              for (const dk of dirty) {
                const [cxStr, czStr] = dk.split(',');
                this.rebuildChunk(Number(cxStr), Number(czStr));
              }
            }
          } else if (dist > 0.6) {
            moveX = (dx / dist) * 1.65;
            moveZ = (dz / dist) * 1.65;
          }
        }
      }

      if (!handledByFarmer) {
        const decision = decideVillagerAi({
          pos: { x: v.body.x, y: v.body.y, z: v.body.z },
          homePos: v.homePos,
          workPos: v.workPos,
          bellPos,
          dailyPhase: phase,
          isBaby: v.isBaby,
          nearestHostile,
          isTrading: v.id === this.activeVillagerId,
        });
        v.state = decision.state;
        const dx = decision.targetX - v.body.x;
        const dz = decision.targetZ - v.body.z;
        const dist = Math.hypot(dx, dz);
        if (decision.speed > 0 && dist > 1.2) {
          moveX = (dx / dist) * decision.speed;
          moveZ = (dz / dist) * decision.speed;
        }
      }

      // Simple obstacle steering around solid walls
      const moveSpeed = Math.hypot(moveX, moveZ);
      if (moveSpeed > 0.2) {
        const steer = chooseObstacleSteer(
          v.body.x,
          v.body.y,
          v.body.z,
          moveX,
          moveZ,
          (x, y, z) => this.world.getBlock(x, y, z),
        );
        moveX = steer.x * moveSpeed;
        moveZ = steer.z * moveSpeed;
      }

      v.body.vx = THREE.MathUtils.damp(v.body.vx, moveX, 6, dt);
      v.body.vz = THREE.MathUtils.damp(v.body.vz, moveZ, 6, dt);
      const px = v.body.x;
      const pz = v.body.z;
      stepBodyPhysics(v.body, dt, (x, y, z) => this.world.getBlock(x, y, z), false, 0);
      const moved = Math.hypot(v.body.x - px, v.body.z - pz);

      if (Math.hypot(moveX, moveZ) > 0.3 && moved < 0.015 && v.body.onGround) {
        v.body.vy = 7.2;
      }

      if (v.id === this.activeVillagerId) {
        v.yaw = Math.atan2(this.playerBody.x - v.body.x, this.playerBody.z - v.body.z);
      } else if (Math.hypot(moveX, moveZ) > 0.15) {
        v.yaw = Math.atan2(moveX, moveZ);
      }

      v.rig.group.position.set(v.body.x, v.body.y, v.body.z);
      v.rig.group.rotation.y = v.yaw;
      if (moved > 0.002) v.walkPhase += moved * 5.0;
      const swing = moved > 0.002 ? Math.sin(v.walkPhase) * 0.45 : 0;
      v.rig.leftLeg.rotation.x = THREE.MathUtils.damp(v.rig.leftLeg.rotation.x, swing, 12, dt);
      v.rig.rightLeg.rotation.x = THREE.MathUtils.damp(v.rig.rightLeg.rotation.x, -swing, 12, dt);
      v.rig.head.rotation.x = v.state === 'sleeping' ? 0.45 : Math.sin(v.walkPhase * 0.5) * 0.05;

      // Occasional food-based villager breeding
      if (!v.isBaby && v.breedCooldown <= 0 && v.foodCount >= 3 && this.villagers.length < MAX_VILLAGERS) {
        for (let j = i + 1; j < this.villagers.length; j++) {
          const other = this.villagers[j];
          if (
            other.breedCooldown <= 0 &&
            canVillagersBreed(
              { isBaby: v.isBaby, foodCount: v.foodCount, state: v.state, x: v.body.x, z: v.body.z },
              {
                isBaby: other.isBaby,
                foodCount: other.foodCount,
                state: other.state,
                x: other.body.x,
                z: other.body.z,
              },
              this.villagers.length,
            )
          ) {
            v.foodCount -= 3;
            other.foodCount -= 3;
            v.breedCooldown = 90;
            other.breedCooldown = 90;
            const prof = ALL_PROFESSIONS[Math.floor(Math.random() * ALL_PROFESSIONS.length)];
            this.spawnVillager(
              v.villageId,
              prof,
              (v.body.x + other.body.x) * 0.5,
              v.body.y + 0.1,
              (v.body.z + other.body.z) * 0.5,
              v.homePos,
              v.workPos,
              true,
            );
            this.spawnParticles(v.body.x, v.body.y + 1.5, v.body.z, '#fb7185', 10);
            break;
          }
        }
      }
    }
  }

  private stepIronGolems(dt: number) {
    for (const g of this.golems) {
      if (g.attackCooldown > 0) g.attackCooldown -= dt;
      if (g.swingTimer > 0) g.swingTimer -= dt;
      const village = this.villages.find((v) => v.id === g.villageId);
      const center = village ? { x: village.centerX, z: village.centerZ } : { x: g.patrolX, z: g.patrolZ };

      let nearestHostile: { id: number; x: number; z: number; dist: number; ref: ActiveMob } | null = null;
      for (const e of this.enemies) {
        if (e.koTimer > 0 || isAnimalKind(e.kind)) continue;
        const d = Math.hypot(e.body.x - g.body.x, e.body.z - g.body.z);
        if (!nearestHostile || d < nearestHostile.dist) {
          nearestHostile = { id: e.id, x: e.body.x, z: e.body.z, dist: d, ref: e };
        }
      }

      const decision = decideIronGolemAi({
        pos: { x: g.body.x, z: g.body.z },
        homeCenter: center,
        nearestHostile: nearestHostile
          ? { id: nearestHostile.id, x: nearestHostile.x, z: nearestHostile.z, dist: nearestHostile.dist }
          : null,
      });

      let moveX = 0;
      let moveZ = 0;
      if (decision.mode === 'attack' && nearestHostile && g.attackCooldown <= 0) {
        g.attackCooldown = 1.1;
        g.swingTimer = 0.35;
        const mob = nearestHostile.ref;
        mob.hp -= 14;
        mob.flashTimer = 0.16;
        const kx = mob.body.x - g.body.x;
        const kz = mob.body.z - g.body.z;
        const kl = Math.hypot(kx, kz) || 1;
        mob.body.vx = (kx / kl) * 7.5;
        mob.body.vz = (kz / kl) * 7.5;
        mob.body.vy = 6.2;
        this.spawnParticles(mob.body.x, mob.body.y + 1.0, mob.body.z, '#e2e8f0', 8);
        if (mob.hp <= 0) {
          this.handleEnemyDefeated(mob);
        }
      } else if (decision.mode === 'chase' && nearestHostile) {
        const dx = decision.targetX - g.body.x;
        const dz = decision.targetZ - g.body.z;
        const dl = Math.hypot(dx, dz) || 1;
        moveX = (dx / dl) * decision.speed;
        moveZ = (dz / dl) * decision.speed;
      } else {
        g.patrolTimer -= dt;
        if (g.patrolTimer <= 0) {
          g.patrolTimer = 4 + Math.random() * 5;
          const a = Math.random() * Math.PI * 2;
          const r = 3 + Math.random() * 9;
          g.patrolX = center.x + Math.cos(a) * r;
          g.patrolZ = center.z + Math.sin(a) * r;
        }
        const dx = g.patrolX - g.body.x;
        const dz = g.patrolZ - g.body.z;
        const dl = Math.hypot(dx, dz);
        if (dl > 1.2) {
          moveX = (dx / dl) * decision.speed;
          moveZ = (dz / dl) * decision.speed;
        }
      }

      g.body.vx = THREE.MathUtils.damp(g.body.vx, moveX, 5, dt);
      g.body.vz = THREE.MathUtils.damp(g.body.vz, moveZ, 5, dt);
      const px = g.body.x;
      const pz = g.body.z;
      stepBodyPhysics(g.body, dt, (x, y, z) => this.world.getBlock(x, y, z), false, 0);
      const moved = Math.hypot(g.body.x - px, g.body.z - pz);
      if (Math.hypot(moveX, moveZ) > 0.3 && moved < 0.015 && g.body.onGround) {
        g.body.vy = 7.4;
      }
      if (Math.hypot(moveX, moveZ) > 0.15) g.yaw = Math.atan2(moveX, moveZ);

      g.rig.group.position.set(g.body.x, g.body.y, g.body.z);
      g.rig.group.rotation.y = g.yaw;
      if (moved > 0.002) g.walkPhase += moved * 3.6;
      const legSwing = moved > 0.002 ? Math.sin(g.walkPhase) * 0.42 : 0;
      g.rig.leftLeg.rotation.x = THREE.MathUtils.damp(g.rig.leftLeg.rotation.x, legSwing, 10, dt);
      g.rig.rightLeg.rotation.x = THREE.MathUtils.damp(g.rig.rightLeg.rotation.x, -legSwing, 10, dt);
      const attackSwing = g.swingTimer > 0 ? -1.8 * Math.sin((g.swingTimer / 0.35) * Math.PI) : 0;
      g.rig.leftArm.rotation.x = attackSwing !== 0 ? attackSwing : -legSwing * 0.85;
      g.rig.rightArm.rotation.x = attackSwing !== 0 ? attackSwing : legSwing * 0.85;
    }
  }

  // ===== Real Online Multiplayer Engine Integration =====

  public startMultiplayerSession(params: {
    seed: number;
    mode: GameMode;
    isHost: boolean;
    youId: string;
    spawnIndex?: number;
    timeOfDay: number;
    dayCount: number;
    weather: WeatherType;
    players: RemotePlayerState[];
    edits: [string, number][];
    doors: [string, boolean][];
    chests: [string, (InventorySlot | null)[]][];
    drops: NetDropItem[];
  }) {
    this.sound.unlock();
    this.sound.playClick();
    this.isMultiplayer = true;
    this.isMpHost = params.isHost;
    this.mode = params.mode;
    this.isFlying = false;
    this.clearRemotePlayers();
    this.clearEnemiesAndDrops();
    this.clearAllChunks();
    this.furnaces.clear();
    this.chests.clear();
    this.openDoors.clear();
    this.activeStation = null;
    this.clearVillagesAndCrops();

    // Deterministic world from shared room seed + server edits snapshot
    this.world = new WorldData(params.seed, params.edits);
    for (const [k, open] of params.doors) {
      if (open) this.openDoors.add(k);
    }
    for (const [k, slots] of params.chests) {
      this.chests.set(k, slots.map((s) => (s ? { ...s } : null)));
    }
    this.inventory = createInitialInventory(params.mode);
    this.selectedSlot = 0;
    this.survival = {
      health: MAX_HEALTH,
      hunger: MAX_HUNGER,
      timeOfDay: params.timeOfDay,
      dayCount: params.dayCount,
      hungerTickAcc: 0,
      regenTickAcc: 0,
    };
    this.lastDailyPhase = getDailyPhase(this.survival.timeOfDay);
    this.weather = params.weather;
    this.sound.setRaining(this.weather === 'rain');
    this.stats = {
      blocksMined: 0,
      blocksPlaced: 0,
      enemiesDefeated: 0,
      survivalSeconds: 0,
      distanceTraveled: 0,
    };
    this.lastSentMoveSig = '';
    this.netMoveAcc = 0;
    this.netTimeAcc = 0;

    const selfIdx =
      typeof params.spawnIndex === 'number' && params.spawnIndex >= 0
        ? params.spawnIndex
        : Math.max(0, params.players.findIndex((p) => p.id === params.youId));
    this.resetPlayerToSpawn(selfIdx);
    const startCount = (this.settings.renderDistance * 2 + 1) ** 2;
    this.updateChunksAround(this.playerBody.x, this.playerBody.z, startCount);

    for (const p of params.players) {
      if (p.id !== params.youId && p.connected) {
        this.upsertRemotePlayer(p);
      }
    }
    for (const d of params.drops) {
      this.spawnRemoteDrop(d);
    }

    const heldSlot = this.inventory[this.selectedSlot];
    this.callbacks.onNetPlayerMove?.({
      x: Number(this.playerBody.x.toFixed(3)),
      y: Number(this.playerBody.y.toFixed(3)),
      z: Number(this.playerBody.z.toFixed(3)),
      yaw: Number(this.yaw.toFixed(3)),
      pitch: Number(this.pitch.toFixed(3)),
      walking: false,
      jumping: false,
      sprinting: false,
      heldItemId: heldSlot ? heldSlot.blockId : 0,
    });

    this.updateHeldBlockVisual();
    this.setScreen('playing');
    this.inventoryOpen = false;
    this.activeVillagerId = null;
    this.clearInputs();
    this.emitHud();
  }

  public setMpHost(isHost: boolean) {
    this.isMpHost = isHost;
  }

  public leaveMultiplayerSession() {
    this.isMultiplayer = false;
    this.isMpHost = false;
    this.clearRemotePlayers();
    this.returnToTitle();
  }

  private clearRemotePlayers() {
    for (const rp of this.remotePlayers.values()) {
      this.scene.remove(rp.rig.group);
      rp.rig.dispose();
    }
    this.remotePlayers.clear();
  }

  public upsertRemotePlayer(p: RemotePlayerState) {
    const existing = this.remotePlayers.get(p.id);
    if (existing) {
      existing.name = p.name;
      existing.targetX = p.x;
      existing.targetY = p.y;
      existing.targetZ = p.z;
      existing.targetYaw = p.yaw;
      existing.targetPitch = p.pitch;
      existing.walking = p.walking;
      existing.jumping = p.jumping;
      existing.sprinting = p.sprinting;
      existing.heldItemId = p.heldItemId;
      existing.rig.group.visible = p.connected;
      return;
    }
    const rig = createRemotePlayerRig(p.name, p.skinColor);
    rig.group.position.set(p.x, p.y, p.z);
    rig.group.rotation.y = p.yaw + Math.PI;
    rig.group.visible = p.connected;
    if (p.heldItemId > 0) {
      const m = buildHeldItemMesh(p.heldItemId, this.heldVisualCtx, 'third');
      if (m) rig.heldItemSlot.add(m);
    }
    this.scene.add(rig.group);
    this.remotePlayers.set(p.id, {
      id: p.id,
      name: p.name,
      skinColor: p.skinColor,
      rig,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      pitch: p.pitch,
      targetX: p.x,
      targetY: p.y,
      targetZ: p.z,
      targetYaw: p.yaw,
      targetPitch: p.pitch,
      walking: p.walking,
      jumping: p.jumping,
      sprinting: p.sprinting,
      heldItemId: p.heldItemId,
      swingTimer: 0,
      walkPhase: 0,
      lastSwingSeq: p.swingSeq,
    });
  }

  public removeRemotePlayer(playerId: string) {
    const rp = this.remotePlayers.get(playerId);
    if (!rp) return;
    this.scene.remove(rp.rig.group);
    rp.rig.dispose();
    this.remotePlayers.delete(playerId);
  }

  public updateRemotePlayerMove(state: {
    playerId: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    walking: boolean;
    jumping: boolean;
    sprinting: boolean;
    heldItemId: number;
  }) {
    const rp = this.remotePlayers.get(state.playerId);
    if (!rp) return;
    rp.rig.group.visible = true;
    rp.targetX = state.x;
    rp.targetY = state.y;
    rp.targetZ = state.z;
    rp.targetYaw = state.yaw;
    rp.targetPitch = state.pitch;
    rp.walking = state.walking;
    rp.jumping = state.jumping;
    rp.sprinting = state.sprinting;
    const prevHeld = rp.heldItemId;
    rp.heldItemId = state.heldItemId;
    if (prevHeld !== state.heldItemId) {
      clearHeldSlotGroup(rp.rig.heldItemSlot);
      rp.rig.heldMesh.visible = false;
      if (state.heldItemId > 0) {
        const m = buildHeldItemMesh(state.heldItemId, this.heldVisualCtx, 'third');
        if (m) rp.rig.heldItemSlot.add(m);
      }
    }
  }

  public triggerRemotePlayerSwing(playerId: string, swingSeq: number) {
    const rp = this.remotePlayers.get(playerId);
    if (!rp || swingSeq === rp.lastSwingSeq) return;
    rp.lastSwingSeq = swingSeq;
    rp.swingTimer = 0.25;
  }

  public applyRemoteBlockChange(x: number, y: number, z: number, blockId: BlockType) {
    const dirty = this.world.setBlock(x, y, z, blockId);
    const key = editKey(x, y, z);
    if (blockId === BlockType.AIR) {
      this.openDoors.delete(key);
      this.chests.delete(key);
    }
    for (const dk of dirty) {
      if (this.chunkMeshes.has(dk)) {
        const [cxStr, czStr] = dk.split(',');
        this.rebuildChunk(Number(cxStr), Number(czStr));
      }
    }
  }

  public applyRemoteDoorChange(x: number, y: number, z: number, open: boolean) {
    const key = editKey(x, y, z);
    if (open) this.openDoors.add(key);
    else this.openDoors.delete(key);
    const ck = chunkKey(worldToChunk(x), worldToChunk(z));
    if (this.chunkMeshes.has(ck)) {
      this.rebuildChunk(worldToChunk(x), worldToChunk(z));
    }
  }

  public applyRemoteChestChange(x: number, y: number, z: number, slots: (InventorySlot | null)[]) {
    const key = editKey(x, y, z);
    this.chests.set(key, slots.map((s) => (s ? { ...s } : null)));
    if (
      this.activeStation &&
      this.activeStation.kind === 'chest' &&
      this.activeStation.x === x &&
      this.activeStation.y === y &&
      this.activeStation.z === z
    ) {
      this.emitHud();
    }
  }

  public applyRemoteWorldTime(timeOfDay: number, dayCount: number, weather: WeatherType) {
    if (this.isMpHost) return;
    this.survival.timeOfDay = timeOfDay;
    this.survival.dayCount = dayCount;
    if (this.weather !== weather) {
      this.weather = weather;
      this.sound.setRaining(weather === 'rain');
    }
  }

  public spawnRemoteDrop(drop: NetDropItem) {
    if (this.drops.some((d) => d.dropId === drop.dropId)) return;
    this.spawnDropItem(drop.x, drop.y, drop.z, drop.itemId, drop.count, drop.durability, drop.dropId, drop.vy);
  }

  public removeRemoteDrop(dropId: string) {
    const idx = this.drops.findIndex((d) => d.dropId === dropId);
    if (idx < 0) return;
    const d = this.drops[idx];
    this.scene.remove(d.mesh);
    (d.mesh.material as THREE.Material).dispose();
    this.drops.splice(idx, 1);
  }

  public confirmLocalPickup(drop: NetDropItem) {
    this.removeRemoteDrop(drop.dropId);
    const res = addItemToInventory(this.inventory, drop.itemId, drop.count, drop.durability);
    this.inventory = res.slots;
    if (res.remaining > 0) {
      this.spawnDropItem(
        this.playerBody.x,
        this.playerBody.y + 0.5,
        this.playerBody.z,
        drop.itemId,
        res.remaining,
        drop.durability,
      );
    }
    this.sound.playPickup();
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public clearDropPickupPending(dropId: string) {
    const d = this.drops.find((x) => x.dropId === dropId);
    if (d) {
      d.pickupPending = false;
      d.pickupRetryAt = d.age + 1.0;
    }
  }

  private stepRemotePlayers(dt: number) {
    for (const rp of this.remotePlayers.values()) {
      if (!rp.rig.group.visible) continue;
      // Snap on huge teleport, otherwise smooth damping
      const dist = Math.hypot(rp.targetX - rp.x, rp.targetY - rp.y, rp.targetZ - rp.z);
      if (dist > 12) {
        rp.x = rp.targetX;
        rp.y = rp.targetY;
        rp.z = rp.targetZ;
      } else {
        rp.x = THREE.MathUtils.damp(rp.x, rp.targetX, 11, dt);
        rp.y = THREE.MathUtils.damp(rp.y, rp.targetY, 12, dt);
        rp.z = THREE.MathUtils.damp(rp.z, rp.targetZ, 11, dt);
      }
      rp.yaw = lerpAngle(rp.yaw, rp.targetYaw, Math.min(1, dt * 12));
      rp.pitch = THREE.MathUtils.damp(rp.pitch, rp.targetPitch, 12, dt);

      rp.rig.group.position.set(rp.x, rp.y, rp.z);
      rp.rig.group.rotation.y = rp.yaw + Math.PI;
      rp.rig.head.rotation.x = -rp.pitch * 0.72;

      if (rp.walking) {
        rp.walkPhase += dt * (rp.sprinting ? 12 : 8);
      } else {
        rp.walkPhase = THREE.MathUtils.damp(rp.walkPhase, 0, 8, dt);
      }
      const limb = rp.walking ? Math.sin(rp.walkPhase) * (rp.sprinting ? 0.72 : 0.52) : 0;
      rp.rig.leftLeg.rotation.x = rp.jumping ? 0.35 : limb;
      rp.rig.rightLeg.rotation.x = rp.jumping ? -0.35 : -limb;
      rp.rig.leftArm.rotation.x = -limb * 0.8;

      if (rp.swingTimer > 0) {
        rp.swingTimer = Math.max(0, rp.swingTimer - dt);
        rp.rig.rightArm.rotation.x = -1.6 * Math.sin((rp.swingTimer / 0.25) * Math.PI);
      } else {
        rp.rig.rightArm.rotation.x = limb * 0.8;
      }
    }
  }
}

export { getSunElevation };

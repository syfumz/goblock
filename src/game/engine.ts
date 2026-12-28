import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getBlockDef, HOTBAR_SIZE, isPlaceableBlock } from './blocks';
import { buildChunkMesh } from './chunkMesher';
import { SoundEngine } from './audio';
import { createEnemyRig, createPlayerRig, EnemyRig, PlayerRig } from './entities';
import {
  addItemToInventory,
  consumeFromSlot,
  createInitialInventory,
  setCreativeHotbarItem,
  swapOrMergeSlots,
} from './inventory';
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
  classifyTouchEnd,
  classifyTouchMove,
  getParticleBurstCount,
  getShadowMapSize,
  getSkyColorsForTime,
  TOUCH_DRAG_THRESHOLD_PX,
  TOUCH_HOLD_BREAK_MS,
} from './graphicsConfig';
import {
  AppScreen,
  BlockType,
  CameraMode,
  EnemyKind,
  GameMode,
  GameSettings,
  HudSnapshot,
  InventorySlot,
  RunStats,
  SaveData,
  TargetBlockInfo,
  WeatherType,
} from './types';
import { CHUNK_SIZE, chunkKey, WORLD_HEIGHT, WorldData, worldToChunk } from './worldData';

interface ChunkMeshes {
  opaque?: THREE.Mesh;
  cutout?: THREE.Mesh;
  water?: THREE.Mesh;
}

interface ActiveEnemy {
  id: number;
  kind: EnemyKind;
  rig: EnemyRig;
  body: PhysicsBody;
  yaw: number;
  hp: number;
  maxHp: number;
  flashTimer: number;
  attackCooldown: number;
  windupTimer: number;
  walkPhase: number;
  koTimer: number; // > 0 when dying topple animation plays
  strafeDir: number;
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
}

interface DropItem {
  mesh: THREE.Mesh;
  blockId: BlockType;
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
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
  onIconsReady: (icons: Record<number, string>) => void;
  onSaveComplete: (savedAt: number) => void;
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
  private moonMesh: THREE.Mesh;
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

  private playerRig: PlayerRig;
  private viewModelGroup: THREE.Group;
  private viewBlockMesh: THREE.Mesh;
  private highlightBox: THREE.LineSegments;
  private crackOverlay: THREE.Mesh;

  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;

  private enemies: ActiveEnemy[] = [];
  private nextEnemyId = 1;
  private enemySpawnTimer = 4;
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

    // Textures & shared chunk materials
    this.atlas = createVoxelTextureAtlas(this.renderer.capabilities.getMaxAnisotropy());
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

    // Celestial sun & moon + stars
    this.sunMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe99a, fog: false }),
    );
    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xdce7ff, fog: false }),
    );
    this.scene.add(this.sunMesh, this.moonMesh);

    const starCount = 260;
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
      new THREE.PointsMaterial({ color: 0xeaf2ff, size: 1.2, sizeAttenuation: true, transparent: true, opacity: 0, fog: false }),
    );
    this.scene.add(this.starPoints);

    // Blocky drifting clouds
    this.cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      fog: true,
    });
    for (let i = 0; i < 18; i++) {
      const w = 6 + (i % 4) * 3;
      const d = 4 + (i % 3) * 2.5;
      const cloud = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), cloudMat);
      cloud.position.set(
        ((i * 23) % 120) - 60,
        WORLD_HEIGHT + 5 + (i % 3) * 2,
        ((i * 37) % 120) - 60,
      );
      this.cloudGroup.add(cloud);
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

    // First-person held block viewmodel attached to camera (hidden on title screen)
    this.viewModelGroup = new THREE.Group();
    this.viewModelGroup.position.set(0.52, -0.44, -0.72);
    this.viewModelGroup.visible = false;
    this.viewBlockMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.32),
      new THREE.MeshStandardMaterial({ color: 0xb58d53, roughness: 0.78 }),
    );
    this.viewBlockMesh.rotation.set(0.22, 0.62, 0.08);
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

  private resetPlayerToSpawn() {
    const sx = 2.5;
    const sz = 2.5;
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
    this.yaw = -0.32; // face slightly right toward the starter cabin & oak trees vista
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
    });
    const next: ChunkMeshes = {};
    const shadowsEnabled = !this.isSoftwareGl && getShadowMapSize(this.settings.shadowQuality) > 0;

    if (geos.opaque) {
      const m = new THREE.Mesh(geos.opaque, this.opaqueMat);
      m.receiveShadow = true;
      m.castShadow = shadowsEnabled;
      this.chunkGroup.add(m);
      next.opaque = m;
    }
    if (geos.cutout) {
      const m = new THREE.Mesh(geos.cutout, this.cutoutMat);
      m.receiveShadow = true;
      m.castShadow = shadowsEnabled;
      this.chunkGroup.add(m);
      next.cutout = m;
    }
    if (geos.water) {
      const m = new THREE.Mesh(geos.water, this.waterMat);
      m.renderOrder = 2;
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
    this.clearEnemiesAndDrops();
    this.clearAllChunks();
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
    this.stats = {
      blocksMined: 0,
      blocksPlaced: 0,
      enemiesDefeated: 0,
      survivalSeconds: 0,
      distanceTraveled: 0,
    };
    this.weather = 'clear';
    this.sound.setRaining(false);
    this.resetPlayerToSpawn();
    const startCount = (this.settings.renderDistance * 2 + 1) ** 2;
    this.updateChunksAround(this.playerBody.x, this.playerBody.z, startCount);
    this.updateHeldBlockVisual();
    this.setScreen('playing');
    this.inventoryOpen = false;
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

    this.clearEnemiesAndDrops();
    this.clearAllChunks();
    this.world = new WorldData(save.seed, save.edits);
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
    this.setScreen('playing');
    this.clearInputs();
    this.emitHud();
  }

  public pauseGame() {
    if (this.screen !== 'playing') return;
    this.exitPointerLock();
    this.clearInputs();
    this.inventoryOpen = false;
    this.sound.setRaining(false);
    this.setScreen('paused');
    this.emitHud();
  }

  public returnToTitle() {
    this.exitPointerLock();
    this.clearInputs();
    this.inventoryOpen = false;
    this.sound.setRaining(false);
    this.setScreen('title');
    this.emitHud();
  }

  public setInventoryOpen(open: boolean) {
    this.inventoryOpen = open;
    if (open) {
      this.exitPointerLock();
      this.clearInputs();
    }
    this.emitHud();
  }

  public selectSlot(index: number) {
    if (index < 0 || index >= HOTBAR_SIZE) return;
    this.selectedSlot = index;
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public swapInventorySlots(from: number, to: number) {
    this.inventory = swapOrMergeSlots(this.inventory, from, to);
    this.updateHeldBlockVisual();
    this.emitHud();
  }

  public pickCreativeBlock(blockId: BlockType) {
    if (this.mode !== 'creative') return;
    this.inventory = setCreativeHotbarItem(this.inventory, this.selectedSlot, blockId);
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
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio || 1, next.graphicsQuality === 'low' ? 1 : this.isTouch ? 1.5 : 2),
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
        // Use tapped voxel face first, otherwise fallback to center crosshair target
        if (this.touchHoldHit) {
          this.tryPlaceBlockAt(
            this.touchHoldHit.x,
            this.touchHoldHit.y,
            this.touchHoldHit.z,
            this.touchHoldHit.nx,
            this.touchHoldHit.ny,
            this.touchHoldHit.nz,
          );
        } else {
          this.tryPlaceBlock();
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
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const d of this.drops) this.scene.remove(d.mesh);
    this.drops = [];
  }

  private updateHeldBlockVisual() {
    const slot = this.inventory[this.selectedSlot];
    const hasBlock = !!slot && isPlaceableBlock(slot.blockId);
    if (hasBlock) {
      const def = getBlockDef(slot!.blockId);
      const tileIdx = def.textures.side;
      const tx = tileIdx % 8;
      const ty = Math.floor(tileIdx / 8);
      const step = 1 / 8;
      const inset = 0.004;
      const u0 = tx * step + inset;
      const u1 = (tx + 1) * step - inset;
      const v1 = 1 - ty * step - inset;
      const v0 = 1 - (ty + 1) * step + inset;

      const geo = this.viewBlockMesh.geometry as THREE.BoxGeometry;
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let f = 0; f < 6; f++) {
        const base = f * 4;
        uv.setXY(base + 0, u0, v1);
        uv.setXY(base + 1, u1, v1);
        uv.setXY(base + 2, u0, v0);
        uv.setXY(base + 3, u1, v0);
      }
      uv.needsUpdate = true;

      const mat = this.viewBlockMesh.material as THREE.MeshStandardMaterial;
      mat.map = this.atlas.texture;
      mat.color.setHex(0xffffff);
      mat.roughness = 0.82;
      mat.needsUpdate = true;

      (this.playerRig.heldBlock.material as THREE.MeshStandardMaterial).color.set(def.mapColor);
      this.viewBlockMesh.visible = true;
      this.playerRig.heldBlock.visible = true;
    } else {
      this.viewBlockMesh.visible = false;
      this.playerRig.heldBlock.visible = false;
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

  private tryAttackEnemy(): boolean {
    if (this.attackCooldown > 0) return false;
    this.swingTimer = 0.26;
    const eyeY = this.playerBody.y + EYE_HEIGHT;
    this.getLookDirection(_vecForward);

    let best: ActiveEnemy | null = null;
    let bestDist = 4.2;

    for (const e of this.enemies) {
      if (e.koTimer > 0) continue;
      _vecA.set(e.body.x - this.playerBody.x, e.body.y + 1.0 - eyeY, e.body.z - this.playerBody.z);
      const dist = _vecA.length();
      if (dist > bestDist || dist < 0.01) continue;
      _vecA.divideScalar(dist);
      const dot = _vecA.dot(_vecForward);
      if (dot > 0.76) {
        best = e;
        bestDist = dist;
      }
    }

    if (!best) return false;

    this.attackCooldown = 0.28;
    const dmg = this.mode === 'creative' ? 100 : 6;
    best.hp -= dmg;
    best.flashTimer = 0.14;
    this.hitstopTimer = 0.04;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.28);

    // Knockback away from player
    const kx = best.body.x - this.playerBody.x;
    const kz = best.body.z - this.playerBody.z;
    const kl = Math.max(0.01, Math.hypot(kx, kz));
    best.body.vx = (kx / kl) * 6.5;
    best.body.vz = (kz / kl) * 6.5;
    best.body.vy = 4.2;

    this.spawnParticles(best.body.x, best.body.y + 1.1, best.body.z, '#e85d5d', 9);
    if (best.hp <= 0) {
      best.koTimer = 0.45;
      this.stats.enemiesDefeated += 1;
      this.sound.playEnemyKo();
      // Small survival reward: restore 1 hunger on defeating night enemy
      if (this.mode === 'survival') {
        this.survival.hunger = Math.min(MAX_HUNGER, this.survival.hunger + 2);
      }
    } else {
      this.sound.playEnemyHit();
    }
    this.emitHud();
    return true;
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
    const dirty = this.world.setBlock(px, py, pz, consumed);
    for (const key of dirty) {
      const [cxStr, czStr] = key.split(',');
      this.rebuildChunk(Number(cxStr), Number(czStr));
    }

    const def = getBlockDef(consumed);
    this.sound.playBlockPlace(def.sound);
    this.swingTimer = 0.2;
    this.stats.blocksPlaced += 1;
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

    const dirty = this.world.setBlock(x, y, z, BlockType.AIR);
    for (const key of dirty) {
      const [cxStr, czStr] = key.split(',');
      this.rebuildChunk(Number(cxStr), Number(czStr));
    }

    this.sound.playBlockBreak(def.sound);
    this.spawnParticles(x + 0.5, y + 0.5, z + 0.5, def.mapColor, 14);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.14);
    this.stats.blocksMined += 1;

    if (this.mode === 'survival' && def.drop !== BlockType.AIR) {
      // Spawn visible bouncing drop cube that auto-collects shortly after
      const mat = new THREE.MeshStandardMaterial({ color: getBlockDef(def.drop).mapColor, roughness: 0.78 });
      const mesh = new THREE.Mesh(this.dropGeo, mat);
      mesh.position.set(x + 0.5, y + 0.45, z + 0.5);
      this.scene.add(mesh);
      this.drops.push({
        mesh,
        blockId: def.drop,
        x: x + 0.5,
        y: y + 0.45,
        z: z + 0.5,
        vy: 3.2,
        age: 0,
      });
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
    if (this.screen !== 'playing' || this.inventoryOpen) {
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
    this.moonMesh.position.set(this.playerBody.x - sunX, this.playerBody.y - sunY, this.playerBody.z - sunZ);

    const sky = getSkyColorsForTime(t, this.weather === 'rain');
    _colorTop.setHex(sky.topHex);
    _colorHorizon.setHex(sky.horizonHex);
    _color.setHex(sky.fogHex);

    this.skyMat.uniforms.uTopColor.value.copy(_colorTop);
    this.skyMat.uniforms.uHorizonColor.value.copy(_colorHorizon);
    this.skyDome.position.copy(this.camera.position);

    this.scene.background = _color;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(_color);
    }

    const rainDim = this.weather === 'rain' ? 0.62 : 1.0;
    this.sunLight.intensity = (0.35 + sky.sunFactor * 1.48) * rainDim;
    this.sunLight.color.setHex(
      sky.sunFactor > 0.3 ? (sky.sunsetFactor > 0.32 ? 0xffc694 : 0xfff5d8) : 0x7ea6e8,
    );
    this.hemiLight.intensity = (0.3 + sky.sunFactor * 0.62) * rainDim;
    this.hemiLight.color.setHex(sky.sunFactor > 0.3 ? 0xb8dcff : 0x3b4d73);

    const starMat = this.starPoints.material as THREE.PointsMaterial;
    starMat.opacity = sky.nightFactor * (this.weather === 'rain' ? 0.15 : 0.92);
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

  private spawnNightEnemies() {
    if (this.mode !== 'survival' || !isNightTime(this.survival.timeOfDay)) return;
    if (this.enemies.length >= 6) return;

    const angle = Math.random() * Math.PI * 2;
    const dist = 14 + Math.random() * 10;
    const ex = Math.floor(this.playerBody.x + Math.cos(angle) * dist) + 0.5;
    const ez = Math.floor(this.playerBody.z + Math.sin(angle) * dist) + 0.5;
    const ey = this.world.getSurfaceY(ex, ez);
    if (ey <= 16) return; // don't spawn in ocean

    const kinds: EnemyKind[] = ['zombie', 'skeleton', 'charger'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const rig = createEnemyRig(kind);
    rig.group.position.set(ex, ey, ez);
    this.scene.add(rig.group);

    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      rig,
      body: {
        x: ex,
        y: ey,
        z: ez,
        vx: 0,
        vy: 0,
        vz: 0,
        width: 0.62,
        height: 1.78,
        onGround: true,
        inWater: false,
      },
      yaw: 0,
      hp: kind === 'zombie' ? 18 : kind === 'skeleton' ? 14 : 16,
      maxHp: 18,
      flashTimer: 0,
      attackCooldown: 1.2,
      windupTimer: 0,
      walkPhase: Math.random() * 6,
      koTimer: 0,
      strafeDir: Math.random() > 0.5 ? 1 : -1,
    });
  }

  private stepEnemies(dt: number) {
    const isDay = !isNightTime(this.survival.timeOfDay);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      if (e.koTimer > 0) {
        e.koTimer -= dt;
        e.rig.group.rotation.z = Math.min(Math.PI / 2, e.rig.group.rotation.z + dt * 4.5);
        e.rig.group.scale.setScalar(Math.max(0.05, e.koTimer / 0.45));
        if (e.koTimer <= 0) {
          this.scene.remove(e.rig.group);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Despawn enemies far away or slowly fade during bright daytime
      const dx = this.playerBody.x - e.body.x;
      const dz = this.playerBody.z - e.body.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 48 || (isDay && Math.random() < dt * 0.08)) {
        this.scene.remove(e.rig.group);
        this.enemies.splice(i, 1);
        continue;
      }

      const dirX = dx / Math.max(0.01, dist);
      const dirZ = dz / Math.max(0.01, dist);
      e.yaw = Math.atan2(dirX, dirZ);

      // Hit flash update
      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        for (const m of e.rig.flashMaterials) {
          m.emissive.setHex(e.flashTimer > 0 ? 0xffffff : 0x000000);
          m.emissiveIntensity = e.flashTimer > 0 ? 0.65 : 0;
        }
      }

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      // 3 Distinct enemy AI policies
      let moveX = 0;
      let moveZ = 0;

      if (e.kind === 'zombie') {
        // Policy 1: Relentless direct chaser
        if (dist > 1.35) {
          moveX = dirX * 2.4;
          moveZ = dirZ * 2.4;
        } else if (e.attackCooldown <= 0 && this.mode === 'survival') {
          e.attackCooldown = 1.25;
          this.damagePlayer(3, dirX * 4.5, dirZ * 4.5);
        }
      } else if (e.kind === 'skeleton') {
        // Policy 2: Ranged kiter / strafer shooting arrows
        if (dist > 11) {
          moveX = dirX * 2.1;
          moveZ = dirZ * 2.1;
        } else if (dist < 6.5) {
          moveX = -dirX * 1.9 + -dirZ * e.strafeDir * 1.4;
          moveZ = -dirZ * 1.9 + dirX * e.strafeDir * 1.4;
        } else {
          moveX = -dirZ * e.strafeDir * 1.5;
          moveZ = dirX * e.strafeDir * 1.5;
        }
        if (dist < 16 && e.attackCooldown <= 0 && this.mode === 'survival') {
          e.attackCooldown = 2.6;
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
      } else {
        // Policy 3: Creeper-inspired Charger with glowing windup telegraph!
        if (dist < 3.6 && e.windupTimer <= 0 && this.mode === 'survival') {
          e.windupTimer = 0.85;
        }
        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          const pulse = Math.sin(e.windupTimer * 28) * 0.5 + 0.5;
          e.rig.group.scale.set(1 + pulse * 0.16, 1 - pulse * 0.08, 1 + pulse * 0.16);
          for (const m of e.rig.flashMaterials) {
            m.emissive.setHex(0xeef5a2);
            m.emissiveIntensity = pulse * 0.85;
          }
          if (e.windupTimer <= 0) {
            this.spawnParticles(e.body.x, e.body.y + 0.8, e.body.z, '#d9f99d', 24);
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.65);
            this.sound.playEnemyKo();
            if (dist < 4.4) {
              this.damagePlayer(6, dirX * 9.0, dirZ * 9.0);
            }
            this.scene.remove(e.rig.group);
            this.enemies.splice(i, 1);
            continue;
          }
        } else if (dist > 2.2) {
          moveX = dirX * 2.8;
          moveZ = dirZ * 2.8;
        }
      }

      // Smooth knockback decay
      e.body.vx = THREE.MathUtils.damp(e.body.vx, moveX, 5, dt);
      e.body.vz = THREE.MathUtils.damp(e.body.vz, moveZ, 5, dt);

      // Hop over 1-block ledges when blocked
      const prevX = e.body.x;
      const prevZ = e.body.z;
      stepBodyPhysics(e.body, dt, (x, y, z) => this.world.getBlock(x, y, z), false, 0);
      const moved = Math.hypot(e.body.x - prevX, e.body.z - prevZ);
      if (e.body.onGround && Math.hypot(moveX, moveZ) > 0.5 && moved < 0.015) {
        e.body.vy = 7.6;
      }

      e.rig.group.position.set(e.body.x, e.body.y, e.body.z);
      e.rig.group.rotation.y = e.yaw;
      e.walkPhase += moved * 5.2;
      const swing = Math.sin(e.walkPhase) * 0.6;
      e.rig.leftLeg.rotation.x = swing;
      e.rig.rightLeg.rotation.x = -swing;
    }

    // Step skeleton arrows
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      const hitPlayer =
        Math.hypot(p.x - this.playerBody.x, p.z - this.playerBody.z) < 0.6 &&
        p.y >= this.playerBody.y &&
        p.y <= this.playerBody.y + 1.8;

      if (hitPlayer) {
        this.damagePlayer(2, p.vx * 0.25, p.vz * 0.25);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      } else if (p.life <= 0 || this.world.getBlock(p.x, p.y, p.z) !== BlockType.AIR) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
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
      // Auto-collect nearby or after 1.1s so player always receives mined blocks reliably
      if ((dist < 2.2 && d.age > 0.2) || d.age > 1.4) {
        const res = addItemToInventory(this.inventory, d.blockId, 1);
        this.inventory = res.slots;
        this.sound.playPickup();
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.drops.splice(i, 1);
        this.updateHeldBlockVisual();
        this.emitHud();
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
    if (!this.inventoryOpen) {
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
    const speed = this.isFlying ? FLY_SPEED : isSprinting ? SPRINT_SPEED : WALK_SPEED;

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
      if (this.playerBody.inWater && jumpHeld) {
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

      // Held block viewmodel sway & swing
      const swingAmt = this.swingTimer > 0 ? Math.sin((this.swingTimer / 0.26) * Math.PI) : 0;
      this.viewModelGroup.position.set(
        0.52 + Math.cos(this.walkPhase) * 0.015,
        -0.44 + Math.abs(Math.sin(this.walkPhase)) * 0.018 - swingAmt * 0.08,
        -0.72 + swingAmt * 0.12,
      );
      this.viewModelGroup.rotation.set(-swingAmt * 0.9, -swingAmt * 0.35, 0);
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
      !this.inventoryOpen && this.touchPointer.active && this.touchPointer.mode === 'hold_break';
    const activeBreakTarget = isTouchHolding ? this.touchHoldHit : this.targetBlock;
    const breakingHeld = !this.inventoryOpen && (this.mouseLeft || this.touchBreak || isTouchHolding);

    if (breakingHeld && activeBreakTarget) {
      const def = getBlockDef(activeBreakTarget.blockId);
      if (def.breakable) {
        const rate = this.mode === 'creative' ? 6.5 : 1 / Math.max(0.15, def.hardness);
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

    // Night enemy spawning & updates
    this.enemySpawnTimer -= dt;
    if (this.enemySpawnTimer <= 0) {
      this.enemySpawnTimer = 6.5;
      this.spawnNightEnemies();
    }
    this.stepEnemies(dt);
    this.stepDrops(dt);
    this.stepParticles(dt);

    // Stream chunks around player (1 chunk per tick for smooth mobile FPS)
    this.updateChunksAround(this.playerBody.x, this.playerBody.z, this.isSoftwareGl ? 1 : 2);
    this.updateDayNightLighting();

    // Periodic auto-save every 25s
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 25) {
      this.autoSaveTimer = 0;
      this.saveNow().catch(() => {});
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
      activeEnemies: this.enemies.length,
      lastSavedAt: this.lastSavedAt,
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

    if (e.code === 'KeyE' && this.screen === 'playing') {
      this.callbacks.onInventoryToggle();
      return;
    }

    if (this.screen !== 'playing' || this.inventoryOpen) return;

    this.keys.add(e.code);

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
    if (this.isTouch || this.screen !== 'playing' || this.inventoryOpen) return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();

    if (!this.pointerLocked) {
      this.requestPointerLock();
    }

    if (e.button === 0) {
      this.mouseLeft = true;
      this.tryAttackEnemy();
    } else if (e.button === 2) {
      this.tryPlaceBlock();
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseLeft = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.isTouch || this.screen !== 'playing' || this.inventoryOpen) return;
    if (!this.pointerLocked) return;
    const sens = 0.0022 * this.settings.lookSensitivity;
    this.yaw -= e.movementX * sens;
    this.pitch = Math.max(-Math.PI / 2 + 0.06, Math.min(Math.PI / 2 - 0.06, this.pitch - e.movementY * sens));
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
}

export { getSunElevation };

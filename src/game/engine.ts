import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HouseholdAudioEngine } from './audio';
import {
  DISTRACTIONS,
  getLevelConfig,
  getRoomAt,
  getRoomName,
  HIDING_SPOTS,
  ITEM_META,
} from './levels';
import {
  angleDiff,
  calculateScoreAndGrade,
  canForgeReportCard,
  clamp,
  computeNoiseLevel,
  deriveEnemyState,
  dist2D,
  evaluateAchievements,
  evaluateSiblingBribe,
  getDailySeed,
  getDifficultyMultipliers,
  getLevelColliders,
  hasLineOfSight,
  isHidingSpotCompromised,
  isPointInVisionCone,
  mulberry32,
  resolveCircleRects,
} from './rules';
import {
  buildHouseWorld,
  createCharacterRig,
  createProjectileMesh,
  ParticlePool,
  type CharacterRig,
  type WorldVisuals,
} from './sceneBuilder';
import type {
  ActiveDistractionRuntime,
  ActivePickupRuntime,
  AchievementId,
  DialogueEvent,
  DifficultyMode,
  EnemyState,
  GamePhase,
  HudSnapshot,
  InteractPrompt,
  ItemType,
  LevelConfig,
  NpcRuntime,
  OutfitId,
  PlayerRuntime,
  ProjectileRuntime,
  ProjectileType,
  Rect2D,
  RunMode,
  RunSummary,
  SettingsData,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onRunEnd: (summary: RunSummary) => void;
}

const ISO_OFFSET = new THREE.Vector3(12.5, 16.5, 12.5);

export class IndianEscapeEngine {
  private readonly container: HTMLDivElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly particles: ParticlePool;
  public readonly audio: HouseholdAudioEngine;

  private world: WorldVisuals | null = null;
  private playerRig: CharacterRig | null = null;
  private npcRigs = new Map<string, CharacterRig>();
  private projectileMeshes = new Map<string, THREE.Group>();

  private phase: GamePhase = 'title';
  private levelNumber = 1;
  private difficulty: DifficultyMode = 'asian';
  private runMode: RunMode = 'campaign';
  private outfitId: OutfitId = 'grounded_pajamas';
  private existingAchievements: AchievementId[] = [];
  private levelConfig: LevelConfig = getLevelConfig(1);
  private colliders: Rect2D[] = [];

  private player!: PlayerRuntime;
  private npcs: NpcRuntime[] = [];
  private pickups: ActivePickupRuntime[] = [];
  private distractions: ActiveDistractionRuntime[] = [];
  private projectiles: ProjectileRuntime[] = [];

  private spotMemoryHeat: Record<string, number> = {};
  private householdSuspicion = 0;
  private elapsedTime = 0;
  private bribesUsed = 0;
  private grandparentsRecruited = 0;
  private parentChatCooldown = 14;
  private secretEndingTriggered = false;
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private hitFlashTimer = 0;
  private defeatDelayTimer = 0;
  private pendingDefeatReason = '';
  private bossBannerTimer = 0;
  private dialogueSeq = 0;
  private activeDialogue: DialogueEvent | null = null;
  private dialogueTimer = 0;
  private abilityWarning: string | null = null;
  private abilityWarningTimer = 0;
  private footstepAccum = 0;
  private cookerSteamAccum = 0;
  private titleTourTime = 0;

  // Camera state
  private camTarget = new THREE.Vector3(0, 0.6, 2);
  private camZoom = 1.05;
  private frustumSize = 15.5;

  // Input state
  private keysHeld = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;

  // Loop & throttling
  private frameId = 0;
  private destroyed = false;
  private lastTimeMs = 0;
  private hudEmitAccum = 0;
  private resizeObserver: ResizeObserver | null = null;

  // Reusable scratch vectors (zero GC in render loop)
  private readonly _camPos = new THREE.Vector3();
  private readonly _lookAt = new THREE.Vector3();

  constructor(
    container: HTMLDivElement,
    settings: SettingsData,
    outfitId: OutfitId,
    existingAchievements: AchievementId[],
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.outfitId = outfitId;
    this.existingAchievements = existingAchievements;
    this.audio = new HouseholdAudioEngine(settings);

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsQuality === 'high',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, settings.graphicsQuality === 'high' ? 2 : 1.5),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = w / h;
    const effFrustum = aspect < 1 ? (this.frustumSize / Math.max(aspect, 0.52)) * 0.72 : this.frustumSize;
    this.camera = new THREE.OrthographicCamera(
      (-effFrustum * aspect) / 2,
      (effFrustum * aspect) / 2,
      effFrustum / 2,
      -effFrustum / 2,
      0.5,
      90,
    );

    // 3-Point Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x9ec5e8, 0x6b4528, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe0b2, 2.0);
    this.keyLight.position.set(14, 22, 10);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -18;
    this.keyLight.shadow.camera.right = 18;
    this.keyLight.shadow.camera.top = 16;
    this.keyLight.shadow.camera.bottom = -16;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 52;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0x7aa6d8, 0.55);
    rimLight.position.set(-14, 10, -12);
    this.scene.add(rimLight);

    this.particles = new ParticlePool(180);
    this.scene.add(this.particles.mesh);

    // Build initial Level 1 house for live Title Screen pan
    this.loadLevel(1, 'asian', 'campaign', true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.scheduleNextTick();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    if (this.destroyed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    const effFrustum = aspect < 1 ? (this.frustumSize / Math.max(aspect, 0.52)) * 0.72 : this.frustumSize;
    this.camera.left = (-effFrustum * aspect) / 2;
    this.camera.right = (effFrustum * aspect) / 2;
    this.camera.top = effFrustum / 2;
    this.camera.bottom = -effFrustum / 2;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private handleWindowBlur = (): void => {
    this.keysHeld.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualSprint = false;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.handleWindowBlur();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      if (this.phase === 'playing') e.preventDefault();
    }

    if (e.repeat) return;

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startRun(this.levelNumber, this.difficulty, this.runMode);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.setPhase('paused');
        return;
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
        return;
      }
    }

    if (this.phase !== 'playing') return;

    this.audio.unlock();
    this.keysHeld.add(code);

    if (code === 'KeyC' || code === 'ControlLeft' || code === 'ControlRight') {
      this.toggleCrouch();
    } else if (code === 'KeyE' || code === 'Space') {
      this.triggerInteract();
    } else if (code === 'KeyQ') {
      this.cycleInventorySlot();
    } else if (code === 'Digit1') {
      this.selectInventorySlot(0);
    } else if (code === 'Digit2') {
      this.selectInventorySlot(1);
    } else if (code === 'Digit3') {
      this.selectInventorySlot(2);
    } else if (code === 'Digit4') {
      this.selectInventorySlot(3);
    } else if (code === 'KeyR') {
      this.restartLevel();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  public setOutfit(outfitId: OutfitId): void {
    this.outfitId = outfitId;
    if (this.playerRig) {
      const pos = this.playerRig.group.position.clone();
      const rot = this.playerRig.group.rotation.y;
      this.scene.remove(this.playerRig.group);
      this.playerRig = createCharacterRig('player', outfitId);
      this.playerRig.group.position.copy(pos);
      this.playerRig.group.rotation.y = rot;
      this.scene.add(this.playerRig.group);
    }
  }

  public setExistingAchievements(list: AchievementId[]): void {
    this.existingAchievements = list;
  }

  public updateSettings(settings: SettingsData): void {
    this.audio.updateSettings(settings);
    if (!this.isSoftwareGl) {
      this.renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, settings.graphicsQuality === 'high' ? 2 : 1.5),
      );
    }
  }

  public setVirtualMove(dx: number, dz: number): void {
    this.virtualMoveX = clamp(dx, -1, 1);
    this.virtualMoveZ = clamp(dz, -1, 1);
  }

  public setVirtualSprint(active: boolean): void {
    this.virtualSprint = active;
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing' || !this.player || this.player.posture === 'hidden') return;
    this.player.posture = this.player.posture === 'crouching' ? 'standing' : 'crouching';
    this.emitHudNow();
  }

  public selectInventorySlot(index: number): void {
    if (!this.player) return;
    if (index >= 0 && index < Math.max(1, this.player.inventory.length)) {
      this.player.selectedSlot = index;
      this.emitHudNow();
    }
  }

  public cycleInventorySlot(): void {
    if (!this.player || this.player.inventory.length === 0) return;
    this.player.selectedSlot = (this.player.selectedSlot + 1) % this.player.inventory.length;
    this.emitHudNow();
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
    if (next === 'playing') {
      this.keysHeld.clear();
      this.audio.startMusic();
    } else if (next === 'paused' || next === 'gameover' || next === 'title') {
      this.keysHeld.clear();
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
      this.audio.stopMusic();
    }
    this.callbacks.onPhaseChange(next);
    this.emitHudNow();
  }

  public returnToTitle(): void {
    this.loadLevel(this.levelNumber, this.difficulty, this.runMode, true);
    this.setPhase('title');
  }

  public startRun(
    levelNumber: number,
    difficulty: DifficultyMode,
    runMode: RunMode,
  ): void {
    const resolvedLevel =
      runMode === 'daily' ? getDailySeed().levelNumber : clamp(levelNumber, 1, 5);
    this.audio.unlock();
    this.loadLevel(resolvedLevel, difficulty, runMode, false);
    this.setPhase('playing');
    if (this.levelConfig.bossIntroTitle) {
      this.bossBannerTimer = 3.2;
      this.pushDialogue(
        'Papa',
        'father',
        this.levelConfig.bossIntroQuote ?? 'Not one step out of this house!',
      );
      this.audio.playSpottedSting();
    } else {
      this.pushDialogue('You', 'player', this.levelConfig.hintText);
    }
    this.emitHudNow();
  }

  public restartLevel(): void {
    this.startRun(this.levelNumber, this.difficulty, this.runMode);
  }

  private loadLevel(
    levelNumber: number,
    difficulty: DifficultyMode,
    runMode: RunMode,
    isTitlePreview: boolean,
  ): void {
    this.levelNumber = levelNumber;
    this.difficulty = difficulty;
    this.runMode = runMode;
    this.levelConfig = getLevelConfig(levelNumber);
    this.colliders = getLevelColliders(this.levelConfig.extraObstacles);

    // Seeded randomization for replayability & daily challenge
    const seed =
      runMode === 'daily'
        ? getDailySeed().seed
        : levelNumber * 1009 + Math.floor(Date.now() / 1000) % 9973;
    const rng = mulberry32(seed);

    // Clean old meshes
    if (this.world) {
      this.scene.remove(this.world.root);
      this.world.dispose();
      this.world = null;
    }
    if (this.playerRig) {
      this.scene.remove(this.playerRig.group);
      this.playerRig = null;
    }
    this.npcRigs.forEach((rig) => this.scene.remove(rig.group));
    this.npcRigs.clear();
    this.projectileMeshes.forEach((m) => this.scene.remove(m));
    this.projectileMeshes.clear();

    // Scene atmosphere
    this.scene.background = new THREE.Color(this.levelConfig.ambientSkyColor);
    this.scene.fog = new THREE.FogExp2(this.levelConfig.fogColor, 0.011);
    this.keyLight.color.setHex(this.levelConfig.keyLightColor);
    this.keyLight.intensity = this.levelConfig.keyLightIntensity;
    this.hemiLight.color.setHex(this.levelConfig.hemiSkyColor);
    this.hemiLight.groundColor.setHex(this.levelConfig.hemiGroundColor);

    // Spawn Pickups using randomized spawn candidates
    this.pickups = this.levelConfig.pickups.map((p) => {
      const idx = Math.floor(rng() * p.spawnCandidates.length);
      const pos = p.spawnCandidates[idx] ?? p.spawnCandidates[0];
      return {
        id: p.id,
        type: p.type,
        label: p.label,
        x: pos.x,
        z: pos.z,
        collected: false,
      };
    });

    // Distractions
    this.distractions = DISTRACTIONS.map((d) => ({
      id: d.id,
      type: d.type,
      x: d.x,
      z: d.z,
      activeTimer: 0,
      cooldownTimer: 0,
    }));

    // Build 3D House World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildHouseWorld(this.levelConfig, this.pickups, maxAniso, this.isSoftwareGl);
    this.scene.add(this.world.root);

    // Player Runtime
    this.player = {
      x: this.levelConfig.playerSpawn.x,
      z: this.levelConfig.playerSpawn.z,
      vx: 0,
      vz: 0,
      facing: this.levelConfig.playerFacing,
      stamina: 100,
      maxStamina: 100,
      noiseLevel: 0,
      posture: 'standing',
      hiddenSpotId: null,
      stunTimer: 0,
      slowTimer: 0,
      invulnTimer: 0,
      hitCount: 0,
      timesDetected: 0,
      inventory: [],
      selectedSlot: 0,
      walkDistance: 0,
      currentRoom: getRoomAt(this.levelConfig.playerSpawn.x, this.levelConfig.playerSpawn.z).id,
      hasKey: false,
      hasRope: false,
      hasForgedReport: false,
      deadboltDisabled: !this.levelConfig.requiresDeadbolt,
    };

    this.playerRig = createCharacterRig('player', this.outfitId);
    this.playerRig.group.position.set(this.player.x, 0, this.player.z);
    this.playerRig.group.rotation.y = this.player.facing;
    this.scene.add(this.playerRig.group);

    // NPCs Runtime + Rigs
    const diffMul = getDifficultyMultipliers(difficulty);
    this.npcs = this.levelConfig.npcs.map((n) => {
      const rig = createCharacterRig(
        n.role,
        this.outfitId,
        n.visionRange * diffMul.visionRangeMul,
        n.visionAngle,
      );
      rig.group.position.set(n.x, 0, n.z);
      this.scene.add(rig.group);
      this.npcRigs.set(n.id, rig);
      return {
        id: n.id,
        role: n.role,
        name: n.name,
        x: n.x,
        z: n.z,
        vx: 0,
        vz: 0,
        facing: 0,
        state: 'relaxed',
        awareness: 0,
        waypointIndex: 0,
        waitTimer: 0.8 + rng() * 1.2,
        targetX: n.x,
        targetZ: n.z,
        searchTimer: 0,
        abilityCooldown: 4.5,
        abilityWindup: 0,
        pendingAbility: null,
        windupTargetX: n.x,
        windupTargetZ: n.z,
        distractedTimer: 0,
        distractedBy: null,
        bribeCount: 0,
        bribeTimer: 0,
        threatTimer: 0,
        questCompleted: false,
        walkDistance: 0,
        speechText: '',
        speechTimer: 0,
      };
    });

    this.projectiles = [];
    this.spotMemoryHeat = {};
    this.householdSuspicion = levelNumber === 5 ? 35 : 0;
    this.elapsedTime = 0;
    this.bribesUsed = 0;
    this.grandparentsRecruited = 0;
    this.secretEndingTriggered = false;
    this.hitstopTimer = 0;
    this.cameraTrauma = 0;
    this.hitFlashTimer = 0;
    this.defeatDelayTimer = 0;
    this.pendingDefeatReason = '';
    this.bossBannerTimer = 0;
    this.activeDialogue = null;
    this.dialogueTimer = 0;
    this.abilityWarning = null;
    this.abilityWarningTimer = 0;

    if (!isTitlePreview) {
      this.camTarget.set(this.player.x, 0.6, this.player.z);
      this.camZoom = 1.12;
      this.updateCamera(0.05, 'relaxed');
      this.renderer.render(this.scene, this.camera);
    }
  }

  private pushDialogue(
    speaker: string,
    role: DialogueEvent['role'],
    text: string,
    duration = 4.2,
  ): void {
    this.dialogueSeq++;
    this.activeDialogue = { speaker, role, text, id: this.dialogueSeq };
    this.dialogueTimer = duration;
  }

  private getNearestContextAction(): {
    prompt: InteractPrompt;
    execute: () => void;
  } | null {
    const p = this.player;
    if (!p) return null;

    // 1. If hidden, always allow exiting hiding spot!
    if (p.posture === 'hidden' && p.hiddenSpotId) {
      const spot = HIDING_SPOTS.find((s) => s.id === p.hiddenSpotId);
      return {
        prompt: {
          key: 'E',
          label: `Exit ${spot?.label ?? 'Hiding Spot'}`,
          kind: 'hide',
        },
        execute: () => {
          p.posture = 'crouching';
          p.hiddenSpotId = null;
          this.audio.playHideToggle(false);
          this.emitHudNow();
        },
      };
    }

    // 2. Forge Report Card if holding both report_card + red_pen!
    if (!p.hasForgedReport && canForgeReportCard(p.inventory)) {
      return {
        prompt: {
          key: 'E',
          label: 'Forge Math Report Card (23 -> 93)',
          sublabel: 'Secret Academic Comeback!',
          kind: 'forge',
        },
        execute: () => {
          p.hasForgedReport = true;
          p.inventory = p.inventory.filter((i) => i !== 'report_card' && i !== 'red_pen');
          p.selectedSlot = 0;
          this.audio.playPickup();
          this.particles.burst(p.x, 1.0, p.z, 22, 0xfbbf24, 3.8, 1.2, 0.8);
          this.pushDialogue(
            'You',
            'player',
            'Masterpiece! 23/100 magically became 93/100! Escape now for the Academic Comeback ending!',
            5.0,
          );
          this.emitHudNow();
        },
      };
    }

    // 3. Escape Route check
    for (const er of this.levelConfig.escapeRoutes) {
      if (dist2D(p.x, p.z, er.x, er.z) <= er.radius + 0.5) {
        const missingKey = er.requiresKey && !p.hasKey;
        const missingRope = er.requiresRope && !p.hasRope;
        const latchLocked = er.requiresDeadboltOff && !p.deadboltDisabled;
        if (!missingKey && !missingRope && !latchLocked) {
          return {
            prompt: {
              key: 'E',
              label: `Escape via ${er.label}!`,
              sublabel: p.hasForgedReport ? 'Secret 93/100 Ending Ready!' : 'Party awaits!',
              kind: 'escape',
            },
            execute: () => this.triggerVictory(),
          };
        } else {
          const reqs: string[] = [];
          if (latchLocked) reqs.push("Parents' Room Latch");
          if (missingKey) reqs.push('Main Door Keys');
          if (missingRope) reqs.push('Balcony Escape Rope');
          return {
            prompt: {
              key: 'E',
              label: `${er.label} (Locked)`,
              sublabel: `Needs: ${reqs.join(' + ')}`,
              kind: 'escape',
            },
            execute: () => {
              this.pushDialogue('You', 'player', `Locked! I still need ${reqs.join(' and ')}.`, 3.2);
            },
          };
        }
      }
    }

    // 4. Nearby Pickup
    for (const item of this.pickups) {
      if (item.collected) continue;
      if (dist2D(p.x, p.z, item.x, item.z) <= 1.55) {
        return {
          prompt: {
            key: 'E',
            label: `Pick up ${item.label}`,
            sublabel: ITEM_META[item.type].hint,
            kind: 'pickup',
          },
          execute: () => {
            item.collected = true;
            const mesh = this.world?.pickupMeshes.get(item.id);
            if (mesh) mesh.visible = false;
            if (item.type === 'house_key') p.hasKey = true;
            else if (item.type === 'balcony_rope') p.hasRope = true;
            else p.inventory.push(item.type);

            this.audio.playPickup();
            this.particles.burst(item.x, 0.7, item.z, 14, 0xfbbf24, 2.8, 0.9, 0.55);
            this.pushDialogue('You', 'player', `Got ${item.label}! ${ITEM_META[item.type].hint}`, 3.5);
            this.updateExitPadColors();
            this.emitHudNow();
          },
        };
      }
    }

    // 5. Family Interactions (Sibling, Grandmother, Grandfather)
    for (const npc of this.npcs) {
      const d = dist2D(p.x, p.z, npc.x, npc.z);
      if (d > 2.2) continue;

      if (npc.role === 'sibling') {
        const bribeItem =
          p.inventory.find((i) => i === 'cake') ?? p.inventory.find((i) => i === 'money');
        return {
          prompt: {
            key: 'E',
            label: bribeItem
              ? `Bribe Chintu with ${ITEM_META[bribeItem].shortLabel}`
              : 'Talk to Chintu (Needs Cake or ₹500)',
            sublabel: npc.bribeTimer > 0 ? `Busy for ${Math.ceil(npc.bribeTimer)}s` : 'Prevents snitching',
            kind: 'family',
          },
          execute: () => {
            if (!bribeItem) {
              this.pushDialogue(
                'Chintu',
                'sibling',
                '"No cake or ₹500? Wait till I tell Mummy you are sneaking out!"',
              );
              return;
            }
            const res = evaluateSiblingBribe(bribeItem, npc.bribeCount);
            this.pushDialogue('Chintu', 'sibling', res.message);
            if (res.accepted) {
              const idx = p.inventory.indexOf(bribeItem);
              if (idx >= 0) p.inventory.splice(idx, 1);
              p.selectedSlot = Math.max(0, Math.min(p.selectedSlot, p.inventory.length - 1));
              npc.bribeCount++;
              npc.bribeTimer = res.duration;
              npc.threatTimer = 0;
              npc.awareness = 0;
              npc.state = 'relaxed';
              this.bribesUsed++;
              this.audio.playBribeSuccess();
              this.particles.burst(npc.x, 1.1, npc.z, 16, 0x4ade80, 2.6, 0.9, 0.6);
            }
            this.emitHudNow();
          },
        };
      }

      if (npc.role === 'grandmother' && !npc.questCompleted) {
        const hasBook = p.inventory.includes('grandma_book');
        return {
          prompt: {
            key: 'E',
            label: hasBook ? "Give Dadi's Bhajan Book" : 'Speak with Dadi',
            sublabel: hasBook ? 'Distracts Mummy for 18s!' : 'She lost her Bhajan Book',
            kind: 'family',
          },
          execute: () => {
            if (!hasBook) {
              this.pushDialogue(
                'Dadi',
                'grandmother',
                '"Beta, find my Bhajan Book and I will keep your mother busy talking!"',
              );
              return;
            }
            p.inventory = p.inventory.filter((i) => i !== 'grandma_book');
            npc.questCompleted = true;
            this.grandparentsRecruited++;
            this.audio.playBribeSuccess();
            this.particles.burst(npc.x, 1.1, npc.z, 18, 0xf59e0b, 2.8, 1.0, 0.7);
            const mom = this.npcs.find((n) => n.role === 'mother');
            if (mom) {
              mom.distractedTimer = 18;
              mom.distractedBy = 'Dadi';
              mom.targetX = npc.x + 1.0;
              mom.targetZ = npc.z + 0.6;
              mom.awareness = 0;
              mom.state = 'relaxed';
            }
            this.pushDialogue(
              'Dadi',
              'grandmother',
              '"Bahu! Come here immediately, I must tell you what Sharma Auntie said today!"',
              4.8,
            );
            this.emitHudNow();
          },
        };
      }

      if (npc.role === 'grandfather' && !npc.questCompleted) {
        const hasSpecs = p.inventory.includes('grandpa_specs');
        return {
          prompt: {
            key: 'E',
            label: hasSpecs ? "Return Dada's Spectacles" : 'Speak with Dada',
            sublabel: hasSpecs ? 'Traps Parent in a 1974 story (20s)!' : 'He cannot find his spectacles',
            kind: 'family',
          },
          execute: () => {
            if (!hasSpecs) {
              this.pushDialogue(
                'Dada',
                'grandfather',
                '"Where are my spectacles? Bring them and I will launch my 1974 railway story!"',
              );
              return;
            }
            p.inventory = p.inventory.filter((i) => i !== 'grandpa_specs');
            npc.questCompleted = true;
            this.grandparentsRecruited++;
            this.audio.playBribeSuccess();
            this.particles.burst(npc.x, 1.1, npc.z, 18, 0x38bdf8, 2.8, 1.0, 0.7);
            // Distract Father if present, otherwise Mother!
            const targetParent =
              this.npcs.find((n) => n.role === 'father') ??
              this.npcs.find((n) => n.role === 'mother');
            if (targetParent) {
              targetParent.distractedTimer = 20;
              targetParent.distractedBy = 'Dada';
              targetParent.targetX = npc.x - 1.0;
              targetParent.targetZ = npc.z + 0.6;
              targetParent.awareness = 0;
              targetParent.state = 'relaxed';
            }
            this.pushDialogue(
              'Dada',
              'grandfather',
              '"Aha! My specs! Come sit — let me explain how I walked 14km to school in 1974..."',
              4.8,
            );
            this.emitHudNow();
          },
        };
      }
    }

    // 6. Distraction Objects & Security Latch
    for (const d of this.distractions) {
      const def = DISTRACTIONS.find((x) => x.id === d.id)!;
      if (def.type === 'deadbolt_switch' && !this.levelConfig.requiresDeadbolt) continue;
      if (dist2D(p.x, p.z, d.x, d.z) <= 1.75) {
        if (def.type === 'deadbolt_switch') {
          if (p.deadboltDisabled) continue;
          return {
            prompt: {
              key: 'E',
              label: 'Disable Main Door Security Latch',
              sublabel: 'Unlocks house exits',
              kind: 'distract',
            },
            execute: () => {
              p.deadboltDisabled = true;
              if (this.world) {
                this.world.deadboltLampMat.color.setHex(0x22c55e);
                this.world.deadboltLampMat.emissive.setHex(0x22c55e);
              }
              this.audio.playPickup();
              this.particles.burst(d.x, 1.1, d.z, 14, 0x22c55e, 2.5, 0.85, 0.55);
              this.alertEnemiesToNoise(d.x, d.z, def.noiseRadius, 'Click! Latch disabled');
              this.pushDialogue('You', 'player', 'Security latch disabled! Now grab the Keys or Rope and run!', 4.0);
              this.updateExitPadColors();
              this.emitHudNow();
            },
          };
        }

        const onCd = d.cooldownTimer > 0;
        return {
          prompt: {
            key: 'E',
            label: onCd ? `${def.label} (${Math.ceil(d.cooldownTimer)}s)` : `Trigger ${def.label}`,
            sublabel: onCd ? 'Cooling down' : 'Lures parents away!',
            kind: 'distract',
          },
          execute: () => {
            if (d.cooldownTimer > 0) return;
            d.activeTimer = 4.0;
            d.cooldownTimer = def.cooldown;
            if (def.type === 'pressure_cooker') {
              this.audio.playPressureCooker();
              this.pushDialogue('Kitchen', 'system', 'PSSSSSSSHHH-WHEEE!! Pressure Cooker whistle #4!', 3.4);
            } else if (def.type === 'tv') {
              this.audio.playTvDrama();
              this.pushDialogue('Living Room TV', 'system', 'DHOOM-TANA-NA!! Daily Soap volume blasted to 100!', 3.4);
            } else if (def.type === 'brass_utensils') {
              this.audio.playUtensils();
              this.pushDialogue('Kitchen', 'system', 'CLANG-CLATTER!! Steel thalis tumbled off the rack!', 3.4);
            } else if (def.type === 'temple_bell') {
              this.audio.playTempleBell();
              this.pushDialogue('Mandir', 'system', 'TONGGG!! Brass Temple Bell echoes across the house!', 3.4);
            }
            this.particles.burst(d.x, 1.1, d.z, 14, 0xf59e0b, 3.0, 0.85, 0.6);
            this.alertEnemiesToNoise(d.x, d.z, def.noiseRadius, def.label);
            this.emitHudNow();
          },
        };
      }
    }

    // 7. Secret Passages
    for (const sp of this.levelConfig.secretPassages) {
      const nearFrom = dist2D(p.x, p.z, sp.from.x, sp.from.z) <= 1.5;
      const nearTo = dist2D(p.x, p.z, sp.to.x, sp.to.z) <= 1.5;
      if (nearFrom || nearTo) {
        const dest = nearFrom ? sp.to : sp.from;
        return {
          prompt: {
            key: 'E',
            label: `Slip through ${sp.label}`,
            sublabel: 'Secret Shortcut',
            kind: 'passage',
          },
          execute: () => {
            this.particles.burst(p.x, 0.8, p.z, 14, 0xa855f7, 2.8, 0.9, 0.5);
            p.x = dest.x;
            p.z = dest.z;
            this.audio.playHideToggle(true);
            this.particles.burst(p.x, 0.8, p.z, 14, 0xa855f7, 2.8, 0.9, 0.5);
            this.pushDialogue('You', 'player', 'Slipped through the secret linen chute!', 2.6);
            this.emitHudNow();
          },
        };
      }
    }

    // 8. Hiding Spots
    for (const spot of HIDING_SPOTS) {
      if (dist2D(p.x, p.z, spot.x, spot.z) <= 1.65) {
        const compromised = isHidingSpotCompromised(
          this.spotMemoryHeat,
          spot.id,
          this.levelNumber,
        );
        return {
          prompt: {
            key: 'E',
            label: `Hide in ${spot.label}`,
            sublabel: compromised ? 'WARNING: Mummy remembers this spot!' : 'Conceals you from sight',
            kind: 'hide',
          },
          execute: () => {
            p.posture = 'hidden';
            p.hiddenSpotId = spot.id;
            p.x = spot.x;
            p.z = spot.z;
            p.facing = spot.facing;
            this.spotMemoryHeat[spot.id] = (this.spotMemoryHeat[spot.id] ?? 0) + 1;
            this.audio.playHideToggle(true);
            this.particles.burst(spot.x, 0.8, spot.z, 8, 0x38bdf8, 1.8, 0.7, 0.4);
            if (compromised) {
              this.pushDialogue(
                'Mummy',
                'mother',
                '"I KNOW you always hide in there! Come out right now!"',
                3.6,
              );
              const mom = this.npcs.find((n) => n.role === 'mother');
              if (mom && mom.distractedTimer <= 0) {
                mom.targetX = spot.x;
                mom.targetZ = spot.z;
                mom.awareness = Math.max(mom.awareness, 72);
                mom.searchTimer = 4.5;
              }
            }
            this.emitHudNow();
          },
        };
      }
    }

    return null;
  }

  public triggerInteract(): void {
    if (this.phase !== 'playing') return;
    const action = this.getNearestContextAction();
    if (action) {
      action.execute();
    }
  }

  private updateExitPadColors(): void {
    if (!this.world) return;
    for (const er of this.levelConfig.escapeRoutes) {
      const pad = this.world.exitPads.get(er.id);
      if (!pad) continue;
      const unlocked =
        (!er.requiresKey || this.player.hasKey) &&
        (!er.requiresRope || this.player.hasRope) &&
        (!er.requiresDeadboltOff || this.player.deadboltDisabled);
      pad.mat.color.setHex(unlocked ? 0x22c55e : 0xf59e0b);
    }
  }

  private alertEnemiesToNoise(x: number, z: number, radius: number, _source: string): void {
    this.householdSuspicion = clamp(this.householdSuspicion + 8, 0, 100);
    for (const npc of this.npcs) {
      if (npc.role !== 'mother' && npc.role !== 'father') continue;
      if (npc.distractedTimer > 0) continue;
      if (npc.state === 'chasing') continue;
      const d = dist2D(npc.x, npc.z, x, z);
      if (d <= radius) {
        npc.targetX = x;
        npc.targetZ = z;
        npc.awareness = Math.max(npc.awareness, 46);
        npc.searchTimer = 4.2;
      }
    }
  }

  private triggerVictory(): void {
    if (this.phase !== 'playing') return;
    this.audio.playVictoryFanfare();
    this.particles.burst(this.player.x, 1.4, this.player.z, 36, 0xfbbf24, 5.2, 1.15, 1.1);
    this.particles.burst(this.player.x, 1.4, this.player.z, 24, 0x22c55e, 4.6, 1.1, 1.0);

    const secretEnding = this.player.hasForgedReport;
    this.secretEndingTriggered = secretEnding;

    const { score, grade } = calculateScoreAndGrade({
      levelNumber: this.levelNumber,
      elapsedTime: this.elapsedTime,
      timesDetected: this.player.timesDetected,
      hitsTaken: this.player.hitCount,
      difficulty: this.difficulty,
      secretEnding,
      grandparentsRecruited: this.grandparentsRecruited,
    });

    const newlyUnlockedAchievements = evaluateAchievements({
      victory: true,
      levelNumber: this.levelNumber,
      timesDetected: this.player.timesDetected,
      hitsTaken: this.player.hitCount,
      bribesUsed: this.bribesUsed,
      grandparentsRecruited: this.grandparentsRecruited,
      secretEnding,
      existing: this.existingAchievements,
    });

    const summary: RunSummary = {
      victory: true,
      levelNumber: this.levelNumber,
      levelTitle: this.levelConfig.title,
      difficulty: this.difficulty,
      runMode: this.runMode,
      elapsedTime: this.elapsedTime,
      score,
      grade,
      timesDetected: this.player.timesDetected,
      hitsTaken: this.player.hitCount,
      bribesUsed: this.bribesUsed,
      grandparentsRecruited: this.grandparentsRecruited,
      endingType: secretEnding ? 'secret_report_card' : 'party_escape',
      newlyUnlockedAchievements,
      newlyUnlockedOutfits: [],
    };

    this.setPhase('gameover');
    this.callbacks.onRunEnd(summary);
  }

  private triggerCaught(reason: string): void {
    if (this.defeatDelayTimer > 0 || this.phase !== 'playing') return;
    this.defeatDelayTimer = 0.55;
    this.pendingDefeatReason = reason;
    this.hitstopTimer = 0.065;
    this.cameraTrauma = 1.0;
    this.audio.playCaughtSting();
    this.particles.burst(this.player.x, 1.1, this.player.z, 24, 0xef4444, 4.2, 1.0, 0.7);
  }

  private finalizeDefeat(): void {
    const newlyUnlockedAchievements = evaluateAchievements({
      victory: false,
      levelNumber: this.levelNumber,
      timesDetected: this.player.timesDetected,
      hitsTaken: this.player.hitCount,
      bribesUsed: this.bribesUsed,
      grandparentsRecruited: this.grandparentsRecruited,
      secretEnding: false,
      existing: this.existingAchievements,
    });

    const summary: RunSummary = {
      victory: false,
      levelNumber: this.levelNumber,
      levelTitle: this.levelConfig.title,
      difficulty: this.difficulty,
      runMode: this.runMode,
      elapsedTime: this.elapsedTime,
      score: Math.max(100, Math.round(this.elapsedTime * 8 + this.grandparentsRecruited * 100)),
      grade: 'C',
      timesDetected: this.player.timesDetected,
      hitsTaken: this.player.hitCount,
      bribesUsed: this.bribesUsed,
      grandparentsRecruited: this.grandparentsRecruited,
      endingType: 'caught',
      caughtReason: this.pendingDefeatReason,
      newlyUnlockedAchievements,
      newlyUnlockedOutfits: [],
    };

    this.setPhase('gameover');
    this.callbacks.onRunEnd(summary);
  }

  private scheduleNextTick(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateAmbientWorld(dt);

    if (this.phase === 'title') {
      this.updateTitleTour(dt);
    } else if (this.phase === 'playing') {
      this.updateGameplay(dt);
    }

    this.particles.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  private updateAmbientWorld(dt: number): void {
    if (!this.world) return;
    const t = performance.now() * 0.001;
    // Spin ceiling fans smoothly
    for (const fan of this.world.ceilingFans) {
      fan.rotation.y += dt * 3.8;
    }
    // Gentle diya flame flicker
    if (this.world.diyaLights[0]) {
      this.world.diyaLights[0].intensity = 2.2 + Math.sin(t * 9.5) * 0.28;
    }
    // Bob pickups gently
    for (const p of this.pickups) {
      if (p.collected) continue;
      const mesh = this.world.pickupMeshes.get(p.id);
      if (mesh) {
        mesh.position.y = 0.46 + Math.sin(t * 3.2 + p.x) * 0.09;
        mesh.rotation.y += dt * 1.4;
      }
    }
    // Periodic gentle cooker steam puffs
    this.cookerSteamAccum += dt;
    if (this.cookerSteamAccum > 0.42) {
      this.cookerSteamAccum = 0;
      this.particles.emit(
        12.28 + (Math.random() - 0.5) * 0.08,
        1.56,
        1.5 + (Math.random() - 0.5) * 0.08,
        (Math.random() - 0.5) * 0.35,
        1.45,
        (Math.random() - 0.5) * 0.35,
        0xf8fafc,
        0.72,
        0.85,
      );
    }
  }

  private updateTitleTour(dt: number): void {
    this.titleTourTime += dt;
    const angle = this.titleTourTime * 0.16;
    const tx = Math.sin(angle) * 4.5 + 1.2;
    const tz = Math.cos(angle * 0.7) * 3.2 + 0.6;
    this.camTarget.set(tx, 0.5, tz);
    this._camPos.copy(this.camTarget).add(ISO_OFFSET);
    this.camera.position.copy(this._camPos);
    this.camera.zoom = 0.92;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.camTarget);

    // Subtle idle life for Mother on title screen
    const mom = this.npcs[0];
    const momRig = mom ? this.npcRigs.get(mom.id) : null;
    if (mom && momRig) {
      const wp = this.levelConfig.npcs[0].waypoints[0];
      momRig.group.position.set(wp.x + Math.sin(this.titleTourTime * 0.9) * 1.2, 0, wp.z);
      momRig.group.rotation.y = Math.cos(this.titleTourTime * 0.9) > 0 ? Math.PI / 2 : -Math.PI / 2;
      momRig.leftLeg.rotation.x = Math.sin(this.titleTourTime * 5) * 0.35;
      momRig.rightLeg.rotation.x = -Math.sin(this.titleTourTime * 5) * 0.35;
    }
  }

  private updateGameplay(dt: number): void {
    // Hitstop freeze (rendering + camera shake still tick in real dt!)
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.85);
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      if (this.playerRig) {
        const flashOn = this.hitFlashTimer > 0;
        for (const m of this.playerRig.hitFlashMats) {
          m.emissive.setHex(flashOn ? 0xffffff : 0x000000);
          m.emissiveIntensity = flashOn ? 0.65 : 0;
        }
      }
    }

    if (this.defeatDelayTimer > 0) {
      this.defeatDelayTimer -= dt;
      this.updateCamera(dt, 'chasing');
      if (this.defeatDelayTimer <= 0) {
        this.finalizeDefeat();
      }
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt, 'chasing');
      return;
    }

    this.elapsedTime += dt;
    if (this.bossBannerTimer > 0) this.bossBannerTimer = Math.max(0, this.bossBannerTimer - dt);
    if (this.dialogueTimer > 0) {
      this.dialogueTimer -= dt;
      if (this.dialogueTimer <= 0) this.activeDialogue = null;
    }
    if (this.abilityWarningTimer > 0) {
      this.abilityWarningTimer -= dt;
      if (this.abilityWarningTimer <= 0) this.abilityWarning = null;
    }

    // Update Distractions
    for (const d of this.distractions) {
      if (d.cooldownTimer > 0) d.cooldownTimer = Math.max(0, d.cooldownTimer - dt);
      if (d.activeTimer > 0) {
        d.activeTimer = Math.max(0, d.activeTimer - dt);
        if (d.type === 'tv' && this.world) {
          const colors = [0xef4444, 0xf59e0b, 0x3b82f6, 0xec4899];
          this.world.tvScreenMat.emissive.setHex(
            colors[Math.floor(performance.now() / 120) % colors.length],
          );
          this.world.tvScreenMat.emissiveIntensity = 1.8;
        }
        if (d.type === 'pressure_cooker' && this.world) {
          this.world.cookerWeight.position.y = 1.5 + Math.abs(Math.sin(performance.now() * 0.04)) * 0.16;
          this.particles.emit(12.28, 1.62, 1.5, (Math.random() - 0.5) * 0.6, 2.8, (Math.random() - 0.5) * 0.6, 0xffffff, 1.1, 0.7);
        }
      } else if (d.type === 'tv' && this.world) {
        this.world.tvScreenMat.emissive.setHex(0x1d4ed8);
        this.world.tvScreenMat.emissiveIntensity = 0.65;
      } else if (d.type === 'pressure_cooker' && this.world) {
        this.world.cookerWeight.position.y = 1.5;
      }
    }

    this.updatePlayer(dt);
    const highestState = this.updateNpcs(dt);
    this.updateProjectiles(dt);
    this.updateCutawayWalls(dt);
    this.updateCamera(dt, highestState);

    this.audio.setMoodFromState(highestState, this.levelNumber === 5);

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHudNow(highestState);
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);

    // Read screen-space input & transform into 2.5D isometric XZ axes!
    // Camera sits at (+1, +y, +1) looking at origin:
    // Screen Up (-screenY) => world (-1, -1) normalized
    // Screen Right (+screenX) => world (+1, -1) normalized
    let sx = this.virtualMoveX;
    let sy = this.virtualMoveZ;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) sx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) sx += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) sy -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) sy += 1;

    const len = Math.hypot(sx, sy);
    if (len > 1) {
      sx /= len;
      sy /= len;
    }

    // Isometric screen-to-world basis (45 deg rotation)
    const invSqrt2 = 0.70710678;
    const moveWorldX = (sx + sy) * invSqrt2;
    const moveWorldZ = (-sx + sy) * invSqrt2;

    const wantsSprint =
      (this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') || this.virtualSprint) &&
      len > 0.1 &&
      p.stamina > 8 &&
      p.posture !== 'hidden';

    const canMove = p.posture !== 'hidden' && p.stunTimer <= 0;

    if (wantsSprint && canMove) {
      if (p.posture === 'crouching') p.posture = 'standing';
      p.stamina = Math.max(0, p.stamina - 28 * dt);
    } else {
      p.stamina = Math.min(p.maxStamina, p.stamina + (p.posture === 'hidden' ? 24 : 18) * dt);
    }

    let speed = 0;
    if (canMove && len > 0.08) {
      speed = wantsSprint ? 5.6 : p.posture === 'crouching' ? 2.15 : 3.7;
      if (p.slowTimer > 0) speed *= 0.52;
      p.vx = moveWorldX * speed;
      p.vz = moveWorldZ * speed;
      const resolved = resolveCircleRects(
        p.x + p.vx * dt,
        p.z + p.vz * dt,
        0.38,
        this.colliders,
      );
      const stepDist = dist2D(p.x, p.z, resolved.x, resolved.z);
      p.x = resolved.x;
      p.z = resolved.z;
      p.walkDistance += stepDist;

      const desiredAngle = Math.atan2(moveWorldX, moveWorldZ);
      p.facing += angleDiff(p.facing, desiredAngle) * (1 - Math.exp(-14 * dt));

      // Footstep audio & dust
      this.footstepAccum += stepDist;
      const stride = wantsSprint ? 1.35 : 1.15;
      if (this.footstepAccum >= stride) {
        this.footstepAccum = 0;
        this.audio.playFootstep(wantsSprint, p.posture === 'crouching');
        if (wantsSprint) {
          this.particles.emit(
            p.x,
            0.1,
            p.z,
            -moveWorldX * 0.8,
            0.6,
            -moveWorldZ * 0.8,
            0xd6c7b2,
            0.5,
            0.35,
          );
        }
      }
    } else {
      p.vx = 0;
      p.vz = 0;
    }

    p.noiseLevel = computeNoiseLevel(speed, wantsSprint, p.posture === 'crouching', p.posture === 'hidden');
    p.currentRoom = getRoomAt(p.x, p.z).id;

    // Sprint footsteps alert nearby parents!
    if (wantsSprint && canMove && Math.random() < dt * 2.2) {
      this.alertEnemiesToNoise(p.x, p.z, 7.5, 'Sprinting footsteps');
    }

    // Update Player 3D Rig Animation
    if (this.playerRig) {
      const rig = this.playerRig;
      rig.group.visible = p.posture !== 'hidden';
      rig.group.position.set(p.x, 0, p.z);
      rig.group.rotation.y = p.facing;

      const targetScaleY = p.posture === 'crouching' ? 0.68 : p.stunTimer > 0 ? 0.85 : 0.96;
      const targetScaleXZ = p.posture === 'crouching' ? 1.12 : 1.0;
      const damp = 1 - Math.exp(-12 * dt);
      rig.bodyGroup.scale.y += (targetScaleY - rig.bodyGroup.scale.y) * damp;
      rig.bodyGroup.scale.x += (targetScaleXZ - rig.bodyGroup.scale.x) * damp;
      rig.bodyGroup.scale.z += (targetScaleXZ - rig.bodyGroup.scale.z) * damp;

      const swing = speed > 0.15 ? Math.sin(p.walkDistance * 5.2) * 0.58 : 0;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.75;
      rig.rightArm.rotation.x = swing * 0.75;
      rig.bodyGroup.position.y = speed > 0.15 ? Math.abs(Math.sin(p.walkDistance * 5.2)) * 0.06 : 0;
    }
  }

  private updateNpcs(dt: number): EnemyState {
    const p = this.player;
    const diffMul = getDifficultyMultipliers(this.difficulty);
    let highestState: EnemyState = 'relaxed';
    const statePriority: Record<EnemyState, number> = {
      relaxed: 0,
      highly_alert: 1,
      suspicious: 2,
      investigating: 3,
      searching: 4,
      chasing: 5,
    };

    // Decay household suspicion gently when quiet
    this.householdSuspicion = Math.max(
      this.levelNumber === 5 ? 30 : 0,
      this.householdSuspicion - dt * 1.4,
    );

    // Parents occasional comedic interaction in Level 4-5 (creates tactical opening!)
    if (this.levelConfig.hasFather) {
      this.parentChatCooldown -= dt;
      if (this.parentChatCooldown <= 0) {
        const mom = this.npcs.find((n) => n.role === 'mother');
        const dad = this.npcs.find((n) => n.role === 'father');
        if (
          mom &&
          dad &&
          mom.state !== 'chasing' &&
          dad.state !== 'chasing' &&
          mom.distractedTimer <= 0 &&
          dad.distractedTimer <= 0 &&
          dist2D(mom.x, mom.z, dad.x, dad.z) < 4.5
        ) {
          this.parentChatCooldown = 28;
          mom.distractedTimer = 5.5;
          dad.distractedTimer = 5.5;
          mom.distractedBy = 'Papa';
          dad.distractedBy = 'Mummy';
          this.pushDialogue(
            'Mummy & Papa',
            'mother',
            '"Look at Sharma Ji’s son — 99% in Maths! And ours got 23!" (They are distracted!)',
            4.5,
          );
        }
      }
    }

    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const spawnDef = this.levelConfig.npcs[i];
      const rig = this.npcRigs.get(npc.id);

      // Sibling Bribe timer & expiration threat
      if (npc.role === 'sibling') {
        if (npc.bribeTimer > 0) {
          npc.bribeTimer = Math.max(0, npc.bribeTimer - dt);
          if (npc.bribeTimer === 0) {
            npc.threatTimer = 8.0;
            this.pushDialogue(
              'Chintu',
              'sibling',
              '"Time’s up! Bring another bribe before I tell Mummy!"',
              3.5,
            );
          }
        } else if (npc.threatTimer > 0) {
          npc.threatTimer = Math.max(0, npc.threatTimer - dt);
        }
      }

      // Distracted state (Grandparents chat or Parent argument)
      if (npc.distractedTimer > 0) {
        npc.distractedTimer = Math.max(0, npc.distractedTimer - dt);
        const distToTalk = dist2D(npc.x, npc.z, npc.targetX, npc.targetZ);
        if (distToTalk > 1.1) {
          this.moveNpcToward(npc, npc.targetX, npc.targetZ, spawnDef.baseSpeed * 0.9, dt);
        } else {
          npc.vx = 0;
          npc.vz = 0;
        }
        npc.state = 'relaxed';
        npc.awareness = 0;
        this.animateNpcRig(npc, rig, dt);
        continue;
      }

      // Grandparents simply stroll gently in their room
      if (npc.role === 'grandmother' || npc.role === 'grandfather') {
        this.patrolWaypoints(npc, spawnDef.waypoints, spawnDef.baseSpeed, dt);
        this.animateNpcRig(npc, rig, dt);
        continue;
      }

      // Vision & Hearing check for Mother, Father, Sibling
      const visionRange =
        spawnDef.visionRange *
        diffMul.visionRangeMul *
        (p.posture === 'crouching' ? 0.78 : 1.0);
      const canSeePlayer =
        p.posture !== 'hidden' &&
        (npc.role !== 'sibling' || npc.bribeTimer <= 0) &&
        isPointInVisionCone(
          npc.x,
          npc.z,
          npc.facing,
          visionRange,
          spawnDef.visionAngle,
          p.x,
          p.z,
          this.colliders,
        );

      // Proximity hearing if player sprints right behind parent
      const distPlayer = dist2D(npc.x, npc.z, p.x, p.z);
      const heardClose =
        p.posture !== 'hidden' && p.noiseLevel >= 70 && distPlayer < 4.2 && npc.role !== 'sibling';

      // Sensory check: notice missing household items while patrolling!
      if ((npc.role === 'mother' || npc.role === 'father') && npc.state !== 'chasing') {
        for (const item of this.pickups) {
          if (item.collected && !item.noticedMissing) {
            const dItem = dist2D(npc.x, npc.z, item.x, item.z);
            if (dItem < 4.2 && hasLineOfSight(npc.x, npc.z, item.x, item.z, this.colliders)) {
              item.noticedMissing = true;
              this.householdSuspicion = clamp(this.householdSuspicion + 16, 0, 100);
              npc.awareness = Math.max(npc.awareness, 55);
              npc.targetX = item.x;
              npc.targetZ = item.z;
              npc.searchTimer = 4.5;
              this.pushDialogue(
                npc.name,
                npc.role,
                `"Wait a second... where did the ${item.label} go?! Something is fishy!"`,
                3.8,
              );
              break;
            }
          }
        }
      }

      const prevState = npc.state;

      if (canSeePlayer) {
        const gain = (distPlayer < 3.6 ? 135 : 80) * diffMul.awarenessGainMul;
        npc.awareness = clamp(npc.awareness + gain * dt, 0, 100);
        npc.targetX = p.x;
        npc.targetZ = p.z;
        npc.searchTimer = 4.2;
      } else if (heardClose) {
        npc.awareness = clamp(npc.awareness + 55 * dt, 0, 100);
        npc.targetX = p.x;
        npc.targetZ = p.z;
        npc.searchTimer = 3.5;
      } else {
        npc.awareness = Math.max(0, npc.awareness - (npc.state === 'chasing' ? 14 : 18) * dt);
        if (npc.searchTimer > 0) npc.searchTimer = Math.max(0, npc.searchTimer - dt);
      }

      // Sibling snitching behavior
      if (npc.role === 'sibling') {
        if (npc.awareness >= 85 && npc.bribeTimer <= 0) {
          npc.awareness = 0;
          this.pushDialogue(
            'Chintu',
            'sibling',
            '"MUMMY!! PAPA!! THEY ARE TRYING TO ESCAPE TO THE PARTY!!"',
            3.8,
          );
          this.audio.playSpottedSting();
          this.alertEnemiesToNoise(p.x, p.z, 26, 'Sibling Snitch');
          for (const parent of this.npcs) {
            if (parent.role === 'mother' || parent.role === 'father') {
              if (parent.distractedTimer <= 0) {
                parent.awareness = Math.max(parent.awareness, 85);
                parent.targetX = p.x;
                parent.targetZ = p.z;
              }
            }
          }
          npc.waitTimer = 3.0;
        }
        this.patrolWaypoints(npc, spawnDef.waypoints, spawnDef.baseSpeed, dt);
        this.animateNpcRig(npc, rig, dt);
        continue;
      }

      // Mother & Father 6-State FSM
      const hasNoiseTarget = dist2D(npc.x, npc.z, npc.targetX, npc.targetZ) > 0.9;
      npc.state = deriveEnemyState(
        npc.state,
        npc.awareness,
        this.householdSuspicion,
        hasNoiseTarget && npc.searchTimer > 0,
        npc.searchTimer,
      );

      if (statePriority[npc.state] > statePriority[highestState]) {
        highestState = npc.state;
      }

      // Newly Spotted Sting & Reaction!
      if (npc.state === 'chasing' && prevState !== 'chasing') {
        p.timesDetected++;
        this.householdSuspicion = clamp(this.householdSuspicion + 22, 0, 100);
        this.cameraTrauma = Math.max(this.cameraTrauma, 0.55);
        this.audio.playSpottedSting();
        const quip =
          npc.role === 'father'
            ? '"STOP RIGHT THERE! Where do you think you are going?!"'
            : '"23 IN MATHS AND GOING TO A PARTY?! COME HERE!"';
        this.pushDialogue(npc.name, npc.role, quip, 3.6);
      }

      // Ability Windup & Execution (Roti, Chappal, Nuclear Sneeze, Cartoon Belt)
      if (npc.abilityCooldown > 0) {
        npc.abilityCooldown = Math.max(0, npc.abilityCooldown - dt);
      }
      if (npc.pendingAbility) {
        npc.abilityWindup -= dt;
        // Face target during windup
        const ang = Math.atan2(npc.windupTargetX - npc.x, npc.windupTargetZ - npc.z);
        npc.facing += angleDiff(npc.facing, ang) * (1 - Math.exp(-12 * dt));
        npc.vx = 0;
        npc.vz = 0;
        if (npc.abilityWindup <= 0) {
          this.fireNpcAbility(npc, npc.pendingAbility);
          npc.pendingAbility = null;
        }
        this.animateNpcRig(npc, rig, dt);
        continue;
      }

      // Trigger abilities when chasing or investigating nearby!
      const abilities =
        npc.role === 'mother'
          ? this.levelConfig.motherAbilities
          : this.levelConfig.fatherAbilities;

      if (
        abilities.length > 0 &&
        npc.abilityCooldown <= 0 &&
        p.posture !== 'hidden' &&
        (npc.state === 'chasing' || (npc.role === 'father' && distPlayer < 6.8))
      ) {
        const chosen =
          abilities[Math.floor(Math.random() * abilities.length)];
        const inRange =
          chosen === 'sneeze_shockwave'
            ? distPlayer < 6.8
            : chosen === 'belt_crack'
              ? distPlayer < 5.0
              : distPlayer < 9.5 && hasLineOfSight(npc.x, npc.z, p.x, p.z, this.colliders);

        if (inRange) {
          npc.pendingAbility = chosen;
          npc.windupTargetX = p.x;
          npc.windupTargetZ = p.z;
          npc.abilityWindup =
            chosen === 'sneeze_shockwave'
              ? 0.95
              : chosen === 'belt_crack'
                ? 0.65
                : 0.58;
          npc.abilityCooldown =
            (chosen === 'sneeze_shockwave' ? 9.0 : 5.8) * diffMul.abilityCooldownMul;

          if (chosen === 'sneeze_shockwave') {
            this.audio.playSneezeWindup();
            this.abilityWarning = 'PAPA IS INHALING! GET BEHIND A WALL!';
            this.abilityWarningTimer = 1.2;
            this.pushDialogue('Papa', 'father', '"AAAH... AAAAAH..." (Take cover!)', 2.0);
          } else if (chosen === 'flying_chappal') {
            this.abilityWarning = 'INCOMING FLYING CHAPPAL! DODGE SIDEWAYS!';
            this.abilityWarningTimer = 1.0;
          } else if (chosen === 'boomerang_roti') {
            this.abilityWarning = 'BOOMERANG ROTI WINDUP! STEP ASIDE!';
            this.abilityWarningTimer = 1.0;
          } else if (chosen === 'belt_crack') {
            this.abilityWarning = 'CARTOON BELT SNAP! BACK UP!';
            this.abilityWarningTimer = 0.9;
          }
          this.animateNpcRig(npc, rig, dt);
          continue;
        }
      }

      // Movement policy per state
      if (npc.state === 'chasing') {
        const spd = spawnDef.chaseSpeed * diffMul.speedMul;
        this.moveNpcToward(npc, npc.targetX, npc.targetZ, spd, dt);

        // Check catch collision (only if player is not hidden or hiding spot was compromised!)
        if (distPlayer < 0.85 && p.posture !== 'hidden') {
          this.triggerCaught(
            npc.role === 'father'
              ? 'Papa grounded you with a 3-hour career lecture!'
              : 'Mummy caught you and confiscated your phone for a month!',
          );
        }
      } else if (npc.state === 'investigating' || npc.state === 'searching') {
        const dTarget = dist2D(npc.x, npc.z, npc.targetX, npc.targetZ);
        if (dTarget > 0.75) {
          this.moveNpcToward(npc, npc.targetX, npc.targetZ, spawnDef.baseSpeed * 1.15 * diffMul.speedMul, dt);
        } else {
          // Look around while searching — and check compromised hiding spot if right beside it!
          npc.facing += Math.sin(this.elapsedTime * 3.5) * dt * 2.2;
          if (
            p.posture === 'hidden' &&
            p.hiddenSpotId &&
            isHidingSpotCompromised(this.spotMemoryHeat, p.hiddenSpotId, this.levelNumber) &&
            distPlayer < 1.9
          ) {
            this.triggerCaught('Mummy remembered your favourite hiding spot and opened the door!');
          }
        }
      } else {
        const speedBoost = npc.state === 'highly_alert' ? 1.15 : 1.0;
        this.patrolWaypoints(
          npc,
          spawnDef.waypoints,
          spawnDef.baseSpeed * speedBoost * diffMul.speedMul,
          dt,
        );
      }

      this.animateNpcRig(npc, rig, dt);
    }

    return highestState;
  }

  private patrolWaypoints(
    npc: NpcRuntime,
    waypoints: Array<{ x: number; z: number }>,
    speed: number,
    dt: number,
  ): void {
    if (waypoints.length === 0) return;
    const wp = waypoints[npc.waypointIndex % waypoints.length];
    const d = dist2D(npc.x, npc.z, wp.x, wp.z);
    if (d < 0.55) {
      npc.vx = 0;
      npc.vz = 0;
      npc.waitTimer -= dt;
      if (npc.waitTimer <= 0) {
        npc.waypointIndex = (npc.waypointIndex + 1) % waypoints.length;
        npc.waitTimer = 0.7 + Math.random() * 1.3;
      }
    } else {
      this.moveNpcToward(npc, wp.x, wp.z, speed, dt);
    }
  }

  private moveNpcToward(
    npc: NpcRuntime,
    tx: number,
    tz: number,
    speed: number,
    dt: number,
  ): void {
    const dx = tx - npc.x;
    const dz = tz - npc.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return;
    const nx = dx / d;
    const nz = dz / d;
    npc.vx = nx * speed;
    npc.vz = nz * speed;

    const resolved = resolveCircleRects(
      npc.x + npc.vx * dt,
      npc.z + npc.vz * dt,
      0.4,
      this.colliders,
    );

    // Simple corner slide if stuck against interior wall
    const moved = dist2D(npc.x, npc.z, resolved.x, resolved.z);
    if (moved < speed * dt * 0.25) {
      const perp = resolveCircleRects(
        npc.x - nz * speed * dt,
        npc.z + nx * speed * dt,
        0.4,
        this.colliders,
      );
      npc.x = perp.x;
      npc.z = perp.z;
    } else {
      npc.x = resolved.x;
      npc.z = resolved.z;
    }
    npc.walkDistance += moved;
    const desiredAngle = Math.atan2(nx, nz);
    npc.facing += angleDiff(npc.facing, desiredAngle) * (1 - Math.exp(-9 * dt));
  }

  private fireNpcAbility(npc: NpcRuntime, type: ProjectileType): void {
    const dx = npc.windupTargetX - npc.x;
    const dz = npc.windupTargetZ - npc.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;

    const id = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let speed = 9.0;
    let maxAge = 2.0;
    let radius = 0.48;

    if (type === 'boomerang_roti') {
      speed = 8.8;
      maxAge = 2.2;
      radius = 0.52;
      this.audio.playRotiWhoosh();
    } else if (type === 'flying_chappal') {
      speed = 11.4;
      maxAge = 1.6;
      radius = 0.5;
      this.audio.playChappalLaunch();
    } else if (type === 'sneeze_shockwave') {
      speed = 0;
      maxAge = 0.75;
      radius = 5.4;
      this.audio.playNuclearSneeze();
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.85);
      this.particles.burst(npc.x, 1.0, npc.z, 28, 0xfde047, 6.2, 1.15, 0.7);
      this.pushDialogue('Papa', 'father', '"ACHOOOOOO!!!" (The windows rattled!)', 3.0);
    } else if (type === 'belt_crack') {
      speed = 0;
      maxAge = 0.5;
      radius = 3.8;
      this.audio.playBeltSnap();
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.65);
      this.particles.burst(npc.x, 1.0, npc.z, 20, 0xf97316, 5.0, 1.0, 0.55);
    }

    const proj: ProjectileRuntime = {
      id,
      type,
      ownerId: npc.id,
      x: npc.x + nx * 0.45,
      z: npc.z + nz * 0.45,
      originX: npc.x,
      originZ: npc.z,
      vx: nx * speed,
      vz: nz * speed,
      age: 0,
      maxAge,
      radius,
      returning: false,
      hitPlayer: false,
      rotation: 0,
    };
    this.projectiles.push(proj);

    const mesh = createProjectileMesh(type);
    mesh.position.set(proj.x, type === 'sneeze_shockwave' || type === 'belt_crack' ? 0.35 : 1.05, proj.z);
    this.scene.add(mesh);
    this.projectileMeshes.set(id, mesh);
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const mesh = this.projectileMeshes.get(pr.id);
      pr.age += dt;

      if (pr.age >= pr.maxAge) {
        if (mesh) this.scene.remove(mesh);
        this.projectileMeshes.delete(pr.id);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (pr.type === 'sneeze_shockwave' || pr.type === 'belt_crack') {
        const progress = pr.age / pr.maxAge;
        const currentRadius = pr.radius * progress;
        if (mesh) {
          mesh.scale.set(currentRadius, 1, currentRadius);
          mesh.position.set(pr.originX, 0.35, pr.originZ);
        }
        if (
          !pr.hitPlayer &&
          p.posture !== 'hidden' &&
          p.invulnTimer <= 0 &&
          dist2D(pr.originX, pr.originZ, p.x, p.z) <= currentRadius &&
          hasLineOfSight(pr.originX, pr.originZ, p.x, p.z, this.colliders)
        ) {
          pr.hitPlayer = true;
          this.onPlayerHitByAbility(pr.type);
        }
        continue;
      }

      // Boomerang Roti curves back to Mother after halfway!
      if (pr.type === 'boomerang_roti' && pr.age > pr.maxAge * 0.48) {
        const owner = this.npcs.find((n) => n.id === pr.ownerId);
        if (owner) {
          const dx = owner.x - pr.x;
          const dz = owner.z - pr.z;
          const d = Math.max(0.01, Math.hypot(dx, dz));
          pr.vx += (dx / d) * 26 * dt;
          pr.vz += (dz / d) * 26 * dt;
          const spd = Math.hypot(pr.vx, pr.vz);
          if (spd > 9.6) {
            pr.vx = (pr.vx / spd) * 9.6;
            pr.vz = (pr.vz / spd) * 9.6;
          }
        }
      }

      // Flying Chappal curves slightly toward player (iconic heat-seeking comedy!)
      if (pr.type === 'flying_chappal' && p.posture !== 'hidden') {
        const dx = p.x - pr.x;
        const dz = p.z - pr.z;
        const d = Math.max(0.01, Math.hypot(dx, dz));
        pr.vx += (dx / d) * 5.2 * dt;
        pr.vz += (dz / d) * 5.2 * dt;
      }

      const nextX = pr.x + pr.vx * dt;
      const nextZ = pr.z + pr.vz * dt;

      // Wall impact check
      if (!hasLineOfSight(pr.x, pr.z, nextX, nextZ, this.colliders)) {
        this.particles.burst(pr.x, 1.0, pr.z, 10, 0xf59e0b, 3.0, 0.7, 0.4);
        if (mesh) this.scene.remove(mesh);
        this.projectileMeshes.delete(pr.id);
        this.projectiles.splice(i, 1);
        continue;
      }

      pr.x = nextX;
      pr.z = nextZ;
      pr.rotation += dt * 16;
      if (mesh) {
        mesh.position.set(pr.x, 1.02, pr.z);
        mesh.rotation.y = pr.rotation;
      }

      // Hit Player check
      if (
        !pr.hitPlayer &&
        p.posture !== 'hidden' &&
        p.invulnTimer <= 0 &&
        dist2D(pr.x, pr.z, p.x, p.z) <= pr.radius + 0.35
      ) {
        pr.hitPlayer = true;
        this.onPlayerHitByAbility(pr.type);
        if (mesh) this.scene.remove(mesh);
        this.projectileMeshes.delete(pr.id);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private onPlayerHitByAbility(type: ProjectileType): void {
    const p = this.player;
    p.hitCount++;
    p.invulnTimer = 1.4;
    this.hitstopTimer = 0.055;
    this.hitFlashTimer = 0.14;
    this.cameraTrauma = Math.max(this.cameraTrauma, 0.8);
    this.audio.playChappalHit();
    this.particles.burst(p.x, 1.2, p.z, 22, 0xfde047, 4.5, 1.0, 0.65);

    if (type === 'boomerang_roti') {
      p.slowTimer = 2.4;
      this.pushDialogue('Ouch!', 'system', 'Bonked by the Boomerang Roti! Movement slowed briefly!', 2.6);
    } else if (type === 'flying_chappal') {
      p.stunTimer = 1.1;
      p.slowTimer = 2.0;
      this.pushDialogue('SLAP-BOING!', 'system', 'Direct hit by the Legendary Flying Chappal! Seeing cartoon stars!', 2.8);
    } else if (type === 'sneeze_shockwave') {
      p.stunTimer = 1.35;
      this.pushDialogue('WHOA!', 'system', 'Stunned by Papa’s Nuclear Sneeze shockwave!', 2.8);
    } else {
      p.stunTimer = 1.25;
      this.pushDialogue('SNAP!', 'system', 'Cartoon Belt shock-arc rattled you! Sprint away!', 2.8);
    }
  }

  private animateNpcRig(npc: NpcRuntime, rig: CharacterRig | undefined, dt: number): void {
    if (!rig) return;
    rig.group.position.set(npc.x, 0, npc.z);
    rig.group.rotation.y = npc.facing;

    const moving = Math.hypot(npc.vx, npc.vz) > 0.15;
    const swing = moving ? Math.sin(npc.walkDistance * 5.0) * 0.52 : 0;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.65;
    rig.rightArm.rotation.x = npc.pendingAbility ? -2.2 : swing * 0.65;
    rig.bodyGroup.position.y = moving ? Math.abs(Math.sin(npc.walkDistance * 5.0)) * 0.05 : 0;

    // Vision cone color & visibility
    if (rig.visionCone && rig.visionMat) {
      const showCone = npc.distractedTimer <= 0 && (npc.role !== 'sibling' || npc.bribeTimer <= 0);
      rig.visionCone.visible = showCone;
      if (npc.state === 'chasing') {
        rig.visionMat.color.setHex(0xef4444);
        rig.visionMat.opacity = 0.28;
      } else if (npc.state === 'suspicious' || npc.state === 'investigating' || npc.state === 'searching') {
        rig.visionMat.color.setHex(0xf97316);
        rig.visionMat.opacity = 0.22;
      } else {
        rig.visionMat.color.setHex(npc.role === 'sibling' ? 0xfbbf24 : 0xeab308);
        rig.visionMat.opacity = 0.14;
      }
    }

    // Overhead status halo
    if (rig.alertHaloMat) {
      if (npc.distractedTimer > 0 || npc.bribeTimer > 0) {
        rig.alertHaloMat.color.setHex(0x22c55e);
        rig.alertHaloMat.opacity = 0.85;
      } else if (npc.state === 'chasing') {
        rig.alertHaloMat.color.setHex(0xef4444);
        rig.alertHaloMat.opacity = 0.95;
      } else if (npc.awareness > 20) {
        rig.alertHaloMat.color.setHex(0xf59e0b);
        rig.alertHaloMat.opacity = 0.8;
      } else {
        rig.alertHaloMat.opacity = 0;
      }
    }

    // Telegraph ground rings / aim line during windup
    if (rig.telegraphRing && rig.telegraphLine) {
      if (npc.pendingAbility) {
        const isRadial =
          npc.pendingAbility === 'sneeze_shockwave' || npc.pendingAbility === 'belt_crack';
        rig.telegraphRing.visible = isRadial;
        rig.telegraphLine.visible = !isRadial;
        if (isRadial) {
          const maxR = npc.pendingAbility === 'sneeze_shockwave' ? 5.2 : 3.6;
          const pulse = 1.2 + (1 - Math.max(0, npc.abilityWindup)) * (maxR - 1.2);
          rig.telegraphRing.scale.set(pulse, pulse, 1);
          (rig.telegraphRing.material as THREE.MeshBasicMaterial).color.setHex(
            npc.pendingAbility === 'sneeze_shockwave' ? 0xfacc15 : 0xf97316,
          );
        }
      } else {
        rig.telegraphRing.visible = false;
        rig.telegraphLine.visible = false;
      }
    }
    void dt;
  }

  private updateCutawayWalls(dt: number): void {
    if (!this.world) return;
    const px = this.player.x;
    const pz = this.player.z;
    const damp = 1 - Math.exp(-9 * dt);

    for (const cw of this.world.cutawayWalls) {
      // Camera is at (+12.5, +16.5, +12.5) relative to player -> walls south (+Z) or east (+X)
      // close to the player obstruct isometric view!
      const dx = cw.rect.x - px;
      const dz = cw.rect.z - pz;
      const obstructsSouth =
        dz > -0.3 &&
        dz < 5.5 &&
        Math.abs(px - cw.rect.x) < cw.rect.w * 0.5 + 2.2;
      const obstructsEast =
        dx > -0.3 &&
        dx < 5.5 &&
        Math.abs(pz - cw.rect.z) < cw.rect.d * 0.5 + 2.2;
      cw.targetOpacity = obstructsSouth || obstructsEast ? 0.18 : 1.0;
      cw.mat.opacity += (cw.targetOpacity - cw.mat.opacity) * damp;
      if (cw.trimMat) {
        cw.trimMat.opacity = cw.mat.opacity;
      }
    }
  }

  private updateCamera(dt: number, highestState: EnemyState): void {
    const damp = 1 - Math.exp(-7.5 * dt);
    this.camTarget.x += (this.player.x - this.camTarget.x) * damp;
    this.camTarget.z += (this.player.z - this.camTarget.z) * damp;
    this.camTarget.y = 0.6;

    const desiredZoom = highestState === 'chasing' ? 1.26 : 1.12;
    this.camZoom += (desiredZoom - this.camZoom) * (1 - Math.exp(-4.5 * dt));

    const shake = this.cameraTrauma * this.cameraTrauma * 0.42;
    const sx = shake > 0.002 ? (Math.random() - 0.5) * shake : 0;
    const sz = shake > 0.002 ? (Math.random() - 0.5) * shake : 0;

    this._lookAt.set(this.camTarget.x + sx, this.camTarget.y, this.camTarget.z + sz);
    this._camPos.copy(this._lookAt).add(ISO_OFFSET);
    this.camera.position.copy(this._camPos);
    this.camera.zoom = this.camZoom;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this._lookAt);
  }

  private emitHudNow(highestStateOverride?: EnemyState): void {
    const p = this.player;
    if (!p) return;

    let alertState: EnemyState = highestStateOverride ?? 'relaxed';
    if (!highestStateOverride) {
      for (const n of this.npcs) {
        if (n.role === 'mother' || n.role === 'father') {
          if (n.state === 'chasing') alertState = 'chasing';
          else if (alertState !== 'chasing' && n.state !== 'relaxed') alertState = n.state;
        }
      }
    }

    const contextAction = this.phase === 'playing' ? this.getNearestContextAction() : null;
    const objectives = this.levelConfig.objectives.map((o) => {
      let done = false;
      if (o.id === 'obj_latch') done = p.deadboltDisabled;
      else if (o.id === 'obj_key') done = p.hasKey || p.hasRope;
      else if (o.id === 'obj_secret') done = p.hasForgedReport;
      return { ...o, done };
    });

    const snapshot: HudSnapshot = {
      phase: this.phase,
      levelNumber: this.levelNumber,
      levelTitle: this.levelConfig.title,
      timeLabel: this.levelConfig.timeLabel,
      elapsedTime: this.elapsedTime,
      stamina: Math.round(p.stamina),
      noiseLevel: Math.round(p.noiseLevel),
      suspicion: Math.round(this.householdSuspicion),
      alertState,
      posture: p.posture,
      currentRoomName: getRoomName(p.currentRoom),
      stunned: p.stunTimer > 0,
      slowed: p.slowTimer > 0,
      inventory: [...p.inventory],
      selectedSlot: p.selectedSlot,
      hasKey: p.hasKey,
      hasRope: p.hasRope,
      deadboltDisabled: p.deadboltDisabled,
      hasForgedReport: p.hasForgedReport,
      objectives,
      prompt: contextAction?.prompt ?? null,
      dialogue: this.activeDialogue,
      bossBanner:
        this.bossBannerTimer > 0 && this.levelConfig.bossIntroTitle
          ? {
              title: this.levelConfig.bossIntroTitle,
              quote: this.levelConfig.bossIntroQuote ?? '',
            }
          : null,
      dangerVignette: alertState === 'chasing' ? 0.85 : alertState === 'suspicious' ? 0.3 : 0,
      abilityWarning: this.abilityWarning,
      minimapPlayer: { x: p.x, z: p.z, facing: p.facing, hidden: p.posture === 'hidden' },
      minimapNpcs: this.npcs.map((n) => ({
        id: n.id,
        role: n.role,
        x: n.x,
        z: n.z,
        state: n.state,
        distracted: n.distractedTimer > 0 || n.bribeTimer > 0,
      })),
      minimapPickups: this.pickups
        .filter((i) => !i.collected)
        .map((i) => ({ x: i.x, z: i.z, type: i.type })),
      minimapExits: this.levelConfig.escapeRoutes.map((er) => ({
        x: er.x,
        z: er.z,
        label: er.label,
        unlocked:
          (!er.requiresKey || p.hasKey) &&
          (!er.requiresRope || p.hasRope) &&
          (!er.requiresDeadboltOff || p.deadboltDisabled),
      })),
      score: Math.round(
        1000 + this.levelNumber * 350 + this.grandparentsRecruited * 150 - p.timesDetected * 120,
      ),
    };

    this.callbacks.onHudUpdate(snapshot);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();
    this.world?.dispose();
    this.particles.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}

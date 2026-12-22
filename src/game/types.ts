export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type DifficultyMode = 'asian' | 'indian_parent';
export type RunMode = 'campaign' | 'speedrun' | 'daily';

export type EnemyState =
  | 'relaxed'
  | 'suspicious'
  | 'investigating'
  | 'searching'
  | 'chasing'
  | 'highly_alert';

export type FamilyRole =
  | 'mother'
  | 'father'
  | 'sibling'
  | 'grandmother'
  | 'grandfather';

export type ItemType =
  | 'cake'
  | 'money'
  | 'grandma_book'
  | 'grandpa_specs'
  | 'house_key'
  | 'balcony_rope'
  | 'report_card'
  | 'red_pen';

export type HidingSpotType = 'cupboard' | 'curtain' | 'under_bed' | 'behind_sofa';

export type DistractionType =
  | 'pressure_cooker'
  | 'tv'
  | 'brass_utensils'
  | 'temple_bell'
  | 'deadbolt_switch';

export type ProjectileType =
  | 'boomerang_roti'
  | 'flying_chappal'
  | 'sneeze_shockwave'
  | 'belt_crack';

export type OutfitId =
  | 'grounded_pajamas'
  | 'party_kurta'
  | 'stealth_hoodie'
  | 'topper_blazer'
  | 'chappal_dodger';

export type AchievementId =
  | 'financial_manipulator'
  | 'grandparent_diplomacy'
  | 'chappal_survivor'
  | 'model_child'
  | 'academic_comeback'
  | 'permission_denied';

export type RoomId =
  | 'living_room'
  | 'kitchen'
  | 'parents_bedroom'
  | 'sibling_bedroom'
  | 'grandparents_room'
  | 'prayer_area'
  | 'corridor'
  | 'balcony'
  | 'staircase';

export interface Vec2 {
  x: number;
  z: number;
}

export interface Rect2D {
  id: string;
  x: number; // center x
  z: number; // center z
  w: number; // width along x
  d: number; // depth along z
  h?: number; // height in 3D
  cutaway?: boolean; // fades when obstructing player
  room?: RoomId;
  blocksVision?: boolean;
  color?: number;
}

export interface RoomZone {
  id: RoomId;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  floorType: 'terrazzo' | 'granite' | 'wood' | 'terracotta' | 'marble';
  wallTint: number;
}

export interface HidingSpotDef {
  id: string;
  type: HidingSpotType;
  label: string;
  x: number;
  z: number;
  facing: number; // radians
  room: RoomId;
}

export interface DistractionDef {
  id: string;
  type: DistractionType;
  label: string;
  x: number;
  z: number;
  noiseRadius: number;
  cooldown: number;
  room: RoomId;
}

export interface PickupDef {
  id: string;
  type: ItemType;
  label: string;
  description: string;
  spawnCandidates: Vec2[];
  room: RoomId;
}

export interface EscapeRouteDef {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  requiresKey?: boolean;
  requiresRope?: boolean;
  requiresDeadboltOff?: boolean;
  isSecretPassage?: boolean;
}

export interface SecretPassageDef {
  id: string;
  label: string;
  from: Vec2;
  to: Vec2;
}

export interface NpcSpawnDef {
  id: string;
  role: FamilyRole;
  name: string;
  x: number;
  z: number;
  waypoints: Vec2[];
  visionRange: number;
  visionAngle: number; // half-angle in radians
  baseSpeed: number;
  chaseSpeed: number;
}

export interface ObjectiveDef {
  id: string;
  label: string;
  optional?: boolean;
}

export interface LevelConfig {
  levelNumber: number; // 1..5
  title: string;
  subtitle: string;
  timeLabel: string;
  ambientSkyColor: number;
  keyLightColor: number;
  keyLightIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  fogColor: number;
  playerSpawn: Vec2;
  playerFacing: number;
  motherAbilities: ProjectileType[];
  fatherAbilities: ProjectileType[];
  hasFather: boolean;
  requiresDeadbolt: boolean;
  bossIntroTitle?: string;
  bossIntroQuote?: string;
  extraObstacles: Rect2D[];
  pickups: PickupDef[];
  escapeRoutes: EscapeRouteDef[];
  secretPassages: SecretPassageDef[];
  npcs: NpcSpawnDef[];
  objectives: ObjectiveDef[];
  hintText: string;
}

export interface PlayerRuntime {
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  stamina: number;
  maxStamina: number;
  noiseLevel: number; // 0..100
  posture: 'standing' | 'crouching' | 'hidden';
  hiddenSpotId: string | null;
  stunTimer: number;
  slowTimer: number;
  invulnTimer: number;
  hitCount: number;
  timesDetected: number;
  inventory: ItemType[];
  selectedSlot: number;
  walkDistance: number;
  currentRoom: RoomId;
  hasKey: boolean;
  hasRope: boolean;
  hasForgedReport: boolean;
  deadboltDisabled: boolean;
}

export interface NpcRuntime {
  id: string;
  role: FamilyRole;
  name: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facing: number;
  state: EnemyState;
  awareness: number; // 0..100
  waypointIndex: number;
  waitTimer: number;
  targetX: number;
  targetZ: number;
  searchTimer: number;
  abilityCooldown: number;
  abilityWindup: number;
  pendingAbility: ProjectileType | null;
  windupTargetX: number;
  windupTargetZ: number;
  distractedTimer: number;
  distractedBy: string | null;
  bribeCount: number;
  bribeTimer: number;
  threatTimer: number;
  questCompleted: boolean;
  walkDistance: number;
  speechText: string;
  speechTimer: number;
}

export interface ProjectileRuntime {
  id: string;
  type: ProjectileType;
  ownerId: string;
  x: number;
  z: number;
  originX: number;
  originZ: number;
  vx: number;
  vz: number;
  age: number;
  maxAge: number;
  radius: number;
  returning: boolean;
  hitPlayer: boolean;
  rotation: number;
}

export interface ActiveDistractionRuntime {
  id: string;
  type: DistractionType;
  x: number;
  z: number;
  activeTimer: number;
  cooldownTimer: number;
}

export interface ActivePickupRuntime {
  id: string;
  type: ItemType;
  label: string;
  x: number;
  z: number;
  collected: boolean;
  noticedMissing?: boolean;
}

export interface DialogueEvent {
  speaker: string;
  role: FamilyRole | 'player' | 'system';
  text: string;
  id: number;
}

export interface InteractPrompt {
  key: string;
  label: string;
  sublabel?: string;
  kind: 'hide' | 'distract' | 'pickup' | 'family' | 'escape' | 'passage' | 'forge';
}

export interface HudSnapshot {
  phase: GamePhase;
  levelNumber: number;
  levelTitle: string;
  timeLabel: string;
  elapsedTime: number;
  stamina: number;
  noiseLevel: number;
  suspicion: number; // 0..100
  alertState: EnemyState;
  posture: 'standing' | 'crouching' | 'hidden';
  currentRoomName: string;
  stunned: boolean;
  slowed: boolean;
  inventory: ItemType[];
  selectedSlot: number;
  hasKey: boolean;
  hasRope: boolean;
  deadboltDisabled: boolean;
  hasForgedReport: boolean;
  objectives: Array<{ id: string; label: string; done: boolean; optional?: boolean }>;
  prompt: InteractPrompt | null;
  dialogue: DialogueEvent | null;
  bossBanner: { title: string; quote: string } | null;
  dangerVignette: number; // 0..1
  abilityWarning: string | null;
  minimapPlayer: { x: number; z: number; facing: number; hidden: boolean };
  minimapNpcs: Array<{
    id: string;
    role: FamilyRole;
    x: number;
    z: number;
    state: EnemyState;
    distracted: boolean;
  }>;
  minimapPickups: Array<{ x: number; z: number; type: ItemType }>;
  minimapExits: Array<{ x: number; z: number; unlocked: boolean; label: string }>;
  score: number;
}

export interface RunSummary {
  victory: boolean;
  levelNumber: number;
  levelTitle: string;
  difficulty: DifficultyMode;
  runMode: RunMode;
  elapsedTime: number;
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  timesDetected: number;
  hitsTaken: number;
  bribesUsed: number;
  grandparentsRecruited: number;
  endingType: 'party_escape' | 'secret_report_card' | 'caught';
  caughtReason?: string;
  newlyUnlockedAchievements: AchievementId[];
  newlyUnlockedOutfits: OutfitId[];
}

export interface LeaderboardEntry {
  id: string;
  levelNumber: number;
  score: number;
  time: number;
  grade: 'S' | 'A' | 'B' | 'C';
  difficulty: DifficultyMode;
  runMode: RunMode;
  date: string;
}

export interface SettingsData {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  graphicsQuality: 'high' | 'balanced';
  touchControls: 'auto' | 'on' | 'off';
}

export interface SaveData {
  highestUnlockedLevel: number;
  completedLevels: number[];
  indianParentModeUnlocked: boolean;
  selectedOutfit: OutfitId;
  unlockedOutfits: OutfitId[];
  achievements: AchievementId[];
  leaderboard: LeaderboardEntry[];
  bestScoreByLevel: Record<number, number>;
  dailyCompletedDate: string | null;
  settings: SettingsData;
}

import { BASE_FURNITURE_COLLIDERS, HOUSE_WALLS } from './levels';
import type {
  AchievementId,
  DifficultyMode,
  EnemyState,
  ItemType,
  LeaderboardEntry,
  OutfitId,
  Rect2D,
  RunMode,
  RunSummary,
  SaveData,
  Vec2,
} from './types';

export const SAVE_STORAGE_KEY = 'permission_denied_indian_escape_v1';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDailySeed(dateStr?: string): { seed: number; dateKey: string; levelNumber: number } {
  const now = dateStr ?? new Date().toISOString().slice(0, 10);
  let hash = 2166136261;
  for (let i = 0; i < now.length; i++) {
    hash ^= now.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const seed = Math.abs(hash) || 1337;
  const levelNumber = (seed % 5) + 1;
  return { seed, dateKey: now, levelNumber };
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function angleDiff(a: number, b: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function dist2D(ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  return Math.hypot(dx, dz);
}

/**
 * Resolves a moving circle (x, z, radius) against axis-aligned rectangular colliders.
 * Pure deterministic collision math used by both player and NPCs.
 */
export function resolveCircleRects(
  x: number,
  z: number,
  radius: number,
  rects: Rect2D[],
): Vec2 {
  let rx = x;
  let rz = z;

  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const halfW = r.w * 0.5;
      const halfD = r.d * 0.5;
      const closestX = clamp(rx, r.x - halfW, r.x + halfW);
      const closestZ = clamp(rz, r.z - halfD, r.z + halfD);
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const d = Math.sqrt(distSq);
          const overlap = radius - d;
          rx += (dx / d) * overlap;
          rz += (dz / d) * overlap;
        } else {
          // Center inside rect — push out along shallowest axis
          const penLeft = Math.abs(rx - (r.x - halfW));
          const penRight = Math.abs(r.x + halfW - rx);
          const penTop = Math.abs(rz - (r.z - halfD));
          const penBot = Math.abs(r.z + halfD - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) rx = r.x - halfW - radius;
          else if (minPen === penRight) rx = r.x + halfW + radius;
          else if (minPen === penTop) rz = r.z - halfD - radius;
          else rz = r.z + halfD + radius;
        }
      }
    }
  }
  return { x: rx, z: rz };
}

/**
 * Segment vs AABB intersection test (slab method) for line-of-sight checks.
 */
export function segmentIntersectsRect(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  rect: Rect2D,
): boolean {
  const minX = rect.x - rect.w * 0.5;
  const maxX = rect.x + rect.w * 0.5;
  const minZ = rect.z - rect.d * 0.5;
  const maxZ = rect.z + rect.d * 0.5;

  const dx = bx - ax;
  const dz = bz - az;

  let tmin = 0;
  let tmax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return false;
  } else {
    let t1 = (minX - ax) / dx;
    let t2 = (maxX - ax) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return false;
  } else {
    let t1 = (minZ - az) / dz;
    let t2 = (maxZ - az) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return false;
  }

  return true;
}

export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  occluders: Rect2D[],
): boolean {
  for (let i = 0; i < occluders.length; i++) {
    const r = occluders[i];
    if (r.blocksVision === false) continue;
    if (segmentIntersectsRect(ax, az, bx, bz, r)) {
      return false;
    }
  }
  return true;
}

export function isPointInVisionCone(
  observerX: number,
  observerZ: number,
  observerFacing: number, // radians: 0 = +Z, PI/2 = +X
  range: number,
  halfAngle: number,
  targetX: number,
  targetZ: number,
  occluders: Rect2D[],
): boolean {
  const dx = targetX - observerX;
  const dz = targetZ - observerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > range) return false;
  if (dist < 0.75) return hasLineOfSight(observerX, observerZ, targetX, targetZ, occluders);

  const angleToTarget = Math.atan2(dx, dz);
  const diff = Math.abs(angleDiff(observerFacing, angleToTarget));
  if (diff > halfAngle) return false;

  return hasLineOfSight(observerX, observerZ, targetX, targetZ, occluders);
}

export function computeNoiseLevel(
  speed: number,
  isSprinting: boolean,
  isCrouching: boolean,
  isHidden: boolean,
): number {
  if (isHidden || speed < 0.15) return 2;
  if (isCrouching) return 14;
  if (isSprinting) return 86;
  return 40;
}

export function getDifficultyMultipliers(difficulty: DifficultyMode) {
  if (difficulty === 'indian_parent') {
    return {
      speedMul: 1.18,
      visionRangeMul: 1.2,
      awarenessGainMul: 1.35,
      abilityCooldownMul: 0.75,
      scoreMul: 1.5,
    };
  }
  return {
    speedMul: 1.0,
    visionRangeMul: 1.0,
    awarenessGainMul: 1.0,
    abilityCooldownMul: 1.0,
    scoreMul: 1.0,
  };
}

/**
 * Computes sibling bribe duration & whether the offered item satisfies escalation.
 * Cake buys 22s (decays slightly per repeat), Money buys 12s (decays per repeat).
 */
export function evaluateSiblingBribe(
  item: ItemType,
  priorBribes: number,
): { accepted: boolean; duration: number; message: string } {
  if (item !== 'cake' && item !== 'money') {
    return {
      accepted: false,
      duration: 0,
      message: 'Chintu: "What will I do with that? Bring cake or ₹500!"',
    };
  }
  if (priorBribes >= 2 && item === 'money') {
    return {
      accepted: false,
      duration: 0,
      message: 'Chintu: "Inflation bro! ₹500 is not enough anymore — bring CAKE!"',
    };
  }
  const baseDuration = item === 'cake' ? 22 : 12;
  const duration = Math.max(7, baseDuration - priorBribes * 3);
  const message =
    item === 'cake'
      ? `Chintu: "Ooh, cake! I saw nothing for ${duration} seconds!"`
      : `Chintu: "Easy ₹500. My mouth is zipped for ${duration} seconds."`;
  return { accepted: true, duration, message };
}

/**
 * Evaluates hiding spot safety when Mummy remembers recently used hiding spots.
 */
export function isHidingSpotCompromised(
  spotMemoryHeat: Record<string, number>,
  spotId: string,
  levelNumber: number,
): boolean {
  const heat = spotMemoryHeat[spotId] ?? 0;
  const threshold = levelNumber >= 3 ? 2 : 3;
  return heat >= threshold;
}

/**
 * Computes next enemy FSM state from awareness & household suspicion.
 */
export function deriveEnemyState(
  currentState: EnemyState,
  awareness: number,
  householdSuspicion: number,
  hasTargetNoise: boolean,
  searchTimer: number,
): EnemyState {
  if (awareness >= 95) return 'chasing';
  if (currentState === 'chasing' && awareness >= 35) return 'chasing';
  if (searchTimer > 0) return 'searching';
  if (hasTargetNoise && awareness >= 25) return 'investigating';
  if (awareness >= 40) return 'suspicious';
  if (householdSuspicion >= 65) return 'highly_alert';
  return 'relaxed';
}

export function calculateScoreAndGrade(params: {
  levelNumber: number;
  elapsedTime: number;
  timesDetected: number;
  hitsTaken: number;
  difficulty: DifficultyMode;
  secretEnding: boolean;
  grandparentsRecruited: number;
}): { score: number; grade: 'S' | 'A' | 'B' | 'C' } {
  const mult = getDifficultyMultipliers(params.difficulty).scoreMul;
  const base = 1000 + params.levelNumber * 350;
  const timeBonus = Math.max(0, Math.round((180 - params.elapsedTime) * 6));
  const stealthBonus = params.timesDetected === 0 ? 600 : 0;
  const noHitBonus = params.hitsTaken === 0 ? 350 : 0;
  const familyBonus = params.grandparentsRecruited * 150;
  const secretBonus = params.secretEnding ? 750 : 0;
  const penalties = params.timesDetected * 160 + params.hitsTaken * 180;

  const score = Math.max(
    100,
    Math.round(
      (base + timeBonus + stealthBonus + noHitBonus + familyBonus + secretBonus - penalties) *
        mult,
    ),
  );

  let grade: 'S' | 'A' | 'B' | 'C' = 'C';
  if (score >= 2400 && params.timesDetected === 0 && params.hitsTaken === 0) grade = 'S';
  else if (score >= 1900) grade = 'A';
  else if (score >= 1350) grade = 'B';

  return { score, grade };
}

export function evaluateAchievements(params: {
  victory: boolean;
  levelNumber: number;
  timesDetected: number;
  hitsTaken: number;
  bribesUsed: number;
  grandparentsRecruited: number;
  secretEnding: boolean;
  existing: AchievementId[];
}): AchievementId[] {
  const unlocked = new Set<AchievementId>(params.existing);
  const newly: AchievementId[] = [];

  const grant = (id: AchievementId) => {
    if (!unlocked.has(id)) {
      unlocked.add(id);
      newly.push(id);
    }
  };

  if (params.bribesUsed > 0) grant('financial_manipulator');
  if (params.grandparentsRecruited >= 2) grant('grandparent_diplomacy');
  if (params.victory && params.levelNumber >= 3 && params.hitsTaken === 0) {
    grant('chappal_survivor');
  }
  if (params.victory && params.timesDetected === 0) grant('model_child');
  if (params.victory && params.secretEnding) grant('academic_comeback');
  if (params.victory && params.levelNumber >= 5) grant('permission_denied');

  return newly;
}

export function evaluateOutfitUnlocks(params: {
  completedLevels: number[];
  achievements: AchievementId[];
  existing: OutfitId[];
}): OutfitId[] {
  const have = new Set<OutfitId>(params.existing);
  const newly: OutfitId[] = [];
  const grant = (id: OutfitId) => {
    if (!have.has(id)) {
      have.add(id);
      newly.push(id);
    }
  };

  if (params.completedLevels.includes(1)) grant('party_kurta');
  if (params.achievements.includes('model_child')) grant('stealth_hoodie');
  if (params.achievements.includes('academic_comeback')) grant('topper_blazer');
  if (params.completedLevels.includes(5)) grant('chappal_dodger');

  return newly;
}

export function createDefaultSave(): SaveData {
  return {
    highestUnlockedLevel: 1,
    completedLevels: [],
    indianParentModeUnlocked: false,
    selectedOutfit: 'grounded_pajamas',
    unlockedOutfits: ['grounded_pajamas'],
    achievements: [],
    leaderboard: [],
    bestScoreByLevel: {},
    dailyCompletedDate: null,
    settings: {
      masterVolume: 0.8,
      musicVolume: 0.65,
      sfxVolume: 0.85,
      muted: false,
      graphicsQuality: 'high',
      touchControls: 'auto',
    },
  };
}

export function loadSaveData(): SaveData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createDefaultSave();
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSave();
    return {
      ...def,
      ...parsed,
      settings: { ...def.settings, ...(parsed.settings ?? {}) },
      unlockedOutfits: Array.from(
        new Set<OutfitId>(['grounded_pajamas', ...(parsed.unlockedOutfits ?? [])]),
      ),
      achievements: parsed.achievements ?? [],
      completedLevels: parsed.completedLevels ?? [],
      leaderboard: parsed.leaderboard ?? [],
      bestScoreByLevel: parsed.bestScoreByLevel ?? {},
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSaveData(save: SaveData): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(save));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function applyRunToSave(save: SaveData, summary: RunSummary): SaveData {
  const nextCompleted = summary.victory
    ? Array.from(new Set([...save.completedLevels, summary.levelNumber]))
    : [...save.completedLevels];

  const highestUnlockedLevel = summary.victory
    ? Math.min(5, Math.max(save.highestUnlockedLevel, summary.levelNumber + 1))
    : save.highestUnlockedLevel;

  const achievements = Array.from(
    new Set<AchievementId>([...save.achievements, ...summary.newlyUnlockedAchievements]),
  );

  const newlyOutfits = evaluateOutfitUnlocks({
    completedLevels: nextCompleted,
    achievements,
    existing: save.unlockedOutfits,
  });

  const unlockedOutfits = Array.from(
    new Set<OutfitId>([...save.unlockedOutfits, ...newlyOutfits]),
  );

  const indianParentModeUnlocked =
    save.indianParentModeUnlocked || nextCompleted.includes(5);

  const bestScoreByLevel = { ...save.bestScoreByLevel };
  if (summary.victory) {
    bestScoreByLevel[summary.levelNumber] = Math.max(
      bestScoreByLevel[summary.levelNumber] ?? 0,
      summary.score,
    );
  }

  let leaderboard: LeaderboardEntry[] = [...save.leaderboard];
  if (summary.victory) {
    leaderboard.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      levelNumber: summary.levelNumber,
      score: summary.score,
      time: Math.round(summary.elapsedTime * 10) / 10,
      grade: summary.grade,
      difficulty: summary.difficulty,
      runMode: summary.runMode,
      date: new Date().toISOString().slice(0, 10),
    });
    leaderboard = leaderboard.sort((a, b) => b.score - a.score).slice(0, 15);
  }

  const dailyCompletedDate =
    summary.victory && summary.runMode === 'daily'
      ? getDailySeed().dateKey
      : save.dailyCompletedDate;

  return {
    ...save,
    highestUnlockedLevel,
    completedLevels: nextCompleted,
    indianParentModeUnlocked,
    unlockedOutfits,
    achievements,
    leaderboard,
    bestScoreByLevel,
    dailyCompletedDate,
  };
}

export function getLevelColliders(extraObstacles: Rect2D[]): Rect2D[] {
  return [...HOUSE_WALLS, ...BASE_FURNITURE_COLLIDERS, ...extraObstacles];
}

export function canForgeReportCard(inventory: ItemType[]): boolean {
  return inventory.includes('report_card') && inventory.includes('red_pen');
}

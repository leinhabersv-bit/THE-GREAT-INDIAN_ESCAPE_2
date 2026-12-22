import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRunToSave,
  calculateScoreAndGrade,
  canForgeReportCard,
  createDefaultSave,
  deriveEnemyState,
  evaluateAchievements,
  evaluateSiblingBribe,
  getDailySeed,
  getLevelColliders,
  hasLineOfSight,
  isHidingSpotCompromised,
  isPointInVisionCone,
  mulberry32,
  resolveCircleRects,
} from './rules';
import { LEVELS } from './levels';
import type { Rect2D, RunSummary } from './types';

test('deterministic PRNG and daily seed produce repeatable results', () => {
  const rngA = mulberry32(42);
  const rngB = mulberry32(42);
  assert.equal(rngA(), rngB());
  assert.equal(rngA(), rngB());

  const d1 = getDailySeed('2026-12-22');
  const d2 = getDailySeed('2026-12-22');
  assert.deepEqual(d1, d2);
  assert.ok(d1.levelNumber >= 1 && d1.levelNumber <= 5);
});

test('circle-vs-rect collision pushes actor cleanly outside wall', () => {
  const wall: Rect2D = { id: 'w', x: 0, z: 0, w: 2, d: 2, blocksVision: true };
  const resolved = resolveCircleRects(1.1, 0, 0.45, [wall]);
  assert.ok(resolved.x >= 1.44, `Expected x >= 1.44, got ${resolved.x}`);
});

test('line of sight and vision cone respect wall occlusion', () => {
  const wall: Rect2D = { id: 'w', x: 0, z: 2, w: 4, d: 0.4, blocksVision: true };
  assert.equal(hasLineOfSight(0, 0, 0, 4, [wall]), false);
  assert.equal(hasLineOfSight(0, 0, 3, 0, [wall]), true);

  // Facing +Z (0 rad)
  assert.equal(isPointInVisionCone(0, 0, 0, 6, 0.7, 0, 4, []), true);
  assert.equal(isPointInVisionCone(0, 0, 0, 6, 0.7, 0, 4, [wall]), false);
  assert.equal(isPointInVisionCone(0, 0, 0, 6, 0.7, 0, -4, []), false);
});

test('every level spawns player in open non-colliding space', () => {
  for (const lvl of LEVELS) {
    const colliders = getLevelColliders(lvl.extraObstacles);
    const resolved = resolveCircleRects(
      lvl.playerSpawn.x,
      lvl.playerSpawn.z,
      0.42,
      colliders,
    );
    const drift = Math.hypot(
      resolved.x - lvl.playerSpawn.x,
      resolved.z - lvl.playerSpawn.z,
    );
    assert.ok(
      drift < 0.05,
      `Level ${lvl.levelNumber} spawn overlaps collider by ${drift.toFixed(3)}m`,
    );
  }
});

test('sibling bribery escalates and rewards cake longer than money', () => {
  const cake1 = evaluateSiblingBribe('cake', 0);
  const money1 = evaluateSiblingBribe('money', 0);
  assert.equal(cake1.accepted, true);
  assert.equal(money1.accepted, true);
  assert.ok(cake1.duration > money1.duration);

  const moneyEscalated = evaluateSiblingBribe('money', 2);
  assert.equal(moneyEscalated.accepted, false);

  const invalid = evaluateSiblingBribe('house_key', 0);
  assert.equal(invalid.accepted, false);
});

test('hiding spot memory punishes repeated reuse faster in later levels', () => {
  assert.equal(isHidingSpotCompromised({ s1: 1 }, 's1', 1), false);
  assert.equal(isHidingSpotCompromised({ s1: 2 }, 's1', 1), false);
  assert.equal(isHidingSpotCompromised({ s1: 2 }, 's1', 3), true);
  assert.equal(isHidingSpotCompromised({ s1: 3 }, 's1', 1), true);
});

test('enemy FSM transitions across all 6 distinct states', () => {
  assert.equal(deriveEnemyState('relaxed', 0, 10, false, 0), 'relaxed');
  assert.equal(deriveEnemyState('relaxed', 0, 70, false, 0), 'highly_alert');
  assert.equal(deriveEnemyState('relaxed', 45, 20, false, 0), 'suspicious');
  assert.equal(deriveEnemyState('relaxed', 30, 20, true, 0), 'investigating');
  assert.equal(deriveEnemyState('investigating', 30, 20, false, 3), 'searching');
  assert.equal(deriveEnemyState('suspicious', 98, 40, false, 0), 'chasing');
});

test('report card forgery, scoring, achievements, and save progression work', () => {
  assert.equal(canForgeReportCard(['report_card']), false);
  assert.equal(canForgeReportCard(['report_card', 'red_pen']), true);

  const { score, grade } = calculateScoreAndGrade({
    levelNumber: 5,
    elapsedTime: 75,
    timesDetected: 0,
    hitsTaken: 0,
    difficulty: 'asian',
    secretEnding: true,
    grandparentsRecruited: 2,
  });
  assert.equal(grade, 'S');
  assert.ok(score > 3000);

  const ach = evaluateAchievements({
    victory: true,
    levelNumber: 5,
    timesDetected: 0,
    hitsTaken: 0,
    bribesUsed: 1,
    grandparentsRecruited: 2,
    secretEnding: true,
    existing: [],
  });
  assert.equal(ach.length, 6);

  const save = createDefaultSave();
  const summary: RunSummary = {
    victory: true,
    levelNumber: 5,
    levelTitle: 'The Final Permission',
    difficulty: 'asian',
    runMode: 'campaign',
    elapsedTime: 75,
    score,
    grade,
    timesDetected: 0,
    hitsTaken: 0,
    bribesUsed: 1,
    grandparentsRecruited: 2,
    endingType: 'secret_report_card',
    newlyUnlockedAchievements: ach,
    newlyUnlockedOutfits: [],
  };
  const nextSave = applyRunToSave(save, summary);
  assert.equal(nextSave.indianParentModeUnlocked, true);
  assert.ok(nextSave.unlockedOutfits.includes('topper_blazer'));
  assert.ok(nextSave.unlockedOutfits.includes('chappal_dodger'));
  assert.equal(nextSave.leaderboard.length, 1);
});

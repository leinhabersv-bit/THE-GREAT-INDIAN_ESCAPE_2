import { Award, Check, Lock, Trophy, X } from 'lucide-react';
import { ACHIEVEMENTS, LEVELS, OUTFITS } from '../game/levels';
import { getDailySeed } from '../game/rules';
import type {
  DifficultyMode,
  OutfitId,
  RunMode,
  RunSummary,
  SaveData,
  SettingsData,
} from '../game/types';

interface PauseModalProps {
  settings: SettingsData;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onUpdateSettings: (next: SettingsData) => void;
}

export function PauseModal({
  settings,
  onResume,
  onRestart,
  onReturnTitle,
  onUpdateSettings,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
        className="w-full max-w-md rounded-xl bg-[#1A120C] border border-[#D4A13E]/45 p-6 shadow-2xl text-[#F6ECDA]"
      >
        <h2 className="font-display font-extrabold text-2xl text-[#F6ECDA]">Game Paused</h2>
        <p className="text-xs text-[#C7B296] mt-1">
          Take a breather before Mummy checks the cupboard.
        </p>

        {/* Audio & Graphics Settings */}
        <div className="mt-5 space-y-3.5 border-y border-[#D4A13E]/20 py-4">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="master-vol" className="text-[#EADBC5]">Master Volume</label>
              <span className="font-mono-tabular text-[#C7B296]">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input
              id="master-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) =>
                onUpdateSettings({ ...settings, masterVolume: parseFloat(e.target.value), muted: false })
              }
              className="w-full accent-[#E88B23]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="music-vol" className="text-[#EADBC5]">Music</label>
                <span className="font-mono-tabular text-[#C7B296]">
                  {Math.round(settings.musicVolume * 100)}%
                </span>
              </div>
              <input
                id="music-vol"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, musicVolume: parseFloat(e.target.value) })
                }
                className="w-full accent-[#E88B23]"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="sfx-vol" className="text-[#EADBC5]">SFX</label>
                <span className="font-mono-tabular text-[#C7B296]">
                  {Math.round(settings.sfxVolume * 100)}%
                </span>
              </div>
              <input
                id="sfx-vol"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, sfxVolume: parseFloat(e.target.value) })
                }
                className="w-full accent-[#E88B23]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-[#EADBC5]">Graphics Quality</span>
            <div className="flex gap-1 bg-[#281C14] p-1 rounded-lg">
              {(['high', 'balanced'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, graphicsQuality: q })}
                  className={`px-2.5 py-1 text-xs rounded capitalize cursor-pointer ${
                    settings.graphicsQuality === q
                      ? 'bg-[#E88B23] text-[#1A100A] font-semibold'
                      : 'text-[#C7B296]'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-[#EADBC5]">Touch Controls</span>
            <div className="flex gap-1 bg-[#281C14] p-1 rounded-lg">
              {(['auto', 'on', 'off'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, touchControls: mode })}
                  className={`px-2.5 py-1 text-xs rounded capitalize cursor-pointer ${
                    settings.touchControls === mode
                      ? 'bg-[#E88B23] text-[#1A100A] font-semibold'
                      : 'text-[#C7B296]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-lg bg-[#E88B23] hover:bg-[#F59E0B] text-[#1A100A] font-display font-bold text-sm cursor-pointer transition-colors"
          >
            Resume Escape
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="py-2.5 rounded-lg bg-[#2A1D15] hover:bg-[#38271C] border border-[#D4A13E]/30 text-[#F6ECDA] font-semibold text-sm cursor-pointer"
            >
              Restart Level
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="py-2.5 rounded-lg bg-[#221711] hover:bg-[#312219] border border-[#D4A13E]/25 text-[#DFCBB0] font-semibold text-sm cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface EndRunModalProps {
  summary: RunSummary;
  onNextLevel: () => void;
  onReplay: () => void;
  onReturnTitle: () => void;
}

export function EndRunModal({
  summary,
  onNextLevel,
  onReplay,
  onReturnTitle,
}: EndRunModalProps) {
  const isSecret = summary.endingType === 'secret_report_card';
  const hasNext = summary.victory && summary.levelNumber < 5 && summary.runMode !== 'daily';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={summary.victory ? 'Escape Successful' : 'Grounded'}
        className="w-full max-w-lg rounded-xl bg-[#1A120C] border border-[#D4A13E]/50 p-6 shadow-2xl text-[#F6ECDA]"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#F0B14B]">
              Level {summary.levelNumber} · {summary.levelTitle}
            </div>
            <h2 className="font-display font-extrabold text-3xl mt-1">
              {summary.victory
                ? isSecret
                  ? 'Academic Comeback!'
                  : summary.levelNumber === 5
                    ? 'Party Arrival: Legend!'
                    : 'Permission Bypassed!'
                : 'Permission Denied!'}
            </h2>
          </div>

          {summary.victory && (
            <div className="w-14 h-14 rounded-lg border-2 border-[#E88B23] bg-[#2D1D10] flex flex-col items-center justify-center shrink-0">
              <span className="text-[10px] uppercase text-[#C7B296]">Grade</span>
              <span className="font-display font-extrabold text-2xl leading-none text-[#FDE047]">
                {summary.grade}
              </span>
            </div>
          )}
        </div>

        <p className="text-sm text-[#DFCBB0] mt-2 leading-relaxed">
          {summary.victory
            ? isSecret
              ? 'You forged 23/100 into 93/100 and slipped straight into the DJ party. Sharma Ji’s son is speechless!'
              : summary.levelNumber === 5
                ? 'You dodged the Flying Chappal, survived Papa’s Nuclear Sneeze and Cartoon Belt, and made it to the party in style!'
                : 'You made it out of the house clean and hit the night air before anyone locked the gate!'
            : summary.caughtReason ?? 'Grounded! Back to solving 50 trigonometry problems.'}
        </p>

        {/* 3 Clean Tabular Stat Tiles */}
        <div className="mt-5 grid grid-cols-3 gap-3">
          <div className="rounded-lg bg-[#241912] border border-[#D4A13E]/20 p-3">
            <div className="text-[11px] text-[#B89F80]">Time</div>
            <div className="font-mono-tabular font-bold text-lg text-[#F6ECDA]">
              {summary.elapsedTime.toFixed(1)}s
            </div>
          </div>
          <div className="rounded-lg bg-[#241912] border border-[#D4A13E]/20 p-3">
            <div className="text-[11px] text-[#B89F80]">Score</div>
            <div className="font-mono-tabular font-bold text-lg text-[#F0B14B]">
              {summary.score}
            </div>
          </div>
          <div className="rounded-lg bg-[#241912] border border-[#D4A13E]/20 p-3">
            <div className="text-[11px] text-[#B89F80]">Detections / Hits</div>
            <div className="font-mono-tabular font-bold text-lg text-[#F6ECDA]">
              {summary.timesDetected} / {summary.hitsTaken}
            </div>
          </div>
        </div>

        {/* Newly Unlocked Achievements */}
        {summary.newlyUnlockedAchievements.length > 0 && (
          <div className="mt-4 rounded-lg bg-[#251E12] border border-[#F59E0B]/40 p-3">
            <div className="text-xs font-semibold text-[#FDE047] mb-1">
              Achievements Unlocked
            </div>
            <div className="text-xs text-[#F6ECDA]">
              {summary.newlyUnlockedAchievements
                .map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.title ?? id)
                .join(' · ')}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2.5">
          {hasNext ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="flex-1 py-3 px-5 rounded-lg bg-[#E88B23] hover:bg-[#F59E0B] text-[#1A100A] font-display font-bold text-sm cursor-pointer whitespace-nowrap"
            >
              Next Level ({summary.levelNumber + 1})
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onReplay}
              className="flex-1 py-3 px-5 rounded-lg bg-[#D93838] hover:bg-[#E84747] text-[#FFF8EE] font-display font-bold text-sm cursor-pointer whitespace-nowrap"
            >
              {summary.victory ? 'Play Again' : 'Try Again'}
            </button>
          )}

          {hasNext && (
            <button
              type="button"
              onClick={onReplay}
              className="py-3 px-4 rounded-lg bg-[#2A1D15] hover:bg-[#38271C] border border-[#D4A13E]/30 text-[#F6ECDA] font-semibold text-sm cursor-pointer whitespace-nowrap"
            >
              Replay
            </button>
          )}

          <button
            type="button"
            onClick={onReturnTitle}
            className="py-3 px-4 rounded-lg bg-[#221711] hover:bg-[#312219] border border-[#D4A13E]/25 text-[#DFCBB0] font-semibold text-sm cursor-pointer whitespace-nowrap"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface HubModalProps {
  tab: 'levels' | 'outfits' | 'achievements' | 'leaderboard';
  save: SaveData;
  selectedLevel: number;
  difficulty: DifficultyMode;
  runMode: RunMode;
  onChangeTab: (t: 'levels' | 'outfits' | 'achievements' | 'leaderboard') => void;
  onSelectLevel: (lvl: number) => void;
  onSelectDifficulty: (d: DifficultyMode) => void;
  onSelectRunMode: (m: RunMode) => void;
  onEquipOutfit: (id: OutfitId) => void;
  onPlaySelected: () => void;
  onClose: () => void;
}

export function HubModal({
  tab,
  save,
  selectedLevel,
  difficulty,
  runMode,
  onChangeTab,
  onSelectLevel,
  onSelectDifficulty,
  onSelectRunMode,
  onEquipOutfit,
  onPlaySelected,
  onClose,
}: HubModalProps) {
  const daily = getDailySeed();

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Game Hub"
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-xl bg-[#1A120C] border border-[#D4A13E]/45 shadow-2xl text-[#F6ECDA] overflow-hidden"
      >
        {/* Header & Segmented Tabs */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#D4A13E]/20">
          <div className="flex items-center gap-1 bg-[#261B13] p-1 rounded-lg overflow-x-auto">
            {(
              [
                ['levels', 'Levels & Modes'],
                ['outfits', 'Outfits'],
                ['achievements', 'Achievements'],
                ['leaderboard', 'Leaderboard'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangeTab(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  tab === key
                    ? 'bg-[#E88B23] text-[#1A100A]'
                    : 'text-[#C7B296] hover:text-[#F6ECDA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-label="Close Hub"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-[#261B13] hover:bg-[#36271C] flex items-center justify-center text-[#EADBC5] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'levels' && (
            <>
              {/* Difficulty & Run Mode Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#241912] border border-[#D4A13E]/20 p-3">
                  <div className="text-xs font-semibold text-[#C7B296] mb-2">Difficulty</div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectDifficulty('asian')}
                      className={`flex-1 py-2 px-2.5 rounded text-xs font-semibold cursor-pointer ${
                        difficulty === 'asian'
                          ? 'bg-[#E88B23] text-[#1A100A]'
                          : 'bg-[#1A120C] text-[#DFCBB0]'
                      }`}
                    >
                      Asian Difficulty
                    </button>
                    <button
                      type="button"
                      disabled={!save.indianParentModeUnlocked}
                      onClick={() => onSelectDifficulty('indian_parent')}
                      className={`flex-1 py-2 px-2.5 rounded text-xs font-semibold flex items-center justify-center gap-1 ${
                        !save.indianParentModeUnlocked
                          ? 'bg-[#18110C] text-[#7D6B58] cursor-not-allowed'
                          : difficulty === 'indian_parent'
                            ? 'bg-[#D93838] text-[#FFF8EE] cursor-pointer'
                            : 'bg-[#1A120C] text-[#DFCBB0] cursor-pointer'
                      }`}
                    >
                      {!save.indianParentModeUnlocked && <Lock className="w-3 h-3" />}
                      Indian Parent
                    </button>
                  </div>
                </div>

                <div className="rounded-lg bg-[#241912] border border-[#D4A13E]/20 p-3">
                  <div className="text-xs font-semibold text-[#C7B296] mb-2">Run Mode</div>
                  <div className="flex gap-1.5">
                    {(
                      [
                        ['campaign', 'Story'],
                        ['speedrun', 'Speedrun'],
                        ['daily', 'Daily'],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onSelectRunMode(m)}
                        className={`flex-1 py-2 px-2 rounded text-xs font-semibold cursor-pointer ${
                          runMode === m
                            ? 'bg-[#176B6B] text-white'
                            : 'bg-[#1A120C] text-[#DFCBB0]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {runMode === 'daily' ? (
                <div className="rounded-lg bg-[#261B13] border border-[#F59E0B]/40 p-4">
                  <div className="text-xs font-mono-tabular text-[#F0B14B]">
                    Daily Escape Challenge · {daily.dateKey}
                  </div>
                  <div className="font-display font-bold text-lg mt-1">
                    Level {daily.levelNumber}: {LEVELS[daily.levelNumber - 1].title}
                  </div>
                  <p className="text-xs text-[#DFCBB0] mt-1">
                    Fixed daily item randomization seed.{' '}
                    {save.dailyCompletedDate === daily.dateKey
                      ? 'Completed today!'
                      : 'Beat today’s layout to claim the Daily Escape record.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {LEVELS.map((lvl) => {
                    const locked = lvl.levelNumber > save.highestUnlockedLevel;
                    const cleared = save.completedLevels.includes(lvl.levelNumber);
                    const active = selectedLevel === lvl.levelNumber;
                    return (
                      <button
                        key={lvl.levelNumber}
                        type="button"
                        disabled={locked}
                        onClick={() => onSelectLevel(lvl.levelNumber)}
                        className={`w-full text-left rounded-lg p-3.5 border transition-colors flex items-center justify-between gap-3 ${
                          locked
                            ? 'bg-[#18110C] border-[#3A2B20]/40 text-[#7D6B58] cursor-not-allowed'
                            : active
                              ? 'bg-[#2E2016] border-[#F59E0B] text-[#FFF8EE] cursor-pointer'
                              : 'bg-[#221711] border-[#D4A13E]/20 hover:border-[#D4A13E]/50 text-[#EADBC5] cursor-pointer'
                        }`}
                      >
                        <div>
                          <div className="font-display font-bold text-sm">
                            Level {lvl.levelNumber}: {lvl.title}
                          </div>
                          <div className="text-xs opacity-80 mt-0.5">{lvl.subtitle}</div>
                        </div>
                        <div className="shrink-0 text-right font-mono-tabular text-xs">
                          {locked ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="w-3.5 h-3.5" /> Locked
                            </span>
                          ) : cleared ? (
                            <span className="text-[#4ADE80] font-semibold">
                              Best {save.bestScoreByLevel[lvl.levelNumber] ?? 0}
                            </span>
                          ) : (
                            <span className="text-[#F0B14B]">Unlocked</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'outfits' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {OUTFITS.map((o) => {
                const unlocked = save.unlockedOutfits.includes(o.id);
                const equipped = save.selectedOutfit === o.id;
                return (
                  <div
                    key={o.id}
                    className={`rounded-lg p-4 border ${
                      equipped
                        ? 'bg-[#2E2016] border-[#F59E0B]'
                        : 'bg-[#221711] border-[#D4A13E]/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-5 h-5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: o.swatchHex }}
                        />
                        <span className="font-display font-bold text-sm">{o.name}</span>
                      </div>
                      {equipped && <Check className="w-4 h-4 text-[#4ADE80]" />}
                    </div>
                    <p className="text-xs text-[#C7B296] mt-1.5">{o.tagline}</p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] text-[#9E856A]">{o.unlockRequirement}</span>
                      <button
                        type="button"
                        disabled={!unlocked || equipped}
                        onClick={() => onEquipOutfit(o.id)}
                        className={`px-3 py-1 rounded text-xs font-semibold ${
                          equipped
                            ? 'bg-[#14532D] text-[#DCFCE7]'
                            : unlocked
                              ? 'bg-[#E88B23] text-[#1A100A] cursor-pointer'
                              : 'bg-[#18110C] text-[#6B5A49] cursor-not-allowed'
                        }`}
                      >
                        {equipped ? 'Equipped' : unlocked ? 'Equip' : 'Locked'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ACHIEVEMENTS.map((a) => {
                const done = save.achievements.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className={`rounded-lg p-3.5 border flex items-start gap-3 ${
                      done
                        ? 'bg-[#281E12] border-[#F59E0B]/60'
                        : 'bg-[#1F1610] border-[#D4A13E]/15 opacity-75'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        done ? 'bg-[#E88B23] text-[#1A100A]' : 'bg-[#2B1F17] text-[#8A7560]'
                      }`}
                    >
                      <Award className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-display font-bold text-sm">{a.title}</div>
                      <div className="text-xs text-[#C7B296] mt-0.5">{a.description}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'leaderboard' && (
            <div>
              {save.leaderboard.length === 0 ? (
                <div className="text-center py-10 text-sm text-[#B89F80]">
                  <Trophy className="w-8 h-8 mx-auto mb-2 text-[#D4A13E]/60" />
                  Complete an escape to record your score on the local leaderboard.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D4A13E]/25 text-[#B89F80]">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Level</th>
                      <th className="py-2 pr-2">Mode</th>
                      <th className="py-2 pr-2 text-right">Time</th>
                      <th className="py-2 pr-2 text-right">Score</th>
                      <th className="py-2 text-right">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {save.leaderboard.map((row, i) => (
                      <tr key={row.id} className="border-b border-[#D4A13E]/10">
                        <td className="py-2 pr-2 font-mono-tabular text-[#9E856A]">{i + 1}</td>
                        <td className="py-2 pr-2 font-semibold">Level {row.levelNumber}</td>
                        <td className="py-2 pr-2 text-[#C7B296] capitalize">
                          {row.difficulty === 'indian_parent' ? 'Indian Parent' : row.runMode}
                        </td>
                        <td className="py-2 pr-2 text-right font-mono-tabular">{row.time.toFixed(1)}s</td>
                        <td className="py-2 pr-2 text-right font-mono-tabular text-[#F0B14B] font-semibold">
                          {row.score}
                        </td>
                        <td className="py-2 text-right font-display font-bold text-[#FDE047]">
                          {row.grade}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="px-5 py-3.5 border-t border-[#D4A13E]/20 flex justify-end gap-2.5 bg-[#160F0A]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#261B13] text-[#DFCBB0] text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onPlaySelected}
            className="px-5 py-2 rounded-lg bg-[#D93838] hover:bg-[#E84747] text-[#FFF8EE] font-display font-bold text-xs cursor-pointer"
          >
            Launch Escape
          </button>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { EndRunModal, HubModal, PauseModal } from './components/Modals';
import { TitleOverlay } from './components/TitleOverlay';
import { IndianEscapeEngine } from './game/engine';
import { applyRunToSave, loadSaveData, persistSaveData } from './game/rules';
import type {
  DifficultyMode,
  GamePhase,
  HudSnapshot,
  OutfitId,
  RunMode,
  RunSummary,
  SaveData,
  SettingsData,
} from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IndianEscapeEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [phase, setPhase] = useState<GamePhase>('title');
  const [selectedLevel, setSelectedLevel] = useState<number>(() => {
    const s = loadSaveData();
    return Math.min(5, Math.max(1, s.highestUnlockedLevel));
  });
  const [difficulty, setDifficulty] = useState<DifficultyMode>('asian');
  const [runMode, setRunMode] = useState<RunMode>('campaign');
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [hubTab, setHubTab] = useState<
    'levels' | 'outfits' | 'achievements' | 'leaderboard' | null
  >(null);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 860 : false,
  );

  // Sync viewport width for auto touch controls
  useEffect(() => {
    const onResize = () => setIsCompactViewport(window.innerWidth < 860);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleUpdateSettings = useCallback((next: SettingsData) => {
    setSave((prev) => {
      const updated = { ...prev, settings: next };
      persistSaveData(updated);
      return updated;
    });
    engineRef.current?.updateSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    const cur = saveRef.current.settings;
    handleUpdateSettings({ ...cur, muted: !cur.muted });
  }, [handleUpdateSettings]);

  // Global Mute [M] listener
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleToggleMute]);

  // Mount Three.js Engine ONCE (isolated from React HUD re-renders!)
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    document.body.dataset.state = 'title';

    const engine = new IndianEscapeEngine(
      mount,
      saveRef.current.settings,
      saveRef.current.selectedOutfit,
      saveRef.current.achievements,
      {
        onHudUpdate: (snap) => setHud(snap),
        onPhaseChange: (nextPhase) => {
          setPhase(nextPhase);
          if (nextPhase === 'playing') {
            setHubTab(null);
            setRunSummary(null);
          }
        },
        onRunEnd: (summary) => {
          setRunSummary(summary);
          setSave((prev) => {
            const updated = applyRunToSave(prev, summary);
            persistSaveData(updated);
            engine.setExistingAchievements(updated.achievements);
            return updated;
          });
        },
      },
    );
    engineRef.current = engine;

    // Support ?autostart=1 (& optional ?level=1..5) for instant play & verification
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const qLvl = parseInt(params.get('level') ?? '1', 10);
      const lvl = Number.isFinite(qLvl) ? Math.max(1, Math.min(5, qLvl)) : 1;
      setSelectedLevel(lvl);
      engine.startRun(lvl, 'asian', 'campaign');
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    setHubTab(null);
    setRunSummary(null);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.startRun(selectedLevel, difficulty, runMode);
  }, [selectedLevel, difficulty, runMode]);

  const handleNextLevel = useCallback(() => {
    const nextLvl = Math.min(5, (runSummary?.levelNumber ?? selectedLevel) + 1);
    setSelectedLevel(nextLvl);
    setRunSummary(null);
    engineRef.current?.startRun(nextLvl, difficulty, runMode);
  }, [runSummary, selectedLevel, difficulty, runMode]);

  const handleReplay = useCallback(() => {
    const lvl = runSummary?.levelNumber ?? selectedLevel;
    setRunSummary(null);
    engineRef.current?.startRun(lvl, difficulty, runMode);
  }, [runSummary, selectedLevel, difficulty, runMode]);

  const handleEquipOutfit = useCallback((id: OutfitId) => {
    setSave((prev) => {
      const updated = { ...prev, selectedOutfit: id };
      persistSaveData(updated);
      return updated;
    });
    engineRef.current?.setOutfit(id);
  }, []);

  const showTouchControls =
    phase === 'playing' &&
    (save.settings.touchControls === 'on' ||
      (save.settings.touchControls === 'auto' && isCompactViewport));

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#140E0A]">
      {/* Isolated WebGL 2.5D Isometric Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="game-viewport"
        className="fixed inset-0 w-full h-full"
      />

      {/* Title Screen */}
      {phase === 'title' && (
        <TitleOverlay
          save={save}
          selectedLevel={selectedLevel}
          difficulty={difficulty}
          runMode={runMode}
          onStart={handleStart}
          onOpenHub={(tab) => setHubTab(tab)}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && hud && (
        <>
          <GameHud
            hud={hud}
            muted={save.settings.muted}
            speedrunMode={runMode === 'speedrun'}
            onToggleMute={handleToggleMute}
            onPause={() => engineRef.current?.setPhase('paused')}
            onRestart={() => engineRef.current?.restartLevel()}
            onSelectSlot={(idx) => engineRef.current?.selectInventorySlot(idx)}
            onTriggerInteract={() => engineRef.current?.triggerInteract()}
          />
          <MobileControls
            visible={showTouchControls}
            isCrouching={hud.posture === 'crouching'}
            isHidden={hud.posture === 'hidden'}
            hasPrompt={Boolean(hud.prompt)}
            onMove={(dx, dz) => engineRef.current?.setVirtualMove(dx, dz)}
            onSprint={(active) => engineRef.current?.setVirtualSprint(active)}
            onToggleCrouch={() => engineRef.current?.toggleCrouch()}
            onInteract={() => engineRef.current?.triggerInteract()}
          />
        </>
      )}

      {/* Pause & Settings Modal */}
      {phase === 'paused' && (
        <PauseModal
          settings={save.settings}
          onResume={() => engineRef.current?.setPhase('playing')}
          onRestart={() => engineRef.current?.restartLevel()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {/* Victory / Caught End-of-Run Modal */}
      {phase === 'gameover' && runSummary && (
        <EndRunModal
          summary={runSummary}
          onNextLevel={handleNextLevel}
          onReplay={handleReplay}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Levels, Outfits, Achievements & Leaderboard Hub */}
      {hubTab && (
        <HubModal
          tab={hubTab}
          save={save}
          selectedLevel={selectedLevel}
          difficulty={difficulty}
          runMode={runMode}
          onChangeTab={(t) => setHubTab(t)}
          onSelectLevel={(lvl) => setSelectedLevel(lvl)}
          onSelectDifficulty={(d) => setDifficulty(d)}
          onSelectRunMode={(m) => setRunMode(m)}
          onEquipOutfit={handleEquipOutfit}
          onPlaySelected={handleStart}
          onClose={() => setHubTab(null)}
        />
      )}
    </main>
  );
}

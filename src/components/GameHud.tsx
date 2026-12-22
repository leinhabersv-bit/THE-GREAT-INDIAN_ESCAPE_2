import { Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { HOUSE_BOUNDS, HOUSE_WALLS, ITEM_META } from '../game/levels';
import type { EnemyState, HudSnapshot } from '../game/types';
import { ItemIcon } from './ItemIcon';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  speedrunMode: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onSelectSlot: (idx: number) => void;
  onTriggerInteract: () => void;
}

function formatTimer(seconds: number, showDecimals: boolean): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (!showDecimals) return base;
  const tenths = Math.floor((seconds * 10) % 10);
  return `${base}.${tenths}`;
}

const ALERT_LABEL: Record<EnemyState, { text: string; color: string }> = {
  relaxed: { text: 'Relaxed', color: '#4ADE80' },
  highly_alert: { text: 'Highly Alert', color: '#FBBF24' },
  suspicious: { text: 'Suspicious', color: '#FB923C' },
  investigating: { text: 'Investigating', color: '#F59E0B' },
  searching: { text: 'Searching', color: '#F97316' },
  chasing: { text: 'SPOTTED · RUN!', color: '#F87171' },
};

export function GameHud({
  hud,
  muted,
  speedrunMode,
  onToggleMute,
  onPause,
  onRestart,
  onSelectSlot,
  onTriggerInteract,
}: GameHudProps) {
  const alertMeta = ALERT_LABEL[hud.alertState];
  const mapW = 148;
  const mapH = 120;
  const worldW = HOUSE_BOUNDS.maxX - HOUSE_BOUNDS.minX;
  const worldH = HOUSE_BOUNDS.maxZ - HOUSE_BOUNDS.minZ;
  const toMapX = (wx: number) => ((wx - HOUSE_BOUNDS.minX) / worldW) * mapW;
  const toMapY = (wz: number) => ((wz - HOUSE_BOUNDS.minZ) / worldH) * mapH;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Subtle Peripheral Danger Vignette when Spotted/Chased */}
      {hud.dangerVignette > 0.05 && (
        <div
          className="absolute inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            opacity: hud.dangerVignette,
            boxShadow: 'inset 0 0 110px rgba(220, 38, 38, 0.62)',
          }}
        />
      )}

      {/* TOP-LEFT: Compact Level, Suspicion & Objectives Cluster */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 max-w-[168px] sm:max-w-[345px] bg-[#17100B]/88 border border-[#D4A13E]/30 rounded-lg px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-lg">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-display font-bold text-xs sm:text-sm text-[#F6ECDA] truncate">
            L{hud.levelNumber} · {hud.levelTitle}
          </span>
          <span className="hidden sm:inline text-[11px] text-[#C8B294] whitespace-nowrap shrink-0">
            {hud.currentRoomName}
          </span>
        </div>

        {/* Household Suspicion Meter + Explicit State Text */}
        <div className="mt-1.5 sm:mt-2 flex items-center justify-between text-[10px] sm:text-[11px] font-semibold">
          <span role="status" style={{ color: alertMeta.color }}>{hud.minimapPlayer.hidden ? "Hidden · stay quiet" : hud.alertState === "chasing" ? "Chased · turn a corner!" : hud.alertState === "searching" ? "Searching · stay out of sight" : hud.alertState === "investigating" ? "Investigating · move quietly" : alertMeta.text}</span>
          <span className="font-mono-tabular text-[#D6C3A9]">
            {hud.suspicion}%
          </span>
        </div>
        <div className="mt-1 h-1.5 w-full bg-[#2E2118] rounded-full overflow-hidden">
          <div
            className="h-full transition-transform duration-150 origin-left"
            style={{
              transform: `scaleX(${Math.max(0.02, hud.suspicion / 100)})`,
              backgroundColor:
                hud.alertState === 'chasing'
                  ? '#EF4444'
                  : hud.suspicion > 55
                    ? '#F59E0B'
                    : '#22C55E',
            }}
          />
        </div>

        {/* Compact Objectives (desktop full list, mobile concise primary objective) */}
        <ul className="hidden sm:block mt-2 space-y-0.5 text-[11px] leading-snug">
          {hud.objectives.map((obj) => (
            <li
              key={obj.id}
              className={`flex items-start gap-1.5 ${
                obj.done
                  ? 'text-[#6EE7B7] line-through opacity-75'
                  : obj.optional
                    ? 'text-[#EAB308]/90'
                    : 'text-[#EADBC5]'
              }`}
            >
              <span aria-hidden="true" className="font-mono-tabular shrink-0">
                {obj.done ? '✓' : '·'}
              </span>
              <span>{obj.label}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* TOP-RIGHT: Tabular Timer + Utility Square Icon Buttons */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
        <div className="bg-[#17100B]/88 border border-[#D4A13E]/30 rounded-lg px-2.5 py-1 sm:px-3 sm:py-1.5 text-right shadow-lg">
          <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-[#B89F80]">
            {speedrunMode ? 'Speedrun' : 'Time'}
          </div>
          <div className="font-mono-tabular font-bold text-sm sm:text-lg leading-tight text-[#F6ECDA] hud-stroke">
            {formatTimer(hud.elapsedTime, speedrunMode)}
          </div>
        </div>

        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          title="Mute [M]"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#17100B]/88 hover:bg-[#2A1D15] border border-[#D4A13E]/30 flex items-center justify-center text-[#F6ECDA] cursor-pointer transition-colors"
        >
          {muted ? <VolumeX className="w-4 h-4 text-[#F87171]" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Restart Level"
          title="Restart [R]"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          className="hidden sm:flex w-10 h-10 rounded-lg bg-[#17100B]/88 hover:bg-[#2A1D15] border border-[#D4A13E]/30 items-center justify-center text-[#F6ECDA] cursor-pointer transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause Game"
          title="Pause [P / Esc]"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#17100B]/88 hover:bg-[#2A1D15] border border-[#D4A13E]/30 flex items-center justify-center text-[#F6ECDA] cursor-pointer transition-colors"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* UPPER-CENTER: Boss Banner / Ability Telegraph Warning / Family Dialogue */}
      <div className="absolute top-[76px] sm:top-4 left-1/2 -translate-x-1/2 w-[min(92vw,440px)] flex flex-col items-center gap-2 pointer-events-none">
        {hud.bossBanner && (
          <div className="w-full bg-[#3A0D0D]/95 border-2 border-[#F59E0B] rounded-lg px-4 py-3 text-center shadow-xl">
            <div className="font-display font-extrabold text-lg sm:text-xl tracking-wider text-[#FDE047]">
              {hud.bossBanner.title}
            </div>
            <div className="text-xs sm:text-sm text-[#FEE2E2] mt-0.5">
              {hud.bossBanner.quote}
            </div>
          </div>
        )}

        {hud.abilityWarning && (
          <div className="bg-[#991B1B]/95 border border-[#FDE047] rounded-md px-3.5 py-1.5 text-xs sm:text-sm font-display font-bold tracking-wide text-[#FEF08A] shadow-lg">
            {hud.abilityWarning}
          </div>
        )}

        {hud.dialogue && !hud.bossBanner && (
          <div className="bg-[#1A120C]/92 border border-[#D4A13E]/40 rounded-lg px-4 py-2 text-center shadow-lg max-w-md">
            <span className="font-display font-bold text-xs text-[#F0B14B] mr-1.5">
              {hud.dialogue.speaker}:
            </span>
            <span className="text-xs sm:text-sm text-[#F6ECDA]">{hud.dialogue.text}</span>
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT: Stamina, Noise, Posture & Real Floorplan Minimap */}
      <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 hidden sm:flex items-end gap-3">
        {/* Live Floorplan Minimap */}
        <div className="bg-[#17100B]/90 border border-[#D4A13E]/35 rounded-lg p-2 shadow-lg">
          <svg
            width={mapW}
            height={mapH}
            viewBox={`0 0 ${mapW} ${mapH}`}
            className="block rounded bg-[#231912]"
            aria-label="House Floorplan Minimap"
          >
            {/* Walls */}
            {HOUSE_WALLS.map((w) => (
              <rect
                key={w.id}
                x={toMapX(w.x - w.w / 2)}
                y={toMapY(w.z - w.d / 2)}
                width={Math.max(1.5, (w.w / worldW) * mapW)}
                height={Math.max(1.5, (w.d / worldH) * mapH)}
                fill={w.id.startsWith('balc_') ? '#7C6550' : '#A68A68'}
              />
            ))}
            {/* Exits */}
            {hud.minimapExits.map((ex, i) => (
              <circle
                key={i}
                cx={toMapX(ex.x)}
                cy={toMapY(ex.z)}
                r={4.2}
                fill={ex.unlocked ? '#22C55E' : '#F59E0B'}
                stroke="#140E0A"
                strokeWidth="1"
              />
            ))}
            {/* Pickups */}
            {hud.minimapPickups.map((pk, i) => (
              <circle
                key={i}
                cx={toMapX(pk.x)}
                cy={toMapY(pk.z)}
                r={2.5}
                fill={ITEM_META[pk.type].color}
              />
            ))}
            {/* NPCs */}
            {hud.minimapNpcs.map((n) => (
              <circle
                key={n.id}
                cx={toMapX(n.x)}
                cy={toMapY(n.z)}
                r={n.role === 'mother' || n.role === 'father' ? 4 : 3}
                fill={
                  n.distracted
                    ? '#4ADE80'
                    : n.role === 'mother'
                      ? '#EF4444'
                      : n.role === 'father'
                        ? '#F97316'
                        : n.role === 'sibling'
                          ? '#FACC15'
                          : '#93C5FD'
                }
                stroke="#140E0A"
                strokeWidth="1"
              />
            ))}
            {/* Player */}
            <circle
              cx={toMapX(hud.minimapPlayer.x)}
              cy={toMapY(hud.minimapPlayer.z)}
              r={3.8}
              fill={hud.minimapPlayer.hidden ? '#38BDF8' : '#FFFFFF'}
              stroke="#140E0A"
              strokeWidth="1.2"
            />
          </svg>
        </div>

        {/* Stamina + Noise + Posture */}
        <div className="bg-[#17100B]/90 border border-[#D4A13E]/30 rounded-lg px-3 py-2.5 w-44 shadow-lg">
          <div className="flex justify-between text-[11px] font-semibold text-[#EADBC5]">
            <span>Stamina</span>
            <span className="font-mono-tabular">{hud.stamina}</span>
          </div>
          <div className="mt-1 h-2 w-full bg-[#2E2118] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#E88B23] transition-transform duration-100 origin-left"
              style={{ transform: `scaleX(${hud.stamina / 100})` }}
            />
          </div>

          <div className="mt-2 flex justify-between text-[11px] font-semibold text-[#EADBC5]">
            <span>Noise</span>
            <span className="font-mono-tabular">{hud.noiseLevel}</span>
          </div>
          <div className="mt-1 h-1.5 w-full bg-[#2E2118] rounded-full overflow-hidden">
            <div
              className="h-full transition-transform duration-100 origin-left"
              style={{
                transform: `scaleX(${Math.max(0.03, hud.noiseLevel / 100)})`,
                backgroundColor: hud.noiseLevel > 65 ? '#EF4444' : '#38BDF8',
              }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-[#C8B294]">
            <span>Posture</span>
            <span className="font-semibold text-[#F6ECDA] capitalize">
              {hud.stunned ? 'Stunned!' : hud.slowed ? 'Slowed' : hud.posture}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM-CENTER: Contextual Interact Prompt + Inventory Dock */}
      <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[92vw]">
        {hud.prompt && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTriggerInteract();
            }}
            className="pointer-events-auto flex items-center gap-2.5 bg-[#1F150E]/95 hover:bg-[#2F2015] border border-[#F59E0B]/70 rounded-lg px-4 py-2 shadow-xl cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#E88B23] text-[#1A100A] font-mono-tabular font-bold text-xs shrink-0">
              {hud.prompt.key}
            </span>
            <div className="text-left">
              <div className="text-xs sm:text-sm font-display font-bold text-[#FFF8EE] leading-tight">
                {hud.prompt.label}
              </div>
              {hud.prompt.sublabel && (
                <div className="text-[11px] text-[#E6CBA6] leading-tight">
                  {hud.prompt.sublabel}
                </div>
              )}
            </div>
          </button>
        )}

        {/* Compact Key Items + Inventory Slots */}
        <div className="pointer-events-auto flex items-center gap-2 bg-[#17100B]/90 border border-[#D4A13E]/30 rounded-lg px-3 py-1.5 shadow-lg">
          {/* Permanent Escape Gear Indicators */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-[#D4A13E]/25">
            <div
              title="Main Door Keys"
              className={`w-8 h-8 rounded flex items-center justify-center border ${
                hud.hasKey
                  ? 'bg-[#362814] border-[#E5B84B]'
                  : 'bg-[#1D1510] border-[#4A3828]/40 opacity-35'
              }`}
            >
              <ItemIcon type="house_key" size={18} />
            </div>
            <div
              title="Balcony Escape Rope"
              className={`w-8 h-8 rounded flex items-center justify-center border ${
                hud.hasRope
                  ? 'bg-[#2C251F] border-[#E7D7C1]'
                  : 'bg-[#1D1510] border-[#4A3828]/40 opacity-35'
              }`}
            >
              <ItemIcon type="balcony_rope" size={18} />
            </div>
            {hud.hasForgedReport && (
              <div
                title="Forged 93/100 Report Card Ready!"
                className="px-2 h-8 rounded bg-[#14532D] border border-[#4ADE80] flex items-center text-[11px] font-mono-tabular font-bold text-[#DCFCE7]"
              >
                93/100
              </div>
            )}
          </div>

          {/* Usable / Quest Inventory Slots */}
          <div className="flex items-center gap-1.5">
            {hud.inventory.length === 0 ? (
              <span className="text-[11px] text-[#9E856A] px-2">Bag Empty</span>
            ) : (
              hud.inventory.map((item, idx) => (
                <button
                  key={`${item}_${idx}`}
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectSlot(idx);
                  }}
                  title={`${ITEM_META[item].name} — ${ITEM_META[item].hint}`}
                  className={`relative px-2 h-8 rounded flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    hud.selectedSlot === idx
                      ? 'bg-[#352416] border-[#F59E0B] text-[#FFF8EE]'
                      : 'bg-[#1E1510] border-[#523E2D]/50 text-[#D6C3A9]'
                  }`}
                >
                  <ItemIcon type={item} size={17} />
                  <span className="text-[11px] font-medium hidden sm:inline">
                    {ITEM_META[item].shortLabel}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

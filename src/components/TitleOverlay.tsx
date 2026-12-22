import { LEVELS } from '../game/levels';
import type { DifficultyMode, RunMode, SaveData } from '../game/types';

interface TitleOverlayProps {
  save: SaveData;
  selectedLevel: number;
  difficulty: DifficultyMode;
  runMode: RunMode;
  onStart: () => void;
  onOpenHub: (tab: 'levels' | 'outfits' | 'achievements' | 'leaderboard') => void;
}

export function TitleOverlay({
  save,
  selectedLevel,
  difficulty,
  runMode,
  onStart,
  onOpenHub,
}: TitleOverlayProps) {
  const levelInfo = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, selectedLevel - 1))];
  const completedCount = save.completedLevels.length;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Calm warm teakwood scrim on left third so live 2.5D house shines on the right */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(18, 12, 8, 0.92) 0%, rgba(18, 12, 8, 0.78) 38%, rgba(18, 12, 8, 0.18) 68%, rgba(18, 12, 8, 0.08) 100%)',
        }}
      />

      {/* Main Asymmetric Left Focal Region */}
      <div className="relative z-10 flex-1 flex items-center px-6 sm:px-12 lg:px-16">
        <div className="max-w-lg w-full pointer-events-auto">
          {/* Bespoke Inline SVG Report-Card Stamp & Brass Title Lockup */}
          <div className="mb-6">
            <svg
              viewBox="0 0 460 156"
              className="w-full max-w-[440px] h-auto overflow-visible"
              role="img"
              aria-label="Permission Denied: The Great Indian Escape"
            >
              {/* Brass decorative top & bottom rule */}
              <path d="M4 14 H165" stroke="#D4A13E" strokeWidth="1.5" strokeOpacity="0.7" />
              <circle cx="174" cy="14" r="2.8" fill="#D4A13E" />
              <text
                x="186"
                y="18"
                fill="#E8B85B"
                fontSize="12"
                fontWeight="700"
                letterSpacing="2.4"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                MATH REPORT: 23 / 100
              </text>

              {/* Rubber-stamp frame around PERMISSION DENIED */}
              <g transform="rotate(-1.8 220 74)">
                <rect
                  x="6"
                  y="32"
                  width="426"
                  height="68"
                  rx="6"
                  fill="rgba(198, 46, 46, 0.14)"
                  stroke="#D93838"
                  strokeWidth="3.5"
                />
                <rect
                  x="12"
                  y="38"
                  width="414"
                  height="56"
                  rx="3"
                  fill="none"
                  stroke="#D93838"
                  strokeWidth="1.2"
                  strokeDasharray="6 3"
                />
                <text
                  x="219"
                  y="78"
                  textAnchor="middle"
                  fill="#F8EBD4"
                  stroke="#2B0B0B"
                  strokeWidth="5"
                  paintOrder="stroke fill"
                  fontSize="38"
                  fontWeight="800"
                  letterSpacing="2.5"
                  fontFamily="Bricolage Grotesque, sans-serif"
                >
                  PERMISSION DENIED
                </text>
              </g>

              {/* Brass Subtitle */}
              <text
                x="8"
                y="134"
                fill="#F0B14B"
                fontSize="22"
                fontWeight="700"
                letterSpacing="0.8"
                fontFamily="Bricolage Grotesque, sans-serif"
              >
                The Great Indian Escape
              </text>
              <path d="M8 146 H310" stroke="#D4A13E" strokeWidth="1.5" strokeOpacity="0.55" />
            </svg>
          </div>

          {/* Concise active setup metadata (clean unboxed text, zero pills!) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#DFCBB0] mb-7">
            <span className="font-semibold text-[#F6ECDA]">
              Level {levelInfo.levelNumber}: {levelInfo.title}
            </span>
            <span aria-hidden="true" className="text-[#9E856A]">·</span>
            <span>
              {difficulty === 'indian_parent' ? 'Indian Parent Mode' : 'Asian Difficulty'}
            </span>
            {runMode !== 'campaign' && (
              <>
                <span aria-hidden="true" className="text-[#9E856A]">·</span>
                <span className="text-[#F0B14B] font-medium">
                  {runMode === 'daily' ? 'Daily Challenge' : 'Speedrun Mode'}
                </span>
              </>
            )}
            <span aria-hidden="true" className="text-[#9E856A]">·</span>
            <span className="font-mono-tabular text-[#C7B296]">{completedCount}/5 Cleared</span>
          </div>

          {/* Focused Action Stack (<= 3 menu actions) */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="px-7 py-3.5 rounded-lg bg-[#D93838] hover:bg-[#E84747] active:translate-y-px text-[#FFF8EE] font-display font-bold text-lg tracking-wide shadow-lg border border-[#F59E0B]/40 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
            >
              Start Escape
            </button>

            <button
              type="button"
              onClick={() => onOpenHub('levels')}
              className="px-5 py-3.5 rounded-lg bg-[#2A1D15] hover:bg-[#38271C] text-[#F6ECDA] font-semibold text-sm border border-[#D4A13E]/35 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
            >
              Levels &amp; Modes
            </button>

            <button
              type="button"
              onClick={() => onOpenHub('outfits')}
              className="px-5 py-3.5 rounded-lg bg-[#221711] hover:bg-[#312219] text-[#E6D5BC] font-semibold text-sm border border-[#D4A13E]/25 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
            >
              Outfits &amp; Trophies
            </button>
          </div>
        </div>
      </div>

      {/* Single Flat Borderless Control Hint Line in Bottom Safe Margin */}
      <div className="relative z-10 px-6 sm:px-12 lg:px-16 pb-5 text-xs sm:text-sm text-[#C7B296] tracking-wide">
        WASD Move · Shift Sprint · C Crouch · E Hide / Interact · Q Switch Item · Esc Pause
      </div>
    </div>
  );
}

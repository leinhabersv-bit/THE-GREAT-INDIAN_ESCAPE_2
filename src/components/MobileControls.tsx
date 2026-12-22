import { useRef, useState } from 'react';

interface MobileControlsProps {
  visible: boolean;
  isCrouching: boolean;
  isHidden: boolean;
  hasPrompt: boolean;
  onMove: (dx: number, dz: number) => void;
  onSprint: (active: boolean) => void;
  onToggleCrouch: () => void;
  onInteract: () => void;
}

export function MobileControls({
  visible,
  isCrouching,
  isHidden,
  hasPrompt,
  onMove,
  onSprint,
  onToggleCrouch,
  onInteract,
}: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activePointer = useRef<number | null>(null);

  if (!visible) return null;

  const updateStick = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    activePointer.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="fixed inset-x-0 bottom-16 z-20 px-4 flex items-end justify-between pointer-events-none">
      {/* Left Virtual Thumbstick */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointer.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointer.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative w-28 h-28 rounded-full bg-[#17100B]/75 border-2 border-[#D4A13E]/45 flex items-center justify-center touch-none"
        aria-label="Movement Joystick"
      >
        <div
          className="w-11 h-11 rounded-full bg-[#E88B23] border-2 border-[#FFF3D1] shadow-md"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>

      {/* Right Action Buttons */}
      <div className="pointer-events-auto flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleCrouch}
            className={`w-14 h-12 rounded-lg font-display font-bold text-xs border shadow-md cursor-pointer ${
              isCrouching
                ? 'bg-[#176B6B] border-[#5EEAD4] text-white'
                : 'bg-[#1D140E]/90 border-[#D4A13E]/45 text-[#F6ECDA]'
            }`}
          >
            {isCrouching ? 'Stand' : 'Crouch'}
          </button>

          <button
            type="button"
            onPointerDown={() => onSprint(true)}
            onPointerUp={() => onSprint(false)}
            onPointerLeave={() => onSprint(false)}
            onPointerCancel={() => onSprint(false)}
            className="w-14 h-12 rounded-lg bg-[#1D140E]/90 active:bg-[#D97706] border border-[#D4A13E]/45 text-[#F6ECDA] font-display font-bold text-xs shadow-md cursor-pointer"
          >
            Sprint
          </button>
        </div>

        <button
          type="button"
          onClick={onInteract}
          className={`w-[120px] h-12 rounded-lg font-display font-bold text-sm border shadow-lg cursor-pointer ${
            hasPrompt || isHidden
              ? 'bg-[#D93838] border-[#FDE047] text-[#FFF8EE]'
              : 'bg-[#2A1D15]/90 border-[#D4A13E]/45 text-[#EADBC5]'
          }`}
        >
          {isHidden ? 'Exit Hide' : 'Interact'}
        </button>
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import { ArrowUp, ArrowDown, Backpack } from 'lucide-react';

interface TouchControlsProps {
  isFlying: boolean;
  isCreative: boolean;
  holdProgress: number; // 0..1 while holding finger on a block to break
  onMove: (x: number, y: number) => void;
  onSprint: (held: boolean) => void;
  onJump: (held: boolean) => void;
  onFlyVert: (v: number) => void;
  onOpenInventory: () => void;
  onWorldPointerDown: (clientX: number, clientY: number, pointerId: number) => void;
  onWorldPointerMove: (clientX: number, clientY: number, pointerId: number) => void;
  onWorldPointerUp: (clientX: number, clientY: number, pointerId: number) => void;
  onWorldPointerCancel: (pointerId: number) => void;
}

// Minecraft Pocket Edition style touch controls:
// - Left virtual joystick with double-tap forward to sprint
// - Full open-screen multitouch surface: Drag = Camera Look, Tap = Place/Interact, Hold = Break Block
// - NO dedicated Break or Place buttons!
export function TouchControls({
  isFlying,
  isCreative,
  holdProgress,
  onMove,
  onSprint,
  onJump,
  onFlyVert,
  onOpenInventory,
  onWorldPointerDown,
  onWorldPointerMove,
  onWorldPointerUp,
  onWorldPointerCancel,
}: TouchControlsProps) {
  const knobRef = useRef<HTMLDivElement>(null);
  const joyPointerId = useRef<number | null>(null);
  const joyCenter = useRef({ x: 0, y: 0 });
  const lastForwardTapRef = useRef(0);
  const forwardWasNeutralRef = useRef(true);
  const [isSprinting, setIsSprinting] = useState(false);

  const [holdPos, setHoldPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const worldPointerId = useRef<number | null>(null);

  const MAX_R = 40;

  const updateJoystick = (clientX: number, clientY: number) => {
    const dx = clientX - joyCenter.current.x;
    const dy = clientY - joyCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_R, dist);
    const angle = Math.atan2(dy, dx);
    const ox = Math.cos(angle) * clamped;
    const oy = Math.sin(angle) * clamped;

    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${ox}px, ${oy}px)`;
    }
    const nx = ox / MAX_R;
    const ny = -(oy / MAX_R);

    // Double-tap joystick forward to sprint (Minecraft PE style)
    if (ny > 0.72 && forwardWasNeutralRef.current) {
      const now = performance.now();
      if (now - lastForwardTapRef.current < 320) {
        setIsSprinting(true);
        onSprint(true);
      }
      lastForwardTapRef.current = now;
      forwardWasNeutralRef.current = false;
    } else if (ny < 0.25) {
      forwardWasNeutralRef.current = true;
      if (isSprinting) {
        setIsSprinting(false);
        onSprint(false);
      }
    }

    onMove(nx, ny);
  };

  const resetJoystick = () => {
    joyPointerId.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
    forwardWasNeutralRef.current = true;
    setIsSprinting(false);
    onSprint(false);
    onMove(0, 0);
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Full-screen direct touch surface (Minecraft PE: drag=look, tap=place, hold=break) */}
      <div
        className="fixed inset-0 pointer-events-auto"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (worldPointerId.current !== null) return;
          worldPointerId.current = e.pointerId;
          setHoldPos({ x: e.clientX, y: e.clientY, active: true });
          e.currentTarget.setPointerCapture(e.pointerId);
          onWorldPointerDown(e.clientX, e.clientY, e.pointerId);
        }}
        onPointerMove={(e) => {
          if (worldPointerId.current !== e.pointerId) return;
          setHoldPos((prev) => ({ ...prev, x: e.clientX, y: e.clientY }));
          onWorldPointerMove(e.clientX, e.clientY, e.pointerId);
        }}
        onPointerUp={(e) => {
          if (worldPointerId.current !== e.pointerId) return;
          worldPointerId.current = null;
          setHoldPos((prev) => ({ ...prev, active: false }));
          onWorldPointerUp(e.clientX, e.clientY, e.pointerId);
        }}
        onPointerCancel={(e) => {
          if (worldPointerId.current !== e.pointerId) return;
          worldPointerId.current = null;
          setHoldPos((prev) => ({ ...prev, active: false }));
          onWorldPointerCancel(e.pointerId);
        }}
      />

      {/* Minecraft PE circular hold-to-break feedback ring at finger */}
      {holdPos.active && holdProgress > 0.03 && (
        <div
          className="fixed pointer-events-none -translate-x-1/2 -translate-y-1/2 z-20"
          style={{ left: holdPos.x, top: holdPos.y }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 48 48" className="w-12 h-12">
            <circle cx="24" cy="24" r="18" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="4" />
            <circle
              cx="24"
              cy="24"
              r="18"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="4"
              strokeDasharray={`${Math.round(holdProgress * 113.1)} 113.1`}
              transform="rotate(-90 24 24)"
            />
          </svg>
        </div>
      )}

      {/* Left Virtual Joystick (with double-tap forward to sprint) */}
      <div
        className={`fixed left-5 bottom-24 sm:left-7 pointer-events-auto w-28 h-28 rounded-full flex items-center justify-center border-2 transition-colors ${
          isSprinting
            ? 'border-amber-300/80 bg-slate-950/50'
            : 'border-white/30 bg-slate-950/38'
        }`}
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (joyPointerId.current !== null) return;
          joyPointerId.current = e.pointerId;
          const rect = e.currentTarget.getBoundingClientRect();
          joyCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          e.currentTarget.setPointerCapture(e.pointerId);
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          if (joyPointerId.current !== e.pointerId) return;
          updateJoystick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (joyPointerId.current === e.pointerId) resetJoystick();
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          if (joyPointerId.current === e.pointerId) resetJoystick();
        }}
        aria-label="Joystick pergerakan"
      >
        <div
          ref={knobRef}
          className={`w-12 h-12 rounded-full border-2 pointer-events-none ${
            isSprinting
              ? 'bg-amber-300/60 border-amber-100'
              : 'bg-white/45 border-white/80'
          }`}
        />
      </div>

      {/* Compact Inventory button tucked neatly above joystick on mobile */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenInventory();
        }}
        aria-label="Buka Inventory"
        className="fixed left-5 bottom-56 sm:left-7 pointer-events-auto w-11 h-11 rounded-md bg-slate-900/72 border-2 border-white/25 text-slate-100 flex items-center justify-center active:bg-slate-700"
      >
        <Backpack className="w-5 h-5" />
      </button>

      {/* Right-side Jump button (plus Fly Up/Down only while flying in Creative) */}
      <div className="fixed right-5 bottom-24 sm:right-7 flex flex-col items-end gap-2 pointer-events-auto">
        {isCreative && isFlying && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onFlyVert(1);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onFlyVert(0);
              }}
              onPointerCancel={() => onFlyVert(0)}
              aria-label="Terbang Naik"
              className="w-12 h-12 rounded-md bg-sky-700/80 border-2 border-sky-300/60 text-white flex items-center justify-center active:scale-95"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onFlyVert(-1);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onFlyVert(0);
              }}
              onPointerCancel={() => onFlyVert(0)}
              aria-label="Terbang Turun"
              className="w-12 h-12 rounded-md bg-sky-700/80 border-2 border-sky-300/60 text-white flex items-center justify-center active:scale-95"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onJump(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            onJump(false);
          }}
          onPointerCancel={() => onJump(false)}
          onPointerLeave={() => onJump(false)}
          aria-label="Lompat"
          className="w-16 h-16 rounded-full bg-slate-950/55 border-2 border-white/40 text-white flex items-center justify-center active:bg-slate-700/80 active:scale-95"
        >
          <ArrowUp className="w-7 h-7" />
        </button>
      </div>
    </div>
  );
}

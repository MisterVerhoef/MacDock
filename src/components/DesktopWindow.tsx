import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Minus, X } from 'lucide-react';
import type { DesktopWindowInstance, DockPlacement } from '../core/types';
import { AppIcon } from './AppIcons';

interface DesktopWindowProps {
  win: DesktopWindowInstance;
  isFocused: boolean;
  dockPlacement: DockPlacement;
  reserveAppBarSpace: boolean;
  showWindowsTaskbar: boolean;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onMove: (x: number, y: number) => void;
  children: React.ReactNode;
}

export const DesktopWindow: React.FC<DesktopWindowProps> = ({
  win,
  isFocused,
  dockPlacement,
  reserveAppBarSpace,
  showWindowsTaskbar,
  onFocus,
  onClose,
  onMinimize,
  onMove,
  children,
}) => {
  const [maximized, setMaximized] = useState(false);
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    winX: number;
    winY: number;
  } | null>(null);

  useEffect(() => {
    if (win.kind !== 'settings' || win.minimized || !isFocused) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [win.kind, win.minimized, isFocused, onClose]);

  if (win.minimized) {
    return null;
  }

  const handlePointerDownTitle = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    onFocus();
    if (maximized) return;
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      winX: win.x,
      winY: win.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMoveTitle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.startX;
    const dy = e.clientY - dragOriginRef.current.startY;
    const maxX = Math.max(24, window.innerWidth - Math.min(win.width, window.innerWidth - 24));
    const maxY = Math.max(40, window.innerHeight - 130);
    const nextX = Math.max(8, Math.min(maxX, dragOriginRef.current.winX + dx));
    const nextY = Math.max(36, Math.min(maxY, dragOriginRef.current.winY + dy));
    onMove(nextX, nextY);
  };

  const handlePointerUpTitle = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragOriginRef.current) {
      dragOriginRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const topInset = 40 + (reserveAppBarSpace && dockPlacement === 'Top' ? 88 : 0);
  const bottomInset =
    (showWindowsTaskbar ? 48 : 8) +
    (reserveAppBarSpace && dockPlacement === 'Bottom' ? 92 : 8);
  const leftInset = reserveAppBarSpace && dockPlacement === 'Left' ? 96 : 12;
  const rightInset = reserveAppBarSpace && dockPlacement === 'Right' ? 96 : 12;

  const clampedWidth = maximized
    ? Math.max(320, window.innerWidth - leftInset - rightInset)
    : Math.min(win.width, window.innerWidth - 24);
  const clampedHeight = maximized
    ? Math.max(260, window.innerHeight - topInset - bottomInset)
    : Math.min(win.height, window.innerHeight - 136);
  const clampedLeft = maximized
    ? leftInset
    : Math.max(12, Math.min(win.x, window.innerWidth - clampedWidth - 12));
  const clampedTop = maximized
    ? topInset
    : Math.max(topInset, Math.min(win.y, window.innerHeight - clampedHeight - 96));

  return (
    <section
      aria-label={win.title}
      data-testid={`window-${win.kind}`}
      onMouseDown={onFocus}
      style={{
        left: clampedLeft,
        top: clampedTop,
        width: clampedWidth,
        height: clampedHeight,
        zIndex: win.zIndex,
      }}
      className={`fixed rounded-2xl overflow-hidden flex flex-col border transition-[box-shadow,width,height,left,top] duration-150 ${
        win.kind === 'settings'
          ? isFocused
            ? 'border-white/55 dark:border-white/22 shadow-[0_28px_72px_rgba(0,0,0,0.46),inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[0_28px_72px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.20)] bg-white/82 dark:bg-[#0d1424]/82 backdrop-blur-3xl'
            : 'border-white/35 dark:border-white/14 shadow-[0_16px_40px_rgba(0,0,0,0.30)] bg-white/80 dark:bg-[#0d1424]/80 backdrop-blur-2xl'
          : isFocused
            ? 'border-slate-300/90 dark:border-white/18 shadow-[0_24px_64px_rgba(0,0,0,0.42)] bg-white/92 dark:bg-slate-900/90 backdrop-blur-2xl'
            : 'border-slate-200/70 dark:border-white/10 shadow-[0_14px_34px_rgba(0,0,0,0.26)] bg-white/92 dark:bg-slate-900/90 backdrop-blur-2xl'
      } text-slate-900 dark:text-slate-100`}
    >
      {/* Titlebar */}
      <div
        onPointerDown={handlePointerDownTitle}
        onPointerMove={handlePointerMoveTitle}
        onPointerUp={handlePointerUpTitle}
        onDoubleClick={() => setMaximized((prev) => !prev)}
        className={`h-11 px-4 shrink-0 flex items-center justify-between gap-4 border-b border-slate-900/[0.08] dark:border-white/[0.10] cursor-grab active:cursor-grabbing ${
          win.kind === 'settings'
            ? 'bg-white/55 dark:bg-white/[0.04]'
            : 'bg-slate-50/75 dark:bg-slate-950/50'
        }`}
      >
        {win.kind === 'settings' ? (
          <>
            <div className="flex items-center gap-2.5 min-w-0">
              <AppIcon iconId={win.iconId} size={18} />
              <h2 className="font-display text-sm font-semibold tracking-tight truncate">
                {win.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              data-testid="settings-close-button"
              aria-label={`Sluit ${win.title}`}
              title="Sluiten (Esc)"
              className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.08] dark:hover:bg-white/[0.12] active:scale-95 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              <X className="w-4 h-4" strokeWidth={2} />
            </button>
          </>
        ) : (
          <>
            {/* macOS-style window controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                aria-label={`Sluit ${win.title}`}
                title="Sluiten"
                className="w-3.5 h-3.5 rounded-full bg-rose-500 hover:bg-rose-400 text-rose-950 flex items-center justify-center group focus-visible:outline-2 focus-visible:outline-sky-500 cursor-pointer"
              >
                <X className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
              <button
                type="button"
                onClick={onMinimize}
                aria-label={`Minimaliseer ${win.title}`}
                title="Minimaliseren"
                className="w-3.5 h-3.5 rounded-full bg-amber-400 hover:bg-amber-300 text-amber-950 flex items-center justify-center group focus-visible:outline-2 focus-visible:outline-sky-500 cursor-pointer"
              >
                <Minus className="w-2.5 h-2.5 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
              <button
                type="button"
                onClick={() => setMaximized((prev) => !prev)}
                aria-label={maximized ? `Herstel ${win.title}` : `Maximaliseer ${win.title}`}
                title={maximized ? 'Herstellen' : 'Maximaliseren'}
                className="w-3.5 h-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-emerald-950 flex items-center justify-center group focus-visible:outline-2 focus-visible:outline-sky-500 cursor-pointer"
              >
                {maximized ? (
                  <Minimize2 className="w-2 h-2 opacity-0 group-hover:opacity-100 transition-opacity" />
                ) : (
                  <Maximize2 className="w-2 h-2 opacity-0 group-hover:opacity-100 transition-opacity" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <AppIcon iconId={win.iconId} size={18} />
              <h2 className="font-display text-sm font-semibold tracking-tight truncate">
                {win.title}
              </h2>
            </div>

            <div className="w-12 shrink-0" aria-hidden="true" />
          </>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
    </section>
  );
};
